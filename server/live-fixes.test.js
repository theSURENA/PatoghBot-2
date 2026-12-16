const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-livefix-'));
process.env.DB_PATH = path.join(dir, 'test.db');
process.env.TELEGRAM_BOT_TOKEN = 'test-tg-token-1';
process.env.TELEGRAM_BOT_USERNAME = 'PatoghKickBot';
process.env.MODERATOR_OK = '0';

const express = require('express');
const db = require('./db');
const kick = require('./kick');
const session = require('./session');
const channels = require('./channels');
const modVerify = require('./mod-verify');
const kickChat = require('./kick-chat');
const telegram = require('./telegram');
const webhooks = require('./webhooks');
const liveData = require('./live-data');
const categories = require('./categories');
const poller = require('./poller');
const donofa = require('./donofa');
const bot = require('./bot');
const routes = require('./routes');

const C = 9101;
const OTHER_STREAMER_ID = 9202;
const now = Date.now();

db.prepare('INSERT INTO channels (id, slug, username, access_token, token_expires_at, chatroom_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
  .run(C, 'main_streamer', 'MainStreamer', 'tok-main', now + 3600e3, 77001, now);
db.prepare('INSERT INTO channels (id, slug, username, access_token, token_expires_at, chatroom_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
  .run(OTHER_STREAMER_ID, 'guest_streamer', 'GuestStreamer', 'tok-guest', now + 3600e3, 77002, now);
db.prepare('INSERT INTO bot_account (id, kick_user_id, username, access_token, token_expires_at, updated_at) VALUES (1, ?, ?, ?, ?, ?)')
  .run(99001, 'PATOGHbot', 'tok-bot', now + 3600e3, now);
channels.recordKnownStreamer(C, 'main_streamer', 'MainStreamer');
channels.recordKnownStreamer(OTHER_STREAMER_ID, 'guest_streamer', 'GuestStreamer');

const ownerCookie = session.createSession(C, 'owner');
const sentMessages = [];
kick.api = async (pathname, opts = {}) => {
  if (pathname === '/public/v1/chat' && opts.method === 'POST') {
    sentMessages.push(opts.body?.content || '');
    return { data: { message_id: `sent-${sentMessages.length}` } };
  }
  if (pathname === '/public/v1/events/subscriptions') {
    return { data: [{ name: 'chat.message.sent' }] };
  }
  return { data: [] };
};
require('./weather').replyWeather = async (city) => `آب‌وهوای ${city || 'تهران'}: ۲۴ درجه، آفتابی`;
liveData.rateText = async (kind) => `نرخ ${kind}: ۱۰٬۰۰۰٬۰۰۰ تومان`;
liveData.fxSummaryText = async () => 'دلار: ۹۰٬۰۰۰ · یورو: ۹۸٬۰۰۰ · سکه: ۷۵٬۰۰۰٬۰۰۰ تومان';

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

function reqJson(method, pathname, body) {
  return new Promise((resolve, reject) => {
    const payload = body === undefined ? '' : JSON.stringify(body);
    const req = http.request({
      hostname: '127.0.0.1',
      port: server.address().port,
      path: pathname,
      method,
      headers: {
        Cookie: `pb_session=${encodeURIComponent(ownerCookie)}`,
        ...(payload ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) } : {}),
      },
    }, (res) => {
      let data = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => resolve({ status: res.statusCode, json: JSON.parse(data || '{}') }));
    });
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

test('تلگرام: حذف کامل freemilk.app، کش متکی به توکن و لینک patoghbot-2.fly.dev', async () => {
  process.env.TELEGRAM_MINI_APP_URL = 'https://freemilk.app/cockpit-tg.html';
  assert.equal(telegram.miniAppUrl(), '');
  process.env.TELEGRAM_MINI_APP_URL = 'https://patoghbot-2.fly.dev/cockpit-tg.html';
  assert.equal(telegram.miniAppUrl(), 'https://patoghbot-2.fly.dev/cockpit-tg.html');

  const realFetch = global.fetch;
  global.fetch = async (url) => {
    if (String(url).includes('/getMe')) {
      const botU = String(url).includes('token-b') ? 'SecondBot' : 'PatoghKickBot';
      return { ok: true, json: async () => ({ ok: true, result: { username: botU } }) };
    }
    return { ok: true, json: async () => ({ ok: true }) };
  };
  try {
    assert.equal(await telegram.botUsername(), 'PatoghKickBot');
    process.env.TELEGRAM_BOT_TOKEN = 'test-tg-token-b';
    assert.equal(await telegram.botUsername(), 'SecondBot');
    process.env.TELEGRAM_BOT_TOKEN = 'test-tg-token-1';

    const linkRes = await reqJson('POST', '/api/telegram/link');
    assert.equal(linkRes.status, 200);
    assert.match(linkRes.json.url, /^https:\/\/t\.me\/PatoghKickBot\?start=/);
    assert.equal(linkRes.json.url.includes('freemilk'), false);
  } finally {
    global.fetch = realFetch;
  }
});

test('بررسی مادریتور PATOGHbot: تشخیص دقیق از لیست/چت و حفظ verified در خطای شبکه', async () => {
  const realFetch = global.fetch;
  global.fetch = async (url) => {
    const u = String(url);
    if (u.includes('/moderators')) {
      return {
        ok: true,
        json: async () => ({ data: [{ user_id: 99001, username: 'PATOGHbot' }] }),
      };
    }
    return { ok: true, json: async () => ({ chatroom: { id: 77001 } }) };
  };
  try {
    const v1 = await modVerify.verifyModerator(C, { force: true });
    assert.equal(v1.mod_status, 'verified');
    assert.equal(channels.getSettings(C).bot_mod_status, 'verified');

    // Network/site returns empty without moderators -> preserves verified
    global.fetch = async () => ({ ok: false, status: 403, json: async () => ({}) });
    const v2 = await modVerify.verifyModerator(C, { force: true });
    assert.equal(v2.mod_status, 'verified');
  } finally {
    global.fetch = realFetch;
  }
});

test('کلید کلی روشن/خاموش پاتوق‌بات و سوئیچ‌های ویژگی + دستورهای آفلاین ۲۴/۷ از Pusher', async () => {
  const ch = channels.getChannel(C);
  const before = sentMessages.length;

  // Offline 24/7 command via normalized Pusher chat event
  const normalized = kickChat.normalizePusherChat(ch, JSON.stringify({
    id: 'push-1',
    content: '!هوا شیراز',
    sender: {
      id: 3001,
      username: 'AliChatter',
      identity: { username_color: '#60A5FA', badges: [{ type: 'subscriber', count: 2 }] },
    },
  }));
  assert.ok(normalized);
  assert.equal(normalized.sender.user_id, 3001);
  await webhooks.onChat(ch, normalized);
  assert.equal(sentMessages.length, before + 1);
  assert.match(sentMessages[sentMessages.length - 1], /آب‌وهوای (شیراز|Shiraz)/);

  // Turn master bot OFF via /api/bot/toggle
  const offRes = await reqJson('POST', '/api/bot/toggle', { enabled: false });
  assert.equal(offRes.status, 200);
  assert.equal(offRes.json.bot_enabled, false);
  assert.equal(offRes.json.muted, true);

  // Command while OFF should produce zero replies
  const whileOffCount = sentMessages.length;
  await webhooks.onChat(ch, {
    message_id: 'push-off-1',
    sender: { user_id: 3001, username: 'AliChatter', identity: { badges: [] } },
    content: '!طلا',
  });
  await webhooks.onChat(ch, {
    message_id: 'push-off-2',
    sender: { user_id: 3002, username: 'Spammer', identity: { badges: [] } },
    content: 'VISIT https://bad-promo.test',
  });
  donofa.saveSettings(C, { thanks_text: 'ممنون {donor} بابت {amount}', min_alert_amount: 1000 });
  await webhooks.onStreamStatus(ch, { is_live: true });
  donofa.ingest(C, { id: 'don-off-1', donor: 'Reza', amount: 100000, message: '' }, true);
  assert.equal(sentMessages.length, whileOffCount);

  // Turn master bot back ON, then verify expanded commands & timers
  const onRes = await reqJson('POST', '/api/bot/toggle', { enabled: true });
  assert.equal(onRes.status, 200);
  assert.equal(onRes.json.bot_enabled, true);

  channels.updateSettings(C, {support_links:{donofa:'https://donofa.ir/fixture_pb_01'}});
  for (const cmdText of ['!طلا', '!شعر', '!لطیفه', '!فال', '!شانس', '!نقل‌قول', '!رتبه', '!وضعیت', '!هدف', '!دونیت', '!کلیپ', '!حدس 50']) {
    const count = sentMessages.length;
    await webhooks.onChat(ch, {
      message_id: `cmd-${count}`,
      sender: { user_id: 3001, username: 'AliChatter', identity: { badges: [] } },
      content: cmdText,
    });
    assert.equal(sentMessages.length, count + 1, `Command ${cmdText} should reply when bot is ON`);
  }

  // !تایمر by moderator triggers reminder via flushReminders
  db.prepare('UPDATE chat_messages SET created_at = created_at WHERE channel_id = ?').run(C);
  const tBefore = sentMessages.length;
  await webhooks.onChat(ch, {
    message_id: 'cmd-timer-1',
    sender: { user_id: 4001, username: 'ModUser', identity: { badges: [{ type: 'moderator' }] } },
    content: '!تایمر 1 یادآور تست',
  });
  assert.equal(sentMessages.length, tBefore + 1);
  assert.match(sentMessages[sentMessages.length - 1], /یادآور.*ثبت شد/);
  db.prepare('UPDATE chat_reminders SET fire_at = ? WHERE channel_id = ?').run(Date.now() - 1000, C);
  poller.flushReminders(C);
  await new Promise((r) => setImmediate(r));
  assert.equal(sentMessages.length, tBefore + 2);
  assert.match(sentMessages[sentMessages.length - 1], /یادآور تست/);
});

test('نشان استریمرهای شناخته‌شده، تاپ چتر زنده، پین پیام و ایموت‌های گسترده', async () => {
  const ch = channels.getChannel(C);
  // Active stream session so session_chatter_stats tracks active chatters
  db.prepare('INSERT INTO stream_sessions (channel_id, started_at, ended_at, peak_viewers) VALUES (?, ?, NULL, ?)')
    .run(C, Date.now() - 120e3, 85);

  await webhooks.onChat(ch, {
    message_id: 'guest-msg-1',
    sender: { user_id: OTHER_STREAMER_ID, username: 'GuestStreamer', identity: { badges: [] } },
    content: 'سلام داداش!',
  });
  await webhooks.onChat(ch, {
    message_id: 'guest-msg-2',
    sender: { user_id: OTHER_STREAMER_ID, username: 'GuestStreamer', identity: { badges: [] } },
    content: 'چطوره اوضاع؟',
  });

  const chatRes = await reqJson('GET', '/api/chat');
  assert.equal(chatRes.status, 200);
  const guestMsg = chatRes.json.items.find((m) => m.id === 'guest-msg-2');
  assert.ok(guestMsg);
  assert.ok(guestMsg.badges.some((b) => b.type === 'broadcaster'), 'Known PatoghBot streamer should get broadcaster badge');
  assert.ok(guestMsg.badges.some((b) => b.type === 'top_chatter'), 'Top non-bot chatter should get top_chatter badge');

  // Pin message returns { ok, pinned, message } and unpins cleanly
  const pinRes = await reqJson('POST', '/api/chat/guest-msg-2/pin');
  assert.equal(pinRes.status, 200);
  assert.equal(pinRes.json.pinned, true);
  assert.equal(pinRes.json.message.id, 'guest-msg-2');

  const unpinRes = await reqJson('POST', '/api/chat/guest-msg-2/pin');
  assert.equal(unpinRes.status, 200);
  assert.equal(unpinRes.json.pinned, false);
  assert.equal(unpinRes.json.message, null);

  // channelEmotes merges channel + Global + Emojis sets from the single
  // live page endpoint (GET https://kick.com/emotes/{slug} — the old
  // api/v2 channels emotes and api/v1/emotes/global endpoints 404).
  const realFetch = global.fetch;
  global.fetch = async (url) => {
    const u = String(url);
    if (u.includes('kick.com/emotes/')) {
      return {
        ok: true,
        json: async () => [
          { slug: 'main_streamer', emotes: [{ id: 90001, name: 'ChanPog' }] },
          { name: 'Global', emotes: Array.from({ length: 140 }, (_, i) => ({ id: 80000 + i, name: `GlobalEmote${i}` })) },
          { name: 'Emojis', emotes: [{ id: 70001, name: 'SmileEmoji' }] },
        ],
      };
    }
    return { ok: false, json: async () => [] };
  };
  try {
    const emList = await categories.channelEmotes('main_streamer');
    assert.ok(emList.length >= 140, `Expected merged global+channel emotes, got ${emList.length}`);
    assert.ok(emList.some((e) => e.name === 'ChanPog'));
  } finally {
    global.fetch = realFetch;
  }
});

test('registered support links and scoped social commands feed actual chat and timers', async () => {
  const bot = require('./bot');
  const timers = require('./timers');
  const sender = {id:920012, username:'fixture_pb_12', badges:[]};
  const links = {donofa:'https://donofa.ir/fixture_pb_12', reymit:'https://reymit.ir/fixture_pb_13'};
  const call = async (method, path, body) => {
    const r = await reqJson(method,'/api/'+path,body);
    assert.equal(r.status,200, path + ' ' + (r.json.message || ''));
    return r.json;
  };
  const send = async (text, badges=[]) => {
    const before = sentMessages.length;
    await bot.runCommand(C,{...sender,badges},text);
    return sentMessages.slice(before);
  };
  await call('PUT','donations/links',{donofa:'',reymit:''});
  assert.deepEqual(await send('!حمایت'),[]);
  await call('PUT','donations/links',links);
  assert.deepEqual(await call('GET','donations/links'),links);
  const both = Object.values(links).join(' | ');
  assert.deepEqual(await send('!donate'),[both]);
  assert.deepEqual(await send('!حمایت'),[both]);
  assert.equal((await reqJson('PUT','/api/donations/links',{donofa:'https://example.invalid/path'})).status,400);
  const {item} = await call('POST','timers',{name:'fixture',message:'{حمایت}',interval_sec:60,live_only:false});
  const fired = [];
  const run = now => timers.runDue(C,async (_,msg)=>fired.push(msg),now);
  const now = Date.now();
  await run(now);
  assert.ok(fired.includes(both));
  await call('PUT','donations/links',{donofa:'',reymit:links.reymit});
  await run(now+62000);
  assert.ok(fired.includes(links.reymit));
  await call('PATCH','timers/'+item.id,{name:'پیشنهاد',interval_sec:180,live_only:true,message:'{شبکه‌ها}',min_messages:3});
  const edited = (await call('GET','timers')).items.find(t=>t.id===item.id);
  assert.equal(edited.live_only,true);
  assert.equal(edited.interval_sec,180);
  assert.equal(edited.min_messages,3);
  assert.equal(edited.message,'{شبکه‌ها}');
  await call('PUT','settings',{social:{telegram:'fixture_pb_14'}});
  const required_role = 'only:og,vip';
  await call('PUT','commands/builtins/social_telegram',{required_role,cooldown_sec:0});
  const saved = (await call('GET','commands/builtins')).items;
  assert.equal(saved.find(b=>b.key==='social_telegram').required_role,required_role);
  assert.ok(saved.every(b=>/[آ-ی]/.test([b.name,...b.aliases].join(' '))));
  assert.deepEqual(await send('!تلگرام',['subscriber']),[]);
  assert.match((await send('!تلگرام',[{type:'og'}]))[0],/https:\/\/t.me\/fixture_pb_14/);
  assert.match((await send('!telegram',['vip']))[0],/https:\/\/t.me\/fixture_pb_14/);
  await call('PUT','settings',{social:{telegram:''}});
  assert.deepEqual(await send('!تلگرام',['vip']),[]);
});
