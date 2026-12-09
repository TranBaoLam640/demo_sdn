import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import mongoose from 'mongoose';

import User from './models/User.js';
import RefreshToken from './models/RefreshToken.js';
import OAuthState from './models/OAuthState.js';

// =====================================================
// PHẦN CÓ SẴN (không cần sửa)
// =====================================================
const {
  PORT = 5000,
  CLIENT_URL,
  JWT_SECRET,
  MONGODB_URI = 'mongodb://127.0.0.1:27017/jwt_oauth_demo',
  GOOGLE_CLIENT_ID,
  GOOGLE_CLIENT_SECRET,
  GOOGLE_REDIRECT_URI,
  ACCESS_TOKEN_TTL = '1m', // ngắn để demo token hết hạn (thực tế: 5-15 phút)
} = process.env;

const REFRESH_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 ngày

const app = express();
app.use(cors({ origin: CLIENT_URL, credentials: true }));
app.use(express.json());
app.use(cookieParser());

// Hash SHA-256: DB chỉ lưu hash của refresh token, cookie giữ token gốc
const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');

// Bọc async handler để lỗi DB được chuyển cho error handler (không làm treo request)
const wrap = (fn) => (req, res, next) => fn(req, res, next).catch(next);

// Route chưa làm sẽ trả 501 để biết còn thiếu TODO nào
const todo = (n, what) => (req, res) =>
  res.status(501).json({ message: `TODO ${n}: ${what}` });

// Tạo 2 tài khoản demo nếu chưa có (mật khẩu cả hai: 123456)
async function seedUsers() {
  const demo = [
    { email: 'demo@example.com', name: 'Demo User', role: 'user' },
    { email: 'admin@example.com', name: 'Admin', role: 'admin' },
  ];
  for (const u of demo) {
    if (!(await User.exists({ email: u.email }))) {
      await User.create({ ...u, passwordHash: await bcrypt.hash('123456', 10) });
      console.log('Đã tạo user demo:', u.email);
    }
  }
}

// =====================================================
// PHẦN 1: JWT + REFRESH TOKEN  (TODO 1 -> 8)
// Thứ tự gợi ý: 1 -> 2 -> 5 -> 3 -> 4 -> 8 -> 6 -> 7
// (làm xong TODO 5 là đăng nhập được, thấy kết quả sớm)
// =====================================================

// TODO 1: Tạo access token (JWT)
// - Payload: sub (id), email, name, role
//   Lưu ý: user lấy từ MongoDB nên id là user._id (ObjectId) -> dùng user._id.toString()
// - Ký bằng JWT_SECRET, thuật toán HS256, hết hạn sau ACCESS_TOKEN_TTL
// Gợi ý: jwt.sign(payload, secret, { algorithm, expiresIn })
function signAccessToken(user) {
  throw new Error('TODO 1: signAccessToken chưa làm');
}

// TODO 2: Tạo refresh token, lưu DB và gửi qua HttpOnly cookie tên "refresh_token"
// - token = crypto.randomBytes(32).toString('hex')
// - Lưu vào DB bằng RefreshToken.create({ tokenHash, userId, expiresAt })
//     tokenHash = sha256(token)   (KHÔNG lưu token gốc vào DB)
//     userId    = user._id
//     expiresAt = new Date(Date.now() + REFRESH_TTL_MS)
// - Cookie (giá trị là token gốc): httpOnly: true, sameSite: 'strict',
//   secure: false, path: '/api/auth', maxAge: REFRESH_TTL_MS
// Gợi ý: hàm async, nhớ await khi gọi create(); res.cookie(tên, giá trị, { ...tùy chọn })
async function issueRefreshCookie(res, user) {
  // viết code ở đây
}

// TODO 3: Middleware auth - kiểm tra access token
// - Lấy token từ header "Authorization: Bearer <token>"; thiếu -> 401 'Thiếu token'
// - jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'] })  (chặn alg:none)
// - Thành công: gán req.user = payload rồi next()
// - err.name === 'TokenExpiredError' -> 401 { message, code: 'TOKEN_EXPIRED' }
// - Lỗi khác (chữ ký sai...)          -> 401 { message, code: 'INVALID_TOKEN' }
function auth(req, res, next) {
  res.status(501).json({ message: 'TODO 3: middleware auth' });
}

// TODO 4: Middleware phân quyền theo role
// - req.user.role === role thì next(), ngược lại 403 { message: 'Cần quyền ...' }
const requireRole = (role) => (req, res, next) => {
  res.status(501).json({ message: 'TODO 4: requireRole' });
};

