// Identity, strict (feedback 2026-12-10 item 5 + round-4 §6):
// - every bot/command reply goes out ONLY with the PATOGHbot account token;
// - a human chat message goes out ONLY with the logged-in streamer's own
//   token (as:'channel') or the logged-in moderator's own token
//   (as:'moderator'); the two are never mixed;
// - the bot never answers its own messages;
// - a moderator can list the channels they moderate (full Mini App + bot
//   access is enforced by the routes, tested here at the API level).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-identity-'));
process.env.DB_PATH = path.join(dir, 'test.db');

const chatCalls = [];
const json = (obj, status = 200) => ({ ok: status >= 200 && status < 300, status, json: async () => obj });
globalThis.fetch = async (url, opts = {}) => {
  const u = String(url);
  if (u.includes('/public/v1/chat') && opts.method === 'POST') {
    let body = null;
    try { body = JSON.parse(opts.body); } catch { body = null; }
    chatCalls.push({ url: u, body, auth: opts.headers?.Authorization || opts.headers?.authorization || null });
    return json({ data: { message_id: `m-${chatCalls.length}` } });
  }
  if (u.includes('/public/v1/events/subscriptions')) return json({ data: [] });
  if (u.includes('kick.com/api/v2/channels/')) return json({ chatroom: { id: 9001, moderators: [] } });
  return json({});
};

const express = require('express');
const db = require('./db');
const session = require('./session');
const bot = require('./bot');
const webhooks = require('./webhooks');
const { getChannel } = require('./channels');
const routes = require('./routes');

const now = Date.now();
const C_ID = 8001;
const BOT_KICK_ID = 4242;
const MOD_KICK_ID = 555;
db.prepare('INSERT INTO channels (id, slug, username, access_token, refresh_token, token_expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
  .run(C_ID, 'idchan', 'idchan', 'chan-token', 'chan-refresh', now + 3600e3, now);
db.prepare('INSERT INTO bot_account (id, kick_user_id, username, access_token, refresh_token, token_expires_at, updated_at) VALUES (1, ?, ?, ?, ?, ?, ?)')
  .run(BOT_KICK_ID, 'PATOGHbot', 'bot-token', 'bot-refresh', now + 3600e3, now);
db.prepare('INSERT INTO moderators (channel_id, kick_user_id, username, access_token, refresh_token, token_expires_at, added_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
  .run(C_ID, MOD_KICK_ID, 'somemod', 'mod-token', 'mod-refresh', now + 3600e3, now);

test('پیام ربات فقط با توکن PATOGHbot فرستاده می‌شود', async () => {
  chatCalls.length = 0;
  await bot.say(C_ID, 'سلام چت!', { as: 'bot' });
  assert.equal(chatCalls.length, 1);
  assert.equal(chatCalls[0].auth, 'Bearer bot-token');
});

test('پیام آدمیِ استریمر فقط با توکن خود استریمر فرستاده می‌شود', async () => {
  chatCalls.length = 0;
  await bot.say(C_ID, 'سلام از طرف خودم', { as: 'channel' });
  assert.equal(chatCalls.length, 1);
  assert.equal(chatCalls[0].auth, 'Bearer chan-token');
});

test('پیام آدمیِ مادریتور فقط با توکن خود مادریتور فرستاده می‌شود', async () => {
  chatCalls.length = 0;
  await bot.say(C_ID, 'سلام از طرف ماد', { as: 'moderator', moderatorId: MOD_KICK_ID });
  assert.equal(chatCalls.length, 1);
  assert.equal(chatCalls[0].auth, 'Bearer mod-token');
});

test('ربات هرگز به پیام خودش جواب نمی‌دهد', async () => {
  const channel = getChannel(C_ID);
  const before = chatCalls.length;
  await webhooks.onChat(channel, {
    message_id: 'msg-bot-self',
    content: '!امتیاز',
    created_at: new Date().toISOString(),
    sender: { user_id: BOT_KICK_ID, username: 'PATOGHbot', identity: { badges: [{ type: 'bot', text: 'bot' }] } },
  });
  assert.equal(chatCalls.length, before, 'پیام خود ربات هیچ خروجی در چت ندارد');
});

// ---- Moderator channel list (full access for moderators) ----

const app = express();
app.use(express.json());
app.use('/api', routes.api);
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  res.status(err.httpStatus || err.status || 500).json({ error: 'request_failed', message: err.message });
});
const server = http.createServer(app);
test.before(() => new Promise((resolve) => server.listen(0, '127.0.0.1', resolve)));
test.after(() => new Promise((resolve) => server.close(resolve)));

