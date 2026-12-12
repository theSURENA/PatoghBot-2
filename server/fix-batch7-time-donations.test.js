const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const vm = require('vm');

// Batch 7 items 1+3: device-local chat/donation time + donation surfaces
// verified end-to-end. All donors/handles/amounts are fictional; Donofa
// is always mocked — no real key, no real API call.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-batch7-'));
process.env.DB_PATH = path.join(dir, 'test.db');

const db = require('./db');
const donofa = require('./donofa');
const monitor = require('./monitor');
const overlay = require('./overlay');
const { parseKickTime } = require('./channels');

donofa._setWsClient({
  connect: () => {},
  disconnect: () => {},
  status: () => 'disconnected',
  isConnected: () => false,
});

const now = Date.now();
const insert = db.prepare('INSERT INTO channels (id, slug, username, access_token, token_expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)');
const mk = (id, slug) => insert.run(id, slug, slug, `token-${id}`, now + 3600e3, now);
const res = (status, body) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => body,
  text: async () => (typeof body === 'string' ? body : JSON.stringify(body)),
});
const read = (rel) => fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');

// ---------- item 1: device-local time ----------

test('parseKickTime: naive Kick time is UTC, offsets and epoch are exact', () => {
  // 17:00 UTC = 20:30 Tehran. A naive string must not be read in the
  // server zone (FRA) — that shifted every chat clock.
  assert.equal(parseKickTime('2026-12-11 17:00:00'), Date.UTC(2026, 11, 11, 17, 0, 0));
  assert.equal(parseKickTime('2026-12-11T17:00:00'), Date.UTC(2026, 11, 11, 17, 0, 0));
  assert.equal(parseKickTime('2026-12-11T17:00:00+00:00'), Date.UTC(2026, 11, 11, 17, 0, 0));
  assert.equal(parseKickTime('2026-12-11T20:30:00+03:30'), Date.UTC(2026, 11, 11, 17, 0, 0));
  assert.equal(parseKickTime(1765472400), 1765472400000);
  assert.equal(parseKickTime(1765472400000), 1765472400000);
  assert.ok(Number.isNaN(parseKickTime('junk')));
  assert.ok(Number.isNaN(parseKickTime(null)));
});

test('common.js clock/dateTimeText follow the device timezone, never a fixed zone', () => {
  const sandbox = {
    console,
    document: {
      documentElement: { classList: { add: () => {} } },
      addEventListener: () => {},
    },
    matchMedia: () => ({ matches: false }),
    localStorage: { getItem: () => null, setItem: () => {} },
  };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(read('public/js/common.js'), sandbox);
  const PB = sandbox.window.PB;
  const ts = Date.UTC(2026, 11, 11, 17, 0, 0); // 20:30 Tehran, 18:00 Berlin
  const prevTz = process.env.TZ;
  try {
    process.env.TZ = 'Asia/Tehran';
    assert.equal(PB.clock(ts), '۲۰:۳۰');
    process.env.TZ = 'Europe/Berlin';
    assert.equal(PB.clock(ts), '۱۸:۰۰', 'same epoch, device zone decides');
    assert.match(PB.dateTimeText(ts), /۱۸:۰۰$/);
    // ISO strings and epoch seconds are accepted; garbage is «—», not NaN.
    assert.equal(PB.clock('2026-12-11T17:00:00.000Z'), '۱۸:۰۰');
    assert.equal(PB.clock(ts / 1000), '۱۸:۰۰');
    assert.equal(PB.clock('junk'), '—');
    assert.equal(PB.ago('junk'), '');
    assert.equal(PB.toEpochMs('2026-12-11 17:00:00'), ts, 'naive string read as UTC');
  } finally {
    if (prevTz === undefined) delete process.env.TZ;
    else process.env.TZ = prevTz;
  }
});

