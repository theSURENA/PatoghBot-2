const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-batch35-'));
process.env.DB_PATH = path.join(dir, 'test.db');
globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => ({}) });

const db = require('./db');
const rp = require('./raffles-polls');
const points = require('./points');
const donofa = require('./donofa');
const moderatorAccess = require('./moderator-access');

const C = 9101;
const now = Date.now();
db.prepare('INSERT INTO channels (id, slug, username, created_at) VALUES (?, ?, ?, ?)')
  .run(C, 'batch35chan', 'batch35chan', now);

test('giveaway: keyword with spaces is rejected at module level', () => {
  assert.throws(() => rp.createRaffle(C, { title: 'prize', keyword: 'two words' }), /بدون فاصله/);
});

test('giveaway: closing a drawn raffle keeps the result; re-close is idempotent', () => {
  const r = rp.createRaffle(C, { title: 'prize', keyword: 'join' });
  rp.enterRaffle(C, 11, 'viewer_one');
  rp.enterRaffle(C, 11, 'viewer_renamed');
  assert.equal(rp.activeRaffle(C).entries[0].username, 'viewer_renamed');
  const drawn = rp.drawRaffle(C, r.id);
  assert.equal(drawn.winner_username, 'viewer_renamed');
  assert.throws(() => rp.closeRaffle(C, r.id), /نتیجه‌اش ثبت است/);
  assert.equal(db.prepare('SELECT status FROM raffles WHERE id = ?').get(r.id).status, 'drawn');
  assert.throws(() => rp.drawRaffle(C, r.id), /به پایان رسیده/);

  const r2 = rp.createRaffle(C, { title: 'prize2', keyword: 'join' });
  assert.deepEqual(rp.closeRaffle(C, r2.id), { ok: true });
  assert.deepEqual(rp.closeRaffle(C, r2.id), { ok: true, already_closed: true });
});

test('giveaway: active entries carry real points/boosted weight data', () => {
  db.prepare(`INSERT INTO users (channel_id, kick_user_id, username, points, experience, first_seen, last_seen)
    VALUES (?, ?, ?, ?, ?, ?, ?)`).run(C, 12, 'sub_viewer', 9000, 9000, now, now);
  db.prepare(`INSERT INTO chat_messages (channel_id, sender_id, username, content, badges, created_at)
    VALUES (?, ?, ?, ?, ?, ?)`).run(C, 12, 'sub_viewer', 'hi', '[{"type":"subscriber"}]', now);
  const r = rp.createRaffle(C, { title: 'prize3', keyword: 'join', weightingMode: 'sub-2x' });
  rp.enterRaffle(C, 12, 'sub_viewer');
  const entry = rp.activeRaffle(C).entries.find((e) => e.kick_user_id === 12);
  assert.equal(entry.points, 9000);
  assert.equal(entry.boosted, 1);
  rp.closeRaffle(C, r.id);
});

test('poll: duplicate/overflowing options rejected, percents sum to 100, re-close idempotent', () => {
  assert.throws(() => rp.createPoll(C, { question: 'q', options: ['a', 'A'] }), /متفاوت/);
  assert.throws(() => rp.createPoll(C, { question: 'q', options: ['1', '2', '3', '4', '5', '6', '7'] }), /حداکثر ۶/);
  const poll = rp.createPoll(C, { question: 'q', options: ['a', 'b', 'c'] });
  rp.votePoll(C, 21, 'v1', 1);
  rp.votePoll(C, 22, 'v2', 2);
  rp.votePoll(C, 23, 'v3', 3);
  const active = rp.activePoll(C);
  assert.equal(active.options.reduce((sum, o) => sum + o.percent, 0), 100);
  const closed = rp.closePoll(C, poll.id);
  assert.equal(closed.already_closed, undefined);
  const again = rp.closePoll(C, poll.id);
  assert.equal(again.already_closed, true);
  assert.equal(again.ended_at, closed.ended_at);
});

