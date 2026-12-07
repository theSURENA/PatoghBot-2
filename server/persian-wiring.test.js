const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

// Regression: the Persian moderation engine must actually run on live chat, not just exist.
// A banned word written with spaces between letters or Arabic ک/ي variants must still flag.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-persian-wiring-'));
process.env.DB_PATH = path.join(dir, 'test.db');

const db = require('./db');
const webhooks = require('./webhooks');

const CHANNEL = 8001;
const now = Date.now();
db.prepare('INSERT INTO channels (id, slug, username, access_token, token_expires_at, settings, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
  .run(CHANNEL, 'persian', 'persian', 'token-p', now + 3600e3, JSON.stringify({ banned_words: ['کلاس'] }), now);

const channel = { id: CHANNEL };
let n = 0;
const chat = (content) => ({
  message_id: `w-${++n}`,
  sender: { user_id: 9001, username: 'tester', identity: { badges: [], username_color: null } },
  content,
  created_at: new Date().toISOString(),
});
const flaggedOf = (id) => db.prepare('SELECT flagged FROM chat_messages WHERE id = ?').get(id)?.flagged;

test('کلمه ممنوع با فاصله بین حروف علامت می‌خورد', async () => {
  const p = chat('ک ل ا س');
  await webhooks.onChat(channel, p);
  assert.equal(flaggedOf(p.message_id), 1);
});

test('کلمه ممنوع با ک/ي عربی علامت می‌خورد', async () => {
  const p = chat('كلاس');
  await webhooks.onChat(channel, p);
  assert.equal(flaggedOf(p.message_id), 1);
});

test('پیام عادی علامت نمی‌خورد', async () => {
  const p = chat('سلام، چطوری؟');
  await webhooks.onChat(channel, p);
  assert.equal(flaggedOf(p.message_id), 0);
});
