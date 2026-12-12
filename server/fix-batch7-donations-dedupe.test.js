const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');

// Batch 7 urgent: donations duplicated at connect time (a reversed block
// stamped with fetch time, messages missing, above the true rows) and a
// wrong «آخرین رویدادها» feed. All donors/amounts are fictional; Donofa
// is always mocked — no real key, no real API call.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-batch7-dedupe-'));
process.env.DB_PATH = path.join(dir, 'test.db');

const db = require('./db');
const donofa = require('./donofa');
const overlay = require('./overlay');

donofa._setWsClient({
  connect: () => {},
  disconnect: () => {},
  status: () => 'disconnected',
  isConnected: () => false,
});

const now = Date.now();
const DAY = 86400e3;
const insertCh = db.prepare('INSERT INTO channels (id, slug, username, access_token, token_expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)');
const mk = (id, slug) => insertCh.run(id, slug, slug, `token-${id}`, now + 3600e3, now);
const rowsOf = (id) => db.prepare(`SELECT * FROM donations WHERE channel_id = ?
  ORDER BY time_known DESC, created_at DESC, id DESC`).all(id);
const read = (rel) => fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');
const res = (status, body) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => body,
  text: async () => (typeof body === 'string' ? body : JSON.stringify(body)),
});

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

// Six fictional donations, newest first, true times spread over days.
const RICH = [
  { id: 'r1', donorName: 'FanOne', amount: 41000, message: 'پیام یک', createdAt: now - 2 * DAY },
  { id: 'r2', donorName: 'FanTwo', amount: 72000, message: 'پیام دو', createdAt: now - 5 * DAY },
  { id: 'r3', donorName: 'FanThree', amount: 53000, message: 'پیام سه', createdAt: now - 9 * DAY },
  { id: 'r4', donorName: 'FanOne', amount: 26000, message: 'پیام چهار', createdAt: now - 13 * DAY },
  { id: 'r5', donorName: 'FanFour', amount: 88000, message: 'پیام پنج', createdAt: now - 17 * DAY },
  { id: 'r6', donorName: 'FanFive', amount: 34000, message: 'پیام شش', createdAt: now - 21 * DAY },
];
// The poor shape another path returns for the SAME donations: no id, no
// timestamp, no message.
const POOR = RICH.map((d) => ({ name: d.donorName, amount: d.amount }));

test('cross-path: poor poll shape after rich backfill adds nothing, keeps time+message', () => {
  mk(7201, 'dedupechan1');
  for (const d of RICH) donofa.ingest(7201, d, false);
  for (const d of POOR) {
    const r = donofa.ingest(7201, d, false);
    assert.equal(r.inserted, undefined, 'poor duplicate must not insert');
  }
  const rows = rowsOf(7201);
  assert.equal(rows.length, 6);
  assert.deepEqual(rows.map((r) => r.external_id), ['r1', 'r2', 'r3', 'r4', 'r5', 'r6'], 'newest-first by true time');
  assert.deepEqual(rows.map((r) => r.message), RICH.map((d) => d.message));
  assert.deepEqual(rows.map((r) => r.created_at), RICH.map((d) => d.createdAt));
});

test('cross-path: poor shape first (unknown time), rich shape merges into it', () => {
  mk(7202, 'dedupechan2');
  for (const d of POOR) donofa.ingest(7202, d, false);
  let rows = rowsOf(7202);
  assert.equal(rows.length, 6);
  assert.ok(rows.every((r) => r.time_known === 0 && r.created_at === 0),
    'no timestamp in source -> unknown, never fetch time');
  for (const d of RICH) donofa.ingest(7202, d, false);
  rows = rowsOf(7202);
  assert.equal(rows.length, 6, 'rich sighting merges, does not duplicate');
  assert.deepEqual(rows.map((r) => r.external_id), ['r1', 'r2', 'r3', 'r4', 'r5', 'r6'],
    'real id adopted, order by true time');
  assert.deepEqual(rows.map((r) => r.message), RICH.map((d) => d.message));
  assert.ok(rows.every((r) => r.time_known === 1));
});

