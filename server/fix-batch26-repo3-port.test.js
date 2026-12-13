const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');

// Batch 26 — PatoghBot-3 port (§4 pieces missing on live):
// GET /api/session for every session shape incl. moderator channel_id 0,
// expired-session row deleted on sight + prune, moderator cookie renewal.

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-batch26-'));
process.env.DB_PATH = path.join(dir, 'test.db');
globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => ({}) });

const express = require('express');
const db = require('./db');
const session = require('./session');
const routes = require('./routes');

const now = Date.now();
db.prepare('INSERT INTO channels (id, slug, username, access_token, token_expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)')
  .run(7001, 'owner1', 'owner1', 'tok', now + 3600e3, now);

const app = express();
app.use(express.json());
app.use('/api', routes.api);
let server; let base;
test.before(async () => { await new Promise((r) => { server = app.listen(0, r); }); base = `http://127.0.0.1:${server.address().port}`; });
test.after(() => server.close());

const get = (p, token) => new Promise((resolve, reject) => {
  http.get(base + p, { headers: token ? { cookie: `pb_session=${token}` } : {} }, (res) => {
    let body = ''; res.on('data', (c) => { body += c; });
    res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, json: JSON.parse(body || '{}') }));
  }).on('error', reject);
});

test('GET /api/session مهمان و صاحب کانال و مادریتور بدون کانال', async () => {
  assert.deepEqual((await get('/api/session')).json, { authenticated: false });
  const owner = session.createSession(7001, 'owner', null);
  const r1 = await get('/api/session', owner);
  assert.equal(r1.json.authenticated, true);
  assert.equal(r1.json.role, 'owner');
  assert.equal(r1.json.channel_id, 7001);
  const mod = session.createSession(0, 'moderator', 8801);
  const r2 = await get('/api/session', mod);
  assert.equal(r2.json.authenticated, true);
  assert.equal(r2.json.role, 'moderator');
  assert.equal(r2.json.channel_id, null);
  assert.equal(r2.json.kick_user_id, 8801);
});

test('نشست منقضی همان لحظه حذف می‌شود و prune فقط منقضی‌ها را می‌برد', async () => {
  const dead = session.createSession(7001, 'owner', null);
  db.prepare('UPDATE sessions SET expires_at = ? WHERE token = ?').run(Date.now() - 1000, dead);
  assert.deepEqual((await get('/api/session', dead)).json, { authenticated: false });
  assert.equal(db.prepare('SELECT COUNT(*) c FROM sessions WHERE token = ?').get(dead).c, 0);
  const live = session.createSession(7001, 'owner', null);
  const dead2 = session.createSession(7001, 'owner', null);
  db.prepare('UPDATE sessions SET expires_at = ? WHERE token = ?').run(Date.now() - 1000, dead2);
  assert.equal(session.pruneExpiredSessions(), 1);
  assert.equal((await get('/api/session', live)).json.authenticated, true);
});
