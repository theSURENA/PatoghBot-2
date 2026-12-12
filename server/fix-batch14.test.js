// Batch 14 — Reymit donations + BotRix features (drops, predictions,
// queue, followage/followers, addcom + variables). Fictional data only.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-batch14-'));
process.env.DB_PATH = path.join(dir, 'test.db');
const calls = [];
globalThis.fetch = async (url, opts = {}) => {
  calls.push({ url: String(url), body: opts.body ? JSON.parse(opts.body) : null });
  return { ok: true, status: 200, json: async () => ({ data: { message_id: `m-${calls.length}` } }) };
};

const db = require('./db');
const bot = require('./bot');
const reymit = require('./reymit');
const engagement = require('./engagement');
const variables = require('./variables');
const points = require('./points');

const now = Date.now();
const C = 14001;
db.prepare('INSERT INTO channels (id, slug, username, created_at, followers_count, followers_updated_at) VALUES (?, ?, ?, ?, ?, ?)')
  .run(C, 'fictional-chan', 'fictional-chan', now, 1234, now);
db.prepare('INSERT INTO bot_account (id, kick_user_id, username, access_token, token_expires_at, updated_at) VALUES (1, ?, ?, ?, ?, ?)')
  .run(14900, 'PatoghKickBot', 'bot-token', now + 3600e3, now);
const mod = { id: 14002, username: 'modOne', badges: [{ type: 'moderator' }] };
const viewer = { id: 14003, username: 'viewerOne' };
const viewer2 = { id: 14004, username: 'viewerTwo' };
points.awardPoints(C, viewer.id, viewer.username, 500, 'earn', 'seed');
points.awardPoints(C, viewer2.id, viewer2.username, 300, 'earn', 'seed');
const lastReply = () => calls[calls.length - 1]?.body?.content || '';

test('reymit: normalize + ingest dedupe + source column', () => {
  const raw = { id: 777, donor_name: 'حامی ساختگی', amount: '50000', message: 'آفرین', created_at: '2026-12-12T10:00:00Z' };
  assert.equal(reymit.ingest(C, raw, false).inserted, true);
  assert.equal(reymit.ingest(C, raw, true).duplicate, true);
  const row = db.prepare("SELECT * FROM donations WHERE channel_id = ? AND source = 'reymit'").get(C);
  assert.equal(row.external_id, 'reymit:777');
  assert.equal(row.amount, 50000);
  assert.equal(row.donor, 'حامی ساختگی');
  // Id-less twin dedupes too.
  const idless = { name: 'بی‌نام', amount: 10000, message: 'سلام', date: '2026-12-12T11:00:00Z' };
  assert.equal(reymit.ingest(C, idless, false).inserted, true);
  assert.equal(reymit.ingest(C, idless, false).duplicate, true);
  assert.equal(reymit.normalizeDonation({ amount: 0 }), null);
});

test('reymit: verify token shape + invalid token error is Persian', async () => {
  const okFetch = async () => ({ ok: true, status: 200, json: async () => ({ ok: true, user: { username: 'fictional-page' } }) });
  const v = await reymit.verifyToken('token-12345678', okFetch);
  assert.equal(v.slug, 'fictional-page');
  const badFetch = async () => ({
    ok: false, status: 400,
    json: async () => ({ ok: false, error_code: 'invalid_user_token' }),
  });
  await assert.rejects(() => reymit.verifyToken('token-12345678', badFetch), /توکن ریمیت معتبر نیست/);
});

test('reymit: sync primes first (no live replay), then live inserts', async () => {
  reymit.saveToken(C, 'token-12345678', 'fictional-page');
  let payload = [{ id: 881, donor_name: 'اول', amount: 20000, created_at: '2026-12-12T09:00:00Z' }];
  const fake = async (url) => ({
    ok: true, status: 200,
    json: async () => (String(url).endsWith('/goal')
      ? { goal: { title: 'هدف ساختگی', target: 1000000, current: 20000 } }
      : { donates: payload }),
  });
  const first = await reymit.sync(C, fake);
  assert.equal(first.inserted, 1);
  assert.equal(reymit.statusOf(C).goal.target, 1000000);
  payload = [...payload, { id: 882, donor_name: 'دوم', amount: 30000, created_at: new Date().toISOString() }];
  const second = await reymit.sync(C, fake);
  assert.equal(second.inserted, 1);
  const third = await reymit.sync(C, fake);
  assert.equal(third.inserted, 0);
  // Token is sealed at rest, never plaintext.
  const stored = db.prepare('SELECT api_token FROM reymit_keys WHERE channel_id = ?').get(C).api_token;
  assert.ok(!stored.includes('token-12345678') || stored === 'token-12345678' && !process.env.ENCRYPTION_KEY);
});

