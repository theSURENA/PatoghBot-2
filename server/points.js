const db = require('./db');
const { httpError } = require('./errors');
const knownBots = require('./known-bots');

const MAX_GIFT = 1000;
const levelOf = (experience) => Math.floor(Math.max(0, Number(experience) || 0) / 100) + 1;

// ---------------------------------------------------------------------------
// Points earning / balance (per channel, per user).
//
// Earning itself happens in webhooks.js onChat: +1 point (and +1 XP) per
// chat message while a live session is open, at most once per 5 minutes
// (POINT_GAP_MS), plus one watch ticket per 10 active minutes. The helpers
// below are the read/write API for the same rows: awardPoints is the single
// place other modules (games, raffles, admin grants) add points, and it
// always journals a row in point_transactions so every balance change is
// auditable.
// ---------------------------------------------------------------------------

function getBalance(channelId, kickUserId) {
  const row = db.prepare(`SELECT kick_user_id, username, points, experience, streak_days, streak_day,
    watch_tickets, watch_minutes, watch_progress_ms, first_seen, last_seen
    FROM users WHERE channel_id = ? AND kick_user_id = ?`).get(channelId, kickUserId);
  if (!row) return null;
  return { ...row, level: levelOf(row.experience) };
}

// Add points (and the same amount of XP) to a user, creating the user row
// when it does not exist yet. `type` is the point_transactions type
// ('earn', 'bonus', 'admin_grant', ...). Returns the new balance.
// Throws 400 for a non-positive or unsafe amount.
function awardPoints(channelId, kickUserId, username, amount, type = 'earn', note = '') {
  const uid = Number(kickUserId);
  if (!Number.isSafeInteger(uid) || uid <= 0) throw httpError(400, 'شناسه کاربری معتبر نیست');
  if (!Number.isSafeInteger(amount) || amount < 1) throw httpError(400, 'مقدار سکه باید عدد صحیح مثبت باشد');
  const name = String(username || '').trim().slice(0, 30);
  if (!name) throw httpError(400, 'نام کاربری لازم است');
  const now = Date.now();
  const apply = db.transaction(() => {
    db.prepare(`INSERT INTO users (channel_id, kick_user_id, username, points, experience, first_seen, last_seen)
      VALUES (?, ?, ?, 0, 0, ?, ?)
      ON CONFLICT(channel_id, kick_user_id) DO UPDATE SET username = excluded.username`)
      .run(channelId, uid, name, now, now);
    const user = db.prepare('SELECT points FROM users WHERE channel_id = ? AND kick_user_id = ?').get(channelId, uid);
    if (user.points > Number.MAX_SAFE_INTEGER - amount) throw httpError(409, 'موجودی بیش از حد مجاز است');
    db.prepare('UPDATE users SET points = points + ?, experience = experience + ?, last_seen = ? WHERE channel_id = ? AND kick_user_id = ?')
      .run(amount, amount, now, channelId, uid);
    db.prepare('INSERT INTO point_transactions (channel_id, kick_user_id, delta, type, note, created_at) VALUES (?, ?, ?, ?, ?, ?)')
      .run(channelId, uid, amount, type, String(note || '').slice(0, 200), now);
  });
  apply();
  return getBalance(channelId, uid);
}

// Recent point history for one user (newest first). Used by the dashboard
// and by the reports section.
function getHistory(channelId, kickUserId, limit = 20) {
  const n = Math.max(1, Math.min(100, Number(limit) || 20));
  return db.prepare('SELECT id, delta, type, note, created_at FROM point_transactions WHERE channel_id = ? AND kick_user_id = ? ORDER BY id DESC LIMIT ?')
    .all(channelId, kickUserId, n);
}

