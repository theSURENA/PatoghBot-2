const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

// Regression for the 2026-12-06 live test: streamer B's messages and Telegram commands must never touch streamer A.
// Each test process gets its own empty database, and Kick and Telegram are replaced by a recorder.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-isolation-'));
process.env.DB_PATH = path.join(dir, 'test.db');
process.env.TELEGRAM_BOT_TOKEN = 'test-telegram-token';

const calls = [];
const json = (obj) => ({ ok: true, status: 200, json: async () => obj });
globalThis.fetch = async (url, opts = {}) => {
  const u = String(url);
  calls.push({ url: u, auth: opts.headers?.Authorization || null, body: opts.body ? JSON.parse(opts.body) : null });
  if (u.includes('api.telegram.org')) {
    if (u.includes('/getMe')) return json({ result: { username: 'PatoghKickBot' } });
    return json({ ok: true, result: [] });
  }
  if (u.includes('/public/v1/chat')) return json({ data: { message_id: `msg-${calls.length}` } });
  return json({});
};

const db = require('./db');
const bot = require('./bot');
const telegram = require('./telegram');

const A = 1001;
const B = 1002;
const C = 1003;
const now = Date.now();
const insert = db.prepare('INSERT INTO channels (id, slug, username, access_token, token_expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)');
insert.run(A, 'parham', 'parham', 'token-A', now + 3600e3, now);
insert.run(B, 'shimizu', 'shimizu', 'token-B', now + 3600e3, now);
insert.run(C, 'nobody', 'nobody', null, null, now);

const chatCalls = () => calls.filter((c) => c.url.includes('/public/v1/chat'));
const channelCalls = () => calls.filter((c) => c.url.includes('/public/v1/channels'));
const title = (id) => db.prepare('SELECT title FROM live_state WHERE channel_id = ?').get(id)?.title;

test('پیام B از کاکپیت با توکن B و فقط در چت B ثبت می‌شود', async () => {
  calls.length = 0;
  await bot.say(B, 'پیام از شیمیزو', { as: 'channel' });
  assert.equal(chatCalls().length, 1);
  assert.equal(chatCalls()[0].auth, 'Bearer token-B');
  const rows = db.prepare('SELECT channel_id, username FROM chat_messages WHERE content = ?').all('پیام از شیمیزو');
  assert.deepEqual(rows, [{ channel_id: B, username: 'shimizu' }]);
});

test('دستور تلگرام کانال A فقط روی کانال A اثر می‌گذارد', async () => {
  await telegram.handle(5001, `/start ${telegram.createLinkCode(A)}`);
  calls.length = 0;
  await telegram.handle(5001, '/title عنوان A');
  assert.equal(channelCalls().length, 1);
  assert.equal(channelCalls()[0].auth, 'Bearer token-A');
  assert.equal(title(A), 'عنوان A');
  assert.equal(title(B), undefined);
});

test('دستور تلگرام کانال B فقط روی کانال B اثر می‌گذارد', async () => {
  await telegram.handle(6001, `/start ${telegram.createLinkCode(B)}`);
  calls.length = 0;
  await telegram.handle(6001, '/title عنوان B');
  assert.equal(channelCalls().length, 1);
  assert.equal(channelCalls()[0].auth, 'Bearer token-B');
  assert.equal(title(B), 'عنوان B');
  assert.equal(title(A), 'عنوان A');
});

test('چت تلگرام بدون اتصال هیچ دستوری روی کانالی اجرا نمی‌کند', async () => {
  calls.length = 0;
  await telegram.handle(7001, '/title هک');
  assert.equal(calls.filter((c) => c.url.includes('api.kick.com')).length, 0);
  assert.equal(title(A), 'عنوان A');
  assert.equal(title(B), 'عنوان B');
});

test('کد اتصال یک‌بار مصرف است', async () => {
  const code = telegram.createLinkCode(A);
  await telegram.handle(8001, `/start ${code}`);
  await telegram.handle(8002, `/start ${code}`);
  assert.equal(telegram.linkedChannel(8001).id, A);
  assert.equal(telegram.linkedChannel(8002), null);
});

test('نشست بدون توکن معتبر ارسال را کامل رد می‌کند', async () => {
  calls.length = 0;
  await assert.rejects(bot.say(C, 'ارسال', { as: 'channel' }), (e) => e.message === 'ورود دوباره لازم است');
  assert.equal(chatCalls().length, 0);
});
