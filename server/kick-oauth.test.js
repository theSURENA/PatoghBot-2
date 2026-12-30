const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-kick-oauth-'));
process.env.DB_PATH = path.join(dir, 'test.db');
process.env.KICK_CLIENT_ID = 'client-test-id';
process.env.KICK_CLIENT_SECRET = 'client-test-secret';
delete process.env.KICK_REDIRECT_URI;

const realFetch = globalThis.fetch;
const fetchCalls = [];
let mockTokenDelayMs = 0;
let tokenCallCount = 0;

globalThis.fetch = async (url, opts = {}) => {
  const u = String(url);
  if (u.startsWith('http://127.0.0.1:')) return realFetch(url, opts);
  fetchCalls.push({
    url: u,
    method: opts.method || 'GET',
    headers: opts.headers || {},
    body: opts.body || null,
  });

  if (u === 'https://id.kick.com/oauth/token') {
    tokenCallCount += 1;
    if (mockTokenDelayMs > 0) await new Promise((r) => setTimeout(r, mockTokenDelayMs));
    const params = new URLSearchParams(String(opts.body || ''));
    const grant = params.get('grant_type');
    if (grant === 'authorization_code') {
      return {
        ok: true,
        status: 200,
        text: async () => JSON.stringify({
          access_token: 'kick-access-123',
          refresh_token: 'kick-refresh-123',
          token_type: 'Bearer',
          expires_in: 7200,
          scope: 'user:read channel:read channel:write chat:write events:subscribe',
        }),
      };
    }
    if (grant === 'refresh_token') {
      return {
        ok: true,
        status: 200,
        text: async () => JSON.stringify({
          access_token: `kick-refreshed-${tokenCallCount}`,
          refresh_token: `kick-refresh-rotated-${tokenCallCount}`,
          token_type: 'Bearer',
          expires_in: 3600,
        }),
      };
    }
  }

  if (u.startsWith('https://api.kick.com/public/v1/channels')) {
    return {
      ok: true,
      status: 200,
      json: async () => ({ data: [{ broadcaster_user_id: 551122, slug: 'patogh_streamer' }] }),
    };
  }

  if (u.startsWith('https://api.kick.com/public/v1/events/subscriptions')) {
    return {
      ok: true,
      status: 200,
      json: async () => ({ data: [] }),
    };
  }

  return { ok: false, status: 404, json: async () => ({ message: 'not mocked' }) };
};

const express = require('express');
const db = require('./db');
const kick = require('./kick');
const routes = require('./routes');
const botConnect = require('./bot-connect');

const app = express();
app.set('trust proxy', true);
app.use(express.json());
app.use('/auth', routes.auth);
app.use('/api', routes.api);

const server = http.createServer(app);
let base = '';

test.before(() => new Promise((resolve) => {
  server.listen(0, '127.0.0.1', () => {
    base = `http://127.0.0.1:${server.address().port}`;
    resolve();
  });
}));
test.after(() => new Promise((resolve) => server.close(resolve)));

test('Kick OAuth start builds exact PKCE S256 authorization URL with exact param order and full-access scopes (batch 10)', async () => {
  const res = await fetch(`${base}/auth/kick/start?role=streamer`, {
    redirect: 'manual',
    headers: {
      'x-forwarded-host': 'preview.example.run.app',
      'x-forwarded-proto': 'https',
    },
  });
  assert.equal(res.status, 302);
  const location = res.headers.get('location');
  assert.ok(location.startsWith('https://id.kick.com/oauth/authorize?'));
  assert.equal(location.includes('+'), false, 'scopes must be encoded with %20 instead of +');
  assert.equal(location.includes('subscriptions:read'), false, 'subscriptions:read must never be sent');

  const u = new URL(location);
  assert.deepEqual(
    [...u.searchParams.keys()],
    ['response_type', 'client_id', 'redirect_uri', 'scope', 'state', 'code_challenge', 'code_challenge_method'],
    'authorize URL query parameters must match exact Kick order',
  );
  assert.equal(u.searchParams.get('response_type'), 'code');
  assert.equal(u.searchParams.get('client_id'), 'client-test-id');
  assert.equal(u.searchParams.get('redirect_uri'), 'https://preview.example.run.app/auth/kick/callback');
  assert.equal(u.searchParams.get('code_challenge_method'), 'S256');
  assert.equal(u.searchParams.get('scope'), 'user:read channel:read channel:write chat:write events:subscribe moderation:chat_message:manage moderation:ban channel:rewards:read channel:rewards:write streamkey:read kicks:read ads:read ads:write');

  const state = u.searchParams.get('state');
  const row = db.prepare('SELECT * FROM oauth_states WHERE state = ?').get(state);
  assert.ok(row, 'oauth_states row should exist in persistent storage');
  const expectedChallenge = crypto.createHash('sha256').update(row.verifier).digest('base64url');
  assert.equal(u.searchParams.get('code_challenge'), expectedChallenge);
});

