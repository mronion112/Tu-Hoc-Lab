const { google } = require('googleapis');
const { QUIZ_TAB, EMAIL_TAB } = require('../lib/sheet-schema');
const { ensureTabs, applySheetDesign } = require('../lib/sheet-design');

const SPREADSHEET_ID = process.env.GOOGLE_SPREADSHEET_ID || '';

function classifyGoogleError(error) {
  const status = Number(error && (error.response && error.response.status || error.code)) || 0;
  const message = String(error && error.message || '').toLowerCase();
  const reason = String(error && error.errors && error.errors[0] && error.errors[0].reason || '').toLowerCase();
  const combined = `${message} ${reason}`;

  if (/invalid_grant|invalid jwt|signature|private key|no key found|invalid pem/.test(combined)) {
    return {
      code: 'GOOGLE_CREDENTIALS_INVALID',
      message: 'Google từ chối Service Account key. Hãy tạo key JSON mới, cập nhật GOOGLE_SERVICE_ACCOUNT_JSON và redeploy.',
    };
  }
  if (/missing google_service_account_json/.test(message)) {
    return {
      code: 'MISSING_SERVICE_ACCOUNT_JSON',
      message: 'Vercel chưa có biến GOOGLE_SERVICE_ACCOUNT_JSON trong môi trường deployment này.',
    };
  }
  if (/not valid json|unexpected token|json at position/.test(message)) {
    return {
      code: 'INVALID_SERVICE_ACCOUNT_JSON',
      message: 'GOOGLE_SERVICE_ACCOUNT_JSON không phải JSON hợp lệ. Hãy dán nguyên file JSON tải từ Google Cloud, không thêm dấu gạch chéo ở cuối dòng hay dấu nháy bao ngoài.',
    };
  }
  if (status === 403 && /accessnotconfigured|has not been used|disabled|not enabled|service_disabled/.test(combined)) {
    return {
      code: 'SHEETS_API_NOT_ENABLED',
      message: 'Google Sheets API chưa được bật trong Google Cloud Project ghi trong Service Account JSON. Hãy bật API trong đúng project đó rồi chờ một chút và kiểm tra lại.',
    };
  }
  if (status === 403) {
    return {
      code: 'SHEET_PERMISSION_DENIED',
      message: 'Google xác thực được Service Account nhưng từ chối quyền thao tác. Kiểm tra đúng client_email đã được Share spreadsheet với quyền Editor.',
    };
  }
  if (status === 404) {
    return {
      code: 'SPREADSHEET_NOT_FOUND_OR_NOT_SHARED',
      message: 'Google không tìm thấy spreadsheet hoặc Service Account không được cấp quyền trên đúng file. Kiểm tra Spreadsheet ID và email client_email đã được Share đúng file với quyền Editor.',
    };
  }
  if (status === 401) {
    return {
      code: 'GOOGLE_AUTH_FAILED',
      message: 'Google từ chối thông tin xác thực. Tạo Service Account key JSON mới, cập nhật Vercel và redeploy.',
    };
  }
  if (/missing google_spreadsheet_id/.test(message)) {
    return {
      code: 'MISSING_SPREADSHEET_ID',
      message: 'Thiếu GOOGLE_SPREADSHEET_ID trên Vercel.',
    };
  }
  return {
    code: status ? `GOOGLE_API_${status}` : 'GOOGLE_CONNECTION_FAILED',
    message: 'Không hoàn thành được bước gọi Google Sheets API. Dùng requestId để đối chiếu Runtime Logs trên Vercel.',
  };
}

function send(res, status, payload) {
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  return res.status(status).json(payload);
}

