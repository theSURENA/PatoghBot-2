const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');

// Batch 10: full-scope first login, top donators, report search + CSV.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-batch10-'));
process.env.DB_PATH = path.join(dir, 'test.db');
delete process.env.KICK_SCOPES;
process.env.ADMIN_KEY = 'test-admin-key-0123456789';

const express = require('express');
const config = require('./config');
const db = require('./db');
const session = require('./session');
const reports = require('./reports');
const routes = require('./routes');
const adminRoutes = require('./admin-routes');

const C = 9201;
const now = Date.now();
db.prepare('INSERT INTO channels (id, slug, username, access_token, token_expires_at, scopes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
  .run(C, 'batchchan', 'batchchan', 'token-owner', now + 3600e3, 'user:read channel:read', now);
const ownerSession = session.createSession(C);
db.prepare("INSERT INTO moderators(channel_id,kick_user_id,username,added_at) VALUES(?,?,'fixture_access',0)").run(C,5151);
const moderatorSession = session.createSession(C, 'moderator', 5151);

const DAY = 86400e3;
const don = db.prepare('INSERT INTO donations (channel_id, external_id, donor, amount, message, created_at) VALUES (?, ?, ?, ?, ?, ?)');
don.run(C, 'd1', 'Alpha', 100000, 'hello', now - 1 * DAY);
don.run(C, 'd2', 'alpha', 50000, '', now - 2 * DAY);
// Keep the highest current-month donation inside the Jalali month, including days 1–3.
don.run(C, 'd3', 'Beta', 300000, 'big', now);
don.run(C, 'd4', 'Gamma', 20000, '', now - 40 * DAY);
don.run(C, 'd5', 'Delta', 900000, 'old', now - 90 * DAY);
db.prepare('INSERT INTO events (channel_id, type, username, amount, created_at) VALUES (?, ?, ?, ?, ?)')
  .run(C, 'follow', 'Alpha', 0, now - DAY);
db.prepare(`INSERT INTO chat_messages (id, channel_id, sender_id, username, content, created_at)
  VALUES (?, ?, ?, ?, ?, ?)`).run('m1', C, 1, 'Alpha', 'salam chat', now - DAY);

const app = express();
app.use(express.json());
app.use('/api', routes.api);
app.use('/admin', adminRoutes);
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  res.status(err.httpStatus || err.status || 500).json({ error: 'request_failed', message: err.message });
});
const server = http.createServer(app);
test.before(() => new Promise((resolve) => server.listen(0, '127.0.0.1', resolve)));
test.after(() => new Promise((resolve) => server.close(resolve)));

function request(pathname, token, extraHeaders = {}, method = 'GET', body = null) {
  return new Promise((resolve, reject) => {
    const req = http.request({
      hostname: '127.0.0.1', port: server.address().port, path: pathname, method,
      headers: { ...(token ? { Cookie: `pb_session=${encodeURIComponent(token)}` } : {}), ...extraHeaders },
    }, (res) => {
      let data = '';
      res.setEncoding('utf8');
      res.on('data', (part) => { data += part; });
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: data }));
    });
    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}

test('ورود اول با دسترسی کامل است: مادریشن و ریواردها در اسکوپ پیش‌فرض‌اند', () => {
  for (const s of ['moderation:ban', 'moderation:chat_message:manage', 'channel:rewards:read', 'channel:rewards:write']) {
    assert.ok(config.kick.scopes.split(/\s+/).includes(s), s);
    assert.ok(config.kick.fullScopes.split(/\s+/).includes(s), s);
  }
});

test('/me ناقص‌بودن اسکوپ توکن قدیمی را گزارش می‌کند؛ مادریتور null می‌گیرد', async () => {
  let me = JSON.parse((await request('/api/me', ownerSession)).body);
  assert.equal(me.scopes_complete, false);
  assert.ok(me.missing_scopes.includes('moderation:ban'));
  assert.ok(me.missing_scopes.includes('channel:rewards:write'));

  db.prepare('UPDATE channels SET scopes = ? WHERE id = ?').run(config.kick.fullScopes, C);
  me = JSON.parse((await request('/api/me', ownerSession)).body);
  assert.equal(me.scopes_complete, true);
  assert.deepEqual(me.missing_scopes, []);

  const mod = JSON.parse((await request('/api/me', moderatorSession)).body);
  assert.equal(mod.scopes_complete, null);
});