test('Unwraps l.meta.ai KICK_REDIRECT_URI wrapper to exact patoghbot.ir callback without trailing slash and strips subscriptions:read', async () => {
  const prevRedirect = process.env.KICK_REDIRECT_URI;
  const prevScopes = process.env.KICK_SCOPES;
  process.env.KICK_REDIRECT_URI = 'https://l.meta.ai/?u=https%3A%2F%2Fpatoghbot.ir%2Fauth%2Fkick%2Fcallback%2F&h=AUCQQrTest';
  process.env.KICK_SCOPES = 'user:read channel:read channel:write chat:write subscriptions:read events:subscribe';

  delete require.cache[require.resolve('./config')];
  const freshConfig = require('./config');
  try {
    assert.equal(freshConfig.kick.redirectUri, 'https://patoghbot.ir/auth/kick/callback');
    assert.equal(freshConfig.kick.scopes, 'user:read channel:read channel:write chat:write events:subscribe moderation:chat_message:manage moderation:ban channel:rewards:read channel:rewards:write streamkey:read kicks:read ads:read ads:write');
  } finally {
    if (prevRedirect === undefined) delete process.env.KICK_REDIRECT_URI;
    else process.env.KICK_REDIRECT_URI = prevRedirect;
    if (prevScopes === undefined) delete process.env.KICK_SCOPES;
    else process.env.KICK_SCOPES = prevScopes;
    delete require.cache[require.resolve('./config')];
    require('./config');
  }
});

test('Kick OAuth callback exchanges long authorization codes per exact Kick token schema and sets authenticated /api/me session', async () => {
  fetchCalls.length = 0;
  const start = await fetch(`${base}/auth/kick/start?role=streamer`, {
    redirect: 'manual',
    headers: {
      'x-forwarded-host': 'patoghbot.ir',
      'x-forwarded-proto': 'https',
    },
  });
  const authUrl = new URL(start.headers.get('location'));
  assert.equal(authUrl.searchParams.get('redirect_uri'), 'https://patoghbot.ir/auth/kick/callback');
  const state = authUrl.searchParams.get('state');
  const saved = db.prepare('SELECT * FROM oauth_states WHERE state = ?').get(state);
  const longCode = `kick_code_${'x'.repeat(720)}`;

  const cb = await fetch(`${base}/auth/kick/callback?code=${encodeURIComponent(longCode)}&state=${encodeURIComponent(state)}`, {
    redirect: 'manual',
    headers: {
      'x-forwarded-host': 'patoghbot.ir',
      'x-forwarded-proto': 'https',
    },
  });

  assert.equal(cb.status, 302);
  assert.equal(cb.headers.get('location'), '/dashboard.html?auth=ok');
  const setCookie = cb.headers.get('set-cookie') || '';
  assert.match(setCookie, /^pb_session=/);
  assert.match(setCookie, /HttpOnly/);

  const sessionCookie = setCookie.split(';')[0];
  const meRes = await fetch(`${base}/api/me`, { headers: { Cookie: sessionCookie } });
  assert.equal(meRes.status, 200);
  const meJson = await meRes.json();
  assert.equal(meJson.channel.slug, 'patogh_streamer');

  const tokenCall = fetchCalls.find((c) => c.url === 'https://id.kick.com/oauth/token');
  assert.ok(tokenCall, 'token endpoint must be called');
  assert.equal(tokenCall.method, 'POST');
  assert.equal(tokenCall.headers['Content-Type'], 'application/x-www-form-urlencoded');
  assert.equal(tokenCall.headers.Accept, 'application/json');

  const body = new URLSearchParams(tokenCall.body);
  assert.equal(body.get('grant_type'), 'authorization_code');
  assert.equal(body.get('code'), longCode);
  assert.equal(body.get('client_id'), 'client-test-id');
  assert.equal(body.get('client_secret'), 'client-test-secret');
  assert.equal(body.get('redirect_uri'), 'https://patoghbot.ir/auth/kick/callback');
  assert.equal(body.get('code_verifier'), saved.verifier);

  // State is single-use: replaying callback fails cleanly.
  const replay = await fetch(`${base}/auth/kick/callback?code=${encodeURIComponent(longCode)}&state=${encodeURIComponent(state)}`, {
    redirect: 'manual',
  });
  assert.equal(replay.status, 302);
  assert.match(replay.headers.get('location'), /^\/dashboard\.html\?auth=failed&failure=[a-f0-9]{32}$/);

  const channel = db.prepare('SELECT * FROM channels WHERE id = ?').get(551122);
  assert.equal(channel.slug, 'patogh_streamer');
  assert.equal(channel.access_token, 'kick-access-123');
  assert.equal(channel.refresh_token, 'kick-refresh-123');
});