test('no client file formats time with a fixed timeZone; chat surfaces use PB.clock', () => {
  const jsDir = path.join(__dirname, '..', 'public', 'js');
  // yalda.js is exempt by design: Yalda is a Tehran calendar event, so its
  // banner date must follow Tehran wall clock for every visitor (batch 20).
  for (const file of fs.readdirSync(jsDir).filter((f) => f.endsWith('.js') && f !== 'yalda.js')) {
    const src = fs.readFileSync(path.join(jsDir, file), 'utf8');
    assert.doesNotMatch(src, /timeZone\s*:/, `${file} must not pin a timezone`);
  }
  assert.match(read('public/js/cockpit.js'), /clock\(m\.created_at\)/);
  assert.match(read('public/js/cockpit-tg.js'), /clock\(m\.created_at/);
  // Monitor dock now shows a chat timestamp too (device-local via PB).
  assert.match(read('public/js/monitor.js'), /mtime num.*clock\(m\.created_at\)/);
  // Donation rows show absolute device-local date+time on every surface.
  for (const rel of ['public/js/dashboard.js', 'public/js/cockpit.js', 'public/js/cockpit-tg.js', 'public/js/monitor.js', 'public/js/overlay.js']) {
    assert.match(read(rel), /dateTimeText\(/, `${rel} donation date`);
  }
  // Shared-chat rate stamp is labeled with its zone.
  assert.match(read('server/live-data.js'), /به وقت تهران/);
});

// ---------- item 3: donation surfaces ----------

const PUBLIC_HTML = `<!doctype html><html><body><script>self.__next_f.push([1,"{\\"goals\\":[{\\"id\\":7,\\"title\\":\\"هدف نمونه\\",\\"targetAmount\\":1000000,\\"currentAmount\\":400000}],\\"donates\\":[{\\"id\\":1,\\"donorName\\":\\"FanAlpha\\",\\"message\\":\\"موفق باشی\\",\\"currency\\":\\"IRT\\",\\"amount\\":150000,\\"createdAt\\":\\"2026-12-11T17:00:00.000Z\\",\\"status\\":\\"paid\\",\\"goalId\\":7,\\"isVisible\\":true},{\\"id\\":2,\\"donorName\\":\\"FanBeta\\",\\"message\\":\\"\\",\\"currency\\":\\"IRT\\",\\"amount\\":50000,\\"createdAt\\":\\"2026-12-10T17:00:00.000Z\\",\\"status\\":\\"paid\\",\\"goalId\\":7,\\"isVisible\\":true},{\\"id\\":3,\\"donorName\\":\\"FanAlpha\\",\\"message\\":\\"دوباره\\",\\"currency\\":\\"IRT\\",\\"amount\\":25000,\\"createdAt\\":\\"2026-12-09T17:00:00.000Z\\",\\"status\\":\\"paid\\",\\"goalId\\":7,\\"isVisible\\":true}]}"])</script></body></html>`;

async function withApi(fn) {
  const express = require('express');
  const routes = require('./routes');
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
    return await fn(get, realFetch);
  } finally {
    globalThis.fetch = realFetch;
    await new Promise((r) => server.close(r));
  }
}

test('no-key + public page: dashboard/cockpit/dock/overlay agree, labeled, epoch ms', async () => {
  const session = require('./session');
  mk(7101, 'pubchan7');
  donofa._clearPublicCache();
  db.prepare('INSERT INTO chat_messages (id, channel_id, sender_id, username, content, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .run('m7-1', 7101, 4242, 'ChatFan', 'درود', Date.UTC(2026, 11, 11, 17, 0, 0));
  const token = session.createSession(7101);
  await withApi(async (get, realFetch) => {
    globalThis.fetch = async (url, opts) => (String(url).startsWith('https://donofa.ir/')
      ? res(200, PUBLIC_HTML)
      : realFetch(url, opts));

    const dash = await get('/api/dashboard', token);
    assert.equal(dash.status, 200);
    assert.equal(dash.json.donations_source, 'public');
    assert.match(dash.json.donofa_public.label, /صفحه عمومی دونوفا/);
    assert.deepEqual(dash.json.donations.map((d) => d.donor), ['FanAlpha', 'FanBeta', 'FanAlpha']);
    assert.equal(dash.json.donations[0].created_at, Date.UTC(2026, 11, 11, 17, 0, 0), 'epoch ms for device-local rendering');
    assert.equal(dash.json.goal.source, 'public');
    assert.equal(dash.json.goal.current, 400000);
    assert.equal(dash.json.goal.target, 1000000);
    // Counters = sums of the labeled latest slice (150k+50k+25k).
    assert.equal(dash.json.counters.donations_count, 3);
    assert.equal(dash.json.counters.donations_total, 225000);
    assert.equal(dash.json.counters.donations_source, 'public');
    // Top donors aggregated from the same slice, labeled via top_source.
    assert.equal(dash.json.top_source, 'public');
    assert.deepEqual(dash.json.top, [
      { name: 'FanAlpha', amount: 175000 },
      { name: 'FanBeta', amount: 50000 },
    ]);
    // Never ingested.
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM donations WHERE channel_id = 7101').get().n, 0);

    const cockpit = await get('/api/cockpit', token);
    assert.equal(cockpit.json.donations_source, 'public');
    assert.equal(cockpit.json.counters.donations_total, 225000, 'cockpit counter matches dashboard');
    assert.equal(cockpit.json.goal.current, 400000);
    assert.equal(cockpit.json.chat.at(-1).created_at, Date.UTC(2026, 11, 11, 17, 0, 0));

    const dock = await monitor.data(monitor.rotate(7101));
    assert.equal(dock.donations_source, 'public');
    assert.equal(dock.goal.current, 400000);
    assert.equal(dock.last_donation.donor, 'FanAlpha');
    assert.equal(dock.chat.at(-1).created_at, Date.UTC(2026, 11, 11, 17, 0, 0));

    const ovl = await overlay.data(overlay.rotate(7101), null, null);
    assert.equal(ovl.donations_source, 'public');
    assert.match(ovl.donofa_public.label, /صفحه عمومی دونوفا/);
    assert.equal(ovl.goal.current, 400000);
    assert.equal(ovl.goal.target, 1000000);
    assert.deepEqual(ovl.recent_donations.map((d) => d.donor), ['FanAlpha', 'FanBeta', 'FanAlpha']);
    assert.deepEqual(ovl.donations, [], 'public slice never fires overlay alerts');
  });
});

test('no-key + no public page: honest unconfigured everywhere, counters null', async () => {
  const session = require('./session');
  mk(7102, 'emptychan7');
  donofa._clearPublicCache();
  const token = session.createSession(7102);
  await withApi(async (get, realFetch) => {
    globalThis.fetch = async (url, opts) => (String(url).startsWith('https://donofa.ir/')
      ? res(404, 'nope')
      : realFetch(url, opts));
    const dash = await get('/api/dashboard', token);
    assert.equal(dash.json.donations_source, 'unconfigured');
    assert.deepEqual(dash.json.donations, []);
    assert.equal(dash.json.counters.donations_count, null);
    assert.equal(dash.json.counters.donations_total, null);
    assert.equal(dash.json.goal.source, 'unconfigured');
    assert.deepEqual(dash.json.top, []);

    const dock = await monitor.data(monitor.rotate(7102));
    assert.equal(dock.donations_source, 'unconfigured');
    assert.equal(dock.last_donation, null);

    const ovl = await overlay.data(overlay.rotate(7102), null, null);
    assert.equal(ovl.donations_source, 'unconfigured');
    assert.deepEqual(ovl.recent_donations, []);
    assert.equal(ovl.goal.source, 'unconfigured');
  });
});

test('with key (mocked Donofa API): backfill, goal, counters and list sums agree', async () => {
  const session = require('./session');
  mk(7103, 'keychan7');
  donofa.saveKey(7103, 'fictional-key-7');
  const rows = [
    { id: 'k1', donorName: 'KeyFanA', amount: 200000, currency: 'IRT', status: 'paid', createdAt: '2026-12-11T17:00:00.000Z', goalId: 9 },
    { id: 'k2', donorName: 'KeyFanB', amount: 100000, currency: 'IRT', status: 'paid', createdAt: '2026-12-10 20:30:00', goalId: 9 },
    { id: 'k3', donorName: 'KeyFanA', amount: 50000, currency: 'IRT', status: 'paid', createdAt: '2026-12-09T17:00:00.000Z', goalId: 9 },
  ];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const u = String(url);
    assert.match(u, /^https:\/\/api\.donofa\.(com|ir)\//, 'only mocked Donofa hosts');
    if (u.includes('/goals/default')) return res(200, { goal: { id: 9, title: 'هدف کلیدی', total: 700000, progress: 350000 } });
    if (u.includes('/donates/top')) return res(200, [{ donorName: 'KeyFanA', amount: 250000 }, { donorName: 'KeyFanB', amount: 100000 }]);
    if (u.includes('/donates/last')) return res(200, [rows[0]]);
    if (u.includes('/donates?page=1')) return res(200, { data: rows, meta: { last_page: 1 } });
    return res(404, {});
  };
  try {
    await donofa.sync(7103, { forceBackfill: true });
  } finally {
    globalThis.fetch = realFetch;
  }
  // Naive Donofa time read as Tehran wall time -> 17:00 UTC epoch.
  const k2 = db.prepare("SELECT created_at FROM donations WHERE channel_id = 7103 AND external_id = 'k2'").get();
  assert.equal(k2.created_at, Date.UTC(2026, 11, 10, 17, 0, 0));

  const token = session.createSession(7103);
  await withApi(async (get, rf) => {
    globalThis.fetch = async (url, opts) => (String(url).includes('api.donofa')
      ? res(200, [{ donorName: 'KeyFanA', amount: 250000 }, { donorName: 'KeyFanB', amount: 100000 }])
      : rf(url, opts));
    const dash = await get('/api/dashboard', token);
    assert.equal(dash.json.donations_source, 'donofa');
    assert.equal(dash.json.donations.length, 3);
    const listSum = dash.json.donations.reduce((s, d) => s + d.amount, 0);
    assert.equal(listSum, 350000);
    assert.equal(dash.json.counters.donations_count, 3);
    assert.equal(dash.json.counters.donations_total, listSum, 'counter = stored list sum');
    assert.equal(dash.json.goal.current, 350000, 'goal progress = list sum');
    assert.equal(dash.json.goal.scope_mismatch, false);
    assert.deepEqual(dash.json.top, [
      { name: 'KeyFanA', amount: 250000 },
      { name: 'KeyFanB', amount: 100000 },
    ]);

    const cockpit = await get('/api/cockpit', token);
    assert.equal(cockpit.json.counters.donations_total, 350000);
    assert.equal(cockpit.json.donations[0].donor, 'KeyFanA');

    const dock = await monitor.data(monitor.rotate(7103));
    assert.equal(dock.donations_source, 'donofa');
    assert.equal(dock.last_donation.amount, 200000);
    assert.equal(dock.goal.current, 350000);

    const ovl = await overlay.data(overlay.rotate(7103), null, null);
    assert.equal(ovl.donations_source, 'donofa');
    assert.equal(ovl.goal.current, 350000);
    assert.deepEqual(ovl.recent_donations.map((d) => d.amount), [200000, 100000, 50000]);
  });
});

test('asset versions bumped for changed files', () => {
  assert.match(read('public/dashboard.html'), /dashboard\.js\?v=27/);
  assert.match(read('public/cockpit.html'), /cockpit\.js\?v=19/);
  assert.match(read('public/cockpit-tg.html'), /cockpit-tg\.js\?v=16/);
  assert.match(read('public/monitor.html'), /monitor\.js\?v=11/);
  assert.match(read('public/overlay.html'), /overlay\.js\?v=8/);
  assert.match(read('public/overlay.html'), /overlay\.css\?v=7/);
  for (const rel of ['public/dashboard.html', 'public/cockpit.html', 'public/cockpit-tg.html', 'public/monitor.html', 'public/overlay.html']) {
    assert.match(read(rel), /common\.js\?v=15/, rel);
  }
});