test('برترین حامیان: رتبه‌بندی واقعی، سقف ۳/۵/۱۰ و بازه', async () => {
  const all = reports.topDonators(C, { limit: 3, period: 'all' });
  assert.equal(all.items.length, 3);
  assert.equal(all.items[0].donor, 'Delta');
  assert.equal(all.items[1].donor, 'Beta');
  // Alpha/alpha merge case-insensitively: 150k over 2 donations.
  assert.equal(all.items[2].total, 150000);
  assert.equal(all.items[2].count, 2);

  const month = reports.topDonators(C, { limit: 10, period: 'month' });
  assert.ok(!month.items.some((i) => i.donor === 'Delta'), 'old donation excluded from month');
  assert.equal(month.items[0].donor, 'Beta');

  const bad = reports.topDonators(C, { limit: 7, period: 'nope' });
  assert.equal(bad.limit, 5);
  assert.equal(bad.period, 'all');

  const viaApi = JSON.parse((await request('/api/donations/top?limit=3&period=all', ownerSession)).body);
  assert.equal(viaApi.items.length, 3);
  assert.equal((await request('/api/donations/top', null)).status, 401);
});

test('جست‌وجوی گزارش: نوع، بازه و متن؛ خروجی CSV همان نتیجه فیلترشده است', async () => {
  const byText = reports.searchReports(C, { type: 'donations', q: 'alpha' });
  assert.equal(byText.count, 2);

  const ranged = reports.searchReports(C, { type: 'donations', from: now - 10 * DAY, to: now });
  assert.equal(ranged.count, 3);

  const events = reports.searchReports(C, { type: 'events', q: 'follow' });
  assert.equal(events.count, 1);
  assert.equal(events.items[0].detail.type, 'follow');

  const chat = reports.searchReports(C, { type: 'chat', q: 'salam' });
  assert.equal(chat.count, 1);

  const csv = reports.searchCsv(byText);
  assert.ok(csv.startsWith('﻿'));
  assert.ok(csv.includes('Alpha'));
  assert.equal(csv.trim().split('\r\n').length, 3); // header + 2 rows

  const viaApi = await request('/api/reports/search?type=donations&q=beta&format=csv', ownerSession);
  assert.equal(viaApi.status, 200);
  assert.match(viaApi.headers['content-type'], /text\/csv/);
  assert.ok(viaApi.body.includes('Beta'));
  assert.ok(!viaApi.body.includes('Delta'));
});

test('ادمین: ADMIN_KEY به‌صورت Bearer پذیرفته می‌شود؛ کلید اشتباه ۴۰۳؛ توکن سشن همچنان کار می‌کند', async () => {
  const key = 'test-admin-key-0123456789';
  const ok = await request('/admin/api/health', null, { Authorization: `Bearer ${key}` });
  assert.equal(ok.status, 200);

  const wrong = await request('/admin/api/health', null, { Authorization: 'Bearer wrong-key-0123456789' });
  assert.equal(wrong.status, 403);

  const login = await request('/admin/api/login', null,
    { 'Content-Type': 'application/json' }, 'POST', JSON.stringify({ admin_key: key }));
  assert.equal(login.status, 200);
  const { token } = JSON.parse(login.body);
  const viaSession = await request('/admin/api/health', null, { Authorization: `Bearer ${token}` });
  assert.equal(viaSession.status, 200);

  const viaHeader = await request('/admin/api/health', null, { 'x-admin-key': key });
  assert.equal(viaHeader.status, 200);
});

test('کلید دونوفا با ENCRYPTION_KEY مهر می‌شود و خواندنش درست برمی‌گردد', () => {
  process.env.ENCRYPTION_KEY = 'test-encryption-key-batch10';
  const donofa = require('./donofa');
  donofa.saveKey(C, 'Api donofa-secret-key-123');
  const raw = db.prepare('SELECT api_key FROM donofa_keys WHERE channel_id = ?').get(C).api_key;
  assert.ok(!raw.includes('donofa-secret-key-123'), 'raw key must not be stored plaintext');
  assert.equal(donofa.hasKey(C), true);
  // Re-saving the same key keeps working (sealed compare in JS).
  donofa.saveKey(C, 'donofa-secret-key-123');
  assert.equal(donofa.hasKey(C), true);
  delete process.env.ENCRYPTION_KEY;
});

test('حریم خصوصی و صفحه اصلی با واقعیت فعلی هم‌خوان‌اند', () => {
  const privacy = fs.readFileSync(path.join(__dirname, '..', 'public', 'privacy.html'), 'utf8');
  for (const needle of ['دسترسی کامل', 'ENCRYPTION_KEY', 'AES-256-GCM', 'ریمیت', 'Gemini', 'مینی‌اپ', 'تاریخچه تغییرات', '۱۴ روز']) {
    assert.ok(privacy.includes(needle), needle);
  }
  assert.ok(!privacy.includes('کلید Donofa در پایگاه داده به شکل ساده'), 'stale plaintext claim gone');
  const home = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');
  assert.ok(home.includes('اتاق کنترل <span class="hero-accent">استریم</span>'));
  assert.ok(home.includes('ویجت'));
  assert.ok(home.includes('برترین حامیان'));
});
