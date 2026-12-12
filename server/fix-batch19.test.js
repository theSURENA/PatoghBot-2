// Batch 19 — user screenshot proof: donation pairs duplicated twice
// (identical donor+amount+timestamp, one WITH message, one WITHOUT,
// two different real ids from two Donofa paths); social stats + Kick
// followers broken; widgets per-user verification across two channels.
// Fictional data only.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-batch19-'));
process.env.DB_PATH = path.join(dir, 'test.db');

const db = require('./db');
const donofa = require('./donofa');
const reymit = require('./reymit');
const widgets = require('./widgets');
const social = require('./social');
const socialStats = require('./social-stats');
const poller = require('./poller');
const reports = require('./reports');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const now = Date.now();
const CH = 19001;
db.prepare('INSERT INTO channels (id, slug, username, created_at) VALUES (?, ?, ?, ?)')
  .run(CH, 'fictional-batch19', 'fictional-batch19', now);

// Screenshot-shaped fixture: 4 donations × 2 rows (message / no message,
// identical timestamps, different real ids) = 8 rows.
const T0 = now - 17 * 86400e3;
const pairs = [
  ['donor-a', 150000, 'درود', T0],
  ['donor-b', 200000, 'فدایی داری', T0 - 2 * 86400e3],
  ['حامی ج', 500000, 'عشق ❤️', T0 - 2 * 86400e3 + 3600e3],
  ['donor-d', 200000, 'به افتخار', T0 - 3 * 86400e3],
];
function seedPairs(channelId) {
  pairs.forEach(([donor, amount, message, at], i) => {
    db.prepare(`INSERT INTO donations (channel_id, external_id, donor, amount, message, created_at, time_known, source)
      VALUES (?, ?, ?, ?, ?, ?, 1, 'donofa')`).run(channelId, `ws-${i}`, donor, amount, message, at);
    db.prepare(`INSERT INTO donations (channel_id, external_id, donor, amount, message, created_at, time_known, source)
      VALUES (?, ?, ?, ?, NULL, ?, 1, 'donofa')`).run(channelId, `txn-${i}`, donor, amount, at);
  });
}

test('batch19: collapseDonations turns the screenshot 8 rows into 4 (rich row kept)', () => {
  seedPairs(CH);
  const rows = db.prepare('SELECT * FROM donations WHERE channel_id = ? ORDER BY created_at DESC').all(CH);
  assert.equal(rows.length, 8);
  const collapsed = donofa.collapseDonations(rows);
  assert.equal(collapsed.length, 4);
  assert.ok(collapsed.every((r) => r.message), 'kept rows carry the message');
  assert.equal(collapsed.reduce((s, r) => s + r.amount, 0), 1050000);
});

test('batch19: dedupeDonations migration deletes the poor twins + records aliases', () => {
  const res = donofa.dedupeDonations(CH);
  assert.equal(res.removed, 4);
  const rows = db.prepare('SELECT * FROM donations WHERE channel_id = ?').all(CH);
  assert.equal(rows.length, 4);
  assert.ok(rows.every((r) => r.message));
  const aliases = db.prepare('SELECT * FROM donation_aliases WHERE channel_id = ?').all(CH);
  assert.equal(aliases.length, 4);
  // Idempotent: second run removes nothing.
  assert.equal(donofa.dedupeDonations(CH).removed, 0);
});

test('batch19: re-polling the poor copy after migration does not resurrect the pair', () => {
  const [donor, amount, , at] = pairs[0];
  const r = donofa.ingest(CH, { transaction_id: 'txn-0', donorName: donor, amount, createdAt: at }, false);
  assert.notEqual(r.inserted, true);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM donations WHERE channel_id = ?').get(CH).n, 4);
});

