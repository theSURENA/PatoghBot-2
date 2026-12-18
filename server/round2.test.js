const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-round2-'));
process.env.DB_PATH = path.join(dir, 'test.db');
process.env.TELEGRAM_BOT_TOKEN = 'test-tg-token';
process.env.MODERATOR_OK = '0';

const express = require('express');
const db = require('./db');
const kick = require('./kick');
const session = require('./session');
const donofa = require('./donofa');
const channels = require('./channels');
const knownBots = require('./known-bots');
const liveData = require('./live-data');
const categories = require('./categories');
const rafflesPolls = require('./raffles-polls');
const telegram = require('./telegram');
const reports = require('./reports');
const webhooks = require('./webhooks');
const bot = require('./bot');
const routes = require('./routes');

const C = 8001;
const now = Date.now();
db.prepare('INSERT INTO channels (id, slug, username, access_token, token_expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)')
  .run(C, 'patogh_streamer', 'patogh_streamer', 'tok-owner', now + 3600e3, now);
db.prepare('INSERT INTO bot_account (id, kick_user_id, username, access_token, token_expires_at, updated_at) VALUES (1, ?, ?, ?, ?, ?)')
  .run(9001, 'PATOGHbot', 'tok-bot', now + 3600e3, now);

const ownerCookie = session.createSession(C, 'owner');
const sentMessages = [];
const realKickApi = kick.api;
kick.api = async (pathname, opts = {}) => {
  if (pathname === '/public/v1/chat' && opts.method === 'POST') {
    sentMessages.push(opts.body?.content || '');
    return { data: { message_id: `msg-${sentMessages.length}` } };
  }
  return realKickApi(pathname, opts);
};

donofa.verifyKey = async () => true;
donofa.sync = async (channelId) => {
  db.prepare(`INSERT OR IGNORE INTO donations (channel_id, external_id, donor, amount, message, created_at)
    VALUES (?, ?, ?, ?, ?, ?)`).run(channelId, 'ext-sync-1', 'SinaDon', 250000, 'از دونوفا', Date.now());
};
donofa.top = async () => [{ donor: 'SinaDon', amount: 250000 }];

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

test('ربات‌های شناخته‌شده نشان bot می‌گیرند، سکه/XP نمی‌گیرند و در لیدربورد و چتر برتر نیستند', async () => {
  assert.equal(knownBots.isKnownBotUsername('BotRix'), true);
  assert.equal(knownBots.isKnownBotUsername('KickBot'), true);
  assert.equal(knownBots.isKnownBotUsername('PATOGHbot'), true);

  const vBotRix = bot.toChatView({
    id: 'm1', channel_id: C, sender_id: 501, username: 'BotRix', color: '#fff', badges: '[]',
    content: 'hi', flagged: 0, pinned: 0, deleted: 0, is_command: 0, created_at: now,
  });
  assert.ok(vBotRix.badges.some((b) => b.type === 'bot'));

  // Points/XP are skipped for bots on real chat ingestion, awarded to real viewers when live
  db.prepare('INSERT INTO stream_sessions (channel_id, started_at, ended_at, peak_viewers) VALUES (?, ?, NULL, ?)')
    .run(C, now - 600e3, 120);
  const ch = channels.getChannel(C);
  await webhooks.onChat(ch, {
    message_id: 'w-bot-1',
    sender: { user_id: 501, username: 'BotRix', identity: { badges: [] } },
    content: 'BotRix message',
  });
  await webhooks.onChat(ch, {
    message_id: 'w-user-1',
    sender: { user_id: 601, username: 'RealViewer', identity: { badges: [] } },
    content: 'Viewer message',
  });
  assert.equal(db.prepare('SELECT 1 FROM users WHERE channel_id = ? AND kick_user_id = 501').get(C), undefined);
  const realRow = db.prepare('SELECT points FROM users WHERE channel_id = ? AND kick_user_id = 601').get(C);
  assert.ok(realRow && realRow.points > 0);

  // Commands from known bots are ignored
  const beforeSent = sentMessages.length;
  await bot.runCommand(C, { id: 502, username: 'KickBot', badges: [] }, '!راهنما');
  assert.equal(sentMessages.length, beforeSent);

  // Top chatters excludes bots
  const insMsg = db.prepare('INSERT INTO chat_messages (id, channel_id, sender_id, username, badges, content, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)');
  insMsg.run('c1', C, 501, 'BotRix', '[]', 'spam1', now - 200e3);
  insMsg.run('c2', C, 501, 'BotRix', '[]', 'spam2', now - 150e3);
  insMsg.run('c3', C, 601, 'RealViewer', '[]', 'hello', now - 100e3);
  const rep = reports.reportsOf(C)[0];
  assert.deepEqual(rep.top_chatters.map((x) => x.username), ['RealViewer']);
});