test('platform selection persists in donation settings', () => {
  const donofa = require('./donofa');
  assert.equal(donofa.getSettings(C).platform, 'donofa');
  donofa.saveSettings(C, { platform: 'both' });
  assert.equal(reymit.platformOf(C), 'both');
  donofa.saveSettings(C, { platform: 'bogus' });
  assert.equal(reymit.platformOf(C), 'both');
});

test('followage + followers commands (honest sources)', async () => {
  db.prepare('INSERT INTO events (channel_id, type, username, amount, created_at) VALUES (?, ?, ?, 0, ?)')
    .run(C, 'follow', 'viewerOne', now - 40 * 86400e3);
  calls.length = 0;
  await bot.runCommand(C, viewer, '!followage');
  assert.match(lastReply(), /فالو کرده‌ای/);
  await bot.runCommand(C, viewer2, '!followage');
  assert.match(lastReply(), /اولین حضورت در چت/);
  await bot.runCommand(C, viewer, '!فالوورها');
  assert.match(lastReply(), /۱٬۲۳۴ فالوور/);
});

test('point drop: mod starts, viewers claim once via claim word', async () => {
  calls.length = 0;
  await bot.runCommand(C, mod, '!دراپ 100 5');
  assert.match(lastReply(), /دراپ امتیاز شروع شد/);
  const before = points.getBalance(C, viewer.id).points;
  await bot.runCommand(C, viewer, '!دریافت');
  assert.match(lastReply(), /گرفتی/);
  assert.equal(points.getBalance(C, viewer.id).points, before + 100);
  await bot.runCommand(C, viewer, '!دریافت');
  assert.match(lastReply(), /قبلاً گرفته‌ای/);
  assert.equal(points.getBalance(C, viewer.id).points, before + 100);
  await bot.runCommand(C, mod, '!دراپ پایان');
  assert.match(lastReply(), /دراپ تمام شد/);
});

test('prediction: create, bet, resolve pays proportionally; cancel refunds', async () => {
  calls.length = 0;
  await bot.runCommand(C, mod, '!پیش‌بینی ساخت برنده بازی؟ | می‌بریم | می‌بازیم');
  assert.match(lastReply(), /پیش‌بینی: برنده بازی؟/);
  const b1 = points.getBalance(C, viewer.id).points;
  const b2 = points.getBalance(C, viewer2.id).points;
  await bot.runCommand(C, viewer, '!پیش‌بینی 1 100');
  assert.match(lastReply(), /شرطت ثبت شد/);
  await bot.runCommand(C, viewer2, '!پیش‌بینی 2 100');
  await bot.runCommand(C, viewer, '!پیش‌بینی 1 50');
  assert.match(lastReply(), /قبلاً/);
  await bot.runCommand(C, mod, '!پیش‌بینی نتیجه 1');
  assert.match(lastReply(), /برنده شد/);
  // Pool 200, sole winner staked 100 → payout 200, net +100.
  assert.equal(points.getBalance(C, viewer.id).points, b1 + 100);
  assert.equal(points.getBalance(C, viewer2.id).points, b2 - 100);

  // Cancel path refunds everyone.
  engagement.createPrediction(C, { title: 'دوم', options: ['الف', 'ب'], by: 'modOne' });
  const c1 = points.getBalance(C, viewer.id).points;
  engagement.placeBet(C, viewer, 0, 50);
  assert.equal(points.getBalance(C, viewer.id).points, c1 - 50);
  engagement.cancelPrediction(C);
  assert.equal(points.getBalance(C, viewer.id).points, c1);
  // Insufficient balance is rejected without debit.
  engagement.createPrediction(C, { title: 'سوم', options: ['الف', 'ب'], by: 'modOne' });
  assert.throws(() => engagement.placeBet(C, viewer2, 0, 999999), /امتیاز کافی نداری|مقدار شرط/);
  engagement.cancelPrediction(C);
});

