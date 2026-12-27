// Batch 18 part A — widgets real data + delay.
// (1) chatroom auto-resolve from the streamer's browser (Kick v2 403s
//     datacenter IPs, so the server can never resolve it from Fly),
// (2) no sample data outside preview (builder rewards, hype-train,
//     giveaway rolling names, leaderboard/credits empty states),
// (3) long-poll renderer (?wait=1, wake on realtime.publish) replacing
//     the 2s poll, faster overlay/donation/chat intervals, cursor
//     indexes. Fictional data only.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-batch18-'));
process.env.DB_PATH = path.join(dir, 'test.db');

const db = require('./db');
const widgets = require('./widgets');
const realtime = require('./realtime');
const reymit = require('./reymit');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const now = Date.now();
const CH = 18001;
db.prepare('INSERT INTO channels (id, slug, username, created_at) VALUES (?, ?, ?, ?)')
  .run(CH, 'fictional-batch18', 'fictional-batch18', now);

const cfg = (type = 'alerts') => ({
  schemaVersion: 1,
  id: 'client-id-ignored',
  type,
  name: 'ویجت تست ۱۸',
  enabled: true,
  token: '',
  createdAt: new Date(now).toISOString(),
  updatedAt: new Date(now).toISOString(),
  scene: { width: 1920, height: 1080 },
  position: { xPercent: 50, yPercent: 78, anchor: 'bottom-center', scale: 1 },
  design: { skin: 'patogh-lime', colors: {}, typography: {}, shape: {}, animation: {}, sound: {}, customCss: '' },
  settings: {},
});

const keepAlive = () => {
  // Waiter timers are unref'd (server sockets keep prod alive); keep a
  // ref'd handle so the test process cannot exit mid-wait.
  const t = setInterval(() => {}, 50);
  return () => clearInterval(t);
};

test('batch18: cursor indexes exist on the four event tables', () => {
  const names = db.prepare("SELECT name FROM sqlite_master WHERE type = 'index'").all().map((r) => r.name);
  for (const name of [
    'widgets_events_channel_id',
    'widgets_donations_channel_id',
    'widgets_chat_channel_id',
    'widgets_redemptions_channel_id',
  ]) {
    assert.ok(names.includes(name), `missing index ${name}`);
  }
});

test('batch18: seeded chat/donation/redeem/event rows reach the renderer', async () => {
  const out = widgets.create(CH, cfg('alerts'));
  const first = await widgets.renderEvents(out.token, 'alerts', '');
  assert.ok(first.cursor);

  const at = Date.now();
  db.prepare('INSERT INTO events (channel_id, type, username, amount, created_at) VALUES (?, ?, ?, ?, ?)')
    .run(CH, 'follow', 'fictional_follower', 0, at);
  db.prepare(`INSERT INTO donations (channel_id, external_id, donor, amount, message, created_at, time_known, source)
    VALUES (?, ?, ?, ?, ?, ?, 1, 'donofa')`).run(CH, 'b18-dn-1', 'fictional_donor', 50000, 'سلام', at);
  db.prepare(`INSERT INTO chat_messages (id, channel_id, sender_id, username, content, created_at)
    VALUES (?, ?, ?, ?, ?, ?)`).run('b18-chat-1', CH, 42, 'fictional_chatter', 'پیام واقعی تست', at);
  db.prepare(`INSERT INTO channel_point_redemptions
    (channel_id, kick_redemption_id, reward_id, reward_title, username, input, status, redeemed_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, ?)`)
    .run(CH, 'b18-rd-1', 'rw-1', 'جایزه واقعی', 'fictional_redeemer', '', at, at);

  const second = await widgets.renderEvents(out.token, 'alerts', first.cursor);
  const types = second.events.map((e) => e.type);
  for (const type of ['follow', 'donation', 'chat_message', 'redeem']) {
    assert.ok(types.includes(type), `missing ${type} in ${types.join(',')}`);
  }
  assert.equal(second.events.find((e) => e.type === 'donation').actor.displayName, 'fictional_donor');
  assert.equal(second.events.find((e) => e.type === 'chat_message').data.text, 'پیام واقعی تست');
});

