// !باگ — a chatter reports a bug from chat; the report (with the recent
// chat context and stream state) lands in the admin panel. Rate-limited
// per user per channel so chat cannot flood the panel.
const db = require('./db');

const RATE_LIMIT_MS = 5 * 60e3;
const CONTEXT_LIMIT = 15;

function createReport(channelId, sender, note) {
  const now = Date.now();
  const last = db.prepare('SELECT created_at FROM bug_reports WHERE channel_id = ? AND sender_id = ? ORDER BY id DESC LIMIT 1')
    .get(channelId, sender.id);
  if (last && now - last.created_at < RATE_LIMIT_MS) {
    return { ok: false, retryAfterSec: Math.ceil((RATE_LIMIT_MS - (now - last.created_at)) / 1000) };
  }
  const channel = db.prepare('SELECT slug FROM channels WHERE id = ?').get(channelId);
  // The command message itself is already in chat_messages (webhooks
  // inserts before runCommand), so this window includes it.
  const context = db.prepare(`SELECT username, content, created_at FROM chat_messages
    WHERE channel_id = ? AND deleted = 0 ORDER BY created_at DESC, rowid DESC LIMIT ?`)
    .all(channelId, CONTEXT_LIMIT)
    .reverse()
    .map((m) => ({ username: m.username, content: String(m.content).slice(0, 500), created_at: m.created_at }));
  const state = db.prepare('SELECT is_live, title, category_name, viewers FROM live_state WHERE channel_id = ?').get(channelId) || {};
  const info = db.prepare(`INSERT INTO bug_reports
    (channel_id, channel_slug, sender_id, sender_username, note, context, stream_state, status, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, 'open', ?)`)
    .run(
      channelId,
      channel?.slug || '',
      Number(sender.id) || null,
      String(sender.username || '').slice(0, 60),
      String(note || '').trim().slice(0, 300),
      JSON.stringify(context),
      JSON.stringify({
        is_live: !!state.is_live,
        title: state.title || null,
        category_name: state.category_name || null,
        viewers: state.viewers || 0,
      }),
      now,
    );
  return { ok: true, id: Number(info.lastInsertRowid) };
}

function parseJson(text, fallback) {
  try { return JSON.parse(text); } catch { return fallback; }
}

function listReports({ status = '', limit = 50 } = {}) {
  const n = Math.max(1, Math.min(200, Number(limit) || 50));
  const rows = status === 'open' || status === 'resolved'
    ? db.prepare('SELECT * FROM bug_reports WHERE status = ? ORDER BY id DESC LIMIT ?').all(status, n)
    : db.prepare('SELECT * FROM bug_reports ORDER BY id DESC LIMIT ?').all(n);
  return rows.map((r) => ({
    id: r.id,
    channel_id: r.channel_id,
    channel_slug: r.channel_slug,
    sender_username: r.sender_username,
    note: r.note,
    context: parseJson(r.context, []),
    stream_state: parseJson(r.stream_state, {}),
    status: r.status,
    created_at: r.created_at,
    resolved_at: r.resolved_at,
    resolved_by: r.resolved_by,
  }));
}

function openCount() {
  return db.prepare("SELECT COUNT(*) AS n FROM bug_reports WHERE status = 'open'").get().n;
}

function resolveReport(id, actor) {
  const info = db.prepare("UPDATE bug_reports SET status = 'resolved', resolved_at = ?, resolved_by = ? WHERE id = ? AND status = 'open'")
    .run(Date.now(), String(actor || '').slice(0, 60), Number(id) || 0);
  return info.changes > 0;
}

module.exports = { createReport, listReports, openCount, resolveReport, RATE_LIMIT_MS, CONTEXT_LIMIT };
