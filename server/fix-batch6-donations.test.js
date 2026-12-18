const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { EventEmitter } = require('node:events');

// Batch 6B: donation list fixes. All donors/handles/amounts are fictional.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-batch6-don-'));
process.env.DB_PATH = path.join(dir, 'test.db');

const db = require('./db');
const donofa = require('./donofa');
const monitor = require('./monitor');
const overlay = require('./overlay');
const { createDonofaWs } = require('./donofa-ws');

const wsCalls = [];
donofa._setWsClient({
  connect: (id, key) => wsCalls.push(['connect', id, key]),
  disconnect: (id) => wsCalls.push(['disconnect', id]),
  status: () => 'disconnected',
  isConnected: () => false,
});

const now = Date.now();
const insert = db.prepare('INSERT INTO channels (id, slug, username, access_token, token_expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)');
const mk = (id, slug) => insert.run(id, slug, slug, `token-${id}`, now + 3600e3, now);
const countOf = (id) => db.prepare('SELECT COUNT(*) AS n FROM donations WHERE channel_id = ?').get(id).n;
const rowsOf = (id) => db.prepare('SELECT * FROM donations WHERE channel_id = ? ORDER BY created_at DESC, id DESC').all(id);
const res = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body, text: async () => (typeof body === 'string' ? body : JSON.stringify(body)) });

// ---------- (5)(7)(10) shape hardening, dedupe, timestamps ----------

test('شکل‌های مختلف دونیت خوانده می‌شوند؛ زباله ذخیره نمی‌شود', async () => {
  mk(6101, 'shapechan');
  donofa.saveKey(6101, 'key-shape');
  // donorName/createdAt/currency/status/goalId (public-page shape)
  let r = donofa.ingest(6101, { id: 11, donorName: 'FanOne', amount: '۱۲٬۵۰۰', message: 'hi', currency: 'IRT', status: 'paid', isVisible: true, goalId: 77, createdAt: '2026-12-01T10:00:00.000Z' }, false);
  assert.equal(r.inserted, true);
  // nested wrapper + epoch seconds
  r = donofa.ingest(6101, { donate: { id: 'n2', donor: { name: 'FanTwo' }, price: '20,000', timestamp: 1765000000 } }, false);
  assert.equal(r.inserted, true);
  // garbage rows are skipped, never stored as 0-amount «ناشناس»
  for (const bad of [
    { id: 'b1', amount: 0 },
    { id: 'b2', name: 'X', amount: -500 },
    { id: 'b3', name: 'X', amount: 5000, status: 'pending' },
    { id: 'b4', name: 'X', amount: 5000, isVisible: false },
    { id: 'b5', name: 'X', amount: 5000, currency: 'XYZ' },
    { id: 'b6', name: 'X', amount: 'abc' },
    null, undefined, 'junk',
  ]) {
    assert.equal(donofa.ingest(6101, bad, false).skipped, true, JSON.stringify(bad));
  }
  // Known foreign currency is no longer dropped: it converts at the
  // fresh rate and stores original + Toman equivalent (never raw).
  const rates = require('./rates');
  const realRates = rates.fetchRateItems;
  rates.fetchRateItems = async () => ({ items: { usd: { toman: 100000, updated: Date.now() } }, at: Date.now(), source: 'fixture.invalid' });
  try {
    const fxr = await donofa.ingest(6101, { id: 'fx1', name: 'FxFan', amount: '2.50', currency: 'USD', message: 'hi' }, false);
    assert.equal(fxr.inserted, true);
    assert.equal(fxr.amount, 250000);
  } finally { rates.fetchRateItems = realRates; }
  const rows = rowsOf(6101);
  assert.equal(rows.length, 3);
  const fxRow = rows.find((x) => x.external_id === 'fx1');
  assert.equal(fxRow.currency, 'USD');
  assert.equal(fxRow.original_amount, '2.50');
  assert.equal(fxRow.amount, 250000);
  assert.equal(fxRow.rate_toman, 100000);
  const first = rows.find((x) => x.external_id === '11');
  assert.equal(first.amount, 12500);
  assert.equal(first.goal_id, '77');
  assert.equal(first.created_at, Date.parse('2026-12-01T10:00:00.000Z'));
  const second = rows.find((x) => x.external_id === 'n2');
  assert.equal(second.amount, 20000);
  assert.equal(second.created_at, 1765000000000);
});