function request(method, pathname, token) {
  return new Promise((resolve, reject) => {
    const req = http.request({
      hostname: '127.0.0.1', port: server.address().port, path: pathname, method,
      headers: token ? { Cookie: `pb_session=${encodeURIComponent(token)}` } : {},
    }, (res) => {
      let data = '';
      res.on('data', (c) => { data += c; });
      res.on('end', () => {
        let parsed = null;
        try { parsed = JSON.parse(data); } catch { parsed = null; }
        resolve({ status: res.statusCode, body: parsed });
      });
    });
    req.on('error', reject);
    req.end();
  });
}

test('مادریتور لیست کانال‌هایی را که در آن‌ها مادریتور است می‌بیند', async () => {
  const modToken = session.createSession(0, 'moderator', MOD_KICK_ID);
  const r = await request('GET', '/api/moderator/channels', modToken);
  assert.equal(r.status, 200);
  assert.ok(Array.isArray(r.body.items));
  assert.ok(r.body.items.some((c) => c.channel_id === C_ID && c.slug === 'idchan'));
});

// REGRESSION (2026-12-11, item 1): the bot never replied in the live
// channel and identities were mixed up. Two proven causes:
// (a) the role=bot OAuth callback stored whichever account logged in,
//     with no check that it is PATOGHbot — so a streamer account stored
//     as bot_account made replies go out as the streamer, and onChat
//     dropped the streamer's own messages as "the bot's own";
// (b) the listener was deaf (see kick-chat.test.js).
// These tests pin the enforcement: bot sends use ONLY the genuine
// PATOGHbot token, and the streamer's own commands are never dropped.

function setBotAccount({ kickUserId, username }) {
  db.prepare('UPDATE bot_account SET kick_user_id = ?, username = ? WHERE id = 1').run(kickUserId, username);
}
function restoreBotAccount() {
  setBotAccount({ kickUserId: BOT_KICK_ID, username: 'PATOGHbot' });
}

test('حساب ربات اشتباه (حساب استریمر به‌جای PATOGHbot) نمی‌تواند پیام بفرستد', async () => {
  setBotAccount({ kickUserId: 777001, username: 'some_streamer' });
  try {
    chatCalls.length = 0;
    await assert.rejects(bot.say(C_ID, 'سلام چت!', { as: 'bot' }), /حساب ربات درست متصل نیست/);
    assert.equal(chatCalls.length, 0, 'no send may go out with the wrong account token');
  } finally {
    restoreBotAccount();
  }
});

test('حساب ربات که همان استریمر کانال باشد نمی‌تواند پیام بفرستد', async () => {
  setBotAccount({ kickUserId: C_ID, username: 'PATOGHbot' });
  try {
    chatCalls.length = 0;
    await assert.rejects(bot.say(C_ID, 'سلام چت!', { as: 'bot' }), /حساب ربات درست متصل نیست/);
    assert.equal(chatCalls.length, 0);
  } finally {
    restoreBotAccount();
  }
});

