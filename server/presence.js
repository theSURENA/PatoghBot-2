// server/presence.js — bot-side chat-presence watch time.
//
// Kick has no watch-time endpoint, so PatoghBot counts presence itself:
// a minute counts for a user when the bot sees them chat while the
// channel's stream is live.
//
// Counting rule (live-only):
// - The live signal is the `live_state` table, read through
//   server/stream.js `snapshot(channelId).is_live`. server/poller.js
//   refreshes that row from Kick's /public/v1/channels (`stream.is_live`)
//   every 15 seconds, so the signal is at most ~15s stale.
// - recordChatActivity() counts NOTHING while the stream is offline:
//   a chat message seen outside a live stream is ignored, never stored.
// - While live, each user counts at most once per UTC minute bucket
//   (minute = floor(now / 60000)); any number of messages inside the
//   same minute still counts as exactly one minute.
// - Minutes are cumulative across streams: getWatchTime() is the total
//   number of distinct live minutes the user has ever been seen chatting.
//
// Storage: its own table `watch_presence` in the same SQLite database
// (created here with CREATE TABLE IF NOT EXISTS; server/db.js untouched).
// One row per (channel, user, minute) — the PRIMARY KEY itself is the
// dedupe, so a repeated message in the same minute can never double-count.
//
// NOTE: this is deliberately separate from the older loyalty counters in
// `users` (watch_minutes / watch_tickets, maintained by server/webhooks.js
// from last_seen gaps). Those stay untouched; a future merge can sum the
// two sources, but they must not be mixed silently — their counting rules
// differ (gap-based vs. minute-bucket).

const db = require('./db');
const stream = require('./stream');

db.exec(`
CREATE TABLE IF NOT EXISTS watch_presence (
  channel_id INTEGER NOT NULL,
  kick_user_id INTEGER NOT NULL,
  username TEXT NOT NULL,
  minute INTEGER NOT NULL,
  PRIMARY KEY (channel_id, kick_user_id, minute)
);
`);

// INSERT OR IGNORE: a repeat message in the same minute inserts nothing
// (changes = 0), so the PRIMARY KEY itself is the dedupe — the minute
// still counts exactly once. A renamed user keeps the old name on older
// minute rows, but getTopWatchers() always displays the name from the
// user's most recent counted minute, so the leaderboard stays fresh.
const recordStmt = db.prepare(`
INSERT OR IGNORE INTO watch_presence (channel_id, kick_user_id, username, minute)
VALUES (?, ?, ?, ?)
`);

function isLive(channelId) {
  try {
    return !!stream.snapshot(channelId).is_live;
  } catch {
    // No live signal (e.g. DB unreadable): count nothing rather than
    // guessing. A minute must be provably live to be counted.
    return false;
  }
}

// Record one chat sighting. Returns true when a new live minute was
// counted for the user, false when nothing was counted (offline stream,
// same minute as before, or invalid input). Never throws for bad input:
// the chat handler calls this on every message and must not break.
function recordChatActivity({ channelId, userId, username, now = Date.now() } = {}) {
  const cid = Number(channelId);
  const uid = Number(userId);
  const name = String(username || '').trim().slice(0, 100);
  const ts = Number(now);
  if (!Number.isSafeInteger(cid) || cid <= 0) return false;
  if (!Number.isSafeInteger(uid) || uid <= 0) return false;
  if (!name) return false;
  if (!Number.isFinite(ts) || ts <= 0) return false;
  if (!isLive(cid)) return false;
  const minute = Math.floor(ts / 60000);
  try {
    const result = recordStmt.run(cid, uid, name, minute);
    return result.changes > 0;
  } catch {
    return false;
  }
}

// Total live minutes a user has been seen chatting in this channel.
function getWatchTime(channelId, userId) {
  const cid = Number(channelId);
  const uid = Number(userId);
  if (!Number.isSafeInteger(cid) || cid <= 0) return 0;
  if (!Number.isSafeInteger(uid) || uid <= 0) return 0;
  const row = db.prepare('SELECT COUNT(*) AS n FROM watch_presence WHERE channel_id = ? AND kick_user_id = ?').get(cid, uid);
  return row ? Number(row.n) || 0 : 0;
}

// Top watchers of a channel, most minutes first. Ties break by username
// so the order is stable. `username` is the name from the user's most
// recent counted minute (a rename does not split one user into two rows).
function getTopWatchers(channelId, limit = 10) {
  const cid = Number(channelId);
  if (!Number.isSafeInteger(cid) || cid <= 0) return [];
  let n = Number(limit);
  if (!Number.isFinite(n)) n = 10;
  n = Math.max(1, Math.min(100, Math.floor(n)));
  return db.prepare(`
    SELECT w.kick_user_id AS userId,
      (SELECT w2.username FROM watch_presence w2
        WHERE w2.channel_id = w.channel_id AND w2.kick_user_id = w.kick_user_id
        ORDER BY w2.minute DESC LIMIT 1) AS username,
      COUNT(*) AS minutes
    FROM watch_presence w
    WHERE w.channel_id = ?
    GROUP BY w.kick_user_id
    ORDER BY minutes DESC, username ASC
    LIMIT ?
  `).all(cid, n).map((r) => ({ userId: r.userId, username: r.username, minutes: Number(r.minutes) || 0 }));
}

// Raw presence counts and bounded chat-gap estimates overlap. Use the larger
// signal for display only, before ranking. Never sum them or rewrite history.
function publicBoard(channelId,limit) {
  const exclude = require('./known-bots').knownBotExclusionSql('w.username');
  return db.prepare(`WITH viewers AS (
    SELECT channel_id,kick_user_id,username,COUNT(*) AS observed,MAX(minute) AS latest
    FROM watch_presence WHERE channel_id=? GROUP BY channel_id,kick_user_id
  )
  SELECT w.username, MAX(w.observed,COALESCE(u.watch_minutes,0)) AS minutes,
    COALESCE(u.points,0) AS points, COALESCE(u.streak_days,0) AS streak
  FROM viewers w LEFT JOIN users u USING(channel_id,kick_user_id)
  WHERE w.kick_user_id != COALESCE((SELECT kick_user_id FROM bot_account WHERE id=1),-1)
    AND ${exclude.sql}
  ORDER BY minutes DESC, w.username LIMIT ?`).all(channelId,...exclude.params,limit);
}
module.exports = { recordChatActivity, getWatchTime, getTopWatchers, publicBoard };
