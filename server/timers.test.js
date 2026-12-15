const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-timers-'));
process.env.DB_PATH = path.join(dir, 'test.db');

const db = require('./db');
const timers = require('./timers');
const stream = require('./stream');

const A = 701;
const now = Date.now();
db.prepare('INSERT INTO channels (id, slug, username, created_at) VALUES (?, ?, ?, ?)').run(A, 'timer-ch', 'timer-ch', now);

function setLive(live) {
  stream.setState(A, { is_live: live, started_at: live ? now : undefined });
}

test('live_only timers fire only while live; always timers fire offline too', async () => {
  const liveId = timers.create(A, { name: 'live', message: 'live msg', interval_sec: 60, live_only: true });
  const alwaysId = timers.create(A, { name: 'always', message: 'always msg', interval_sec: 60, live_only: false });

  // Offline: only the always timer is due.
  setLive(false);
  let sent = [];
  let due = await timers.runDue(A, async (cid, msg) => { sent.push(msg); }, now + 61e3);
  assert.deepEqual(sent, ['always msg']);
  assert.deepEqual(due.map((t) => t.id), [alwaysId]);
  assert.equal(db.prepare('SELECT last_sent FROM timers WHERE id = ?').get(liveId).last_sent, 0);
  assert.equal(db.prepare('SELECT last_sent FROM timers WHERE id = ?').get(alwaysId).last_sent, now + 61e3);

  // Live: the live_only timer fires too (the always one is still in cooldown).
  setLive(true);
  sent = [];
  due = await timers.runDue(A, async (cid, msg) => { sent.push(msg); }, now + 62e3);
  assert.deepEqual(sent, ['live msg']);
  assert.deepEqual(due.map((t) => t.id), [liveId]);
});

test('interval is respected and a failed send keeps last_sent for retry', async () => {
  // Silence the timers from the previous test so only this one can fire.
  for (const t of timers.list(A)) timers.update(A, t.id, { enabled: false });
  const id = timers.create(A, { name: 'cool', message: 'cool msg', interval_sec: 900, live_only: false });
  let sent = [];
  await timers.runDue(A, async (cid, msg) => { sent.push(msg); }, now + 901e3);
  assert.deepEqual(sent, ['cool msg']);
  // 100s later: still in cooldown, nothing sent.
  sent = [];
  await timers.runDue(A, async (cid, msg) => { sent.push(msg); }, now + 1001e3);
  assert.deepEqual(sent, []);

  // A failing send does not stamp last_sent: the timer stays due.
  db.prepare('UPDATE timers SET last_sent = 0 WHERE id = ?').run(id);
  await assert.rejects(() => timers.runDue(A, async () => { throw new Error('kick down'); }, now + 2000e3));
  assert.equal(db.prepare('SELECT last_sent FROM timers WHERE id = ?').get(id).last_sent, 0);
});

test('create/update/remove validate and live_only defaults to live-only', () => {
  assert.throws(() => timers.create(A, { name: 'x', message: 'y', interval_sec: 10 }), /فاصله/);
  assert.throws(() => timers.create(A, { name: '', message: 'y', interval_sec: 60 }), /نام تایمر/);
  const id = timers.create(A, { name: 'def', message: 'default live?', interval_sec: 300 });
  assert.equal(timers.list(A).find((t) => t.id === id).live_only, true);
  const updated = timers.update(A, id, { interval_sec: 600, live_only: false });
  assert.equal(updated.interval_sec, 600);
  assert.equal(updated.live_only, false);
  assert.equal(timers.remove(A, id), true);
  assert.throws(() => timers.remove(A, id), /تایمر پیدا نشد/);
});

test('timer respects the number of new visible chat messages since its last send', () => {
  const id = timers.create(A, { name: 'threshold', message: 'test', interval_sec: 60, live_only: false });
  db.prepare('UPDATE timers SET min_messages = 2, last_sent = ? WHERE id = ?').run(now, id);
  const add = db.prepare("INSERT INTO chat_messages(id, channel_id, sender_id, username, content, created_at) VALUES (?, ?, 1, 'test', 'hello', ?)");
  const ready = () => timers.dueTimers(A, now + 120000).some(t => t.id === id);
  add.run('old', A, now - 1);
  add.run('first', A, now + 1);
  assert.equal(ready(), false);
  add.run('second', A, now + 2);
  assert.equal(ready(), true);
});
