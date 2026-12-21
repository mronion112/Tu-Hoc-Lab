# Tự Học Lab

Project triển khai trực tiếp lên **Vercel**. Giao diện chính nằm trong `index.html`; API ghi kết quả nằm trong `api/submit.js`; endpoint chẩn đoán và thiết lập bảng tính nằm trong `api/health.js`.

## Cấu trúc project

```text
Tự Học Lab/
├── index.html                          # Website bài test
├── Tu-Hoc-Lab-Playbook-5-Nut-That.pdf  # Playbook tải về ở trang cuối
├── api/
│   ├── submit.js                       # Vercel Node.js Function ghi kết quả và email
│   └── health.js                       # Kiểm tra kết nối; tạo/định dạng 2 tab theo mẫu
├── lib/
│   ├── sheet-schema.js                 # Tên tab, tiêu đề cột, 5 nhóm và 15 câu hỏi
│   └── sheet-design.js                 # Tạo tab và định dạng theo mẫu báo cáo
├── package.json                        # npm dependencies
├── .env.example                        # Tên các biến môi trường mẫu (không chứa secret)
├── .gitignore
└── README.md
```

## 1. Chuẩn bị Google Sheets

Spreadsheet đích:

`https://docs.google.com/spreadsheets/d/1FxPRYdm5_PhLyQkMgyEpypOkF8vjdvsqeO0AMT-QibM/edit`

Bảng tính dùng 2 tab theo mẫu `tu-hoc-lab-mau-bao-cao-quiz.xlsx`:

### Tab `Bài test hoàn thành`

22 cột, từ A đến V:

| Cột | Nội dung |
|---|---|
| A | Ngày hoàn thành (UTC) |
| B | Nút thắt ưu tiên |
| C–G | Điểm · Chưa dám nói / Chưa quen dùng / Chưa có chỗ dùng / Chưa giữ được nhịp / Chưa biết điều chỉnh |
| H–V | Câu 01–15 (ghi `Có` / `Không`) |

- Mỗi dòng là một bài đã hoàn thành. Không ghi tên, email hoặc mã liên kết với danh sách nhận quà.
- Nếu người làm đổi “Nút thắt ưu tiên” sau khi xem kết quả, dòng của lượt làm đó được cập nhật (nhận diện trong cùng lượt bằng mốc thời gian hoàn thành), không nhân bản dòng.
- Làm lại từ đầu tạo một dòng mới.

### Tab `Email nhận quà`

| Cột | Nội dung |
|---|---|
| A | Ngày đăng ký |
| B | Email nhận quà |
| C | Tên (không bắt buộc) |

- Danh sách riêng, không có kết quả bài test hoặc mã liên kết.
- Email trùng được cập nhật vào dòng hiện có thay vì thêm dòng mới.
- Email được thu thập để sau này gửi nội dung hữu ích cho học viên; website không tự động gửi email.

### Định dạng

Tab `Bài test hoàn thành` dùng header xanh đậm `#3D5A6B`, tab `Email nhận quà` dùng header hồng đậm `#874353`, chữ trắng in đậm, hàng tiêu đề cao và wrap chữ, cố định hàng tiêu đề (tab bài test cố định thêm 2 cột đầu), bộ lọc, độ rộng cột theo mẫu. Dữ liệu hiện có trong các ô không bị thay đổi.

Mở `https://TEN-MIEN-CUA-BAN.vercel.app/api/health` sau khi deploy để API tự tạo 2 tab nếu còn thiếu, ghi hàng tiêu đề và áp dụng định dạng mẫu. Tab `Website` cũ (nếu có) không bị xóa hay ghi đè.

## 2. Tạo Google Service Account

Không dùng Google API key. Việc ghi dữ liệu cần thông tin xác thực có quyền chỉnh sửa spreadsheet.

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
4. Thêm hai biến sau:

| Key | Value |
|---|---|
| `GOOGLE_SERVICE_ACCOUNT_JSON` | Toàn bộ nội dung file JSON key của Service Account |
| `GOOGLE_SPREADSHEET_ID` | `1FxPRYdm5_PhLyQkMgyEpypOkF8vjdvsqeO0AMT-QibM` |

### Cách nhập `GOOGLE_SERVICE_ACCOUNT_JSON`

- Mở file JSON đã tải ở bước 2.
- Sao chép toàn bộ nội dung từ dấu `{` đầu tiên đến dấu `}` cuối cùng.
- Dán nguyên nội dung vào ô **Value** của biến `GOOGLE_SERVICE_ACCOUNT_JSON`.
- Có thể chuyển JSON thành một dòng trước khi dán bằng lệnh sau (chạy trong thư mục chứa file key):

```bash
python -c "import json; print(json.dumps(json.load(open('service-account.json', encoding='utf-8'))))"
```

- Chọn **Type = Secret** cho `GOOGLE_SERVICE_ACCOUNT_JSON`; chọn **Config** cho `GOOGLE_SPREADSHEET_ID`.
- Chọn môi trường **Production**. Nên chọn thêm **Preview** nếu bạn muốn thử website trên các bản preview của Vercel.
- Nhấn **Save**.

**Không** đặt biến private key theo tên `NEXT_PUBLIC_...` và không thêm private key vào file `.env` rồi commit lên GitHub.

## 4. Deploy project

### Cách A — Deploy bằng GitHub (khuyến nghị)

1. Đưa toàn bộ nội dung trong thư mục project lên GitHub repository riêng.
2. Trên Vercel chọn **Add New → Project**.
3. Import repository vừa tạo.
4. Để **Root Directory** là thư mục gốc chứa `package.json`, `index.html` và `api/`.
5. Framework Preset chọn **Other** nếu Vercel không tự nhận diện.
6. Không cần Build Command riêng. Vercel sẽ cài package `googleapis` từ `package.json`, nhận diện `api/submit.js` là Serverless Function và phục vụ file PDF tĩnh.
7. Deploy.
8. Mở `https://TEN-MIEN-CUA-BAN.vercel.app/api/health` để xác nhận cấu hình và thiết lập 2 tab. Khi `"ok": true`, mới thực hiện test gửi kết quả.

### Cách B — Deploy bằng terminal

Cài Node.js 20 trở lên, mở terminal tại thư mục có `package.json`, rồi chạy:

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
2. Ngay khi xem kết quả, website gửi kết quả tới `/api/submit` (`action: "saveResult"`).
3. API ghi một dòng vào tab `Bài test hoàn thành`: thời gian hoàn thành UTC, nút thắt ưu tiên, điểm từng nhóm và 15 câu trả lời. Không kèm tên, email, mã trình duyệt hay mã lượt làm bài.
4. Nếu học viên đổi “Nút thắt ưu tiên” trong lúc xem kết quả, dòng của lượt đó được cập nhật theo mốc thời gian hoàn thành.
5. Ở bước quà, học viên điền tên (không bắt buộc) và email. Khi bấm **Nhận hai món quà**, website lưu kết quả (nếu chưa xong) rồi gửi `action: "saveEmail"` tới `/api/submit`.
6. API ghi ngày đăng ký, email và tên vào tab `Email nhận quà` (email trùng thì cập nhật dòng cũ).
7. Ngay sau khi lưu thành công, trang cuối hiện nút **Tải Playbook** (file `Tu-Hoc-Lab-Playbook-5-Nut-That.pdf`) và **Vào nhóm Telegram** (`https://t.me/+M4OiPWxMZzxlYjI9`).

## 6. Kiểm tra kết nối API và Google Sheets

Sau khi deploy và cấu hình Environment Variables, mở:

```text
https://TEN-MIEN-CUA-BAN.vercel.app/api/health
```

Endpoint GET `/api/health` kiểm tra và báo cáo:

- Function có chạy hay không.
- Hai Environment Variables có tồn tại hay không (không trả về giá trị bí mật).
- JSON Service Account có hợp lệ và đủ trường hay không.
- Google có chấp nhận xác thực hay không.
- Service Account có đọc được đúng spreadsheet hay không.
- Tab `Bài test hoàn thành` và `Email nhận quà` đã có hàng tiêu đề đúng mẫu chưa (endpoint tự tạo tab/tiêu đề còn thiếu).
- Định dạng theo mẫu đã được áp dụng chưa (`sheetDesignApplied`).
- Service Account có quyền chỉnh sửa hay không (kiểm tra bằng cách ghi lại đúng giá trị frozen-row hiện có, không thay đổi dữ liệu).

### Kết quả kết nối thành công

Bạn cần nhận JSON có `"ok": true` và `"sheetDesign": { "applied": true }` (tương đương `checks.sheetDesignApplied: true`):

```json
{
  "ok": true,
  "checks": {
    "function": true,
    "environment": {
      "GOOGLE_SERVICE_ACCOUNT_JSON": true,
      "GOOGLE_SPREADSHEET_ID": true
    },
    "credentialsJsonValid": true,
    "serviceAccountFieldsValid": true,
    "googleAuthentication": true,
    "spreadsheetReadable": true,
    "spreadsheetWritable": true,
    "quizTabExists": true,
    "quizHeaderExists": true,
    "emailTabExists": true,
    "emailHeaderExists": true,
    "sheetDesignApplied": true
  }
}
```

Đây là các trường minh họa cần đối chiếu; phản hồi thực tế còn có `requestId`, tên spreadsheet, thông tin 2 tab và danh sách cột đã định dạng.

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

**Cách dán JSON vào Vercel:** mở file key JSON vừa tải, copy toàn bộ từ `{` đến `}` và dán nguyên vào Value của `GOOGLE_SERVICE_ACCOUNT_JSON`. Không tự viết lại JSON, không thêm dấu `\` ở cuối dòng, không bọc toàn bộ bằng một cặp dấu nháy và không gửi key vào chat.

Sau khi thay Environment Variables hoặc tạo key mới, bấm **Redeploy** để deployment lấy giá trị mới.

### Test luồng ghi thật

1. Trước tiên, phải có `/api/health` trả `"ok": true`.
2. Mở website, hoàn thành cả 5 nhóm câu hỏi.
3. Kiểm tra tab `Bài test hoàn thành` có một dòng mới.
4. Đổi “Nút thắt ưu tiên” rồi kiểm tra cùng dòng đó được cập nhật, không thêm dòng.
5. Làm lại bài test để xác minh có dòng mới.
6. Ở bước quà, điền tên và email → bấm **Nhận hai món quà**.
7. Kiểm tra tab `Email nhận quà` có dòng mới; tab `Bài test hoàn thành` không chứa tên hay email.
8. Kiểm tra trang cuối có nút tải Playbook PDF và nút mở nhóm Telegram.

## 7. Bảo mật và quyền riêng tư

- `GOOGLE_SERVICE_ACCOUNT_JSON` chỉ được đọc trong Vercel Function ở phía server.
- Trình duyệt chỉ gọi endpoint cùng domain `/api/submit`; không nhận private key hay Google API key.
- API chỉ chấp nhận POST, kiểm tra cấu trúc câu trả lời/email và từ chối Origin khác domain khi request có Origin header.
- Kết quả bài làm được lưu ẩn danh, tách khỏi danh sách email; bảng tính không lưu mã thiết bị hay mã liên kết giữa hai danh sách.
- Không commit file Service Account JSON, `.env` hoặc private key vào GitHub.
- Endpoint công khai vẫn có thể bị lạm dụng bằng các request tự động ngoài trình duyệt. Nếu website được quảng bá rộng hoặc xuất hiện spam, nên bổ sung Cloudflare Turnstile và rate limit ở server.