// TODO 5: POST /api/auth/login   body: { email, password }
// - Kiểm tra email và password phải là string, nếu không -> 400 'Dữ liệu không hợp lệ'
//   (chặn NoSQL injection, ví dụ gửi email = {"$ne": ""})
// - Tìm user: User.findOne({ email: email.toLowerCase().trim() })
// - So mật khẩu bằng bcrypt.compare(password, user.passwordHash)
// - Sai (hoặc không có user) -> 401 { message: 'Sai email hoặc mật khẩu' }
// - Đúng -> await issueRefreshCookie(res, user) rồi res.json({ accessToken: signAccessToken(user) })
// Gợi ý: bọc handler bằng wrap(async (req, res) => { ... })
app.post('/api/auth/login', todo(5, 'login'));

// TODO 6: POST /api/auth/refresh  (đổi refresh token lấy access token mới + rotation)
// - Đọc cookie req.cookies.refresh_token; không có -> 401
//   { message: 'Refresh token không hợp lệ hoặc đã bị thu hồi' }
// - Tìm VÀ xóa token cũ trong 1 thao tác:
//     RefreshToken.findOneAndDelete({ tokenHash: sha256(cookieToken) })
//   (nguyên tử: 2 request song song chỉ 1 cái thành công, token dùng lại sẽ bị từ chối)
// - Không tìm thấy hoặc record.expiresAt < new Date() -> 401 (cùng message ở trên)
// - Tìm user bằng User.findById(record.userId); không có -> 401 'Người dùng không tồn tại'
// - Hợp lệ: await issueRefreshCookie(res, user) rồi trả { accessToken } mới
// Gợi ý: bọc handler bằng wrap(async (req, res) => { ... })
app.post('/api/auth/refresh', todo(6, 'refresh'));

// TODO 7: POST /api/auth/logout
// - Nếu có cookie refresh_token: RefreshToken.deleteOne({ tokenHash: sha256(token) }) (thu hồi)
// - res.clearCookie('refresh_token', { path: '/api/auth' })
// - Trả { message: 'Đã đăng xuất' }
// Gợi ý: bọc handler bằng wrap(async (req, res) => { ... })
app.post('/api/auth/logout', todo(7, 'logout'));

// TODO 8: Hai route được bảo vệ
// - GET /api/profile : dùng auth, trả { message, user: req.user }
// - GET /api/admin   : dùng auth và requireRole('admin'), trả { message, user: req.user }
app.get('/api/profile', todo(8, 'profile'));
app.get('/api/admin', todo(8, 'admin'));

import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import mongoose from 'mongoose';

import User from './models/User.js';
import RefreshToken from './models/RefreshToken.js';
import OAuthState from './models/OAuthState.js';

// =====================================================
// PHẦN CÓ SẴN (không cần sửa)
// =====================================================
const {
  PORT = 5000,
  CLIENT_URL,
  JWT_SECRET,
  MONGODB_URI = 'mongodb://127.0.0.1:27017/jwt_oauth_demo',
  GOOGLE_CLIENT_ID,
  GOOGLE_CLIENT_SECRET,
  GOOGLE_REDIRECT_URI,
  ACCESS_TOKEN_TTL = '1m', // ngắn để demo token hết hạn (thực tế: 5-15 phút)
} = process.env;

const REFRESH_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 ngày

const app = express();
app.use(cors({ origin: CLIENT_URL, credentials: true }));
app.use(express.json());
app.use(cookieParser());

// Hash SHA-256: DB chỉ lưu hash của refresh token, cookie giữ token gốc
const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');

// Bọc async handler để lỗi DB được chuyển cho error handler (không làm treo request)
const wrap = (fn) => (req, res, next) => fn(req, res, next).catch(next);

// Route chưa làm sẽ trả 501 để biết còn thiếu TODO nào
const todo = (n, what) => (req, res) =>
  res.status(501).json({ message: `TODO ${n}: ${what}` });

// Tạo 2 tài khoản demo nếu chưa có (mật khẩu cả hai: 123456)
async function seedUsers() {
  const demo = [
    { email: 'demo@example.com', name: 'Demo User', role: 'user' },
    { email: 'admin@example.com', name: 'Admin', role: 'admin' },
  ];
  for (const u of demo) {
    if (!(await User.exists({ email: u.email }))) {
      await User.create({ ...u, passwordHash: await bcrypt.hash('123456', 10) });
      console.log('Đã tạo user demo:', u.email);
    }
  }
}

