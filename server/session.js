const crypto = require('crypto');
const db = require('./db');
const config = require('./config');

const COOKIE = 'pb_session';
const TTL_MS = 30 * 86400e3;
// Sliding expiry: a session that is still used gets its expiry pushed back to
// now + TTL_MS (at most 30 days ahead per refresh), so an active streamer or
// moderator is not logged out mid-stream. The refresh only happens once the
// remaining lifetime drops below half, so a request does not rewrite the row
// every time. The cookie is re-issued with the same 30-day Max-Age by
// refreshCookie() wherever the session is checked per request (routes.js).
//
// Serverless/multi-instance: the session token itself is a signed payload
// (same idea as oauth-state.js). SQLite is a per-instance local file on
// an ephemeral host, so a session row written by the OAuth callback instance does not
// exist on the instance serving /api/me — login appeared to succeed, then
// the dashboard bounced back to the login page. The HMAC-signed token is
// verifiable on ANY instance with the stable env secret; the SQLite row is
// still written and, when present, stays authoritative for expiry/revoke.
const isHttps = (req) => req.secure || String(req.get('x-forwarded-proto') || '').split(',')[0].trim() === 'https';
const cookieAttrs = (req) => (isHttps(req) ? 'SameSite=None; Secure' : 'SameSite=Lax');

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
    if (i > 0 && part.slice(0, i).trim() === COOKIE) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return null;
}

function createSession(channelId, role = 'owner', kickUserId = null, slug = null) {
  const expiresAt = Date.now() + TTL_MS;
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
  // No local row: another instance created this session (serverless). The
  // signed payload is enough; materialize the row so the rest of the app
  // (refresh, revoke, cleanup) sees a normal session.
  if (!row && sealed) {
    // Temporary view-as access ends with the local grant, including on exit.
    if (sealed.role === "admin") return null;
    if (sealed.expires_at < Date.now()) return null;
    try {
      db.prepare('INSERT OR IGNORE INTO sessions (token, channel_id, role, kick_user_id, expires_at) VALUES (?, ?, ?, ?, ?)')
        .run(token, sealed.channel_id, sealed.role, sealed.kick_user_id, sealed.expires_at);
    } catch { /* read-only/ephemeral DB: sealed payload still valid */ }
    return sealed;
  }
  if (!row) return null;
  if (row.expires_at < Date.now()) {
    // Repo-3 §4: an expired row is deleted the moment it is seen, so dead
    // sessions never accumulate or resurrect.
    db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    return null;
  }
  if (row.expires_at - Date.now() < TTL_MS / 2) {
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
  if (token) db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
}

const setCookie = (req, token) => `${COOKIE}=${token}; Path=/; HttpOnly; ${cookieAttrs(req)}; Max-Age=${TTL_MS / 1000}`;
const clearCookie = (req) => `${COOKIE}=; Path=/; HttpOnly; ${cookieAttrs(req)}; Max-Age=0`;

// Repo-3 §4: startup + daily cleanup of expired sessions. Live sessions
// are never touched (only rows already past expiry).
function pruneExpiredSessions(now = Date.now()) {
  return db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(now).changes;
}

module.exports = { createSession, pruneExpiredSessions, channelIdOf, roleOf, sessionOf, deleteSession, setCookie, clearCookie, refreshCookie, cookieAttrs, TTL_MS };