test('تاریخ ساده به وقت تهران خوانده می‌شود و epoch میلی‌ثانیه درست است', () => {
  // 2026-12-01 12:00 Tehran = 08:30 UTC (UTC+03:30, no DST).
  assert.equal(donofa.parseDonationTime('2026-12-01 12:00:00'), Date.UTC(2026, 11, 1, 8, 30, 0));
  assert.equal(donofa.parseDonationTime('2026-12-01T12:00:00'), Date.UTC(2026, 11, 1, 8, 30, 0));
  assert.equal(donofa.parseDonationTime(1765000000000), 1765000000000);
  assert.equal(donofa.parseDonationTime('1765000000'), 1765000000000);
  assert.equal(donofa.parseDonationTime('not-a-date'), null);
  assert.equal(donofa.parseDonationTime(123), null);
  assert.equal(donofa.parseAmount('۱٬۲۳۴٬۵۶۷ تومان'), 1234567);
});

test('بدون شناسه و تاریخ، کلید تکراری پایدار است و هر پول دوباره درج نمی‌شود', () => {
  mk(6102, 'hashchan');
  donofa.saveKey(6102, 'key-hash');
  const payload = { name: 'RepeatFan', amount: 9000, message: 'same' };
  assert.equal(donofa.ingest(6102, payload, false).inserted, true);
  assert.equal(donofa.ingest(6102, payload, false).duplicate, true);
  assert.equal(donofa.ingest(6102, { ...payload }, false).duplicate, true);
  assert.equal(countOf(6102), 1);
  // Same donor, different amount = a different donation.
  assert.equal(donofa.ingest(6102, { ...payload, amount: 9100 }, false).inserted, true);
  assert.equal(countOf(6102), 2);
});

test('اصلاح مبلغ/پیام با همان شناسه ردیف را به‌روز می‌کند، نه اینکه بلعیده شود', () => {
  const before = countOf(6101);
  const r = donofa.ingest(6101, { id: 11, donorName: 'FanOne', amount: 15000, message: 'corrected', currency: 'IRT', status: 'paid', createdAt: '2026-12-01T10:00:00.000Z' }, false);
  assert.equal(r.updated, true);
  assert.equal(countOf(6101), before);
  const row = rowsOf(6101).find((x) => x.external_id === '11');
  assert.equal(row.amount, 15000);
  assert.equal(row.message, 'corrected');
  assert.equal(row.goal_id, '77', 'goal_id survives an update that omits it');
});

// ---------- (4) verifyKey ----------

test('verifyKey: کلید معتبر بدون هدف ذخیره‌پذیر است، 403 یعنی محدودیت پلن', async () => {
  const realFetch = globalThis.fetch;
  const seen = [];
  try {
    globalThis.fetch = async (url) => { seen.push(String(url)); return res(404, {}); };
    const noGoal = await donofa.verifyKey('valid-no-goal');
    assert.equal(noGoal.ok, true);
    assert.match(noGoal.warning, /هدفی/);
    assert.ok(seen.every((u) => u.includes('/donates/last')), 'probe must not require a goal');

    globalThis.fetch = async () => res(403, {});
    await assert.rejects(donofa.verifyKey('plan-key'), (e) => /پلن/.test(e.message) && !/معتبر نیست/.test(e.message));

    globalThis.fetch = async () => res(401, {});
    await assert.rejects(donofa.verifyKey('bad-key'), (e) => /معتبر نیست/.test(e.message));
  } finally { globalThis.fetch = realFetch; }
});

test('فالبک هاست روی 403/5xx هم انجام می‌شود، نه فقط قطع اتصال', async () => {
  const realFetch = globalThis.fetch;
  const hosts = [];
  try {
    globalThis.fetch = async (url) => {
      hosts.push(String(url).split('/')[2]);
      return String(url).includes('api.donofa.com') ? res(503, {}) : res(200, { donates: [] });
    };
    assert.equal((await donofa.verifyKey('host-key')).ok, true);
    assert.deepEqual(hosts, ['api.donofa.com', 'api.donofa.ir']);
  } finally { globalThis.fetch = realFetch; }
});

