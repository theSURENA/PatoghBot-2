const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-commands-'));
process.env.DB_PATH = path.join(dir, 'test.db');
const calls = [];
globalThis.fetch = async (url, opts = {}) => {
  calls.push({ url: String(url), auth: opts.headers?.Authorization, body: opts.body ? JSON.parse(opts.body) : null });
  return { ok: true, status: 200, json: async () => ({ data: { message_id: `command-${calls.length}` } }) };
};

const db = require('./db');
const bot = require('./bot');
const stream = require('./stream');
const now = Date.now();
db.prepare('INSERT INTO channels (id, slug, username, created_at) VALUES (?, ?, ?, ?)').run(501, 'demo', 'demo', now);
db.prepare('INSERT INTO bot_account (id, kick_user_id, username, access_token, token_expires_at, updated_at) VALUES (1, ?, ?, ?, ?, ?)')
  .run(900, 'PatoghKickBot', 'bot-token', now + 3600e3, now);
stream.setState(501, { is_live: true, started_at: now, title: 'Live title', category_name: 'Game', viewers: 42 });
db.prepare('INSERT INTO channels (id, slug, username, created_at) VALUES (?, ?, ?, ?)').run(999, 'other', 'other', now);
db.prepare(`INSERT INTO users (channel_id, kick_user_id, username, points, streak_days, watch_tickets, watch_progress_ms, first_seen, last_seen)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
  .run(501, 502, 'viewer', 27, 4, 3, 120000, now, now);
db.prepare(`INSERT INTO users (channel_id, kick_user_id, username, points, streak_days, watch_tickets, watch_progress_ms, first_seen, last_seen)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
  .run(501, 505, 'champion', 40, 8, 6, 0, now, now);
db.prepare(`INSERT INTO users (channel_id, kick_user_id, username, points, streak_days, watch_tickets, watch_progress_ms, first_seen, last_seen)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
  .run(999, 990, 'secret', 999, 99, 99, 0, now, now);
db.prepare(`INSERT INTO commands (channel_id, name, response, aliases, cooldown_sec, user_cooldown_sec, required_role, live_only, created_at)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
  501, 'hello', 'درود {user} از {channel} | {title} | {category} | {viewers} | {counter} | {random:1-1}',
  JSON.stringify(['hi']), 0, 60, 'moderator', 1, now,
);

test('custom aliases, role, live-only, user cooldown and supported variables work without leaking across users', async () => {
  calls.length = 0;
  await bot.runCommand(501, { id: 502, username: 'viewer' }, '!hi');
  assert.equal(calls.length, 0, 'a viewer without the required role is ignored');

  const moderator = { id: 502, username: 'modUser', badges: [{ type: 'moderator' }] };
  await bot.runCommand(501, moderator, '!hi');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].auth, 'Bearer bot-token');
  assert.equal(calls[0].body.content, 'درود modUser از demo | Live title | Game | 42 | 1 | 1');

  await bot.runCommand(501, moderator, '!hello');
  assert.equal(calls.length, 1, 'the same user is throttled by per-user cooldown');

  await bot.runCommand(501, { id: 503, username: 'anotherMod', badges: [{ type: 'moderator' }] }, '!hello');
  assert.equal(calls.length, 2, 'a different user has an independent cooldown');

  stream.setState(501, { is_live: false });
  await bot.runCommand(501, { id: 504, username: 'offlineMod', badges: [{ type: 'moderator' }] }, '!hello');
  assert.equal(calls.length, 2, 'live-only commands are silent while offline');
});



test('built-in commands return channel-scoped loyalty and live information', async () => {
  stream.setState(501, { is_live: true, started_at: now, title: 'Live title', category_name: 'Game', viewers: 42 });
  const viewer = { id: 502, username: 'viewer' };
  calls.length = 0;
  await bot.runCommand(501, viewer, '!points');
  await bot.runCommand(501, viewer, '!streak');
  await bot.runCommand(501, viewer, '!tickets');
  await bot.runCommand(501, viewer, '!watchtime');
  await bot.runCommand(501, viewer, '!top');
  await bot.runCommand(501, viewer, '!title');
  await bot.runCommand(501, viewer, '!category');
  await bot.runCommand(501, viewer, '!viewers');
  await bot.runCommand(501, viewer, '!uptime');
  await bot.runCommand(501, { ...viewer, badges: [{ type: 'moderator' }] }, '!commands');

  const replies = calls.map((call) => call.body.content);
  assert.equal(replies[0], '@viewer سکه: 27 | استریک: 4 روز');
  assert.equal(replies[1], '@viewer استریک فعلی: 4 روز');
  assert.equal(replies[2], '@viewer بلیت تماشا: 3');
  assert.equal(replies[3], '@viewer حضور فعال تخمینی: 32 دقیقه | پیشرفت بلیت بعدی: 2/10 دقیقه');
  assert.match(replies[4], /Top Points: 1\. @champion - 40 points/);
  assert.doesNotMatch(replies[4], /secret/);
  assert.equal(replies[5], 'عنوان استریم: Live title');
  assert.equal(replies[6], 'کتگوری استریم: Game');
  assert.equal(replies[7], 'بینندگان فعلی: 42');
  assert.match(replies[8], /^مدت استریم: \d+ ساعت و \d+ دقیقه$/);
  assert.match(replies[9], /!سکه/);
  assert.match(replies[9], /!hello/);
  assert.ok(calls.every((call) => call.auth === 'Bearer bot-token'));

  stream.setState(501, { is_live: false });
  calls.length = 0;
  await bot.runCommand(501, viewer, '!title');
  assert.equal(calls[0].body.content, 'استریم آفلاین است');
});



