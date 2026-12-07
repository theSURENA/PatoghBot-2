const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-filtering-'));
process.env.DB_PATH = path.join(dir, 'test.db');
globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => ({}) });

const db = require('./db');
const { updateSettings, getChannel } = require('./channels');
const { onChat } = require('./webhooks');
const now = Date.now();
db.prepare('INSERT INTO channels (id, slug, username, created_at) VALUES (?, ?, ?, ?)').run(101, 'testchannel', 'testchannel', now);
updateSettings(101, { banned_words: ['کلاس'] });
const channel = getChannel(101);

const message = (id, content, at = now) => ({
  message_id: id,
  sender: { user_id: 202, username: 'viewer', identity: { badges: [] } },
  content,
  created_at: new Date(at).toISOString(),
});

test('normalized Persian banned words are flagged for manual review only', async () => {
  await onChat(channel, message('filter-1', 'ک ل ا س'));
  const row = db.prepare('SELECT flagged, deleted FROM chat_messages WHERE id = ? AND channel_id = ?').get('filter-1', 101);
  assert.deepEqual(row, { flagged: 1, deleted: 0 });
});

test('ordinary text stays unflagged', async () => {
  await onChat(channel, message('filter-2', 'درود، امروز بازی خوبی بود'));
  const row = db.prepare('SELECT flagged, deleted FROM chat_messages WHERE id = ? AND channel_id = ?').get('filter-2', 101);
  assert.deepEqual(row, { flagged: 0, deleted: 0 });
});



test('optional moderation filters flag messages for review and respect allowed domains', async () => {
  updateSettings(101, {
    moderation_filters: {
      links: true, caps: true, repeated: true, duplicates: true, max_message_length: 0, allowed_domains: ['kick.com'],
    },
  });
  await onChat(channel, message('filter-caps', 'THIS IS A VERY LOUD MESSAGE'));
  await onChat(channel, message('filter-repeat', 'hellooooo'));
  await onChat(channel, message('filter-link-bad', 'visit https://evil.example/path'));
  await onChat(channel, message('filter-link-good', 'visit https://help.kick.com/path'));
  await onChat(channel, message('filter-duplicate-first', 'same phrase', now + 500));
  await onChat(channel, message('filter-duplicate-next', 'same phrase', now + 1000));

  const row = (id) => db.prepare('SELECT flagged, flag_reason, deleted FROM chat_messages WHERE id = ? AND channel_id = ?').get(id, 101);
  assert.match(row('filter-caps').flag_reason, /حروف بزرگ/);
  assert.match(row('filter-repeat').flag_reason, /تکرار/);
  assert.match(row('filter-link-bad').flag_reason, /پیوند/);
  assert.deepEqual(row('filter-link-good'), { flagged: 0, flag_reason: null, deleted: 0 });
  assert.equal(row('filter-duplicate-first').flagged, 0);
  assert.match(row('filter-duplicate-next').flag_reason, /پیام تکراری/);
  assert.equal(row('filter-link-bad').deleted, 0, 'filters never delete or timeout automatically');
});

test('maximum message length is configurable and non-destructive', async () => {
  updateSettings(101, { moderation_filters: { max_message_length: 10 } });
  await onChat(channel, message('filter-long', 'this message is too long'));
  const row = db.prepare('SELECT flagged, flag_reason, deleted FROM chat_messages WHERE id = ? AND channel_id = ?').get('filter-long', 101);
  assert.deepEqual(row, { flagged: 1, flag_reason: 'پیام بیش‌ازحد بلند', deleted: 0 });
});
