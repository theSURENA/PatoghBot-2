const crypto = require('crypto');
const config = require('./config');
const db = require('./db');
const { httpError } = require('./errors');

const K = config.kick;
const EVENTS = [
  'chat.message.sent',
  'channel.followed',
  'channel.subscription.new',
  'channel.subscription.renewal',
  'channel.subscription.gifts',
  'channel.reward.redemption.updated',
  'livestream.status.updated',
  'livestream.metadata.updated',
  'moderation.banned',
  'kicks.gifted',
];

// OAuth 2.1 authorization code flow with PKCE (S256). The verifier and redirect URI are kept server side.
function authorizeUrl(role, base, scope = K.scopes) {
  const state = crypto.randomBytes(24).toString('base64url');
  const verifier = crypto.randomBytes(48).toString('base64url');
  const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
  const redirect = K.redirectUri || `${base}/auth/kick/callback`;
  db.prepare('INSERT INTO oauth_states (state, verifier, role, redirect, created_at) VALUES (?, ?, ?, ?, ?)')
    .run(state, verifier, role, redirect, Date.now());
  const params = new URLSearchParams({
    response_type: 'code',
    client_id: K.clientId,
    redirect_uri: redirect,
    scope: scope || K.scopes,
    code_challenge: challenge,
    code_challenge_method: 'S256',
    state,
  });
  return `${K.authUrl}?${params.toString().replace(/\+/g, '%20')}`;
}

async function tokenRequest(params) {
  const body = new URLSearchParams({ client_id: K.clientId, client_secret: K.clientSecret, ...params });
  const res = await fetch(K.tokenUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
    signal: AbortSignal.timeout(10000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.access_token) {
    const err = httpError(502, `Kick: خطای ${res.status} در ورود (${data.error_description || data.message || data.error || 'بدون توکن'})`);
    err.oauthErrorCode = String(data.error || data.error_code || `http_${res.status}`).slice(0, 160);
    err.oauthErrorDescription = String(data.error_description || data.message || 'Kick token exchange failed.').slice(0, 1000);
    throw err;
  }
  return {
    access: data.access_token,
    refresh: data.refresh_token ?? null,
    expiresAt: Date.now() + (data.expires_in || 3600) * 1000,
    // Kick returns the granted scopes space-separated; a refresh response may
    // omit it, so callers must keep the old value when this is null.
    scope: typeof data.scope === 'string' ? data.scope : null,
  };
}

const exchangeCode = (code, verifier, redirect) =>
  tokenRequest({ grant_type: 'authorization_code', code, redirect_uri: redirect, code_verifier: verifier });

function load(kind, channelId) {
  return kind === 'bot'
    ? db.prepare('SELECT * FROM bot_account WHERE id = 1').get()
    : db.prepare('SELECT * FROM channels WHERE id = ?').get(channelId);
}

function store(kind, channelId, t) {
  if (kind === 'bot') {
    db.prepare('UPDATE bot_account SET access_token = ?, refresh_token = ?, token_expires_at = ?, updated_at = ? WHERE id = 1')
      .run(t.access, t.refresh, t.expiresAt, Date.now());
  } else {
    db.prepare('UPDATE channels SET access_token = ?, refresh_token = ?, token_expires_at = ? WHERE id = ?')
      .run(t.access, t.refresh, t.expiresAt, channelId);
  }
  // Only overwrite the stored scopes when the token response carried them;
  // a refresh without a scope field must not erase what we know.
  if (t.scope) {
    if (kind === 'bot') db.prepare('UPDATE bot_account SET scopes = ? WHERE id = 1').run(t.scope);
    else db.prepare('UPDATE channels SET scopes = ? WHERE id = ?').run(t.scope, channelId);
  }
}

async function accessToken(kind, channelId) {
  const row = load(kind, channelId);
  if (!row?.access_token) {
    throw httpError(409, kind === 'bot' ? 'حساب ربات متصل نیست' : 'دوباره با Kick وارد شوید');
  }
  if (row.token_expires_at - Date.now() > 60e3) return row.access_token;
  const t = await tokenRequest({ grant_type: 'refresh_token', refresh_token: row.refresh_token });
  store(kind, channelId, { ...t, refresh: t.refresh || row.refresh_token });
  return t.access;
}

async function request(token, path, { method = 'GET', query, body } = {}) {
  const url = new URL(path, K.apiBase);
  if (query) for (const [k, v] of Object.entries(query)) url.searchParams.set(k, String(v));
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body) headers['Content-Type'] = 'application/json';
  const res = await fetch(url, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(10000),
  });
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = httpError(502, `Kick: خطای ${res.status} (${data.message || 'درخواست ناموفق'})`);
    err.upstreamStatus = res.status;
    throw err;
  }
  return data;
}

