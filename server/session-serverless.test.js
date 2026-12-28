const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

// Production uses persistent SQLite. A signed cookie never restores a revoked grant.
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

test('نشست استریمر و مادریتور بعد از خروج یا حذف دسترسی برنمی‌گردد', () => {
  for (const role of ['owner','moderator']) {
    const req = fakeReq(session.createSession(777, role, role==='moderator'?9100:null));
    assert.equal(session.sessionOf(req).role,role);
    session.deleteSession(req);
    assert.equal(session.sessionOf(req),null);
    assert.equal(session.sessionOf(req),null);
  }
  assert.equal(session.sessionOf(fakeReq('%')),null);
});

test('مرورگر فقط از مبدأ پنل تغییرات را ثبت می‌کند',()=>{
  const check=origin=>session.sameSite({headers:{origin,host:'studio.test'},secure:true});
  assert.equal(check('https://studio.test'),true);
  assert.equal(check('https://other.test'),false);
  assert.equal(check('http://studio.test'),false);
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
