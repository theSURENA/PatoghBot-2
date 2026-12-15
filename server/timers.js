const db = require('./db');
const { httpError } = require('./errors');

// ---------------------------------------------------------------------------
// Scheduled chat timers.
//
// A timer is a message the bot repeats in chat every `interval_sec` seconds.
// `live_only` (default 1) means it fires only while the channel is live;
// `live_only = 0` means it fires whenever the poller runs, live or not.
//
// Live signal: the `live_state` row, written by stream.setState() from the
// Kick webhook / poller sync (poller.syncChannel -> kick /public/v1/channels).
// If there is no live_state row, or is_live = 0, the channel is treated as
// OFFLINE: live_only timers do not fire. There is no other live signal in
// this repo — if Kick stops reporting, timers stop too, and that is by
// design (a timer must never spam an offline chat).
// The per-channel interval is the timer's own interval_sec; there is no
// separate channel-level interval setting. The `timers` feature flag in
// channel settings (channels.js, default on) gates the whole module from
// the poller side.
// ---------------------------------------------------------------------------

// The timers table predates live_only; add the column once, in place.
if (!db.prepare('PRAGMA table_info(timers)').all().some((c) => c.name === 'live_only')) {
  db.exec('ALTER TABLE timers ADD COLUMN live_only INTEGER NOT NULL DEFAULT 1');
}

const MIN_INTERVAL_SEC = 60;
const MAX_INTERVAL_SEC = 24 * 3600;

function isLive(channelId) {
  return !!db.prepare('SELECT is_live FROM live_state WHERE channel_id = ?').get(channelId)?.is_live;
}

function normalizeTimer(body, current = {}) {
  const name = String(body.name ?? current.name ?? '').trim().slice(0, 80);
  const message = String(body.message ?? current.message ?? '').trim().slice(0, 500);
  const interval = Number(body.interval_sec ?? current.interval_sec ?? 900);
  if (!name) throw httpError(400, 'نام تایمر لازم است');
  if (!message) throw httpError(400, 'متن پیام تایمر لازم است');
  if (!Number.isSafeInteger(interval) || interval < MIN_INTERVAL_SEC || interval > MAX_INTERVAL_SEC) {
    throw httpError(400, `فاصله‌ی تایمر باید بین ${MIN_INTERVAL_SEC} تا ${MAX_INTERVAL_SEC} ثانیه باشد`);
  }
  const liveOnly = body.live_only === undefined && current.live_only !== undefined
    ? (current.live_only ? 1 : 0)
    : (body.live_only === false || body.live_only === 0 || body.live_only === '0' ? 0 : 1);
  return { name, message, interval_sec: interval, live_only: liveOnly };
}

function rowOut(row) {
  return row ? { ...row, enabled: !!row.enabled, live_only: !!row.live_only } : null;
}

function list(channelId) {
  return db.prepare('SELECT * FROM timers WHERE channel_id = ? ORDER BY id').all(channelId).map(rowOut);
}

function create(channelId, body) {
  const t = normalizeTimer(body || {});
  const result = db.prepare('INSERT INTO timers (channel_id, name, message, interval_sec, live_only, enabled, last_sent) VALUES (?, ?, ?, ?, ?, 1, 0)')
    .run(channelId, t.name, t.message, t.interval_sec, t.live_only);
  return Number(result.lastInsertRowid);
}

function update(channelId, timerId, body) {
  const current = db.prepare('SELECT * FROM timers WHERE id = ? AND channel_id = ?').get(timerId, channelId);
  if (!current) throw httpError(404, 'تایمر پیدا نشد');
  if (Object.keys(body || {}).length === 1 && typeof body.enabled === 'boolean') {
    db.prepare('UPDATE timers SET enabled = ? WHERE id = ? AND channel_id = ?').run(body.enabled ? 1 : 0, timerId, channelId);
    return rowOut(db.prepare('SELECT * FROM timers WHERE id = ?').get(timerId));
  }
  const t = normalizeTimer(body || {}, current);
  db.prepare('UPDATE timers SET name = ?, message = ?, interval_sec = ?, live_only = ? WHERE id = ? AND channel_id = ?')
    .run(t.name, t.message, t.interval_sec, t.live_only, timerId, channelId);
  return rowOut(db.prepare('SELECT * FROM timers WHERE id = ?').get(timerId));
}

function remove(channelId, timerId) {
  const result = db.prepare('DELETE FROM timers WHERE id = ? AND channel_id = ?').run(timerId, channelId);
  if (!result.changes) throw httpError(404, 'تایمر پیدا نشد');
  return true;
}

// Timers that are due right now, after the live_only filter. `now` is
// injectable for tests; defaults to Date.now().
function dueTimers(channelId, now = Date.now()) {
  const live = isLive(channelId);
  return db.prepare('SELECT * FROM timers WHERE channel_id = ? AND enabled = 1 ORDER BY id')
    .all(channelId)
    .filter((t) => t.live_only ? live : true)
    .filter((t) => now - Number(t.last_sent || 0) >= t.interval_sec * 1000)
    .filter(t => !t.min_messages || db.prepare(
      'SELECT COUNT(*) AS n FROM chat_messages WHERE channel_id = ? AND created_at > ? AND deleted = 0'
    ).get(channelId, t.last_sent || 0).n >= t.min_messages)
    .map(rowOut);
}

// Send every due timer through `send(channelId, message)` and stamp
// last_sent. `send` must return a promise (bot.say). A timer whose send
// fails keeps its old last_sent so it is retried on the next tick.
// Returns the list of timers that were sent.
async function runDue(channelId, send, now = Date.now()) {
  const sent = [];
  for (const t of dueTimers(channelId, now)) {
    await send(channelId, t.message);
    db.prepare('UPDATE timers SET last_sent = ? WHERE id = ?').run(now, t.id);
    sent.push(t);
  }
  return sent;
}

module.exports = { isLive, list, create, update, remove, dueTimers, runDue, MIN_INTERVAL_SEC, MAX_INTERVAL_SEC };
