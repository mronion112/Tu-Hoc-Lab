const { QUIZ_TAB, EMAIL_TAB, QUIZ_HEADERS, EMAIL_HEADERS } = require('./sheet-schema');

const HEADER_TEXT = { red: 1, green: 1, blue: 1 };

const SHEET_SPECS = {
  [QUIZ_TAB]: {
    headers: QUIZ_HEADERS,
    headerColor: { red: 0x3d / 255, green: 0x5a / 255, blue: 0x6b / 255 }, // #3D5A6B
    headerRowHeight: 91, // 68pt
    columnWidths: QUIZ_HEADERS.map(() => 194), // 27 characters
    frozenColumnCount: 2,
  },
  [EMAIL_TAB]: {
    headers: EMAIL_HEADERS,
    headerColor: { red: 0x87 / 255, green: 0x43 / 255, blue: 0x53 / 255 }, // #874353
    headerRowHeight: 43, // 32pt
    columnWidths: [159, 299, 180],
    frozenColumnCount: 0,
  },
};

function columnLetter(count) {
  return String.fromCharCode(64 + count);
}

function sheetRange(title, a1) {
  return `'${title.replace(/'/g, "''")}'!${a1}`;
}

async function ensureTabs(sheets, spreadsheetId) {
  const metadata = await sheets.spreadsheets.get({
    spreadsheetId,
    fields: 'sheets.properties',
  });
  const existing = new Map(
    (metadata.data.sheets || []).map((sheet) => [sheet.properties.title, sheet.properties]),
  );
  const existedBefore = new Set(existing.keys());
  const missing = Object.keys(SHEET_SPECS).filter((title) => !existing.has(title));

  if (missing.length) {
    const created = await sheets.spreadsheets.batchUpdate({
      spreadsheetId,
      requestBody: {
        requests: missing.map((title) => ({
          addSheet: {
            properties: {
              title,
              gridProperties: {
                rowCount: 1000,
                columnCount: SHEET_SPECS[title].headers.length,
                frozenRowCount: 1,
                frozenColumnCount: SHEET_SPECS[title].frozenColumnCount,
              },
            },
          },
        })),
      },
    });
    created.data.replies.forEach((reply, index) => {
      existing.set(missing[index], reply.addSheet.properties);
    });
  }

  const expandRequests = [];
  for (const [title, spec] of Object.entries(SHEET_SPECS)) {
    const props = existing.get(title);
    const grid = props.gridProperties || {};
    const columnCount = Number(grid.columnCount) || 0;
    const rowCount = Number(grid.rowCount) || 0;
    if (columnCount < spec.headers.length || rowCount < 2) {
      expandRequests.push({
        updateSheetProperties: {
          properties: {
            sheetId: props.sheetId,
            gridProperties: {
              columnCount: Math.max(columnCount, spec.headers.length),
              rowCount: Math.max(rowCount, 1000),
            },
          },
          fields: 'gridProperties.columnCount,gridProperties.rowCount',
        },
      });
    }
  }
  if (expandRequests.length) {
    await sheets.spreadsheets.batchUpdate({
      spreadsheetId,
      requestBody: { requests: expandRequests },
    });
  }

  const targets = [];
  for (const [title, spec] of Object.entries(SHEET_SPECS)) {
    const props = existing.get(title);
    const range = sheetRange(title, `A1:${columnLetter(spec.headers.length)}1`);
    const response = await sheets.spreadsheets.values.get({
      spreadsheetId,
      range,
    });
    const current = (response.data.values && response.data.values[0]) || [];
    const headersMatch = spec.headers.every((header, index) => current[index] === header);
    if (!headersMatch) {
      await sheets.spreadsheets.values.update({
        spreadsheetId,
        range,
        valueInputOption: 'RAW',
        requestBody: { values: [spec.headers] },
      });
    }
    targets.push({
      sheetId: props.sheetId,
      title,
      existed: existedBefore.has(title),
      headersWritten: !headersMatch,
    });
  }
  return targets;
}

