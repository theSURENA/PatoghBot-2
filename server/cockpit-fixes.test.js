const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const express = require('express');

// Cockpit fixes: Kick emotes ([emote:id:name] -> files.kick.com image), real replies
// (reply_to_message_id on send, original stored and shown), watch minutes from chat
// presence (60-min cap per gap), and editable timers.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-cockpit-'));
process.env.DB_PATH = path.join(dir, 'test.db');

const realFetch = globalThis.fetch;
const chatCalls = [];
let chatSeq = 0;
const json = (obj) => ({ ok: true, status: 200, json: async () => obj });
globalThis.fetch = async (url, opts = {}) => {
  const u = String(url);
  if (u.includes('/public/v1/chat') && opts.method === 'POST') {
    chatCalls.push(JSON.parse(opts.body));
    return json({ data: { message_id: `sent-${++chatSeq}` } });
  }
  return json({});
};

const { emoteSegments, emoteUrl, buildEmoteNameMap } = require('../public/js/emotes');
const categories = require('./categories');
const db = require('./db');
const session = require('./session');
const webhooks = require('./webhooks');
const bot = require('./bot');
const routes = require('./routes');

const C = 9001;
const now = Date.now();
db.prepare('INSERT INTO channels (id, slug, username, access_token, token_expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)')
  .run(C, 'cock', 'cock', 'token-cock', now + 3600e3, now);
db.prepare('INSERT INTO bot_account (id, kick_user_id, username, access_token, token_expires_at, updated_at) VALUES (1, ?, ?, ?, ?, ?)')
  .run(321, 'PatoghKickBot', 'token-bot', now + 3600e3, now);

test('ایموت کیک به سگمنت متن و ایموت تقسیم می‌شود؛ شناسه فقط عدد است', () => {
  const segs = emoteSegments('hi [emote:1579033:emojiAstonished] there [emote:abc:notanid]');
  assert.deepEqual(segs, [
    { text: 'hi ' },
    { emote: { id: '1579033', name: 'emojiAstonished' } },
    { text: ' there [emote:abc:notanid]' },
  ]);
  assert.equal(emoteUrl('1579033'), 'https://files.kick.com/emotes/1579033/fullsize');
  assert.deepEqual(emoteSegments('plain text'), [{ text: 'plain text' }]);
  assert.deepEqual(emoteSegments(''), []);
  // A name with a space is not a Kick token: it stays literal text.
  assert.deepEqual(emoteSegments('[emote:123:KE KW]'), [{ text: '[emote:123:KE KW]' }]);
});

const CH = { id: C };
const sender = (id, username) => ({ user_id: id, username, identity: { badges: [], username_color: '#fff' } });

test('پاسخ دیگران با فرستنده و متن اصلی ذخیره و نمایش داده می‌شود', async () => {
  await webhooks.onChat(CH, {
    message_id: 'rep-1', content: 'آره موافقم', created_at: new Date(now).toISOString(),
    sender: sender(11, 'bob'),
    reply_to: { message_id: 'orig-1', username: 'alice', content: 'بازی کنیم؟' },
  });
  const row = db.prepare('SELECT reply_to_id, reply_to_username, reply_to_content FROM chat_messages WHERE id = ?').get('rep-1');
  assert.equal(row.reply_to_id, 'orig-1');
  assert.equal(row.reply_to_username, 'alice');
  assert.equal(row.reply_to_content, 'بازی کنیم؟');
  const view = bot.toChatView(db.prepare('SELECT * FROM chat_messages WHERE id = ?').get('rep-1'));
  assert.equal(view.reply_to_username, 'alice');
});

