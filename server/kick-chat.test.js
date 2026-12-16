// Tests for the live chat listener (server/kick-chat.js) after the
// Pusher -> Centrifugo migration.
//
// REGRESSION (2026-12-10): Kick retired its Pusher app — the key
// 32cbd69e4b950bf97679 is rejected with 4001 ("not in this cluster") on
// every Pusher cluster, so the old listener "connected" (WebSocket open)
// and then got its subscribe rejected and the socket closed, silently,
// forever. The bot saw zero messages while looking healthy. These tests
// pin the new behaviour: no Pusher URL remains, subscriptions are only
// counted once the server confirms them, and a dead listener is visible
// in status().
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-kickchat-'));
process.env.DB_PATH = path.join(dir, 'test.db');
process.env.TELEGRAM_BOT_TOKEN = 'test-token-not-real';
process.env.TELEGRAM_BOT_USERNAME = 'PatoghKickBot';
process.env.MODERATOR_OK = '0';

const db = require('./db');
const kickChat = require('./kick-chat');

const CH = 12345678; // sample channel id (test fixture)
const ROOM = 87654321;
const now = Date.now();

db.prepare('INSERT INTO channels (id, slug, username, access_token, token_expires_at, chatroom_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
  .run(CH, 'sample_channel', 'sample_channel', 'tok-ch', now + 3600e3, ROOM, now);
db.prepare('INSERT INTO channels (id, slug, username, access_token, token_expires_at, chatroom_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
  .run(12345679, 'nochatroom', 'nochatroom', 'tok-nc', now + 3600e3, null, now);
db.prepare('INSERT INTO channels (id, slug, username, created_at) VALUES (?, ?, ?, ?)')
  .run(12345680, 'notoken', 'notoken', now);

test('no Pusher URL remains: the dead transport is gone', () => {
  assert.equal(kickChat.PUSHER_URL, undefined);
});

test('status() starts unconnected with zero confirmed rooms', () => {
  assert.deepEqual(kickChat.status(), {
    started: false,
    connected: false,
    subscribed_rooms: 0,
    pending_rooms: 0,
    wanted_rooms: 0,
    unresolved_channels: [],
  });
});

test('syncChannel ignores a channel without a token', async () => {
  assert.equal(await kickChat.syncChannel(12345680), null);
  assert.equal(kickChat.status().pending_rooms, 0);
});

test('syncChannel records the room and reports it as pending (not confirmed)', async () => {
  assert.equal(await kickChat.syncChannel(CH), ROOM);
  const s = kickChat.status();
  assert.equal(s.subscribed_rooms, 0, 'nothing is confirmed before the server acks');
  assert.equal(s.pending_rooms, 1);
});

test('syncChannel resolves a missing chatroom id from Kick public API', async () => {
  const realFetch = global.fetch;
  global.fetch = async (url) => ({
    ok: true,
    status: 200,
    json: async () => (String(url).includes('/api/v2/channels/nochatroom')
      ? { chatroom: { id: 86657746 } }
      : {}),
  });
  try {
    assert.equal(await kickChat.syncChannel(12345679), 86657746);
    assert.equal(kickChat.status().pending_rooms, 2);
  } finally {
    global.fetch = realFetch;
  }
});

test('normalizePusherChat keeps working for chat payloads', () => {
  const ch = { id: CH, username: 'sample_channel', slug: 'sample_channel' };
  const ok = kickChat.normalizePusherChat(ch, JSON.stringify({
    id: 'm1',
    content: '!دلار',
    sender: { id: 42, username: 'tester', identity: { username_color: '#fff', badges: [] } },
    replies_to: { message_id: 'm0', content: 'سلام', sender: { username: 'other' } },
  }));
  assert.ok(ok);
  assert.equal(ok.message_id, 'm1');
  assert.equal(ok.content, '!دلار');
  assert.equal(ok.sender.user_id, 42);
  assert.equal(ok.replies_to.message_id, 'm0');
  assert.equal(kickChat.normalizePusherChat(ch, ''), null);
  assert.equal(kickChat.normalizePusherChat(ch, JSON.stringify({ content: 'x' })), null);
  assert.equal(kickChat.normalizePusherChat(ch, JSON.stringify({ id: 'm2', content: 'x', sender: {} })), null);
});

test('start() with an unreachable realtime endpoint fails loudly, stop() resets', async () => {
  const realFetch = global.fetch;
  global.fetch = async () => { throw new Error('network down'); };
  try {
    kickChat.start();
    // Give the async connect() attempt a moment to fail and schedule a retry.
    await new Promise((r) => setTimeout(r, 300));
    const s = kickChat.status();
    assert.equal(s.started, true);
    assert.equal(s.connected, false);
    assert.equal(s.subscribed_rooms, 0, 'no room may count as subscribed without a server ack');
  } finally {
    global.fetch = realFetch;
    kickChat.stop();
  }
  assert.deepEqual(kickChat.status(), {
    started: false,
    connected: false,
    subscribed_rooms: 0,
    pending_rooms: 0,
    wanted_rooms: 0,
    unresolved_channels: [],
  });
});

// REGRESSION (2026-12-11, item 1): the listener was deaf on Fly —
// Centrifugo "connected" once per boot, zero subscriptions, zero
// messages, and not one log line. Root cause: chatroom_id is never
// stored at login and Kick's website API (kick.com/api/v2) answers 403
// to datacenter IPs, so resolveChatroomId always failed — and syncAll()
// swallowed every failure with .catch(()=>{}). A room that cannot be
// resolved must now be REPORTED (status + loud log), never silent.

test('unresolvable room is reported in status() and logged loudly', async () => {
  const UNRESOLVED_CH = 12345681;
  db.prepare('INSERT INTO channels (id, slug, username, access_token, token_expires_at, chatroom_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(UNRESOLVED_CH, 'unresolvable', 'unresolvable', 'tok-un', now + 3600e3, null, now);
  const realFetch = global.fetch;
  global.fetch = async () => ({ ok: false, status: 403, json: async () => ({}) });
  try {
    assert.equal(await kickChat.syncChannel(UNRESOLVED_CH), null);
  } finally {
    global.fetch = realFetch;
  }
  const s = kickChat.status();
  assert.ok(s.unresolved_channels.some((u) => u.channel_id === UNRESOLVED_CH && u.reason === 'chatroom_unresolved'),
    'the channel must show up as unresolved, not vanish silently');
  const logged = db.prepare("SELECT * FROM logs WHERE source = 'kick-chat' AND level = 'error' AND message LIKE ?").get(`%${UNRESOLVED_CH}%`);
  assert.ok(logged, 'the failed resolution must leave a loud log line with the channel id');
});

test('setChatroomId persists the room, clears unresolved, and queues it', async () => {
  const UNRESOLVED_CH = 12345681;
  assert.equal(kickChat.setChatroomId(UNRESOLVED_CH, 87770001), 87770001);
  assert.equal(db.prepare('SELECT chatroom_id FROM channels WHERE id = ?').get(UNRESOLVED_CH).chatroom_id, 87770001);
  const s = kickChat.status();
  assert.ok(!s.unresolved_channels.some((u) => u.channel_id === UNRESOLVED_CH), 'resolved channel leaves the unresolved list');
  assert.equal(s.pending_rooms, 1, 'the new room waits for the socket (nothing confirmed yet)');
  assert.equal(kickChat.setChatroomId(UNRESOLVED_CH, 'not-a-number'), null);
  assert.equal(kickChat.setChatroomId(99999999, 87770002), null);
});

test('connect subscribes resolved rooms and a live push reaches onChat', async () => {
  const { WebSocketServer } = require('ws');
  const wss = new WebSocketServer({ host: '127.0.0.1', port: 0 });
  await new Promise((r) => wss.on('listening', r));
  const port = wss.address().port;
  const subscribed = new Set();
  let pushSent = false;
  wss.on('connection', (sock) => {
    sock.on('message', (data) => {
      let msg;
      try { msg = JSON.parse(String(data)); } catch { return; }
      if (msg.connect) {
        sock.send(JSON.stringify({ id: msg.id, connect: { client: 'c1', ttl: 2699, ping: 25 } }));
      } else if (msg.subscribe) {
        const m = /^chatrooms\.(\d+)\.v2$/.exec(msg.subscribe.channel || '');
        if (m) subscribed.add(Number(m[1]));
        sock.send(JSON.stringify({ id: msg.id, subscribe: {} }));
        if (!pushSent && subscribed.has(ROOM)) {
          pushSent = true;
          sock.send(JSON.stringify({
            push: {
              channel: `chatrooms.${ROOM}.v2`,
              pub: { data: { event: 'ChatMessageEvent', data: JSON.stringify({ id: 'm-live-1', content: 'hello chat', sender: { id: 42, username: 'tester', identity: { badges: [] } } }) } },
            },
          }));
        }
      }
    });
  });
  const realFetch = global.fetch;
  // postJson() in kick-chat.js reads res.text(), so the mock must
  // provide it (a json-only mock makes every connect attempt fail).
  const textJson = (obj) => ({ ok: true, status: 200, text: async () => JSON.stringify(obj), json: async () => obj });
  global.fetch = async (url) => {
    const u = String(url);
    if (u.includes('/realtime/channels/')) {
      return textJson({ data: { connections: [{ provider: 'centrifugo', credentials: { url: `ws://127.0.0.1:${port}` } }] } });
    }
    if (u.includes('/realtime/auth/connection')) {
      return textJson({ data: { token: 'test-jwt' } });
    }
    if (u.includes('kick.com/api/v2/channels/')) return { ok: false, status: 403, text: async () => '', json: async () => ({}) };
    return textJson({});
  };
  try {
    kickChat.start();
    const deadline = Date.now() + 5000;
    while (!subscribed.has(ROOM) && Date.now() < deadline) await new Promise((r) => setTimeout(r, 25));
    assert.ok(subscribed.has(ROOM), 'listener subscribed to the resolved room after connect');
    let row = null;
    const deadline2 = Date.now() + 5000;
    while (!row && Date.now() < deadline2) {
      row = db.prepare('SELECT * FROM chat_messages WHERE id = ?').get('m-live-1');
      if (!row) await new Promise((r) => setTimeout(r, 25));
    }
    assert.ok(row, 'pushed chat message was received and stored');
    assert.equal(row.content, 'hello chat');
    assert.equal(row.username, 'tester');
    const deadline3 = Date.now() + 5000;
    while (kickChat.status().subscribed_rooms < 3 && Date.now() < deadline3) await new Promise((r) => setTimeout(r, 25));
    assert.equal(kickChat.status().subscribed_rooms, 3, 'all three resolved rooms confirmed by the server');
    assert.equal(kickChat.status().unresolved_channels.length, 0, 'every channel with a token resolved its room');
  } finally {
    global.fetch = realFetch;
    kickChat.stop();
    await new Promise((r) => wss.close(r));
  }
});

// REGRESSION (2026-12-11, item 2): the room id can only be supplied by
// hand (Kick's website API 403s datacenter IPs), so setChatroomId must
// subscribe the new room at once while the listener is already
// connected — not wait for the next 60s sync.
test('setChatroomId while connected subscribes the new room immediately', async () => {
  const MANUAL_CH = 12345682;
  const MANUAL_ROOM = 87770002;
  db.prepare('INSERT INTO channels (id, slug, username, access_token, token_expires_at, chatroom_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(MANUAL_CH, 'manualroom', 'manualroom', 'tok-man', now + 3600e3, null, now);
  const { WebSocketServer } = require('ws');
  const wss = new WebSocketServer({ host: '127.0.0.1', port: 0 });
  await new Promise((r) => wss.on('listening', r));
  const port = wss.address().port;
  const subscribed = new Set();
  wss.on('connection', (sock) => {
    sock.on('message', (data) => {
      let msg;
      try { msg = JSON.parse(String(data)); } catch { return; }
      if (msg.connect) {
        sock.send(JSON.stringify({ id: msg.id, connect: { client: 'c1', ttl: 2699, ping: 25 } }));
      } else if (msg.subscribe) {
        const m = /^chatrooms\.(\d+)\.v2$/.exec(msg.subscribe.channel || '');
        if (m) subscribed.add(Number(m[1]));
        sock.send(JSON.stringify({ id: msg.id, subscribe: {} }));
      }
    });
  });
  const realFetch = global.fetch;
  const textJson = (obj) => ({ ok: true, status: 200, text: async () => JSON.stringify(obj), json: async () => obj });
  global.fetch = async (url) => {
    const u = String(url);
    if (u.includes('/realtime/channels/')) {
      return textJson({ data: { connections: [{ provider: 'centrifugo', credentials: { url: `ws://127.0.0.1:${port}` } }] } });
    }
    if (u.includes('/realtime/auth/connection')) {
      return textJson({ data: { token: 'test-jwt' } });
    }
    if (u.includes('kick.com/api/v2/channels/')) return { ok: false, status: 403, text: async () => '', json: async () => ({}) };
    return textJson({});
  };
  try {
    kickChat.start();
    const deadline = Date.now() + 5000;
    while (!kickChat.status().connected && Date.now() < deadline) await new Promise((r) => setTimeout(r, 25));
    assert.ok(kickChat.status().connected, 'listener must connect to the local server');
    // A successful handshake precedes the individual room acknowledgements.
    while (kickChat.status().subscribed_rooms < 3 && Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 25));
    }
    const before = kickChat.status().subscribed_rooms;
    assert.ok(before >= 3, 'the previously resolved rooms subscribe first');
    assert.equal(kickChat.setChatroomId(MANUAL_CH, MANUAL_ROOM), MANUAL_ROOM);
    assert.equal(db.prepare('SELECT chatroom_id FROM channels WHERE id = ?').get(MANUAL_CH).chatroom_id, MANUAL_ROOM);
    const deadline2 = Date.now() + 5000;
    while (!subscribed.has(MANUAL_ROOM) && Date.now() < deadline2) await new Promise((r) => setTimeout(r, 25));
    assert.ok(subscribed.has(MANUAL_ROOM), 'the manually entered room must be subscribed without waiting for the sync timer');
    const deadline3 = Date.now() + 5000;
    while (kickChat.status().subscribed_rooms < before + 1 && Date.now() < deadline3) await new Promise((r) => setTimeout(r, 25));
    assert.equal(kickChat.status().subscribed_rooms, before + 1);
    assert.ok(!kickChat.status().unresolved_channels.some((u) => u.channel_id === MANUAL_CH), 'the manual room leaves the unresolved list');
  } finally {
    global.fetch = realFetch;
    kickChat.stop();
    await new Promise((r) => wss.close(r));
  }
});
