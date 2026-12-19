const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const express = require('express');

// QR login: code creation, expiry, single-use, poll-token auth, approve binding, session cookie.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-qr-'));
process.env.DB_PATH = path.join(dir, 'test.db');

const db = require('./db');
const session = require('./session');
const qr = require('./qr');

const CHANNEL = 7001;
const now = Date.now();
db.prepare('INSERT INTO channels (id, slug, username, access_token, token_expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)')
  .run(CHANNEL, 'qrtest', 'qrtest', 'token-qr', now + 3600e3, now);

let server;
let base;
test.before(async () => {
  const app = express();
  app.use(express.json({ limit: '32kb' }));
  app.use('/qr', qr.router);
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});
test.after(() => new Promise((resolve) => server.close(resolve)));

const post = async (path, body, headers = {}) => {
  const res = await fetch(`${base}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
  return { status: res.status, headers: res.headers, data: await res.json().catch(() => ({})) };
};
const get = async (path, headers = {}) => {
  const res = await fetch(`${base}${path}`, { headers });
  return { status: res.status, data: await res.json().catch(() => ({})) };
};

test('ساختن کد: ۸ نویسه، یکتا، ۲ دقیقه اعتبار، وضعیت pending', () => {
  const c = qr.createCode();
  assert.match(c.code, qr.CODE_RE);
  assert.equal(c.code.length, 8);
  assert.ok(c.pollToken.length >= 32);
  assert.equal(c.expiresAt - c.createdAt, 120000);
  const row = db.prepare('SELECT * FROM qr_codes WHERE code = ?').get(c.code);
  assert.equal(row.status, 'pending');
  assert.equal(row.channel_id, null);
});

test('POST /qr/create برمی‌گرداند QR به‌صورت data URL و آدرس همین دامنه', async () => {
  const r = await post('/qr/create', {});
  assert.equal(r.status, 200);
  assert.match(r.data.code, qr.CODE_RE);
  assert.ok(r.data.qr.startsWith('data:image/png;base64,'));
  assert.equal(r.data.url, `${base}/qr.html?code=${r.data.code}`);
  assert.ok(r.data.poll_token);
});

test('کد منقضی: poll می‌گوید expired و info می‌گوید valid:false', async () => {
  const c = qr.createCode();
  db.prepare('UPDATE qr_codes SET expires_at = ? WHERE code = ?').run(Date.now() - 1000, c.code);
  assert.equal(qr.pollStatus(c.pollToken).status, 'expired');
  const info = await get(`/qr/info?code=${c.code}`);
  assert.equal(info.data.valid, false);
  const s = await post('/qr/status', { poll_token: c.pollToken });
  assert.equal(s.data.status, 'expired');
});

test('توکن اشتباه poll رد می‌شود', async () => {
  assert.equal(qr.pollStatus('no-such-token').status, 'not_found');
  const r = await post('/qr/status', { poll_token: 'no-such-token' });
  assert.equal(r.status, 404);
  assert.equal(r.data.error, 'not_found');
});

test('تأیید یک‌بار مصرف است و channel_id را می‌بندد', () => {
  const c = qr.createCode();
  assert.equal(qr.approveCode(c.code, CHANNEL), true);
  assert.equal(qr.approveCode(c.code, CHANNEL), false);
  const row = db.prepare('SELECT status, channel_id FROM qr_codes WHERE code = ?').get(c.code);
  assert.deepEqual(row, { status: 'approved', channel_id: CHANNEL });
});

test('تأیید کد منقضی یا لغوشده ممکن نیست', () => {
  const c = qr.createCode();
  qr.cancelCode(c.code);
  assert.equal(qr.approveCode(c.code, CHANNEL), false);
  assert.equal(qr.pollStatus(c.pollToken).status, 'expired');
});

test('جریان کامل: تأیید → poll می‌گوید approved و کوکی نشست می‌گذارد', async () => {
  const created = await post('/qr/create', {});
  assert.equal(created.status, 200);
  assert.equal(qr.approveCode(created.data.code, CHANNEL), true);

  const s = await post('/qr/status', { poll_token: created.data.poll_token });
  assert.equal(s.status, 200);
  assert.equal(s.data.status, 'approved');
  const cookie = s.headers.get('set-cookie') || '';
  assert.match(cookie, /^pb_session=/);
  assert.match(cookie, /HttpOnly/);

  const token = cookie.split(';')[0].split('=')[1];
  assert.equal(session.channelIdOf({ headers: { cookie: `pb_session=${token}` } }), CHANNEL);

  // The code is consumed: a second poll finds nothing.
  const again = await post('/qr/status', { poll_token: created.data.poll_token });
  assert.equal(again.status, 404);
});

test('تأیید بدون نشست 401 است', async () => {
  const c = qr.createCode();
  const r = await post('/qr/approve', { code: c.code });
  assert.equal(r.status, 401);
});



test('moderator sessions cannot approve or cancel a QR login', async () => {
  const c = qr.createCode();
  const token = session.createSession(CHANNEL, 'moderator', 7002);
  const cookie = { Cookie: `pb_session=${token}` };

  const approve = await post('/qr/approve', { code: c.code }, cookie);
  const cancel = await post('/qr/cancel', { code: c.code }, cookie);
  assert.equal(approve.status, 403);
  assert.equal(cancel.status, 403);
  assert.equal(qr.pollStatus(c.pollToken).status, 'pending');
});

test('owner session can approve a QR login', async () => {
  const c = qr.createCode();
  const token = session.createSession(CHANNEL);
  const approved = await post('/qr/approve', { code: c.code }, { Cookie: `pb_session=${token}` });
  assert.equal(approved.status, 200);
  assert.equal(qr.pollStatus(c.pollToken).status, 'approved');
});

test('باز شدن صفحهٔ QR روی گوشی کد را تمدید می‌کند تا ورود Kick منقضی نشود', async () => {
  const c = qr.createCode();
  // Almost expired: the phone has just scanned it.
  db.prepare('UPDATE qr_codes SET expires_at = ? WHERE code = ?').run(Date.now() + 5000, c.code);
  const info = await get(`/qr/info?code=${c.code}`);
  assert.equal(info.data.valid, true);
  assert.ok(info.data.expires_at > Date.now() + 60000, 'expiry extended by a TTL');
  // Desktop poll adopts the extended expiry and stays pending.
  const s = await post('/qr/status', { poll_token: c.pollToken });
  assert.equal(s.data.status, 'pending');
  assert.equal(s.data.expires_at, info.data.expires_at);
  // Still approvable after the original expiry would have passed.
  assert.equal(qr.approveCode(c.code, CHANNEL), true);
});

test('تمدید کد سقف عمر دارد و کد مرده را زنده نمی‌کند', () => {
  const c = qr.createCode();
  const created = db.prepare('SELECT created_at FROM qr_codes WHERE code = ?').get(c.code).created_at;
  const nearCap = created + qr.MAX_LIFETIME_MS - 1000;
  db.prepare('UPDATE qr_codes SET expires_at = ? WHERE code = ?').run(nearCap + 500, c.code);
  assert.equal(qr.extendCode(c.code, nearCap), created + qr.MAX_LIFETIME_MS);
  const dead = qr.createCode();
  qr.cancelCode(dead.code);
  assert.equal(qr.extendCode(dead.code), null);
});
