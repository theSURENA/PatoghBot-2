const crypto = require('crypto');
const db = require('./db');
const config = require('./config');

const COOKIE = 'pb_session';
const TTL_MS = 30 * 86400e3;
const ADMIN_VIEW_TTL_MS=12*3600e3;
// Sliding expiry: a session that is still used gets its expiry pushed back to
// now + TTL_MS (at most 30 days ahead per refresh), so an active streamer or
// moderator is not logged out mid-stream. The refresh only happens once the
// remaining lifetime drops below half, so a request does not rewrite the row
// every time. The cookie is re-issued with the same 30-day Max-Age by
// refreshCookie() wherever the session is checked per request (routes.js).
//
// Only the persistent session row grants access. Existing signed cookies
// still identify their original row, including after a rolling upgrade.
const isHttps = (req) => req.secure || String(req.get('x-forwarded-proto') || '').split(',')[0].trim() === 'https';
const cookieAttrs = (req) => (isHttps(req) ? 'SameSite=Lax; Secure' : 'SameSite=Lax');

function sessionSecret() {
  return (
    (config.oauthStateSecret || '').trim() ||
    (config.adminKey || '').trim() ||
    (config.kick?.clientSecret || '').trim()
  );
}

function sealSession({ channelId, role, kickUserId, slug, expiresAt }) {
  const secret = sessionSecret();
  if (!secret) return null;
  const payload = Buffer.from(JSON.stringify({
    c: channelId, r: role, k: kickUserId ?? null,
    s: typeof slug === 'string' && slug ? slug.slice(0, 80) : null,
    e: expiresAt, n: crypto.randomBytes(12).toString('base64url'),
  })).toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
  return `v1.${payload}.${sig}`;
}

function unsealSession(token) {
  try {
    const secret = sessionSecret();
    if (!secret || typeof token !== 'string' || !token.startsWith('v1.')) return null;
    const rest = token.slice(3);
    const i = rest.lastIndexOf('.');
    if (i <= 0) return null;
    const payload = rest.slice(0, i);
    const sig = rest.slice(i + 1);
    const expected = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const d = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!d || !Number.isFinite(d.c) || typeof d.r !== 'string' || !Number.isFinite(d.e)) return null;
    return {
      channel_id: d.c, role: d.r, kick_user_id: d.k ?? null,
      slug: typeof d.s === 'string' ? d.s : null, expires_at: d.e,
    };
  } catch {
    return null;
  }
}

function readToken(req) {
  const header = req.headers.cookie || '';
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === COOKIE) {
      try { return decodeURIComponent(part.slice(i + 1).trim()); } catch { return null; }
    }
  }
  return null;
}

function createSession(channelId, role = 'owner', kickUserId = null, slug = null) {
  const expiresAt = Date.now() + (role==='admin'?ADMIN_VIEW_TTL_MS:TTL_MS);
  const token = sealSession({ channelId, role, kickUserId, slug, expiresAt })
    || crypto.randomBytes(32).toString('base64url');
  db.prepare('INSERT INTO sessions (token, channel_id, role, kick_user_id, expires_at) VALUES (?, ?, ?, ?, ?)')
    .run(token, channelId, role, kickUserId, expiresAt);
  return token;
}

// Full session row, or null. channel_id 0 means "moderator who has not picked a channel yet".
function sessionOf(req) {
  const token = readToken(req);
  if (!token) return null;
  const sealed = unsealSession(token);
  const row = db.prepare('SELECT channel_id, role, kick_user_id, expires_at FROM sessions WHERE token = ?').get(token);
  if (!row) return null;
  if (row.expires_at <= Date.now()) {
    // Repo-3 §4: an expired row is deleted the moment it is seen, so dead
    // sessions never accumulate or resurrect.
    db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    return null;
  }
  if (row.role !== 'admin' && row.expires_at - Date.now() < TTL_MS / 2) {
    db.prepare('UPDATE sessions SET expires_at = ? WHERE token = ?').run(Date.now() + TTL_MS, token);
    req._sessionRefreshed = token;
  }
  return sealed ? { ...row, slug: sealed.slug } : row;
}

// Re-issue the session cookie after a sliding refresh, so the browser keeps
// the session for as long as the server does. No-op when nothing refreshed.
function refreshCookie(req, res) {
  if (req._sessionRefreshed) res.setHeader('Set-Cookie', setCookie(req, req._sessionRefreshed));
}

function channelIdOf(req) {
  return sessionOf(req)?.channel_id ?? null;
}

function roleOf(req) {
  return sessionOf(req)?.role || null;
}

function deleteSession(req) {
  const token = readToken(req);
  if (token) {
    db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    require('./realtime').revokeSession(token);
  }
}

const setCookie = (req, token, ttl=TTL_MS) => `${COOKIE}=${token}; Path=/; HttpOnly; ${cookieAttrs(req)}; Max-Age=${ttl / 1000}`;
const clearCookie = (req) => `${COOKIE}=; Path=/; HttpOnly; ${cookieAttrs(req)}; Max-Age=0`;

// Repo-3 §4: startup + daily cleanup of expired sessions. Live sessions
// are never touched (only rows already past expiry).
function pruneExpiredSessions(now = Date.now()) {
  return db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(now).changes;
}

function sameSite(req) {
  const origin = req.headers.origin;
  if (req.headers['sec-fetch-site'] === 'cross-site') return false;
  if (!origin) return true;
  try {
    const url = new URL(origin);
    return url.host === req.headers.host?.toLowerCase() &&
      (url.protocol === 'https:' || (url.protocol === 'http:' && !req.secure && req.headers['x-forwarded-proto'] !== 'https'));
  } catch { return false; }
}

module.exports = { sameSite, readToken, createSession, pruneExpiredSessions, channelIdOf, roleOf, sessionOf, deleteSession, setCookie, clearCookie, refreshCookie, cookieAttrs, TTL_MS, ADMIN_VIEW_TTL_MS };