test('batch18: long-poll wakes <1s after realtime.publish and returns the new row', async () => {
  const out = widgets.create(CH, cfg('chat'));
  const first = await widgets.renderEvents(out.token, 'chat', '');
  const stop = keepAlive();
  try {
    const started = Date.now();
    const pending = widgets.renderEvents(out.token, 'chat', first.cursor, 15000);
    // Let the waiter register, then land a real row + publish like bot.js does.
    await new Promise((r) => setTimeout(r, 60));
    assert.equal(widgets.waiterCount(CH), 1, 'waiter registered');
    db.prepare(`INSERT INTO chat_messages (id, channel_id, sender_id, username, content, created_at)
      VALUES (?, ?, ?, ?, ?, ?)`).run('b18-chat-2', CH, 43, 'fictional_chatter2', 'پیام لحظه‌ای', Date.now());
    realtime.publish(CH, 'chat', {});
    const out2 = await pending;
    const elapsed = Date.now() - started;
    assert.ok(elapsed < 1000, `woke in ${elapsed}ms, expected <1000ms`);
    assert.ok(out2.events.some((e) => e.type === 'chat_message' && e.data.text === 'پیام لحظه‌ای'));
    assert.equal(widgets.waiterCount(CH), 0, 'waiter cleaned up');
  } finally {
    stop();
  }
});

test('batch18: long-poll timeout returns empty; first poll never waits', async () => {
  const out = widgets.create(CH, cfg('alerts'));
  const t0 = Date.now();
  const first = await widgets.renderEvents(out.token, 'alerts', '', 15000);
  assert.ok(Date.now() - t0 < 1000, 'first poll (no cursor) must not wait');

  const stop = keepAlive();
  try {
    const started = Date.now();
    const empty = await widgets.renderEvents(out.token, 'alerts', first.cursor, 300);
    const elapsed = Date.now() - started;
    assert.deepEqual(empty.events, []);
    assert.ok(elapsed >= 250 && elapsed < 3000, `held ~300ms, got ${elapsed}ms`);
  } finally {
    stop();
  }
});

test('batch18: waiter cap — over-cap caller answers immediately, notify wakes the rest', async () => {
  const out = widgets.create(CH, cfg('alerts'));
  const first = await widgets.renderEvents(out.token, 'alerts', '');
  const stop = keepAlive();
  try {
    const held = [];
    for (let i = 0; i < widgets.MAX_WAITERS_PER_CHANNEL; i += 1) {
      held.push(widgets.renderEvents(out.token, 'alerts', first.cursor, 10000));
    }
    await new Promise((r) => setTimeout(r, 60));
    assert.equal(widgets.waiterCount(CH), widgets.MAX_WAITERS_PER_CHANNEL);
    const started = Date.now();
    const over = await widgets.renderEvents(out.token, 'alerts', first.cursor, 10000);
    assert.ok(Date.now() - started < 1000, 'over-cap caller must not be held');
    assert.deepEqual(over.events, []);
    widgets.notify(CH);
    const results = await Promise.all(held);
    assert.equal(results.length, widgets.MAX_WAITERS_PER_CHANNEL);
    assert.equal(widgets.waiterCount(CH), 0);
  } finally {
    stop();
  }
});

test('batch18: test event + widget edit wake long-pollers', async () => {
  const out = widgets.create(CH, cfg('alerts'));
  const first = await widgets.renderEvents(out.token, 'alerts', '');
  const stop = keepAlive();
  try {
    const pending = widgets.renderEvents(out.token, 'alerts', first.cursor, 15000);
    await new Promise((r) => setTimeout(r, 60));
    widgets.testEvent(CH, out.widget.id);
    const got = await pending;
    assert.ok(got.events.some((e) => e.data && e.data.test === true), 'test event delivered via long-poll');
  } finally {
    stop();
  }
});

