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
  assert.deepEqual(db.prepare("SELECT COUNT(*) AS count, SUM(delta) AS earned FROM point_transactions WHERE channel_id = ? AND kick_user_id = ? AND type = 'earn'").get(101, 202), { count: 6, earned: 6 });
  assert.equal(db.prepare('SELECT experience FROM users WHERE channel_id = ? AND kick_user_id = ?').get(101, 202).experience, 6);

  stream.setState(101, { is_live: false });
  clock += 60 * 60e3;
  await send('watch-offline');
  user = db.prepare('SELECT watch_tickets, watch_progress_ms FROM users WHERE channel_id = ? AND kick_user_id = ?').get(101, 202);
  assert.deepEqual(user, { watch_tickets: 1, watch_progress_ms: 0 });
  assert.equal(db.prepare('SELECT points FROM users WHERE channel_id = ? AND kick_user_id = ?').get(101, 202).points, 6);
  assert.equal(db.prepare('SELECT experience FROM users WHERE channel_id = ? AND kick_user_id = ?').get(101, 202).experience, 6);
  assert.equal(db.prepare('SELECT streak_days FROM users WHERE channel_id = ? AND kick_user_id = ?').get(101, 202).streak_days, 1);

  clock += 2 * 86400e3;
  stream.setState(101, { is_live: true, started_at: clock });
  await send('watch-next-stream');
  const resumed = db.prepare('SELECT points, experience, streak_days, streak_day FROM users WHERE channel_id = ? AND kick_user_id = ?').get(101, 202);
  assert.deepEqual(resumed, { points: 7, experience: 7, streak_days: 2, streak_day: dayKey(clock) });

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
