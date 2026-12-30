// Dashboard popups are separate from the public header banner and from Telegram.
// Only a real authenticated user's identity may claim/dismiss a popup.
const crypto = require('crypto');
const db = require('./db');
const { httpError } = require('./errors');
const { planOfChannel } = require('./plans');

const AUDIENCES = ['all', 'free', 'pro', 'ultra'];
const TONES = ['news', 'update', 'maintenance', 'warning'];
const DURATION_HOURS = [1, 6, 24, 72, 168];
const LEASE_MS = 120000;
const TOKEN = /^[a-zA-Z0-9_-]{20,80}$/;

db.exec(`
  CREATE TABLE IF NOT EXISTS dashboard_announcements (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    request_key TEXT NOT NULL UNIQUE,
    fingerprint TEXT NOT NULL,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    audience TEXT NOT NULL,
    tone TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL,
    withdrawn_at INTEGER,
    actor TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS dashboard_announcements_active
    ON dashboard_announcements(withdrawn_at, expires_at, id);
  CREATE TABLE IF NOT EXISTS dashboard_announcement_receipts (
    announcement_id INTEGER NOT NULL REFERENCES dashboard_announcements(id),
    user_id INTEGER NOT NULL,
    claim_token TEXT NOT NULL,
    claim_until INTEGER NOT NULL,
    seen_at INTEGER,
    dismissed_at INTEGER,
    PRIMARY KEY(announcement_id, user_id)
  );
  CREATE INDEX IF NOT EXISTS dashboard_announcement_receipts_user
    ON dashboard_announcement_receipts(user_id, dismissed_at, claim_until);
`);

function fields(body) {
  const text = (v, max, label) => {
    if (typeof v !== 'string' || !v.trim() || v.trim().length > max ||
      /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(v)) {
      throw httpError(400, `${label} باید بین ۱ تا ${max} نویسه باشد.`);
    }
    return v.trim();
  };
  if (!AUDIENCES.includes(body?.audience) || !TONES.includes(body?.tone) ||
    !DURATION_HOURS.includes(body?.duration_hours)) throw httpError(400, 'مخاطب، سبک یا مدت نمایش نامعتبر است.');
  return {
    title: text(body.title, 100, 'عنوان'),
    message: text(body.message, 900, 'متن'),
    audience: body.audience,
    tone: body.tone,
    duration_hours: body.duration_hours,
  };
}

const publicItem = (r) => ({
  id: r.id, title: r.title, message: r.message, tone: r.tone,
  created_at: r.created_at, expires_at: r.expires_at,
});
function adminItem(id) {
  const row = db.prepare(`SELECT a.*,
    (SELECT COUNT(*) FROM dashboard_announcement_receipts r WHERE r.announcement_id=a.id AND r.seen_at IS NOT NULL) AS seen_count,
    (SELECT COUNT(*) FROM dashboard_announcement_receipts r WHERE r.announcement_id=a.id AND r.dismissed_at IS NOT NULL) AS dismissed_count
    FROM dashboard_announcements a WHERE id=?`).get(id);
  return row && { ...publicItem(row), audience: row.audience, withdrawn_at: row.withdrawn_at,
    seen_count: row.seen_count, dismissed_count: row.dismissed_count };
}

function list() {
  return db.prepare('SELECT id FROM dashboard_announcements ORDER BY id DESC LIMIT 50').all().map(r => adminItem(r.id));
}

const publish = db.transaction((body, actor, now = Date.now()) => {
  if (body?.confirm !== true || typeof body.request_key !== 'string' || !TOKEN.test(body.request_key)) {
    throw httpError(400, 'برای انتشار، پیش‌نمایش و تأیید نهایی الزامی است.');
  }
  const input = fields(body);
  const fingerprint = crypto.createHash('sha256').update(JSON.stringify(input)).digest('hex');
  const existing = db.prepare('SELECT id,fingerprint FROM dashboard_announcements WHERE request_key=?').get(body.request_key);
  if (existing) {
    if (existing.fingerprint !== fingerprint) throw httpError(409, 'پیش‌نمایش تغییر کرده است. دوباره تأیید کنید.');
    return { item: adminItem(existing.id), created: false };
  }
  const n = db.prepare('SELECT COUNT(*) AS n FROM dashboard_announcements WHERE withdrawn_at IS NULL AND expires_at>?').get(now).n;
  if (n >= 10) throw httpError(409, 'حداکثر ۱۰ اعلان فعال مجاز است؛ ابتدا یکی را متوقف کنید.');
  const result = db.prepare(`INSERT INTO dashboard_announcements
    (request_key,fingerprint,title,message,audience,tone,created_at,expires_at,actor)
    VALUES (?,?,?,?,?,?,?,?,?)`).run(body.request_key,fingerprint,input.title,input.message,input.audience,input.tone,
    now,now + input.duration_hours * 3600000, String(actor || 'مدیر سایت').slice(0,80));
  return { item: adminItem(Number(result.lastInsertRowid)), created: true };
});