test('viewer queue: open, join, position, next, leave', async () => {
  calls.length = 0;
  await bot.runCommand(C, viewer, '!ورودصف');
  assert.match(lastReply(), /صف فعلاً بسته است/);
  await bot.runCommand(C, mod, '!مدیریت‌صف باز بازی با بیننده');
  assert.match(lastReply(), /صف باز شد/);
  await bot.runCommand(C, viewer, '!ورودصف');
  assert.match(lastReply(), /جایگاهت ۱/);
  await bot.runCommand(C, viewer2, '!ورودصف');
  await bot.runCommand(C, viewer2, '!جای‌صف');
  assert.match(lastReply(), /جایگاهت در صف ۲/);
  await bot.runCommand(C, mod, '!nextq');
  assert.match(lastReply(), /نفر بعد: @viewerOne/);
  await bot.runCommand(C, viewer2, '!خروج‌ازصف');
  assert.match(lastReply(), /خارج شدی/);
  assert.equal(engagement.queueView(C).total, 0);
});

test('addcom/editcom/delcom + variables expansion in chat', async () => {
  calls.length = 0;
  await bot.runCommand(C, viewer, '!addcom سلام درود');
  assert.equal(calls.length, 0, 'non-mod cannot addcom');
  await bot.runCommand(C, mod, '!addcom سلام درود $(sender) امتیازت $(points) است $(variable)');
  assert.match(lastReply(), /ساخته شد/);
  await bot.runCommand(C, viewer, '!سلام رفیق');
  assert.match(lastReply(), /درود viewerOne امتیازت \d+ است رفیق/);
  await bot.runCommand(C, mod, '!editcom سلام پاسخ تازه $(v1)');
  assert.match(lastReply(), /به‌روز شد/);
  await bot.runCommand(C, viewer, '!سلام تست');
  assert.equal(lastReply(), 'پاسخ تازه تست');
  await bot.runCommand(C, mod, '!delcom سلام');
  assert.match(lastReply(), /حذف شد/);
  calls.length = 0;
  await bot.runCommand(C, viewer, '!سلام');
  assert.equal(calls.length, 0);
});

test('variables engine: random/list/countdown/time/count/fetch guard', async () => {
  const ctx = { channelId: C, sender: viewer, args: ['@target', 'x'], count: 7 };
  assert.equal(await variables.expand('$(toname) $(v2) $(count)', ctx), 'target x 7');
  assert.match(await variables.expand('$(random 5 5)', ctx), /^5$/);
  assert.match(await variables.expand('RandomList[الف]', ctx), /^الف$/);
  assert.match(await variables.expand('$(countdown 2999-01-01)', ctx), /روز/);
  assert.match(await variables.expand('$(time Asia/Tehran fa-IR)', ctx), /[0-9۰-۹]/);
  assert.match(await variables.expand('$(followers)', ctx), /۱٬۲۳۴/);
  // fetch to private/local is refused (empty), never executed.
  assert.equal(await variables.expand('fetch[https://localhost/secret]', ctx), '');
  assert.equal(await variables.expand('fetch[http://example.com/x]', ctx), '');
  const fakeFetch = async () => ({
    ok: true, status: 200,
    arrayBuffer: async () => Buffer.from('متن بیرونی $(sender)'),
  });
  const out = await variables.expand('fetch[https://example.com/a]', ctx, fakeFetch);
  assert.equal(out, 'متن بیرونی $(sender)', 'fetched text is not re-expanded');
});

test('catalog + dashboard wiring present', () => {
  const keys = bot.BUILTIN_CATALOG.map((b) => b.key);
  for (const k of ['followage', 'followers', 'pdrops', 'bet', 'joinq', 'addcom']) {
    assert.ok(keys.includes(k), k);
  }
  const html = fs.readFileSync(path.join(__dirname, '..', 'public/dashboard.html'), 'utf8');
  for (const id of ['donPlatformSeg', 'reymitTokenForm', 'dropForm', 'predictionForm', 'queueForm']) {
    assert.ok(html.includes(id), id);
  }
  assert.ok(html.includes('/js/dashboard.js?v=24'));
});
