const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-telegram-'));
process.env.DB_PATH = path.join(dir, 'test.db');
process.env.TELEGRAM_BOT_TOKEN = 'telegram-test-token';
const sent = [];
globalThis.fetch = async (url, opts = {}) => {
  sent.push({ url: String(url), body: opts.body ? JSON.parse(opts.body) : null });
  return { ok: true, json: async () => ({ ok: true }) };
};

const db = require('./db');
const telegram = require('./telegram');
const now = Date.now();
db.prepare('INSERT INTO channels (id, slug, username, access_token, created_at) VALUES (?, ?, ?, ?, ?)')
  .run(101, 'demo', 'Demo', 'channel-secret', now);
db.prepare('INSERT INTO channels (id, slug, username, created_at) VALUES (?, ?, ?, ?)')
  .run(202, 'other', 'Other', now);

test('Telegram help, channel status, and daily stats stay linked to the one-time channel binding', async () => {
  await telegram.handle(501, '/start');
  assert.match(sent.at(-1).body.text, /کد یک‌بارمصرف/);
  await telegram.handle(501, '/help');
  assert.match(sent.at(-1).body.text, /\/stats/);

  const code = telegram.createLinkCode(101);
  await telegram.handle(501, `/start ${code}`);
  assert.match(sent.at(-1).body.text, /اتصال انجام شد/);
  await telegram.handle(777, `/start ${code}`);
  assert.match(sent.at(-1).body.text, /نامعتبر یا منقضی/);

  db.prepare('INSERT INTO chat_messages (id, channel_id, sender_id, username, content, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .run('own-chat', 101, 303, 'viewer', 'hello', now);
  db.prepare('INSERT INTO chat_messages (id, channel_id, sender_id, username, content, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .run('other-chat', 202, 404, 'other-viewer', 'hello', now);
  db.prepare('INSERT INTO donations (channel_id, external_id, donor, amount, created_at) VALUES (?, ?, ?, ?, ?)')
    .run(101, 'own-donation', 'donor', 2500, now);
  db.prepare("INSERT INTO events (channel_id, type, username, created_at) VALUES (?, 'follow', ?, ?)")
    .run(101, 'follower', now);

  await telegram.handle(501, '/status');
  const status = sent.at(-1).body.text;
  assert.match(status, /کانال: Demo/);
  assert.match(status, /کانال: متصل/);
  assert.doesNotMatch(status, /channel-secret/);

  await telegram.handle(501, '/stats');
  const stats = sent.at(-1).body.text;
  assert.match(stats, /پیام‌های چت: 1/);
  assert.match(stats, /فالو: 1/);
  assert.match(stats, /دونیت: 1 مورد، جمعاً 2500/);
  assert.doesNotMatch(stats, /other-viewer/);

  await telegram.handle(777, '/stats');
  assert.match(sent.at(-1).body.text, /هیچ کانالی وصل نیست/);
});