test('genuine repeats survive: same donor+amount, different real ids/times', () => {
  mk(7203, 'dedupechan3');
  donofa.ingest(7203, { id: 'g1', donorName: 'RepeatFan', amount: 45000, message: 'اولی', createdAt: now - 10 * DAY }, false);
  donofa.ingest(7203, { id: 'g2', donorName: 'RepeatFan', amount: 45000, message: 'دومی', createdAt: now - 1 * DAY }, false);
  donofa.ingest(7203, { id: 'g3', donorName: 'RepeatFan', amount: 45000, createdAt: now - 3600e3 }, false);
  assert.equal(rowsOf(7203).length, 3);
  // Cleanup must not collapse them either.
  assert.equal(donofa.dedupeDonations(7203).removed, 0);
  assert.equal(rowsOf(7203).length, 3);
});

test('message is never erased by a poorer re-sighting; correction wins', () => {
  mk(7204, 'dedupechan4');
  donofa.ingest(7204, { id: 'm1', donorName: 'MsgFan', amount: 61000, message: 'پیام اصلی', createdAt: now - DAY }, false);
  donofa.ingest(7204, { id: 'm1', donorName: 'MsgFan', amount: 61000 }, false);
  assert.equal(rowsOf(7204)[0].message, 'پیام اصلی');
  assert.equal(rowsOf(7204)[0].created_at, now - DAY, 'true time kept');
  donofa.ingest(7204, { id: 'm1', donorName: 'MsgFan', amount: 61000, message: 'پیام اصلاح‌شده‌ی طولانی‌تر', createdAt: now - DAY }, false);
  assert.equal(rowsOf(7204)[0].message, 'پیام اصلاح‌شده‌ی طولانی‌تر');
  assert.equal(rowsOf(7204).length, 1);
});

test('live socket donation without timestamp uses arrival time; poll does not', () => {
  mk(7205, 'dedupechan5');
  const before = Date.now();
  donofa.ingest(7205, { id: 'live1', donorName: 'LiveFan', amount: 39000, message: 'زنده' }, true);
  const live = rowsOf(7205)[0];
  assert.equal(live.time_known, 1);
  assert.ok(live.created_at >= before && live.created_at <= Date.now());
  donofa.ingest(7205, { name: 'PollFan', amount: 27000 }, false);
  const poll = rowsOf(7205).find((r) => r.donor === 'PollFan');
  assert.equal(poll.time_known, 0);
  assert.equal(poll.created_at, 0);
  // Unknown-time rows sort after known ones.
  assert.equal(rowsOf(7205).at(-1).donor, 'PollFan');
});

test('cleanup migration: screenshot pattern collapses to one correct list, idempotent', () => {
  mk(7206, 'dedupechan6');
  const ins = db.prepare(`INSERT INTO donations (channel_id, external_id, donor, amount, message, created_at, goal_id, time_known)
    VALUES (?, ?, ?, ?, ?, ?, NULL, 1)`);
  // True rows first (as backfill stored them).
  for (const d of RICH) ins.run(7206, d.id, d.donorName, d.amount, d.message, d.createdAt);
  // The connect-time duplicate block: same set, newest-first ingestion,
  // fetch stamps within seconds ~3h ago, no messages, different ids.
  const fetchAt = now - 3 * 3600e3;
  RICH.forEach((d, i) => ins.run(7206, `tx-${d.id}`, d.donorName, d.amount, null, fetchAt + i * 700));
  assert.equal(rowsOf(7206).length, 12);
  const first = donofa.dedupeDonations(7206);
  assert.equal(first.removed, 6);
  assert.equal(first.perChannel[7206], 6);
  const rows = rowsOf(7206);
  assert.equal(rows.length, 6, 'one copy each');
  assert.deepEqual(rows.map((r) => r.external_id), ['r1', 'r2', 'r3', 'r4', 'r5', 'r6'],
    'correct newest-first order, not the reversed fetch block');
  assert.deepEqual(rows.map((r) => r.message), RICH.map((d) => d.message), 'messages kept');
  assert.deepEqual(rows.map((r) => r.created_at), RICH.map((d) => d.createdAt), 'true times kept');
  assert.equal(donofa.dedupeDonations(7206).removed, 0, 'idempotent');
});