test('پاسخ: شکل رسمی replies_to وب‌هوک خوانده می‌شود؛ شناسه‌ی تنها از دیتابیس نقل می‌شود', async () => {
  db.prepare('INSERT INTO chat_messages (id, channel_id, sender_id, username, content, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .run('orig-2', C, 44, 'dave', 'پیام اصلی', now);
  await webhooks.onChat(CH, {
    message_id: 'rep-2', content: 'جواب', created_at: new Date(now).toISOString(),
    sender: sender(12, 'erin'),
    replies_to: { message_id: 'orig-2', content: 'پیام اصلی', sender: { user_id: 44, username: 'dave' } },
  });
  let row = db.prepare('SELECT reply_to_id, reply_to_username, reply_to_content FROM chat_messages WHERE id = ?').get('rep-2');
  assert.equal(row.reply_to_id, 'orig-2');
  assert.equal(row.reply_to_username, 'dave');
  assert.equal(row.reply_to_content, 'پیام اصلی');
  // Only the id in the payload: sender and content come from the local store.
  await webhooks.onChat(CH, {
    message_id: 'rep-3', content: 'جواب دوم', created_at: new Date(now).toISOString(),
    sender: sender(13, 'fran'),
    replies_to: { message_id: 'orig-2' },
  });
  row = db.prepare('SELECT reply_to_id, reply_to_username, reply_to_content FROM chat_messages WHERE id = ?').get('rep-3');
  assert.equal(row.reply_to_id, 'orig-2');
  assert.equal(row.reply_to_username, 'dave');
  assert.equal(row.reply_to_content, 'پیام اصلی');
});

test('دقیقه‌های تماشا از حضور در چت جمع می‌شود؛ هر فاصله حداکثر دو دقیقه', async () => {
  const start = now - 3 * 3600e3;
  db.prepare('INSERT INTO stream_sessions (channel_id, started_at, ended_at, peak_viewers) VALUES (?, ?, ?, ?)').run(C, start, null, 5);
  const chat = (id) => webhooks.onChat(CH, {
    message_id: id, content: 'hi', created_at: new Date().toISOString(), sender: sender(22, 'watcher'),
  });
  await chat('w-1');
  let u = db.prepare('SELECT watch_minutes FROM users WHERE channel_id = ? AND kick_user_id = ?').get(C, 22);
  assert.equal(u.watch_minutes, 0); // first chat of the session: nothing to credit yet
  db.prepare('UPDATE users SET last_seen = ? WHERE channel_id = ? AND kick_user_id = ?').run(Date.now() - 5 * 60e3, C, 22);
  await chat('w-2');
  u = db.prepare('SELECT watch_minutes FROM users WHERE channel_id = ? AND kick_user_id = ?').get(C, 22);
  assert.equal(u.watch_minutes, 2);
  db.prepare('UPDATE users SET last_seen = ? WHERE channel_id = ? AND kick_user_id = ?').run(Date.now() - 90 * 60e3, C, 22);
  await chat('w-3');
  u = db.prepare('SELECT watch_minutes FROM users WHERE channel_id = ? AND kick_user_id = ?').get(C, 22);
  assert.equal(u.watch_minutes, 4); // 2 + 2 (capped)
});

test('پاسخ با reply_to_message_id واقعی فرستاده و ذخیره می‌شود', async () => {
  db.prepare('INSERT INTO chat_messages (id, channel_id, sender_id, username, content, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .run('orig-9', C, 33, 'carol', 'سلام استریمر', now);
  chatCalls.length = 0;
  const id = await bot.say(C, 'سلام کارول', { as: 'channel', replyTo: 'orig-9' });
  assert.equal(id, 'sent-1');
  assert.equal(chatCalls[0].reply_to_message_id, 'orig-9');
  const row = db.prepare('SELECT reply_to_username, reply_to_content FROM chat_messages WHERE id = ?').get('sent-1');
  assert.equal(row.reply_to_username, 'carol');
  assert.equal(row.reply_to_content, 'سلام استریمر');
});

test('دستور ارسالی از اتاق کنترل جواب می‌گیرد و اکوی Kick دوباره اجراش نمی‌کند', async () => {
  chatCalls.length = 0;
  const id = await bot.say(C, '!راهنما', { as: 'channel' });
  assert.equal(chatCalls.length, 2);
  assert.equal(chatCalls[0].content, '!راهنما');
  assert.match(chatCalls[1].content, /^دستورات:/);
  assert.equal(db.prepare('SELECT is_command FROM chat_messages WHERE id = ?').get(id).is_command, 1);

  await webhooks.onChat(CH, {
    message_id: id,
    content: '!راهنما',
    created_at: new Date().toISOString(),
    sender: {
      user_id: C,
      username: 'cock',
      identity: { badges: [{ type: 'broadcaster' }], username_color: '#fff' },
    },
  });
  assert.equal(chatCalls.length, 2);
});

// HTTP-level: timer PATCH edits name/message/interval.
const app = express();
app.use(express.json());
app.use('/api', routes.api);
app.use((err, req, res, next) => {
  const status = err.httpStatus || err.status || 500;
  res.status(status).json({ error: 'bad_request', message: err.message });
});
const server = app.listen(0);
const port = server.address().port;
const token = session.createSession(C);
const api = (p, opts = {}) => realFetch(`http://127.0.0.1:${port}/api${p}`, {
  ...opts,
  headers: { 'Content-Type': 'application/json', Cookie: `pb_session=${token}`, ...(opts.headers || {}) },
}).then((r) => r.json().then((b) => ({ status: r.status, body: b })));

test('تایمر را می‌توان ویرایش کرد: نام، متن و فاصله', async () => {
  db.prepare('INSERT INTO timers (channel_id, name, message, interval_sec) VALUES (?, ?, ?, ?)').run(C, 'old', 'old msg', 900);
  const t = db.prepare('SELECT id FROM timers WHERE channel_id = ?').get(C);
  const r = await api(`/timers/${t.id}`, { method: 'PATCH', body: JSON.stringify({ name: 'new', message: 'new msg', interval_sec: 1800 }) });
  assert.equal(r.status, 200);
  const row = db.prepare('SELECT name, message, interval_sec FROM timers WHERE id = ?').get(t.id);
  assert.deepEqual(row, { name: 'new', message: 'new msg', interval_sec: 1800 });
  const bad = await api(`/timers/${t.id}`, { method: 'PATCH', body: JSON.stringify({ interval_sec: 10 }) });
  assert.equal(bad.status, 400);
});

test('چیدمان کاکپیت و حالت امن استریم در تنظیمات ذخیره می‌شوند', async () => {
  const r = await api('/settings', { method: 'PUT', body: JSON.stringify({ cockpit_layout: { hidden: ['goal', 'bogus'], chat_wide: true }, stream_safe: true }) });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.cockpit_layout, { hidden: ['goal'], chat_wide: true });
  assert.equal(r.body.stream_safe, true);
  const me = await api('/me');
  assert.equal(me.body.settings.stream_safe, true);
  assert.deepEqual(me.body.settings.cockpit_layout, { hidden: ['goal'], chat_wide: true });
  const cock = await api('/cockpit');
  assert.equal(cock.status, 200);
  assert.equal(cock.body.role, 'owner');
});

after(() => server.close());

// ---------- ITEM 4 — pin endpoint, end to end (HTTP level) ----------
test('پین: پین و برداشتن پین روی پیام واقعی کار می‌کند؛ فقط یک پیام پین می‌ماند', async () => {
  // The layout test above left stream_safe=true; pin needs it off.
  await api('/settings', { method: 'PUT', body: JSON.stringify({ stream_safe: false }) });
  db.prepare('INSERT INTO chat_messages (id, channel_id, sender_id, username, content, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .run('pin-a', C, 71, 'alice', 'پیام اول', now);
  db.prepare('INSERT INTO chat_messages (id, channel_id, sender_id, username, content, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .run('pin-b', C, 72, 'bob', 'پیام دوم', now);
  const r1 = await api('/chat/pin-a/pin', { method: 'POST' });
  assert.equal(r1.status, 200);
  assert.equal(r1.body.pinned, true);
  assert.equal(r1.body.message.id, 'pin-a');
  assert.equal(db.prepare('SELECT pinned FROM chat_messages WHERE id = ?').get('pin-a').pinned, 1);
  const r2 = await api('/chat/pin-b/pin', { method: 'POST' });
  assert.equal(r2.body.pinned, true);
  assert.equal(db.prepare('SELECT pinned FROM chat_messages WHERE id = ?').get('pin-a').pinned, 0);
  assert.equal(db.prepare('SELECT pinned FROM chat_messages WHERE id = ?').get('pin-b').pinned, 1);
  const r3 = await api('/chat/pin-b/pin', { method: 'POST' });
  assert.equal(r3.body.pinned, false);
  assert.equal(r3.body.message, null);
  assert.equal(db.prepare('SELECT pinned FROM chat_messages WHERE id = ?').get('pin-b').pinned, 0);
  const missing = await api('/chat/no-such-msg/pin', { method: 'POST' });
  assert.equal(missing.status, 404);
});

test('پین: در حالت نگاه (stream_safe) با 409 رد می‌شود', async () => {
  await api('/settings', { method: 'PUT', body: JSON.stringify({ stream_safe: true }) });
  const r = await api('/chat/pin-a/pin', { method: 'POST' });
  assert.equal(r.status, 409);
  assert.equal(r.body.error, 'view_only');
  await api('/settings', { method: 'PUT', body: JSON.stringify({ stream_safe: false }) });
});

// ---------- ITEM 3 — Kick emotes: real endpoint + bare-name rendering ----------
test('ایموت: نام خالی ایموت (بدون توکن) با فهرست ایموت‌ها تصویر می‌شود؛ فقط کلمه کامل و با همان بزرگی حروف', () => {
  const map = buildEmoteNameMap([
    { id: '37226', name: 'KEKW' },
    { id: '37228', name: 'PogU' },
    { id: 'abc', name: 'BadId' },
    { id: '37226', name: 'KEKW' },
  ]);
  assert.equal(map.size, 2); // bad id dropped, duplicate name dropped
  assert.deepEqual(emoteSegments('hi KEKW there', map), [
    { text: 'hi ' }, { emote: { id: '37226', name: 'KEKW' } }, { text: ' there' },
  ]);
  // Suffix / wrong case stay literal text.
  assert.deepEqual(emoteSegments('KEKWs and kekw stay', map), [{ text: 'KEKWs and kekw stay' }]);
  // Token still wins and is not double-matched.
  assert.deepEqual(emoteSegments('[emote:37228:PogU] KEKW', map), [
    { emote: { id: '37228', name: 'PogU' } }, { text: ' ' }, { emote: { id: '37226', name: 'KEKW' } },
  ]);
  assert.deepEqual(emoteSegments('no emotes here', map), [{ text: 'no emotes here' }]);
});

// Shape of the LIVE kick.com/emotes/{slug} response (verified 2026-12-11):
// [channel object with emotes, {name:'Global', emotes}, {name:'Emojis', emotes}].
// Fixture names/ids are fake demo data.
const KICK_EMOTES_FIXTURE = [
  { slug: 'demochan', emotes: [
    { id: 910001, channel_id: 4242, name: 'DemoCheer', subscribers_only: true },
    { id: 910002, channel_id: 4242, name: 'DemoWave', subscribers_only: false },
  ] },
  { name: 'Global', id: 'Global', emotes: [
    { id: 910101, channel_id: null, name: 'DemoGlobal', subscribers_only: false },
  ] },
  { name: 'Emojis', id: 'Emoji', emotes: [
    { id: 910201, channel_id: null, name: 'emojiDemo', subscribers_only: false },
  ] },
];
const stubKickEmotes = (seenUrls) => async (url) => {
  seenUrls.push(String(url));
  if (String(url).startsWith('https://kick.com/emotes/')) {
    return { ok: true, status: 200, json: async () => KICK_EMOTES_FIXTURE };
  }
  return { ok: false, status: 404, json: async () => ({}) };
};

test('ایموت: channelEmotes از اندپوینت زنده kick.com/emotes می‌خواند — کانال + گلوبال + ایموجی با اسکوپ درست', async () => {
  const seen = [];
  const prev = globalThis.fetch;
  globalThis.fetch = stubKickEmotes(seen);
  try {
    const items = await categories.channelEmotes('demochan');
    assert.deepEqual(seen, ['https://kick.com/emotes/demochan']);
    const byName = new Map(items.map((e) => [e.name, e]));
    assert.equal(byName.get('DemoCheer').scope, 'channel');
    assert.equal(byName.get('DemoCheer').subscriber_only, true);
    assert.equal(byName.get('DemoWave').scope, 'channel');
    assert.equal(byName.get('DemoGlobal').scope, 'global');
    assert.equal(byName.get('emojiDemo').scope, 'emoji');
    assert.equal(byName.get('DemoCheer').id, '910001');
    assert.equal(items.length, 4 + 16); // 4 from Kick + 16 hardcoded fallback
  } finally {
    globalThis.fetch = prev;
  }
});

test('ایموت: اگر Kick جواب ندهد، فهرست استاندارد برمی‌گردد', async () => {
  const prev = globalThis.fetch;
  globalThis.fetch = async () => ({ ok: false, status: 404, json: async () => ({}) });
  try {
    const items = await categories.channelEmotes('demochan2');
    assert.equal(items.length, 16);
    assert.ok(items.some((e) => e.name === 'KEKW' && e.scope === 'global'));
  } finally {
    globalThis.fetch = prev;
  }
});

test('ایموت: روت /emotes فهرست کامل کانال را برمی‌گرداند', async () => {
  const seen = [];
  const prev = globalThis.fetch;
  globalThis.fetch = stubKickEmotes(seen);
  try {
    const r = await api('/emotes');
    assert.equal(r.status, 200);
    const names = r.body.items.map((e) => e.name);
    assert.ok(names.includes('DemoCheer'));
    assert.ok(names.includes('DemoGlobal'));
    assert.ok(names.includes('emojiDemo'));
  } finally {
    globalThis.fetch = prev;
  }
});
