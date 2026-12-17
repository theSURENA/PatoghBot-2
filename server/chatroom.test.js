// Manual chatroom id entry (2026-12-11, item 2): the server can never
// resolve the room itself — Kick's website API (kick.com/api/v2) answers
// 403 from datacenter IPs — so the streamer pastes the id read from
// kick.com/api/v2/channels/<slug> in their own browser. POST
// /api/chat/chatroom stores it and the listener subscribes; GET
// /api/chat/status reports the stored id and the unresolved channels.
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-chatroom-'));
process.env.DB_PATH = path.join(dir, 'test.db');

const json = (obj, status = 200) => ({ ok: status >= 200 && status < 300, status, json: async () => obj, text: async () => JSON.stringify(obj) });
globalThis.fetch = async () => json({});

const express = require('express');
const db = require('./db');
const session = require('./session');
const routes = require('./routes');
const kickChat = require('./kick-chat');

const now = Date.now();
const CH = 7001;
db.prepare('INSERT INTO channels (id, slug, username, access_token, token_expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)')
  .run(CH, 'roomchan', 'roomchan', 'token-roomchan', now + 3600e3, now);
const ownerToken = session.createSession(CH);
db.prepare("INSERT INTO moderators(channel_id,kick_user_id,username,added_at) VALUES(?,?,'fixture_access',0)").run(CH,555);
const modToken = session.createSession(CH, 'moderator', 555);

const app = express();
app.set('trust proxy', true);
app.use(express.json());
app.use('/api', routes.api);
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  res.status(err.httpStatus || err.status || 500).json({ error: 'request_failed', message: err.message });
});

const server = http.createServer(app);
let base = '';
test.before(() => new Promise((resolve) => {
  server.listen(0, '127.0.0.1', () => {
    base = `http://127.0.0.1:${server.address().port}`;
    resolve();
  });
}));
test.after(() => new Promise((resolve) => server.close(resolve)));

// Raw http.request, not fetch: global fetch is mocked above for the
// server's own outbound calls, so fetch() here would hit the mock.
function call(pathname, { token, method = 'GET', body } = {}) {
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
      res.on('data', (c) => { data += c; });
      res.on('end', () => {
        let parsed = null;
        try { parsed = JSON.parse(data); } catch { parsed = null; }
        resolve({ status: res.statusCode, body: parsed, json: async () => parsed });
      });
    });
    req.on('error', reject);
    if (text) req.write(text);
    req.end();
  });
}

test('POST /api/chat/chatroom requires login and accepts a channel moderator', async () => {
  const anon = await call('/api/chat/chatroom', { method: 'POST', body: { chatroom_id: 87770003 } });
  assert.equal(anon.status, 401);
  const mod = await call('/api/chat/chatroom', { token: modToken, method: 'POST', body: { chatroom_id: 87770003 } });
  assert.equal(mod.status, 200);
  assert.equal((await mod.json()).chatroom_id, 87770003);
});

test('POST /api/chat/chatroom rejects non-numeric ids', async () => {
  const before = db.prepare('SELECT chatroom_id FROM channels WHERE id = ?').get(CH).chatroom_id;
  for (const bad of ['abc', '0', '-5', '', '12.5', null]) {
    const res = await call('/api/chat/chatroom', { token: ownerToken, method: 'POST', body: { chatroom_id: bad } });
    assert.equal(res.status, 400, `id ${JSON.stringify(bad)} must be rejected`);
    assert.equal((await res.json()).error, 'invalid_chatroom_id');
  }
  assert.equal(db.prepare('SELECT chatroom_id FROM channels WHERE id = ?').get(CH).chatroom_id, before);
});

test('POST /api/chat/chatroom stores the id and queues the room', async () => {
  const res = await call('/api/chat/chatroom', { token: ownerToken, method: 'POST', body: { chatroom_id: '87770003' } });
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.ok, true);
  assert.equal(data.chatroom_id, 87770003);
  assert.equal(data.pending_rooms, 1, 'the room waits for the socket (nothing confirmed yet)');
  assert.equal(db.prepare('SELECT chatroom_id FROM channels WHERE id = ?').get(CH).chatroom_id, 87770003);
});

test('GET /api/chat/status reports the stored chatroom id', async () => {
  const res = await call('/api/chat/status', { token: ownerToken });
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.chatroom_id, 87770003);
  assert.ok(Array.isArray(data.unresolved_channels));
});

// Static wiring: the connections wizard guides the streamer to the id
// (own browser -> kick.com/api/v2/channels/<slug> -> chatroom.id) and
// posts it to the endpoint above.
test('connections wizard has the manual chatroom id UI', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'public', 'connections.html'), 'utf8');
  const js = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'connections.js'), 'utf8');
  assert.match(html, /id="chatroomInput"/);
  assert.match(html, /id="chatroomSave"/);
  assert.match(html, /id="chatroomNote"/);
  assert.match(js, /kick\.com\/api\/v2\/channels/);
  assert.match(html, /chatroom\.id/);
  assert.match(js, /\/chat\/chatroom/);
  assert.match(js, /chatroomApiLink/);
  assert.match(js, /chatroom_id/);
});

test('automatic discovery is channel-bound, idempotent and preserves manual choices', async () => {
  const id = CH + 1;
  db.prepare('INSERT INTO channels (id, slug, username, created_at) VALUES (?, ?, ?, ?)')
    .run(id, 'fixture-room-b', 'fixture-room-b', Date.now());
  const token = session.createSession(id);
  const save = (room, channel = id) => call('/api/chat/chatroom', {
    token, method: 'POST', body: { channel_id: channel, automatic: true, chatroom_id: room },
  });
  assert.equal((await save(87770004, CH)).status, 409);
  assert.equal((await save(87770003)).status, 409);
  assert.equal((await save(87770004)).status, 200);
  assert.equal((await save(87770004)).status, 200);
  assert.equal((await save(87770005)).status, 409);
  const data = await (await call('/api/chat/status', { token })).json();
  assert.equal(data.channel_id, id);
  assert.equal(data.chatroom_id, 87770004);
  assert.equal(data.subscribed, false);
  assert.equal((await (await call('/api/me', { token: ownerToken })).json()).chatroom_id, 87770003);
});