test('cleanup: a genuine busy cluster with no counterparts is untouched', () => {
  mk(7207, 'dedupechan7');
  const ins = db.prepare(`INSERT INTO donations (channel_id, external_id, donor, amount, message, created_at, goal_id, time_known)
    VALUES (?, ?, ?, ?, ?, ?, NULL, 1)`);
  for (let i = 0; i < 5; i += 1) {
    ins.run(7207, `busy${i}`, `BusyFan${i}`, 11000 + i * 3000, null, now - 3600e3 + i * 1000);
  }
  assert.equal(donofa.dedupeDonations(7207).removed, 0);
  assert.equal(rowsOf(7207).length, 5);
});

test('key added later: public fallback disappears, only stored rows show', async () => {
  const session = require('./session');
  mk(7208, 'dedupechan8');
  donofa._clearPublicCache();
  const pubHtml = '<script>self.__next_f.push([1,"{\\"donates\\":[{\\"id\\":55,\\"donorName\\":\\"PubOnlyFan\\",\\"message\\":\\"عمومی\\",\\"currency\\":\\"IRT\\",\\"amount\\":99000,\\"createdAt\\":\\"2026-12-01T10:00:00.000Z\\",\\"status\\":\\"paid\\",\\"goalId\\":3,\\"isVisible\\":true}]}"])</script>';
  const token = session.createSession(7208);
  await withApi(async (get, realFetch) => {
    globalThis.fetch = async (url, opts) => (String(url).startsWith('https://donofa.ir/')
      ? res(200, pubHtml) : realFetch(url, opts));
    const before = await get('/api/dashboard', token);
    assert.equal(before.json.donations_source, 'public');
    assert.equal(before.json.donations[0].donor, 'PubOnlyFan');
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM donations WHERE channel_id = 7208').get().n, 0,
      'public slice never persisted');

    donofa.saveKey(7208, 'fictional-key-8');
    donofa.ingest(7208, { id: 'k8', donorName: 'KeyOnlyFan', amount: 47000, message: 'کلیدی', createdAt: now - DAY }, false);
    assert.equal(await donofa.publicDonations(7208), null, 'fallback off once a key exists');
    globalThis.fetch = async (url, opts) => (String(url).includes('api.donofa')
      ? res(200, []) : realFetch(url, opts));
    const after = await get('/api/dashboard', token);
    assert.equal(after.json.donations_source, 'donofa');
    assert.deepEqual(after.json.donations.map((d) => d.donor), ['KeyOnlyFan'],
      'no public rows merged beside stored rows');
    assert.equal(after.json.goal.owner_label, undefined);
  });
});

test('events feed: real donation/sub/gift/follow only, true order, no ban/reward', async () => {
  const session = require('./session');
  mk(7209, 'dedupechan9');
  donofa.saveKey(7209, 'fictional-key-9');
  donofa.ingest(7209, { id: 'e1', donorName: 'EventFan', amount: 57000, message: 'رویداد', createdAt: now - 2 * 3600e3 }, false);
  const ev = db.prepare('INSERT INTO events (channel_id, type, username, amount, created_at) VALUES (?, ?, ?, ?, ?)');
  ev.run(7209, 'follow', 'FollowFan', 0, now - 5 * 3600e3);
  ev.run(7209, 'sub', 'SubFan', 1, now - 4 * 3600e3);
  ev.run(7209, 'gift', 'GiftFan', 3, now - 3 * 3600e3);
  ev.run(7209, 'gift', 'GiftFan', 3, now - 3 * 3600e3 + 4000); // exact repeat -> collapsed
  ev.run(7209, 'ban', 'BanFan', 0, now - 3600e3);
  ev.run(7209, 'reward', 'RewardFan', 0, now - 1800e3);
  ev.run(7209, 'renew', 'RenewFan', 0, now - 900e3);
  const token = session.createSession(7209);
  await withApi(async (get, realFetch) => {
    globalThis.fetch = async (url, opts) => (String(url).includes('api.donofa')
      ? res(200, []) : realFetch(url, opts));
    for (const pathName of ['/api/dashboard', '/api/cockpit']) {
      const r = await get(pathName, token);
      assert.equal(r.status, 200, pathName);
      assert.deepEqual(r.json.events.map((e) => e.type),
        ['renew', 'donation', 'gift', 'sub', 'follow'], `${pathName} feed`);
      const gift = r.json.events.find((e) => e.type === 'gift');
      assert.equal(gift.amount, 3);
      assert.equal(gift.username, 'GiftFan');
      const don = r.json.events.find((e) => e.type === 'donation');
      assert.equal(don.username, 'EventFan');
      assert.equal(don.amount, 57000);
      assert.equal(don.at, now - 2 * 3600e3, 'true donation time');
    }
  });
});