// ---------- (2) backfill ----------

test('بک‌فیل همه صفحه‌ها را می‌خواند، goal_id را نگه می‌دارد و تکراری نمی‌سازد', async () => {
  mk(6103, 'backfillchan');
  donofa.saveKey(6103, 'key-backfill');
  const realFetch = globalThis.fetch;
  const pages = {
    1: { data: [
      { id: 'bf1', donorName: 'BackA', amount: 1000, goalId: 5, createdAt: '2026-11-01T00:00:00Z' },
      { id: 'bf2', donorName: 'BackB', amount: 2000, goalId: 5, createdAt: '2026-11-02T00:00:00Z' },
    ], meta: { current_page: 1, last_page: 2 } },
    2: { data: [
      { id: 'bf3', donorName: 'BackC', amount: 3000, goalId: 6, createdAt: '2026-11-03T00:00:00Z' },
    ], meta: { current_page: 2, last_page: 2 } },
  };
  try {
    globalThis.fetch = async (url) => {
      const u = String(url);
      if (u.includes('/goals/default')) return res(200, { goal: { id: 6, title: 'هدف', total: 100000, progress: 6000 } });
      if (u.includes('/donates/last')) return res(200, { donates: [] });
      const page = Number(new URL(u).searchParams.get('page') || 1);
      return res(200, pages[page] || { data: [] });
    };
    await donofa.sync(6103);
    assert.equal(countOf(6103), 3);
    assert.deepEqual(rowsOf(6103).map((r) => r.goal_id), ['6', '5', '5']);
    const g = donofa.goalFor(6103);
    assert.equal(g.current, 6000);
    assert.equal(g.donations_total_local, 6000);
    assert.equal(g.scope_mismatch, false);
    assert.ok(donofa.statusOf(6103).last_backfill_at > 0);
    // Daily gate: an immediate second sync does not re-page.
    let donatesCalls = 0;
    const prev = globalThis.fetch;
    globalThis.fetch = async (url, opts) => {
      if (String(url).includes('/donates?')) donatesCalls += 1;
      return prev(url, opts);
    };
    await donofa.sync(6103);
    assert.equal(donatesCalls, 0);
    assert.equal(countOf(6103), 3);
  } finally { globalThis.fetch = realFetch; }
});

test('بک‌فیل با شکل آرایه‌ای و endpoint بی‌صفحه‌بندی هم متوقف می‌شود', async () => {
  mk(6104, 'arraychan');
  donofa.saveKey(6104, 'key-array');
  const realFetch = globalThis.fetch;
  try {
    // Same page forever (page param ignored): repeated ids stop the loop.
    globalThis.fetch = async () => res(200, [{ id: 'a1', name: 'ArrFan', amount: 4000 }]);
    const out = await donofa.backfill(6104, { force: true });
    assert.equal(out.inserted, 1);
    assert.ok(out.pages <= 2);
    assert.equal(countOf(6104), 1);
  } finally { globalThis.fetch = realFetch; }
});

// ---------- (5)(8) goal guard + per-path errors ----------

test('هدف خالی/ناقص هدف خوب قبلی را با ۰/۰ بازنویسی نمی‌کند و خطاها جدا هستند', async () => {
  mk(6105, 'goalchan');
  donofa.saveKey(6105, 'key-goal');
  const realFetch = globalThis.fetch;
  try {
    globalThis.fetch = async (url) => (String(url).includes('/goals/default')
      ? res(200, { goal: { title: 'هدف واقعی', total: 500000, progress: 125000 } })
      : res(200, { donates: [] }));
    await donofa.sync(6105);
    assert.equal(donofa.goalFor(6105).current, 125000);

    globalThis.fetch = async (url) => (String(url).includes('/goals/default')
      ? res(200, {})
      : res(500, {}));
    await donofa.sync(6105, { forceBackfill: true });
    const g = donofa.goalFor(6105);
    assert.equal(g.target, 500000, 'partial payload must not overwrite');
    assert.equal(g.current, 125000);
    const st = donofa.statusOf(6105);
    assert.match(st.errors.goal, /ناقص/);
    assert.ok(st.errors.list, 'list error is its own field');

    // A top success must not clear goal/list errors.
    globalThis.fetch = async (url) => (String(url).includes('/donates/top')
      ? res(200, [{ donorName: 'TopFan', amount: 7000 }])
      : res(500, {}));
    const topList = await donofa.top(6105);
    assert.deepEqual(topList, [{ name: 'TopFan', amount: 7000 }]);
    const st2 = donofa.statusOf(6105);
    assert.equal(st2.errors.top, null);
    assert.ok(st2.errors.goal && st2.errors.list, 'other path errors survive');
    assert.ok(st2.goal_fetched_at > 0);
  } finally { globalThis.fetch = realFetch; }
});

