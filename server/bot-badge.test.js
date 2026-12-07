const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

// Streamer badge: automatic for the channel owner, manual for usernames the streamer lists in settings.
// Kick's own broadcaster badge, when present, is kept and never duplicated.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-badge-'));
process.env.DB_PATH = path.join(dir, 'test.db');

const db = require('./db');
const bot = require('./bot');
const { updateSettings } = require('./channels');

const C = 7001;
const now = Date.now();
db.prepare('INSERT INTO channels (id, slug, username, access_token, token_expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)')
  .run(C, 'badge', 'ownername', 't', now + 3600e3, now);

const row = (sender_id, username, badges = '[]') => ({
  id: 'x', channel_id: C, sender_id, username, color: '#fff', badges,
  content: 'hi', flagged: 0, pinned: 0, deleted: 0, is_command: 0, created_at: now,
});

test('صاحب کانال نشان استریمر می‌گیرد، بقیه نه', () => {
  const owner = bot.toChatView(row(C, 'ownername'));
  assert.equal(owner.badges.some((b) => b.type === 'broadcaster'), true);
  const other = bot.toChatView(row(999, 'someone'));
  assert.equal(other.badges.some((b) => b.type === 'broadcaster'), false);
});

test('نام دستی از تنظیمات هم نشان می‌گیرد؛ نشان کیک تکراری نمی‌شود', () => {
  updateSettings(C, { streamer_usernames: ['CoStreamer'] });
  const co = bot.toChatView(row(555, 'costreamer'));
  assert.equal(co.badges.filter((b) => b.type === 'broadcaster').length, 1);
  const dup = bot.toChatView(row(C, 'ownername', JSON.stringify([{ type: 'broadcaster', text: 'استریمر' }])));
  assert.equal(dup.badges.filter((b) => b.type === 'broadcaster').length, 1);
});