// =====================================================
// PHẦN 1: JWT + REFRESH TOKEN  (TODO 1 -> 8)
// Thứ tự gợi ý: 1 -> 2 -> 5 -> 3 -> 4 -> 8 -> 6 -> 7
// (làm xong TODO 5 là đăng nhập được, thấy kết quả sớm)
// =====================================================

// TODO 1: Tạo access token (JWT)
// - Payload: sub (id), email, name, role
//   Lưu ý: user lấy từ MongoDB nên id là user._id (ObjectId) -> dùng user._id.toString()
// - Ký bằng JWT_SECRET, thuật toán HS256, hết hạn sau ACCESS_TOKEN_TTL
// Gợi ý: jwt.sign(payload, secret, { algorithm, expiresIn })
function signAccessToken(user) {
  throw new Error('TODO 1: signAccessToken chưa làm');
}

// TODO 2: Tạo refresh token, lưu DB và gửi qua HttpOnly cookie tên "refresh_token"
// - token = crypto.randomBytes(32).toString('hex')
// - Lưu vào DB bằng RefreshToken.create({ tokenHash, userId, expiresAt })
//     tokenHash = sha256(token)   (KHÔNG lưu token gốc vào DB)
//     userId    = user._id
//     expiresAt = new Date(Date.now() + REFRESH_TTL_MS)
// - Cookie (giá trị là token gốc): httpOnly: true, sameSite: 'strict',
//   secure: false, path: '/api/auth', maxAge: REFRESH_TTL_MS
// Gợi ý: hàm async, nhớ await khi gọi create(); res.cookie(tên, giá trị, { ...tùy chọn })
async function issueRefreshCookie(res, user) {
  // viết code ở đây
}

// TODO 3: Middleware auth - kiểm tra access token
// - Lấy token từ header "Authorization: Bearer <token>"; thiếu -> 401 'Thiếu token'
// - jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'] })  (chặn alg:none)
// - Thành công: gán req.user = payload rồi next()
// - err.name === 'TokenExpiredError' -> 401 { message, code: 'TOKEN_EXPIRED' }
// - Lỗi khác (chữ ký sai...)          -> 401 { message, code: 'INVALID_TOKEN' }
function auth(req, res, next) {
  res.status(501).json({ message: 'TODO 3: middleware auth' });
}

// TODO 4: Middleware phân quyền theo role
// - req.user.role === role thì next(), ngược lại 403 { message: 'Cần quyền ...' }
const requireRole = (role) => (req, res, next) => {
  res.status(501).json({ message: 'TODO 4: requireRole' });
};

// TODO 5: POST /api/auth/login   body: { email, password }
// - Kiểm tra email và password phải là string, nếu không -> 400 'Dữ liệu không hợp lệ'
//   (chặn NoSQL injection, ví dụ gửi email = {"$ne": ""})
// - Tìm user: User.findOne({ email: email.toLowerCase().trim() })
// - So mật khẩu bằng bcrypt.compare(password, user.passwordHash)
// - Sai (hoặc không có user) -> 401 { message: 'Sai email hoặc mật khẩu' }
// - Đúng -> await issueRefreshCookie(res, user) rồi res.json({ accessToken: signAccessToken(user) })
// Gợi ý: bọc handler bằng wrap(async (req, res) => { ... })
app.post('/api/auth/login', todo(5, 'login'));

// TODO 6: POST /api/auth/refresh  (đổi refresh token lấy access token mới + rotation)
// - Đọc cookie req.cookies.refresh_token; không có -> 401
//   { message: 'Refresh token không hợp lệ hoặc đã bị thu hồi' }
// - Tìm VÀ xóa token cũ trong 1 thao tác:
//     RefreshToken.findOneAndDelete({ tokenHash: sha256(cookieToken) })
//   (nguyên tử: 2 request song song chỉ 1 cái thành công, token dùng lại sẽ bị từ chối)
// - Không tìm thấy hoặc record.expiresAt < new Date() -> 401 (cùng message ở trên)
// - Tìm user bằng User.findById(record.userId); không có -> 401 'Người dùng không tồn tại'
// - Hợp lệ: await issueRefreshCookie(res, user) rồi trả { accessToken } mới
// Gợi ý: bọc handler bằng wrap(async (req, res) => { ... })
app.post('/api/auth/refresh', todo(6, 'refresh'));