// ---------- (6) key lifecycle ----------

test('تعویض کلید کش و سوکت را عوض می‌کند؛ حذف کلید ردیف‌ها را پاک می‌کند', async () => {
  mk(6106, 'lifechan');
  donofa.saveKey(6106, 'key-old');
  donofa.ingest(6106, { id: 'life1', name: 'LifeFan', amount: 8000 }, false);
  const realFetch = globalThis.fetch;
  try {
    globalThis.fetch = async (url) => (String(url).includes('/goals/default')
      ? res(200, { goal: { title: 'هدف قدیم', total: 1000, progress: 8000 } })
      : res(200, { donates: [] }));
    await donofa.sync(6106);
    assert.equal(donofa.goalFor(6106).title, 'هدف قدیم');
  } finally { globalThis.fetch = realFetch; }

  wsCalls.length = 0;
  donofa.saveKey(6106, 'key-new');
  assert.deepEqual(wsCalls, [['disconnect', 6106], ['connect', 6106, 'key-new']]);
  const g = donofa.goalFor(6106);
  assert.notEqual(g.title, 'هدف قدیم', 'old account goal must not linger');
  assert.equal(g.source, 'donofa_pending');
  assert.equal(db.prepare('SELECT last_backfill_at FROM donofa_keys WHERE channel_id = ?').get(6106).last_backfill_at, 0);

  donofa.deleteKey(6106);
  assert.equal(donofa.hasKey(6106), false);
  assert.equal(countOf(6106), 0, 'delete purges donation rows');
  assert.equal(donofa.goalFor(6106).source, 'unconfigured');
  assert.equal(donofa.statusOf(6106).status, 'unconfigured');
});

// ---------- (1) public-page fallback ----------

const PUBLIC_HTML = `<!doctype html><html><body><script>self.__next_f.push([1,"{\\"goals\\":[{\\"id\\":42,\\"title\\":\\"هدف عمومی\\",\\"targetAmount\\":900000,\\"currentAmount\\":300000}],\\"donates\\":[{\\"id\\":901,\\"donorName\\":\\"PubFanA\\",\\"message\\":\\"موفق باشی\\",\\"currency\\":\\"IRT\\",\\"amount\\":50000,\\"createdAt\\":\\"2026-12-10T12:00:00.000Z\\",\\"status\\":\\"paid\\",\\"goalId\\":42,\\"isVisible\\":true},{\\"id\\":902,\\"donorName\\":\\"HiddenFan\\",\\"message\\":\\"\\",\\"currency\\":\\"IRT\\",\\"amount\\":99999,\\"createdAt\\":\\"2026-12-10T13:00:00.000Z\\",\\"status\\":\\"paid\\",\\"goalId\\":42,\\"isVisible\\":false},{\\"id\\":903,\\"donorName\\":\\"PendingFan\\",\\"message\\":\\"\\",\\"currency\\":\\"IRT\\",\\"amount\\":88888,\\"createdAt\\":\\"2026-12-10T14:00:00.000Z\\",\\"status\\":\\"pending\\",\\"goalId\\":42,\\"isVisible\\":true},{\\"id\\":904,\\"donorName\\":\\"PubFanB\\",\\"message\\":\\"\\",\\"currency\\":\\"IRT\\",\\"amount\\":25000,\\"createdAt\\":\\"2026-12-09T12:00:00.000Z\\",\\"status\\":\\"paid\\",\\"goalId\\":42,\\"isVisible\\":true}]}"])</script></body></html>`;

