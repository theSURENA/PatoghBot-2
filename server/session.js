const crypto = require('crypto');
const db = require('./db');

const COOKIE = 'pb_session';
const TTL_MS = 30 * 86400e3;
// Sliding expiry: a session that is still used gets its expiry pushed back to
// now + TTL_MS (at most 30 days ahead per refresh), so an active streamer or
// moderator is not logged out mid-stream. The refresh only happens once the
// remaining lifetime drops below half, so a request does not rewrite the row
// every time. The cookie is re-issued with the same 30-day Max-Age by
// refreshCookie() wherever the session is checked per request (routes.js).
const isHttps = (req) => req.secure || String(req.get('x-forwarded-proto') || '').split(',')[0].trim() === 'https';
const cookieAttrs = (req) => (isHttps(req) ? 'SameSite=None; Secure' : 'SameSite=Lax');

function readToken(req) {
  const header = req.headers.cookie || '';
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === COOKIE) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return null;
}

function createSession(channelId, role = 'owner', kickUserId = null) {
  const token = crypto.randomBytes(32).toString('base64url');
  db.prepare('INSERT INTO sessions (token, channel_id, role, kick_user_id, expires_at) VALUES (?, ?, ?, ?, ?)')
    .run(token, channelId, role, kickUserId, Date.now() + TTL_MS);
  return token;
}

// Full session row, or null. channel_id 0 means "moderator who has not picked a channel yet".
function sessionOf(req) {
  const token = readToken(req);
  if (!token) return null;
  const row = db.prepare('SELECT channel_id, role, kick_user_id, expires_at FROM sessions WHERE token = ?').get(token);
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
  return row;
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
