const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-commands-rates-'));
process.env.DB_PATH = path.join(dir, 'test.db');

// URL-aware fetch mock: Kick chat API, NerkhAra, tgju, Open-Meteo and
// wttr.in each get their own fixture. `mode` flips sources off to test
// the fallback chain.
let mode = 'all';
const calls = [];
const nerkharaItems = [
  { id: 'usd', unit: 'IRT', price: 292100, change_pct: 0.02 },
  { id: 'eur', unit: 'IRT', price: 317811, change_pct: 0.19 },
  { id: 'usdt', unit: 'IRT', price: 298634, change_pct: 0.55 },
  { id: 'btc', unit: 'USDT', price: 47604.55, price_irt: 14214921190.5, change_pct: -6.304 },
  { id: 'eth', unit: 'USDT', price: 1472.49, price_irt: 439212380.25, change_pct: -2.188 },
  { id: 'coin-emami', unit: 'IRT', price: 262660000, change_pct: -0.8 },
  { id: 'gold-18k', unit: 'IRT', price: 26241533, change_pct: -0.32 },
];
const tgjuPayload = {
  current: {
    price_dollar_rl: { p: '2,910,000' },
    price_eur: { p: '3,189,600' },
    sekee: { p: '2,633,200,000' },
    sekeb: { p: '2,581,900,000' },
    geram18: { p: '263,392,000' },
  },
};
const geoPayload = {
  results: [{ name: 'تهران', country: 'ایران', latitude: 35.69439, longitude: 51.42151 }],
};
const forecastPayload = {
  current: { temperature_2m: 4.2, relative_humidity_2m: 34, wind_speed_10m: 11, weather_code: 45 },
};
const wttrPayload = {
  current_condition: [{
    temp_C: '5', FeelsLikeC: '1', humidity: '40', windspeedKmph: '9',
    weatherDesc: [{ value: 'Smog' }],
  }],
  nearest_area: [{ areaName: [{ value: 'Tehran' }], country: [{ value: 'Iran' }] }],
};

globalThis.fetch = async (url, opts = {}) => {
  const u = String(url);
  if (u.includes('/public/v1/chat')) {
    calls.push({ url: u, auth: opts.headers?.Authorization, body: opts.body ? JSON.parse(opts.body) : null });
    return { ok: true, status: 200, json: async () => ({ data: { message_id: `rate-${calls.length}` } }) };
  }
  if (u.includes('nerkhara.com')) {
    if (mode === 'no-nerkhara' || mode === 'none') return { ok: false, status: 500, json: async () => ({}) };
    return { ok: true, status: 200, json: async () => ({ items: nerkharaItems }) };
  }
  if (u.includes('tgju.org')) {
    if (mode === 'none') return { ok: false, status: 500, json: async () => ({}) };
    return { ok: true, status: 200, json: async () => tgjuPayload };
  }
  if (u.includes('geocoding-api.open-meteo.com')) {
    if (mode === 'no-openmeteo' || mode === 'none') return { ok: false, status: 500, json: async () => ({}) };
    return { ok: true, status: 200, json: async () => geoPayload };
  }
  if (u.includes('api.open-meteo.com')) {
    if (mode === 'no-openmeteo' || mode === 'none') return { ok: false, status: 500, json: async () => ({}) };
    return { ok: true, status: 200, json: async () => forecastPayload };
  }
  if (u.includes('wttr.in')) {
    if (mode === 'none') return { ok: false, status: 500, json: async () => ({}) };
    return { ok: true, status: 200, json: async () => wttrPayload };
  }
  throw new Error(`unexpected fetch: ${u}`);
};

const db = require('./db');
const bot = require('./bot');
const rates = require('./rates');
const weather = require('./weather');
const stream = require('./stream');
const now = Date.now();
db.prepare('INSERT INTO channels (id, slug, username, created_at) VALUES (?, ?, ?, ?)').run(501, 'demo', 'demo', now);
db.prepare('INSERT INTO bot_account (id, kick_user_id, username, access_token, token_expires_at, updated_at) VALUES (1, ?, ?, ?, ?, ?)')
  .run(900, 'PatoghKickBot', 'bot-token', now + 3600e3, now);
stream.setState(501, { is_live: true, started_at: now, title: 'Live title', category_name: 'Game', viewers: 42 });