test('overlay alerts: backfilled old donations and bans never pop; fresh ones do', async () => {
  mk(7210, 'dedupechan10');
  donofa.saveKey(7210, 'fictional-key-10');
  const token = overlay.rotate(7210);
  const first = await overlay.data(token, null, null);
  // Backfill lands an old donation under a new id after the cursor.
  donofa.ingest(7210, { id: 'old1', donorName: 'OldFan', amount: 31000, message: 'قدیمی', createdAt: now - 9 * DAY }, false);
  db.prepare('INSERT INTO events (channel_id, type, username, amount, created_at) VALUES (?, ?, ?, ?, ?)')
    .run(7210, 'ban', 'BanFan', 0, Date.now());
  const second = await overlay.data(token, first.event_cursor, first.donation_cursor);
  assert.deepEqual(second.donations, [], 'old backfilled donation must not alert');
  assert.deepEqual(second.events, [], 'ban must not alert');
  assert.ok(second.donation_cursor > first.donation_cursor, 'cursor advances past it');
  donofa.ingest(7210, { id: 'new1', donorName: 'FreshFan', amount: 33000, message: 'تازه', createdAt: Date.now() }, true);
  db.prepare('INSERT INTO events (channel_id, type, username, amount, created_at) VALUES (?, ?, ?, ?, ?)')
    .run(7210, 'gift', 'GiftFan', 2, Date.now());
  const third = await overlay.data(token, second.event_cursor, second.donation_cursor);
  assert.deepEqual(third.donations.map((d) => d.donor), ['FreshFan']);
  assert.deepEqual(third.events.map((e) => e.type), ['gift']);
  // Recent list: newest true time first.
  assert.deepEqual(third.recent_donations.map((d) => d.donor), ['FreshFan', 'OldFan']);
});

test('owner label gone from UI; public-fallback label kept; assets bumped', () => {
  for (const rel of ['public/js/dashboard.js', 'public/js/cockpit.js', 'public/js/cockpit-tg.js',
    'public/dashboard.html', 'public/cockpit.html', 'server/donofa.js']) {
    assert.doesNotMatch(read(rel), /owner_label|goalOwnerLabel|حساب دونوفا:/, rel);
  }
  assert.match(read('server/donofa.js'), /از صفحه عمومی دونوفا/);
  assert.match(read('public/dashboard.html'), /dashboard\.js\?v=19/);
  assert.match(read('public/cockpit.html'), /cockpit\.js\?v=17/);
  assert.match(read('public/cockpit-tg.html'), /cockpit-tg\.js\?v=16/);
  assert.match(read('public/cockpit-tg.html'), /tgEventsList/);
  assert.match(read('public/monitor.html'), /monitor\.js\?v=11/);
  assert.match(read('public/overlay.html'), /overlay\.js\?v=8/);
  // Unknown-time honesty on every donation surface.
  for (const rel of ['public/js/dashboard.js', 'public/js/cockpit.js', 'public/js/cockpit-tg.js',
    'public/js/monitor.js', 'public/js/overlay.js']) {
    assert.match(read(rel), /زمان نامشخص/, rel);
  }
});