test('moderators: switch/pick and widget-studio writes pass the guard with the right grant', () => {
  db.prepare('INSERT INTO moderators (channel_id, kick_user_id, username, added_at) VALUES (?, ?, ?, ?)')
    .run(C, 31, 'mod_one', now);
  moderatorAccess.save(C, 31, {
    commands: false, draws: false, chat: false, stream: false, settings: false,
    music: false, points: false, donations: false, automation: false, obs: true,
  });
  const run = (pathName) => {
    let status = 200;
    const req = { role: 'moderator', channel: { id: C }, moderatorId: 31, method: 'POST', path: pathName, body: {} };
    const res = { status(code) { status = code; return this; }, json() { return this; } };
    let nexted = false;
    moderatorAccess.guard(req, res, () => { nexted = true; });
    return { status, nexted };
  };
  assert.deepEqual(run('/moderator/switch'), { status: 200, nexted: true });
  assert.deepEqual(run('/moderator/pick'), { status: 200, nexted: true });
  assert.deepEqual(run('/widget-studio/W01/save'), { status: 200, nexted: true });
  assert.equal(run('/raffles').status, 403);
});

test('donations: collapse consumes every exact-signature duplicate, keeps the message row', () => {
  const at = now;
  const rows = [
    { donor: 'donor_a', amount: 50000, message: '', created_at: at, time_known: 1, source: 'donofa' },
    { donor: 'donor_a', amount: 50000, message: 'thanks', created_at: at + 1000, time_known: 1, source: 'donofa' },
    { donor: 'donor_a', amount: 50000, message: '', created_at: at + 2000, time_known: 1, source: 'donofa' },
    { donor: 'donor_b', amount: 50000, message: '', created_at: at, time_known: 1, source: 'donofa' },
  ];
  const out = donofa.collapseDonations(rows);
  assert.equal(out.length, 2);
  assert.equal(out.find((r) => r.donor === 'donor_a').message, 'thanks');
});

test('leaderboard: zero scores excluded, watchtime uses watch_minutes, ties deterministic', () => {
  const ins = db.prepare(`INSERT INTO users (channel_id, kick_user_id, username, points, experience, watch_minutes, watch_tickets, first_seen, last_seen)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(channel_id, kick_user_id) DO UPDATE SET points = excluded.points, watch_minutes = excluded.watch_minutes`);
  ins.run(C, 41, 'zero_viewer', 0, 0, 0, 0, now, now);
  ins.run(C, 42, 'watcher_b', 100, 100, 95, 0, now, now + 2);
  ins.run(C, 43, 'watcher_a', 100, 100, 30, 0, now, now + 1);
  const board = points.topUsers(C, 'points', 10);
  assert.ok(!board.some((r) => r.username === 'zero_viewer'));
  assert.deepEqual(board.filter((r) => r.score === 100).map((r) => r.username), ['watcher_a', 'watcher_b']);
  const watch = points.topUsers(C, 'watchtime', 10);
  assert.equal(watch[0].username, 'watcher_b');
  assert.equal(watch[0].score, 95);
});

test('requested: spin duration stored/clamped, keyword bare, presence defaults, transfer streamer-only', () => {
  const r = rp.createRaffle(C, { title: 'spin', keyword: '!شرکت', spinDurationSec: 99 });
  assert.equal(r.keyword, 'شرکت');
  assert.equal(r.spinDurationSec, 15);
  rp.closeRaffle(C, r.id);
  const channels = require('./channels');
  assert.equal(channels.getSettings(C).presence_coins, 5);
  assert.equal(channels.getSettings(C).presence_interval_min, 5);
  channels.updateSettings(C, { presence_coins: 10, presence_interval_min: 10 });
  assert.equal(channels.getSettings(C).presence_coins, 10);
  assert.equal(channels.getSettings(C).presence_interval_min, 10);
  const bot = require('./bot');
  assert.equal(bot.BUILTIN_CATALOG.find((b) => b.key === 'give').role, 'broadcaster');
  assert.equal(bot.canUseCommand(C, { id: 999, username: 'viewer_x', badges: [] }, 'broadcaster'), false);
  assert.equal(bot.canUseCommand(C, { id: C, username: 'owner_x', badges: [{ type: 'broadcaster' }] }, 'broadcaster'), true);
});
