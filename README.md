# Bài thực hành JWT & OAuth 2.0 (React + Express)

Giao diện (client) đã làm sẵn. Nhiệm vụ của bạn: viết **phần logic ở server/index.js**
(các chỗ ghi TODO 1 -> 10). File solution/server-index.js là đáp án để đối chiếu sau khi làm xong.

## Cài đặt
    cd server
    npm i
    copy .env.example .env      (Mac/Linux: cp .env.example .env)   # đổi JWT_SECRET, điền Google ID/Secret khi làm TODO 9-10
    npm run dev                 # http://localhost:5000

    cd client                   # terminal khác
    npm i
    npm run dev                 # http://localhost:5173  -> mở trang này

## Thứ tự làm và cách tự kiểm tra
| TODO | Làm gì | Kiểm tra |
|---|---|---|
| 1, 2, 5 | Tạo access token, refresh cookie, login | Đăng nhập demo@example.com / 123456 thành công, thấy token 3 màu |
| 3, 4, 8 | Middleware auth, requireRole, 2 route bảo vệ | Bấm /api/profile = 200, /api/admin = 403, "token giả mạo" = 401 |
| 6 | Refresh | Chờ token hết hạn (1 phút) -> gọi API = 401 -> bấm Refresh = 200; F5 vẫn còn đăng nhập |
| 7 | Logout | Đăng xuất rồi F5 phải về màn hình đăng nhập |
| 9, 10 | OAuth Google (cần Google Client ID/Secret) | Bấm "Đăng nhập với Google" vào được app |

Google: console.cloud.google.com -> OAuth client (Web), redirect URI
http://localhost:5000/api/auth/google/callback, thêm Gmail vào Test users.

## Câu hỏi để hiểu bài
1. Vì sao refresh token để trong HttpOnly cookie còn access token chỉ để trong bộ nhớ?
2. Nếu sửa role trong payload mà giữ chữ ký cũ, vì sao server phát hiện được?
3. PKCE và state chống loại tấn công nào?
4. Access token của Google và JWT của server khác nhau thế nào?