test('پارسر صفحه عمومی: هدف و دونیت‌های پرداخت‌شده و قابل‌مشاهده', () => {
  const parsed = donofa.parsePublicPage(PUBLIC_HTML);
  assert.equal(parsed.goal.target, 900000);
  assert.equal(parsed.goal.current, 300000);
  assert.equal(parsed.goal.title, 'هدف عمومی');
  assert.deepEqual(parsed.donations.map((d) => d.donor), ['PubFanA', 'PubFanB']);
  assert.equal(parsed.donations[0].amount, 50000);
  assert.equal(donofa.parsePublicPage('<html>no data</html>'), null);
});

test('فالبک عمومی کش می‌شود، برچسب دارد و هرگز وارد جدول دونیت نمی‌شود', async () => {
  mk(6107, 'publicchan');
  donofa._clearPublicCache();
  const realFetch = globalThis.fetch;
  let calls = 0;
  try {
    globalThis.fetch = async (url) => {
      calls += 1;
      assert.equal(String(url), 'https://donofa.ir/publicchan');
      return res(200, PUBLIC_HTML);
    };
    const pub = await donofa.publicDonations(6107);
    assert.equal(pub.source, 'public');
    assert.match(pub.label, /صفحه عمومی دونوفا/);
    assert.equal(pub.donations.length, 2);
    assert.equal(countOf(6107), 0, 'public slice is never ingested');
    const again = await donofa.publicDonations(6107);
    assert.equal(calls, 1, 'cached for at least 5 minutes');
    assert.equal(again.goal.current, 300000);
    const g = donofa.goalFor(6107);
    assert.equal(g.source, 'public');
    assert.equal(g.current, 300000);
    assert.equal(donofa.statusOf(6107).public.available, true);

    // Stale-on-error: a failing refresh keeps the last snapshot, marked.
    globalThis.fetch = async () => res(500, 'err');
    const stale = await donofa.publicDonations(6107, { force: true });
    assert.equal(stale.stale, true);
    assert.equal(stale.goal.current, 300000);
  } finally { globalThis.fetch = realFetch; }
});

test('صفحه عمومی ناموجود یعنی حالت ساده بدون کلید', async () => {
  mk(6108, 'nopublicchan');
  const realFetch = globalThis.fetch;
  try {
    globalThis.fetch = async () => res(404, 'not found');
    assert.equal(await donofa.publicDonations(6108), null);
    assert.equal(donofa.goalFor(6108).source, 'unconfigured');
    assert.equal(donofa.statusOf(6108).status, 'unconfigured');
  } finally { globalThis.fetch = realFetch; }
});

// ---------- (3) WS liveness ----------

class FakeSocket extends EventEmitter {
  constructor(url) { super(); this.url = url; this.sent = []; FakeSocket.instances.push(this); }
  send(data) { this.sent.push(String(data)); }
  terminate() { this.emit('close'); }
}
FakeSocket.instances = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const subOk = (ws, key) => ws.emit('message', JSON.stringify({ event: 'pusher:subscription_succeeded', channel: `user.${key}`, data: '{}' }));

test('pusher:error وضعیت و اتصال دوباره می‌سازد، نه سکوت', async () => {
  FakeSocket.instances = [];
  const statuses = [];
  const client = createDonofaWs({
    wsUrl: 'wss://example.invalid/app/x', WebSocketImpl: FakeSocket,
    reconnectBaseMs: 10, reconnectMaxMs: 20, log: () => {},
    onStatus: (ch, s, e) => statuses.push([s, e]),
  });
  client.connect(1, 'key-err');
  const ws = FakeSocket.instances[0];
  ws.emit('open');
  assert.equal(client.isConnected(1), false);
  ws.emit('message', JSON.stringify({ event: 'pusher:error', data: { message: 'bad channel' } }));
  assert.equal(client.status(1), 'reconnecting');
  assert.ok(statuses.some(([s, e]) => s === 'reconnecting' && /bad channel/.test(e || '')));
  await sleep(50);
  assert.equal(FakeSocket.instances.length, 2, 'reconnects after pusher:error');
  client.disconnect(1);
});

