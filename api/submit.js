const { google } = require('googleapis');

const SPREADSHEET_ID = process.env.GOOGLE_SPREADSHEET_ID || '1FxPRYdm5_PhLyQkMgyEpypOkF8vjdvsqeO0AMT-QibM';
const TAB_NAME = process.env.GOOGLE_SHEET_TAB || 'Website';
const GROUP_NAMES = [
  'Chưa dám nói',
  'Chưa quen dùng',
  'Chưa có chỗ dùng',
  'Chưa giữ được nhịp',
  'Chưa biết điều chỉnh',
];
const HEADERS = [
  'Thời gian hoàn thành (UTC)',
  'Mã lượt làm bài',
  'Mã người dùng ẩn danh',
  'Email',
  'Lần làm thứ',
  'Lượt lặp lại?',
  'Tổng câu đã chọn',
  'Nút thắt ưu tiên',
  ...GROUP_NAMES.map((name) => `Điểm - ${name}`),
  ...Array.from({ length: 15 }, (_, index) => `Câu ${String(index + 1).padStart(2, '0')}`),
  'Trạng thái',
];

let sheetsClient;

function sheetRange(a1) {
  // Escape a single quote in a sheet title according to A1 notation.
  const safeTitle = TAB_NAME.replace(/'/g, "''");
  return `'${safeTitle}'!${a1}`;
}

async function getSheets() {
  if (sheetsClient) return sheetsClient;

  const rawCredentials = process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
  if (!rawCredentials) {
    throw new Error('Missing GOOGLE_SERVICE_ACCOUNT_JSON environment variable.');
  }

  const credentials = JSON.parse(rawCredentials);
  const auth = new google.auth.GoogleAuth({
    credentials,
    scopes: ['https://www.googleapis.com/auth/spreadsheets'],
  });

  sheetsClient = google.sheets({ version: 'v4', auth });
  return sheetsClient;
}

async function ensureTab(sheets) {
  const metadata = await sheets.spreadsheets.get({
    spreadsheetId: SPREADSHEET_ID,
    fields: 'sheets.properties',
  });

  let sheet = (metadata.data.sheets || []).find(
    (item) => item.properties.title === TAB_NAME,
  );

  if (!sheet) {
    const created = await sheets.spreadsheets.batchUpdate({
      spreadsheetId: SPREADSHEET_ID,
      requestBody: {
        requests: [{
          addSheet: {
            properties: {
              title: TAB_NAME,
              gridProperties: { frozenRowCount: 1 },
            },
          },
        }],
      },
    });
    sheet = created.data.replies[0].addSheet;
  }

  const headerResponse = await sheets.spreadsheets.values.get({
    spreadsheetId: SPREADSHEET_ID,
    range: sheetRange('A1:AC1'),
  });

  const hasHeader = Boolean(
    headerResponse.data.values && headerResponse.data.values[0] && headerResponse.data.values[0].length,
  );

  if (!hasHeader) {
    await sheets.spreadsheets.values.update({
      spreadsheetId: SPREADSHEET_ID,
      range: sheetRange('A1:AC1'),
      valueInputOption: 'RAW',
      requestBody: { values: [HEADERS] },
    });

    const sheetId = sheet.properties.sheetId;
    await sheets.spreadsheets.batchUpdate({
      spreadsheetId: SPREADSHEET_ID,
      requestBody: {
        requests: [
          {
            updateSheetProperties: {
              properties: { sheetId, gridProperties: { frozenRowCount: 1 } },
              fields: 'gridProperties.frozenRowCount',
            },
          },
          {
            repeatCell: {
              range: { sheetId, startRowIndex: 0, endRowIndex: 1 },
              cell: {
                userEnteredFormat: {
                  backgroundColor: { red: 0.12, green: 0.20, blue: 0.29 },
                  textFormat: {
                    foregroundColor: { red: 1, green: 1, blue: 1 },
                    bold: true,
                  },
                  horizontalAlignment: 'CENTER',
                  verticalAlignment: 'MIDDLE',
                  wrapStrategy: 'WRAP',
                },
              },
              fields: 'userEnteredFormat(backgroundColor,textFormat,horizontalAlignment,verticalAlignment,wrapStrategy)',
            },
          },
          {
            setBasicFilter: {
              filter: { range: { sheetId, startRowIndex: 0, endColumnIndex: HEADERS.length } },
            },
          },
          {
            autoResizeDimensions: {
              dimensions: { sheetId, dimension: 'COLUMNS', startIndex: 0, endIndex: HEADERS.length },
            },
          },
          {
            updateDimensionProperties: {
              range: { sheetId, dimension: 'COLUMNS', startIndex: 0, endIndex: 1 },
              properties: { pixelSize: 185 },
              fields: 'pixelSize',
            },
          },
          {
            updateDimensionProperties: {
              range: { sheetId, dimension: 'COLUMNS', startIndex: 1, endIndex: 4 },
              properties: { pixelSize: 190 },
              fields: 'pixelSize',
            },
          },
          {
            updateDimensionProperties: {
              range: { sheetId, dimension: 'COLUMNS', startIndex: 7, endIndex: 8 },
              properties: { pixelSize: 190 },
              fields: 'pixelSize',
            },
          },
        ],
      },
    });
  }

  return sheet;
}

function validateAnswers(answers) {
  return Array.isArray(answers)
    && answers.length === 5
    && answers.every((group) => (
      Array.isArray(group)
      && group.length === 3
      && group.every((answer) => typeof answer === 'boolean')
    ));
}

function isValidEmail(email) {
  return typeof email === 'string'
    && email.length <= 120
    && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

async function findAttempt(sheets, attemptId) {
  const response = await sheets.spreadsheets.values.get({
    spreadsheetId: SPREADSHEET_ID,
    range: sheetRange('A2:AC'),
  });
  const rows = response.data.values || [];
  const index = rows.findIndex((row) => row[1] === attemptId);

  if (index === -1) return null;
  return { rowNumber: index + 2, rows, row: rows[index] };
}

function makeResultRow({ timestamp, attemptId, visitorId, email, attemptNo, scores, answers, priority }) {
  return [
    timestamp,
    attemptId,
    visitorId,
    email || '',
    attemptNo,
    attemptNo > 1 ? 'Có' : 'Không',
    scores.reduce((sum, score) => sum + score, 0),
    priority || '',
    ...scores,
    ...answers.flat().map((answer) => (answer ? 'Có' : 'Không')),
    'Đã lưu',
  ];
}

function sendError(res, statusCode, message) {
  return res.status(statusCode).json({ ok: false, error: message });
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return sendError(res, 405, 'Phương thức không được hỗ trợ.');
  }

  // Reject browser requests initiated by a different site. This still allows
  // same-origin requests on production and Vercel preview deployments.
  const origin = req.headers.origin;
  const requestHost = (req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  if (origin && requestHost) {
    try {
      if (new URL(origin).host !== requestHost) {
        return sendError(res, 403, 'Nguồn gửi yêu cầu không được phép.');
      }
    } catch (_) {
      return sendError(res, 403, 'Nguồn gửi yêu cầu không hợp lệ.');
    }
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return sendError(res, 400, 'Dữ liệu gửi lên không hợp lệ.');
    }

    const sheets = await getSheets();
    await ensureTab(sheets);

    if (body.action === 'saveResult') {
      const { attemptId, visitorId, answers, scores, totalSelected, priority } = body;

      if (
        typeof attemptId !== 'string' || !attemptId.trim() || attemptId.length > 100
        || typeof visitorId !== 'string' || !visitorId.trim() || visitorId.length > 120
        || !validateAnswers(answers)
      ) {
        return sendError(res, 400, 'Dữ liệu bài làm không hợp lệ.');
      }

      const expectedScores = answers.map((group) => group.filter(Boolean).length);
      const validScores = Array.isArray(scores)
        && scores.length === 5
        && scores.every((score, index) => Number.isInteger(score) && score === expectedScores[index]);
      const expectedTotal = expectedScores.reduce((sum, score) => sum + score, 0);
      const validPriority = typeof priority === 'string'
        && (priority === '' || GROUP_NAMES.includes(priority));

      if (!validScores || totalSelected !== expectedTotal || !validPriority) {
        return sendError(res, 400, 'Điểm số hoặc nút thắt ưu tiên không khớp câu trả lời.');
      }

      const found = await findAttempt(sheets, attemptId);
      if (found) {
        // Re-rendering results or changing the selected priority updates the same attempt.
        const preservedEmail = found.row[3] || '';
        const preservedAttemptNo = Number(found.row[4]) || 1;
        const timestamp = found.row[0] || new Date().toISOString();
        const row = makeResultRow({
          timestamp,
          attemptId,
          visitorId,
          email: preservedEmail,
          attemptNo: preservedAttemptNo,
          scores: expectedScores,
          answers,
          priority,
        });

        await sheets.spreadsheets.values.update({
          spreadsheetId: SPREADSHEET_ID,
          range: sheetRange(`A${found.rowNumber}:AC${found.rowNumber}`),
          valueInputOption: 'RAW',
          requestBody: { values: [row] },
        });

        return res.status(200).json({
          ok: true,
          updated: true,
          attemptNo: preservedAttemptNo,
          isRepeat: preservedAttemptNo > 1,
        });
      }

      const visitorRows = await sheets.spreadsheets.values.get({
        spreadsheetId: SPREADSHEET_ID,
        range: sheetRange('C2:C'),
      });
      const previousAttempts = (visitorRows.data.values || [])
        .filter((row) => row[0] === visitorId).length;
      const attemptNo = previousAttempts + 1;
      const row = makeResultRow({
        timestamp: new Date().toISOString(),
        attemptId,
        visitorId,
        email: '',
        attemptNo,
        scores: expectedScores,
        answers,
        priority,
      });

      await sheets.spreadsheets.values.append({
        spreadsheetId: SPREADSHEET_ID,
        range: sheetRange('A:AC'),
        valueInputOption: 'RAW',
        insertDataOption: 'INSERT_ROWS',
        requestBody: { values: [row] },
      });

      return res.status(200).json({ ok: true, attemptNo, isRepeat: attemptNo > 1 });
    }

    if (body.action === 'updateEmail') {
      const { attemptId, email } = body;
      if (typeof attemptId !== 'string' || !attemptId.trim() || attemptId.length > 100 || !isValidEmail(email)) {
        return sendError(res, 400, 'Email hoặc mã lượt làm bài không hợp lệ.');
      }

      const found = await findAttempt(sheets, attemptId);
      if (!found) return sendError(res, 404, 'Không tìm thấy lượt làm bài.');

      const normalizedEmail = email.trim().toLowerCase();
      const previousEmailAttempts = found.rows.filter((row, index) => (
        index + 2 !== found.rowNumber
        && (row[3] || '').trim().toLowerCase() === normalizedEmail
      )).length;
      const existingAttemptNo = Number(found.row[4]) || 1;
      const attemptNo = Math.max(existingAttemptNo, previousEmailAttempts + 1);

      await sheets.spreadsheets.values.batchUpdate({
        spreadsheetId: SPREADSHEET_ID,
        valueInputOption: 'RAW',
        requestBody: {
          data: [
            { range: sheetRange(`D${found.rowNumber}`), values: [[email.trim()]] },
            { range: sheetRange(`E${found.rowNumber}:F${found.rowNumber}`), values: [[attemptNo, attemptNo > 1 ? 'Có' : 'Không']] },
          ],
        },
      });

      return res.status(200).json({ ok: true, attemptNo, isRepeat: attemptNo > 1 });
    }

    return sendError(res, 400, 'Yêu cầu không được hỗ trợ.');
  } catch (error) {
    console.error('Tự Học Lab Sheets API error:', error);
    return sendError(
      res,
      500,
      'Máy chủ chưa thể ghi dữ liệu vào Google Sheets. Hãy kiểm tra Environment Variables và quyền Editor của Service Account.',
    );
  }
};
