const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-command-routes-'));
process.env.DB_PATH = path.join(dir, 'test.db');

const express = require('express');
const db = require('./db');
const session = require('./session');
const routes = require('./routes');

const A = 5001;
const B = 5002;
const now = Date.now();
const insertChannel = db.prepare('INSERT INTO channels (id, slug, username, access_token, token_expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)');
insertChannel.run(A, 'channel-a', 'channel-a', 'token-A', now + 3600e3, now);
insertChannel.run(B, 'channel-b', 'channel-b', 'token-B', now + 3600e3, now);
const sessions = { [A]: session.createSession(A), [B]: session.createSession(B) };
const commandInsert = db.prepare(`INSERT INTO commands (channel_id, name, response, aliases, created_at)
  VALUES (?, ?, ?, '[]', ?)`);
const timerInsert = db.prepare('INSERT INTO timers (channel_id, name, message, interval_sec) VALUES (?, ?, ?, ?)');
const commandA = commandInsert.run(A, 'hello', 'old response', now).lastInsertRowid;
commandInsert.run(A, 'another', 'separate command', now);
const commandB = commandInsert.run(B, 'private', 'channel B response', now).lastInsertRowid;
const timerA = timerInsert.run(A, 'timer-a', 'old timer', 900).lastInsertRowid;
const timerB = timerInsert.run(B, 'timer-b', 'channel B timer', 900).lastInsertRowid;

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

function request(method, pathname, token, body) {
  return new Promise((resolve, reject) => {
    const text = body === undefined ? '' : JSON.stringify(body);
    const req = http.request({
      hostname: '127.0.0.1', port: server.address().port, path: pathname, method,
      headers: {
        ...(token ? { Cookie: `pb_session=${encodeURIComponent(token)}` } : {}),
        ...(text ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(text) } : {}),
      },
    }, (res) => {
      let data = '';
      res.setEncoding('utf8');
      res.on('data', (part) => { data += part; });
      res.on('end', () => resolve({ status: res.statusCode, body: data }));
    });
    req.on('error', reject);
    if (text) req.write(text);
    req.end();
  });
}

test('دستور سفارشی از داشبورد ویرایش می‌شود و کول‌داون و دسترسی حفظ می‌شوند', async () => {
  const res = await request('PATCH', `/api/commands/${commandA}`, sessions[A], {
    name: 'greeting', response: 'درود {user}', aliases: ['hello'], cooldown_sec: 25,
    user_cooldown_sec: 8, required_role: 'vip', live_only: true, enabled: false,
  });
  assert.equal(res.status, 200);
  assert.deepEqual(db.prepare('SELECT name, response, aliases, enabled, cooldown_sec, user_cooldown_sec, required_role, live_only FROM commands WHERE id = ?').get(commandA), {
    name: 'greeting', response: 'درود {user}', aliases: '["hello"]', enabled: 0,
    cooldown_sec: 25, user_cooldown_sec: 8, required_role: 'vip', live_only: 1,
  });
});

test('ویرایش تایمر نام، پیام و فاصله را ذخیره می‌کند', async () => {
  const res = await request('PATCH', `/api/timers/${timerA}`, sessions[A], {
    name: 'new timer', message: 'متن تازه', interval_sec: 1800, enabled: false,
  });
  assert.equal(res.status, 200);
  assert.deepEqual(db.prepare('SELECT name, message, interval_sec, enabled FROM timers WHERE id = ?').get(timerA), {
    name: 'new timer', message: 'متن تازه', interval_sec: 1800, enabled: 0,
  });
});

test('نام تکراری دستور را ویرایش نمی‌کند', async () => {
  const res = await request('PATCH', `/api/commands/${commandA}`, sessions[A], {
    name: 'another', response: 'should not save', aliases: [], cooldown_sec: 10,
    user_cooldown_sec: 0, required_role: 'all', live_only: false,
  });
  assert.equal(res.status, 409);
  assert.equal(db.prepare('SELECT name FROM commands WHERE id = ?').get(commandA).name, 'greeting');
});

test('ویرایش دستور یا تایمر کانال دیگر با نشست این کانال رد می‌شود', async () => {
  const commandRes = await request('PATCH', `/api/commands/${commandB}`, sessions[A], { enabled: false });
  const timerRes = await request('PATCH', `/api/timers/${timerB}`, sessions[A], { enabled: false });
  assert.equal(commandRes.status, 404);
  assert.equal(timerRes.status, 404);
  assert.equal(db.prepare('SELECT enabled FROM commands WHERE id = ?').get(commandB).enabled, 1);
  assert.equal(db.prepare('SELECT enabled FROM timers WHERE id = ?').get(timerB).enabled, 1);
});

test('Studio receives persistent command and timer ids and message thresholds', async () => {
  const command = await request('POST', '/api/commands', sessions[A], {
    name: 'خوشامد', response: 'درود', required_role: 'moderator', min_messages: 3,
  });
  assert.equal(command.status, 200);
  const item = JSON.parse(command.body).item;
  assert.ok(item.id);
  assert.equal(item.required_role, 'moderator');
  assert.equal(item.min_messages, 3);
  assert.equal((await request("DELETE", "/api/timers/" + timerA, sessions[A])).status, 200);
  const timer = await request('POST', '/api/timers', sessions[A], {
    name: 'خبر', message: 'درود', interval_sec: 600, min_messages: 5,
  });
  assert.equal(timer.status, 200);
  const id = JSON.parse(timer.body).item.id;
  const change = await request('PATCH', '/api/timers/' + id, sessions[A], { min_messages: 7 });
  assert.equal(JSON.parse(change.body).item.min_messages, 7);
  const bad = await request('PATCH', '/api/timers/' + id, sessions[A], { min_messages: -1 });
  assert.equal(bad.status, 400);
  const list = await request('GET', '/api/timers', sessions[A]);
  assert.equal(JSON.parse(list.body).items.find(t => t.id === id).min_messages, 7);
});

test('account tickets are persisted privately and cannot be published to FAQ', async () => {
  const r = await request('POST','/api/tickets',sessions[A],{subject:'اتصال',message:'بررسی اتصال'});
  assert.equal(r.status,200);
  const {items} = JSON.parse((await request('GET','/api/tickets',sessions[A])).body);
  assert.equal(items[0].lastMessage,'بررسی اتصال');
  assert.deepEqual(JSON.parse((await request('GET','/api/tickets',sessions[B])).body).items,[]);
  assert.throws(()=>require('./admin-store').answerSupportQuestion(items[0].id,{answer:'درود',publishToFaq:true}),/انتشار/);
});