test('بی‌حرکتی سوکت بعد از مهلت، اتصال دوباره می‌سازد', async () => {
  FakeSocket.instances = [];
  const client = createDonofaWs({
    wsUrl: 'wss://example.invalid/app/x', WebSocketImpl: FakeSocket,
    reconnectBaseMs: 10, reconnectMaxMs: 20, activityTimeoutMs: 40, log: () => {},
  });
  client.connect(2, 'key-idle');
  const ws = FakeSocket.instances[0];
  ws.emit('open');
  subOk(ws, 'key-idle');
  assert.equal(client.isConnected(2), true);
  await sleep(120);
  assert.ok(FakeSocket.instances.length >= 2, 'dead-but-open socket is torn down');
  client.disconnect(2);
});

test('تعویض کلید روی سوکت زنده، سابسکرایب حساب قبلی را می‌کشد', () => {
  FakeSocket.instances = [];
  const client = createDonofaWs({
    wsUrl: 'wss://example.invalid/app/x', WebSocketImpl: FakeSocket,
    reconnectBaseMs: 10, reconnectMaxMs: 20, log: () => {},
  });
  client.connect(3, 'key-one');
  const first = FakeSocket.instances[0];
  first.emit('open');
  subOk(first, 'key-one');
  client.connect(3, 'key-two');
  assert.equal(FakeSocket.instances.length, 2);
  const second = FakeSocket.instances[1];
  second.emit('open');
  const sub = JSON.parse(second.sent[0]);
  assert.equal(sub.data.channel, 'user.key-two');
  client.disconnect(3);
});

// ---------- (1)(9) routes: no-key counters, public label, moderator view ----------

test('داشبورد/کاکپیت: بدون کلید شمارنده‌ها جمع برش عمومی برچسب‌دار است؛ مادریتور دونیت را می‌بیند', async () => {
  const express = require('express');
  const session = require('./session');
  const routes = require('./routes');
  mk(6109, 'publicchan2');
  mk(6110, 'keychan2');
  donofa.saveKey(6110, 'key-mod-view');
  donofa.ingest(6110, { id: 'mv1', name: 'ModViewFan', amount: 12345, created_at: '2026-12-05T00:00:00Z' }, false);
  const ownerPub = session.createSession(6109);
  db.prepare("INSERT INTO moderators(channel_id,kick_user_id,username,added_at) VALUES(?,?,'fixture_access',0)").run(6110,777001);
  const modKey = session.createSession(6110, 'moderator', 777001);
  const app = express();
  app.use(express.json());
  app.use('/api', routes.api);
  app.use((err, req, res2, next) => res2.status(err.httpStatus || err.status || 500).json({ message: err.message }));
  const server = http.createServer(app);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const realFetch = globalThis.fetch;
  const get = async (pathname, token) => {
    const r = await realFetch(`http://127.0.0.1:${server.address().port}${pathname}`, {
      headers: { Cookie: `pb_session=${encodeURIComponent(token)}` },
    });
    return { status: r.status, json: await r.json() };
  };
  try {
    // Only the public-page fetch is stubbed; local API calls use realFetch.
    globalThis.fetch = async (url, opts) => (String(url).startsWith('https://donofa.ir/')
      ? res(200, PUBLIC_HTML)
      : realFetch(url, opts));
    const dash = await get('/api/dashboard', ownerPub);
    assert.equal(dash.status, 200);
    // Batch 7: counters = sums of the labeled public latest slice
    // (PubFanA 50000 + PubFanB 25000), source-tagged, never an all-time total.
    assert.equal(dash.json.counters.donations_count, 2);
    assert.equal(dash.json.counters.donations_total, 75000);
    assert.equal(dash.json.counters.donations_source, 'public');
    assert.equal(dash.json.donations_source, 'public');
    assert.match(dash.json.donofa_public.label, /صفحه عمومی دونوفا/);
    assert.equal(dash.json.donations[0].donor, 'PubFanA');
    assert.equal(dash.json.goal.source, 'public');
    assert.equal(countOf(6109), 0);

    const cockpit = await get('/api/cockpit', ownerPub);
    assert.equal(cockpit.json.donations_source, 'public');
    assert.equal(cockpit.json.counters.donations_total, 75000);

    // Moderator visibility decision: full donation view, key stays hidden.
    const modDash = await get('/api/dashboard', modKey);
    assert.equal(modDash.status, 200);
    assert.equal(modDash.json.donations.length, 1);
    assert.equal(modDash.json.donations[0].donor, 'ModViewFan');
    assert.equal(modDash.json.counters.donations_total, 12345);
    assert.ok(!JSON.stringify(modDash.json).includes('key-mod-view'));
  } finally {
    globalThis.fetch = realFetch;
    await new Promise((r) => server.close(r));
  }
});