module.exports = async (req, res) => {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return send(res, 405, { ok: false, error: 'Chỉ hỗ trợ GET.' });
  }

  const requestId = `health-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const checks = {
    function: true,
    environment: {
      GOOGLE_SERVICE_ACCOUNT_JSON: Boolean(process.env.GOOGLE_SERVICE_ACCOUNT_JSON),
      GOOGLE_SPREADSHEET_ID: Boolean(SPREADSHEET_ID),
    },
    credentialsJsonValid: false,
    serviceAccountFieldsValid: false,
    googleAuthentication: false,
    spreadsheetReadable: false,
    spreadsheetWritable: false,
    quizTabExists: false,
    quizHeaderExists: false,
    emailTabExists: false,
    emailHeaderExists: false,
    sheetDesignApplied: false,
  };

  try {
    if (!SPREADSHEET_ID) throw new Error('Missing GOOGLE_SPREADSHEET_ID environment variable.');
    const raw = process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
    if (!raw) throw new Error('Missing GOOGLE_SERVICE_ACCOUNT_JSON environment variable.');

    let credentials;
    try {
      credentials = JSON.parse(raw);
      // A normal downloaded JSON contains escaped newlines; JSON.parse already decodes them.
      // This also repairs a value that was double-escaped before being pasted into Vercel.
      if (credentials && typeof credentials.private_key === 'string') {
        credentials.private_key = credentials.private_key.replace(/\\n/g, '\n');
      }
      checks.credentialsJsonValid = true;
    } catch (_) {
      const error = new Error('GOOGLE_SERVICE_ACCOUNT_JSON is not valid JSON.');
      error.code = 'INVALID_SERVICE_ACCOUNT_JSON';
      throw error;
    }

    if (
      !credentials
      || credentials.type !== 'service_account'
      || typeof credentials.client_email !== 'string'
      || typeof credentials.private_key !== 'string'
      || !credentials.client_email.includes('@')
      || !credentials.private_key.includes('BEGIN PRIVATE KEY')
    ) {
      const error = new Error('Service Account JSON is missing required fields.');
      error.code = 'INVALID_SERVICE_ACCOUNT_FIELDS';
      throw error;
    }
    checks.serviceAccountFieldsValid = true;

    const auth = new google.auth.GoogleAuth({
      credentials,
      scopes: ['https://www.googleapis.com/auth/spreadsheets'],
    });
    const authClient = await auth.getClient();
    await authClient.getAccessToken();
    checks.googleAuthentication = true;

    const sheets = google.sheets({ version: 'v4', auth });
    const metadata = await sheets.spreadsheets.get({
      spreadsheetId: SPREADSHEET_ID,
      fields: 'spreadsheetId,properties.title,sheets.properties.sheetId,sheets.properties.title,sheets.properties.gridProperties.frozenRowCount',
    });
    checks.spreadsheetReadable = true;

    const spreadsheetTitle = metadata.data.properties && metadata.data.properties.title || null;

    // Creates missing tabs/headers if needed, then refreshes the template styling.
    // Cell values are never changed; existing data rows stay intact.
    const targets = await ensureTabs(sheets, SPREADSHEET_ID);
    const quizTarget = targets.find((target) => target.title === QUIZ_TAB);
    const emailTarget = targets.find((target) => target.title === EMAIL_TAB);
    checks.quizTabExists = Boolean(quizTarget);
    checks.quizHeaderExists = Boolean(quizTarget);
    checks.emailTabExists = Boolean(emailTarget);
    checks.emailHeaderExists = Boolean(emailTarget);

    const design = await applySheetDesign(sheets, SPREADSHEET_ID, targets);
    checks.sheetDesignApplied = Boolean(design.applied);

    // Verify write permission without changing any sheet data: rewrite its existing frozen-row count.
    const probeSheet = metadata.data.sheets && metadata.data.sheets[0];
    if (probeSheet && probeSheet.properties && Number.isInteger(probeSheet.properties.sheetId)) {
      const frozenRows = Number(
        probeSheet.properties.gridProperties && probeSheet.properties.gridProperties.frozenRowCount || 0,
      );
      await sheets.spreadsheets.batchUpdate({
        spreadsheetId: SPREADSHEET_ID,
        requestBody: {
          requests: [{
            updateSheetProperties: {
              properties: {
                sheetId: probeSheet.properties.sheetId,
                gridProperties: { frozenRowCount: frozenRows },
              },
              fields: 'gridProperties.frozenRowCount',
            },
          }],
        },
      });
      checks.spreadsheetWritable = true;
    }

    const ok = checks.spreadsheetReadable && checks.spreadsheetWritable;
    return send(res, ok ? 200 : 503, {
      ok,
      requestId,
      checkedAt: new Date().toISOString(),
      serviceAccount: credentials.client_email.replace(/^(.{2}).*(@.*)$/, '$1***$2'),
      spreadsheet: {
        title: spreadsheetTitle,
        idSuffix: SPREADSHEET_ID.slice(-6),
      },
      sheetDesign: {
        applied: checks.sheetDesignApplied,
        name: 'Tự Học Lab · Playbook Blue & Rose',
        sheets: design.sheets,
        note: 'Chỉ thay đổi định dạng và hàng tiêu đề theo mẫu báo cáo; dữ liệu hiện có được giữ nguyên.',
      },
      tabs: {
        quiz: {
          name: QUIZ_TAB,
          existed: Boolean(quizTarget && quizTarget.existed),
          headersReady: checks.quizHeaderExists,
        },
        email: {
          name: EMAIL_TAB,
          existed: Boolean(emailTarget && emailTarget.existed),
          headersReady: checks.emailHeaderExists,
        },
      },
      checks,
      message: ok
        ? 'Kết nối Google Sheets thành công. Hai tab Bài test hoàn thành và Email nhận quà đã sẵn sàng theo mẫu báo cáo; dữ liệu hiện có được giữ nguyên.'
        : 'Đọc được spreadsheet nhưng chưa xác nhận được quyền chỉnh sửa.',
    });
  } catch (error) {
    const classified = classifyGoogleError(error);
    if (error && error.code === 'INVALID_SERVICE_ACCOUNT_FIELDS') {
      classified.code = 'INVALID_SERVICE_ACCOUNT_FIELDS';
      classified.message = 'JSON thiếu hoặc sai type, client_email, private_key. Hãy dùng nguyên file JSON key mới của Service Account.';
    }
    console.error(JSON.stringify({
      event: 'tu_hoc_lab_health_check_failed',
      requestId,
      errorCode: classified.code,
      message: String(error && error.message || 'Unknown error').slice(0, 1000),
      googleStatus: error && error.response && error.response.status || null,
      googleCode: error && error.code || null,
      googleReason: error && error.errors && error.errors[0] && error.errors[0].reason || null,
    }));
    return send(res, 503, {
      ok: false,
      requestId,
      checks,
      errorCode: classified.code,
      message: classified.message,
    });
  }
};
