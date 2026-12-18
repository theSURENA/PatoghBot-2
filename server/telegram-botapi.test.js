const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'); const os = require('os'); const path = require('path');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-tgapi-'));
process.env.DB_PATH = path.join(dir, 'test.db');
process.env.TELEGRAM_BOT_TOKEN = 'test-token';
const calls = [];
globalThis.fetch = async (url, opts = {}) => {
  const body = opts.body ? JSON.parse(opts.body) : null;
  calls.push({ url: String(url), body });
  return { ok: true, status: 200, json: async () => ({ ok: true, result: { message_id: 1 } }) };
};
const db = require('./db');
const telegram = require('./telegram');
const now = Date.now();
db.prepare('INSERT INTO channels (id, slug, username, created_at) VALUES (9101, ?, ?, ?)').run('tgapi', 'tgapi', now);
db.prepare('INSERT INTO telegram_links (channel_id, chat_id, owner_tg_user_id, linked_at) VALUES (9101, ?, ?, ?)').run('6001', '6001', now);

test('parsePoll و منوی رنگی', () => {
  assert.deepEqual(telegram.parsePoll('بازی بعدی؟ | الف | ب').options.map(o => o.text), ['الف', 'ب']);
  assert.equal(telegram.parsePoll('فقط سوال'), null);
  const kb = telegram.menuKeyboard(false).inline_keyboard.flat();
  assert.ok(kb.some(b => b.style === 'primary'));
  assert.ok(telegram.COMMANDS.some(c => c.command === 'poll'));
});
test('/menu دکمه و /poll نظرسنجی می‌فرستد', async () => {
  calls.length = 0;
  await telegram.handle(6001, '/menu');
  assert.ok(calls.some(c => c.url.includes('/sendMessage') && c.body.reply_markup));
  await telegram.handle(6001, '/poll بازی؟ | الف | ب');
  const poll = calls.find(c => c.url.includes('/sendPoll'));
  assert.equal(poll.body.question, 'بازی؟');
  assert.equal(poll.body.options.length, 2);
});
test('callback و inline و configureBot', async () => {
  calls.length = 0;
  await telegram.handleCallback({ id: 'q1', data: 'tg:goal', from: { id: 6001 }, message: { chat: { id: 6001, type: 'private' } } });
  assert.ok(calls.some(c => c.url.includes('/answerCallbackQuery')));
  await telegram.handleInline({ id: 'i1', from: { id: 6001 } });
  assert.ok(calls.some(c => c.url.includes('/answerInlineQuery') && c.body.results[0].id === 'live'));
  await telegram.configureBot();
  assert.ok(calls.some(c => c.url.includes('/setMySettings') && c.body.supports_inline_queries === true));
  assert.ok(calls.some(c => c.url.includes('/setMyCommands')));
});
