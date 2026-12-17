const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

// Telegram commands: /category, /delete, /addsong, /queue, and the automatic night report.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-telegram-'));
process.env.DB_PATH = path.join(dir, 'test.db');
process.env.TELEGRAM_BOT_TOKEN = 'test-telegram-token';

const sent = [];
const calls = [];
const json = (obj) => ({ ok: true, status: 200, json: async () => obj });
globalThis.fetch = async (url, opts = {}) => {
  const u = String(url);
  calls.push({ url: u, method: opts.method || 'GET', body: opts.body ? JSON.parse(opts.body) : null });
  if (u.includes('api.telegram.org')) {
    if (u.includes('/sendMessage')) sent.push(JSON.parse(opts.body).text);
    return json({ ok: true, result: [] });
  }
  if (u.includes('/public/v2/categories')) {
    return json({ data: [{ id: 11, name: 'Just Chatting', thumbnail: 'https://images.kick.com/cat.jpg' }] });
  }
  if (u.includes('/public/v2/livestreams')) return json({ data: [] });
  if (u.includes('/public/v1/chat/') && opts.method === 'DELETE') return { ok: true, status: 204, json: async () => ({}) };
  if (u.includes('/public/v1/chat')) return json({ data: { message_id: 'msg-1' } });
  if (u.includes('/public/v1/channels') && opts.method === 'PATCH') return json({ data: [] });
  if (u.includes('api.audius.co/v1/tracks/search')) return json({data:[{id:'offlineSong',title:'Test Song',is_streamable:true,duration:180}]});
  return json({});
};

const db = require('./db');
const telegram = require('./telegram');

const CHANNEL = 9001;
const CHAT = 5001;
const now = Date.now();
db.prepare('INSERT INTO channels (id, slug, username, access_token, token_expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)')
  .run(CHANNEL, 'tgtest', 'tgtest', 'token-tg', now + 3600e3, now);
db.prepare('INSERT INTO bot_account (id, kick_user_id, username, access_token, token_expires_at, updated_at) VALUES (1, ?, ?, ?, ?, ?)')
  .run(123, 'PatoghKickBot', 'token-bot', now + 3600e3, now);
db.prepare('INSERT INTO telegram_links (channel_id, chat_id, linked_at) VALUES (?, ?, ?)').run(CHANNEL, String(CHAT), now);

test('/category کتگوری را از جست‌وجو عوض می‌کند', async () => {
  sent.length = 0;
  await telegram.handle(CHAT, '/category Just Chatting');
  assert.match(sent[0], /کتگوری تغییر کرد: Just Chatting/);
  const row = db.prepare('SELECT category_name FROM live_state WHERE channel_id = ?').get(CHANNEL);
  assert.equal(row.category_name, 'Just Chatting');
});

test('/addsong و /queue صف آهنگ را نشان می‌دهند', async () => {
  sent.length = 0;
  await telegram.handle(CHAT, '/addsong Test Song');
  assert.match(sent[0], /(به صف آهنگ اضافه شد.*|در حال پخش):? Test Song|Test Song/);
  await telegram.handle(CHAT, '/queue');
  assert.match(sent[1], /Test Song/);
});

test('/delete پیام را از Kick حذف می‌کند', async () => {
  calls.length = 0;
  sent.length = 0;
  db.prepare('INSERT INTO chat_messages (id, channel_id, sender_id, username, content, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .run('del-1', CHANNEL, 1, 'someone', 'bad', now);
  await telegram.handle(CHAT, '/delete del-1');
  assert.match(sent[0], /پیام حذف شد/);
  assert.equal(db.prepare('SELECT deleted FROM chat_messages WHERE id = ?').get('del-1').deleted, 1);
  assert.ok(calls.some((c) => c.url.includes('/public/v1/chat/del-1') && c.method === 'DELETE'));
});

test('گزارش پایان استریم از جلسه‌ی تمام‌شده ساخته می‌شود', async () => {
  const start = now - 3600e3;
  const end = now - 60e3;
  const s = db.prepare('INSERT INTO stream_sessions (channel_id, started_at, ended_at, peak_viewers) VALUES (?, ?, ?, ?)')
    .run(CHANNEL, start, end, 42);
  db.prepare('INSERT INTO session_participants (session_id, kick_user_id) VALUES (?, ?)').run(s.lastInsertRowid, 1);
  db.prepare('INSERT INTO session_participants (session_id, kick_user_id) VALUES (?, ?)').run(s.lastInsertRowid, 2);
  db.prepare("INSERT INTO events (channel_id, type, username, created_at) VALUES (?, 'follow', 'f1', ?)").run(CHANNEL, start + 1000);
  db.prepare("INSERT INTO donations (channel_id, external_id, donor, amount, created_at) VALUES (?, 'd1', 'd', 50000, ?)").run(CHANNEL, start + 2000);
  db.prepare('INSERT INTO chat_messages (id, channel_id, sender_id, username, content, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .run('m1', CHANNEL, 1, 'u', 'hi', start + 3000);
  const report = telegram.nightReport(CHANNEL);
  assert.match(report, /گزارش پایان استریم/);
  assert.match(report, /اوج بیننده: 42/);
  assert.match(report, /فالو: 1/);
  assert.match(report, /50000 تومان/);
});

test('private moderator commands recheck permissions and reject unrelated group members',async()=>{
  const uid=880051;
  db.prepare("INSERT INTO moderators(channel_id,kick_user_id,username,telegram_user_id,added_at) VALUES(?,?,'fixture_mod_mobile',?,0)").run(CHANNEL,uid,String(uid));
  const access=require('./moderator-access');
  const permissions=access.read(CHANNEL,uid);
  sent.length=0;
  access.save(CHANNEL,uid,{...permissions,settings:false});
  await telegram.handle(uid,'/pause');
  assert.match(sent.pop(),/دسترسی/);
  access.save(CHANNEL,uid,{...permissions,settings:true});
  await telegram.handle(uid,'/pause');
  assert.match(sent.pop(),/سکوت/);
  await telegram.handle(uid,'/resume');
  assert.match(sent.pop(),/حرف/);
  db.prepare('UPDATE telegram_links SET chat_id=?, owner_tg_user_id=? WHERE channel_id=?').run('-880011','880010',CHANNEL);
  await telegram.handle(-880011,'/pause',{fromUserId:880012,chatType:'group'});
  assert.match(sent.pop(),/مجوز/);
});
