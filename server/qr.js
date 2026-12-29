// QR login: the desktop shows a short-lived code; the phone approves it with its own Kick login.
// The desktop waits for the mobile authorization result.
const crypto = require('crypto');
const express = require('express');
const QRCode = require('qrcode');
const config = require('./config');
const db = require('./db');
const session = require('./session');
const { rateLimit } = require('./ratelimit');
const { httpError } = require('./errors');
const { log } = require('./log');

const router = express.Router();
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const str = (v, max) => String(v ?? '').trim().slice(0, max);

const TTL_MS = 2 * 60e3;
// Opening the QR page on the phone extends the code by one TTL so the Kick
// OAuth round-trip cannot outlive it — capped at 10 minutes from creation,
// after which the desktop's rotating code has long replaced it anyway.
const MAX_LIFETIME_MS = 10 * 60e3;
// 8 chars, URL-safe, no look-alikes (no 0/O, 1/I/L) so the plain-text code is easy to type.
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CODE_RE = /^[A-HJ-NP-Z2-9]{8}$/;

// The phone sets this cookie before Kick OAuth so the callback can send it back to the same QR page.
const QR_RETURN_COOKIE = 'pb_qr_return';
const QR_RETURN_RE = /^\/qr\.html\?code=[A-HJ-NP-Z2-9]{8}$/;
const clearReturnCookie = `${QR_RETURN_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax`;

function requestOrigin(req) {
  const host = String(req.get('x-forwarded-host') || req.get('host') || '').split(',')[0].trim();
  if (host) {
    const xfProto = String(req.get('x-forwarded-proto') || '').split(',')[0].trim().toLowerCase();
    const isLocal = /^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(host);
    const proto = xfProto || (req.secure || (!isLocal && /\.run\.app$/i.test(host)) ? 'https' : (req.protocol || 'http'));
    return `${proto}://${host}`;
  }
  return config.publicUrl;
}

function qrReturnPath(req) {
  const header = req.headers.cookie || '';
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === QR_RETURN_COOKIE) {
      const value = decodeURIComponent(part.slice(i + 1).trim());
      return QR_RETURN_RE.test(value) ? value : null;
    }
  }
  return null;
}

function newCode() {
  // 256 % 32 === 0, so the modulo is unbiased.
  const bytes = crypto.randomBytes(8);
  let code = '';
  for (let i = 0; i < 8; i += 1) code += CODE_ALPHABET[bytes[i] % 32];
  return code;
}

function createCode() {
  const now = Date.now();
  const code = newCode();
  const pollToken = crypto.randomBytes(32).toString('base64url');
  db.prepare(`INSERT INTO qr_codes (code, channel_id, poll_token, status, created_at, expires_at)
    VALUES (?, NULL, ?, 'pending', ?, ?)`)
    .run(code, pollToken, now, now + TTL_MS);
  return { code, pollToken, createdAt: now, expiresAt: now + TTL_MS };
}

function pruneExpired() {
  db.prepare("DELETE FROM qr_codes WHERE expires_at < ?").run(Date.now());
}

function findCode(code) {
  return db.prepare('SELECT * FROM qr_codes WHERE code = ?').get(code) || null;
}

// Single-use: only a pending, unexpired row flips to approved, and only once.
function approveCode(code, channelId) {
  const r = db.prepare("UPDATE qr_codes SET status = 'approved', channel_id = ? WHERE code = ? AND status = 'pending' AND expires_at > ?")
    .run(channelId, code, Date.now());
  return r.changes === 1;
}

// Extend a still-pending code (phone opened the QR page). Returns the new
// expiry, or null when the code is dead / already at the lifetime cap.
function extendCode(code, now = Date.now()) {
  const row = findCode(code);
  if (!row || row.status !== 'pending' || row.expires_at <= now) return null;
  const expiresAt = Math.min(now + TTL_MS, row.created_at + MAX_LIFETIME_MS);
  if (expiresAt <= row.expires_at) return row.expires_at;
  const r = db.prepare("UPDATE qr_codes SET expires_at = ? WHERE code = ? AND status = 'pending' AND expires_at > ?")
    .run(expiresAt, code, now);
  return r.changes === 1 ? expiresAt : null;
}

function cancelCode(code) {
  const r = db.prepare("UPDATE qr_codes SET status = 'expired' WHERE code = ? AND status = 'pending'").run(code);
  return r.changes === 1;
}

