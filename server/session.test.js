const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

// Sliding session expiry: a session used while its remaining lifetime is
// below half gets pushed back to now + 30 days (at most 30 days ahead per
// refresh); a fresh session is left alone; an expired session stays dead.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-session-'));
process.env.DB_PATH = path.join(dir, 'test.db');

const session = require('./session');
const db = require('./db');

const C = 4001;
const now = Date.now();
db.prepare('INSERT INTO channels (id, slug, username, access_token, token_expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)')
  .run(C, 'sess', 'sess', 'token-sess', now + 3600e3, now);

const fakeReq = (token) => ({
  headers: { cookie: `pb_session=${token}` },
  get: () => undefined,
  secure: false,
});

test('نشست نیمه‌تمام با هر استفاده تمدید می‌شود، حداکثر ۳۰ روز جلوتر', () => {
  const token = session.createSession(C);
  // Pretend 29 of the 30 days have passed.
  db.prepare('UPDATE sessions SET expires_at = ? WHERE token = ?').run(Date.now() + 86400e3, token);
  const req = fakeReq(token);
  const row = session.sessionOf(req);
  assert.ok(row, 'session must still be valid');
  assert.equal(req._sessionRefreshed, token, 'refresh must be flagged for the cookie');
  const after = db.prepare('SELECT expires_at FROM sessions WHERE token = ?').get(token).expires_at;
  assert.ok(after - Date.now() > 29 * 86400e3, 'expiry must be pushed back to ~30 days');
  assert.ok(after - Date.now() <= 30 * 86400e3 + 1000, 'expiry must not exceed 30 days ahead');

  // The refreshed cookie carries the same 30-day Max-Age.
  const res = { headers: {}, setHeader(k, v) { this.headers[k] = v; } };
  session.refreshCookie(req, res);
  assert.match(res.headers['Set-Cookie'], /Max-Age=2592000/);
});

test('نشست تازه دست نخورده می‌ماند و کوکی دوباره صادر نمی‌شود', () => {
  const token = session.createSession(C);
  const before = db.prepare('SELECT expires_at FROM sessions WHERE token = ?').get(token).expires_at;
  const req = fakeReq(token);
  assert.ok(session.sessionOf(req));
  assert.equal(req._sessionRefreshed, undefined);
  const after = db.prepare('SELECT expires_at FROM sessions WHERE token = ?').get(token).expires_at;
  assert.equal(after, before, 'a fresh session must not be rewritten');
  const res = { headers: {}, setHeader(k, v) { this.headers[k] = v; } };
  session.refreshCookie(req, res);
  assert.equal(res.headers['Set-Cookie'], undefined);
});

test('نشست منقضی مرده می‌ماند', () => {
  const token = session.createSession(C);
  db.prepare('UPDATE sessions SET expires_at = ? WHERE token = ?').run(Date.now() - 1000, token);
  assert.equal(session.sessionOf(fakeReq(token)), null);
});
