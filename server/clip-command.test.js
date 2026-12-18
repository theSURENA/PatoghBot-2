const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-clip-'));
process.env.DB_PATH = path.join(dir, 'test.db');

const db = require('./db');
const kick = require('./kick');
const bot = require('./bot');

const C = 9101;
const now = Date.now();
db.prepare('INSERT INTO channels (id, slug, username, access_token, token_expires_at, chatroom_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
  .run(C, 'fixture_channel', 'FixtureChannel', 'tok', now + 3600e3, 77001, now);
db.prepare('INSERT INTO bot_account (id, kick_user_id, username, access_token, token_expires_at, updated_at) VALUES (1, ?, ?, ?, ?, ?)')
  .run(99001, 'PATOGHbot', 'tok-bot', now + 3600e3, now);

const sent = [];
kick.api = async (pathname, opts = {}) => {
  if (pathname === '/public/v1/chat' && opts.method === 'POST') {
    sent.push(opts.body?.content || '');
    return { data: { message_id: `sent-${sent.length}` } };
  }
  return { data: [] };
};
const sender = { id: 3001, username: 'AliChatter', badges: [] };

test('!کلیپ آفلاین لحظه‌ای ثبت نمی‌کند و لینک کلیپ‌ها را می‌دهد', async () => {
  await bot.runCommand(C, sender, '!کلیپ');
  assert.match(sent.at(-1), /آفلاین/);
  assert.match(sent.at(-1), /kick\.com\/fixture_channel\/clips/);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM clip_moments').get().n, 0);
});

test('!clip لایو لحظه را با آفست و برچسب ثبت می‌کند', async () => {
  db.prepare(`INSERT INTO live_state (channel_id, is_live, title, started_at, updated_at)
    VALUES (?, 1, 'تست لایو', ?, ?)
    ON CONFLICT(channel_id) DO UPDATE SET is_live=1, title='تست لایو', started_at=excluded.started_at`)
    .run(C, Date.now() - 3661e3, Date.now());
  await bot.runCommand(C, sender, '!clip لحظه خنده');
  assert.match(sent.at(-1), /لحظه کلیپ در 1:01:0\d استریم ثبت شد/);
  const row = db.prepare('SELECT * FROM clip_moments').get();
  assert.equal(row.label, 'لحظه خنده');
  assert.equal(row.requested_by, 'AliChatter');
  assert.ok(row.offset_sec >= 3661 && row.offset_sec < 3670);
});
