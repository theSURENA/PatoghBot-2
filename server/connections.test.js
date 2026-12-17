const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-connections-'));
process.env.DB_PATH = path.join(dir, 'test.db');

const express = require('express');
const db = require('./db');
const session = require('./session');
const donofa = require('./donofa');
const routes = require('./routes');

donofa.sync = async () => {};
donofa.verifyKey = async () => true;

const A = 3001;
const B = 3002;
const now = Date.now();
const insert = db.prepare('INSERT INTO channels (id, slug, username, access_token, token_expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)');
insert.run(A, 'parham', 'parham', 'token-A', now + 3600e3, now);
insert.run(B, 'shimizu', 'shimizu', 'token-B', now + 3600e3, now);
const sessions = { [A]: session.createSession(A), [B]: session.createSession(B) };
db.prepare("INSERT INTO moderators(channel_id,kick_user_id,username,added_at) VALUES(?,?,'fixture_access',0)").run(A,3555);
const moderatorSession = session.createSession(A, 'moderator', 3555);

const app = express();
app.use(express.json());
app.use('/api', routes.api);
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  res.status(err.httpStatus || err.status || 500).json({ error: 'request_failed', message: err.message });
});
const server = http.createServer(app);

test.before(() => new Promise((resolve) => server.listen(0, '127.0.0.1', resolve)));
test.after(() => new Promise((resolve) => server.close(resolve)));

function request(method, pathname, token, value) {
  return new Promise((resolve, reject) => {
    const body = value === undefined ? '' : JSON.stringify(value);
    const req = http.request({
      hostname: '127.0.0.1',
      port: server.address().port,
      path: pathname,
      method,
      headers: {
        ...(token ? { Cookie: `pb_session=${encodeURIComponent(token)}` } : {}),
        ...(body ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) } : {}),
      },
    }, (res) => {
      let data = '';
      res.setEncoding('utf8');
      res.on('data', (part) => { data += part; });
      res.on('end', () => resolve({ status: res.statusCode, body: data }));
    });
    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}

test('ورود به API کلید Donofa را بدون نشست رد می‌کند', async () => {
  const res = await request('PUT', '/api/donofa/key', null, { api_key: 'secret-A' });
  assert.equal(res.status, 401);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM donofa_keys').get().n, 0);
});

test('کلید Donofa فقط برای کانال نشست ذخیره می‌شود و در پاسخ برنمی‌گردد', async () => {
  const secret = 'donofa-secret-for-channel-A';
  const saved = await request('PUT', '/api/donofa/key', sessions[A], { api_key: secret });
  assert.equal(saved.status, 200);
  const savedJson = JSON.parse(saved.body);
  assert.equal(savedJson.ok, true);
  assert.equal(savedJson.has_key, true);
  assert.equal(saved.body.includes(secret), false);
  assert.equal(db.prepare('SELECT api_key FROM donofa_keys WHERE channel_id = ?').get(A).api_key, secret);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM donofa_keys WHERE channel_id = ?').get(B).n, 0);

  const meA = await request('GET', '/api/me', sessions[A]);
  const meB = await request('GET', '/api/me', sessions[B]);
  assert.equal(JSON.parse(meA.body).donofa_ready, true);
  assert.equal(JSON.parse(meB.body).donofa_ready, false);
  assert.equal(meA.body.includes(secret), false);
});

test('قطع Donofa فقط کلید همان کانال را پاک می‌کند', async () => {
  const res = await request('DELETE', '/api/donofa/key', sessions[A]);
  assert.equal(res.status, 200);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM donofa_keys WHERE channel_id = ?').get(A).n, 0);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM donofa_keys WHERE channel_id = ?').get(B).n, 0);
});

test('کلید خالی برای Donofa ذخیره نمی‌شود', async () => {
  const res = await request('PUT', '/api/donofa/key', sessions[B], { api_key: '   ' });
  assert.equal(res.status, 400);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM donofa_keys WHERE channel_id = ?').get(B).n, 0);
});



test('نشست مادریتور دسترسی عملیاتی کامل دارد ولی کلید Donofa را نمی‌بیند و نمی‌تواند عوض کند', async () => {
  donofa.saveKey(A, 'private-moderator-key');
  db.prepare('INSERT INTO donations (channel_id, external_id, donor, amount, message, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .run(A, 'moderator-private-donation', 'private-donor', 5000, 'private message', now);
  const me = await request('GET', '/api/me', moderatorSession);
  assert.equal(me.status, 200);
  assert.ok(JSON.parse(me.body).settings && typeof JSON.parse(me.body).settings === 'object');
  assert.equal(JSON.parse(me.body).donofa_ready, true);
  assert.equal(me.body.includes('private-moderator-key'), false, 'key value never leaks');

  const key = await request('PUT', '/api/donofa/key', moderatorSession, { api_key: 'not-allowed' });
  assert.equal(key.status, 403, 'Donofa key entry stays owner-only');
  const backup = await request('GET', '/api/settings/export', moderatorSession);
  assert.equal(backup.status, 200);
  const reports = await request('GET', '/api/reports', moderatorSession);
  assert.equal(reports.status, 200);
  const dashboard = await request('GET', '/api/dashboard', moderatorSession);
  assert.equal(dashboard.status, 200);
  const data = JSON.parse(dashboard.body);
  assert.equal(data.counters.donations_total, 5000);
  assert.equal(data.donations.length, 1);

  const cockpit = await request('GET', '/api/cockpit', moderatorSession);
  assert.equal(cockpit.status, 200);
  const live = JSON.parse(cockpit.body);
  assert.equal(live.donations.length, 1);
});

test('مادریتور در /me داده‌ی عملیاتی کامل می‌بیند ولی فهرست پلن‌ها را نه', async () => {
  const res = await request('GET', '/api/me', moderatorSession);
  assert.equal(res.status, 200);
  const me = JSON.parse(res.body);
  assert.equal(me.role, 'moderator');
  assert.equal(me.channel.slug, 'parham');
  assert.equal(me.channel.id, 3001);
  assert.deepEqual(me.plans, [], 'plan catalog (billing) stays owner-only');
  assert.ok(me.settings && typeof me.settings === 'object');
  assert.equal(me.donofa_ready, true);
  assert.ok(me.quota && Number.isFinite(me.quota.limit), 'quota stays: live-operation data');
  if (me.bot) assert.deepEqual(Object.keys(me.bot), ['username']);
});

test('صاحب کانال در /me همه‌چیز را مثل قبل می‌بیند', async () => {
  const res = await request('GET', '/api/me', sessions[3001]);
  assert.equal(res.status, 200);
  const me = JSON.parse(res.body);
  assert.equal(me.role, 'owner');
  assert.equal(me.plans.length, 3);
  assert.ok(me.plan.botMessagesPerDay > 0, 'owner still gets the full plan object');
  assert.ok(me.settings && typeof me.settings === 'object');
});