test('مانیتور و اورلی حالت بدون کلید را صریح می‌گویند', async () => {
  mk(6111, 'dockchan');
  const realFetch = globalThis.fetch;
  try {
    globalThis.fetch = async () => res(404, 'nope');
    const token = monitor.rotate(6111);
    const data = await monitor.data(token);
    assert.equal(data.donofa_status.configured, false);
    assert.equal(data.donofa_status.status, 'unconfigured');
    assert.equal(data.donations_source, 'unconfigured');
    assert.equal(data.goal.source, 'unconfigured');
    assert.equal(data.last_donation, null);

    const otoken = overlay.rotate(6111);
    const odata = await overlay.data(otoken, null, null);
    assert.deepEqual(odata.donofa_status, { configured: false, status: 'unconfigured' });
  } finally { globalThis.fetch = realFetch; }
});

// ---------- UI honesty (static) ----------

test('رابط‌ها حالت بدون کلید، برچسب عمومی، تاریخ و تومان را نشان می‌دهند', () => {
  const read = (rel) => fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');
  const dash = read('public/js/dashboard.js');
  const cockpit = read('public/js/cockpit.js');
  const tg = read('public/js/cockpit-tg.js');
  const mon = read('public/js/monitor.js');
  const ovl = read('public/js/overlay.js');
  const conn = read('public/js/connections.js');
  for (const src of [dash, cockpit, tg, mon]) {
    assert.match(src, /کلید دونوفا ثبت نشده/);
    assert.match(src, /صفحه عمومی دونوفا/);
  }
  assert.match(dash, /ago\(x\.created_at\)/);
  assert.match(cockpit, /ago\(at\)/);
  assert.match(ovl, /تومان/);
  assert.match(ovl, /کلید دونوفا ثبت نشده/);
  assert.match(conn, /لیست دونیت‌های ثبت‌شده و هدف ذخیره‌شده هم پاک می‌شوند/);
  const botSrc = read('server/bot.js');
  assert.match(botSrc, /کلید دونوفا برای این کانال ثبت نشده، پس پیشرفت هدف دونیت در دسترس نیست/);
  assert.match(botSrc, /از صفحه عمومی دونوفا/);
  // Asset versions bumped for every changed asset.
  assert.match(read('public/dashboard.html'), /dashboard\.js\?v=27/);
  assert.match(read('public/dashboard.html'), /app\.css\?v=29/);
  assert.match(read('public/cockpit.html'), /cockpit\.js\?v=19/);
  assert.match(read('public/monitor.html'), /monitor\.js\?v=11/);
  assert.match(read('public/overlay.html'), /overlay\.js\?v=8/);
  assert.match(read('public/connections.html'), /connections\.js\?v=14/);
  assert.match(read('public/cockpit-tg.html'), /cockpit-tg\.js\?v=16/);
  // Polish: monitor dock says «کلید دونوفا ثبت نشده» once (donation-area
  // note), not in the goal line and donation title too.
  assert.equal((mon.match(/کلید دونوفا ثبت نشده/g) || []).length, 1);
  // Monitor link is write-capable — dashboard copy must warn, not claim
  // read-only.
  const dashHtml = read('public/dashboard.html');
  assert.equal(dashHtml.includes('پیوند آن فقط خواندنی است'), false);
  assert.match(dashHtml, /با آن می‌شود جای استریمر پیام داد/);
  // No-key goal remain line wraps tidily instead of squeezing both sides.
  assert.match(read('public/css/app.css'), /\.goal-remain-line\{display:flex;flex-wrap:wrap/);
});