function withdraw(id, now = Date.now()) {
  if (!adminItem(id)) throw httpError(404, 'اعلان پیدا نشد.');
  db.prepare('UPDATE dashboard_announcements SET withdrawn_at=COALESCE(withdrawn_at,?) WHERE id=?').run(now,id);
  return adminItem(id);
}

// Account identity (not a user-supplied ID); one receipt across that user's
// dashboard sessions, including choosing another channel as a moderator.
function recipient(req) {
  if (req.role === 'admin') return null; // never consume a streamer's receipt in view-as
  const id = req.role === 'moderator' ? req.moderatorId : req.channel?.id;
  if (!Number.isSafeInteger(id) || id <= 0 || !req.channel) return null;
  return { id, plan: planOfChannel(req.channel).id };
}
function requireToken(raw) {
  if (typeof raw !== 'string' || !TOKEN.test(raw)) throw httpError(400, 'شناسه نشست اعلان معتبر نیست.');
  return raw;
}

const claim = db.transaction((person, rawToken, now = Date.now()) => {
  if (!person) return null;
  const token = requireToken(rawToken);
  // Renew the current tab's claim if it is still eligible. A second tab
  // cannot claim this message until the lease expires (e.g. on a crash).
  const held = db.prepare(`SELECT a.* FROM dashboard_announcements a
    JOIN dashboard_announcement_receipts r ON r.announcement_id=a.id
    WHERE r.user_id=? AND r.claim_token=? AND r.dismissed_at IS NULL
    AND a.withdrawn_at IS NULL AND a.expires_at>? AND a.audience IN ('all',?)
    ORDER BY a.id DESC LIMIT 1`).get(person.id, token, now, person.plan);
  if (held) {
    db.prepare('UPDATE dashboard_announcement_receipts SET claim_until=? WHERE announcement_id=? AND user_id=?')
      .run(now+LEASE_MS,held.id,person.id);
    return publicItem(held);
  }
  // One popup at a time for an account, even when multiple tabs poll.
  const busy = db.prepare(`SELECT 1 FROM dashboard_announcement_receipts r JOIN dashboard_announcements a ON a.id=r.announcement_id
    WHERE r.user_id=? AND r.dismissed_at IS NULL AND r.claim_until>? AND a.withdrawn_at IS NULL AND a.expires_at>?
    AND a.audience IN ('all',?)`).get(person.id, now, now, person.plan);
  if (busy) return null;
  const next = db.prepare(`SELECT a.* FROM dashboard_announcements a LEFT JOIN dashboard_announcement_receipts r
    ON r.announcement_id=a.id AND r.user_id=?
    WHERE a.withdrawn_at IS NULL AND a.expires_at>? AND a.audience IN ('all',?)
    AND r.dismissed_at IS NULL AND (r.claim_until IS NULL OR r.claim_until<=?)
    ORDER BY a.id DESC LIMIT 1`).get(person.id,now,person.plan,now);
  if (!next) return null;
  db.prepare(`INSERT INTO dashboard_announcement_receipts(announcement_id,user_id,claim_token,claim_until)
    VALUES (?,?,?,?) ON CONFLICT(announcement_id,user_id) DO UPDATE SET claim_token=excluded.claim_token,claim_until=excluded.claim_until`)
    .run(next.id,person.id,token,now+LEASE_MS);
  return publicItem(next);
});

function receipt(person, id, rawToken, dismissed, now = Date.now()) {
  if (!person) throw httpError(403,'این اعلان برای نشست شما نیست.');
  const token = requireToken(rawToken);
  const row = db.prepare('SELECT claim_token FROM dashboard_announcement_receipts WHERE announcement_id=? AND user_id=?').get(id,person.id);
  if (!row || row.claim_token!==token) throw httpError(409,'این اعلان در نشست دیگری باز شده یا دیگر فعال نیست.');
  const action = dismissed
    ? 'seen_at=COALESCE(seen_at,?),dismissed_at=COALESCE(dismissed_at,?),claim_until=0'
    : 'seen_at=COALESCE(seen_at,?)';
  const args = dismissed ? [now,now] : [now];
  db.prepare(`UPDATE dashboard_announcement_receipts SET ${action} WHERE announcement_id=? AND user_id=? AND claim_token=?`)
    .run(...args,id,person.id,token);
  return {ok:true};
}

module.exports = {list,publish,withdraw,recipient,claim,receipt,LEASE_MS};