function pollStatus(pollToken) {
  const row = db.prepare('SELECT * FROM qr_codes WHERE poll_token = ?').get(pollToken);
  if (!row) return { status: 'not_found' };
  if (row.expires_at <= Date.now()) return { status: 'expired' };
  if (row.status === 'approved') return { status: 'approved', channelId: row.channel_id };
  if (row.status === 'expired') return { status: 'expired' };
  return { status: 'pending', expiresAt: row.expires_at };
}

function consumeApproved(pollToken) {
  db.prepare("DELETE FROM qr_codes WHERE poll_token = ? AND status = 'approved'").run(pollToken);
}

const createLimit = rateLimit({ windowMs: 60e3, max: 20 });
const infoLimit = rateLimit({ windowMs: 60e3, max: 30 });
const pollLimit = rateLimit({ windowMs: 60e3, max: 40 });
const actionLimit = rateLimit({ windowMs: 60e3, max: 20 });

function requireOwner(req, res, next) {
  const sess = session.sessionOf(req);
  if (!sess || !sess.channel_id) return res.status(401).json({ error: 'unauthorized', message: 'اول با حساب استریم وارد شوید' });
  if (sess.role !== 'owner' && sess.role !== 'admin') return res.status(403).json({ error: 'forbidden', message: 'فقط صاحب کانال می‌تواند ورود با QR را تأیید یا لغو کند' });
  req.channelId = sess.channel_id;
  next();
}

router.post('/create', createLimit, wrap(async (req, res) => {
  pruneExpired();
  const c = createCode();
  const url = `${requestOrigin(req)}/qr.html?code=${c.code}`;
  const qr = await QRCode.toDataURL(url, { errorCorrectionLevel: 'M', margin: 1, width: 256 });
  res.json({ code: c.code, url, qr, poll_token: c.pollToken, expires_at: c.expiresAt });
}));

router.post('/status', pollLimit, (req, res) => {
  const token = str(req.body?.poll_token, 128);
  const s = pollStatus(token);
  if (s.status === 'not_found') return res.status(404).json({ error: 'not_found', message: 'کد پیدا نشد' });
  if (s.status === 'expired') return res.json({ status: 'expired' });
  if (s.status === 'pending') return res.json({ status: 'pending', expires_at: s.expiresAt });
  // Approved: the desktop collects its session here, exactly once. The poll token is the proof.
  const channel = db.prepare('SELECT id FROM channels WHERE id = ?').get(s.channelId);
  if (!channel) {
    consumeApproved(token);
    return res.json({ status: 'expired' });
  }
  consumeApproved(token);
  res.setHeader('Set-Cookie', session.setCookie(req, session.createSession(channel.id)));
  log('info', 'qr', 'ورود با QR کد کامل شد', channel.id);
  res.json({ status: 'approved' });
});

router.get('/info', infoLimit, (req, res) => {
  const code = str(req.query.code, 8).toUpperCase();
  const row = CODE_RE.test(code) ? findCode(code) : null;
  if (!row || row.status !== 'pending' || row.expires_at < Date.now()) return res.json({ valid: false });
  // The phone is here: keep the code alive through its Kick OAuth round-trip.
  const expiresAt = extendCode(code) ?? row.expires_at;
  // No channel info leaks before approval.
  res.json({ valid: true, created_at: row.created_at, expires_at: expiresAt });
});

router.post('/approve', actionLimit, requireOwner, (req, res) => {
  const code = str(req.body?.code, 8).toUpperCase();
  if (!CODE_RE.test(code)) throw httpError(400, 'کد نامعتبر است');
  if (!approveCode(code, req.channelId)) throw httpError(410, 'کد منقضی شده یا قبلاً استفاده شده است');
  log('info', 'qr', 'ورود با QR کد تأیید شد', req.channelId);
  res.json({ ok: true });
});

router.post('/cancel', actionLimit, requireOwner, (req, res) => {
  const code = str(req.body?.code, 8).toUpperCase();
  if (CODE_RE.test(code)) cancelCode(code);
  res.json({ ok: true });
});

module.exports = { router, QR_RETURN_COOKIE, qrReturnPath, clearReturnCookie, createCode, approveCode, cancelCode, extendCode, pollStatus, CODE_RE, TTL_MS, MAX_LIFETIME_MS };