test('دستور استریمر در چت خودش جواب می‌گیرد — فقط با توکن PATOGHbot', async () => {
  const channel = getChannel(C_ID);
  chatCalls.length = 0;
  await webhooks.onChat(channel, {
    message_id: 'msg-cmd-1',
    content: '!وضعیت',
    created_at: new Date().toISOString(),
    sender: { user_id: C_ID, username: 'idchan', identity: { badges: [{ type: 'broadcaster', text: 'استریمر' }] } },
  });
  assert.equal(chatCalls.length, 1, 'the streamer command gets exactly one reply');
  assert.equal(chatCalls[0].auth, 'Bearer bot-token');
  assert.equal(chatCalls[0].body.broadcaster_user_id, C_ID);
  assert.match(chatCalls[0].body.content, /آفلاین/);
  const stored = db.prepare('SELECT * FROM chat_messages WHERE id = ?').get('msg-cmd-1');
  assert.ok(stored, 'the streamer message itself is stored, not dropped');
});

test('با حساب ربات اشتباه، دستور استریمر ذخیره می‌شود و نادیده گرفته نمی‌شود', async () => {
  setBotAccount({ kickUserId: C_ID, username: 'PATOGHbot' });
  try {
    const channel = getChannel(C_ID);
    chatCalls.length = 0;
    await webhooks.onChat(channel, {
      message_id: 'msg-cmd-2',
      content: '!وضعیت',
      created_at: new Date().toISOString(),
      sender: { user_id: C_ID, username: 'idchan', identity: { badges: [{ type: 'broadcaster', text: 'استریمر' }] } },
    });
    const stored = db.prepare('SELECT * FROM chat_messages WHERE id = ?').get('msg-cmd-2');
    assert.ok(stored, 'the streamer message must be stored even when the bot account is misconfigured');
    assert.equal(chatCalls.length, 0, 'no reply may go out with the wrong identity');
    const logged = db.prepare("SELECT * FROM logs WHERE source = 'bot' AND level = 'error' AND message LIKE ?").get('%دستور وضعیت%');
    assert.ok(logged, 'the failed reply must leave a loud error log with the command name');
  } finally {
    restoreBotAccount();
  }
});

test('نمایش چت استریمر را وقتی حساب ربات همان اوست «ربات» نشان نمی‌دهد', async () => {
  setBotAccount({ kickUserId: C_ID, username: 'PATOGHbot' });
  try {
    const view = bot.toChatView({
      id: 'v1', channel_id: C_ID, sender_id: C_ID, username: 'idchan', color: null, badges: '[]',
      content: 'hi', reply_to_id: null, reply_to_username: null, reply_to_content: null,
      flagged: 0, flag_reason: null, pinned: 0, deleted: 0, is_command: 0, created_at: Date.now(),
    });
    assert.ok(view.badges.some((b) => b.type === 'broadcaster'), 'the streamer keeps the broadcaster badge');
    assert.ok(!view.badges.some((b) => b.type === 'bot'), 'the streamer is never badged as the bot');
  } finally {
    restoreBotAccount();
  }
});

test('validateBotAccount فقط حساب PATOGHbot را قبول می‌کند', () => {
  const kick = require('./kick');
  assert.equal(kick.validateBotAccount({ slug: 'PATOGHbot' }), null);
  assert.equal(kick.validateBotAccount({ slug: 'patoghkickbot' }), null);
  assert.match(kick.validateBotAccount({ slug: 'some_streamer' }), /PATOGHbot/);
  assert.match(kick.validateBotAccount({ slug: '' }), /PATOGHbot/);
});

test('verifyModerator حساب ربات اشتباه و حل‌نشدن چت‌روم را گزارش می‌کند', async () => {
  const modVerify = require('./mod-verify');
  setBotAccount({ kickUserId: 777001, username: 'some_streamer' });
  try {
    const v = await modVerify.verifyModerator(C_ID);
    assert.equal(v.ok, true);
    assert.equal(v.bot_identity_ok, false);
    assert.equal(v.bot_identity_error, 'wrong_account');
    assert.equal(v.chatroom_resolved, true, 'the mocked v2 endpoint resolves the chatroom');
    assert.equal(v.chatroom_id, 9001);
  } finally {
    restoreBotAccount();
  }
  const v2 = await modVerify.verifyModerator(C_ID);
  assert.equal(v2.bot_identity_ok, true);
  assert.equal(v2.bot_identity_error, null);
});
