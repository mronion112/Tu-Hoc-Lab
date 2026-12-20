const HEADER_COLOR = { red: 0.91, green: 0.95, blue: 1.00 }; // #E8F1FF
const HEADER_TEXT = { red: 0.13, green: 0.24, blue: 0.38 }; // #213D61
const BODY_TEXT = { red: 0.20, green: 0.25, blue: 0.32 }; // #334052
const ALT_ROW = { red: 0.965, green: 0.980, blue: 0.996 }; // #F7FAFE
const BORDER = { red: 0.87, green: 0.90, blue: 0.94 }; // #DEE6F0

const COLUMN_WIDTHS = [
  190, 220, 220, 225, 105, 110, 120, 205,
  145, 145, 145, 145, 145,
  ...Array.from({ length: 15 }, () => 88),
  115,
];

/**
 * Applies a calm, light-blue layout to the Website tab.
 * Cell values are never changed. Existing visual formatting, banding and
 * conditional formatting inside A:AC are intentionally replaced.
 */
async function applyLightSheetDesign(sheets, spreadsheetId, sheetId, tabName) {
  const metadata = await sheets.spreadsheets.get({
    spreadsheetId,
    fields: 'sheets(properties(sheetId,title,gridProperties),bandedRanges,conditionalFormats)',
  });

  const target = (metadata.data.sheets || []).find(
    (item) => item.properties && item.properties.sheetId === sheetId,
  );
  if (!target) throw new Error(`Không tìm thấy tab ${tabName} để định dạng.`);

  const currentGrid = target.properties.gridProperties || {};
  const rowCount = Math.max(Number(currentGrid.rowCount) || 1000, 5000);
  const columnCount = Math.max(Number(currentGrid.columnCount) || 26, 29);
  const requests = [];

  // Remove existing banding and conditional rules so repeated health checks
  // do not stack duplicate visual rules.
  for (const band of target.bandedRanges || []) {
    if (band.bandedRangeId !== undefined) {
      requests.push({ deleteBanding: { bandedRangeId: band.bandedRangeId } });
    }
  }
  const oldRules = target.conditionalFormats || [];
  for (let index = oldRules.length - 1; index >= 0; index -= 1) {
    requests.push({ deleteConditionalFormatRule: { sheetId, index } });
  }

  requests.push({
    updateSheetProperties: {
      properties: {
        sheetId,
        tabColor: { red: 0.48, green: 0.68, blue: 0.88 },
        gridProperties: {
          rowCount,
          columnCount,
          frozenRowCount: 1,
          hideGridlines: false,
        },
      },
      fields: 'tabColor,gridProperties.rowCount,gridProperties.columnCount,gridProperties.frozenRowCount,gridProperties.hideGridlines',
    },
  });

  // Clear the old dark fills / text styling across the data table only.
  // This clears formatting, not values, formulas or notes.
  requests.push({
    repeatCell: {
      range: { sheetId, startRowIndex: 0, endRowIndex: rowCount, startColumnIndex: 0, endColumnIndex: 29 },
      cell: { userEnteredFormat: {} },
      fields: 'userEnteredFormat',
    },
  });

  requests.push({
    addBanding: {
      bandedRange: {
        range: { sheetId, startRowIndex: 0, endRowIndex: rowCount, startColumnIndex: 0, endColumnIndex: 29 },
        rowProperties: {
          headerColor: HEADER_COLOR,
          firstBandColor: { red: 1, green: 1, blue: 1 },
          secondBandColor: ALT_ROW,
        },
      },
    },
  });

  // General body typography and subtle row separators.
  requests.push({
    repeatCell: {
      range: { sheetId, startRowIndex: 1, endRowIndex: rowCount, startColumnIndex: 0, endColumnIndex: 29 },
      cell: {
        userEnteredFormat: {
          textFormat: { fontFamily: 'Arial', fontSize: 10, foregroundColor: BODY_TEXT },
          verticalAlignment: 'MIDDLE',
          wrapStrategy: 'CLIP',
          borders: { bottom: { style: 'SOLID', color: BORDER } },
        },
      },
      fields: 'userEnteredFormat.textFormat,userEnteredFormat.verticalAlignment,userEnteredFormat.wrapStrategy,userEnteredFormat.borders.bottom',
    },
  });

  // Header: pale blue, dark readable text, taller row, soft blue underline.
  requests.push({
    repeatCell: {
      range: { sheetId, startRowIndex: 0, endRowIndex: 1, startColumnIndex: 0, endColumnIndex: 29 },
      cell: {
        userEnteredFormat: {
          backgroundColor: HEADER_COLOR,
          textFormat: { fontFamily: 'Arial', fontSize: 10, bold: true, foregroundColor: HEADER_TEXT },
          horizontalAlignment: 'CENTER',
          verticalAlignment: 'MIDDLE',
          wrapStrategy: 'WRAP',
          borders: { bottom: { style: 'SOLID_MEDIUM', color: { red: 0.62, green: 0.76, blue: 0.91 } } },
        },
      },
      fields: 'userEnteredFormat.backgroundColor,userEnteredFormat.textFormat,userEnteredFormat.horizontalAlignment,userEnteredFormat.verticalAlignment,userEnteredFormat.wrapStrategy,userEnteredFormat.borders.bottom',
    },
  });

  // Align columns by their content type.
  const alignmentRanges = [
    { start: 0, end: 1, alignment: 'CENTER' },
    { start: 1, end: 3, alignment: 'CENTER' },
    { start: 3, end: 4, alignment: 'LEFT' },
    { start: 4, end: 7, alignment: 'CENTER' },
    { start: 7, end: 8, alignment: 'LEFT' },
    { start: 8, end: 29, alignment: 'CENTER' },
  ];
  for (const item of alignmentRanges) {
    requests.push({
      repeatCell: {
        range: { sheetId, startRowIndex: 1, endRowIndex: rowCount, startColumnIndex: item.start, endColumnIndex: item.end },
        cell: { userEnteredFormat: { horizontalAlignment: item.alignment } },
        fields: 'userEnteredFormat.horizontalAlignment',
      },
    });
  }

  requests.push({
    updateDimensionProperties: {
      range: { sheetId, dimension: 'ROWS', startIndex: 0, endIndex: 1 },
      properties: { pixelSize: 54 },
      fields: 'pixelSize',
    },
  });
  requests.push({
    updateDimensionProperties: {
      range: { sheetId, dimension: 'ROWS', startIndex: 1, endIndex: Math.min(rowCount, 1000) },
      properties: { pixelSize: 32 },
      fields: 'pixelSize',
    },
  });

  COLUMN_WIDTHS.forEach((pixelSize, index) => {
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
      filter: { range: { sheetId, startRowIndex: 0, endRowIndex: rowCount, startColumnIndex: 0, endColumnIndex: 29 } },
    },
  });

  // Repeated attempts are softly highlighted in amber; saved status in green.
  requests.push({
    addConditionalFormatRule: {
      index: 0,
      rule: {
        ranges: [{ sheetId, startRowIndex: 1, endRowIndex: rowCount, startColumnIndex: 5, endColumnIndex: 6 }],
        booleanRule: {
          condition: { type: 'TEXT_EQ', values: [{ userEnteredValue: 'Có' }] },
          format: { backgroundColor: { red: 1, green: 0.96, blue: 0.87 }, textFormat: { foregroundColor: { red: 0.55, green: 0.34, blue: 0.08 }, bold: true } },
        },
      },
    },
  });
  requests.push({
    addConditionalFormatRule: {
      index: 1,
      rule: {
        ranges: [{ sheetId, startRowIndex: 1, endRowIndex: rowCount, startColumnIndex: 28, endColumnIndex: 29 }],
        booleanRule: {
          condition: { type: 'TEXT_EQ', values: [{ userEnteredValue: 'Đã lưu' }] },
          format: { backgroundColor: { red: 0.90, green: 0.97, blue: 0.92 }, textFormat: { foregroundColor: { red: 0.12, green: 0.42, blue: 0.25 }, bold: true } },
        },
      },
    },
  });
  requests.push({
    addConditionalFormatRule: {
      index: 2,
      rule: {
        ranges: [{ sheetId, startRowIndex: 1, endRowIndex: rowCount, startColumnIndex: 8, endColumnIndex: 13 }],
        gradientRule: {
          minpoint: { type: 'NUMBER', value: '0', color: { red: 1, green: 1, blue: 1 } },
          midpoint: { type: 'NUMBER', value: '1.5', color: { red: 1, green: 0.97, blue: 0.87 } },
          maxpoint: { type: 'NUMBER', value: '3', color: { red: 0.88, green: 0.96, blue: 0.91 } },
        },
      },
    },
  });

  await sheets.spreadsheets.batchUpdate({
    spreadsheetId,
    requestBody: { requests },
  });

  return {
    applied: true,
    style: 'Tự Học Lab · Light Blue',
    formattedColumns: 29,
    formattedRows: rowCount,
  };
}

module.exports = { applyLightSheetDesign };