test('built-in commands support channel-scoped score lookup and safe chat games', async () => {
  const viewer = { id: 502, username: 'viewer' };
  calls.length = 0;
  await bot.runCommand(501, viewer, '!points @champion');
  await bot.runCommand(501, viewer, '!points @secret');
  await bot.runCommand(501, viewer, '!8ball should I play?');
  await bot.runCommand(501, viewer, '!joke');
  await bot.runCommand(501, viewer, '!معما');
  await bot.runCommand(501, viewer, '!معما جواب');

  const replies = calls.map((call) => call.body.content);
  assert.equal(replies[0], '@champion سکه: 40');
  assert.equal(replies[1], 'برای این کاربر هنوز سکه‌ای ثبت نشده است');
  assert.match(replies[2], /^@viewer /);
  assert.ok(replies[3].length > 0);
  // !معما asks a random riddle from the FunStore pool and points at
  // !معما جواب; the reveal names the answer of that same riddle.
  assert.match(replies[4], /معما:/);
  assert.match(replies[4], /!معما جواب/);
  assert.match(replies[5], /پاسخ معما: /);
  assert.ok(calls.every((call) => call.auth === 'Bearer bot-token'));
});



test('XP levels and separate leaderboards report channel-scoped data', async () => {
  db.prepare('UPDATE users SET experience = ? WHERE channel_id = ? AND kick_user_id = ?').run(250, 501, 502);
  db.prepare('UPDATE users SET experience = ? WHERE channel_id = ? AND kick_user_id = ?').run(400, 501, 505);
  calls.length = 0;
  const viewer = { id: 502, username: 'viewer' };
  await bot.runCommand(501, viewer, '!level');
  await bot.runCommand(501, viewer, '!xp');
  await bot.runCommand(501, viewer, '!topxp');
  await bot.runCommand(501, viewer, '!toplevel');
  await bot.runCommand(501, viewer, '!topstreak');
  await bot.runCommand(501, viewer, '!topwatchtime');
  const replies = calls.map((call) => call.body.content);
  assert.equal(replies[0], '@viewer سطح 3 | تجربه 250 XP | تا سطح بعد 50 XP');
  assert.equal(replies[1], replies[0], '!xp نام مستعار !سطح است');
  assert.match(replies[2], /Top XP: 1\. @champion - 400 XP/);
  assert.match(replies[3], /Top XP: 1\. @champion - 400 XP/);
  assert.match(replies[4], /Top Streaks: 1\. @champion - 8 days/);
  assert.match(replies[5], /Top Watch Time: 1\. @champion - 60 min/);
  assert.doesNotMatch(replies.join(' '), /secret/);
});

test('سکه فقط به کاربر همان کانال منتقل می‌شود و سقف و کول‌داون اعمال می‌شوند', async () => {
  db.prepare(`INSERT INTO users (channel_id, kick_user_id, username, points, first_seen, last_seen) VALUES (?, ?, ?, ?, ?, ?)`)
    .run(501, 506, 'recipient', 5, now, now);
  calls.length = 0;
  // Changing a balance is restricted to the broadcaster, even with an override.
  const owner = { id: 501, username: 'demo', badges: [{ type: 'broadcaster' }] };
  db.prepare('INSERT INTO users (channel_id, kick_user_id, username, points, first_seen, last_seen) VALUES (?, ?, ?, ?, ?, ?)')
    .run(501, 501, 'demo', 27, now, now);
  await bot.runCommand(501, {id:502,username:'viewer'}, '!give @champion 1');
  assert.equal(calls.length,0);
  assert.equal(db.prepare('SELECT points FROM users WHERE channel_id = ? AND kick_user_id = ?').get(501, 502).points, 27);
  await bot.runCommand(501, owner, '!give @demo 5');
  assert.match(calls.at(-1).body.content, /به خودتان/);
  await bot.runCommand(501, owner, '!give @secret 5');
  assert.match(calls.at(-1).body.content, /کاربر مقصد در این کانال پیدا نشد/);
  await bot.runCommand(501, owner, '!give @champion 28');
  assert.match(calls.at(-1).body.content, /سکه کافی/);
  await bot.runCommand(501, owner, '!give @champion 1001');
  assert.match(calls.at(-1).body.content, /حداکثر 1000/);
  await bot.runCommand(501, owner, '!give @champion 10');
  assert.match(calls.at(-1).body.content, /10 سکه به @champion منتقل شد/);
  await bot.runCommand(501, owner, '!give @recipient 1');
  assert.match(calls.at(-1).body.content, /صبر کنید/);
  assert.equal(db.prepare('SELECT points FROM users WHERE channel_id = ? AND kick_user_id = ?').get(501, 501).points, 17);
  assert.equal(db.prepare('SELECT points FROM users WHERE channel_id = ? AND kick_user_id = ?').get(501, 505).points, 50);
  assert.equal(db.prepare('SELECT points FROM users WHERE channel_id = ? AND kick_user_id = ?').get(501, 506).points, 5);
  assert.deepEqual(db.prepare("SELECT kick_user_id, delta, type FROM point_transactions WHERE channel_id = ? ORDER BY id").all(501), [
    { kick_user_id: 501, delta: -10, type: 'transfer_out' },
    { kick_user_id: 505, delta: 10, type: 'transfer_in' },
  ]);
});

