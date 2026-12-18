const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');

// §7: all commands work 24/7 — stream live or off, site open or closed.
// - entertainment/loyalty/rate commands answer while the stream is OFFLINE
//   (including the round-3 !شعر !لطیفه !فال !شانس, also listed in !راهنما);
// - !شرکت / !رای answer honestly when no raffle/poll is open;
// - a disabled command (builtin override, custom, or the live_rates feature
//   toggle) stays silent and says nothing about being off;
// - a live-only custom command stays silent offline, a normal one answers;
// - an internal failure answers «در دسترس نیست» instead of silence, and a
//   dead data source never invents a number;
// - chat listening does not depend on the streamer's own token, a failed
//   Pusher subscription is forgotten so the next sync retries, and a failed
//   webhook dispatch releases its id so Kick's retry is not swallowed.

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-commands-24h-'));
process.env.DB_PATH = path.join(dir, 'test.db');
process.env.KICK_CLIENT_ID = 'test-client';
process.env.KICK_CLIENT_SECRET = 'test-secret';

const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const publicPem = publicKey.export({ type: 'spki', format: 'pem' });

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
  if (u.includes('/public/v1/public-key')) return json({ data: { public_key: publicPem } });
  if (u.includes('kick.com/api/v2/channels/')) return json({ chatroom: { id: 9903, moderators: [] } });
  // Market/weather sources are down: commands must say so, never invent.
  throw new Error('source down');
};

const db = require('./db');
const bot = require('./bot');
const kickChat = require('./kick-chat');
const webhooks = require('./webhooks');
const { getSettings, updateSettings } = require('./channels');

const now = Date.now();
const CHAN = 7101; // offline: no live_state row at all
const CHAN_NO_TOKEN = 7102; // known chatroom, no streamer token stored
const CHAN_SLUG_ONLY = 7103; // neither token nor chatroom id yet
db.prepare('INSERT INTO channels (id, slug, username, access_token, token_expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)')
  .run(CHAN, 'offlinechan', 'offlinechan', 'token-chan', now + 3600e3, now);
db.prepare('INSERT INTO channels (id, slug, username, access_token, chatroom_id, created_at) VALUES (?, ?, ?, NULL, ?, ?)')
  .run(CHAN_NO_TOKEN, 'notokenchan', 'notokenchan', 9902, now);
db.prepare('INSERT INTO channels (id, slug, username, access_token, created_at) VALUES (?, ?, ?, NULL, ?)')
  .run(CHAN_SLUG_ONLY, 'slugonlychan', 'slugonlychan', now);
db.prepare('INSERT INTO bot_account (id, kick_user_id, username, access_token, refresh_token, token_expires_at, updated_at) VALUES (1, ?, ?, ?, ?, ?, ?)')
  .run(4242, 'PATOGHbot', 'bot-token', 'bot-refresh', now + 3600e3, now);
updateSettings(CHAN, { bot_mod_status: 'verified' });

const viewer = { id: 777, username: 'viewer1', badges: [] };
async function replyOf(content, channelId = CHAN) {
  chatCalls.length = 0;
  await bot.runCommand(channelId, viewer, content);
  return chatCalls.map((c) => c.content);
}

test('دستورها با استریم خاموش جواب می‌دهند (سرگرمی دور سوم، وفاداری، ساعت و تاریخ)', async () => {
  for (const cmd of ['!شعر', '!لطیفه', '!فال', '!شانس', '!ساعت', '!تاریخ', '!امتیاز', '!سطح', '!استریک']) {
    const replies = await replyOf(cmd);
    assert.equal(replies.length, 1, `${cmd} باید آفلاین هم جواب بدهد`);
    assert.ok(replies[0].length > 0);
  }
  assert.match((await replyOf('!وضعیت'))[0], /آفلاین/);
  assert.match((await replyOf('!عنوان'))[0], /آفلاین/);
  const help = (await replyOf('!راهنما'))[0];
  for (const name of ['شعر', 'لطیفه', 'فال', 'شانس']) assert.ok(help.includes(name), `راهنما باید ${name} را داشته باشد`);
});

test('شرکت و رای بدون قرعه‌کشی/نظرسنجی فعال صادقانه جواب می‌دهند', async () => {
  assert.match((await replyOf('!شرکت'))[0], /قرعه‌کشی فعالی باز نیست/);
  assert.match((await replyOf('!رای 1'))[0], /نظرسنجی فعالی/);
});

test('منبع داده قطع است: عدد ساخته نمی‌شود و صادقانه گفته می‌شود', async () => {
  const replies = await replyOf('!دلار');
  assert.equal(replies.length, 1);
  assert.match(replies[0], /ممکن نشد|در دسترس نیست/);
  assert.doesNotMatch(replies[0], /\d{2,}/);
});

