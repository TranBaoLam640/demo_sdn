import { useEffect, useMemo, useState } from 'react';

// ---------- Helpers base64url <-> JSON (hỗ trợ UTF-8 / tiếng Việt) ----------
function b64urlDecode(x) {
  const bin = atob(x.replace(/-/g, '+').replace(/_/g, '/'));
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return JSON.parse(new TextDecoder('utf-8').decode(bytes));
}
function b64urlEncode(obj) {
  const bytes = new TextEncoder().encode(JSON.stringify(obj));
  let bin = '';
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
// Giải mã JWT (chỉ để hiển thị, KHÔNG phải xác thực)
function decodeJwt(token) {
  const [h, p, s] = token.split('.');
  return { header: b64urlDecode(h), payload: b64urlDecode(p), signature: s, parts: [h, p, s] };
}

// Gọi API, trả về { status, ok, data }
async function api(path, { method = 'GET', token, body } = {}) {
  const res = await fetch(path, {
    method,
    headers: {
      ...(body && { 'Content-Type': 'application/json' }),
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try { data = await res.json(); } catch { /* không có body */ }
  return { status: res.status, ok: res.ok, data };
}

const GoogleIcon = () => (
  <svg width="18" height="18" viewBox="0 0 48 48">
    <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z"/>
    <path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.6 5.9c4.4-4.1 7-10.1 7-17.6z"/>
    <path fill="#FBBC05" d="M10.5 28.7c-.5-1.4-.8-3-.8-4.7s.3-3.2.8-4.7l-7.9-6.1C1 16.4 0 20.1 0 24s1 7.6 2.6 10.8l7.9-6.1z"/>
    <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.6-5.9c-2.1 1.4-4.9 2.3-8.3 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z"/>
  </svg>
);

export default function App() {
  // Access token chỉ nằm trong bộ nhớ (state), KHÔNG lưu localStorage
  const [token, setToken] = useState(null);
  const [booting, setBooting] = useState(true);
  const [email, setEmail] = useState('demo@example.com');
  const [password, setPassword] = useState('123456');
  const [result, setResult] = useState(null); // { label, status, data }
  const [error, setError] = useState('');
  const [now, setNow] = useState(Date.now());

  // Khi mở trang: thử lấy access token từ refresh token (HttpOnly cookie)
  // Cũng là bước hoàn tất sau khi OAuth Google redirect về
  useEffect(() => {
    localStorage.removeItem('token'); // dọn token cũ của phiên bản trước
    const err = new URLSearchParams(window.location.search).get('error');
    if (err) {
      setError(`OAuth thất bại: ${err}`);
      window.history.replaceState({}, '', '/');
    }
    api('/api/auth/refresh', { method: 'POST' })
      .then((r) => r.ok && setToken(r.data.accessToken))
      .finally(() => setBooting(false));
  }, []);

  // Đồng hồ đếm ngược hạn token
  useEffect(() => {
    if (!token) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [token]);

  const decoded = useMemo(() => (token ? decodeJwt(token) : null), [token]);
  const remaining = decoded ? decoded.payload.exp - Math.floor(now / 1000) : 0;

  async function login(e) {
    e.preventDefault();
    setError('');
    const r = await api('/api/auth/login', { method: 'POST', body: { email, password } });
    if (!r.ok) return setError(r.data?.message || 'Đăng nhập thất bại');
    setToken(r.data.accessToken);
    setResult(null);
  }

  async function call(label, path, useToken = token) {
    const r = await api(path, { token: useToken });
    setResult({ label, status: r.status, data: r.data });
  }

  async function refresh() {
    const r = await api('/api/auth/refresh', { method: 'POST' });
    if (r.ok) setToken(r.data.accessToken);
    setResult({ label: 'POST /api/auth/refresh', status: r.status, data: r.ok ? { message: 'Đã cấp access token mới' } : r.data });
  }

  // Giả mạo: sửa role -> admin nhưng giữ nguyên chữ ký cũ
  function forgedToken() {
    const forged = { ...decoded.payload, role: 'admin' };
    return `${decoded.parts[0]}.${b64urlEncode(forged)}.${decoded.parts[2]}`;
  }

  async function logout() {
    await api('/api/auth/logout', { method: 'POST' });
    setToken(null);
    setResult(null);
    setError('');
  }

  if (booting) {
    return <div className="page"><div className="card"><p className="sub">Đang kiểm tra phiên đăng nhập...</p></div></div>;
  }

  // ---------- Màn hình đăng nhập ----------
  if (!token) {
    return (
      <div className="page">
        <div className="card">
          <h1>Demo JWT & OAuth 2.0</h1>
          <p className="sub">React + Node.js + Express</p>

          <h3><span className="badge">JWT</span>Đăng nhập email / mật khẩu</h3>
          <form onSubmit={login}>
            <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" />
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Mật khẩu" />
            <button type="submit" className="primary">Đăng nhập</button>
          </form>

          <div className="divider">HOẶC</div>

          <h3><span className="badge">OAuth 2.0</span>Đăng nhập bằng tài khoản Google</h3>
          <button className="google" onClick={() => (window.location.href = '/api/auth/google')}>
            <GoogleIcon /> Đăng nhập với Google
          </button>

          {error && <div className="error">{error}</div>}
          <p className="hint">
            Tài khoản demo: demo@example.com (user) hoặc admin@example.com (admin), mật khẩu 123456
          </p>
        </div>
      </div>
    );
  }

  // ---------- Màn hình sau đăng nhập ----------
  const expired = remaining <= 0;
  return (
    <div className="page">
      <div className="card">
        <h1>Đã đăng nhập ✅</h1>
        <p className="sub">
          Xin chào, {decoded.payload.name} · role: <b>{decoded.payload.role}</b>
        </p>

        <div className={`countdown ${expired ? 'bad' : 'ok'}`}>
          {expired ? '⛔ Access token đã hết hạn' : `⏳ Access token hết hạn sau ${remaining}s`}
        </div>

        <div className="label">Access token (Header . Payload . Signature)</div>
        <div className="token">
          <span className="t-header">{decoded.parts[0]}</span>.
          <span className="t-payload">{decoded.parts[1]}</span>.
          <span className="t-sig">{decoded.parts[2]}</span>
        </div>

        <div className="label l-header">Header</div>
        <pre>{JSON.stringify(decoded.header, null, 2)}</pre>
        <div className="label l-payload">Payload</div>
        <pre>{JSON.stringify(decoded.payload, null, 2)}</pre>
        <div className="label l-sig">Signature</div>
        <pre>{decoded.signature}</pre>

        <div className="label">Thử gọi API</div>
        <div className="row">
          <button className="primary" onClick={() => call('GET /api/profile', '/api/profile')}>/api/profile</button>
          <button className="primary" onClick={() => call('GET /api/admin', '/api/admin')}>/api/admin</button>
          <button className="ghost" onClick={refresh}>🔄 Refresh token</button>
        </div>
        <div className="row">
          <button
            className="danger"
            onClick={() => call('GET /api/admin (token bị sửa role=admin)', '/api/admin', forgedToken())}
          >
            😈 Gửi token giả mạo role=admin
          </button>
          <button className="ghost" onClick={logout}>Đăng xuất</button>
        </div>

        {result && (
          <>
            <div className="label">
              Kết quả: {result.label} →{' '}
              <span className={`status ${result.status < 400 ? 'ok' : 'bad'}`}>{result.status}</span>
            </div>
            <pre>{JSON.stringify(result.data, null, 2)}</pre>
          </>
        )}
        {error && <div className="error">{error}</div>}
      </div>
    </div>
  );
}