test('batch18: chatroom auto-resolve in common.js (browser fetch, once, silent)', () => {
  const js = read('public/js/common.js');
  assert.ok(js.includes('autoResolveChatroom'));
  assert.ok(js.includes("api('/chat/status')"), 'checks stored chatroom first');
  assert.ok(js.includes('status.chatroom_id'), 'skips when already resolved');
  assert.ok(js.includes('https://kick.com/api/v2/channels/'), 'browser fetches Kick directly');
  assert.ok(js.includes('followers_count'), 'batch19: same fetch carries followers');
  assert.ok(js.includes("api('/chat/chatroom', { method: 'POST'"), 'posts the id back');
  assert.ok(js.includes('chatroomResolveTried'), 'once per page');
  // CSP must let the browser reach kick.com or the fetch is blocked.
  assert.ok(read('server/index.js').includes("connect-src 'self' wss: ws: https://kick.com;"));
});

test('batch18: no sample data outside preview', () => {
  const app = read('widgets-src/src/App.tsx');
  assert.ok(!app.includes('INITIAL_CHANNEL_POINT_REWARDS'), 'builder must not seed sample rewards');
  assert.ok(app.includes('useState<ChannelPointReward[]>([])'), 'rewards start empty');
  assert.ok(!app.includes('real.length > 0'), 'real list always replaces, even empty');

  const builder = read('widgets-src/src/editor/ChannelPointsBuilder.tsx');
  assert.ok(builder.includes('هنوز جایزه‌ای نداری'), 'builder Persian empty state');
  assert.ok(!builder.includes('نمونه (در محصول اصلی'), 'no sample subtitle');

  const games = read('widgets-src/src/widgets/renderers/InteractiveGamesRenderer.tsx');
  assert.ok(!games.includes('SAMPLE_VIEWERS'), 'giveaway rolling must not invent people');
  assert.ok(!games.includes('participantsCount ?? 96'), 'unknown participants are 0, not 96');

  const progression = read('widgets-src/src/widgets/renderers/ProgressionTimersRenderer.tsx');
  assert.ok(progression.includes('isPreview ? 760 : 0'), 'hype-train points preview-only');
  assert.ok(progression.includes("isPreview ? ['سارا_گیمر'"), 'hype-train contributors preview-only');

  const board = read('widgets-src/src/widgets/renderers/LeaderboardCreditsRenderer.tsx');
  assert.ok(board.includes('هنوز داده‌ای برای نمایش نیست'), 'leaderboard live empty state');
  assert.ok(board.includes('هنوز نامی برای تیتراژ نیست'), 'credits live empty state');
  assert.ok(board.includes('names: [] as string[]'), 'credits names real-or-empty live');
});

test('batch18: delay — long-poll client and faster intervals', () => {
  const api = read('widgets-src/src/store/api.ts');
  assert.ok(api.includes("qs.set('wait', '1')"), 'renderer long-polls');
  assert.ok(!api.includes('setInterval(() => void this.poll(), 2000)'), '2s poll gone');
  assert.ok(api.includes('AbortController'), 'abort on stop');
  assert.ok(api.includes('reconnectDelayMs(this.failures++, 15_000)'), 'backoff fallback on error');

  const index = read('server/index.js');
  assert.ok(index.includes("String(req.query.wait || '') === '1' ? 15000 : 0"), 'wait=1 holds 15s');

  assert.ok(read('public/js/redeem-overlay.js').includes('setInterval(poll, 700)'));
  assert.ok(read('public/js/overlay.js').includes('setInterval(poll, 700)'));

  const donofa = read('server/donofa.js');
  assert.ok(donofa.includes('const FALLBACK_MS = 20e3;'));
  assert.ok(donofa.includes('const RECONCILE_MS = 2 * 60e3;'));

  const kickChat = read('server/kick-chat.js');
  assert.ok(kickChat.includes('const SYNC_EVERY_MS = 20e3;'));
  assert.ok(kickChat.includes('const RECONNECT_BASE_MS = 1000;'));

  assert.equal(reymit.POLL_MS, 20000);
  assert.equal(reymit.backoffMs(1), 40000);
  assert.equal(reymit.backoffMs(2), 80000);
  assert.equal(reymit.backoffMs(20), 5 * 60e3, 'backoff capped at 5m');
});