test('دستور سفارشی آفلاین جواب می‌دهد؛ live-only و خاموش و ناشناخته ساکت‌اند', async () => {
  const ins = db.prepare('INSERT INTO commands (channel_id, name, response, cooldown_sec, live_only, enabled, created_at) VALUES (?, ?, ?, 0, ?, ?, ?)');
  ins.run(CHAN, 'سلام', 'درود {user}!', 0, 1, now);
  ins.run(CHAN, 'زنده', 'فقط وقتی زنده‌ایم', 1, 1, now);
  ins.run(CHAN, 'خاموش', 'نباید دیده شود', 0, 0, now);
  assert.deepEqual(await replyOf('!سلام'), ['درود viewer1!']);
  assert.deepEqual(await replyOf('!زنده'), []);
  assert.deepEqual(await replyOf('!خاموش'), []);
  assert.deepEqual(await replyOf('!ناموجود'), []);
});

test('دستور داخلی خاموش ساکت است و کلید live_rates واقعاً ذخیره و اعمال می‌شود', async () => {
  updateSettings(CHAN, { builtin_overrides: { poem: { enabled: false } } });
  assert.deepEqual(await replyOf('!شعر'), []);
  updateSettings(CHAN, { builtin_overrides: {} });
  assert.equal((await replyOf('!شعر')).length, 1);

  updateSettings(CHAN, { features: { live_rates: false } });
  assert.equal(getSettings(CHAN).features.live_rates, false);
  assert.deepEqual(await replyOf('!ساعت'), []);
  assert.equal((await replyOf('!شعر')).length, 1, 'خاموش‌کردن نرخ‌ها نباید بقیه دستورها را ببندد');
  updateSettings(CHAN, { features: { live_rates: true } });
  assert.equal((await replyOf('!ساعت')).length, 1);
});

test('خطای داخلی دستور سکوت نمی‌سازد: «در دسترس نیست» گفته می‌شود', async () => {
  db.prepare('ALTER TABLE reward_items RENAME TO reward_items_off').run();
  try {
    assert.deepEqual(await replyOf('!فروشگاه'), [bot.COMMAND_UNAVAILABLE_TEXT]);
  } finally {
    db.prepare('ALTER TABLE reward_items_off RENAME TO reward_items').run();
  }
  assert.equal((await replyOf('!فروشگاه')).length, 1);
});

test('شنود چت به توکن استریمر وابسته نیست و خطای اشتراک برای تلاش دوباره فراموش می‌شود', async () => {
  assert.equal(await kickChat.syncChannel(CHAN_NO_TOKEN), 9902);
  assert.equal(await kickChat.syncChannel(CHAN_SLUG_ONLY), 9903);
  kickChat.handlePusherMessage(JSON.stringify({
    event: 'pusher:subscription_error',
    channel: 'chatrooms.9902.v2',
    data: {},
  }));
  assert.ok(kickChat.status().last_message_at > 0);
  assert.equal(kickChat.watchdogTick(), false, 'بدون اتصال فعال نگهبان کاری نمی‌کند');
});

test('دیسپچ ناموفق وب‌هوک شناسه را آزاد می‌کند تا تلاش دوباره Kick بلعیده نشود', async () => {
  const payload = JSON.stringify({
    broadcaster: { user_id: CHAN },
    follower: { username: 'newfan' },
  });
  const id = 'evt-24h-1';
  const ts = new Date().toISOString();
  const sig = crypto.sign('sha256', Buffer.concat([Buffer.from(`${id}.${ts}.`), Buffer.from(payload)]), privateKey).toString('base64');
  const makeReq = () => ({
    body: Buffer.from(payload),
    get: (name) => ({
      'Kick-Event-Message-Id': id,
      'Kick-Event-Message-Timestamp': ts,
      'Kick-Event-Signature': sig,
      'Kick-Event-Type': 'channel.followed',
    })[name],
  });
  const makeRes = () => {
    const res = { statusCode: null, status(code) { res.statusCode = code; return res; }, end() { return res; } };
    return res;
  };

  db.prepare('ALTER TABLE events RENAME TO events_off').run();
  try {
    await webhooks.handle(makeReq(), makeRes());
  } finally {
    db.prepare('ALTER TABLE events_off RENAME TO events').run();
  }
  assert.equal(
    db.prepare('SELECT COUNT(*) AS n FROM processed_webhooks WHERE message_id = ?').get(id).n,
    0,
    'شناسه رویداد ناموفق باید آزاد شده باشد',
  );
  await webhooks.handle(makeReq(), makeRes());
  assert.equal(
    db.prepare("SELECT COUNT(*) AS n FROM events WHERE channel_id = ? AND type = 'follow' AND username = 'newfan'").get(CHAN).n,
    1,
    'تلاش دوباره باید واقعاً پردازش شود',
  );
});
