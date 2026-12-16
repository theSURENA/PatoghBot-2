const crypto = require('crypto');
const config = require('./config');
const db = require('./db');
const oauthState = require('./oauth-state');
const secrets = require('./secrets');
const knownBots = require('./known-bots');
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

function normalizeScopes(raw) {
  const parts = String(raw || K.scopes || '')
    .trim()
    .split(/\s+/)
    .filter((s) => s && s !== 'subscriptions:read');
  return [...new Set(parts)].join(' ');
}

function validateRedirectUri(raw) {
  const uri = String(raw || '').trim().replace(/\/+$/, '');
  if (!uri) throw httpError(400, 'نشانی بازگشت OAuth نامعتبر است');
  let parsed;
  try {
    parsed = new URL(uri);
  } catch {
    throw httpError(400, 'نشانی بازگشت OAuth نامعتبر است');
  }
  if (!['http:', 'https:'].includes(parsed.protocol) || parsed.hash) {
    throw httpError(400, 'نشانی بازگشت OAuth نامعتبر است');
  }
  if (parsed.pathname.length > 1) {
    parsed.pathname = parsed.pathname.replace(/\/+$/, '');
  }
  return parsed.toString().replace(/\/+$/, '');
}

// OAuth 2.1 authorization code flow with PKCE (S256). The verifier and redirect URI are kept server side in SQLite,
// and ALSO sealed into a signed first-party cookie (server/oauth-state.js): SQLite lives in the container's /tmp,
// so on multi-instance hosting the callback can land on an instance that never saw the INSERT. The cookie travels
// with the browser, so it reaches the callback on any instance. Returns { url, stateCookie }.
function authorizeUrl(role, base, scope = K.scopes) {
  if (!K.clientId) throw httpError(503, 'درگاه ورود تنظیم نشده است');
  const now = Date.now();
  db.prepare('DELETE FROM oauth_states WHERE created_at < ?').run(now - 15 * 60e3);

  const state = crypto.randomBytes(32).toString('base64url');
  const verifier = crypto.randomBytes(48).toString('base64url');
  const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
  const rawRedirect = K.redirectUri || `${String(base || '').replace(/\/$/, '')}/auth/kick/callback`;
  const redirect = validateRedirectUri(rawRedirect);
  const cleanScope = normalizeScopes(scope);

  db.prepare('INSERT INTO oauth_states (state, verifier, role, redirect, created_at) VALUES (?, ?, ?, ?, ?)')
    .run(state, verifier, role, redirect, now);

  const params = new URLSearchParams({
    response_type: 'code',
    client_id: K.clientId,
    redirect_uri: redirect,
    scope: cleanScope,
    state,
    code_challenge: challenge,
    code_challenge_method: 'S256',
  });
  return {
    url: `${K.authUrl}?${params.toString().replace(/\+/g, '%20')}`,
    redirect,
    stateCookie: oauthState.sealLogin({ state, verifier, role, redirect }),
  };
}

async function parseTokenResponse(res) {
  const raw = typeof res.text === 'function' ? await res.text().catch(() => '') : '';
  if (raw) {
    try {
      return { data: JSON.parse(raw), raw };
    } catch {
      return { data: {}, raw };
    }
  }
  const data = typeof res.json === 'function' ? await res.json().catch(() => ({})) : {};
  return { data: data && typeof data === 'object' ? data : {}, raw: '' };
}

async function tokenRequest(params) {
  const body = new URLSearchParams({
    client_id: K.clientId,
    client_secret: K.clientSecret,
    ...params,
  });
  const res = await fetch(K.tokenUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Accept: 'application/json',
    },
    body: body.toString(),
    signal: AbortSignal.timeout(10000),
  });
  const { data, raw } = await parseTokenResponse(res);
  if (!res.ok || !data.access_token) {
    const desc = data.error_description || data.error_hint || data.message || data.error || (raw ? raw.slice(0, 240) : 'بدون توکن');
    const err = httpError(502, `سرویس پخش: خطای ${res.status} در ورود (${desc})`);
    err.upstreamStatus = res.status;
    err.oauthErrorCode = String(data.error || data.error_code || `http_${res.status}`).slice(0, 160);
    err.oauthErrorDescription = String(desc || 'Kick token exchange failed.').slice(0, 1000);
    throw err;
  }
  const expiresInSec = Number(data.expires_in);
  const ttlSec = Number.isFinite(expiresInSec) && expiresInSec > 0 ? expiresInSec : 3600;
  return {
    access: String(data.access_token),
    refresh: data.refresh_token ? String(data.refresh_token) : null,
    tokenType: String(data.token_type || 'Bearer'),
    expiresAt: Date.now() + ttlSec * 1000,
    // Kick returns the granted scopes space-separated; a refresh response may
    // omit it, so callers must keep the old value when this is null.
    scope: typeof data.scope === 'string' && data.scope.trim() ? data.scope.trim() : null,
  };
}