// TODO 7: POST /api/auth/logout
// - Nếu có cookie refresh_token: RefreshToken.deleteOne({ tokenHash: sha256(token) }) (thu hồi)
// - res.clearCookie('refresh_token', { path: '/api/auth' })
// - Trả { message: 'Đã đăng xuất' }
// Gợi ý: bọc handler bằng wrap(async (req, res) => { ... })
app.post('/api/auth/logout', todo(7, 'logout'));

// TODO 8: Hai route được bảo vệ
// - GET /api/profile : dùng auth, trả { message, user: req.user }
// - GET /api/admin   : dùng auth và requireRole('admin'), trả { message, user: req.user }
app.get('/api/profile', todo(8, 'profile'));
app.get('/api/admin', todo(8, 'admin'));

// =====================================================
// PHẦN 2: OAuth 2.0 - Authorization Code Flow + PKCE (Google)  (TODO 9 -> 10)
// =====================================================

// TODO 9: GET /api/auth/google  - chuyển hướng sang Google
// - state     = crypto.randomBytes(16).toString('hex')            (chống CSRF)
// - verifier  = crypto.randomBytes(32).toString('base64url')      (bí mật, giữ ở server)
// - challenge = crypto.createHash('sha256').update(verifier).digest('base64url')
// - Lưu vào DB: await OAuthState.create({ state, verifier })
// - Redirect tới https://accounts.google.com/o/oauth2/v2/auth với query:
//   client_id, redirect_uri, response_type=code, scope='openid email profile',
//   state, code_challenge, code_challenge_method=S256
// Gợi ý: new URLSearchParams({...}), res.redirect(url), bọc bằng wrap(...)
app.get('/api/auth/google', todo(9, 'bắt đầu OAuth'));

// TODO 10: GET /api/auth/google/callback  - Google gọi lại với ?code=...&state=...
// Bọc toàn bộ trong try/catch; lỗi -> res.redirect(`${CLIENT_URL}/?error=oauth_failed`)
// 1) Lấy và xóa state trong 1 thao tác (dùng 1 lần):
//      const saved = await OAuthState.findOneAndDelete({ state })
//    state không phải string hoặc không tìm thấy -> 400 'State không hợp lệ'
// 2) POST https://oauth2.googleapis.com/token (form-urlencoded) với:
//    code, client_id, client_secret, redirect_uri, grant_type='authorization_code',
//    code_verifier = saved.verifier
//    -> nhận access_token (của Google); không có -> redirect `${CLIENT_URL}/?error=token_exchange_failed`
// 3) GET https://www.googleapis.com/oauth2/v2/userinfo, header Authorization: Bearer <access_token>
//    -> nhận { email, name }; không có email -> redirect `${CLIENT_URL}/?error=no_email`
// 4) Tìm hoặc tạo user bằng 1 lệnh nguyên tử (tránh trùng khi bấm nhiều lần):
//      User.findOneAndUpdate(
//        { email },
//        { $setOnInsert: { email, name, role: 'user' } },
//        { upsert: true, new: true }
//      )
// 5) await issueRefreshCookie(res, user) rồi res.redirect(CLIENT_URL)   (không đưa token lên URL)
app.get('/api/auth/google/callback', todo(10, 'callback OAuth'));

// =====================================================
// PHẦN CÓ SẴN: error handler + khởi động
// =====================================================
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ message: 'Lỗi máy chủ' });
});

async function start() {
  if (!JWT_SECRET) throw new Error('Thiếu JWT_SECRET trong file .env');
  await mongoose.connect(MONGODB_URI);
  console.log('Đã kết nối MongoDB');
  await seedUsers();
  app.listen(PORT, () => console.log(`Server chạy tại http://localhost:${PORT}`));
}

start().catch((err) => {
  console.error('Không khởi động được server:', err);
  process.exit(1);
});

// =====================================================
// PHẦN CÓ SẴN: error handler + khởi động
// =====================================================
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ message: 'Lỗi máy chủ' });
});

async function start() {
  if (!JWT_SECRET) throw new Error('Thiếu JWT_SECRET trong file .env');
  await mongoose.connect(MONGODB_URI);
  console.log('Đã kết nối MongoDB');
  await seedUsers();
  app.listen(PORT, () => console.log(`Server chạy tại http://localhost:${PORT}`));
}

start().catch((err) => {
  console.error('Không khởi động được server:', err);
  process.exit(1);
});