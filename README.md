# Tự Học Lab

Project triển khai trực tiếp lên **Vercel**. Giao diện chính nằm trong `index.html`; API ghi kết quả nằm trong `api/submit.js`; endpoint chẩn đoán kết nối nằm trong `api/health.js`.

## Cấu trúc project

```text
Tự Học Lab/
├── index.html              # Website bài test
├── api/
│   ├── submit.js           # Vercel Node.js Function ghi/cập nhật kết quả
│   └── health.js           # Kiểm tra kết nối; đồng thời áp dụng giao diện sáng cho Sheet
├── lib/
│   └── light-sheet-design.js # Bộ định dạng Google Sheets màu sáng
├── package.json            # npm dependencies
├── .env.example            # Tên các biến môi trường mẫu (không chứa secret)
├── .gitignore
└── README.md
```

## 1. Chuẩn bị Google Sheets

Spreadsheet đích:

`https://docs.google.com/spreadsheets/d/1FxPRYdm5_PhLyQkMgyEpypOkF8vjdvsqeO0AMT-QibM/edit`

Tên tab được sử dụng: `Website`.

Nếu tab `Website` chưa tồn tại, API sẽ tự tạo tab và 29 cột tiêu đề. Sau khi deploy phiên bản này, lần đầu bạn mở `/api/health`, API sẽ tự áp dụng lại giao diện sáng cho tab đang có. Quá trình này chỉ thay đổi định dạng (màu nền, chữ, độ rộng cột, hàng cố định, bộ lọc và màu đánh dấu), không xóa hoặc ghi đè dữ liệu trong các ô.

## 2. Tạo Google Service Account

Không dùng Google API key đã gửi trước đó. Việc ghi dữ liệu cần thông tin xác thực có quyền chỉnh sửa spreadsheet.

