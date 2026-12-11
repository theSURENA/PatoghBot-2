// Per-channel change history («تاریخچه تغییرات»): who logged in and what
// they changed. One row per meaningful action, shown in the dashboard so
// the streamer can see owner / moderator / admin activity on the channel.
// Never store secret values here (Donofa keys, tokens) — only that the
// action happened.
const db = require('./db');

const ROLE_LABELS = { owner: 'صاحب کانال', moderator: 'مادریتور', admin: 'ادمین سایت' };

function record(channelId, actor, actorRole, action, details = '') {
  const cid = Number(channelId);
  if (!Number.isSafeInteger(cid) || cid <= 0) return;
  try {
    db.prepare('INSERT INTO audit_log (channel_id, actor, actor_role, action, details, created_at) VALUES (?, ?, ?, ?, ?, ?)')
      .run(
        cid,
        String(actor || '').slice(0, 60),
        ROLE_LABELS[actorRole] ? actorRole : 'owner',
        String(action || '').slice(0, 60),
        String(details || '').slice(0, 300),
        Date.now(),
      );
  } catch {
    // History must never break the action it describes.
  }
}

function list(channelId, limit = 100) {
  const n = Math.max(1, Math.min(200, Number(limit) || 100));
  return db.prepare('SELECT id, actor, actor_role, action, details, created_at FROM audit_log WHERE channel_id = ? ORDER BY id DESC LIMIT ?')
    .all(channelId, n)
    .map((r) => ({ ...r, actor_role_label: ROLE_LABELS[r.actor_role] || r.actor_role }));
}

module.exports = { record, list, ROLE_LABELS };