test('batch19: ingest merges a fresh exact-signature pair with two real ids', () => {
  const at = now - 3600e3;
  const a = donofa.ingest(CH, { id: 'fresh-ws', donorName: 'donor-z', amount: 75000, message: 'سلام', createdAt: at }, false);
  assert.equal(a.inserted, true);
  const b = donofa.ingest(CH, { transaction_id: 'fresh-txn', donorName: 'donor-z', amount: 75000, createdAt: at }, false);
  assert.notEqual(b.inserted, true);
  const rows = db.prepare("SELECT * FROM donations WHERE channel_id = ? AND donor = 'donor-z'").all(CH);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].message, 'سلام');
});

test('batch19: genuine repeats survive (both messages / far apart / other source)', () => {
  const at = now - 7200e3;
  donofa.ingest(CH, { id: 'rep-1', donorName: 'donor-r', amount: 10000, message: 'یک', createdAt: at }, false);
  const same = donofa.ingest(CH, { id: 'rep-2', donorName: 'donor-r', amount: 10000, message: 'دو', createdAt: at }, false);
  assert.equal(same.inserted, true, 'different messages = two gifts');
  const far = donofa.ingest(CH, { id: 'rep-3', donorName: 'donor-r', amount: 10000, createdAt: at + 86400e3 }, false);
  assert.equal(far.inserted, true, 'a day later = another gift');
});

test('batch19: top donators + goal local sums never double-count pairs', () => {
  const CH2 = 19002;
  db.prepare('INSERT INTO channels (id, slug, username, created_at) VALUES (?, ?, ?, ?)')
    .run(CH2, 'fictional-batch19-b', 'fictional-batch19-b', now);
  seedPairs(CH2);
  const top = reports.topDonators(CH2, { limit: 10, period: 'all' });
  assert.equal(top.items.reduce((s, d) => s + d.total, 0), 1050000);
  const goal = donofa.goalFor(CH2);
  assert.equal(goal.donations_count_local, 4);
  assert.equal(goal.donations_total_local, 1050000);
});

test('batch19: donorKey normalizes Arabic/Persian letter variants + ZWNJ', () => {
  assert.equal(donofa.donorKey('رضا ابونوري'), donofa.donorKey('رضا ابونوری'));
  assert.equal(donofa.donorKey('نیم‌فاصله'), donofa.donorKey('نیمفاصله'));
  assert.equal(donofa.donorKey('  Donor  A '), 'donor a');
});

test('batch19: Reymit exact-signature twin merges + aliases', () => {
  const at = now - 1800e3;
  const a = reymit.ingest(CH, { id: 'r1', donor_name: 'donor-m', amount: 30000, message: 'ممنون', created_at: at }, false);
  assert.equal(a.inserted, true);
  const b = reymit.ingest(CH, { transaction_id: 'r2', donor_name: 'donor-m', amount: 30000, created_at: at }, false);
  assert.equal(b.duplicate, true);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM donations WHERE channel_id = ? AND donor = 'donor-m'").get(CH).n, 1);
});

test('batch19: Twitch is a real social platform (not silently dropped)', () => {
  const cleaned = social.cleanSocial({ twitch: 'https://twitch.tv/FictionalChan' });
  assert.equal(cleaned.twitch[0].handle, 'FictionalChan');
  const links = social.socialLinks({ social: cleaned });
  const tw = links.find((l) => l.key === 'twitch');
  assert.equal(tw.url, 'https://twitch.tv/FictionalChan');
  assert.ok(tw.commands.includes('twitch'));
  assert.equal(socialStats.buildUrl('twitch', 'abc'), 'https://twitch.tv/abc');
});

test('batch19: social stats force bypasses the failure cache', async () => {
  socialStats.clearCache();
  const origFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => { calls += 1; return { ok: false, status: 429, text: async () => '', json: async () => null }; };
  try {
    const a = await socialStats.fetchOne('telegram', 'fictional_chan19');
    assert.equal(a.available, false);
    const callsAfterFirst = calls;
    await socialStats.fetchOne('telegram', 'fictional_chan19');
    assert.equal(calls, callsAfterFirst, 'cached failure served without force');
    await socialStats.fetchOne('telegram', 'fictional_chan19', { force: true });
    assert.ok(calls > callsAfterFirst, 'force re-fetches');
  } finally {
    globalThis.fetch = origFetch;
    socialStats.clearCache();
  }
});