test('rates: NerkhAra primary answers fiat, tether and crypto in Toman', async () => {
  mode = 'all';
  rates.clearCacheForTest();
  assert.equal(await rates.replyRate('usd'), 'دلار: 292,100 تومان (▲0.02٪)');
  assert.equal(await rates.replyRate('eur'), 'یورو: 317,811 تومان (▲0.19٪)');
  assert.equal(await rates.replyRate('usdt'), 'تتر: 298,634 تومان (▲0.55٪)');
  assert.equal(await rates.replyRate('btc'), 'بیت‌کوین: 14,214,921,191 تومان (▼6.3٪) (47,604.55 دلار)');
  assert.equal(await rates.replyRate('eth'), 'اتریوم: 439,212,380 تومان (▼2.19٪) (1,472.49 دلار)');
  assert.equal(await rates.replyRate('gold'), 'طلای ۱۸ عیار: 26,241,533 تومان/گرم (▼0.32٪)');
  assert.match(await rates.replyRate('coin'), /سکه امامی: 262,660,000 تومان/);
  assert.match(await rates.replyRate('fx'), /دلار: 292,100 تومان.*یورو: 317,811 تومان.*سکه امامی: 262,660,000 تومان/);
});

test('rates: tgju fallback answers fiat when NerkhAra is down, crypto fails honestly', async () => {
  mode = 'no-nerkhara';
  rates.clearCacheForTest();
  assert.equal(await rates.replyRate('usd'), 'دلار: 291,000 تومان');
  assert.equal(await rates.replyRate('eur'), 'یورو: 318,960 تومان');
  assert.match(await rates.replyRate('coin'), /سکه امامی: 263,320,000 تومان/);
  assert.equal(await rates.replyRate('btc'), 'نرخ بیت‌کوین فعلاً در دسترس نیست');
});

test('rates: both sources down gives the honest error line', async () => {
  mode = 'none';
  rates.clearCacheForTest();
  assert.equal(await rates.replyRate('usd'), 'دریافت نرخ لحظه‌ای فعلاً ممکن نشد؛ کمی بعد دوباره تلاش کنید.');
});

test('weather: Open-Meteo primary, wttr.in fallback, honest error when both fail', async () => {
  mode = 'all';
  weather.clearCacheForTest();
  assert.equal(await weather.replyWeather('تهران'), 'آب‌وهوای تهران: مه‌آلود · دما 4°C · رطوبت 34% · باد 11 km/h');
  mode = 'no-openmeteo';
  weather.clearCacheForTest();
  assert.equal(await weather.replyWeather('تهران'), 'آب‌وهوای Tehran: مه‌آلود و دودی · دما 5°C · رطوبت 40% · باد 9 km/h');
  mode = 'none';
  weather.clearCacheForTest();
  assert.equal(await weather.replyWeather('تهران'), 'دریافت وضعیت آب‌وهوا فعلاً ممکن نشد؛ کمی بعد دوباره تلاش کنید.');
});

test('chat dispatch: !دلار !تتر !بیت‌کوین !هوا answer from live sources via the bot', async () => {
  mode = 'all';
  rates.clearCacheForTest();
  weather.clearCacheForTest();
  calls.length = 0;
  const viewer = { id: 502, username: 'viewer' };
  await bot.runCommand(501, viewer, '!دلار');
  await bot.runCommand(501, viewer, '!تتر');
  await bot.runCommand(501, viewer, '!بیت‌کوین');
  await bot.runCommand(501, viewer, '!هوا تهران');
  await bot.runCommand(501, viewer, '!ارز');
  const replies = calls.map((call) => call.body.content);
  assert.equal(replies[0], 'دلار: 292,100 تومان (▲0.02٪)');
  assert.equal(replies[1], 'تتر: 298,634 تومان (▲0.55٪)');
  assert.match(replies[2], /^بیت‌کوین: 14,214,921,191 تومان/);
  assert.match(replies[3], /^آب‌وهوای تهران: مه‌آلود · دما 4°C/);
  assert.match(replies[4], /دلار: 292,100 تومان/);
  assert.ok(calls.every((call) => call.auth === 'Bearer bot-token'));
});

test('chat dispatch: new rate/fun commands appear in !راهنما', async () => {
  mode = 'all';
  calls.length = 0;
  await bot.runCommand(501, { id: 502, username: 'viewer' }, '!راهنما');
  const guide = calls[0].body.content;
  for (const name of ['!تتر', '!بیت‌کوین', '!اتریوم', '!جوک', '!معما', '!جواب', '!تریویا', '!دوئل', '!سنگ', '!تاس', '!شرط', '!کاربر']) {
    assert.ok(guide.includes(name), `guide must list ${name}`);
  }
});