// ---------------------------------------------------------------------------
// Streak rule (implemented in webhooks.js onChat; documented here so the
// rule lives next to the loyalty API).
//
// A streak counts ONLY on nights the streamer is live:
//  * the user chats during a live session on Tehran day D  -> streak_day = D
//    and streak_days +1 (or 1 when starting fresh);
//  * a night with NO stream neither extends the streak (no +1 for that
//    night) nor breaks it (the next live night continues from the old
//    count, it does not reset to 1);
//  * the streak resets to 1 only when the user misses a night on which the
//    streamer WAS live (a stream_sessions row overlaps the gap between the
//    previous streak day and today).
// Live signal source: stream_sessions rows, written by stream.setState()
// from the Kick webhook / poller sync (live_state). If there is no live
// signal at all (no session), no points and no streak are recorded.
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Leaderboard — fully English, Latin digits, the bot is never listed.
//
// The bot row is excluded with the same bot_account check bot.js uses for
// its chat replies. Output is a plain English string so the commands agent
// can send it to chat verbatim; numbers are formatted with en-US grouping
// (Latin digits only). kinds: 'points' | 'experience' | 'streak' | 'watchtime'.
// ---------------------------------------------------------------------------

const LEADERBOARD_KINDS = {
  points: { column: 'points', title: 'Top Points', unit: 'points', empty: 'No points recorded yet' },
  experience: { column: 'experience', title: 'Top XP', unit: 'XP', empty: 'No XP recorded yet' },
  streak: { column: 'streak_days', title: 'Top Streaks', unit: 'days', empty: 'No streaks recorded yet' },
  watchtime: { column: 'MAX(watch_minutes, watch_tickets * 10 + CAST(watch_progress_ms / 60000 AS INTEGER))', title: 'Top Watch Time', unit: 'min', empty: 'No watch time recorded yet' },
};

const fmtNum = (n) => Math.round(Number(n) || 0).toLocaleString('en-US');

function topUsers(channelId, kind = 'points', limit = 10) {
  const spec = LEADERBOARD_KINDS[kind];
  if (!spec) throw httpError(400, 'نوع لیدربورد معتبر نیست');
  const n = Math.max(1, Math.min(50, Number(limit) || 10));
  return db.prepare(`SELECT username, ${spec.column} AS score FROM users
    WHERE channel_id = ? AND kick_user_id != COALESCE((SELECT kick_user_id FROM bot_account WHERE id = 1), -1)
      AND ${knownBots.knownBotExclusionSql().sql} AND (${spec.column}) > 0
    ORDER BY score DESC, last_seen ASC, LOWER(username) ASC LIMIT ?`).all(channelId, ...knownBots.knownBotExclusionSql().params, n);
}

function leaderboard(channelId, kind = 'points', limit = 5) {
  const spec = LEADERBOARD_KINDS[kind];
  if (!spec) throw httpError(400, 'نوع لیدربورد معتبر نیست');
  // A zero score is "no record yet", not a leaderboard entry.
  const rows = topUsers(channelId, kind, limit).filter((r) => Number(r.score) > 0);
  if (!rows.length) return spec.empty;
  return `${spec.title}: ${rows.map((r, i) => `${i + 1}. @${r.username} - ${fmtNum(r.score)} ${spec.unit}`).join(' | ')}`;
}

