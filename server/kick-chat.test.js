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

const CH = 86946651; // challengingsub (public facts, no auth needed)
const ROOM = 86657745;
const now = Date.now();

db.prepare('INSERT INTO channels (id, slug, username, access_token, token_expires_at, chatroom_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
  .run(CH, 'challengingsub', 'challengingsub', 'tok-ch', now + 3600e3, ROOM, now);
db.prepare('INSERT INTO channels (id, slug, username, access_token, token_expires_at, chatroom_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
  .run(86946652, 'nochatroom', 'nochatroom', 'tok-nc', now + 3600e3, null, now);
db.prepare('INSERT INTO channels (id, slug, username, created_at) VALUES (?, ?, ?, ?)')
  .run(86946653, 'notoken', 'notoken', now);

test('no Pusher URL remains: the dead transport is gone', () => {
  assert.equal(kickChat.PUSHER_URL, undefined);
});

test('status() starts unconnected with zero confirmed rooms', () => {
  assert.deepEqual(kickChat.status(), {
    started: false,
    connected: false,
    subscribed_rooms: 0,
    pending_rooms: 0,
  });
});

test('syncChannel ignores a channel without a token', async () => {
  assert.equal(await kickChat.syncChannel(86946653), null);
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
    assert.equal(await kickChat.syncChannel(86946652), 86657746);
    assert.equal(kickChat.status().pending_rooms, 2);
  } finally {
    global.fetch = realFetch;
  }
});

test('normalizePusherChat keeps working for chat payloads', () => {
  const ch = { id: CH, username: 'challengingsub', slug: 'challengingsub' };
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
  });
});