test('Kick OAuth start seals the login state into a signed pb_oauth cookie', async () => {
  const start = await fetch(`${base}/auth/kick/start?role=streamer`, {
    redirect: 'manual',
    headers: {
      'x-forwarded-host': 'patoghbot.ir',
      'x-forwarded-proto': 'https',
    },
  });
  assert.equal(start.status, 302);
  const cookies = start.headers.getSetCookie();
  const oauth = cookies.find((c) => c.startsWith('pb_oauth='));
  assert.ok(oauth, 'start must set the pb_oauth state cookie');
  assert.match(oauth, /HttpOnly/);
  const raw = decodeURIComponent(oauth.slice('pb_oauth='.length).split(';')[0]);
  const oauthState = require('./oauth-state');
  const data = oauthState.unsealLogin(raw);
  const authUrl = new URL(start.headers.get('location'));
  assert.ok(data, 'pb_oauth must unseal with the server secret');
  assert.equal(data.state, authUrl.searchParams.get('state'));
  assert.equal(data.role, 'streamer');
  assert.equal(data.redirect, 'https://patoghbot.ir/auth/kick/callback');
});

test('Kick OAuth callback succeeds from the pb_oauth cookie alone when the SQLite row is gone (another instance)', async () => {
  fetchCalls.length = 0;
  const start = await fetch(`${base}/auth/kick/start?role=streamer`, {
    redirect: 'manual',
    headers: {
      'x-forwarded-host': 'patoghbot.ir',
      'x-forwarded-proto': 'https',
    },
  });
  const cookies = start.headers.getSetCookie();
  const oauth = cookies.find((c) => c.startsWith('pb_oauth='));
  const raw = decodeURIComponent(oauth.slice('pb_oauth='.length).split(';')[0]);
  const oauthState = require('./oauth-state');
  const sealed = oauthState.unsealLogin(raw);
  assert.ok(sealed, 'cookie must unseal');
  const authUrl = new URL(start.headers.get('location'));
  const state = authUrl.searchParams.get('state');
  // Simulate the callback landing on another container: its SQLite has no row.
  db.prepare('DELETE FROM oauth_states WHERE state = ?').run(state);

  const longCode = `kick_code_${'y'.repeat(720)}`;
  const cb = await fetch(`${base}/auth/kick/callback?code=${encodeURIComponent(longCode)}&state=${encodeURIComponent(state)}`, {
    redirect: 'manual',
    headers: {
      Cookie: `pb_oauth=${encodeURIComponent(raw)}`,
      'x-forwarded-host': 'patoghbot.ir',
      'x-forwarded-proto': 'https',
    },
  });
  assert.equal(cb.status, 302);
  assert.equal(cb.headers.get('location'), '/dashboard.html?auth=ok');
  const cbCookies = cb.headers.getSetCookie();
  assert.ok(cbCookies.some((c) => c.startsWith('pb_session=')), 'callback must set the session');
  assert.ok(cbCookies.some((c) => c.startsWith('pb_oauth=;')), 'callback must clear the single-use state cookie');
  const tokenCall = fetchCalls.find((c) => c.url === 'https://id.kick.com/oauth/token');
  assert.ok(tokenCall, 'token endpoint must be called');
  const body = new URLSearchParams(tokenCall.body);
  assert.equal(body.get('code_verifier'), sealed.verifier, 'token exchange must use the verifier from the cookie');
});

