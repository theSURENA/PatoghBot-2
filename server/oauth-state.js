// Kick OAuth login state that survives the round trip to Kick and back.
//
// WHY THIS EXISTS: authorizeUrl used to keep the OAuth `state` + PKCE
// `verifier` ONLY in SQLite (oauth_states). The database is a local file
// (DB_PATH=/tmp/patoghbot.db in the Dockerfile), so every container
// instance has its own private copy. On the hosting platform the
// /auth/kick/start request and the /auth/kick/callback request — seconds
// apart, with the user on Kick's login page in between — can land on
// different instances (or on a recycled container), and then the callback's
// SELECT finds no row and fails with `invalid_oauth_state`, even though
// the authorize URL itself was perfectly valid.
//
// The fix: the start also seals {state, verifier, role, redirect} into a
// signed, HttpOnly, first-party cookie (pb_oauth). The cookie travels
// with the browser, so it reaches the callback on ANY instance. The HMAC
// makes it tamper-proof. The SQLite row is kept as a fallback (and the
// tests still assert it exists), so single-instance deployments keep
// working exactly as before.
const crypto = require('crypto');
const config = require('./config');
const { cookieAttrs } = require('./session');

const COOKIE = 'pb_oauth';
const TTL_MS = 10 * 60e3;

// Stable across instances: a dedicated env secret first, then the admin
// key, then the Kick client secret (always present when login is
// possible). Never a per-process random value — that would break
// verification on any other instance exactly like SQLite did.
function stateSecret() {
  return (
    (config.oauthStateSecret || '').trim() ||
    (config.adminKey || '').trim() ||
    (config.kick.clientSecret || '').trim()
  );
}

function sealLogin({ state, verifier, role, redirect }) {
  const secret = stateSecret();
  if (!secret) return null;
  const payload = Buffer.from(JSON.stringify({
    state, verifier, role, redirect, createdAt: Date.now(),
  })).toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

// The sealed payload, or null when missing, tampered with, malformed or
// expired. Never throws.
function unsealLogin(value) {
  try {
    const secret = stateSecret();
    if (!secret || typeof value !== 'string') return null;
    const i = value.lastIndexOf('.');
    if (i <= 0) return null;
    const payload = value.slice(0, i);
    const sig = value.slice(i + 1);
    const expected = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!data || typeof data.state !== 'string' || !data.state
      || typeof data.verifier !== 'string' || !data.verifier
      || typeof data.redirect !== 'string' || !data.redirect
      || typeof data.createdAt !== 'number') return null;
    if (Date.now() - data.createdAt > TTL_MS) return null;
    return {
      state: data.state,
      verifier: data.verifier,
      role: data.role || 'streamer',
      redirect: data.redirect,
      createdAt: data.createdAt,
    };
  } catch {
    return null;
  }
}

function readStateCookie(req) {
  const header = req.headers.cookie || '';
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === COOKIE) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return null;
}

const setStateCookie = (req, sealed) => `${COOKIE}=${encodeURIComponent(sealed)}; Path=/; HttpOnly; ${cookieAttrs(req)}; Max-Age=${TTL_MS / 1000}`;
const clearStateCookie = (req) => `${COOKIE}=; Path=/; HttpOnly; ${cookieAttrs(req)}; Max-Age=0`;

module.exports = { COOKIE, TTL_MS, sealLogin, unsealLogin, readStateCookie, setStateCookie, clearStateCookie };
