const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

// Vercel/serverless: OAuth callback and /api/me can land on different
// instances with separate ephemeral SQLite files. The signed session token
// must validate without the local sessions row, or login bounces back to
// the login page right after granting Kick access.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-session-sl-'));
process.env.DB_PATH = path.join(dir, 'test.db');
process.env.OAUTH_STATE_SECRET = 'test-secret-for-serverless-session';

const session = require('./session');
const db = require('./db');

const fakeReq = (token) => ({
  headers: { cookie: `pb_session=${token}` },
  get: () => undefined,
  secure: true,
});

test('سشن امضاشده بدون ردیف محلی هم معتبر است (نمونه دیگر سرورلس)', () => {
  const token = session.createSession(777, 'owner', null, 'somechannel');
  // Simulate landing on another instance: local row gone.
  db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
  const row = session.sessionOf(fakeReq(token));
  assert.ok(row, 'sealed session must validate cross-instance');
  assert.equal(row.channel_id, 777);
  assert.equal(row.role, 'owner');
  assert.equal(row.slug, 'somechannel');
});

test('توکن دستکاری‌شده رد می‌شود', () => {
  const token = session.createSession(778, 'owner', null, 'other');
  db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
  const tampered = token.slice(0, -2) + 'xx';
  assert.equal(session.sessionOf(fakeReq(tampered)), null);
});

test('نشست موقت مدیر بعد از خروج از روی امضا برنمی‌گردد', () => {
  const req = fakeReq(session.createSession(779, 'admin'));
  assert.equal(session.sessionOf(req).role, 'admin');
  session.deleteSession(req);
  assert.equal(session.sessionOf(req), null);
});