test('Tampered pb_oauth cookie is rejected when the SQLite row is gone', async () => {
  const start = await fetch(`${base}/auth/kick/start?role=streamer`, {
    redirect: 'manual',
    headers: {
      'x-forwarded-host': 'patoghbot.ir',
      'x-forwarded-proto': 'https',
    },
  });
  const cookies = start.headers.getSetCookie();
  const oauth = cookies.find((c) => c.startsWith('pb_oauth='));
  const raw = decodeURIComponent(oauth.slice('pb_oauth='.length).split(';')[0]);
  const authUrl = new URL(start.headers.get('location'));
  const state = authUrl.searchParams.get('state');
  db.prepare('DELETE FROM oauth_states WHERE state = ?').run(state);
  // Flip one character inside the sealed payload: the HMAC must fail.
  const tampered = `${raw.slice(0, 10)}${raw[10] === 'A' ? 'B' : 'A'}${raw.slice(11)}`;
  const cb = await fetch(`${base}/auth/kick/callback?code=kick_code_tampered&state=${encodeURIComponent(state)}`, {
    redirect: 'manual',
    headers: { Cookie: `pb_oauth=${encodeURIComponent(tampered)}` },
  });
  assert.equal(cb.status, 302);
  assert.match(cb.headers.get('location'), /^\/dashboard\.html\?auth=failed&failure=[a-f0-9]{32}$/);
});

test('Kick OAuth callback surfaces exact Kick error and routes back to QR flow when pb_qr_return cookie is present', async () => {
  const cb = await fetch(`${base}/auth/kick/callback?error=invalid_request&error_description=Redirect%20URI%20mismatch`, {
    redirect: 'manual',
    headers: { Cookie: 'pb_qr_return=%2Fqr.html%3Fcode%3DABCD2345' },
  });
  assert.equal(cb.status, 302);
  const loc = cb.headers.get('location');
  assert.match(loc, /^\/qr\.html\?code=ABCD2345&auth=failed&failure=[a-f0-9]{32}$/);

  const failureId = new URL(`http://127.0.0.1${loc}`).searchParams.get('failure');
  const failureRes = await fetch(`${base}/auth/kick/failure/${failureId}`);
  assert.equal(failureRes.status, 200);
  const failureJson = await failureRes.json();
  assert.equal(failureJson.error_code, 'invalid_request');
  assert.equal(failureJson.error_description, 'Redirect URI mismatch');
});

test('Concurrent token refreshes for the same channel share one refresh_token request', async () => {
  const beforeCalls = tokenCallCount;
  mockTokenDelayMs = 25;
  db.prepare('UPDATE channels SET access_token = ?, refresh_token = ?, token_expires_at = ? WHERE id = ?')
    .run('expired-tok', 'valid-refresh', Date.now() - 5000, 551122);

  const [t1, t2, t3] = await Promise.all([
    kick.api('/public/v1/channels', { channelId: 551122 }).then(() => db.prepare('SELECT access_token FROM channels WHERE id = ?').get(551122).access_token),
    kick.api('/public/v1/channels', { channelId: 551122 }).then(() => db.prepare('SELECT access_token FROM channels WHERE id = ?').get(551122).access_token),
    kick.api('/public/v1/channels', { channelId: 551122 }).then(() => db.prepare('SELECT access_token FROM channels WHERE id = ?').get(551122).access_token),
  ]);

  mockTokenDelayMs = 0;
  assert.equal(tokenCallCount - beforeCalls, 1, 'refresh_token must be called once for concurrent expired requests');
  assert.equal(t1, t2);
  assert.equal(t2, t3);
});

// REGRESSION (2026-12-11, item 1): the role=bot OAuth callback stored
// WHICHEVER account the user logged in with as bot_account. When the
// streamer logged in with their own account, bot replies went out as the
// streamer and their own chat messages were dropped as "the bot's own".
// The callback must now validate the account with validateBotAccount and
// refuse loudly when it is not PATOGHbot.