1. Mở [Google Cloud Console](https://console.cloud.google.com/).
2. Tạo một Google Cloud Project hoặc chọn project bạn đang dùng.
3. Vào **APIs & Services → Library**, tìm **Google Sheets API** và nhấn **Enable**.
4. Vào **IAM & Admin → Service Accounts**.
5. Tạo Service Account, ví dụ tên `tu-hoc-lab-sheets`.
6. Mở Service Account vừa tạo → **Keys → Add Key → Create new key → JSON**.
7. Tải file JSON về máy. File này chứa private key; tuyệt đối không commit lên GitHub và không đưa vào `index.html`.
8. Mở file JSON, sao chép giá trị `client_email`.
9. Mở spreadsheet Tự Học Lab → **Share** → dán `client_email` → cấp quyền **Editor**.

Chỉ cần chia sẻ spreadsheet cho Service Account. Không cần chia sẻ quyền truy cập cho toàn bộ người dùng website.

## 3. Cấu hình Environment Variables trên Vercel

1. Mở [Vercel Dashboard](https://vercel.com/dashboard).
2. Chọn project của website.
3. Vào **Settings → Environment Variables**.
4. Thêm lần lượt ba biến sau:

| Key | Value |
|---|---|
| `GOOGLE_SERVICE_ACCOUNT_JSON` | Toàn bộ nội dung file JSON key của Service Account |
| `GOOGLE_SPREADSHEET_ID` | `1FxPRYdm5_PhLyQkMgyEpypOkF8vjdvsqeO0AMT-QibM` |
| `GOOGLE_SHEET_TAB` | `Website` |

### Cách nhập `GOOGLE_SERVICE_ACCOUNT_JSON`

- Mở file JSON đã tải ở bước 2.
- Sao chép toàn bộ nội dung từ dấu `{` đầu tiên đến dấu `}` cuối cùng.
- Dán nguyên nội dung vào ô **Value** của biến `GOOGLE_SERVICE_ACCOUNT_JSON`.
- Có thể chuyển JSON thành một dòng trước khi dán bằng lệnh sau (chạy trong thư mục chứa file key):

```bash
python -c "import json; print(json.dumps(json.load(open('service-account.json', encoding='utf-8'))))"
```

- Chọn **Type = Secret** cho `GOOGLE_SERVICE_ACCOUNT_JSON`; chọn **Config** cho hai biến ID và tên tab.
- Chọn môi trường **Production**. Nên chọn thêm **Preview** nếu bạn muốn thử website trên các bản preview của Vercel.
- Nhấn **Save**.

**Không** đặt biến private key theo tên `NEXT_PUBLIC_...` và không thêm private key vào file `.env` rồi commit lên GitHub.

## 4. Deploy project

### Cách A — Deploy bằng GitHub (khuyến nghị)

1. Giải nén `Tự Học Lab.zip`.
2. Đưa toàn bộ nội dung bên trong thư mục project lên một GitHub repository riêng.
3. Trên Vercel chọn **Add New → Project**.
4. Import repository vừa tạo.
5. Để **Root Directory** là thư mục gốc chứa `package.json`, `index.html` và `api/`.
6. Framework Preset chọn **Other** nếu Vercel không tự nhận diện.
7. Không cần Build Command riêng. Vercel sẽ cài package `googleapis` từ `package.json` và nhận diện `api/submit.js` là Serverless Function.
8. Deploy.
9. Mở `https://TEN-MIEN-CUA-BAN.vercel.app/api/health` để xác nhận cấu hình. Khi `"ok": true`, mới thực hiện test gửi kết quả.

### Cách B — Deploy bằng terminal

Cài Node.js 20 trở lên, giải nén ZIP, mở terminal tại thư mục có `package.json`, rồi chạy:

```bash
npm install
npx vercel login
npx vercel
```

Làm theo câu hỏi của Vercel để liên kết project. Sau khi cấu hình Environment Variables trên Dashboard, deploy production:

```bash
npx vercel --prod
```

Mỗi khi sửa code và push lên GitHub (hoặc chạy deploy lại bằng CLI), Vercel sẽ cập nhật website và API.

## 5. Cách website ghi nhận kết quả

1. Học viên hoàn thành 5 nhóm, tổng cộng 15 câu hỏi.
2. Website gửi kết quả tới `/api/submit`.
3. API ghi một dòng gồm thời gian hoàn thành UTC, mã lượt, mã trình duyệt ẩn danh, tổng lựa chọn, nút thắt ưu tiên, điểm từng nhóm và 15 câu trả lời.
4. Email để trống ban đầu. Nếu học viên nhập email ở bước quà, API cập nhật email vào đúng dòng theo mã lượt làm bài. Không tạo thêm dòng mới.
5. Nếu học viên làm lại, hệ thống tạo dòng mới. Lựa chọn ưu tiên thay đổi sau khi xem kết quả sẽ cập nhật dòng hiện tại, không nhân bản lượt làm.

### Nhận diện lượt làm lại

- Cùng trình duyệt/thiết bị: sử dụng mã ẩn danh trong `localStorage` để nhận diện lượt sau.
- Khác thiết bị: nếu học viên dùng cùng email, API có thể đối chiếu email khi email được cung cấp và đánh dấu lượt lặp lại.
- Nếu học viên đổi thiết bị, xóa dữ liệu trình duyệt và không cung cấp email thì không có cách chắc chắn biết đó là cùng một người. Đây là giới hạn của việc không yêu cầu đăng nhập.

## 6. Kiểm tra kết nối API và Google Sheets

Sau khi deploy phiên bản mới và cấu hình Environment Variables, mở đường dẫn sau trên trình duyệt (thay bằng domain Vercel thật của bạn). Chỉ cần mở một lần để định dạng lại tab hiện có; có thể tải lại trang để xác nhận `sheetDesign.applied` là `true` (việc áp dụng lại vẫn an toàn cho dữ liệu):

```text
https://TEN-MIEN-CUA-BAN.vercel.app/api/health
```

Endpoint GET `/api/health` kiểm tra lần lượt và, khi tab `Website` đã có hàng tiêu đề, tự áp dụng giao diện sáng (không thay đổi nội dung ô):

- Function có chạy hay không.
- Ba Environment Variables có tồn tại hay không (không trả về giá trị bí mật).
- JSON Service Account có hợp lệ và đủ trường hay không.
- Google có chấp nhận xác thực hay không.
- Service Account có đọc được đúng spreadsheet hay không.
- Service Account có quyền chỉnh sửa hay không (kiểm tra bằng cách ghi lại đúng giá trị frozen-row hiện có, không thay đổi dữ liệu trong sheet).
- Tab `Website` và hàng tiêu đề đã tồn tại hay chưa.
- Định dạng sáng đã được áp dụng hay chưa (`sheetDesignApplied`).

### Kết quả kết nối thành công

Bạn cần nhận JSON có `"ok": true`. Khi tab Website đã tồn tại và có header, kết quả còn cần có `"sheetDesign": { "applied": true }` (hoặc `checks.sheetDesignApplied: true`):

```json
{
  "ok": true,
  "checks": {
    "function": true,
    "environment": {
      "GOOGLE_SERVICE_ACCOUNT_JSON": true,
      "GOOGLE_SPREADSHEET_ID": true,
      "GOOGLE_SHEET_TAB": true
    },
    "credentialsJsonValid": true,
    "serviceAccountFieldsValid": true,
    "googleAuthentication": true,
    "spreadsheetReadable": true,
    "spreadsheetWritable": true
  }
}
```

Đây là các trường minh họa cần đối chiếu; phản hồi thực tế còn có `requestId`, tên spreadsheet và trạng thái tab. `targetTabExists: false` không phải lỗi nếu tab chưa được tạo — API sẽ tạo tab `Website` ở lần lưu đầu.

### Nếu `ok: false`, xử lý theo `errorCode`

| errorCode | Nguyên nhân / cách xử lý |
|---|---|
| `MISSING_SERVICE_ACCOUNT_JSON` | Chưa khai báo biến `GOOGLE_SERVICE_ACCOUNT_JSON` trong môi trường deployment đang mở. |
| `INVALID_SERVICE_ACCOUNT_JSON` | Dán JSON sai định dạng. Copy nguyên file JSON tải trực tiếp từ Google Cloud. |
| `INVALID_SERVICE_ACCOUNT_FIELDS` | JSON không phải key của Service Account hoặc thiếu `type`, `client_email`, `private_key`. |
| `GOOGLE_CREDENTIALS_INVALID` / `GOOGLE_AUTH_FAILED` | Key đã bị thu hồi, sai key, hoặc private key bị biến dạng. Tạo key mới và cập nhật Vercel. |
| `SHEETS_API_NOT_ENABLED` | Bật **Google Sheets API** trong đúng Cloud Project ghi ở `project_id` của JSON Service Account. |
| `SHEET_PERMISSION_DENIED` | Kiểm tra đúng `client_email` của JSON mới đã được Share đúng spreadsheet với quyền **Editor**. |
| `SPREADSHEET_NOT_FOUND_OR_NOT_SHARED` | Kiểm tra Spreadsheet ID và quyền chia sẻ. Google đôi khi trả 404 nếu tài khoản không có quyền truy cập file. |

**Cách dán JSON vào Vercel:** mở file key JSON vừa tải, copy toàn bộ từ `{` đến `}` và dán nguyên vào Value của `GOOGLE_SERVICE_ACCOUNT_JSON`. Không tự viết lại JSON, không thêm dấu `\` ở cuối dòng, không bọc toàn bộ bằng một cặp dấu nháy và không gửi key vào chat. Các chuỗi `\n` bên trong trường `private_key` của file JSON gốc là bình thường; không tự thay chúng thành xuống dòng thật bên trong chuỗi JSON.

Sau khi thay Environment Variables hoặc tạo key mới, bấm **Redeploy** để deployment lấy giá trị mới. Đảm bảo bạn đang mở domain của đúng deployment và chọn đúng môi trường Production/Preview khi khai báo biến.

### Test luồng ghi thật

1. Trước tiên, phải có `/api/health` trả `"ok": true`.
2. Mở website, hoàn thành cả 5 nhóm câu hỏi.
3. Kiểm tra tab `Website` có một dòng mới.
4. Nhập email tại bước quà; kiểm tra email được cập nhật vào dòng đó, không tạo dòng khác. Có thể bỏ qua email để xác minh cột Email để trống.
5. Làm lại bài test để xác minh dòng mới và cờ lượt lặp lại.

Nếu health check báo lỗi, mở Vercel → Project → **Logs / Runtime Logs**, lọc function `/api/health` hoặc `/api/submit`. Dùng `requestId` trong JSON để đối chiếu đúng lần gọi. Chỉ gửi lại cho người hỗ trợ phần JSON phản hồi đã loại bỏ mọi thông tin nhạy cảm; tuyệt đối không gửi private key, access token hay toàn bộ Service Account JSON.

## 7. Các cột trong Google Sheets

Tab `Website` có 29 cột: thời gian, mã lượt, mã người dùng ẩn danh, email, số thứ tự lượt làm, cờ lượt lặp lại, tổng câu đã chọn, nút thắt ưu tiên, 5 cột điểm theo nhóm, 15 cột câu trả lời và trạng thái lưu. Giao diện mới dùng header xanh pastel, chữ xanh than, hàng dữ liệu trắng/xanh rất nhạt xen kẽ, cột có độ rộng riêng, hàng đầu được cố định, bộ lọc, điểm có thang màu dịu, lượt lặp lại màu vàng nhạt và trạng thái đã lưu màu xanh lá nhạt.

## Bảo mật và quyền riêng tư

- `GOOGLE_SERVICE_ACCOUNT_JSON` chỉ được đọc trong Vercel Function ở phía server.
- Trình duyệt chỉ gọi endpoint cùng domain `/api/submit`; không nhận private key hay Google API key.
- API chỉ chấp nhận POST, kiểm tra cấu trúc câu trả lời và từ chối Origin khác domain khi request có Origin header.
- Không commit file Service Account JSON, `.env` hoặc private key vào GitHub.
- Website ghi nhận mã trình duyệt ẩn danh và email chỉ khi học viên tự nguyện nhập. Bạn nên cập nhật thông báo quyền riêng tư của website để nói rõ mục đích lưu và cách liên hệ/xóa dữ liệu nếu cần.

Lưu ý: endpoint công khai vẫn có thể bị lạm dụng bằng các request tự động ngoài trình duyệt. Nếu website được quảng bá rộng hoặc xuất hiện spam, nên bổ sung Cloudflare Turnstile và rate limit ở server.
