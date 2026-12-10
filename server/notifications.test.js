const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-notif-'));
process.env.DB_PATH = path.join(dir, 'test.db');
process.env.ADMIN_KEY = 'super-secret-owner-key-9988';
process.env.KICK_CLIENT_ID = 'kick-client-1234';
process.env.KICK_CLIENT_SECRET = 'kick-secret-1234';
process.env.TELEGRAM_BOT_TOKEN = '123456:telegram-test-token';
process.env.TELEGRAM_BOT_USERNAME = 'PatoghKickBot';

const express = require('express');
const db = require('./db');
const session = require('./session');
const notifications = require('./notifications');
const adminRoutes = require('./admin-routes');

const A = 2001;
const B = 2002;
const now = Date.now();
db.prepare('INSERT INTO channels (id, slug, username, plan, created_at) VALUES (?, ?, ?, ?, ?)')
  .run(A, 'streamer_alpha', 'AlphaStream', 'free', now);
db.prepare('INSERT INTO channels (id, slug, username, plan, created_at) VALUES (?, ?, ?, ?, ?)')
  .run(B, 'streamer_beta', 'BetaStream', 'pro', now);

const cookieA = session.createSession(A, 'owner');
const cookieB = session.createSession(B, 'owner');

const app = express();
app.use(express.json());
app.use('/api/notifications', notifications.router);
app.use('/admin', adminRoutes);
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  res.status(err.httpStatus || err.status || 500).json({ error: 'request_failed', message: err.message });
});

const server = http.createServer(app);
test.before(() => new Promise((resolve) => server.listen(0, '127.0.0.1', resolve)));
test.after(() => new Promise((resolve) => server.close(resolve)));

function call(method, pathname, { body, headers = {}, cookie = '' } = {}) {
  return new Promise((resolve, reject) => {
    const payload = body === undefined ? '' : JSON.stringify(body);
    const req = http.request({
      hostname: '127.0.0.1',
      port: server.address().port,
      path: pathname,
      method,
      headers: {
        ...(cookie ? { Cookie: `pb_session=${encodeURIComponent(cookie)}` } : {}),
        ...(payload ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) } : {}),
        ...headers,
      },
    }, (res) => {
      let raw = '';
      res.on('data', (c) => { raw += c; });
      res.on('end', () => {
        let json = null;
        try { json = JSON.parse(raw); } catch {}
        resolve({ status: res.statusCode, json, raw });
      });
    });
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

test('بدون سشن، خواندن اعلان‌ها 401 می‌دهد', async () => {
  const res = await call('GET', '/api/notifications');
  assert.equal(res.status, 401);
  assert.equal(res.json.error, 'not_logged_in');
});

test('ادمین به همه استریمرها اعلان می‌فرستد و هر دو آن را می‌بینند', async () => {
  const sent = await call('POST', '/admin/api/notifications', {
    body: { title: 'به‌روزرسانی جدید', body: 'قابلیت تازه اضافه شد.', kind: 'update', confirm: true },
    headers: { 'x-admin-key': 'super-secret-owner-key-9988' },
  });
  assert.equal(sent.status, 200);
  assert.equal(sent.json.ok, true);
  assert.equal(sent.json.target_count, 2);
  assert.equal(sent.json.channel_id, null);

  const a = await call('GET', '/api/notifications', { cookie: cookieA });
  assert.equal(a.status, 200);
  assert.equal(a.json.unread, 1);
  assert.equal(a.json.items[0].title, 'به‌روزرسانی جدید');
  assert.equal(a.json.items[0].is_read, false);

  const b = await call('GET', '/api/notifications', { cookie: cookieB });
  assert.equal(b.status, 200);
  assert.equal(b.json.unread, 1);
});

test('ادمین بدون تایید نهایی نمی‌تواند اعلان بفرستد', async () => {
  const res = await call('POST', '/admin/api/notifications', {
    body: { title: 'بدون تایید', body: 'نباید ارسال شود.' },
    headers: { 'x-admin-key': 'super-secret-owner-key-9988' },
  });
  assert.equal(res.status, 400);
});

test('ادمین به یک استریمر خاص اعلان می‌فرستد؛ دیگری نمی‌بیند', async () => {
  const sent = await call('POST', '/admin/api/notifications', {
    body: { title: 'پیام خصوصی', body: 'فقط برای آلفا', channel_id: A, confirm: true },
    headers: { 'x-admin-key': 'super-secret-owner-key-9988' },
  });
  assert.equal(sent.status, 200);
  assert.equal(sent.json.target_count, 1);

  const a = await call('GET', '/api/notifications', { cookie: cookieA });
  assert.ok(a.json.items.some((i) => i.title === 'پیام خصوصی'));
  const b = await call('GET', '/api/notifications', { cookie: cookieB });
  assert.ok(!b.json.items.some((i) => i.title === 'پیام خصوصی'));
});

test('خوانده‌شدن تکی و همه‌خوان: شمارنده خوانده‌نشده کم می‌شود', async () => {
  const before = await call('GET', '/api/notifications/unread-count', { cookie: cookieA });
  assert.equal(before.status, 200);
  assert.ok(before.json.unread >= 2);

  const list = await call('GET', '/api/notifications', { cookie: cookieA });
  const firstId = list.json.items[0].id;
  const read = await call('POST', `/api/notifications/${firstId}/read`, { cookie: cookieA });
  assert.equal(read.status, 200);
  assert.equal(read.json.unread, before.json.unread - 1);

  // خواندن اعلان B توسط A نباید ممکن باشد (اعلان خصوصی B در لیست A نیست).
  const bList = await call('GET', '/api/notifications', { cookie: cookieB });
  const bPrivate = bList.json.items.find((i) => i.title === 'پیام خصوصی');
  assert.equal(bPrivate, undefined);

  const all = await call('POST', '/api/notifications/read-all', { cookie: cookieA });
  assert.equal(all.status, 200);
  assert.equal(all.json.unread, 0);
  const after = await call('GET', '/api/notifications/unread-count', { cookie: cookieA });
  assert.equal(after.json.unread, 0);
});

test('ادمین لیست اعلان‌های ارسالی را می‌بیند', async () => {
  const res = await call('GET', '/admin/api/notifications', {
    headers: { 'x-admin-key': 'super-secret-owner-key-9988' },
  });
  assert.equal(res.status, 200);
  assert.ok(Array.isArray(res.json.items));
  assert.ok(res.json.items.some((i) => i.title === 'به‌روزرسانی جدید'));
  assert.ok(res.json.items.some((i) => i.title === 'پیام خصوصی'));
});

test('ارسال اعلان به استریمر ناموجود 404 می‌دهد', async () => {
  const res = await call('POST', '/admin/api/notifications', {
    body: { title: 'اشتباه', channel_id: 999999, confirm: true },
    headers: { 'x-admin-key': 'super-secret-owner-key-9988' },
  });
  assert.equal(res.status, 404);
});
