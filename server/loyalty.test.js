const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-loyalty-'));
process.env.DB_PATH = path.join(dir, 'test.db');
let clock = Date.parse('2026-12-07T20:00:00Z');
Date.now = () => clock;
globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => ({}) });

const db = require('./db');
const { dayKey, getChannel } = require('./channels');
const stream = require('./stream');
const { onChat } = require('./webhooks');
db.prepare('INSERT INTO channels (id, slug, username, created_at) VALUES (?, ?, ?, ?)').run(101, 'testchannel', 'testchannel', clock);
const channel = getChannel(101);
stream.setState(101, { is_live: true, started_at: clock });

async function send(id) {
  await onChat(channel, {
    message_id: id,
    sender: { user_id: 202, username: 'viewer', identity: { badges: [] } },
    content: `message ${id}`,
    created_at: new Date(clock).toISOString(),
  });
}

test('watch tickets accrue every ten active-chat minutes, not immediately or while offline', async () => {
  await send('watch-0');
  for (let i = 1; i <= 5; i += 1) {
    clock += 2 * 60e3;
    await send(`watch-${i}`);
  }
  let user = db.prepare('SELECT watch_tickets, watch_progress_ms FROM users WHERE channel_id = ? AND kick_user_id = ?').get(101, 202);
  assert.deepEqual(user, { watch_tickets: 1, watch_progress_ms: 0 });
  assert.deepEqual(db.prepare("SELECT COUNT(*) AS count, SUM(delta) AS earned FROM point_transactions WHERE channel_id = ? AND kick_user_id = ? AND type = 'presence'").get(101, 202), { count: 2, earned: 10 });
  // A burst of messages must not double-credit presence as per-message coins.
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM point_transactions WHERE channel_id=101 AND kick_user_id=202 AND type='earn'").get().n, 0);
  assert.equal(db.prepare('SELECT experience FROM users WHERE channel_id = ? AND kick_user_id = ?').get(101, 202).experience, 10);

  stream.setState(101, { is_live: false });
  clock += 60 * 60e3;
  await send('watch-offline');
  user = db.prepare('SELECT watch_tickets, watch_progress_ms FROM users WHERE channel_id = ? AND kick_user_id = ?').get(101, 202);
  assert.deepEqual(user, { watch_tickets: 1, watch_progress_ms: 0 });
  assert.equal(db.prepare('SELECT points FROM users WHERE channel_id = ? AND kick_user_id = ?').get(101, 202).points, 10);
  assert.equal(db.prepare('SELECT experience FROM users WHERE channel_id = ? AND kick_user_id = ?').get(101, 202).experience, 10);
  assert.equal(db.prepare('SELECT streak_days FROM users WHERE channel_id = ? AND kick_user_id = ?').get(101, 202).streak_days, 1);

  clock += 2 * 86400e3;
  stream.setState(101, { is_live: true, started_at: clock });
  await send('watch-next-stream');
  const resumed = db.prepare('SELECT points, experience, streak_days, streak_day FROM users WHERE channel_id = ? AND kick_user_id = ?').get(101, 202);
  assert.deepEqual(resumed, { points: 15, experience: 15, streak_days: 2, streak_day: dayKey(clock) });

  stream.setState(101, { is_live: false });
  clock += 86400e3;
  stream.setState(101, { is_live: true, started_at: clock });
  clock += 60 * 60e3;
  stream.setState(101, { is_live: false });
  clock += 86400e3;
  stream.setState(101, { is_live: true, started_at: clock });
  await send('watch-after-missed-live-night');
  assert.equal(db.prepare('SELECT streak_days FROM users WHERE channel_id = ? AND kick_user_id = ?').get(101, 202).streak_days, 1);
});