test('دستورهای زنده بازار و آب‌وهوا با fetch شبیه‌سازی‌شده، کش و fallback صادقانه کار می‌کنند', async () => {
  liveData.clearCachesForTest();
  const realFetch = global.fetch;
  let marketCalls = 0;
  global.fetch = async (url) => {
    const u = String(url);
    if (u.includes('call.tgju.org')) {
      marketCalls += 1;
      return {
        ok: true,
        status: 200,
        json: async () => ({
          current: {
            price_dollar_rl: { p: '820,000' },
            price_eur: { p: '890,000' },
            sekee: { p: '720,000,000' },
            geram18: { p: '64,000,000' },
          },
        }),
      };
    }
    if (u.includes('geocoding-api.open-meteo.com')) {
      return { ok: true, json: async () => ({ results: [{ name: 'تهران', latitude: 35.69, longitude: 51.39 }] }) };
    }
    if (u.includes('api.open-meteo.com')) {
      return { ok: true, json: async () => ({ current: { temperature_2m: 22.4, relative_humidity_2m: 34, wind_speed_10m: 12, weather_code: 0 } }) };
    }
    throw new Error(`unexpected fetch: ${u}`);
  };

  try {
    sentMessages.length = 0;
    await bot.runCommand(C, { id: 601, username: 'RealViewer', badges: [] }, '!دلار');
    await bot.runCommand(C, { id: 601, username: 'RealViewer', badges: [] }, '!نرخ‌سکه');
    await bot.runCommand(C, { id: 601, username: 'RealViewer', badges: [] }, '!هوا تهران');
    await bot.runCommand(C, { id: 601, username: 'RealViewer', badges: [] }, '!تاریخ');

    assert.equal(marketCalls, 1, 'market rates must be cached between !دلار and !نرخ‌سکه');
    assert.ok(sentMessages[0].includes('82,000 تومان'));
    assert.ok(sentMessages[1].includes('72,000,000 تومان'));
    assert.ok(sentMessages[2].includes('تهران') && sentMessages[2].includes('22°C'));
    assert.ok(sentMessages[3].includes('تهران'));

    // Upstream failure fallback
    liveData.clearCachesForTest();
    global.fetch = async () => ({ ok: false, status: 503 });
    const failMsg = await liveData.replyCurrency('usd');
    assert.ok(failMsg.includes('در دسترس نیست'));
  } finally {
    global.fetch = realFetch;
  }
});

test('تنظیمات دستورهای داخلی: غیرفعال‌سازی و محدودکردن به ماد', async () => {
  const putRes = await reqJson('PUT', '/api/commands/builtins/joke', { enabled: false, required_role: 'moderator', cooldown_sec: 10 });
  assert.equal(putRes.status, 200);
  assert.equal(putRes.json.item.enabled, false);

  const before = sentMessages.length;
  await bot.runCommand(C, { id: 601, username: 'RealViewer', badges: [] }, '!جوک');
  assert.equal(sentMessages.length, before);

  await reqJson('PUT', '/api/commands/builtins/joke', { enabled: true, required_role: 'all', cooldown_sec: 0 });
});