test('دستورهای سرگرمی: معما/جواب، تریویا، دوئل، سنگ، تاس، شرط و کاربر', async () => {
  db.prepare('UPDATE users SET points = ?, experience = ? WHERE channel_id = ? AND kick_user_id = ?').run(50, 250, 501, 502);
  const viewer = { id: 502, username: 'viewer' };
  calls.length = 0;

  await bot.runCommand(501, viewer, '!جواب');
  await bot.runCommand(501, viewer, '!معما');
  const riddleAnswer = bot.funFor(501).currentRiddle.a;
  await bot.runCommand(501, viewer, `!معما ${riddleAnswer}`);
  await bot.runCommand(501, viewer, '!تریویا');
  const triviaQuestion = bot.funFor(501).currentTrivia.q;
  await bot.runCommand(501, viewer, '!تریویا');
  await bot.runCommand(501, viewer, '!تریویا جواب قطعاً غلط');
  const triviaAnswer = bot.funFor(501).currentTrivia.a;
  await bot.runCommand(501, viewer, `!تریویا ${triviaAnswer}`);
  await bot.runCommand(501, viewer, '!دوئل @champion');
  await bot.runCommand(501, viewer, '!سنگ');
  await bot.runCommand(501, viewer, '!سنگ سنگ');
  await bot.runCommand(501, viewer, '!تاس');
  await bot.runCommand(501, viewer, '!تاس 6');
  await bot.runCommand(501, viewer, '!کاربر');
  await bot.runCommand(501, viewer, '!کاربر @champion');
  await bot.runCommand(501, viewer, '!کاربر @secret');
  await bot.runCommand(501, viewer, '!شرط');
  await bot.runCommand(501, viewer, '!شرط 100');
  await bot.runCommand(501, viewer, '!شرط 1001');
  await bot.runCommand(501, viewer, '!شرط 10');

  const replies = calls.map((call) => call.body.content);
  assert.equal(replies[0], 'هنوز معمایی نپرسیدی! اول !معما بزن');
  assert.match(replies[1], /معما:/);
  assert.match(replies[2], new RegExp(`آفرین @viewer! جواب درست «${riddleAnswer}» بود`));
  assert.match(replies[3], new RegExp(`تریویا: ${triviaQuestion.replace(/[؟?]/g, '')}`));
  assert.equal(replies[4], replies[3], 'تکرار !تریویا همان سؤال فعال را نشان می‌دهد');
  assert.match(replies[5], /جواب درست نیست/);
  assert.match(replies[6], new RegExp(`آفرین @viewer! جواب درست «${triviaAnswer}» بود`));
  assert.match(replies[7], /دوئل: viewer در برابر champion — برنده: (viewer|champion)!/);
  assert.match(replies[8], /بگو سنگ، کاغذ یا قیچی/);
  assert.match(replies[9], /آوردم/);
  assert.match(replies[10], /^viewer: \d+ \(از 100\)$/);
  assert.match(replies[11], /^viewer: \d+ \(از 6\)$/);
  assert.match(replies[12], /@viewer \| سکه: 65 \(رتبه #1 از 4\) \| سطح 3 \| استریک: 4 روز/);
  assert.match(replies[13], /@champion \| سکه: 50/);
  assert.equal(replies[14], 'برای این کاربر هنوز سکه‌ای ثبت نشده است');
  assert.match(replies[15], /چقدر شرط می‌بندی؟/);
  assert.match(replies[16], /سکه‌ات کمه! داری: 65/);
  assert.match(replies[17], /حداکثر شرط ۱۰۰۰/);
  assert.match(replies[18], /! (بردی|باختی)!/);
  const finalPoints = db.prepare('SELECT points FROM users WHERE channel_id = ? AND kick_user_id = ?').get(501, 502).points;
  assert.ok(finalPoints === 75 || finalPoints === 55, `gamble must move 65 by ±10, got ${finalPoints}`);
  const notes = db.prepare("SELECT note FROM point_transactions WHERE channel_id = ? AND kick_user_id = ? ORDER BY id").all(501, 502).map((r) => r.note);
  assert.ok(notes.includes('برنده معما'), 'riddle win is journaled');
  assert.ok(notes.includes('برنده تریویا'), 'trivia win is journaled');
  assert.ok(calls.every((call) => call.auth === 'Bearer bot-token'));
});