function transfer(channelId, senderId, recipientName, amount) {
  const username = String(recipientName || '').trim().replace(/^@/, '');
  if (!/^[a-z0-9_]{1,30}$/i.test(username)) throw httpError(400, 'نام کاربری مقصد معتبر نیست');
  if (!Number.isSafeInteger(amount) || amount < 1 || amount > MAX_GIFT) {
    throw httpError(400, `مقدار انتقال باید عدد صحیح بین ۱ تا ${MAX_GIFT} سکه باشد`);
  }

  const movePoints = db.transaction(() => {
    const sender = db.prepare('SELECT username, points FROM users WHERE channel_id = ? AND kick_user_id = ?').get(channelId, senderId);
    if (!sender) throw httpError(409, 'ابتدا در چت کانال فعالیت کنید تا سکه ثبت شود');
    const recipient = db.prepare('SELECT kick_user_id, username, points FROM users WHERE channel_id = ? AND username = ? COLLATE NOCASE').get(channelId, username);
    if (!recipient) throw httpError(404, 'کاربر مقصد در این کانال پیدا نشد');
    if (Number(recipient.kick_user_id) === Number(senderId)) throw httpError(400, 'نمی‌توانید سکه را به خودتان منتقل کنید');
    const bot = db.prepare('SELECT kick_user_id FROM bot_account WHERE id = 1').get();
    if (knownBots.isKnownBotUsername(recipient.username) || knownBots.isKnownBotUsername(sender.username)) throw httpError(400,'انتقال برای ربات مجاز نیست');
    if (bot && Number(recipient.kick_user_id) === Number(bot.kick_user_id)) throw httpError(400, 'انتقال سکه به ربات مجاز نیست');
    if (sender.points < amount) throw httpError(409, 'سکه کافی برای انتقال ندارید');
    if (recipient.points > Number.MAX_SAFE_INTEGER - amount) throw httpError(409, 'موجودی مقصد بیش از حد مجاز است');

    const debit = db.prepare('UPDATE users SET points = points - ? WHERE channel_id = ? AND kick_user_id = ? AND points >= ?')
      .run(amount, channelId, senderId, amount);
    if (!debit.changes) throw httpError(409, 'سکه کافی برای انتقال ندارید');
    db.prepare('UPDATE users SET points = points + ? WHERE channel_id = ? AND kick_user_id = ?').run(amount, channelId, recipient.kick_user_id);
    const addTransaction = db.prepare('INSERT INTO point_transactions (channel_id, kick_user_id, delta, type, note, created_at) VALUES (?, ?, ?, ?, ?, ?)');
    const now = Date.now();
    addTransaction.run(channelId, senderId, -amount, 'transfer_out', recipient.username, now);
    addTransaction.run(channelId, recipient.kick_user_id, amount, 'transfer_in', sender.username, now);
    return { sender: sender.username, recipient: recipient.username, amount };
  });
  return movePoints();
}

// Dashboard points management (owner / moderator / admin): add or remove
// points for a known chatter by username. Balance never goes below zero;
// the journal records the delta actually applied.
function adjustPoints(channelId, username, delta, note = '') {
  const name = String(username || '').trim().replace(/^@/, '').slice(0, 30);
  if (!name) throw httpError(400, 'نام کاربری لازم است');
  if (!Number.isSafeInteger(delta) || delta === 0 || Math.abs(delta) > 1000000) {
    throw httpError(400, 'مقدار تغییر سکه باید عدد صحیح غیرصفر (حداکثر ۱٬۰۰۰٬۰۰۰) باشد');
  }
  const user = db.prepare('SELECT kick_user_id, username, points FROM users WHERE channel_id = ? AND username = ? COLLATE NOCASE')
    .get(channelId, name);
  if (!user) throw httpError(404, 'این کاربر هنوز در این کانال سکه‌ای ندارد');
  if (knownBots.isKnownBotUsername(user.username)) throw httpError(400,'تغییر سکه ربات مجاز نیست');
  const applied = delta > 0 ? delta : -Math.min(user.points, -delta);
  if (applied !== 0) {
    const now = Date.now();
    db.transaction(() => {
      db.prepare('UPDATE users SET points = points + ? WHERE channel_id = ? AND kick_user_id = ?')
        .run(applied, channelId, user.kick_user_id);
      db.prepare('INSERT INTO point_transactions (channel_id, kick_user_id, delta, type, note, created_at) VALUES (?, ?, ?, ?, ?, ?)')
        .run(channelId, user.kick_user_id, applied, 'admin_grant', String(note || '').slice(0, 200), now);
    })();
  }
  return { username: user.username, applied, points: user.points + applied };
}

module.exports = { MAX_GIFT, levelOf, transfer, getBalance, awardPoints, adjustPoints, getHistory, topUsers, leaderboard, LEADERBOARD_KINDS };