test('points API: award/getBalance/history per channel, leaderboard fully English, bot never listed', () => {
  const points = require('./points');
  db.prepare('INSERT INTO channels (id, slug, username, created_at) VALUES (?, ?, ?, ?)').run(102, 'econ-ch', 'econ-ch', clock);
  db.prepare('INSERT INTO bot_account (id, kick_user_id, username, access_token, token_expires_at, updated_at) VALUES (1, ?, ?, ?, ?, ?)')
    .run(9000, 'PatoghKickBot', 'bot-token', clock + 3600e3, clock);
  // The bot itself holds the most points: it must never appear on the board.
  db.prepare('INSERT INTO users (channel_id, kick_user_id, username, points, experience, first_seen, last_seen) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(102, 9000, 'PatoghKickBot', 99999, 99999, clock, clock);

  const bal0 = points.getBalance(102, 301);
  assert.equal(bal0, null);
  const bal = points.awardPoints(102, 301, 'alice', 120, 'bonus', 'test grant');
  assert.equal(bal.points, 120);
  assert.equal(bal.experience, 120);
  assert.equal(bal.level, 2);
  points.awardPoints(102, 302, 'bob', 45, 'earn', 'chat');
  points.awardPoints(102, 303, 'carol', 120, 'earn', 'chat');

  // Balance is per channel: the same user id in another channel is separate.
  assert.equal(points.getBalance(101, 301), null);
  assert.equal(points.getBalance(102, 301).points, 120);

  const history = points.getHistory(102, 301);
  assert.equal(history.length, 1);
  assert.deepEqual({ delta: history[0].delta, type: history[0].type }, { delta: 120, type: 'bonus' });

  assert.throws(() => points.awardPoints(102, 301, 'alice', 0), /مقدار سکه/);
  assert.throws(() => points.awardPoints(102, 301, 'alice', -5), /مقدار سکه/);

  // Leaderboard: English only, Latin digits, bot excluded, ties by last_seen.
  const board = points.leaderboard(102, 'points', 5);
  assert.equal(board, 'Top Points: 1. @alice - 120 points | 2. @carol - 120 points | 3. @bob - 45 points');
  assert.ok(!/[\u0600-\u06FF\uFB50-\uFDFF\uFE70-\uFEFF۰-۹]/.test(board), 'leaderboard must contain no Persian text or digits');
  assert.ok(!board.includes('PatoghKickBot'), 'leaderboard must never list the bot');
  assert.equal(points.leaderboard(102, 'streak', 5), 'No streaks recorded yet');
  assert.equal(points.leaderboard(999, 'points', 5), 'No points recorded yet');
  assert.throws(() => points.leaderboard(102, 'nope'), /نوع لیدربورد/);

  const top = points.topUsers(102, 'points', 2);
  assert.deepEqual(top.map((r) => r.username), ['alice', 'carol']);
});

test('streak: a night with no stream neither extends nor breaks the streak', async () => {
  db.prepare('INSERT INTO channels (id, slug, username, created_at) VALUES (?, ?, ?, ?)').run(103, 'streak-ch', 'streak-ch', clock);
  const ch103 = getChannel(103);
  clock = Date.parse('2026-12-10T12:00:00Z'); // 15:30 Tehran
  stream.setState(103, { is_live: true, started_at: clock });
  const send103 = (id) => onChat(ch103, {
    message_id: id,
    sender: { user_id: 401, username: 'streaker', identity: { badges: [] } },
    content: `message ${id}`,
    created_at: new Date(clock).toISOString(),
  });
  await send103('streak-1');
  let u = db.prepare('SELECT streak_days, streak_day FROM users WHERE channel_id = ? AND kick_user_id = ?').get(103, 401);
  assert.deepEqual(u, { streak_days: 1, streak_day: dayKey(clock) });

  // Night 2: the streamer does NOT go live at all (no session, no chat).
  stream.setState(103, { is_live: false });
  clock += 86400e3;

  // Night 3: live again, user chats -> streak continues (2), not reset (1),
  // and the stream-less night did not add a day (not 3).
  stream.setState(103, { is_live: true, started_at: clock });
  await send103('streak-3');
  u = db.prepare('SELECT streak_days, streak_day FROM users WHERE channel_id = ? AND kick_user_id = ?').get(103, 401);
  assert.deepEqual(u, { streak_days: 2, streak_day: dayKey(clock) });
});
