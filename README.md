# Tự Học Lab

Project triển khai trực tiếp lên **Vercel**. Giao diện chính nằm trong `index.html`; phần kết nối Google Sheets nằm trong `api/submit.js`.

## Cấu trúc project

```text
Tự Học Lab/
├── index.html              # Website bài test
├── api/
│   └── submit.js           # Vercel Node.js Function ghi Google Sheets
├── package.json            # npm dependencies
├── .env.example            # Tên các biến môi trường mẫu (không chứa secret)
├── .gitignore
└── README.md
```

## 1. Chuẩn bị Google Sheets

Spreadsheet đích:

`https://docs.google.com/spreadsheets/d/1FxPRYdm5_PhLyQkMgyEpypOkF8vjdvsqeO0AMT-QibM/edit`

Tên tab được sử dụng: `Website`.

Nếu tab `Website` chưa tồn tại, API sẽ tự tạo tab, thêm 29 cột tiêu đề, cố định hàng đầu, bật bộ lọc và định dạng hàng tiêu đề. Nếu tab đã tồn tại và có dữ liệu, API giữ nguyên nội dung hiện có.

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

## 6. Kiểm tra sau khi deploy

1. Mở website bằng domain Vercel.
2. Hoàn thành cả 5 nhóm câu hỏi.
3. Mở spreadsheet và kiểm tra tab `Website` có một dòng mới.
4. Quay lại website, nhập email ở bước quà. Kiểm tra cột Email được cập nhật ở dòng vừa tạo, không xuất hiện dòng thứ hai.
5. Làm lại bài test để kiểm tra có dòng mới và cột `Lần làm thứ` / `Lượt lặp lại?` được cập nhật.

Nếu không ghi được dữ liệu, mở **Vercel → Project → Logs → Functions** và kiểm tra log của `/api/submit`. Các lỗi thường gặp:

- JSON key không đầy đủ hoặc bị dán thiếu vào `GOOGLE_SERVICE_ACCOUNT_JSON`.
- Chưa bật Google Sheets API trong Google Cloud.
- Chưa chia sẻ spreadsheet cho `client_email` của Service Account với quyền Editor.
- Dán sai Spreadsheet ID hoặc tên tab.
- Sửa Environment Variables nhưng chưa redeploy.

## 7. Các cột trong Google Sheets

Tab `Website` có 29 cột: thời gian, mã lượt, mã người dùng ẩn danh, email, số thứ tự lượt làm, cờ lượt lặp lại, tổng câu đã chọn, nút thắt ưu tiên, 5 cột điểm theo nhóm, 15 cột câu trả lời và trạng thái lưu.

## Bảo mật và quyền riêng tư

- `GOOGLE_SERVICE_ACCOUNT_JSON` chỉ được đọc trong Vercel Function ở phía server.
- Trình duyệt chỉ gọi endpoint cùng domain `/api/submit`; không nhận private key hay Google API key.
- API chỉ chấp nhận POST, kiểm tra cấu trúc câu trả lời và từ chối Origin khác domain khi request có Origin header.
- Không commit file Service Account JSON, `.env` hoặc private key vào GitHub.
- Website ghi nhận mã trình duyệt ẩn danh và email chỉ khi học viên tự nguyện nhập. Bạn nên cập nhật thông báo quyền riêng tư của website để nói rõ mục đích lưu và cách liên hệ/xóa dữ liệu nếu cần.

Lưu ý: endpoint công khai vẫn có thể bị lạm dụng bằng các request tự động ngoài trình duyệt. Nếu website được quảng bá rộng hoặc xuất hiện spam, nên bổ sung Cloudflare Turnstile và rate limit ở server.
