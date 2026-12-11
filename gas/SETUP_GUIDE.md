# Hướng dẫn cài đặt Backend Google Sheets & Apps Script (5 phút)

Tài liệu này hướng dẫn từng bước để kết nối ứng dụng **HMC Club Management** với **Google Sheets** làm cơ sở dữ liệu miễn phí, không cần thuê server.

---

## Bước 1: Chuẩn bị Google Sheet (1 phút)

1. Mở [Google Sheets](https://sheets.google.com) và tạo một bảng tính mới (ví dụ đặt tên: `HMC Club Database`) — **hoặc** mở file Google Sheet danh sách thành viên hiện có của CLB.
2. *(Tùy chọn nếu bạn đã có sẵn danh sách thành viên)*:
   - Đổi tên tab thành viên thành **`Members`**.
   - Dòng 1 giữ 3 cột tiêu đề chính xác: `Họ tên`, `Lớp`, `Chức vụ`, rồi điền danh sách thành viên từ dòng 2 trở đi.
   - Bạn **không cần** tự tạo mã `id`, cột `active`, hay 4 tab còn lại — code backend sẽ tự động nâng cấp và tạo đầy đủ ở Bước 3.

---

## Bước 2: Dán mã `Code.gs` vào Apps Script (1 phút)

1. Trên thanh menu của Google Sheet, chọn **Tiện ích mở rộng (Extensions)** → **Apps Script**.
2. Trong trình soạn thảo Apps Script vừa mở, xóa toàn bộ nội dung mặc định trong file `Code.gs` (thường là `function myFunction() {}`).
3. Mở file [`Code.gs`](./Code.gs) trong dự án này, sao chép **toàn bộ** nội dung và dán vào `Code.gs` trên trình duyệt.
4. Nhấn **Ctrl + S** (hoặc biểu tượng đĩa mềm) để lưu, có thể đặt tên dự án Apps Script là `HMC Club API`.

---

## Bước 3: Khởi tạo 5 tab Database & cấp quyền (1 phút)

1. Trên thanh công cụ của trình soạn thảo Apps Script, ở ô chọn hàm (bên cạnh nút *Gỡ lỗi / Debug*), chọn hàm **`setupDatabase`**.
2. Nhấn nút **Chạy (Run)**.
3. Google sẽ hiện hộp thoại yêu cầu cấp quyền (*Yêu cầu ủy quyền / Authorization required*):
   - Chọn **Xem lại quyền (Review permissions)** → chọn tài khoản Google của bạn.
   - Nếu hiện cảnh báo *"Google chưa xác minh ứng dụng này"*, bấm **Nâng cao (Advanced)** → **Đi tới HMC Club API (không an toàn) / Go to ... (unsafe)** → bấm **Cho phép (Allow)**.
4. Khi nhật ký thực thi báo xong không lỗi, quay lại Google Sheet kiểm tra bạn sẽ thấy đầy đủ **5 tab**:
   - `Members` (nếu trước đó chỉ có 3 cột `Họ tên`, `Lớp`, `Chức vụ`, hệ thống đã tự thêm cột `id` dạng `M001`, `M002`... và `active = TRUE`).
   - `Attendance`
   - `MonthlyFees`
   - `FundTransactions`
   - `Users` (đã tự tạo tài khoản quản trị mặc định: **`admin`** / mật khẩu **`admin123`**).

> **Lưu ý bảo mật:** Sau khi đăng nhập lần đầu vào web, hãy vào mục **Quản trị → Tài khoản** để đổi mật khẩu cho `admin` và tạo thêm tài khoản cho **Thủ quỹ (`treasurer`)** và **Nhân sự điểm danh (`staff`)**.

---

## Bước 4: Triển khai Web App & lấy `VITE_API_URL` (1 phút)

1. Tại trình soạn thảo Apps Script, bấm nút **Triển khai (Deploy)** (góc trên bên phải) → **Triển khai mới (New deployment)**.
2. Bấm biểu tượng bánh răng bên cạnh *Chọn loại (Select type)* → chọn **Ứng dụng web (Web app)**.
3. Điền cấu hình **chính xác** như sau:
   - **Mô tả (Description):** `HMC API v1`
   - **Thực thi dưới tên (Execute as):** **Tôi (Me)** *(bắt buộc để mọi thành viên dùng chung quyền đọc/ghi Sheet của bạn)*
   - **Người có quyền truy cập (Who has access):** **Bất kỳ ai (Anyone)** *(bắt buộc để trình duyệt gọi API từ GitHub Pages không bị chặn đăng nhập Google)*
4. Nhấn **Triển khai (Deploy)**.
5. Sao chép **URL ứng dụng web (Web app URL)** — có dạng:
   `https://script.google.com/macros/s/AKfycbxxxxxxxxxxxxxxxxxxxxxxxx/exec`

### Kiểm tra nhanh URL vừa tạo
Mở tab trình duyệt mới và dán URL `/exec` vừa copy vào thanh địa chỉ. Nếu thấy JSON trả về như sau là thành công:
```json
{
  "ok": true,
  "status": 200,
  "service": "HMC Club Management GAS API",
  "version": "1.0.0",
  "timestamp": "..."
}
```

---

## Bước 5: Gắn `VITE_API_URL` vào Frontend & GitHub Pages (1 phút)

### 5.1. Khi deploy lên GitHub Pages (Production)
1. Mở repository GitHub của bạn (`Dungdzqua/Hmc`) → vào tab **Settings**.
2. Ở menu trái, chọn **Secrets and variables** → **Actions**.
3. Chuyển sang tab **Variables** → bấm **New repository variable**:
   - **Name:** `VITE_API_URL`
   - **Value:** dán URL Web App (`/exec`) bạn vừa sao chép ở Bước 4.
4. Vào tab **Actions** → chọn workflow **Deploy** → bấm **Run workflow** (hoặc push một commit mới lên `main`) để GitHub Actions build lại bản web với `VITE_API_URL` mới.

### 5.2. Khi chạy thử trên máy cá nhân (Local Dev)
Nếu muốn máy cá nhân kết nối trực tiếp Google Sheets thật thay vì Mock API:
1. Tạo file `.env.local` ở thư mục gốc dự án (file này đã được `.git/info/exclude` bỏ qua, không bị push lên GitHub):
   ```env
   VITE_API_URL=https://script.google.com/macros/s/AKfycbxxxxxxxxxxxxxxxxxxxxxxxx/exec
   VITE_USE_MOCK=false
   ```
2. Chạy `npm run dev` để sử dụng.

---

## Xử lý sự cố & Mẹo vận hành

- **Khi cập nhật lại code trong `Code.gs`:**
  Không cần tạo URL mới. Hãy chọn **Triển khai (Deploy)** → **Quản lý các bản triển khai (Manage deployments)** → bấm biểu tượng cây bút (Chỉnh sửa) → ở mục *Phiên bản (Version)* chọn **Phiên bản mới (New version)** → bấm **Triển khai (Deploy)**. URL `/exec` cũ vẫn giữ nguyên.
- **Lỗi CORS khi gọi từ web:**
  Frontend sử dụng `Content-Type: text/plain;charset=utf-8` khi gọi `POST` tới Apps Script nên trình duyệt không gửi preflight `OPTIONS`. Nếu gặp lỗi mạng/CORS, hãy kiểm tra lại Bước 4 xem **Who has access** đã đặt là **Anyone (Bất kỳ ai)** chưa và URL có kết thúc bằng `/exec` (không phải `/dev`).
- **Thay đổi mật khẩu mặc định trước khi chạy `setupDatabase`:**
  Có thể vào **Cài đặt dự án (Project Settings)** trong Apps Script → **Thuộc tính tập lệnh (Script Properties)** → thêm thuộc tính `DEFAULT_ADMIN_PASSWORD` trước khi chạy `setupDatabase`.
- **Thu hồi toàn bộ token đang đăng nhập:**
  Trong **Script Properties**, xóa thuộc tính `AUTH_SECRET` — lần đăng nhập tiếp theo hệ thống sẽ tự sinh khóa ký HMAC-SHA256 mới.