function exchangeCode(code, verifier, redirect) {
  const authCode = String(code || '').trim();
  const codeVerifier = String(verifier || '').trim();
  const redirectUri = validateRedirectUri(redirect);
  if (!authCode || !codeVerifier) {
    const err = httpError(400, 'کد تأیید یا verifier معتبر نیست');
    err.oauthErrorCode = 'invalid_exchange_params';
    err.oauthErrorDescription = 'Missing authorization code or PKCE code_verifier.';
    throw err;
  }
  return tokenRequest({
    grant_type: 'authorization_code',
    code: authCode,
    redirect_uri: redirectUri,
    code_verifier: codeVerifier,
  });
}

// Tokens are sealed at rest when ENCRYPTION_KEY is set (server/secrets.js);
// legacy plaintext rows pass through open() unchanged.
function load(kind, channelId) {
  const row = kind === 'bot'
    ? db.prepare('SELECT * FROM bot_account WHERE id = 1').get()
    : db.prepare('SELECT * FROM channels WHERE id = ?').get(channelId);
  if (!row) return row;
  return {
    ...row,
    access_token: row.access_token ? secrets.open(row.access_token) : row.access_token,
    refresh_token: row.refresh_token ? secrets.open(row.refresh_token) : row.refresh_token,
  };
}

function store(kind, channelId, t) {
  const access = secrets.seal(t.access);
  const refresh = t.refresh ? secrets.seal(t.refresh) : t.refresh;
  if (kind === 'bot') {
    db.prepare('UPDATE bot_account SET access_token = ?, refresh_token = ?, token_expires_at = ?, updated_at = ? WHERE id = 1')
      .run(access, refresh, t.expiresAt, Date.now());
  } else {
    db.prepare('UPDATE channels SET access_token = ?, refresh_token = ?, token_expires_at = ? WHERE id = ?')
      .run(access, refresh, t.expiresAt, channelId);
  }
  // Only overwrite the stored scopes when the token response carried them;
  // a refresh without a scope field must not erase what we know.
  if (t.scope) {
    if (kind === 'bot') db.prepare('UPDATE bot_account SET scopes = ? WHERE id = 1').run(t.scope);
    else db.prepare('UPDATE channels SET scopes = ? WHERE id = ?').run(t.scope, channelId);
  }
}

const refreshInFlight = new Map();

async function refreshWithLock(key, fn) {
  if (refreshInFlight.has(key)) return refreshInFlight.get(key);
  const promise = Promise.resolve().then(fn).finally(() => refreshInFlight.delete(key));
  refreshInFlight.set(key, promise);
  return promise;
}

async function accessToken(kind, channelId) {
  const row = load(kind, channelId);
  if (!row?.access_token) {
    throw httpError(409, kind === 'bot' ? 'حساب ربات متصل نیست' : 'دوباره با حساب استریم وارد شوید');
  }
  if (row.token_expires_at - Date.now() > 60e3) return row.access_token;
  if (!row.refresh_token) {
    throw httpError(409, kind === 'bot' ? 'حساب ربات دوباره متصل شود' : 'دوباره با حساب استریم وارد شوید');
  }
  const key = `${kind}:${channelId ?? 'bot'}`;
  return refreshWithLock(key, async () => {
    const latest = load(kind, channelId);
    if (latest?.access_token && latest.token_expires_at - Date.now() > 60e3) return latest.access_token;
    const t = await tokenRequest({ grant_type: 'refresh_token', refresh_token: latest?.refresh_token || row.refresh_token });
    store(kind, channelId, { ...t, refresh: t.refresh || latest?.refresh_token || row.refresh_token });
    return t.access;
  });
}

