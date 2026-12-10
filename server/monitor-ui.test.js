// OBS monitor dock (2026-12-11): the streamer's chat view must carry replies,
// always sit on the latest message, and mark fresh messages — same .cmsg
// look as the cockpit. Server payload + client source checks.
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-monitor-'));
process.env.DB_PATH = path.join(dir, 'test.db');

const db = require('./db');
const monitor = require('./monitor');

const now = Date.now();
const CH = 7002;
db.prepare('INSERT INTO channels (id, slug, username, access_token, token_expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)')
  .run(CH, 'monchan', 'monchan', 'token-monchan', now + 3600e3, now);

const insertChat = db.prepare(`INSERT INTO chat_messages (id, channel_id, sender_id, username, color, badges, content, reply_to_id, reply_to_username, reply_to_content, flagged, flag_reason, is_command, created_at)
  VALUES (@id, @channel_id, @sender_id, @username, @color, @badges, @content, @reply_to_id, @reply_to_username, @reply_to_content, 0, NULL, 0, @created_at)`);
insertChat.run({ id: 'm1', channel_id: CH, sender_id: 11, username: 'alice', color: '#FF6B6B', badges: '[]', content: 'سلام چطوری؟', reply_to_id: null, reply_to_username: null, reply_to_content: null, created_at: now - 9000 });
insertChat.run({ id: 'm2', channel_id: CH, sender_id: 22, username: 'bob', color: '#4ADE80', badges: '[]', content: 'خوبم مرسی', reply_to_id: 'm1', reply_to_username: 'alice', reply_to_content: 'سلام چطوری؟', created_at: now - 1000 });

test('monitor data carries reply fields, oldest first', () => {
  const token = monitor.rotate(CH);
  const d = monitor.data(token);
  assert.ok(d, 'data must be returned for a valid token');
  assert.equal(d.chat.length, 2);
  assert.equal(d.chat[0].id, 'm1');
  assert.equal(d.chat[0].reply_to_username, null);
  assert.equal(d.chat[1].id, 'm2');
  assert.equal(d.chat[1].reply_to_username, 'alice');
  assert.equal(d.chat[1].reply_to_content, 'سلام چطوری؟');
});

test('monitor data returns null for a bad token', () => {
  assert.equal(monitor.data('x'.repeat(43)), null);
});

test('monitor client: auto-scrolls, marks fresh, renders replies', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'monitor.js'), 'utf8');
  assert.match(src, /scrollTop\s*=\s*chatEl\.scrollHeight/, 'must scroll to the latest message');
  assert.match(src, /fresh/, 'must mark fresh messages');
  assert.match(src, /reply_to_username/, 'must render replies');
  assert.match(src, /FRESH_MS/, 'fresh window must be bounded');
});

test('monitor css: chat fills the dock, fresh highlight exists', () => {
  const css = fs.readFileSync(path.join(__dirname, '..', 'public', 'css', 'app.css'), 'utf8');
  assert.match(css, /\.monitor-chat\{[^}]*flex:1/, 'chat must fill the dock instead of a fixed height cap');
  assert.match(css, /\.monitor-chat \.cmsg\.fresh/, 'fresh highlight style must exist');
  assert.match(css, /content:'جدید'/, 'fresh messages must carry a «جدید» tag');
});