async function applySheetDesign(sheets, spreadsheetId, targets) {
  if (!targets || !targets.length) {
    return { applied: true, sheets: [] };
  }
  const metadata = await sheets.spreadsheets.get({
    spreadsheetId,
    fields: 'sheets(properties(sheetId,title,gridProperties),bandedRanges,conditionalFormats)',
  });

  const requests = [];
  const applied = [];

  for (const target of targets) {
    const spec = SHEET_SPECS[target.title];
    if (!spec) continue;
    const sheet = (metadata.data.sheets || []).find(
      (item) => item.properties && item.properties.sheetId === target.sheetId,
    );
    if (!sheet) throw new Error(`Không tìm thấy tab ${target.title} để định dạng.`);

    const sheetId = sheet.properties.sheetId;
    const currentGrid = sheet.properties.gridProperties || {};
    const rowCount = Math.max(Number(currentGrid.rowCount) || 1000, 5000);
    const gridColumnCount = Math.max(Number(currentGrid.columnCount) || 0, spec.headers.length);
    const columnCount = spec.headers.length;

    for (const band of sheet.bandedRanges || []) {
      if (band.bandedRangeId !== undefined) {
        requests.push({ deleteBanding: { bandedRangeId: band.bandedRangeId } });
      }
    }
    const oldRules = sheet.conditionalFormats || [];
    for (let index = oldRules.length - 1; index >= 0; index -= 1) {
      requests.push({ deleteConditionalFormatRule: { sheetId, index } });
    }

    requests.push({
      updateSheetProperties: {
        properties: {
          sheetId,
          tabColor: spec.headerColor,
          gridProperties: {
            rowCount,
            columnCount: gridColumnCount,
            frozenRowCount: 1,
            frozenColumnCount: spec.frozenColumnCount,
            hideGridlines: false,
          },
        },
        fields: 'tabColor,gridProperties.rowCount,gridProperties.columnCount,gridProperties.frozenRowCount,gridProperties.frozenColumnCount,gridProperties.hideGridlines',
      },
    });

    requests.push({
      repeatCell: {
        range: { sheetId, startRowIndex: 0, endRowIndex: rowCount, startColumnIndex: 0, endColumnIndex: columnCount },
        cell: { userEnteredFormat: {} },
        fields: 'userEnteredFormat',
      },
    });

    requests.push({
      repeatCell: {
        range: { sheetId, startRowIndex: 1, endRowIndex: rowCount, startColumnIndex: 0, endColumnIndex: columnCount },
        cell: {
          userEnteredFormat: {
            textFormat: { fontFamily: 'Calibri', fontSize: 11 },
            verticalAlignment: 'MIDDLE',
          },
        },
        fields: 'userEnteredFormat.textFormat,userEnteredFormat.verticalAlignment',
      },
    });

    requests.push({
      repeatCell: {
        range: { sheetId, startRowIndex: 0, endRowIndex: 1, startColumnIndex: 0, endColumnIndex: columnCount },
        cell: {
          userEnteredFormat: {
            backgroundColor: spec.headerColor,
            textFormat: { fontFamily: 'Calibri', fontSize: 11, bold: true, foregroundColor: HEADER_TEXT },
            horizontalAlignment: 'LEFT',
            verticalAlignment: 'MIDDLE',
            wrapStrategy: 'WRAP',
          },
        },
        fields: 'userEnteredFormat.backgroundColor,userEnteredFormat.textFormat,userEnteredFormat.horizontalAlignment,userEnteredFormat.verticalAlignment,userEnteredFormat.wrapStrategy',
      },
    });

    requests.push({
      updateDimensionProperties: {
        range: { sheetId, dimension: 'ROWS', startIndex: 0, endIndex: 1 },
        properties: { pixelSize: spec.headerRowHeight },
        fields: 'pixelSize',
      },
    });

    spec.columnWidths.forEach((pixelSize, index) => {
      requests.push({
        updateDimensionProperties: {
          range: { sheetId, dimension: 'COLUMNS', startIndex: index, endIndex: index + 1 },
          properties: { pixelSize },
          fields: 'pixelSize',
        },
      });
    });

    requests.push({
      setBasicFilter: {
        filter: {
          range: {
            sheetId,
            startRowIndex: 0,
            endRowIndex: rowCount,
            startColumnIndex: 0,
            endColumnIndex: columnCount,
          },
        },
      },
    });

    applied.push({ title: target.title, columns: spec.headers.length });
  }

  await sheets.spreadsheets.batchUpdate({
    spreadsheetId,
    requestBody: { requests },
  });

  return { applied: true, sheets: applied };
}

module.exports = {
  SHEET_SPECS,
  ensureTabs,
  applySheetDesign,
  sheetRange,
};
