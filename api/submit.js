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

  let credentials;
  try {
    credentials = JSON.parse(rawCredentials);
    // Handle environments where the private key was pasted with literal \\n sequences.
    if (credentials && typeof credentials.private_key === 'string') {
      credentials.private_key = credentials.private_key.replace(/\\n/g, '\n');
    }
  } catch (error) {
    throw new Error('GOOGLE_SERVICE_ACCOUNT_JSON is not valid JSON. Copy the complete downloaded service-account JSON file into Vercel without extra backslashes or quote wrappers.');
  }
  if (!credentials || credentials.type !== 'service_account' || !credentials.client_email || !credentials.private_key) {
    throw new Error('GOOGLE_SERVICE_ACCOUNT_JSON is missing type, client_email, or private_key.');
  }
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


function classifyGoogleError(error) {
  const status = Number(error && (error.response && error.response.status || error.code)) || 0;
  const message = String(error && error.message || '').toLowerCase();
  const reason = String(error && error.errors && error.errors[0] && error.errors[0].reason || '').toLowerCase();
  const combined = `${message} ${reason}`;
  if (/invalid_grant|invalid jwt|signature|private key|no key found|invalid pem/.test(combined)) {
    return { code: 'GOOGLE_CREDENTIALS_INVALID', message: 'Google từ chối Service Account key. Hãy thay bằng JSON key mới trên Vercel và redeploy.' };
  }
  if (/missing google_service_account_json/.test(message)) {
    return { code: 'MISSING_SERVICE_ACCOUNT_JSON', message: 'Vercel chưa có GOOGLE_SERVICE_ACCOUNT_JSON trong môi trường deployment này.' };
  }
  if (/not valid json/.test(message)) {
    return { code: 'INVALID_SERVICE_ACCOUNT_JSON', message: 'GOOGLE_SERVICE_ACCOUNT_JSON không hợp lệ. Hãy dán nguyên file JSON key mới, không thêm dấu gạch chéo cuối dòng.' };
  }
  if (/missing type, client_email, or private_key/.test(message)) {
    return { code: 'INVALID_SERVICE_ACCOUNT_FIELDS', message: 'JSON không phải key Service Account hợp lệ hoặc thiếu type, client_email, private_key.' };
  }
  if (status === 403 && /accessnotconfigured|has not been used|disabled|not enabled|service_disabled/.test(combined)) {
    return { code: 'SHEETS_API_NOT_ENABLED', message: 'Google Sheets API chưa được bật trong đúng Google Cloud Project của Service Account.' };
  }
  if (status === 403) {
    return { code: 'SHEET_PERMISSION_DENIED', message: 'Service Account chưa có quyền Editor trên spreadsheet này. Kiểm tra client_email và quyền chia sẻ.' };
  }
  if (status === 404) {
    return { code: 'SPREADSHEET_NOT_FOUND_OR_NOT_SHARED', message: 'Không tìm thấy spreadsheet hoặc Service Account chưa được chia sẻ đúng file. Kiểm tra Spreadsheet ID và quyền Editor.' };
  }
  if (status === 401) {
    return { code: 'GOOGLE_AUTH_FAILED', message: 'Google từ chối xác thực Service Account. Hãy thay bằng JSON key mới và redeploy.' };
  }
  return { code: status ? `GOOGLE_API_${status}` : 'GOOGLE_CONNECTION_FAILED', message: 'Chưa kết nối được Google Sheets. Mở /api/health để xem bước kiểm tra bị lỗi.' };
}

function sendError(res, statusCode, message, errorCode) {
  return res.status(statusCode).json({ ok: false, error: message, ...(errorCode ? { errorCode } : {}) });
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
    const requestId = `submit-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const classified = classifyGoogleError(error);
    console.error(JSON.stringify({
      event: 'tu_hoc_lab_sheets_api_error',
      requestId,
      errorCode: classified.code,
      message: String(error && error.message || 'Unknown error').slice(0, 1200),
      googleStatus: error && error.response && error.response.status || null,
      googleCode: error && error.code || null,
      googleReason: error && error.errors && error.errors[0] && error.errors[0].reason || null,
    }));
    return sendError(res, 503, classified.message, classified.code);
  }
};