test('علاقه‌مندی‌های کتگوری و مرتب‌سازی پیشنهادی بر اساس بیشترین استفاده', async () => {
  categories.rememberCategory(C, 18, 'VALORANT', null);
  categories.rememberCategory(C, 18, 'VALORANT', null);
  categories.rememberCategory(C, 15, 'Just Chatting', null);

  const fav1 = await reqJson('POST', '/api/categories/favorite', { id: 15, name: 'Just Chatting' });
  assert.equal(fav1.status, 200);
  assert.equal(fav1.json.favorited, true);

  const d = await categories.defaults(C);
  assert.equal(d.favorites.length, 1);
  assert.equal(d.favorites[0].id, 15);
  assert.equal(d.suggested[0].id, 18, 'most-used category should rank first in suggested');
});

test('قرعه‌کشی (!شرکت) و نظرسنجی (!رای) سرتاسری با جلوگیری از تکرار و انتخاب برنده', async () => {
  const createR = await reqJson('POST', '/api/raffles', { title: 'گیفت ساب', keyword: 'شرکت' });
  assert.equal(createR.status, 200);
  assert.equal(createR.json.item.title, 'گیفت ساب');

  const e1 = rafflesPolls.enterRaffle(C, 601, 'RealViewer');
  const e2 = rafflesPolls.enterRaffle(C, 601, 'RealViewer');
  const e3 = rafflesPolls.enterRaffle(C, 602, 'SecondViewer');
  assert.equal(e1.duplicate, false);
  assert.equal(e2.duplicate, true);
  assert.equal(e3.count, 2);

  const draw = await reqJson('POST', `/api/raffles/${createR.json.item.id}/draw`, {});
  assert.equal(draw.status, 200);
  assert.ok(['RealViewer', 'SecondViewer'].includes(draw.json.item.winner_username));

  const createP = await reqJson('POST', '/api/polls', { question: 'بازی بعدی؟', options: ['VALORANT', 'GTA V'] });
  assert.equal(createP.status, 200);
  await bot.runCommand(C, { id: 601, username: 'RealViewer', badges: [] }, '!رای 2');
  const pollNow = rafflesPolls.activePoll(C);
  assert.equal(pollNow.total_votes, 1);
  assert.equal(pollNow.options[1].votes, 1);

  const closeP = await reqJson('POST', `/api/polls/${createP.json.item.id}/close`, {});
  assert.equal(closeP.status, 200);
  assert.equal(closeP.json.item.status, 'closed');
});

test('تلگرام گروهی + ارسال پیام آزمایشی + همگام‌سازی فوری دونوفا + ویزارد ۴ مرحله‌ای /api/setup', async () => {
  const realFetch = global.fetch;
  const tgOut = [];
  global.fetch = async (url, opts) => {
    const u = String(url);
    if (u.includes('/getMe')) return { ok: true, json: async () => ({ ok: true, result: { username: 'patogh_test_bot' } }) };
    if (u.includes('/sendMessage')) {
      const payload = JSON.parse(opts.body);
      tgOut.push(payload);
      return { ok: true, json: async () => ({ ok: true, result: { message_id: 1 } }) };
    }
    throw new Error(`unexpected tg fetch: ${u}`);
  };

  try {
    const code = telegram.createLinkCode(C);
    await telegram.handle(-100999888, `/start@patogh_test_bot ${code}`);
    assert.equal(telegram.chatOf(C), '-100999888');

    await telegram.handle(-100999888, '/status@patogh_test_bot');
    assert.ok(tgOut.some((m) => m.text.includes('کانال: patogh_streamer')));

    const testRes = await reqJson('POST', '/api/telegram/test', {});
    assert.equal(testRes.status, 200);
    assert.equal(testRes.json.ok, true);

    await reqJson('PUT', '/api/donofa/key', { api_key: 'demo-key-round2' });
    const syncRes = await reqJson('POST', '/api/donofa/sync', {});
    assert.equal(syncRes.status, 200);
    assert.equal(syncRes.json.goal.current, 250000);

    const setupRes = await reqJson('GET', '/api/setup');
    assert.equal(setupRes.status, 200);
    assert.equal(setupRes.json.steps.length, 4);
    assert.ok(setupRes.json.percent >= 75);
  } finally {
    global.fetch = realFetch;
  }
});