// kind: 'channel' (the streamer's token) or 'bot' (the bot account's token).
async function api(path, { kind = 'channel', channelId = null, ...opts } = {}) {
  return request(await accessToken(kind, channelId), path, opts);
}

// Send with an explicit token (a moderator's own token). No refresh here: the caller owns the token.
const requestWithToken = (token, path, opts) => request(token, path, opts);

// A moderator's token, refreshed when it is about to expire. Stored per channel + moderator.
async function moderatorToken(channelId, kickUserId) {
  const row = db.prepare('SELECT * FROM moderators WHERE channel_id = ? AND kick_user_id = ?').get(channelId, kickUserId);
  if (!row?.access_token) throw httpError(409, 'مادریتور دوباره وارد شود');
  if (row.token_expires_at - Date.now() > 60e3) return row.access_token;
  const t = await tokenRequest({ grant_type: 'refresh_token', refresh_token: row.refresh_token });
  db.prepare('UPDATE moderators SET access_token = ?, refresh_token = ?, token_expires_at = ? WHERE channel_id = ? AND kick_user_id = ?')
    .run(t.access, t.refresh || row.refresh_token, t.expiresAt, channelId, kickUserId);
  return t.access;
}

// Public endpoints (categories, livestreams) accept an app access token, so they work without a user login.
let appTokenCache = null;
async function appAccessToken() {
  if (!K.clientId || !K.clientSecret) return null;
  if (appTokenCache && appTokenCache.expiresAt - Date.now() > 60e3) return appTokenCache.access;
  const body = new URLSearchParams({ client_id: K.clientId, client_secret: K.clientSecret, grant_type: 'client_credentials' });
  const res = await fetch(K.tokenUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
    signal: AbortSignal.timeout(8000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.access_token) throw httpError(502, `Kick: توکن اپ در دسترس نیست (${res.status})`);
  appTokenCache = { access: data.access_token, expiresAt: Date.now() + (data.expires_in || 3600) * 1000 };
  return appTokenCache.access;
}

const publicApi = async (path, query) => request(await appAccessToken().catch(() => null), path, { query });

async function me(token) {
  const d = await request(token, '/public/v1/channels');
  return d.data?.[0] || null;
}

async function fetchPublicKey() {
  const d = await publicApi('/public/v1/public-key');
  return d.data.public_key;
}

// Subscribes the streamer's channel to the events we use; skips the ones already subscribed.
async function ensureSubscriptions(channelId) {
  const existing = await api('/public/v1/events/subscriptions', { channelId, query: { broadcaster_user_id: channelId } });
  const have = new Set((existing.data || []).map((s) => s.event));
  const missing = EVENTS.filter((e) => !have.has(e));
  if (!missing.length) return 0;
  await api('/public/v1/events/subscriptions', {
    channelId,
    method: 'POST',
    body: { method: 'webhook', events: missing.map((name) => ({ name, version: 1 })) },
  });
  return missing.length;
}

module.exports = { authorizeUrl, exchangeCode, me, api, requestWithToken, moderatorToken, publicApi, fetchPublicKey, ensureSubscriptions, EVENTS, tokenRequest, store };