async function request(token, path, { method = 'GET', query, body } = {}) {
  const url = new URL(path, K.apiBase);
  if (query) for (const [k, v] of Object.entries(query)) url.searchParams.set(k, String(v));
  const headers = { Accept: 'application/json' };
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
    const err = httpError(502, `سرویس پخش: خطای ${res.status} (${data.message || 'درخواست ناموفق'})`);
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
// A streamer who moderates another channel and entered from their owner
// session never did a moderator-role login, so their moderators row has no
// tokens — fall back to their own channel tokens (same Kick user, same
// chat:write scope; channels.id is the Kick user id). One refresh source.
async function moderatorToken(channelId, kickUserId) {
  const raw = db.prepare('SELECT * FROM moderators WHERE channel_id = ? AND kick_user_id = ?').get(channelId, kickUserId);
  const row = raw ? {
    ...raw,
    access_token: raw.access_token ? secrets.open(raw.access_token) : raw.access_token,
    refresh_token: raw.refresh_token ? secrets.open(raw.refresh_token) : raw.refresh_token,
  } : raw;
  if (!row?.access_token) {
    const own = load('channel', kickUserId);
    if (own?.access_token) return accessToken('channel', kickUserId);
    throw httpError(409, 'مادریتور دوباره وارد شود');
  }
  if (row.token_expires_at - Date.now() > 60e3) return row.access_token;
  if (!row.refresh_token) {
    const own = load('channel', kickUserId);
    if (own?.access_token) return accessToken('channel', kickUserId);
    throw httpError(409, 'مادریتور دوباره وارد شود');
  }
  return refreshWithLock(`mod:${channelId}:${kickUserId}`, async () => {
    const latestRaw = db.prepare('SELECT * FROM moderators WHERE channel_id = ? AND kick_user_id = ?').get(channelId, kickUserId);
    const latest = latestRaw ? {
      ...latestRaw,
      access_token: latestRaw.access_token ? secrets.open(latestRaw.access_token) : latestRaw.access_token,
      refresh_token: latestRaw.refresh_token ? secrets.open(latestRaw.refresh_token) : latestRaw.refresh_token,
    } : latestRaw;
    if (latest?.access_token && latest.token_expires_at - Date.now() > 60e3) return latest.access_token;
    const t = await tokenRequest({ grant_type: 'refresh_token', refresh_token: latest?.refresh_token || row.refresh_token });
    db.prepare('UPDATE moderators SET access_token = ?, refresh_token = ?, token_expires_at = ? WHERE channel_id = ? AND kick_user_id = ?')
      .run(secrets.seal(t.access), secrets.seal(t.refresh || latest?.refresh_token || row.refresh_token), t.expiresAt, channelId, kickUserId);
    return t.access;
  });
}

// Public endpoints (categories, livestreams) accept an app access token, so they work without a user login.
let appTokenCache = null;
async function appAccessToken() {
  if (!K.clientId || !K.clientSecret) return null;
  if (appTokenCache && appTokenCache.expiresAt - Date.now() > 60e3) return appTokenCache.access;
  const body = new URLSearchParams({ client_id: K.clientId, client_secret: K.clientSecret, grant_type: 'client_credentials' });
  const res = await fetch(K.tokenUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
    body: body.toString(),
    signal: AbortSignal.timeout(8000),
  });
  const { data } = await parseTokenResponse(res);
  if (!res.ok || !data.access_token) throw httpError(502, `سرویس پخش: توکن اپ در دسترس نیست (${res.status})`);
  appTokenCache = { access: data.access_token, expiresAt: Date.now() + (Number(data.expires_in) || 3600) * 1000 };
  return appTokenCache.access;
}

const publicApi = async (path, query) => request(await appAccessToken().catch(() => null), path, { query });

async function me(token) {
  try {
    const d = await request(token, '/public/v1/channels');
    if (d?.data?.[0]?.broadcaster_user_id) return d.data[0];
  } catch (err) {
    if (err.upstreamStatus !== 401 && err.upstreamStatus !== 403) throw err;
  }
  const u = await request(token, '/public/v1/users').catch(() => null);
  const user = u?.data?.[0];
  if (!user?.user_id) return null;
  return { broadcaster_user_id: user.user_id, slug: user.name || String(user.user_id) };
}

// The role=bot OAuth callback must store ONLY the genuine PATOGHbot
// account as bot_account. Returns null when `me` is the bot account, or
// a Persian error message when the user logged in with another account
// (their own streamer account, a moderator's, ...). Callers (the
// callback) must refuse the login with this message instead of storing
// the row: a wrong stored account makes bot replies go out as the
// streamer and makes the streamer's own chat messages look like the
// bot's. See bot.js assertBotIdentity / webhooks.onChat for the send-
// and receive-side enforcement of the same rule.
function validateBotAccount(me) {
  const username = String(me?.slug || '').trim();
  if (!username || !knownBots.isBotAccountUsername(username)) {
    return `حساب «${username || '؟'}» حساب ربات نیست — با حساب PATOGHbot وارد شوید، نه با حساب استریمر`;
  }
  return null;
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

module.exports = { authorizeUrl, exchangeCode, me, validateBotAccount, api, requestWithToken, moderatorToken, publicApi, fetchPublicKey, ensureSubscriptions, EVENTS, tokenRequest, store };