test('Bot OAuth callback rejects a non-bot account and stores nothing', async () => {
  const ticket = botConnect.createTicket('default');
  const start = await fetch(`${base}/auth/kick/start?role=bot&ticket=${ticket}`, {
    redirect: 'manual',
    headers: {
      'x-forwarded-host': 'patoghbot.ir',
      'x-forwarded-proto': 'https',
    },
  });
  assert.equal(start.status, 302);
  const state = new URL(start.headers.get('location')).searchParams.get('state');
  // The module fetch mock answers me() with slug 'patogh_streamer' — a
  // streamer account, not the bot account.
  const cb = await fetch(`${base}/auth/kick/callback?code=kick_code_bot_wrong&state=${encodeURIComponent(state)}`, {
    redirect: 'manual',
    headers: {
      'x-forwarded-host': 'patoghbot.ir',
      'x-forwarded-proto': 'https',
    },
  });
  assert.equal(cb.status, 302);
  const loc = cb.headers.get('location');
  assert.match(loc, /^\/[a-zA-Z0-9_-]{20,96}\?auth=failed&failure=[a-f0-9]{32}$/);
  assert.equal(new URL(loc,'https://patoghbot.ir').pathname,require('./management-entry').entryPath());
  const failureId = new URL(`http://127.0.0.1${loc}`).searchParams.get('failure');
  const failureRes = await fetch(`${base}/auth/kick/failure/${failureId}`);
  assert.equal(failureRes.status, 200);
  const failureJson = await failureRes.json();
  assert.equal(failureJson.error_code, 'wrong_bot_account');
  assert.match(failureJson.error_description, /PATOGHbot/);
  const row = db.prepare('SELECT * FROM bot_account WHERE id = 1').get();
  assert.equal(row, undefined, 'a wrong account must never be stored as bot_account');
});

test('Bot OAuth callback stores the genuine PATOGHbot account', async () => {
  const prevFetch = globalThis.fetch;
  globalThis.fetch = async (url, opts = {}) => {
    const u = String(url);
    if (u.startsWith('https://api.kick.com/public/v1/channels')) {
      return { ok: true, status: 200, json: async () => ({ data: [{ broadcaster_user_id: 999001, slug: 'patoghbot' }] }) };
    }
    return prevFetch(url, opts);
  };
  try {
    const ticket = botConnect.createTicket('default');
    const start = await fetch(`${base}/auth/kick/start?role=bot&ticket=${ticket}`, {
      redirect: 'manual',
      headers: {
        'x-forwarded-host': 'patoghbot.ir',
        'x-forwarded-proto': 'https',
      },
    });
    assert.equal(start.status, 302);
    const state = new URL(start.headers.get('location')).searchParams.get('state');
    const cb = await fetch(`${base}/auth/kick/callback?code=kick_code_bot_ok&state=${encodeURIComponent(state)}`, {
      redirect: 'manual',
      headers: {
        'x-forwarded-host': 'patoghbot.ir',
        'x-forwarded-proto': 'https',
      },
    });
    assert.equal(cb.status, 302);
    assert.match(cb.headers.get('location'), /^\/[a-zA-Z0-9_-]{20,96}\?auth=bot$/);
    const row = db.prepare('SELECT * FROM bot_account WHERE id = 1').get();
    assert.equal(row.username, 'patoghbot');
    assert.equal(row.kick_user_id, 999001);
  } finally {
    globalThis.fetch = prevFetch;
  }
});


test('Bot OAuth start without an admin ticket is refused (streamers cannot connect the bot)', async () => {
  const res = await fetch(`${base}/auth/kick/start?role=bot`, {
    redirect: 'manual',
    headers: { 'x-forwarded-host': 'patoghbot.ir', 'x-forwarded-proto': 'https' },
  });
  assert.equal(res.status, 302);
  const loc = res.headers.get('location');
  assert.match(loc, /^\/dashboard\.html\?auth=failed&failure=[a-f0-9]{32}$/);
  assert.notEqual(new URL(loc,'https://patoghbot.ir').pathname,require('./management-entry').entryPath());
  const failureId = new URL(`http://127.0.0.1${loc}`).searchParams.get('failure');
  const failureJson = await (await fetch(`${base}/auth/kick/failure/${failureId}`)).json();
  assert.equal(failureJson.error_code, 'bot_connect_admin_only');

  // A consumed ticket cannot be replayed.
  const ticket = botConnect.createTicket('default');
  const first = await fetch(`${base}/auth/kick/start?role=bot&ticket=${ticket}`, {
    redirect: 'manual',
    headers: { 'x-forwarded-host': 'patoghbot.ir', 'x-forwarded-proto': 'https' },
  });
  assert.match(first.headers.get('location'), /^https:\/\/id\.kick\.com\/oauth\/authorize\?/);
  const replay = await fetch(`${base}/auth/kick/start?role=bot&ticket=${ticket}`, {
    redirect: 'manual',
    headers: { 'x-forwarded-host': 'patoghbot.ir', 'x-forwarded-proto': 'https' },
  });
  const replayLoc = replay.headers.get('location');
  assert.match(replayLoc, /^\/dashboard\.html\?auth=failed&failure=[a-f0-9]{32}$/);
});