test('batch19: Kick followers — Number(null) never fabricates zero; browser route wired', () => {
  assert.equal(poller.parsePublicFollowers({ followers_count: null }), null);
  assert.equal(poller.parsePublicFollowers({}), null);
  assert.equal(poller.parsePublicFollowers({ followers_count: '209' }), 209);
  const common = read('public/js/common.js');
  assert.match(common, /\/chat\/followers/);
  assert.match(common, /followers_count/);
  const routes = read('server/routes.js');
  assert.match(routes, /api\.post\('\/chat\/followers'/);
  assert.match(routes, /followers_updated_at: req\.channel\.followers_updated_at/);
  assert.match(routes, /force=1|req\.query\.force/);
});

test('batch19: dashboard refresh actually forces social stats', () => {
  const dash = read('public/js/dashboard.js');
  assert.match(dash, /loadSocialStats\(\{ force: true \}\)/);
  assert.match(dash, /social\/stats\$\{force \? '\?force=1' : ''\}/);
});

// ---------- widgets per-user isolation: two channels, all 29 types ----------
const A = 19101;
const B = 19102;
const cfg = (type, name) => ({
  schemaVersion: 1, id: 'ignored', type, name, enabled: true, token: '',
  createdAt: new Date(now).toISOString(), updatedAt: new Date(now).toISOString(),
  scene: { width: 1920, height: 1080 },
  position: { xPercent: 50, yPercent: 78, anchor: 'bottom-center', scale: 1 },
  design: { skin: 'patogh-lime', colors: {}, typography: {}, shape: {}, animation: {}, sound: {}, customCss: '' },
  settings: { items: [], weatherCity: 'تهران' },
});

function seedChannel(id, tag, followers, viewers) {
  db.prepare('INSERT INTO channels (id, slug, username, created_at, followers_count, followers_updated_at) VALUES (?, ?, ?, ?, ?, ?)')
    .run(id, `fictional-${tag}`, `fictional-${tag}`, now, followers, now);
  const at = now - 60e3;
  db.prepare(`INSERT INTO donations (channel_id, external_id, donor, amount, message, created_at, time_known, source)
    VALUES (?, ?, ?, ?, ?, ?, 1, 'donofa')`).run(id, `dn-${tag}`, `donor-${tag}`, tag === 'a' ? 111000 : 222000, `msg-${tag}`, at);
  for (const [type, amount] of [['follow', 0], ['sub', 3], ['gift', 2], ['kicks', 500], ['raid', 42], ['shoutout', 0]]) {
    db.prepare('INSERT INTO events (channel_id, type, username, amount, created_at) VALUES (?, ?, ?, ?, ?)')
      .run(id, type, `user-${tag}`, amount, at);
  }
  db.prepare(`INSERT INTO chat_messages (id, channel_id, sender_id, username, content, created_at, pinned)
    VALUES (?, ?, ?, ?, ?, ?, 1)`).run(`chat-${tag}`, id, 7, `chatter-${tag}`, `pinned-${tag} [emote:37228:PogU]`, at);
  db.prepare(`INSERT INTO channel_point_redemptions
    (channel_id, kick_redemption_id, reward_id, reward_title, username, input, status, redeemed_at, updated_at)
    VALUES (?, ?, 'rw', ?, ?, '', 'pending', ?, ?)`)
    .run(id, `rd-${tag}`, `reward-${tag}`, `redeemer-${tag}`, at, at);
  db.prepare(`INSERT INTO users (channel_id, kick_user_id, username, points, streak_days, first_seen, last_seen)
    VALUES (?, ?, ?, ?, ?, ?, ?)`).run(id, 99, `points-${tag}`, tag === 'a' ? 1111 : 2222, 5, at, at);
  db.prepare('INSERT INTO live_state (channel_id, is_live, viewers, updated_at) VALUES (?, 1, ?, ?)')
    .run(id, viewers, now);
  const poll = db.prepare("INSERT INTO polls (channel_id, question, options, status, created_at) VALUES (?, ?, ?, 'open', ?)")
    .run(id, `poll-${tag}?`, JSON.stringify([`opt-${tag}-1`, `opt-${tag}-2`]), at);
  db.prepare('INSERT INTO poll_votes (poll_id, kick_user_id, username, option_index, created_at) VALUES (?, ?, ?, 0, ?)')
    .run(poll.lastInsertRowid, 5, `voter-${tag}`, at);
  const song = db.prepare("INSERT INTO songs (channel_id, title, requested_by, status, created_at) VALUES (?, ?, ?, 'playing', ?)")
    .run(id, `song-${tag}`, `requester-${tag}`, at);
  db.prepare('INSERT INTO song_state (channel_id, current_song_id, updated_at) VALUES (?, ?, ?)')
    .run(id, song.lastInsertRowid, now);
  const raffle = db.prepare("INSERT INTO raffles (channel_id, title, status, winner_username, created_at) VALUES (?, ?, 'drawn', ?, ?)")
    .run(id, `raffle-${tag}`, `winner-${tag}`, at);
  db.prepare('INSERT INTO raffle_entries (raffle_id, kick_user_id, username, created_at) VALUES (?, ?, ?, ?)')
    .run(raffle.lastInsertRowid, 3, `winner-${tag}`, at);
}

test('batch19: all 29 widget types render ONLY their own channel data (A vs B)', async () => {
  seedChannel(A, 'a', 1111, 101);
  seedChannel(B, 'b', 2222, 202);
  const table = [];
  for (const type of widgets.TYPES) {
    const wa = widgets.create(A, cfg(type, `widget-a-${type}`));
    const wb = widgets.create(B, cfg(type, `widget-b-${type}`));
    // Config isolation
    assert.equal(widgets.renderConfig(wa.token, type).widget.name, `widget-a-${type}`);
    assert.equal(widgets.renderConfig(wb.token, type).widget.name, `widget-b-${type}`);
    assert.equal(widgets.renderConfig(wa.token, type === 'chat' ? 'alerts' : 'chat'), null);
    // First poll payload isolation
    const ea = await widgets.renderEvents(wa.token, type, '');
    const eb = await widgets.renderEvents(wb.token, type, '');
    const sa = JSON.stringify(ea.events);
    const sb = JSON.stringify(eb.events);
    for (const marker of ['donor-b', 'user-b', 'chatter-b', 'pinned-b', 'redeemer-b', 'points-b', 'poll-b', 'song-b', 'winner-b', '222000', '2222']) {
      assert.ok(!sa.includes(marker), `${type}: A leaked B marker ${marker}`);
    }
    for (const marker of ['donor-a', 'user-a', 'chatter-a', 'pinned-a', 'redeemer-a', 'points-a', 'poll-a', 'song-a', 'winner-a', '111000', '1111']) {
      assert.ok(!sb.includes(marker), `${type}: B leaked A marker ${marker}`);
    }
    // Cursor swap: A's cursor with B's token must not yield A data
    // (signed cursor fails verification → first poll of B only).
    const swapped = await widgets.renderEvents(wb.token, type, ea.cursor);
    assert.ok(!JSON.stringify(swapped.events).includes('donor-a'), `${type}: cursor swap leaked`);
    // CRUD isolation with B populated
    assert.throws(() => widgets.get(B, wa.widget.id), /پیدا نشد/);
    assert.throws(() => widgets.remove(B, wa.widget.id), /پیدا نشد/);
    table.push(`${type}: pass`);
  }
  assert.equal(table.length, 29);
  assert.ok(widgets.list(B).every((w) => w.name.startsWith('widget-b-')));
});

test('batch19: fresh B events never reach A; fresh A events reach A only', async () => {
  const wa = widgets.create(A, cfg('alerts', 'iso-alerts-a'));
  const wb = widgets.create(B, cfg('alerts', 'iso-alerts-b'));
  const firstA = await widgets.renderEvents(wa.token, 'alerts', '');
  const firstB = await widgets.renderEvents(wb.token, 'alerts', '');
  const at = Date.now();
  db.prepare('INSERT INTO events (channel_id, type, username, amount, created_at) VALUES (?, ?, ?, 0, ?)')
    .run(B, 'follow', 'fresh-b-only', at);
  const afterB = await widgets.renderEvents(wa.token, 'alerts', firstA.cursor);
  assert.ok(!JSON.stringify(afterB.events).includes('fresh-b-only'));
  db.prepare('INSERT INTO events (channel_id, type, username, amount, created_at) VALUES (?, ?, ?, 0, ?)')
    .run(A, 'follow', 'fresh-a-only', at);
  const afterA = await widgets.renderEvents(wa.token, 'alerts', afterB.cursor);
  assert.ok(JSON.stringify(afterA.events).includes('fresh-a-only'));
  const bView = await widgets.renderEvents(wb.token, 'alerts', firstB.cursor);
  assert.ok(JSON.stringify(bView.events).includes('fresh-b-only'));
  assert.ok(!JSON.stringify(bView.events).includes('fresh-a-only'));
});

test('batch19: clock token gets no chat/event stream; forged cursor rejected', async () => {
  const wc = widgets.create(A, cfg('clock', 'iso-clock-a'));
  const first = await widgets.renderEvents(wc.token, 'clock', '');
  const at = Date.now();
  db.prepare(`INSERT INTO chat_messages (id, channel_id, sender_id, username, content, created_at)
    VALUES (?, ?, 7, 'secret-chatter', 'secret-chat-text', ?)`).run('chat-secret', A, at);
  const next = await widgets.renderEvents(wc.token, 'clock', first.cursor);
  assert.ok(!JSON.stringify(next.events).includes('secret-chat-text'));
  // Forged unsigned cursor c:0 → first poll, not history paging.
  const forged = Buffer.from(JSON.stringify({ e: 0, d: 0, c: 0, r: 0, t: 0, s: '', raffle: 0 })).toString('base64url');
  const chatW = widgets.create(A, cfg('chat', 'iso-chat-a'));
  const forgedOut = await widgets.renderEvents(chatW.token, 'chat', forged);
  const chatEvents = forgedOut.events.filter((e) => e.type === 'chat_message');
  assert.ok(chatEvents.length <= 20, 'forged cursor must not page full history');
});

test('batch19: empty channel widgets show no sample data', async () => {
  const E = 19103;
  db.prepare('INSERT INTO channels (id, slug, username, created_at) VALUES (?, ?, ?, ?)')
    .run(E, 'fictional-empty', 'fictional-empty', now);
  for (const type of ['follower-goal', 'pinned-message', 'top-donators', 'chat', 'event-labels']) {
    const w = widgets.create(E, cfg(type, `empty-${type}`));
    const out = await widgets.renderEvents(w.token, type, '');
    const s = JSON.stringify(out.events);
    assert.ok(!s.includes('1850000'), `${type} leaked sample numbers`);
    if (type === 'follower-goal') {
      const goal = out.events.find((e) => e.type === 'goal_update');
      assert.equal(goal.data.current, null);
    }
    if (type === 'pinned-message') {
      const pin = out.events.find((e) => e.type === 'pinned_message');
      assert.equal(pin.data.text, null);
    }
  }
});

test('batch19: live goal/pinned renderers do not seed from config samples', () => {
  const goal = read('widgets-src/src/widgets/renderers/GoalRenderer.tsx');
  assert.match(goal, /isPreview \? settings\.current : null/);
  const labels = read('widgets-src/src/widgets/renderers/LabelsAndFeedRenderer.tsx');
  assert.match(labels, /useState\(isPreview\)/);
});
