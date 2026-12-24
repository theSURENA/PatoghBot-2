const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

// Every builtin command is exercised end-to-end through runCommand, plus
// catalog hygiene: unique names/aliases, no removed useless commands
// (Tehran clock !ساعت, duplicate !ارز/!تجربه as separate entries).

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-all-commands-'));
process.env.DB_PATH = path.join(dir, 'test.db');
process.env.KICK_CLIENT_ID = 'test-client';
process.env.KICK_CLIENT_SECRET = 'test-secret';

const chatCalls = [];
const json = (obj, status = 200) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => obj,
  text: async () => JSON.stringify(obj),
});
globalThis.fetch = async (url, opts = {}) => {
  const u = String(url);
  if (u.includes('/public/v1/chat') && (opts.method || 'GET') === 'POST') {
    chatCalls.push(JSON.parse(opts.body));
    return json({ data: { message_id: `m-${chatCalls.length}` } });
  }
  if (u.includes('kick.com/api/v2/channels/')) return json({ chatroom: { id: 9901, moderators: [] } });
  if (u.includes('audius')) return json({ data: [] });
  throw new Error('source down');
};

const db = require('./db');
const bot = require('./bot');
const { updateSettings } = require('./channels');

const now = Date.now();
const CHAN = 7201;
db.prepare('INSERT INTO channels (id, slug, username, access_token, token_expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)')
  .run(CHAN, 'allcmdchan', 'allcmdchan', 'token-chan', now + 3600e3, now);
db.prepare('INSERT INTO bot_account (id, kick_user_id, username, access_token, refresh_token, token_expires_at, updated_at) VALUES (1, ?, ?, ?, ?, ?, ?)')
  .run(4242, 'PATOGHbot', 'bot-token', 'bot-refresh', now + 3600e3, now);
db.prepare('INSERT INTO live_state (channel_id, is_live, title, category_name, viewers, started_at) VALUES (?,1,?,?,?,?)')
  .run(CHAN, 'پخش آزمایشی', 'گفت‌وگو', 42, now - 3600e3);
updateSettings(CHAN, {
  bot_mod_status: 'verified',
  social: { telegram: ['https://t.me/examplechan'] },
  support_links: { donofa: 'https://donofa.ir/examplechan', reymit: '' },
});

// Broadcaster badges so moderator-only commands also run.
const owner = { id: 888, username: 'allcmdchan', badges: [{ type: 'broadcaster' }, { type: 'moderator' }] };
const viewer = { id: 777, username: 'viewer1', badges: [] };

// Sensible arguments per command key; default is the bare command.
const ARGS = {
  weather: 'تهران', points: '', give: '@viewer1 1', buy: '1', timer: '1 یادآور آزمایشی',
  shoutout: '@viewer1', vote: '1', rafflecmd: '', pollcmd: '', guess: '50',
  '8ball': 'امشب می‌بریم؟', riddleAnswer: '', duel: '@viewer1', rps: 'سنگ',
  roll: '6', gamble: '1', bug: 'گزارش آزمایشی', user: '@viewer1',
  songrequest: 'آهنگ آزمایشی', songvol: '50', pdrops: '', bet: '',
  queuecmd: 'باز', addcom: 'تستدستور پاسخ آزمایشی', editcom: 'تستدستور پاسخ تازه',
  delcom: 'تستدستور', enter: '', joinq: '', leaveq: '', posq: '',
};

test('کاتالوگ دستورها: نام و نام مستعار تکراری ندارد و دستورهای حذف‌شده نیستند', () => {
  const seen = new Map();
  for (const entry of bot.BUILTIN_CATALOG) {
    for (const name of [entry.name, ...(entry.aliases || [])]) {
      const key = name.toLowerCase();
      assert.ok(!seen.has(key), `«${name}» هم برای ${seen.get(key)} و هم برای ${entry.key} ثبت شده`);
      seen.set(key, entry.key);
    }
  }
  const keys = bot.BUILTIN_CATALOG.map((b) => b.key);
  for (const removed of ['time', 'fx', 'xp', 'gold']) assert.ok(!keys.includes(removed), removed);
  assert.ok(!seen.has('ساعت'), '!ساعت (ساعت تهران) حذف شده است');
  // Merged duplicates still answer under their familiar names.
  assert.equal(seen.get('طلا'), 'coin');
  assert.equal(seen.get('تجربه'), 'level');
});

test('هر دستور داخلی بدون کرش جواب می‌دهد', async () => {
  const silent = [];
  for (const entry of bot.BUILTIN_CATALOG) {
    const args = ARGS[entry.key] ?? '';
    const content = `!${entry.name}${args ? ' ' + args : ''}`;
    chatCalls.length = 0;
    await bot.runCommand(CHAN, ['moderator','broadcaster'].includes(entry.role) ? owner : viewer, content);
    const replies = chatCalls.map((c) => c.content).filter(Boolean);
    if (!replies.length) silent.push(content);
    else assert.ok(replies[0].length > 0, content);
  }
  assert.deepEqual(silent, [], `دستورهای بی‌جواب: ${silent.join('، ')}`);
});

test('!ساعت و !ارز دیگر جواب نمی‌دهند، !طلا و !تجربه ادغام شده‌اند', async () => {
  for (const cmd of ['!ساعت', '!ارز']) {
    chatCalls.length = 0;
    await bot.runCommand(CHAN, viewer, cmd);
    assert.equal(chatCalls.length, 0, cmd);
  }
  for (const cmd of ['!طلا', '!تجربه']) {
    chatCalls.length = 0;
    await bot.runCommand(CHAN, viewer, cmd);
    assert.equal(chatCalls.length, 1, cmd);
  }
});
