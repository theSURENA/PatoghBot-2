const crypto = require('crypto');
const db = require('./db');
const { httpError } = require('./errors');

const TTL = 10 * 60_000;
const hash = value => crypto.createHash('sha256').update(value).digest('hex');
const normalize = value => {
  if (typeof value !== 'string') return null;
  const name = value.trim().replace(/^@/, '');
  // Telegram usernames are ASCII, case-insensitive. No URL or numeric ID.
  return /^[a-z][a-z0-9_]{3,31}$/i.test(name) ? name.toLowerCase() : null;
};

db.exec(`CREATE TABLE IF NOT EXISTS telegram_username_challenges (
  channel_id INTEGER PRIMARY KEY REFERENCES channels(id) ON DELETE CASCADE,
  session_hash TEXT NOT NULL,
  username TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  sender_id TEXT,
  proof_hash TEXT,
  proof_issued_at INTEGER,
  sends INTEGER NOT NULL DEFAULT 0,
  attempts INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS telegram_username_challenges_name ON telegram_username_challenges(username, expires_at);`);

function cancel(channelId) {
  db.prepare('DELETE FROM telegram_username_challenges WHERE channel_id=?').run(channelId);
}
function cancelForSession(channelId, sessionToken) {
  if (sessionToken) db.prepare('DELETE FROM telegram_username_challenges WHERE channel_id=? AND session_hash=?').run(channelId, hash(sessionToken));
  return { ok: true };
}
function isBound(actor) {
  return db.prepare('SELECT 1 FROM telegram_links WHERE chat_id=? OR owner_tg_user_id=? LIMIT 1').get(actor, actor)
    || db.prepare('SELECT 1 FROM moderators WHERE telegram_user_id=? LIMIT 1').get(actor);
}
function begin(channelId, sessionToken, rawName) {
  const username = normalize(rawName);
  if (!username || !sessionToken) throw httpError(400, 'نام کاربری معتبر تلگرام را وارد کنید؛ نه شماره یا لینک.');
  const now = Date.now();
  if (db.prepare('SELECT 1 FROM telegram_links WHERE channel_id=?').get(channelId))
    throw httpError(409, 'برای اتصال حساب تازه، ابتدا اتصال قبلی را قطع کنید.');
  db.transaction(() => {
    db.prepare('DELETE FROM telegram_username_challenges WHERE expires_at<=?').run(now);
    cancel(channelId);
    db.prepare("DELETE FROM telegram_link_codes WHERE channel_id=? AND role='owner'").run(channelId);
    db.prepare('INSERT INTO telegram_username_challenges (channel_id, session_hash, username, expires_at) VALUES (?,?,?,?)')
      .run(channelId, hash(sessionToken), username, now + TTL);
  })();
  return { username, issued_at: now, expires_at: now + TTL };
}

// Called only on authenticated Telegram Bot API events, not dashboard input.
// Username never grants access. The proof must return to the initiating session.
function proofForStart(chatId, meta) {
  const actor = String(meta.fromUserId ?? '');
  const username = normalize(meta.fromUsername);
  if (meta.chatType !== 'private' || meta.fromIsBot !== false || !/^[1-9]\d{0,15}$/.test(actor)
      || actor !== String(chatId) || !username) return null;
  const now = Date.now();
  return db.transaction(() => {
    db.prepare('DELETE FROM telegram_username_challenges WHERE expires_at<=?').run(now);
    const matches = db.prepare('SELECT * FROM telegram_username_challenges WHERE username=? AND expires_at>? LIMIT 2')
      .all(username, now);
    if (matches.length !== 1 || isBound(actor)) return null;
    const row = matches[0];
    if (row.sends >= 4 || (row.proof_issued_at && now - row.proof_issued_at < 20_000)
        || (row.sender_id && row.sender_id !== actor)) return null;
    // Pin immutable sender ID after first proof; a recycled username cannot replace it.
    const proof = crypto.randomBytes(16).toString('hex');
    db.prepare('UPDATE telegram_username_challenges SET sender_id=?,proof_hash=?,proof_issued_at=?,sends=sends+1 WHERE channel_id=?')
      .run(actor, hash(proof), now, row.channel_id);
    return proof;
  })();
}

function confirm(channelId, sessionToken, proof) {
  const now = Date.now();
  const result = db.transaction(() => {
    const row = db.prepare('SELECT * FROM telegram_username_challenges WHERE channel_id=?').get(channelId);
    if (!sessionToken || !row || row.session_hash !== hash(sessionToken) || row.expires_at <= now)
      return 'invalid';
    if (row.attempts >= 5) return 'locked';
    if (!row.sender_id || !row.proof_hash || typeof proof !== 'string' || !/^[a-f0-9]{32}$/i.test(proof.trim())
      || !crypto.timingSafeEqual(Buffer.from(row.proof_hash, 'hex'), Buffer.from(hash(proof.trim().toLowerCase()), 'hex'))) {
      db.prepare('UPDATE telegram_username_challenges SET attempts=attempts+1 WHERE channel_id=?').run(channelId);
      return 'invalid';
    }
    // Re-check ambiguity and account ownership at the moment of committing.
    const matches = db.prepare('SELECT channel_id FROM telegram_username_challenges WHERE username=? AND expires_at>? LIMIT 2')
      .all(row.username, now);
    if (matches.length !== 1 || matches[0].channel_id !== channelId || isBound(row.sender_id)
      || db.prepare('SELECT 1 FROM telegram_links WHERE channel_id=?').get(channelId)) {
      cancel(channelId);
      return 'conflict';
    }
    db.prepare('INSERT INTO telegram_links (channel_id,chat_id,owner_tg_user_id,linked_at) VALUES (?,?,?,?)')
      .run(channelId, row.sender_id, row.sender_id, now);
    db.prepare("DELETE FROM telegram_link_codes WHERE channel_id=? AND role='owner'").run(channelId);
    cancel(channelId);
    return 'ok';
  })();
  if (result === 'conflict') throw httpError(409, 'اتصال امن ممکن نیست؛ اتصال قدیمی را بررسی کنید یا از روش لینک مستقیم استفاده کنید.');
  if (result === 'locked') throw httpError(429, 'تلاش‌های تأیید بیش از حد بود؛ درخواست تازه بسازید.');
  if (result !== 'ok') throw httpError(400, 'کد تأیید اشتباه یا منقضی است؛ Start را در ربات بزنید و کد همان حساب را وارد کنید.');
  return { ok: true, linked_at: now };
}

module.exports = { begin, confirm, cancel, cancelForSession, proofForStart };
