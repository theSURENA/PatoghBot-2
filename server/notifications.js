// اعلان‌های استریمرها — ذخیره، لیست و خوانده‌شده‌کردن در SQLite.
// جدول‌ها اینجا با CREATE TABLE IF NOT EXISTS ساخته می‌شوند تا ماژول مستقل
// بماند؛ db.js دست نخورده است.
// channel_id برابر NULL یعنی اعلان همگانی (برای همه استریمرها).
// خوانده‌شدن هر اعلان برای هر کانال جداگانه در notification_reads ثبت می‌شود.

const express = require('express');
const db = require('./db');

db.exec(`
CREATE TABLE IF NOT EXISTS notifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  channel_id INTEGER,
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  kind TEXT NOT NULL DEFAULT 'info',
  actor TEXT NOT NULL DEFAULT 'مالک سایت',
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS notifications_channel_time ON notifications(channel_id, id DESC);
CREATE TABLE IF NOT EXISTS notification_reads (
  notification_id INTEGER NOT NULL,
  channel_id INTEGER NOT NULL,
  read_at INTEGER NOT NULL,
  PRIMARY KEY (notification_id, channel_id)
);
`);

const KINDS = new Set(['info', 'warning', 'update']);

function createNotification({ channelId = null, title, body = '', kind = 'info', actor = 'مالک سایت' }) {
  const cleanTitle = String(title || '').trim().slice(0, 140);
  const cleanBody = String(body || '').trim().slice(0, 1000);
  if (!cleanTitle) throw Object.assign(new Error('عنوان اعلان نمی‌تواند خالی باشد'), { httpStatus: 400 });
  const safeKind = KINDS.has(kind) ? kind : 'info';
  const info = db.prepare(
    'INSERT INTO notifications (channel_id, title, body, kind, actor, created_at) VALUES (?, ?, ?, ?, ?, ?)',
  ).run(channelId || null, cleanTitle, cleanBody, safeKind, String(actor || 'مالک سایت').slice(0, 60), Date.now());
  return Number(info.lastInsertRowid);
}

// اعلان‌های یک کانال: همگانی + مخصوص خودش، جدیدترین اول.
function listForChannel(channelId, { limit = 20 } = {}) {
  const safeLimit = Math.min(Math.max(1, Number(limit) || 20), 50);
  const rows = db.prepare(`
    SELECT n.id, n.title, n.body, n.kind, n.actor, n.created_at,
      CASE WHEN r.read_at IS NOT NULL THEN 1 ELSE 0 END AS is_read
    FROM notifications n
    LEFT JOIN notification_reads r ON r.notification_id = n.id AND r.channel_id = ?
    WHERE n.channel_id IS NULL OR n.channel_id = ?
    ORDER BY n.id DESC LIMIT ?
  `).all(channelId, channelId, safeLimit);
  return rows.map((r) => ({ ...r, is_read: Boolean(r.is_read) }));
}

function unreadCount(channelId) {
  return db.prepare(`
    SELECT COUNT(*) AS n FROM notifications n
    LEFT JOIN notification_reads r ON r.notification_id = n.id AND r.channel_id = ?
    WHERE (n.channel_id IS NULL OR n.channel_id = ?) AND r.read_at IS NULL
  `).get(channelId, channelId).n;
}

function markRead(channelId, notificationId) {
  const row = db.prepare('SELECT id FROM notifications WHERE id = ? AND (channel_id IS NULL OR channel_id = ?)')
    .get(notificationId, channelId);
  if (!row) return false;
  db.prepare('INSERT OR IGNORE INTO notification_reads (notification_id, channel_id, read_at) VALUES (?, ?, ?)')
    .run(notificationId, channelId, Date.now());
  return true;
}

function markAllRead(channelId) {
  const rows = db.prepare('SELECT id FROM notifications WHERE channel_id IS NULL OR channel_id = ?').all(channelId);
  const now = Date.now();
  const stmt = db.prepare('INSERT OR IGNORE INTO notification_reads (notification_id, channel_id, read_at) VALUES (?, ?, ?)');
  for (const r of rows) stmt.run(r.id, channelId, now);
  return rows.length;
}

// لیست اخیر برای پنل ادمین (همه اعلان‌های ارسالی).
function listRecent({ limit = 20 } = {}) {
  const safeLimit = Math.min(Math.max(1, Number(limit) || 20), 50);
  return db.prepare(`
    SELECT n.id, n.channel_id, c.username AS channel_username, n.title, n.body, n.kind, n.actor, n.created_at
    FROM notifications n LEFT JOIN channels c ON c.id = n.channel_id
    ORDER BY n.id DESC LIMIT ?
  `).all(safeLimit);
}

function channelIdOf(req) {
  try {
    const session = require('./session');
    const sess = session.sessionOf(req);
    if (sess && sess.channel_id) return sess.channel_id;
  } catch {}
  return null;
}

function createRouter() {
  const router = express.Router();

  // اندپوینت‌های عمومی خواندن اعلان‌ها (سشن استریمر/مادریتور لازم است).
  router.get('/', (req, res) => {
    const channelId = channelIdOf(req);
    if (!channelId) return res.status(401).json({ error: 'not_logged_in', message: 'برای دیدن اعلان‌ها وارد شوید' });
    res.setHeader('Cache-Control', 'no-store');
    res.json({ items: listForChannel(channelId, { limit: req.query.limit }), unread: unreadCount(channelId) });
  });

  router.get('/unread-count', (req, res) => {
    const channelId = channelIdOf(req);
    if (!channelId) return res.status(401).json({ error: 'not_logged_in', message: 'برای دیدن اعلان‌ها وارد شوید' });
    res.setHeader('Cache-Control', 'no-store');
    res.json({ unread: unreadCount(channelId) });
  });

  router.post('/:id/read', (req, res) => {
    const channelId = channelIdOf(req);
    if (!channelId) return res.status(401).json({ error: 'not_logged_in', message: 'برای دیدن اعلان‌ها وارد شوید' });
    const ok = markRead(channelId, Number(req.params.id) || 0);
    if (!ok) return res.status(404).json({ error: 'not_found', message: 'اعلان پیدا نشد' });
    res.json({ ok: true, unread: unreadCount(channelId) });
  });

  router.post('/read-all', (req, res) => {
    const channelId = channelIdOf(req);
    if (!channelId) return res.status(401).json({ error: 'not_logged_in', message: 'برای دیدن اعلان‌ها وارد شوید' });
    markAllRead(channelId);
    res.json({ ok: true, unread: 0 });
  });

  return router;
}

module.exports = {
  router: createRouter(),
  createRouter,
  createNotification,
  listForChannel,
  unreadCount,
  markRead,
  markAllRead,
  listRecent,
};
