const { google } = require('googleapis');
const { QUIZ_TAB, EMAIL_TAB, GROUP_NAMES } = require('../lib/sheet-schema');
const { ensureTabs, applySheetDesign, sheetRange } = require('../lib/sheet-design');

const SPREADSHEET_ID = process.env.GOOGLE_SPREADSHEET_ID || '1FxPRYdm5_PhLyQkMgyEpypOkF8vjdvsqeO0AMT-QibM';

let sheetsClient;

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

async function saveResult(sheets, body) {
  const { answers, priority, completedAt } = body;
  const validCompletedAt = typeof completedAt === 'string'
    && completedAt.length <= 40
    && !Number.isNaN(Date.parse(completedAt));
  const validPriority = typeof priority === 'string'
    && (priority === '' || GROUP_NAMES.includes(priority));

  if (!validCompletedAt || !validateAnswers(answers) || !validPriority) {
    return { status: 400, payload: { ok: false, error: 'Dữ liệu bài làm không hợp lệ.' } };
  }

  const timestamp = new Date(completedAt).toISOString();
  const scores = answers.map((group) => group.filter(Boolean).length);
  const row = [
    timestamp,
    priority,
    ...scores,
    ...answers.flat().map((answer) => (answer ? 'Có' : 'Không')),
  ];

  const existing = await sheets.spreadsheets.values.get({
    spreadsheetId: SPREADSHEET_ID,
    range: sheetRange(QUIZ_TAB, 'A2:A'),
  });
  const rows = existing.data.values || [];
  const index = rows.findIndex((item) => item[0] === timestamp);

  if (index !== -1) {
    const rowNumber = index + 2;
    await sheets.spreadsheets.values.update({
      spreadsheetId: SPREADSHEET_ID,
      range: sheetRange(QUIZ_TAB, `A${rowNumber}:V${rowNumber}`),
      valueInputOption: 'RAW',
      requestBody: { values: [row] },
    });
    return { status: 200, payload: { ok: true, updated: true } };
  }

  await sheets.spreadsheets.values.append({
    spreadsheetId: SPREADSHEET_ID,
    range: sheetRange(QUIZ_TAB, 'A:V'),
    valueInputOption: 'RAW',
    insertDataOption: 'INSERT_ROWS',
    requestBody: { values: [row] },
  });

  return { status: 200, payload: { ok: true, updated: false } };
}

async function saveEmail(sheets, body) {
  const { email, name } = body;
  const validName = name === undefined
    || (typeof name === 'string' && name.trim().length <= 80);

  if (!isValidEmail(email) || !validName) {
    return { status: 400, payload: { ok: false, error: 'Email hoặc tên không hợp lệ.' } };
  }

  const emailValue = email.trim();
  const nameValue = typeof name === 'string' ? name.trim() : '';
  const normalizedEmail = emailValue.toLowerCase();

  const existing = await sheets.spreadsheets.values.get({
    spreadsheetId: SPREADSHEET_ID,
    range: sheetRange(EMAIL_TAB, 'A2:C'),
  });
  const rows = existing.data.values || [];
  const index = rows.findIndex(
    (row) => String(row[1] || '').trim().toLowerCase() === normalizedEmail,
  );
  const timestamp = new Date().toISOString();

  if (index !== -1) {
    const rowNumber = index + 2;
    const existingName = nameValue || String(rows[index][2] || '').trim();
    await sheets.spreadsheets.values.update({
      spreadsheetId: SPREADSHEET_ID,
      range: sheetRange(EMAIL_TAB, `A${rowNumber}:C${rowNumber}`),
      valueInputOption: 'RAW',
      requestBody: { values: [[timestamp, emailValue, existingName]] },
    });
    return { status: 200, payload: { ok: true, updated: true } };
  }

  await sheets.spreadsheets.values.append({
    spreadsheetId: SPREADSHEET_ID,
    range: sheetRange(EMAIL_TAB, 'A:C'),
    valueInputOption: 'RAW',
    insertDataOption: 'INSERT_ROWS',
    requestBody: { values: [[timestamp, emailValue, nameValue]] },
  });

  return { status: 200, payload: { ok: true, updated: false } };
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
    const targets = await ensureTabs(sheets, SPREADSHEET_ID);
    const changedTargets = targets.filter((target) => target.headersWritten);
    if (changedTargets.length) {
      await applySheetDesign(sheets, SPREADSHEET_ID, changedTargets);
    }

    if (body.action === 'saveResult') {
      const result = await saveResult(sheets, body);
      return res.status(result.status).json(result.payload);
    }

    if (body.action === 'saveEmail') {
      const result = await saveEmail(sheets, body);
      return res.status(result.status).json(result.payload);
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
