const crypto = require('crypto');
const express = require('express');
const config = require('./config');
const db = require('./db');
const kick = require('./kick');
const session = require('./session');
const stream = require('./stream');
const bot = require('./bot');
const knownBots = require('./known-bots');
const categories = require('./categories');
const donofa = require('./donofa');
const reymit = require('./reymit');
const engagement = require('./engagement');
const reports = require('./reports');
const heartbeat = require('./heartbeat');
const realtime = require('./realtime');
const telegram = require('./telegram');
const overlay = require('./overlay');
const widgets = require('./widgets');
const moderation = require('./moderation');
const rewards = require('./rewards');
const channelPoints = require('./channel-points');
const redeemActions = require('./redeem-actions');
const donationGif = require('./donation-gif');
const { rateLimit } = require('./ratelimit');
const { httpError } = require('./errors');
const { parseFilters } = require('./moderation-filter');
const { log } = require('./log');
const { PLANS, planOfChannel, planStateOf, claimPro } = require('./plans');
const qr = require('./qr');
const oauthState = require('./oauth-state');
const rafflesPolls = require('./raffles-polls');
const telegramWebApp = require('./telegram-webapp');
const modVerify = require('./mod-verify');
const modPairCode = require('./mod-pair-code');
const kickChat = require('./kick-chat');
const adminStore = require('./admin-store');
const secrets = require('./secrets');
const social = require('./social');
const monitor = require('./monitor');
const botConnect = require('./bot-connect');
const socialStats = require('./social-stats');
const songs = require('./songs');
const youtube = require('./youtube');
const audit = require('./audit');
const points = require('./points');
const { DAY, dayKey, dayStart, getChannel, getSettings, readSettings, updateSettings, parseFeatures, isFeatureEnabled, recordKnownStreamer } = require('./channels');

const auth = express.Router();
const api = express.Router();
const tg = express.Router();

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const str = (v, max) => String(v ?? '').trim().slice(0, max);
const firstParam = (v) => (Array.isArray(v) ? v[0] : v);
const baseUrl = (req) => {
  const host = String(req.get('x-forwarded-host') || req.get('host') || '').split(',')[0].trim();
  if (host) {
    const xfProto = String(req.get('x-forwarded-proto') || '').split(',')[0].trim().toLowerCase();
    const isLocal = /^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(host);
    const proto = xfProto || (req.secure || (!isLocal && /\.run\.app$/i.test(host)) ? 'https' : (req.protocol || 'http'));
    return `${proto}://${host}`;
  }
  return config.publicUrl;
};
const SONG_STATUS = ['queued', 'playing', 'done', 'skipped'];
const COMMAND_NAME = /^[\p{L}\p{N}_]{1,30}$/u;
const COMMAND_ROLES = ['all', 'subscriber', 'vip', 'moderator', 'broadcaster'];
const IMPORTANT_BADGES = ['moderator', 'vip', 'og', 'founder', 'subscriber'];

const authLimit = rateLimit({ windowMs: 60e3, max: 20 });
api.use(rateLimit({ windowMs: 60e3, max: 900 }));

// ---------- auth: Kick OAuth 2.1 + PKCE ----------

function oauthField(value, max) {
  return str(firstParam(value), max).replace(/\s+/g, ' ');
}

function resolvedRedirectUri(req) {
  return config.kick.redirectUri || `${String(baseUrl(req) || '').replace(/\/+$/, '')}/auth/kick/callback`;
}

function oauthFailure(res, errorCode, errorDescription, channelId = null, req = null, meta = {}) {
  const id = crypto.randomBytes(16).toString('hex');
  const code = oauthField(errorCode, 160) || 'kick_login_failed';
  const description = oauthField(errorDescription, 1000) || code;
  const failStage = str(meta.failStage || 'after_callback_return', 40) || 'after_callback_return';
  const providerSide = meta.providerSide ? 1 : 0;
  const redirectUri = str(meta.redirectUri || (req ? resolvedRedirectUri(req) : ''), 500) || null;
  const stateDiag = str(meta.stateDiag || '', 80) || null;

  db.prepare(`INSERT INTO oauth_failures
    (id, error_code, error_description, fail_stage, provider_side, redirect_uri, state_diag, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(id, code, description, failStage, providerSide, redirectUri, stateDiag, Date.now());
  log('error', 'kick-oauth', `stage=${failStage}; provider=${providerSide}; error=${code}; state_diag=${stateDiag || '-'}; redirect=${redirectUri || '-'}; desc=${description}`, channelId);
  const back = req ? qr.qrReturnPath(req) : null;
  if (back) {
    res.setHeader('Set-Cookie', qr.clearReturnCookie);
    return res.redirect(`${back}&auth=failed&failure=${id}`);
  }
  // Bot-account failures belong to the owner: send them back to the admin
  // panel, never to a streamer page (streamers cannot start that flow).
  const returnTo = meta.returnTo === '/admin' ? '/admin' : '/dashboard.html';
  return res.redirect(`${returnTo}?auth=failed&failure=${id}`);
}

auth.get('/kick/failure/:id', (req, res) => {
  const id = str(req.params.id, 32);
  if (!/^[a-f0-9]{32}$/.test(id)) return res.status(404).json({ error: 'not_found' });
  const row = db.prepare(`SELECT error_code, error_description, fail_stage, provider_side, redirect_uri, state_diag
    FROM oauth_failures WHERE id = ? AND created_at >= ?`)
    .get(id, Date.now() - 10 * 60e3);
  if (!row) return res.status(404).json({ error: 'not_found' });
  res.setHeader('Cache-Control', 'no-store');
  res.json({
    ...row,
    provider_side: Boolean(row.provider_side),
  });
});

auth.get('/kick/start', authLimit, (req, res) => {
  const activeRedirect = resolvedRedirectUri(req);
  if (!config.kick.clientId || !config.kick.clientSecret) {
    return oauthFailure(res, 'kick_app_not_configured', 'KICK_CLIENT_ID and KICK_CLIENT_SECRET must be configured before Kick login can start.', null, req, {
      failStage: 'before_authorize',
      providerSide: false,
      redirectUri: activeRedirect,
    });
  }
  const role = req.query.role === 'bot' ? 'bot' : req.query.role === 'moderator' ? 'moderator' : 'streamer';
  // Batch 10: one login, full access from the first grant (moderation +
  // channel-points included). The old ?scope=moderation opt-in distinction
  // is gone; stale links with that parameter land on the same full login.
  let scope = config.kick.scopes;
  if (role === 'bot') {
    // Owner-only: connecting the PATOGHbot account happens once, from the
    // admin panel, behind a one-time ticket (see bot-connect.js). A
    // streamer following an old link gets a clear message, not a login
    // that can only fail with wrong_bot_account.
    const ticket = botConnect.consumeTicket(String(req.query.ticket || ''));
    if (!ticket) {
      return oauthFailure(res, 'bot_connect_admin_only', 'اتصال حساب ربات فقط از پنل مدیریت مالک سایت انجام می‌شود؛ استریمرها نیازی به این کار ندارند.', null, req, {
        failStage: 'before_authorize',
        providerSide: false,
        redirectUri: activeRedirect,
        returnTo: '/admin',
      });
    }
    scope = config.kick.scopes;
  }
  try {
    const { url: authUrl, redirect, stateCookie } = kick.authorizeUrl(role, baseUrl(req), scope);
    console.log('[kick-oauth] authorize URL:', authUrl);
    log('info', 'kick-oauth', `authorize_url=${authUrl}; redirect_uri=${redirect}`);
    // The signed state cookie is what lets the callback verify this login
    // even when it lands on another container instance (see oauth-state.js).
    if (stateCookie) res.setHeader('Set-Cookie', oauthState.setStateCookie(req, stateCookie));
    res.redirect(authUrl);
  } catch (e) {
    return oauthFailure(res, e.oauthErrorCode || 'invalid_authorization_request', e.message || 'Failed to construct Kick authorization URL.', null, req, {
      failStage: 'before_authorize',
      providerSide: false,
      redirectUri: activeRedirect,
    });
  }
});

auth.get('/kick/callback', authLimit, async (req, res) => {
  const state = str(firstParam(req.query.state), 256);
  const rawError = firstParam(req.query.error);
  const rawErrorDescription = firstParam(req.query.error_description);
  const rawCode = firstParam(req.query.code);
  const activeRedirect = resolvedRedirectUri(req);
  const callbackSummary = {
    query_keys: Object.keys(req.query || {}),
    state: state || null,
    has_code: Boolean(rawCode),
    code_length: String(rawCode || '').length,
    error: rawError ? oauthField(rawError, 160) : null,
    error_description: rawErrorDescription ? oauthField(rawErrorDescription, 500) : null,
  };
  console.log('[kick-oauth] callback params:', JSON.stringify(callbackSummary));
  log('info', 'kick-oauth', `callback params=${JSON.stringify(callbackSummary)}`);

  if (rawError) {
    if (state) db.prepare('DELETE FROM oauth_states WHERE state = ?').run(state);
    return oauthFailure(
      res,
      oauthField(rawError, 160),
      oauthField(rawErrorDescription, 1000) || oauthField(rawError, 160),
      null,
      req,
      {
        failStage: 'at_kick_authorize',
        providerSide: true,
        redirectUri: activeRedirect,
      },
    );
  }
  // The login state is verified from the signed pb_oauth cookie FIRST, then
  // from SQLite. Never generate a fresh state or auto-restart login here.
  let row = null;
  let stateDiag = null;
  const sealed = oauthState.readStateCookie(req);
  const unsealed = sealed ? oauthState.unsealLogin(sealed) : null;
  if (state && unsealed && unsealed.state === state) {
    row = { verifier: unsealed.verifier, role: unsealed.role, redirect: unsealed.redirect, created_at: unsealed.createdAt };
    db.prepare('DELETE FROM oauth_states WHERE state = ?').run(state);
  }
  if (!row) {
    const sqliteRow = state ? db.prepare('SELECT * FROM oauth_states WHERE state = ?').get(state) : null;
    if (sqliteRow) {
      row = sqliteRow;
      db.prepare('DELETE FROM oauth_states WHERE state = ?').run(state);
    } else if (!state) {
      stateDiag = 'query_state_missing';
    } else if (!sealed) {
      stateDiag = 'stored_state_missing';
    } else if (!unsealed) {
      stateDiag = 'cookie_state_invalid_or_expired';
    } else {
      stateDiag = 'state_mismatch';
    }
  }
  // Single-use: the cookie is cleared on every callback completion.
  const clearOauth = oauthState.clearStateCookie(req);

  if (!row) {
    const diagText = {
      query_state_missing: 'پارامتر state از سمت Kick خالی برگشته است (query_state_missing).',
      stored_state_missing: 'مقدار state ذخیره‌شده در نشست مرورگر و سرور پیدا نشد (stored_state_missing)؛ احتمالاً کوکی از مبدأ دیگری برگشته یا پاک شده است.',
      cookie_state_invalid_or_expired: 'کوکی state منقضی یا نامعتبر است (cookie_state_invalid_or_expired).',
      state_mismatch: 'مقدار state برگشتی با آخرین تلاش ورود مطابقت ندارد (state_mismatch)؛ ممکن است دو بار روی دکمه ورود کلیک شده باشد.',
    }[stateDiag] || 'OAuth state is missing or does not match this login.';
    return oauthFailure(res, 'invalid_oauth_state', diagText, null, req, {
      failStage: 'after_callback_return',
      providerSide: false,
      redirectUri: activeRedirect,
      stateDiag,
    });
  }
  if (Date.now() - row.created_at > 10 * 60e3) {
    return oauthFailure(res, 'oauth_state_expired', 'The Kick login session expired. Start login again.', null, req, {
      failStage: 'after_callback_return',
      providerSide: false,
      redirectUri: row.redirect || activeRedirect,
    });
  }
  const authCode = str(rawCode, 4096);
  if (!authCode) {
    return oauthFailure(res, 'missing_authorization_code', 'Kick returned without an authorization code.', null, req, {
      failStage: 'at_kick_authorize',
      providerSide: true,
      redirectUri: row.redirect || activeRedirect,
    });
  }

  try {
    const tokens = await kick.exchangeCode(authCode, row.verifier, row.redirect);
    const me = await kick.me(tokens.access);
    if (!me?.broadcaster_user_id) {
      return oauthFailure(res, 'kick_profile_missing', 'Kick did not return a broadcaster profile. Check the app scopes and account.', null, req, {
        failStage: 'after_callback_return',
        providerSide: true,
        redirectUri: row.redirect || activeRedirect,
      });
    }
    const kickId = me.broadcaster_user_id;

    if (row.role === 'bot') {
      // A wrong account must never be stored as bot_account: if the
      // streamer logged in with their own account here, bot replies
      // would go out as the streamer and their own chat messages would
      // be dropped as "the bot's own". Refuse loudly instead.
      const botError = kick.validateBotAccount(me);
      if (botError) {
        return oauthFailure(res, 'wrong_bot_account', botError, null, req, {
          failStage: 'after_callback_return',
          providerSide: false,
          redirectUri: row.redirect || activeRedirect,
          returnTo: '/admin',
        });
      }
      db.prepare(`INSERT INTO bot_account (id, kick_user_id, username, access_token, refresh_token, token_expires_at, scopes, updated_at)
        VALUES (1, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET kick_user_id = excluded.kick_user_id, username = excluded.username,
          access_token = excluded.access_token, refresh_token = excluded.refresh_token,
          token_expires_at = excluded.token_expires_at, scopes = excluded.scopes, updated_at = excluded.updated_at`)
        .run(kickId, me.slug, secrets.seal(tokens.access), secrets.seal(tokens.refresh ?? null), tokens.expiresAt, tokens.scope ?? null, Date.now());
      res.setHeader('Set-Cookie', clearOauth);
      return res.redirect('/admin?auth=bot');
    }

    if (row.role === 'moderator') {
      // A moderator only gets in for channels the streamer added them to. Their own tokens are
      // stored so cockpit messages go out under their own name, never the streamer's.
      const chans = db.prepare('SELECT channel_id FROM moderators WHERE kick_user_id = ?').all(kickId);
      if (!chans.length) {
        return oauthFailure(res, 'not_a_moderator', 'این حساب به هیچ کانالی به‌عنوان مادریتور اضافه نشده است. اول استریمر باید شما را در داشبورد اضافه کند.', null, req, {
          failStage: 'after_callback_return',
          providerSide: false,
          redirectUri: row.redirect || activeRedirect,
        });
      }
      for (const c of chans) {
        db.prepare('UPDATE moderators SET username = ?, access_token = ?, refresh_token = ?, token_expires_at = ? WHERE channel_id = ? AND kick_user_id = ?')
          .run(me.slug, secrets.seal(tokens.access), secrets.seal(tokens.refresh ?? null), tokens.expiresAt, c.channel_id, kickId);
      }
      if (chans.length === 1) {
        audit.record(chans[0].channel_id, me.slug, 'moderator', 'login', 'ورود مادریتور با حساب Kick');
        res.setHeader('Set-Cookie', [session.setCookie(req, session.createSession(chans[0].channel_id, 'moderator', kickId)), clearOauth]);
        return res.redirect('/dashboard.html?auth=ok');
      }
      // More than one channel: the moderator picks one first.
      res.setHeader('Set-Cookie', [session.setCookie(req, session.createSession(0, 'moderator', kickId)), clearOauth]);
      return res.redirect('/moderator.html');
    }

    db.prepare(`INSERT INTO channels (id, slug, username, access_token, refresh_token, token_expires_at, scopes, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET slug = excluded.slug, username = excluded.username,
        access_token = excluded.access_token, refresh_token = excluded.refresh_token, token_expires_at = excluded.token_expires_at,
        scopes = excluded.scopes`)
      .run(kickId, me.slug, me.slug, secrets.seal(tokens.access), secrets.seal(tokens.refresh ?? null), tokens.expiresAt, tokens.scope ?? null, Date.now());
    // Batch 30: logging into the site alone never grants the streamer
    // tick — known-streamer status needs live evidence (poller/webhook).
    audit.record(kickId, me.slug, 'owner', 'login', 'ورود صاحب کانال با حساب Kick');
    kick.ensureSubscriptions(kickId).catch((e) => log('warn', 'kick', `اشتراک وب‌هوک: ${e.message}`, kickId));
    modVerify.verifyModerator(kickId).catch((e) => log('warn', 'connection', `بررسی مادریتور هنگام ورود: ${e.message}`, kickId));
    kickChat.syncChannel(kickId).catch(() => {});

    // The phone asked to return to a QR page after login: send it back there instead of the dashboard.
    const cookies = [session.setCookie(req, session.createSession(kickId)), clearOauth];
    const back = qr.qrReturnPath(req);
    if (back) cookies.push(qr.clearReturnCookie);
    res.setHeader('Set-Cookie', cookies);
    res.redirect(back || '/dashboard.html?auth=ok');
  } catch (e) {
    return oauthFailure(res, e.oauthErrorCode || 'kick_login_failed', e.oauthErrorDescription || e.message || 'Kick login failed.', null, req, {
      failStage: 'after_callback_return',
      providerSide: Boolean(e.upstreamStatus),
      redirectUri: row.redirect || activeRedirect,
    });
  }
});

auth.post('/logout', (req, res) => {
  session.deleteSession(req);
  res.setHeader('Set-Cookie', session.clearCookie(req));
  res.json({ ok: true });
});

// ---------- api: every route below needs a logged-in streamer ----------

function requireChannel(req, res, next) {
  // /moderator/* routes do their own session check: a moderator who has not
  // picked a channel yet logs in with channel_id 0 and has no channel to
  // require (the FK fix lets such sessions exist; this exemption lets the
  // channel list + pick flow actually run).
  if (req.path.startsWith('/moderator/')) return next();
  // The login page asks /me?optional=1 to show the active-session card;
  // a guest gets { authenticated: false } with 200 instead of a 401.
  // Repo-3 §4: light session probe for every session shape, including a
  // moderator who has not picked a channel yet (channel_id 0).
  if (req.path === '/session') return next();
  if (req.path === '/me' && req.query.optional) {
    req.optionalMe = true;
    return next();
  }
  const sess = session.sessionOf(req);
  if (!sess || sess.role === 'moderator' && sess.channel_id === 0) {
    return res.status(401).json({ error: 'unauthorized', message: 'اول با Kick وارد شوید' });
  }
  session.refreshCookie(req, res);
  const channel = getChannel(sess.channel_id);
  if (!channel) return res.status(401).json({ error: 'unauthorized', message: 'اول با Kick وارد شوید' });
  req.channel = channel;
  req.role = sess.role || 'owner';
  req.moderatorId = sess.role === 'moderator' ? sess.kick_user_id : null;
  next();
}
api.use(requireChannel);

// Owner-only is now a SHORT list (item G): moderators have near-owner
// operational access. What stays owner-only: Donofa API key (secret/money),
// Kick/Telegram connect-disconnect, moderator list management (privilege
// escalation), monitor-dock token (the link posts as the streamer),
// pairing codes, and bulk settings import (wipes commands/timers).
// Admin view-as sessions pass too — that is their purpose.
function requireOwner(req, res, next) {
  if (req.role !== 'owner' && req.role !== 'admin') {
    return res.status(403).json({ error: 'forbidden', message: 'این بخش فقط برای صاحب کانال است' });
  }
  next();
}

// Who is acting, for the channel change history (item D). Moderator and
// admin actions must be attributable in the streamer's dashboard.
function actorOf(req) {
  if (req.role === 'admin') return { actor: 'ادمین سایت', role: 'admin' };
  if (req.role === 'moderator') {
    const row = req.moderatorId
      ? db.prepare('SELECT username FROM moderators WHERE channel_id = ? AND kick_user_id = ?').get(req.channel.id, req.moderatorId)
      : null;
    return { actor: row?.username || `مادریتور ${req.moderatorId || ''}`.trim(), role: 'moderator' };
  }
  return { actor: req.channel?.slug || 'صاحب کانال', role: 'owner' };
}
function auditReq(req, action, details = '') {
  const a = actorOf(req);
  audit.record(req.channel.id, a.actor, a.role, action, details);
}

function quotaOf(channel) {
  const used = db.prepare('SELECT bot_messages FROM usage WHERE channel_id = ? AND day = ?').get(channel.id, dayKey())?.bot_messages || 0;
  return { used, limit: planOfChannel(channel).botMessagesPerDay };
}

function countersOf(id, donView = null) {
  const now = Date.now();
  const live = db.prepare('SELECT viewers, started_at, is_live FROM live_state WHERE channel_id = ?').get(id) || {};
  const chan = db.prepare('SELECT followers_count, followers_updated_at FROM channels WHERE id = ?').get(id) || {};
  const q = (sql, ...args) => db.prepare(sql).get(id, ...args);
  const peak = q('SELECT COALESCE(MAX(viewers), 0) AS n FROM viewer_samples WHERE channel_id = ? AND at >= ?', live.started_at || now).n;
  return {
    live: !!live.is_live,
    viewers: live.viewers || 0,
    // Real Kick follower count once the poller has fetched it; null (→ «—»)
    // until then, never an invented zero.
    followers_count: chan.followers_updated_at ? Number(chan.followers_count) || 0 : null,
    followers_updated_at: chan.followers_updated_at || null,
    peak_viewers: peak,
    known_viewers: q('SELECT COUNT(*) AS n FROM users WHERE channel_id = ?').n,
    chat_today: q('SELECT COUNT(*) AS n FROM chat_messages WHERE channel_id = ? AND created_at >= ?', dayStart()).n,
    follows: q("SELECT COUNT(*) AS n FROM events WHERE channel_id = ? AND type = 'follow'").n,
    subs: q("SELECT COUNT(*) AS n FROM events WHERE channel_id = ? AND type = 'sub'").n,
    gifted_subs: q("SELECT COALESCE(SUM(amount), 0) AS n FROM events WHERE channel_id = ? AND type = 'gift'").n,
    // Donation counters (batch 7): with a key they are the stored-list
    // sums; without a key but with the public-page fallback they are the
    // sums of that labeled latest slice (donations_source says so and the
    // UI relabels the KPIs «آخرین‌ها») — never presented as an all-time
    // total. No key and no public data → null («—»), never a fake 0/0.
    ...donationCounters(id, donView),
    points_total: q('SELECT COALESCE(SUM(points), 0) AS n FROM users WHERE channel_id = ?').n,
    watch_tickets: q('SELECT COALESCE(SUM(watch_tickets), 0) AS n FROM users WHERE channel_id = ?').n,
    returning_24h: q('SELECT COUNT(*) AS n FROM users WHERE channel_id = ? AND returned_at >= ?', now - DAY).n,
    absent_3d: q('SELECT COUNT(*) AS n FROM users WHERE channel_id = ? AND last_seen > 0 AND last_seen < ?', now - 3 * DAY).n,
  };
}

// Counters + top donors derived from one donation view, so dashboard,
// cockpit and Mini App can never disagree with the list they sit beside.
function donationCounters(id, donView) {
  if (donofa.hasKey(id) || reymit.hasToken(id)) {
    // Batch 19: collapsed rows only — exact-signature pairs never
    // double-count, even before the cleanup migration has run.
    const rows = donofa.collapseDonations(db.prepare('SELECT donor, amount, message, created_at, time_known, source FROM donations WHERE channel_id = ?').all(id));
    return {
      donations_count: rows.length,
      donations_total: rows.reduce((sum, r) => sum + (Number(r.amount) || 0), 0),
      donations_source: donView?.donations_source || 'donofa',
    };
  }
  const slice = donView?.donations_source === 'public'
    ? (donView.donofa_public?.donations || donView.donations || []) : null;
  if (slice) {
    return {
      donations_count: slice.length,
      donations_total: slice.reduce((sum, d) => sum + (Number(d.amount) || 0), 0),
      donations_source: 'public',
    };
  }
  return { donations_count: null, donations_total: null, donations_source: 'unconfigured' };
}

// Top donors from the public latest slice (no key): aggregated from the
// same labeled slice the list shows, so the card is never an empty
// «کلید ثبت نشده» beside a populated donation list.
function publicTop(donView) {
  const slice = donofa.collapseDonations(donView?.donofa_public?.donations || donView?.donations || []);
  const byDonor = new Map();
  for (const d of slice) {
    const name = String(d.donor || 'ناشناس');
    byDonor.set(name, (byDonor.get(name) || 0) + (Number(d.amount) || 0));
  }
  return [...byDonor.entries()]
    .map(([name, amount]) => ({ name, amount }))
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 10);
}

// Newest first by TRUE donation time; time-unknown rows (source carried
// no timestamp) sort last instead of posing as brand new.
// Batch 19: fetch a window, collapse exact-signature duplicate pairs
// (keeping the row with the message), then slice — the list can never
// show the screenshot pairs again, migration or not.
const recentDonations = (id, limit) => donofa.collapseDonations(
  db.prepare('SELECT id, donor, amount, message, created_at, time_known, goal_id, source FROM donations WHERE channel_id = ? ORDER BY time_known DESC, created_at DESC, id DESC LIMIT ?')
    .all(id, Math.max(limit * 3, limit + 20)),
).slice(0, limit);

// «آخرین رویدادها»: only real events — donations from the same view as
// the donation list (stored rows with a key, labeled public slice
// without), plus stored Kick webhook events (follow/sub/renew/sub-gift/
// raid). Ban/reward/KICKs rows stay out of this feed. Newest first by
// true time, unknown-time donations last, exact repeats within 10s
// collapsed. Nothing demo/seeded ever reaches a real channel here.
const EVENT_FEED_TYPES = ['follow', 'sub', 'renew', 'gift', 'raid'];
function recentEvents(id, donView, limit = 20) {
  const donations = donView?.donations_source === 'public'
    ? (donView.donofa_public?.donations || donView.donations || [])
    : (donofa.hasKey(id) || reymit.hasToken(id)) ? recentDonations(id, limit) : [];
  const donEvents = donations.map((d) => ({
    type: 'donation', username: d.donor, amount: d.amount, message: d.message || null,
    at: d.time_known === 0 ? 0 : (d.created_at || 0), time_known: d.time_known === 0 ? 0 : 1,
  }));
  const kickEvents = db.prepare(`SELECT type, username, amount, created_at AS at, 1 AS time_known
    FROM events WHERE channel_id = ? AND type IN (${EVENT_FEED_TYPES.map(() => '?').join(',')})
    ORDER BY created_at DESC, id DESC LIMIT ?`).all(id, ...EVENT_FEED_TYPES, limit);
  const merged = [...donEvents, ...kickEvents]
    .sort((a, b) => (b.time_known - a.time_known) || (b.at - a.at));
  const out = [];
  for (const e of merged) {
    const dup = out.some((o) => o.type === e.type && o.username === e.username
      && o.amount === e.amount && e.at && o.at && Math.abs(o.at - e.at) <= 10e3);
    if (!dup) out.push(e);
    if (out.length >= limit) break;
  }
  return out;
}

// Donation view for dashboard/cockpit: stored rows when a key exists;
// otherwise the labeled public-page slice (never ingested), or an explicit
// unconfigured empty state. Moderators see the full donation view — the
// batch-2 near-owner policy: a moderator running the stream needs the same
// donation picture as the owner. Only the key itself stays owner-only.
async function donationView(id, limit) {
  const hasDonofa = donofa.hasKey(id);
  const hasReymit = reymit.hasToken(id);
  if (hasDonofa || hasReymit) {
    return {
      donations: recentDonations(id, limit),
      donations_source: hasDonofa && hasReymit ? 'both' : hasReymit ? 'reymit' : 'donofa',
      donofa_public: null,
    };
  }
  const pub = await donofa.publicDonations(id).catch(() => null);
  if (pub) {
    return { donations: pub.donations.slice(0, limit), donations_source: 'public', donofa_public: pub };
  }
  return { donations: [], donations_source: 'unconfigured', donofa_public: null };
}

// Batch 12: full song view (current + queue + history + player state).
const songQueue = (id) => songs.view(id);

function countOf(table, channelId) {
  return db.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE channel_id = ?`).get(channelId).n;
}

// Identity summary for the login active-session card + dashboard header:
// who is logged in, their own channel (if any), and the channels they
// moderate. Followers are null until the poller has really fetched them —
// never a fabricated zero.
function channelIdentity(row) {
  if (!row) return null;
  return {
    id: row.id,
    slug: row.slug,
    avatar_url: row.avatar_url || null,
    followers_count: row.followers_updated_at ? Number(row.followers_count) || 0 : null,
  };
}

function identityOf(sess) {
  if (!sess) return { authenticated: false };
  const role = sess.role || 'owner';
  const kickUserId = role === 'moderator' ? sess.kick_user_id : role === 'admin' ? null : sess.channel_id;
  const own = kickUserId ? getChannel(kickUserId) : null;
  const moderatorChannels = kickUserId
    ? db.prepare('SELECT m.channel_id, c.slug FROM moderators m JOIN channels c ON c.id = m.channel_id WHERE m.kick_user_id = ? ORDER BY c.slug').all(kickUserId)
    : [];
  let channel = sess.channel_id ? getChannel(sess.channel_id) : null;
  if (!channel) channel = own || (moderatorChannels.length ? getChannel(moderatorChannels[0].channel_id) : null);
  return {
    authenticated: true,
    role,
    view_as: role === 'admin' && channel ? { slug: channel.slug } : null,
    channel: channelIdentity(channel),
    own_channel: channelIdentity(own),
    moderator_channels: moderatorChannels,
    avatar_url: own?.avatar_url || channel?.avatar_url || null,
  };
}

api.get('/session', (req, res) => {
  const sess = session.sessionOf(req);
  if (!sess) return res.json({ authenticated: false });
  session.refreshCookie(req, res);
  res.json({
    authenticated: true,
    role: sess.role || 'owner',
    channel_id: sess.channel_id || null,
    kick_user_id: sess.kick_user_id || null,
    expires_at: sess.expires_at,
  });
});

api.get('/me', (req, res) => {
  if (req.optionalMe) {
    const sess = session.sessionOf(req);
    if (!sess) return res.json({ authenticated: false });
    session.refreshCookie(req, res);
    return res.json(identityOf(sess));
  }
  const c = req.channel;
  const plan = planOfChannel(c);
  const bot_account = db.prepare('SELECT access_token FROM bot_account WHERE id = 1').get() || null;
  // Streamers only ever learn whether the shared bot account is connected;
  // connecting it is the owner's job in the admin panel.
  const bot_connected = !!bot_account?.access_token;
  const identity = identityOf(session.sessionOf(req));
  // NULL/unknown scopes (connected before scopes were recorded) count as NOT
  // ready: the streamer must reconnect once so the new scope is granted.
  const hasScope = (scopes, want) => typeof scopes === 'string' && scopes.split(/\s+/).includes(want);
  // Moderators get the full operational payload (item G); only the plan
  // catalog (billing) stays owner/admin-only.
  const settingsRes = readSettings(c.id);
  res.json({
    ...identity,
    channel: { ...identity.channel, plan: plan.id, plan_name: plan.name },
    role: req.role,
    view_as: req.role === 'admin' ? { slug: c.slug } : null,
    plan,
    // Billing state (expiry countdown + free-month claim) is owner-only;
    // moderators only see the effective plan name in the header chip.
    plan_state: req.role === 'moderator' ? null : planStateOf(c),
    plans: req.role === 'moderator' ? [] : Object.values(PLANS),
    settings: settingsRes.settings,
    settings_error: settingsRes.error,
    quota: quotaOf(c),
    bot_connected,
    chatroom_id: c.chatroom_id || null,
    donofa_ready: donofa.hasKey(c.id),
    donofa_status: donofa.statusOf(c.id),
    disabled_global_features: adminStore.disabledFlagKeys(),
    moderation_ban_ready: req.role === 'moderator' ? false : hasScope(c.scopes, 'moderation:ban'),
    // Batch 10: full-access login is the default; a token granted before
    // that is missing pieces and the dashboard shows ONE calm re-login
    // notice. Moderators act with their own token, so this is owner-only.
    scopes_complete: req.role === 'moderator'
      ? null
      : config.kick.fullScopes.split(/\s+/).every((s) => hasScope(c.scopes, s)),
    missing_scopes: req.role === 'moderator'
      ? []
      : config.kick.fullScopes.split(/\s+/).filter((s) => !hasScope(c.scopes, s)),
  });
});

// ---------- plan: verified-streamer free Pro month (batch 7 item 5) ----------
// Owner-only (billing): moderators cannot claim. Eligibility is decided
// server-side in plans.claimPro; the dashboard button is only a shortcut.
api.post('/plan/claim-pro', requireOwner, (req, res) => {
  const state = claimPro(req.channel.id);
  auditReq(req, 'pro_claim', 'فعال‌سازی ماه رایگان پرو برای استریمر تاییدشده');
  res.json({ ok: true, plan_state: state });
});

// ---------- moderators: the streamer adds them by username; they log in with their own Kick account ----------

// Resolve a Kick username to a user id through Kick's own site data (the public API has no username lookup).
async function kickUserIdOf(username) {
  const res = await fetch(`https://kick.com/api/v2/channels/${encodeURIComponent(username)}`, {
    signal: AbortSignal.timeout(8000),
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) throw httpError(404, 'کاربری با این نام در Kick پیدا نشد');
  const data = await res.json().catch(() => null);
  const id = Number(data?.user_id || data?.id);
  if (!Number.isSafeInteger(id) || id <= 0) throw httpError(404, 'کاربری با این نام در Kick پیدا نشد');
  return { id, slug: String(data?.slug || username) };
}

api.get('/moderators', requireOwner, (req, res) => {
  res.json({
    items: db.prepare(`SELECT kick_user_id, username, added_at,
      CASE WHEN telegram_user_id IS NOT NULL THEN 1 ELSE 0 END AS telegram_linked,
      telegram_linked_at
      FROM moderators WHERE channel_id = ? ORDER BY added_at`).all(req.channel.id),
  });
});

api.post('/moderators', requireOwner, wrap(async (req, res) => {
  const username = str(req.body.username, 30);
  if (!username) throw httpError(400, 'نام کاربری مادریتور لازم است');
  const found = await kickUserIdOf(username);
  db.prepare('INSERT INTO moderators (channel_id, kick_user_id, username, added_at) VALUES (?, ?, ?, ?) ON CONFLICT(channel_id, kick_user_id) DO NOTHING')
    .run(req.channel.id, found.id, found.slug, Date.now());
  auditReq(req, 'moderator_add', `افزودن مادریتور ${found.slug}`);
  res.json({ ok: true, kick_user_id: found.id, username: found.slug });
}));

api.post('/moderators/:kick_user_id/telegram-link', requireOwner, wrap(async (req, res) => {
  const kid = Number(req.params.kick_user_id);
  const modRow = db.prepare('SELECT kick_user_id FROM moderators WHERE channel_id = ? AND kick_user_id = ?').get(req.channel.id, kid);
  if (!modRow) throw httpError(404, 'مادریتور پیدا نشد');
  const username = await telegram.botUsername();
  if (!username) throw httpError(503, 'ربات تلگرام در دسترس نیست');
  const code = telegram.createLinkCode(req.channel.id, { role: 'moderator', kickUserId: kid });
  res.json({ url: `https://t.me/${username}?start=${code}`, bot_username: username, code });
}));

api.delete('/moderators/:kick_user_id', requireOwner, (req, res) => {
  const kid = Number(req.params.kick_user_id);
  db.prepare('DELETE FROM moderators WHERE channel_id = ? AND kick_user_id = ?').run(req.channel.id, kid);
  db.prepare('DELETE FROM sessions WHERE channel_id = ? AND role = ? AND kick_user_id = ?').run(req.channel.id, 'moderator', kid);
  auditReq(req, 'moderator_remove', `حذف مادریتور ${kid}`);
  res.json({ ok: true });
});

// A logged-in user lists the channels they moderate and picks one (used by
// moderator.html and the dashboard switcher). Owner sessions count too:
// channels.id is the Kick user id, so an owner moderating elsewhere lists
// those channels with their own channel alongside.
api.get('/moderator/channels', (req, res) => {
  const sess = session.sessionOf(req);
  session.refreshCookie(req, res);
  const kickUserId = sess?.role === 'moderator' ? sess.kick_user_id : sess?.channel_id;
  if (!sess || !kickUserId) {
    return res.status(401).json({ error: 'unauthorized', message: 'اول به‌عنوان مادریتور وارد شوید' });
  }
  const rows = db.prepare('SELECT m.channel_id, c.slug, (m.telegram_user_id IS NOT NULL) AS telegram_linked FROM moderators m JOIN channels c ON c.id = m.channel_id WHERE m.kick_user_id = ? ORDER BY c.slug').all(kickUserId);
  // Round-4 §5 — live state per channel so the moderator sees what is on
  // air before picking a channel; one click enters that channel's cockpit.
  const items = rows.map((r) => {
    const st = db.prepare('SELECT is_live, title, category_name, viewers FROM live_state WHERE channel_id = ?').get(r.channel_id) || {};
    return {
      ...r,
      is_live: !!st.is_live,
      viewers: st.viewers || 0,
      title: st.title || null,
      category_name: st.category_name || null,
    };
  });
  res.json({ items, own_channel: channelIdentity(getChannel(kickUserId)) });
});

// Switch the active channel by slug (dashboard + cockpit banners): own
// channel restores the owner session; a moderated channel enters
// moderator mode. Anything else is refused.
api.post('/moderator/switch', (req, res) => {
  const sess = session.sessionOf(req);
  const kickUserId = sess?.role === 'moderator' ? sess.kick_user_id : sess?.channel_id;
  if (!sess || !kickUserId) {
    return res.status(401).json({ error: 'unauthorized', message: 'اول وارد شوید' });
  }
  const slug = String(req.body?.slug || '').trim().toLowerCase();
  const target = slug ? db.prepare('SELECT * FROM channels WHERE slug = ?').get(slug) : null;
  if (!target) return res.status(404).json({ error: 'not_found', message: 'کانال پیدا نشد' });
  if (target.id === kickUserId) {
    res.setHeader('Set-Cookie', session.setCookie(req, session.createSession(target.id, 'owner', null)));
    return res.json({ ok: true, channel_id: target.id, role: 'owner' });
  }
  const ok = db.prepare('SELECT username FROM moderators WHERE channel_id = ? AND kick_user_id = ?').get(target.id, kickUserId);
  if (!ok) return res.status(403).json({ error: 'forbidden', message: 'به این کانال دسترسی ندارید' });
  audit.record(target.id, ok.username || '', 'moderator', 'enter_channel', 'ورود به کانال به‌عنوان مادریتور');
  res.setHeader('Set-Cookie', session.setCookie(req, session.createSession(target.id, 'moderator', kickUserId)));
  res.json({ ok: true, channel_id: target.id, role: 'moderator' });
});

api.post('/moderator/pick', (req, res) => {
  // Owner sessions count too (item B): a streamer logged in with their own
  // account enters a channel they moderate without a second login —
  // channels.id is the Kick user id.
  const sess = session.sessionOf(req);
  const kickUserId = sess?.role === 'moderator' ? sess.kick_user_id : sess?.role === 'admin' ? null : sess?.channel_id;
  if (!sess || !kickUserId) {
    return res.status(401).json({ error: 'unauthorized', message: 'اول وارد شوید' });
  }
  const channelId = Number(req.body.channel_id);
  if (channelId === kickUserId) {
    res.setHeader('Set-Cookie', session.setCookie(req, session.createSession(channelId, 'owner', null)));
    return res.json({ ok: true, channel_id: channelId, role: 'owner' });
  }
  const ok = db.prepare('SELECT 1 FROM moderators WHERE channel_id = ? AND kick_user_id = ?').get(channelId, kickUserId);
  if (!ok) return res.status(403).json({ error: 'forbidden', message: 'به این کانال دسترسی ندارید' });
  const meRow = db.prepare('SELECT username FROM moderators WHERE channel_id = ? AND kick_user_id = ?').get(channelId, kickUserId);
  audit.record(channelId, meRow?.username || '', 'moderator', 'enter_channel', 'ورود به کانال به‌عنوان مادریتور');
  res.setHeader('Set-Cookie', session.setCookie(req, session.createSession(channelId, 'moderator', kickUserId)));
  res.json({ ok: true, channel_id: channelId, role: 'moderator' });
});

api.post('/moderator/telegram-link', wrap(async (req, res) => {
  const sess = session.sessionOf(req);
  session.refreshCookie(req, res);
  const kickUserId = sess?.role === 'moderator' ? sess.kick_user_id : sess?.role === 'admin' ? null : sess?.channel_id;
  if (!sess || !kickUserId) {
    return res.status(401).json({ error: 'unauthorized', message: 'اول وارد شوید' });
  }
  const reqCh = Number(req.body?.channel_id) || (sess.role === 'moderator' ? sess.channel_id : 0) || 0;
  const row = reqCh
    ? db.prepare('SELECT channel_id FROM moderators WHERE channel_id = ? AND kick_user_id = ?').get(reqCh, kickUserId)
    : db.prepare('SELECT channel_id FROM moderators WHERE kick_user_id = ? ORDER BY added_at ASC LIMIT 1').get(kickUserId);
  if (!row) return res.status(403).json({ error: 'forbidden', message: 'به این کانال دسترسی ندارید' });
  const username = await telegram.botUsername();
  if (!username) throw httpError(503, 'ربات تلگرام در دسترس نیست');
  const code = telegram.createLinkCode(row.channel_id, { role: 'moderator', kickUserId });
  res.json({ url: `https://t.me/${username}?start=${code}`, bot_username: username, code });
}));

api.post('/logout', (req, res) => {
  session.deleteSession(req);
  res.setHeader('Set-Cookie', session.clearCookie(req));
  res.json({ ok: true });
});

// Telegram is linked per streamer: a one-time deep link binds one private chat or group to this channel only.
api.get('/telegram', (req, res) => {
  const info = telegram.linkInfo(req.channel.id);
  res.json({
    enabled: !!config.telegram.token,
    linked: !!info,
    preferences: getSettings(req.channel.id).telegram_preferences || {},
    linked_at: info?.linked_at || null,
  });
});

function saveTelegramPreferences(req, res) {
  const patch = req.body;
  const flags = ['notifyStreamStart', 'notifyStreamOffline', 'notifyDonations', 'allowBotQuickCommands'];
  if (!patch || !Object.keys(patch).length || !Object.entries(patch).every(([key, value]) =>
    key === 'minDonationAlert' ? Number.isSafeInteger(value) && value >= 0 && value <= 1e12
      : flags.includes(key) && typeof value === 'boolean')) {
    throw httpError(400, 'تنظیمات تلگرام معتبر نیست');
  }
  const id = req.channel.id;
  const preferences = { ...getSettings(id).telegram_preferences, ...patch };
  updateSettings(id, { telegram_preferences: preferences });
  res.json({ ok: true, preferences });
}
api.put('/telegram/preferences', requireOwner, saveTelegramPreferences);

api.post('/telegram/test', wrap(async (req, res) => {
  if (!adminStore.isFlagEnabled('telegram_bot')) {
    throw httpError(503, 'ربات تلگرام در حال حاضر توسط مالک سایت موقتاً غیرفعال است');
  }
  res.json(await telegram.sendTest(req.channel.id));
}));

api.delete('/telegram', requireOwner, (req, res) => {
  telegram.unlink(req.channel.id);
  auditReq(req, 'telegram_unlink', 'قطع اتصال تلگرام');
  res.json({ ok: true });
});

function setupWizardFor(channel) {
  const id = channel.id;
  const settings = getSettings(id);
  const tgInfo = telegram.linkInfo(id);
  const kickOk = !!channel.access_token;
  const modOk = settings.bot_mod_status === 'verified';
  const tgOk = !!tgInfo;
  const donofaOk = donofa.hasKey(id);
  const steps = [
    {
      id: 'kick_login',
      step: 1,
      title: 'ورود و اتصال کانال Kick',
      desc: 'اتصال حساب استریمر با OAuth رسمی Kick برای خواندن چت، رویدادها و عنوان استریم.',
      done: kickOk,
      status: kickOk ? 'done' : 'pending',
      checked_at: channel.created_at || null,
      href: '/auth/kick/start',
      cta: kickOk ? 'متصل' : 'ورود با Kick',
    },
    {
      id: 'bot_mod',
      step: 2,
      title: 'مادریتور کردن PATOGHbot',
      desc: 'در چت کانال خودتان دستور \u2066/mod PATOGHbot\u2069 را بزنید تا ربات مجاز به پاسخ و مدیریت چت شود.',
      done: modOk,
      status: modOk ? 'done' : (settings.bot_mod_status === 'not_mod' ? 'warn' : 'pending'),
      mod_status: settings.bot_mod_status || 'unknown',
      checked_at: settings.bot_verified_at || null,
      href: '/connections.html#bot-mod',
      cta: modOk ? 'مادریتور تایید شد' : 'بررسی وضعیت مادریتور',
    },
    {
      id: 'telegram',
      step: 3,
      title: 'اتصال تلگرام (چت یا گروه)',
      desc: 'دریافت گزارش پایان استریم و کنترل سریع عنوان، کتگوری و ربات از تلگرام.',
      done: tgOk,
      status: tgOk ? 'done' : 'pending',
      checked_at: tgInfo?.linked_at || null,
      href: '/connections.html#telegram',
      cta: tgOk ? 'تلگرام متصل است' : 'اتصال تلگرام',
    },
    {
      id: 'donofa',
      step: 4,
      title: 'ثبت کلید Donofa',
      desc: 'نمایش دونیت‌های زنده، حلقه هدف و تشکر خودکار در چت و کاکپیت.',
      done: donofaOk,
      status: donofaOk ? 'done' : 'pending',
      checked_at: donofa.statusOf(id).last_sync_at || null,
      href: '/connections.html#donofa',
      cta: donofaOk ? 'متصل' : 'ثبت کلید Donofa',
    },
  ];
  const completedCount = steps.filter((s) => s.done).length;
  const totalCount = steps.length;
  const percent = Math.round((completedCount / totalCount) * 100);
  const nextStep = steps.find((s) => !s.done) || null;
  return { steps, completedCount, totalCount, percent, complete: completedCount === totalCount, nextStep };
}

api.get('/setup', (req, res) => {
  res.json(setupWizardFor(req.channel));
});

api.get('/overlay/token', (req, res) => res.json(overlay.status(req.channel.id)));
api.post('/overlay/token', (req, res) => {
  const token = overlay.rotate(req.channel.id);
  auditReq(req, 'overlay_token', 'ساخت/چرخش لینک اورلی OBS');
  res.setHeader('Cache-Control', 'no-store');
  res.json({ url: `/overlay.html#${token}` });
});
api.delete('/overlay/token', (req, res) => {
  overlay.revoke(req.channel.id);
  auditReq(req, 'overlay_token', 'حذف لینک اورلی OBS');
  res.json({ ok: true });
});

// Batch 15 part 1 — Studio widgets. Same access as the overlay token:
// owner + moderators of the active channel (requireChannel already
// scoped req.channel); every query in widgets.js is channel-scoped, so
// another channel's widget id is a plain 404. Raw Browser Source token
// is returned only by create/duplicate/rotate; list/get are masked.
api.get('/widgets', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json({ widgets: widgets.list(req.channel.id), types: widgets.TYPES });
});
api.post('/widgets', (req, res) => {
  const out = widgets.create(req.channel.id, req.body?.config || req.body || {});
  auditReq(req, 'widget_create', `ساخت ویجت «${out.widget.name}» (${out.widget.type})`);
  res.setHeader('Cache-Control', 'no-store');
  res.status(201).json(out);
});
api.get('/widgets/:id', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json({ widget: widgets.get(req.channel.id, req.params.id) });
});
api.patch('/widgets/:id', (req, res) => {
  const widget = widgets.update(req.channel.id, req.params.id, req.body || {});
  auditReq(req, 'widget_update', `ویرایش ویجت «${widget.name}» (${widget.type})`);
  res.setHeader('Cache-Control', 'no-store');
  res.json({ widget });
});
api.delete('/widgets/:id', (req, res) => {
  const out = widgets.remove(req.channel.id, req.params.id);
  auditReq(req, 'widget_delete', `حذف ویجت ${str(req.params.id, 40)}`);
  res.json(out);
});
api.post('/widgets/:id/duplicate', (req, res) => {
  const out = widgets.duplicate(req.channel.id, req.params.id);
  auditReq(req, 'widget_duplicate', `کپی ویجت «${out.widget.name}» (${out.widget.type})`);
  res.setHeader('Cache-Control', 'no-store');
  res.status(201).json(out);
});
api.post('/widgets/:id/rotate-token', (req, res) => {
  const out = widgets.rotate(req.channel.id, req.params.id);
  auditReq(req, 'widget_token', `چرخش توکن ویجت «${out.widget.name}» (${out.widget.type})`);
  res.setHeader('Cache-Control', 'no-store');
  res.json(out);
});
api.post('/widgets/:id/test', (req, res) => {
  const out = widgets.testEvent(req.channel.id, req.params.id, str(req.body?.type, 40) || null);
  res.setHeader('Cache-Control', 'no-store');
  res.json(out);
});

// Round-4 §13 — private OBS monitor token (read-only, per channel). The
// public data endpoint lives in server/index.js (no login — token only),
// because the OBS dock has no session cookie.
api.get('/monitor/token', requireOwner, (req, res) => {
  const token = monitor.ensureToken(req.channel.id);
  res.setHeader('Cache-Control', 'no-store');
  res.json({ ...monitor.status(req.channel.id), token, url: `/monitor.html?token=${token}` });
});
api.post('/monitor/token', requireOwner, (req, res) => {
  const token = monitor.rotate(req.channel.id);
  auditReq(req, 'monitor_token', 'ساخت/چرخش لینک مانیتور OBS');
  res.setHeader('Cache-Control', 'no-store');
  res.json({ token, url: `/monitor.html?token=${token}` });
});
api.delete('/monitor/token', requireOwner, (req, res) => {
  monitor.revoke(req.channel.id);
  auditReq(req, 'monitor_token', 'حذف لینک مانیتور OBS');
  res.json({ ok: true });
});

api.get('/rewards', (req, res) => res.json(rewards.list(req.channel.id)));
api.post('/rewards', (req, res) => {
  const id = rewards.create(req.channel.id, req.body || {});
  auditReq(req, 'reward_create', `ساخت جایزه فروشگاه: ${str(req.body?.name, 60)}`);
  res.json({ ok: true, id });
});
api.patch('/rewards/:id', (req, res) => {
  rewards.update(req.channel.id, Number(req.params.id) || 0, req.body || {});
  auditReq(req, 'reward_update', `ویرایش جایزه فروشگاه #${req.params.id}`);
  res.json({ ok: true });
});
api.delete('/rewards/:id', (req, res) => {
  rewards.disable(req.channel.id, Number(req.params.id) || 0);
  auditReq(req, 'reward_delete', `حذف جایزه فروشگاه #${req.params.id}`);
  res.json({ ok: true });
});
api.post('/rewards/redemptions/:id/status', (req, res) => {
  rewards.setRedemptionStatus(req.channel.id, Number(req.params.id) || 0, req.body?.status);
  auditReq(req, 'redemption_status', `تغییر وضعیت درخواست خرید #${req.params.id} به ${str(req.body?.status, 20)}`);
  res.json({ ok: true });
});

// ---------- Kick channel points (batch 8) ----------
// Native Kick rewards, not the Patogh points shop above. Permission
// matrix (batch-2 operational rule): moderators run the queue
// (accept/reject), toggle/pause rewards and set the sound mapping —
// that is live-stream operations. Creating, editing fields of, or
// deleting a reward changes the channel economy and is owner-only.
api.get('/channel-points', wrap(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json(await channelPoints.overview(req.channel.id));
}));
api.post('/channel-points/rewards', requireOwner, wrap(async (req, res) => {
  const reward = await channelPoints.createReward(req.channel.id, req.body || {});
  auditReq(req, 'channel_reward_create', `ساخت جایزه چنل‌پوینت: ${reward.title} (${reward.cost})`);
  res.json({ ok: true, reward });
}));
api.patch('/channel-points/rewards/:id', wrap(async (req, res) => {
  const body = req.body || {};
  const toggleOnly = Object.keys(body).length > 0
    && Object.keys(body).every((k) => ['enabled', 'is_enabled', 'is_paused'].includes(k));
  if (!toggleOnly && req.role !== 'owner' && req.role !== 'admin') {
    return res.status(403).json({ error: 'forbidden', message: 'ویرایش جایزه چنل‌پوینت فقط برای صاحب کانال است؛ مادریتور می‌تواند آن را روشن/خاموش کند' });
  }
  const reward = await channelPoints.updateReward(req.channel.id, req.params.id, body);
  auditReq(req, 'channel_reward_update', `${toggleOnly ? 'روشن/خاموش‌کردن' : 'ویرایش'} جایزه چنل‌پوینت ${str(req.params.id, 40)}`);
  res.json({ ok: true, reward });
}));
api.delete('/channel-points/rewards/:id', requireOwner, wrap(async (req, res) => {
  await channelPoints.deleteReward(req.channel.id, req.params.id);
  auditReq(req, 'channel_reward_delete', `حذف جایزه چنل‌پوینت ${str(req.params.id, 40)}`);
  res.json({ ok: true });
}));
api.post('/channel-points/redemptions/:id/accept', wrap(async (req, res) => {
  const result = await channelPoints.decideRedemption(req.channel.id, req.params.id, 'accept');
  auditReq(req, 'channel_redemption_accept', `تأیید درخواست چنل‌پوینت ${str(req.params.id, 40)}`);
  res.json(result);
}));
api.post('/channel-points/redemptions/:id/reject', wrap(async (req, res) => {
  const result = await channelPoints.decideRedemption(req.channel.id, req.params.id, 'reject');
  auditReq(req, 'channel_redemption_reject', `رد درخواست چنل‌پوینت ${str(req.params.id, 40)}`);
  res.json(result);
}));
// Redeem action chains (batch 11): moderators may edit actions (live ops,
// like the sound mapping); media upload same. Test fires to the overlay.
api.get('/channel-points/rewards/:id/actions', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json({ ok: true, action: redeemActions.getAction(req.channel.id, req.params.id) });
});
api.put('/channel-points/rewards/:id/actions', (req, res) => {
  const action = redeemActions.setAction(req.channel.id, req.params.id, req.body || {});
  auditReq(req, 'channel_reward_actions', `اکشن‌های جایزه چنل‌پوینت ${str(req.params.id, 40)}: ${action.steps.length} اکشن`);
  res.json({ ok: true, action });
});
api.post('/channel-points/rewards/:id/actions/test', (req, res) => {
  const run = redeemActions.testRun(req.channel.id, req.params.id, str(req.body?.reward_title, 120));
  auditReq(req, 'channel_reward_action_test', `تست اکشن جایزه چنل‌پوینت ${str(req.params.id, 40)}`);
  res.json({ ok: true, run });
});
api.post('/channel-points/media', (req, res) => {
  const media = redeemActions.saveMedia(req.channel.id, req.body || {});
  auditReq(req, 'channel_reward_media', `آپلود فایل اکشن چنل‌پوینت (${media.kind}، ${media.size} بایت)`);
  res.json({ ok: true, media });
});
// Donation GIF rules (batch 18): amount-range alert chains played on
// the same redeem overlay. Moderators may edit (live ops, like redeem
// actions); media upload reuses POST /channel-points/media above.
api.get('/donation-gif/rules', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json({ ok: true, rules: donationGif.list(req.channel.id) });
});
api.post('/donation-gif/rules', (req, res) => {
  const rule = donationGif.create(req.channel.id, req.body || {});
  auditReq(req, 'donation_gif_create', `ساخت قانون گیف دونیت از ${rule.min_amount} تومان${rule.max_amount ? ` تا ${rule.max_amount} تومان` : ' به بالا'}`);
  res.status(201).json({ ok: true, rule });
});
api.patch('/donation-gif/rules/:id', (req, res) => {
  const rule = donationGif.update(req.channel.id, req.params.id, req.body || {});
  auditReq(req, 'donation_gif_update', `ویرایش قانون گیف دونیت #${rule.id} (از ${rule.min_amount} تومان${rule.max_amount ? ` تا ${rule.max_amount} تومان` : ' به بالا'}، ${rule.enabled ? 'فعال' : 'خاموش'})`);
  res.json({ ok: true, rule });
});
api.delete('/donation-gif/rules/:id', (req, res) => {
  donationGif.remove(req.channel.id, req.params.id);
  auditReq(req, 'donation_gif_delete', `حذف قانون گیف دونیت #${str(req.params.id, 20)}`);
  res.json({ ok: true });
});
api.post('/donation-gif/rules/:id/test', (req, res) => {
  const run = donationGif.testRun(req.channel.id, req.params.id);
  auditReq(req, 'donation_gif_test', `تست قانون گیف دونیت #${str(req.params.id, 20)}`);
  res.json({ ok: true, run });
});
api.put('/channel-points/rewards/:id/sound', (req, res) => {
  const sound = channelPoints.setSound(req.channel.id, req.params.id, req.body?.sound_key);
  auditReq(req, 'channel_reward_sound', `صدای جایزه چنل‌پوینت ${str(req.params.id, 40)}: ${sound || 'حذف شد'}`);
  res.json({ ok: true, sound });
});

const donofaKeyLimit = rateLimit({ windowMs: 60e3, max: 5 });
// One key-save path for PUT and POST: same length rule (reject >512, never
// truncate), same verification, same response. Owner-only: a moderator must
// never see or change another streamer's key (see requireOwner).
async function saveDonofaKey(req, res) {
  const apiKey = String(req.body?.api_key ?? '').trim();
  if (!apiKey) throw httpError(400, 'کلید Donofa را وارد کنید');
  if (donofa.normalizeKey(apiKey).length > 512) throw httpError(400, 'کلید Donofa بیش از اندازه بلند است');
  const verified = await donofa.verifyKey(apiKey);
  donofa.saveKey(req.channel.id, apiKey);
  auditReq(req, 'donofa_key', 'ثبت کلید Donofa');
  await Promise.race([
    donofa.sync(req.channel.id).catch((e) => log('warn', 'donofa', e.message, req.channel.id)),
    new Promise((resolve) => setTimeout(resolve, 3500)),
  ]);
  res.json({
    ok: true,
    has_key: true,
    warning: verified?.warning || null,
    donofa_status: donofa.statusOf(req.channel.id),
  });
}
api.put('/donofa/key', requireOwner, donofaKeyLimit, wrap(saveDonofaKey));

api.delete('/donofa/key', requireOwner, donofaKeyLimit, (req, res) => {
  donofa.deleteKey(req.channel.id);
  auditReq(req, 'donofa_key', 'حذف کلید Donofa');
  res.json({ ok: true });
});

api.post('/donofa/sync', wrap(async (req, res) => {
  const id = req.channel.id;
  if (!donofa.hasKey(id)) throw httpError(409, 'ابتدا کلید Donofa را ثبت کنید');
  await donofa.sync(id, { forceBackfill: true });
  const topList = await donofa.top(id).catch(() => []);
  res.json({
    ok: true,
    synced_at: Date.now(),
    donofa_status: donofa.statusOf(id),
    goal: donofa.goalFor(id),
    donations: recentDonations(id, 20),
    top: topList,
  });
}));

// Batch 14: Reymit token (owner-only, verified against api.reymit.ir
// before saving, sealed at rest) + donation platform selection.
async function saveReymitToken(req, res) {
  const token = String(req.body?.api_token ?? '').trim();
  if (!token) throw httpError(400, 'توکن ریمیت را وارد کنید');
  const verified = await reymit.verifyToken(token);
  reymit.saveToken(req.channel.id, token, verified.slug);
  auditReq(req, 'reymit_token', 'ثبت توکن ریمیت');
  await Promise.race([
    reymit.sync(req.channel.id).catch((e) => log('warn', 'reymit', e.message, req.channel.id)),
    new Promise((resolve) => setTimeout(resolve, 3500)),
  ]);
  res.json({ ok: true, has_token: true, reymit_status: reymit.statusOf(req.channel.id) });
}
api.put('/reymit/token', requireOwner, donofaKeyLimit, wrap(saveReymitToken));
api.post('/reymit/token', requireOwner, donofaKeyLimit, wrap(saveReymitToken));
api.delete('/reymit/token', requireOwner, donofaKeyLimit, (req, res) => {
  reymit.deleteToken(req.channel.id);
  auditReq(req, 'reymit_token', 'حذف توکن ریمیت');
  res.json({ ok: true });
});
api.post('/reymit/sync', wrap(async (req, res) => {
  const id = req.channel.id;
  if (!reymit.hasToken(id)) throw httpError(409, 'ابتدا توکن ریمیت را ثبت کنید');
  await reymit.sync(id);
  res.json({
    ok: true, synced_at: Date.now(),
    reymit_status: reymit.statusOf(id),
    donations: recentDonations(id, 20),
  });
}));
api.get('/donations/platform', (req, res) => {
  res.json({
    platform: reymit.platformOf(req.channel.id),
    donofa: donofa.statusOf(req.channel.id),
    reymit: reymit.statusOf(req.channel.id),
  });
});

api.post('/telegram/link', requireOwner, wrap(async (req, res) => {
  if (!adminStore.isFlagEnabled('telegram_bot')) {
    throw httpError(503, 'ربات تلگرام در حال حاضر توسط مالک سایت موقتاً غیرفعال است');
  }
  const username = await telegram.botUsername();
  if (!username) throw httpError(503, 'ربات تلگرام در دسترس نیست');
  const code = telegram.createLinkCode(req.channel.id);
  res.json({ url: `https://t.me/${username}?start=${code}`, bot_username: username, code });
}));

// Batch 32: the Studio SPA saves through POST /api/setup (postSetup in
// app-src/src/api/client.ts) — settings/socials, chatroom id, Donofa and
// Reymit keys, donation goal, stream title. That route never existed, so
// every save 404ed while the UI kept the values locally and claimed
// success: a real streamer's social commands (!تلگرام/!اینستا) stayed
// silent because nothing reached the DB. This adapter translates each
// payload onto the same server logic the dedicated routes use.
api.post('/setup', wrap(async (req, res) => {
  const b = req.body || {};
  const id = req.channel.id;
  const ownerOnly = () => {
    if (req.role !== 'owner' && req.role !== 'admin') {
      throw httpError(403, 'این بخش فقط برای صاحب کانال است');
    }
  };

  if (b.donofaApiKey !== undefined) {
    ownerOnly();
    req.body = { api_key: b.donofaApiKey };
    return saveDonofaKey(req, res);
  }
  if (b.reymitToken !== undefined) {
    ownerOnly();
    req.body = { api_token: b.reymitToken };
    return saveReymitToken(req, res);
  }
  if (b.action === 'sync_donofa') {
    if (!donofa.hasKey(id)) throw httpError(409, 'ابتدا کلید Donofa را ثبت کنید');
    await donofa.sync(id, { forceBackfill: true });
    const { errors } = donofa.statusOf(id);
    if (errors.goal || errors.list) throw httpError(502, 'همگام‌سازی هدف یا فهرست دونیت‌ها کامل نشد');
    return res.json({ ok: true, donations: recentDonations(id, 20), synced_at: Date.now(), donofa_status: donofa.statusOf(id), goal: donofa.goalFor(id) });
  }
  if (b.action === 'test_telegram' || b.telegramHandle !== undefined) {
    if (!adminStore.isFlagEnabled('telegram_bot')) {
      throw httpError(503, 'ربات تلگرام در حال حاضر توسط مالک سایت موقتاً غیرفعال است');
    }
    return res.json(await telegram.sendTest(id));
  }

  const out = { ok: true };
  let touched = false;

  if (b.settings && typeof b.settings === 'object' && !Array.isArray(b.settings)) {
    const s = b.settings;
    const patch = {};
    if (s.botEnabled !== undefined) patch.bot_enabled = s.botEnabled === true;
    if (s.bot_enabled !== undefined) patch.bot_enabled = s.bot_enabled === true;
    const features = {};
    if (s.welcomeEnabled !== undefined) features.greeting = s.welcomeEnabled === true;
    if (s.donationThanksEnabled !== undefined) features.donofa_thanks = s.donationThanksEnabled === true;
    if (Object.keys(features).length) patch.features = features;
    if (s.welcomeMessage !== undefined) patch.greeting = str(s.welcomeMessage, 300);
    const socialInput = s.socials !== undefined ? s.socials : s.social;
    if (socialInput !== undefined) {
      if (!socialInput || typeof socialInput !== 'object' || Array.isArray(socialInput)) {
        throw httpError(400, 'بخش شبکه‌های اجتماعی معتبر نیست');
      }
      // An old cached SPA still carries the demo placeholder accounts;
      // never persist them as a real streamer's socials.
      const cleaned = {};
      for (const [key, value] of Object.entries(socialInput)) {
        cleaned[key] = typeof value === 'string' && value.includes('demo_streamer') ? '' : value;
      }
      try {
        patch.social = social.cleanSocial(cleaned);
      } catch (e) {
        throw httpError(400, e.message);
      }
    }
    if (Object.keys(patch).length) {
      out.settings = updateSettings(id, patch);
      auditReq(req, patch.social ? 'social_edit' : 'settings_edit',
        patch.social ? 'ویرایش آیدی شبکه‌های اجتماعی' : 'ویرایش تنظیمات ربات');
      realtime.publish(id, 'settings', out.settings);
      touched = true;
    }
  }

  if (b.chatroom_id !== undefined) {
    const cid = kickChat.setChatroomId(id, Number(b.chatroom_id));
    if (!cid) throw httpError(400, 'شناسه چت‌روم معتبر نیست');
    out.chatroom_id = cid;
    touched = true;
  }

  if (b.donofaGoalTitle !== undefined || b.donofaGoalTarget !== undefined) {
    const patch = {};
    if (b.donofaGoalTitle !== undefined) patch.goal_title = str(b.donofaGoalTitle, 100) || null;
    if (b.donofaGoalTarget !== undefined) {
      const t = Number(b.donofaGoalTarget);
      if (!Number.isInteger(t) || t < 0 || t > 1e12) throw httpError(400, 'مبلغ هدف نامعتبر است');
      patch.goal_target = t;
    }
    out.donation_settings = donofa.saveSettings(id, patch);
    auditReq(req, 'donation_settings', 'ویرایش تنظیمات دونیت و هدف');
    touched = true;
  }

  if (b.streamTitle !== undefined && str(b.streamTitle, 140)) {
    out.title = await stream.setTitle(id, b.streamTitle);
    auditReq(req, 'stream_title', `تغییر عنوان استریم: ${str(out.title, 80)}`);
    touched = true;
  }

  if (!touched) throw httpError(400, 'درخواست راه‌اندازی شناخته نشد');
  return res.json(out);
}));

api.get('/dashboard', wrap(async (req, res) => {
  const id = req.channel.id;
  const now = Date.now();
  // Moderators see the full dashboard incl. donations (batch-2 near-owner
  // policy, item G); only key management is owner-only.
  const donView = await donationView(id, 20);
  const counters = countersOf(id, donView);
  let donofaTopError = null;
  const topList = donView.donations_source === 'public'
    ? publicTop(donView)
    : await donofa.top(id).catch((e) => {
      donofaTopError = e.message || 'خطا در ارتباط با Donofa';
      return [];
    });
  res.json({
    fetched_at: Date.now(),
    counters,
    setup: setupWizardFor(req.channel),
    leaderboard: db.prepare(`SELECT username, points, experience, CAST(experience / 100 AS INTEGER) + 1 AS level, streak_days, watch_tickets, watch_minutes FROM users WHERE channel_id = ? AND kick_user_id != COALESCE((SELECT kick_user_id FROM bot_account WHERE id = 1), -1) AND ${knownBots.knownBotExclusionSql().sql} ORDER BY points DESC LIMIT 10`).all(id, ...knownBots.knownBotExclusionSql().params),
    returning: db.prepare('SELECT username, returned_at FROM users WHERE channel_id = ? AND returned_at >= ? ORDER BY returned_at DESC LIMIT 10').all(id, now - DAY),
    absent: db.prepare('SELECT username, last_seen FROM users WHERE channel_id = ? AND last_seen > 0 AND last_seen < ? ORDER BY last_seen ASC LIMIT 10').all(id, now - 3 * DAY),
    songs: songQueue(id),
    donations: donView.donations,
    donations_source: donView.donations_source,
    donofa_public: donView.donofa_public,
    events: recentEvents(id, donView, 20),
    goal: donofa.goalFor(id),
    top: topList,
    top_source: donView.donations_source,
    donofa_status: { ...donofa.statusOf(id), top_error: donofaTopError },
    reymit_status: reymit.statusOf(id),
    donation_platform: reymit.platformOf(id),
    stats: reports.dashboardStats(id, { followers: counters.followers_count }),
    engagement: {
      drop: engagement.activeDrop(id),
      prediction: engagement.activePrediction(id),
      queue: engagement.queueView(id),
    },
    quota: quotaOf(req.channel),
    active_raffle: rafflesPolls.activeRaffle(id),
    active_poll: rafflesPolls.activePoll(id),
    social: social.socialStats(getSettings(id)),
    monitor: monitor.status(id),
  });
}));

// Real social follower/subscriber/member numbers for the dashboard cards,
// fetched per account (several accounts per platform are supported) from
// public sources in social-stats.js. Anything a source cannot answer stays
// available:false («آمار در دسترس نیست») — never a fabricated number.
// Owner and moderators both reach this (no requireOwner), like the rest of
// the dashboard payload.
api.get('/social/stats', wrap(async (req, res) => {
  const settings = getSettings(req.channel.id);
  const base = social.socialStats(settings);
  // Batch 19: fetch from the NORMALIZED account lists (zipping raw
  // stored entries by index misaligned results onto wrong accounts),
  // and ?force=1 (refresh/retry buttons) bypasses the failure cache.
  const normalized = Object.fromEntries(base.map((n) => [n.key, n.accounts]));
  const force = req.query.force === '1';
  const fetched = await socialStats.fetchChannelSocialStats(normalized, { force });
  const items = base.map((n) => {
    const results = Array.isArray(fetched[n.key]) ? fetched[n.key] : [];
    const accounts = n.accounts.map((a, i) => {
      const f = results[i] || {};
      return {
        ...a,
        followers: typeof f.count === 'number' ? f.count : null,
        stats_text: f.available ? f.text : null,
        stats_available: !!f.available,
        stats_reason: f.reason || null,
        fetched_at: f.fetched_at || null,
      };
    });
    const primary = accounts[0] || {};
    return {
      ...n,
      accounts,
      followers: primary.followers ?? null,
      stats_text: primary.stats_text ?? null,
      stats_available: !!primary.stats_available,
      stats_reason: primary.stats_reason ?? null,
      fetched_at: primary.fetched_at ?? null,
    };
  });
  res.setHeader('Cache-Control', 'no-store');
  res.json({ items, fetched_at: Date.now() });
}));

api.get('/reports', (req, res) => {
  const id = req.channel.id;
  res.json({
    sessions: reports.reportsOf(id),
    week: reports.weekStrip(id),
    highlights: reports.highlightsOf(id),
    stats: reports.dashboardStats(id, { followers: countersOf(id).followers_count }),
  });
});

// Batch 10: custom report search (date range, type, username text) with
// drill-down rows, plus CSV export of the same filtered result.
api.get('/reports/search', (req, res) => {
  const result = reports.searchReports(req.channel.id, {
    type: str(req.query.type, 20),
    from: Number(req.query.from) || 0,
    to: Number(req.query.to) || 0,
    q: str(req.query.q, 80),
    limit: Number(req.query.limit) || 100,
  });
  if (req.query.format === 'csv') {
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="patoghbot-report-${result.type}.csv"`);
    return res.send(reports.searchCsv(result));
  }
  res.json(result);
});

// Batch 10: top donators for the donations section (3/5/10, period).
api.get('/donations/top', (req, res) => {
  res.json(reports.topDonators(req.channel.id, {
    limit: Number(req.query.limit) || 5,
    period: str(req.query.period, 10),
  }));
});

async function buildCockpitPayload(channel, role, moderatorId = null) {
  const id = channel.id;
  // Moderators get the full cockpit incl. donations (batch-2 near-owner
  // policy, item G); only key management is owner-only.
  const topChatterId = bot.topChatterOf(id);
  const chat = db.prepare('SELECT * FROM chat_messages WHERE channel_id = ? AND deleted = 0 ORDER BY created_at DESC LIMIT 150')
    .all(id).reverse().map((row) => bot.toChatView(row, { topChatterId }));
  const pinned = db.prepare('SELECT * FROM chat_messages WHERE channel_id = ? AND pinned = 1 AND deleted = 0 ORDER BY created_at DESC LIMIT 1').get(id);
  const self = db.prepare('SELECT points, streak_days FROM users WHERE channel_id = ? AND kick_user_id = ?').get(id, id);
  const donView = await donationView(id, 10);
  const counters = countersOf(id, donView);
  const settingsRes = readSettings(id);
  const settings = settingsRes.settings;
  const donofaStatus = donofa.statusOf(id);
  return {
    fetched_at: Date.now(),
    channel: { id: channel.id, slug: channel.slug, username: channel.username },
    status: stream.snapshot(id),
    counters,
    chat,
    pinned: pinned ? bot.toChatView(pinned, { topChatterId }) : null,
    samples: db.prepare('SELECT at, viewers FROM viewer_samples WHERE channel_id = ? AND at >= ? ORDER BY at').all(id, Date.now() - 30 * 60e3),
    donations: donView.donations,
    donations_source: donView.donations_source,
    donofa_public: donView.donofa_public,
    events: recentEvents(id, donView, 20),
    goal: donofa.goalFor(id),
    self: { points: self?.points || 0, streak_days: self?.streak_days || 0 },
    quota: quotaOf(channel),
    settings,
    settings_error: settingsRes.error,
    role,
    songs: songQueue(id),
    active_raffle: rafflesPolls.activeRaffle(id),
    active_poll: rafflesPolls.activePoll(id),
    engagement: {
      drop: engagement.activeDrop(id),
      prediction: engagement.activePrediction(id),
      queue: engagement.queueView(id),
    },
    connection: heartbeat.statusOf(id),
    connections: {
      webhook: heartbeat.statusOf(id),
      donofa: donofaStatus,
    },
    // Drives the cockpit warning bar: commands stay silent until
    // PATOGHbot is a moderator in this channel.
    bot_mod_status: settings.bot_mod_status || 'unknown',
    bot_connected: !!db.prepare('SELECT access_token FROM bot_account WHERE id = 1').get()?.access_token,
    // A moderator who also has their own channel can jump back to it.
    own_channel: role === 'moderator' && moderatorId ? channelIdentity(getChannel(moderatorId)) : null,
    view_as: role === 'admin' ? { slug: channel.slug } : null,
  };
}

api.get('/cockpit', wrap(async (req, res) => {
  res.json(await buildCockpitPayload(req.channel, req.role, req.moderatorId));
}));

const CHAT_FILTERS = {
  all: '',
  important: `AND (flagged = 1 OR ${IMPORTANT_BADGES.map((b) => `badges LIKE '%"type":"${b}"%'`).join(' OR ')})`,
  commands: 'AND is_command = 1',
  donations: 'AND username IN (SELECT donor FROM donations WHERE channel_id = chat_messages.channel_id)',
  mod: 'AND flagged = 1',
};

api.get('/chat', (req, res) => {
  const topChatterId = bot.topChatterOf(req.channel.id);
  const where = Object.hasOwn(CHAT_FILTERS, req.query.filter) ? CHAT_FILTERS[req.query.filter] : '';
  const rows = db.prepare(`SELECT * FROM chat_messages WHERE channel_id = ? AND deleted = 0 ${where} ORDER BY created_at DESC LIMIT 150`)
    .all(req.channel.id).reverse();
  res.json({ items: rows.map((row) => bot.toChatView(row, { topChatterId })) });
});

// Round-4 §15 — in «نگاه» (view-only) mode every moderation action is
// refused server-side, not just hidden in the UI: delete, pin, ban and
// timeout all need the mode switched off first.
function requireNotViewOnly(req, res, next) {
  if (getSettings(req.channel.id).stream_safe === true) {
    return res.status(409).json({ error: 'view_only', message: 'در حالت نگاه، اقدامات مادریشن غیرفعال است؛ اول حالت نگاه را از کاکپیت خاموش کنید' });
  }
  next();
}

api.post('/chat/say', wrap(async (req, res) => {
  // A moderator sends with their own token, under their own name — never the streamer's.
  const opts = req.role === 'moderator' ? { as: 'moderator', moderatorId: req.moderatorId } : { as: 'channel' };
  const replyTo = str(req.body.reply_to_message_id, 64) || null;
  if (replyTo) opts.replyTo = replyTo;
  const id = await bot.say(req.channel.id, str(req.body.text, 500), opts);
  if (req.role === 'admin') auditReq(req, 'chat_say', `ارسال پیام در چت به‌نام استریمر: ${str(req.body.text, 80)}`);
  res.json({ ok: true, id });
}));

api.post('/chat/:id/delete', requireNotViewOnly, wrap(async (req, res) => {
  await bot.remove(req.channel.id, str(req.params.id, 64), req.role === 'moderator' ? { as: 'moderator', moderatorId: req.moderatorId } : {});
  if (req.role !== 'owner') auditReq(req, 'chat_delete', 'حذف پیام از چت');
  res.json({ ok: true });
}));

api.post('/moderation/bans', requireNotViewOnly, wrap(async (req, res) => {
  const body = req.body || {};
  await moderation.ban(req.channel.id, body.user_id, { duration: body.duration, reason: body.reason }, req.role === 'moderator' ? { as: 'moderator', moderatorId: req.moderatorId } : {});
  if (req.role !== 'owner') auditReq(req, 'chat_ban', `بن/تایم‌اوت کاربر ${body.user_id}`);
  res.json({ ok: true });
}));

api.delete('/moderation/bans', requireNotViewOnly, wrap(async (req, res) => {
  await moderation.unban(req.channel.id, req.body?.user_id, req.role === 'moderator' ? { as: 'moderator', moderatorId: req.moderatorId } : {});
  if (req.role !== 'owner') auditReq(req, 'chat_unban', `رفع بن کاربر ${req.body?.user_id}`);
  res.json({ ok: true });
}));

function chatRow(channelId, messageId) {
  const row = db.prepare('SELECT * FROM chat_messages WHERE id = ? AND channel_id = ?').get(messageId, channelId);
  if (!row) throw httpError(404, 'پیام پیدا نشد');
  return row;
}

api.post('/chat/:id/approve', (req, res) => {
  const id = req.channel.id;
  chatRow(id, str(req.params.id, 64));
  db.prepare('UPDATE chat_messages SET flagged = 0, flag_reason = NULL WHERE id = ? AND channel_id = ?').run(str(req.params.id, 64), id);
  realtime.publish(id, 'chat_update', { id: str(req.params.id, 64), flagged: false, flag_reason: null });
  res.json({ ok: true });
});

api.post('/chat/:id/pin', requireNotViewOnly, (req, res) => {
  const id = req.channel.id;
  const row = chatRow(id, str(req.params.id, 64));
  const pin = !row.pinned;
  const prevPinned = db.prepare('SELECT id FROM chat_messages WHERE channel_id = ? AND pinned = 1').all(id);
  db.prepare('UPDATE chat_messages SET pinned = 0 WHERE channel_id = ?').run(id);
  if (pin) db.prepare('UPDATE chat_messages SET pinned = 1 WHERE id = ? AND channel_id = ?').run(row.id, id);
  const topChatterId = bot.topChatterOf(id);
  const view = pin ? bot.toChatView({ ...row, pinned: 1 }, { topChatterId }) : null;
  for (const prev of prevPinned) {
    if (prev.id !== row.id) realtime.publish(id, 'chat_update', { id: prev.id, pinned: false });
  }
  realtime.publish(id, 'chat_update', { id: row.id, pinned: pin });
  realtime.publish(id, 'pinned', view);
  res.json({ ok: true, pinned: pin, message: view });
});

api.post('/bot/mute', (req, res) => {
  const settings = updateSettings(req.channel.id, { muted: req.body.muted === true });
  auditReq(req, 'bot_mute', settings.muted ? 'بی‌صدا کردن ربات' : 'خروج ربات از حالت بی‌صدا');
  realtime.publish(req.channel.id, 'settings', settings);
  res.json({ ok: true, muted: settings.muted, bot_enabled: settings.bot_enabled });
});

api.post('/bot/toggle', (req, res) => {
  const enabled = req.body?.enabled !== false;
  const settings = updateSettings(req.channel.id, { bot_enabled: enabled });
  auditReq(req, 'bot_toggle', enabled ? 'روشن کردن ربات' : 'خاموش کردن ربات');
  realtime.publish(req.channel.id, 'settings', settings);
  res.json({ ok: true, bot_enabled: settings.bot_enabled, muted: settings.muted });
});

api.put('/settings', (req, res) => {
  const b = req.body || {};
  const patch = {};
  if (b.prefix !== undefined) {
    const p = str(b.prefix, 3);
    if (!p) throw httpError(400, 'پیشوند دستور نمی‌تواند خالی باشد');
    patch.prefix = p;
  }
  if (b.bot_name !== undefined) patch.bot_name = str(b.bot_name, 30);
  if (b.greeting !== undefined) patch.greeting = str(b.greeting, 300);
  if (Array.isArray(b.banned_words)) patch.banned_words = b.banned_words.map((w) => str(w, 40)).filter(Boolean).slice(0, 100);
  if (Array.isArray(b.streamer_usernames)) patch.streamer_usernames = b.streamer_usernames.map((w) => str(w, 30)).filter(Boolean).slice(0, 10);
  if (b.cockpit_layout !== undefined) {
    const l = b.cockpit_layout || {};
    const known = ['goal', 'category', 'status', 'control'];
    const hidden = Array.isArray(l.hidden) ? l.hidden.filter((x) => known.includes(x)) : [];
    patch.cockpit_layout = { hidden, chat_wide: l.chat_wide === true };
  }
  if (b.stream_safe !== undefined) patch.stream_safe = b.stream_safe === true;
  if (b.social !== undefined && typeof b.social === 'object' && !Array.isArray(b.social)) {
    try {
      patch.social = social.cleanSocial(b.social);
    } catch (e) {
      throw httpError(400, e.message);
    }
  }
  if (b.bot_enabled !== undefined) patch.bot_enabled = b.bot_enabled === true;
  if (b.features !== undefined && typeof b.features === 'object' && !Array.isArray(b.features)) {
    patch.features = parseFeatures(b.features, getSettings(req.channel.id).features);
  }
  if (b.moderation_filters !== undefined) patch.moderation_filters = parseFilters(b.moderation_filters, getSettings(req.channel.id).moderation_filters);
  const settings = updateSettings(req.channel.id, patch);
  const changed = Object.keys(patch);
  if (changed.length) {
    auditReq(req, changed.includes('social') ? 'social_edit' : 'settings_edit',
      changed.includes('social') ? 'ویرایش آیدی شبکه‌های اجتماعی' : `ویرایش تنظیمات: ${changed.join('، ')}`);
  }
  realtime.publish(req.channel.id, 'settings', settings);
  res.json(settings);
});

api.get('/settings/export', (req, res) => {
  const s = getSettings(req.channel.id);
  const commands = db.prepare('SELECT name, response, aliases, enabled, cooldown_sec, user_cooldown_sec, min_messages, required_role, live_only FROM commands WHERE channel_id = ? ORDER BY id')
    .all(req.channel.id).map((c) => ({ ...c, aliases: parseAliases(c.aliases), enabled: !!c.enabled, live_only: !!c.live_only }));
  const timers = db.prepare('SELECT name, message, interval_sec, min_messages, enabled FROM timers WHERE channel_id = ? ORDER BY id')
    .all(req.channel.id).map((t) => ({ ...t, enabled: !!t.enabled }));
  res.setHeader('Cache-Control', 'no-store');
  res.json({
    format: 'patoghbot-settings',
    version: 1,
    settings: {
      prefix: s.prefix, bot_name: s.bot_name, greeting: s.greeting, banned_words: s.banned_words,
      moderation_filters: s.moderation_filters, features: s.features, streamer_usernames: s.streamer_usernames,
      stream_safe: s.stream_safe, cockpit_layout: s.cockpit_layout, social: s.social || {},
    },
    commands,
    timers,
  });
});

const settingsImportLimit = rateLimit({ windowMs: 60e3, max: 5 });
api.put('/settings/import', requireOwner, settingsImportLimit, (req, res) => {
  const body = req.body || {};
  const plan = planOfChannel(req.channel);
  if (body.format !== 'patoghbot-settings' || body.version !== 1) throw httpError(400, 'ساختار یا نسخه‌ی فایل تنظیمات پشتیبانی نمی‌شود');
  if (!body.settings || typeof body.settings !== 'object' || Array.isArray(body.settings)) throw httpError(400, 'بخش تنظیمات فایل معتبر نیست');
  if (!Array.isArray(body.commands) || !Array.isArray(body.timers)) throw httpError(400, 'فهرست دستورها یا تایمرها معتبر نیست');
  if (body.commands.length > plan.commands || body.timers.length > plan.timers) throw httpError(409, 'این فایل از سقف دستورها یا تایمرهای پلن فعلی بیشتر است');

  const settings = {
    prefix: str(body.settings.prefix, 3),
    bot_name: str(body.settings.bot_name, 30),
    greeting: str(body.settings.greeting, 300),
    banned_words: Array.isArray(body.settings.banned_words)
      ? body.settings.banned_words.map((w) => str(w, 40)).filter(Boolean).slice(0, 100)
      : null,
    moderation_filters: parseFilters(body.settings.moderation_filters),
  };
  if (!settings.prefix || !settings.banned_words) throw httpError(400, 'تنظیمات فایل ناقص است');
  if (body.settings.streamer_usernames !== undefined) {
    if (!Array.isArray(body.settings.streamer_usernames)) throw httpError(400, 'فهرست استریمرهای فایل معتبر نیست');
    settings.streamer_usernames = body.settings.streamer_usernames.map((name) => str(name, 30)).filter(Boolean).slice(0, 10);
  }
  if (body.settings.stream_safe !== undefined) {
    if (typeof body.settings.stream_safe !== 'boolean') throw httpError(400, 'وضعیت حالت امن استریم معتبر نیست');
    settings.stream_safe = body.settings.stream_safe;
  }
  if (body.settings.cockpit_layout !== undefined) {
    const layout = body.settings.cockpit_layout || {};
    const known = ['goal', 'category', 'status', 'control'];
    const hidden = Array.isArray(layout.hidden) ? layout.hidden.filter((item) => known.includes(item)) : [];
    settings.cockpit_layout = { hidden, chat_wide: layout.chat_wide === true };
  }
  if (body.settings.features !== undefined && typeof body.settings.features === 'object' && !Array.isArray(body.settings.features)) {
    settings.features = parseFeatures(body.settings.features);
  }
  if (body.settings.social !== undefined) {
    if (typeof body.settings.social !== 'object' || Array.isArray(body.settings.social)) throw httpError(400, 'بخش شبکه‌های اجتماعی فایل معتبر نیست');
    try {
      settings.social = social.cleanSocial(body.settings.social);
    } catch (e) {
      throw httpError(400, e.message);
    }
  }

  const names = new Set();
  const commands = body.commands.map((item) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) throw httpError(400, 'یکی از دستورهای فایل معتبر نیست');
    const name = commandName(item.name);
    const response = str(item.response, 400);
    const aliasInput = item.aliases ?? [];
    if (!COMMAND_NAME.test(name) || !response) throw httpError(400, 'نام یا پاسخ یکی از دستورها معتبر نیست');
    if (name === 'امتیاز') throw httpError(409, 'نام دستور داخلی «امتیاز» رزرو شده است');
    if (!Array.isArray(aliasInput) || aliasInput.length > 10) throw httpError(400, 'برای هر دستور حداکثر ۱۰ نام جایگزین مجاز است');
    const aliases = [...new Set(aliasInput.map(commandName).filter(Boolean))];
    if (aliases.length !== aliasInput.filter((alias) => str(alias, 30).trim()).length || aliases.some((alias) => !COMMAND_NAME.test(alias))) {
      throw httpError(400, 'نام جایگزین یکی از دستورها معتبر نیست یا تکراری است');
    }
    if (aliases.includes('امتیاز')) throw httpError(409, 'نام جایگزین «امتیاز» رزرو شده است');
    for (const value of [name, ...aliases]) {
      if (names.has(value)) throw httpError(409, 'نام دستور یا نام جایگزین تکراری است');
      names.add(value);
    }
    const role = str(item.required_role || 'all', 20);
    if (!COMMAND_ROLES.includes(role)) throw httpError(400, 'سطح دسترسی یکی از دستورها معتبر نیست');
    if ((item.enabled !== undefined && typeof item.enabled !== 'boolean') || (item.live_only !== undefined && typeof item.live_only !== 'boolean')) {
      throw httpError(400, 'وضعیت روشن/خاموش دستور معتبر نیست');
    }
    const cooldown = Number(item.cooldown_sec ?? 10);
    const userCooldown = Number(item.user_cooldown_sec ?? 0);
    if (![cooldown, userCooldown].every((value) => Number.isInteger(value) && value >= 0 && value <= 3600)) {
      throw httpError(400, 'کول‌داون دستور باید عدد صحیح بین صفر و ۳۶۰۰ باشد');
    }
    const minimum = Number(item.min_messages ?? 0);
    if (!Number.isInteger(minimum) || minimum < 0 || minimum > 1000) throw httpError(400, 'حداقل پیام دستور معتبر نیست');
    return { name, response, aliases, minimum, enabled: item.enabled !== false, cooldown, userCooldown, role, liveOnly: item.live_only === true };
  });

  const timers = body.timers.map((item) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) throw httpError(400, 'یکی از تایمرهای فایل معتبر نیست');
    const name = str(item.name, 40);
    const message = str(item.message, 400);
    const interval = Number(item.interval_sec);
    if (item.enabled !== undefined && typeof item.enabled !== 'boolean') throw httpError(400, 'وضعیت روشن/خاموش تایمر معتبر نیست');
    if (!name || !message || !Number.isInteger(interval) || interval < 60 || interval > 86400 || interval % 60 !== 0) {
      throw httpError(400, 'نام، متن یا فاصله‌ی یکی از تایمرها معتبر نیست');
    }
    return { name, message, interval, minimum: timerMinimum(item.min_messages ?? 0), enabled: item.enabled !== false };
  });

  const id = req.channel.id;
  const apply = db.transaction(() => {
    const next = updateSettings(id, settings);
    db.prepare('DELETE FROM commands WHERE channel_id = ?').run(id);
    db.prepare('DELETE FROM timers WHERE channel_id = ?').run(id);
    const addCommand = db.prepare(`INSERT INTO commands (channel_id, name, response, aliases, enabled, cooldown_sec, user_cooldown_sec, min_messages, required_role, live_only, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    commands.forEach((c) => addCommand.run(id, c.name, c.response, JSON.stringify(c.aliases), c.enabled ? 1 : 0, c.cooldown, c.userCooldown, c.minimum, c.role, c.liveOnly ? 1 : 0, Date.now()));
    const addTimer = db.prepare('INSERT INTO timers (channel_id, name, message, interval_sec, min_messages, enabled) VALUES (?, ?, ?, ?, ?, ?)');
    timers.forEach((t) => addTimer.run(id, t.name, t.message, t.interval, t.minimum, t.enabled ? 1 : 0));
    return next;
  });
  const nextSettings = apply();
  auditReq(req, 'settings_import', 'وارد کردن فایل تنظیمات (جایگزینی دستورها و تایمرها)');
  realtime.publish(id, 'settings', nextSettings);
  res.json({ ok: true, settings: nextSettings, commands: commands.length, timers: timers.length });
});

api.post('/stream/title', wrap(async (req, res) => {
  const title = await stream.setTitle(req.channel.id, req.body.title);
  auditReq(req, 'stream_title', `تغییر عنوان استریم: ${str(title, 80)}`);
  res.json({ ok: true, title });
}));

api.post('/stream/category', wrap(async (req, res) => {
  await stream.setCategory(req.channel.id, req.body.category_id, req.body.name, req.body.thumb);
  auditReq(req, 'stream_category', `تغییر کتگوری استریم: ${str(req.body.name, 60)}`);
  res.json({ ok: true });
}));

api.get('/categories/search', wrap(async (req, res) => {
  res.json({ items: await categories.search(str(req.query.q, 100)) });
}));

api.get('/categories/defaults', wrap(async (req, res) => {
  res.json(await categories.defaults(req.channel.id));
}));

api.post('/categories/favorite', (req, res) => {
  res.json(categories.toggleFavorite(req.channel.id, req.body || {}));
});

api.get('/emotes', wrap(async (req, res) => {
  res.json({ items: await categories.channelEmotes(req.channel.slug) });
}));

api.get('/commands/builtins', (req, res) => {
  res.json({ items: bot.builtinCatalogFor(req.channel.id) });
});

api.put('/commands/builtins/:key', (req, res) => {
  const key = str(req.params.key, 30).toLowerCase();
  const entry = bot.BUILTIN_CATALOG.find((b) => b.key === key);
  if (!entry) throw httpError(404, 'دستور داخلی پیدا نشد');
  const body = req.body || {};
  const settings = getSettings(req.channel.id);
  const current = (settings.builtin_overrides && settings.builtin_overrides[key]) || {};
  const enabled = body.enabled === undefined ? current.enabled !== false : body.enabled === true;
  const cooldown = body.cooldown_sec === undefined ? (Number.isInteger(current.cooldown_sec) ? current.cooldown_sec : 5) : Number(body.cooldown_sec);
  const role = body.required_role === undefined ? (current.required_role || entry.role || 'all') : str(body.required_role, 20);
  if (!Number.isInteger(cooldown) || cooldown < 0 || cooldown > 3600) throw httpError(400, 'کول‌داون باید عدد صحیح بین صفر و ۳۶۰۰ باشد');
  if (!COMMAND_ROLES.includes(role)) throw httpError(400, 'سطح دسترسی دستور معتبر نیست');
  const nextOverrides = {
    ...(settings.builtin_overrides || {}),
    [key]: { enabled, cooldown_sec: cooldown, required_role: role },
  };
  const updated = updateSettings(req.channel.id, { builtin_overrides: nextOverrides });
  auditReq(req, 'command_toggle', `دستور داخلی «${entry.name}»: ${enabled ? 'روشن' : 'خاموش'}`);
  realtime.publish(req.channel.id, 'settings', updated);
  const item = bot.builtinCatalogFor(req.channel.id).find((b) => b.key === key);
  res.json({ ok: true, item });
});

// Raffles & Giveaways
api.get('/raffles', (req, res) => {
  const id = req.channel.id;
  res.json({ active: rafflesPolls.activeRaffle(id), items: rafflesPolls.listRaffles(id) });
});

function startDraw(req, res) {
  const id = req.channel.id;
  const keyword = str(req.body?.keyword, 30).replace(/^[!؟?]/u, '').toLowerCase();
  if (keyword && (/\s/u.test(keyword) || bot.BUILTIN_CATALOG.some(b => b.key !== 'enter' && [b.name, ...(b.aliases || [])].some(alias => alias.toLowerCase() === keyword)))) {
    throw httpError(400, 'برای قرعه‌کشی یک کلمهٔ بدون فاصله و متفاوت از دستورهای داخلی انتخاب کنید.');
  }
  const item = rafflesPolls.createRaffle(id, req.body || {});
  const s = getSettings(id);
  const prefix = s.prefix || '!';
  if (isFeatureEnabled(s, 'raffles_polls')) {
    bot.say(id, `قرعه‌کشی «${item.title}» شروع شد! برای شرکت در چت بنویسید: ${prefix}${item.keyword}`).catch(() => {});
  }
  res.json({ ok: true, item });
}
api.post('/raffles', startDraw);

function pickWinner(req, res) {
  const id = req.channel.id;
  const item = rafflesPolls.drawRaffle(id, req.params.id);
  if (isFeatureEnabled(getSettings(id), 'raffles_polls')) {
    bot.say(id, `برنده قرعه‌کشی «${item.title}»: @${item.winner_username} (از بین ${item.entries_count} شرکت‌کننده)!`).catch(() => {});
  }
  res.json({ ok: true, item });
}
api.post('/raffles/:id/draw', pickWinner);

function endDraw(req, res) {
  res.json(rafflesPolls.closeRaffle(req.channel.id, req.params.id));
}
api.post('/raffles/:id/close', endDraw);

// Live Chat Polls
api.get('/polls', (req, res) => {
  const id = req.channel.id;
  res.json({ active: rafflesPolls.activePoll(id), items: rafflesPolls.listPolls(id) });
});

api.post('/polls', (req, res) => {
  const id = req.channel.id;
  const item = rafflesPolls.createPoll(id, req.body || {});
  const s = getSettings(id);
  const prefix = s.prefix || '!';
  const optsText = item.options.map((o) => `${o.index}. ${o.label}`).join(' | ');
  if (isFeatureEnabled(s, 'raffles_polls')) {
    bot.say(id, `نظرسنجی: ${item.question} — ${optsText} (رأی با ${prefix}رای شماره)`).catch(() => {});
  }
  res.json({ ok: true, item });
});

api.post('/polls/:id/close', (req, res) => {
  const id = req.channel.id;
  const item = rafflesPolls.closePoll(id, req.params.id);
  const winner = [...(item.options || [])].sort((a, b) => b.votes - a.votes)[0];
  if (winner && item.total_votes > 0 && isFeatureEnabled(getSettings(id), 'raffles_polls')) {
    bot.say(id, `نظرسنجی «${item.question}» بسته شد — بیشترین رأی: ${winner.label} (${winner.percent}٪ از ${item.total_votes} رأی).`).catch(() => {});
  }
  res.json({ ok: true, item });
});

// Batch 14 engagement: point drops, predictions, viewer queue.
// Dashboard/cockpit control mirrors the chat commands; chat announce
// uses the same Persian texts as bot.js.
api.get('/engagement', (req, res) => {
  const id = req.channel.id;
  res.json({
    drop: engagement.activeDrop(id),
    prediction: engagement.activePrediction(id),
    queue: engagement.queueView(id),
  });
});
api.post('/engagement/drop', (req, res) => {
  const id = req.channel.id;
  const drop = engagement.startDrop(id, {
    amount: Number(req.body?.amount), minutes: Number(req.body?.minutes) || 5,
    claimCommand: str(req.body?.claim_command, 30) || 'دریافت',
    maxClaims: Number(req.body?.max_claims) || 0, by: req.channel.username,
  });
  const prefix = getSettings(id).prefix || '!';
  if (isFeatureEnabled(getSettings(id), 'point_drops')) {
    bot.say(id, `🎁 دراپ امتیاز شروع شد! ${engagement.faNum(drop.amount)} امتیاز برای هر نفر؛ بزن ${prefix}${drop.claim_command} تا بگیری.`).catch(() => {});
  }
  realtime.publish(id, 'engagement', {});
  res.json({ ok: true, drop });
});
api.post('/engagement/drop/stop', (req, res) => {
  const drop = engagement.stopDrop(req.channel.id);
  realtime.publish(req.channel.id, 'engagement', {});
  res.json({ ok: true, drop });
});
api.post('/engagement/prediction', (req, res) => {
  const id = req.channel.id;
  const pred = engagement.createPrediction(id, {
    title: str(req.body?.title, 120), options: req.body?.options, by: req.channel.username,
  });
  const prefix = getSettings(id).prefix || '!';
  if (isFeatureEnabled(getSettings(id), 'predictions')) {
    const lines = pred.options.map((o, i) => `${engagement.faNum(i + 1)}) ${o}`).join(' | ');
    bot.say(id, `🔮 پیش‌بینی: ${pred.title} — ${lines} — شرط: ${prefix}پیش‌بینی شماره مقدار`).catch(() => {});
  }
  realtime.publish(id, 'engagement', {});
  res.json({ ok: true, prediction: pred });
});
api.post('/engagement/prediction/lock', (req, res) => {
  const pred = engagement.lockPrediction(req.channel.id);
  realtime.publish(req.channel.id, 'engagement', {});
  res.json({ ok: true, prediction: pred });
});
api.post('/engagement/prediction/resolve', (req, res) => {
  const id = req.channel.id;
  const r = engagement.resolvePrediction(id, Number(req.body?.winning_option));
  if (isFeatureEnabled(getSettings(id), 'predictions')) {
    const win = r.prediction.options[r.prediction.winning_option];
    bot.say(id, r.refunded
      ? `نتیجه پیش‌بینی «${r.prediction.title}»: ${win} — برنده‌ای نبود، شرط‌ها برگشت.`
      : `🏆 نتیجه پیش‌بینی «${r.prediction.title}»: ${win} برنده شد!`).catch(() => {});
  }
  realtime.publish(id, 'engagement', {});
  res.json({ ok: true, ...r });
});
api.post('/engagement/prediction/cancel', (req, res) => {
  const r = engagement.cancelPrediction(req.channel.id);
  realtime.publish(req.channel.id, 'engagement', {});
  res.json({ ok: true, ...r });
});
api.post('/engagement/queue', (req, res) => {
  const id = req.channel.id;
  const action = str(req.body?.action, 20);
  let view;
  if (action === 'open') view = engagement.setQueueOpen(id, true, str(req.body?.title, 80));
  else if (action === 'close') view = engagement.setQueueOpen(id, false);
  else if (action === 'next') {
    const r = engagement.nextInQueue(id);
    if (r.called && isFeatureEnabled(getSettings(id), 'viewer_queue')) {
      bot.say(id, `نفر بعد از صف: @${r.called.username}`).catch(() => {});
    }
    view = r.view;
    realtime.publish(id, 'engagement', {});
    return res.json({ ok: true, called: r.called, queue: view });
  } else if (action === 'remove') view = engagement.removeFromQueue(id, str(req.body?.username, 40)).view;
  else if (action === 'clear') view = engagement.clearQueue(id);
  else throw httpError(400, 'عملیات صف نامعتبر است');
  realtime.publish(id, 'engagement', {});
  res.json({ ok: true, queue: view });
});

const parseAliases = (value) => {
  try {
    const parsed = JSON.parse(value || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch { return []; }
};

function commandName(value) {
  return str(value, 30).toLowerCase().replace(/^[!؟?]/, '');
}

api.get('/commands', (req, res) => {
  const query = str(req.query.q, 40).toLocaleLowerCase();
  const rows = db.prepare('SELECT id, name, response, aliases, enabled, cooldown_sec, user_cooldown_sec, min_messages, required_role, live_only, uses FROM commands WHERE channel_id = ? ORDER BY name LIMIT 200')
    .all(req.channel.id)
    .map((row) => ({ ...row, aliases: parseAliases(row.aliases), live_only: !!row.live_only }));
  res.json({
    items: query ? rows.filter((row) => `${row.name} ${row.aliases.join(' ')}`.toLocaleLowerCase().includes(query)) : rows,
    limit: planOfChannel(req.channel).commands,
  });
});

api.post('/commands', (req, res) => {
  const id = req.channel.id;
  const body = req.body || {};
  const name = commandName(body.name);
  const response = str(body.response, 400);
  if (!COMMAND_NAME.test(name)) throw httpError(400, 'نام دستور فقط حروف، عدد و _ (حداکثر ۳۰ نویسه)');
  if (!response) throw httpError(400, 'پاسخ دستور خالی است');
  if (name === 'امتیاز') throw httpError(409, 'این نام برای دستور داخلی رزرو شده است');
  if (countOf('commands', id) >= planOfChannel(req.channel).commands) throw httpError(409, 'به سقف دستورهای پلن خود رسیده‌اید');

  const aliasInput = body.aliases === undefined ? [] : body.aliases;
  if (!Array.isArray(aliasInput) || aliasInput.length > 10) throw httpError(400, 'حداکثر ۱۰ نام جایگزین برای هر دستور ثبت کنید');
  const aliases = [...new Set(aliasInput.map(commandName).filter(Boolean))];
  if (aliases.some((alias) => !COMMAND_NAME.test(alias) || alias === name)) throw httpError(400, 'نام جایگزین معتبر نیست');
  if (aliases.includes('امتیاز')) throw httpError(409, 'این نام برای دستور داخلی رزرو شده است');
  if (aliases.length !== aliasInput.filter((alias) => str(alias, 30).trim()).length) throw httpError(400, 'نام‌های جایگزین تکراری هستند');
  const existing = db.prepare('SELECT name, aliases FROM commands WHERE channel_id = ?').all(id);
  const usedNames = new Set(existing.flatMap((row) => [row.name, ...parseAliases(row.aliases)]));
  if ([name, ...aliases].some((value) => usedNames.has(value))) throw httpError(409, 'این نام یا نام جایگزین از قبل استفاده شده است');

  const role = str(body.required_role || 'all', 20);
  if (!COMMAND_ROLES.includes(role)) throw httpError(400, 'سطح دسترسی دستور معتبر نیست');
  const cooldownValue = Number(body.cooldown_sec);
  const userCooldownValue = Number(body.user_cooldown_sec);
  const cooldown = Number.isFinite(cooldownValue) ? Math.max(0, Math.min(cooldownValue, 3600)) : 10;
  const userCooldown = Number.isFinite(userCooldownValue) ? Math.max(0, Math.min(userCooldownValue, 3600)) : 0;
  if (!Number.isInteger(cooldown) || !Number.isInteger(userCooldown)) throw httpError(400, 'کول‌داون باید عدد صحیح باشد');
  const minMessages = Math.max(0, Math.min(1000, Math.floor(Number(body.min_messages) || 0)));
  const created = db.prepare(`INSERT INTO commands (channel_id, name, response, aliases, cooldown_sec, user_cooldown_sec, min_messages, required_role, live_only, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
    id, name, response, JSON.stringify(aliases), cooldown, userCooldown, minMessages, role, body.live_only === true ? 1 : 0, Date.now(),
  );
  auditReq(req, 'command_create', `ساخت دستور سفارشی !${name}`);
  res.json({ ok: true, item: db.prepare('SELECT * FROM commands WHERE id = ? AND channel_id = ?').get(created.lastInsertRowid, req.channel.id) });
});

api.patch('/commands/:id', (req, res) => {
  const id = Number(req.params.id) || 0;
  const channelId = req.channel.id;
  const current = db.prepare('SELECT * FROM commands WHERE id = ? AND channel_id = ?').get(id, channelId);
  if (!current) throw httpError(404, 'دستور پیدا نشد');
  const body = req.body || {};
  if (Object.keys(body).length === 1 && typeof body.enabled === 'boolean') {
    db.prepare('UPDATE commands SET enabled = ? WHERE id = ? AND channel_id = ?').run(body.enabled ? 1 : 0, id, channelId);
    auditReq(req, 'command_toggle', `دستور !${current.name}: ${body.enabled ? 'روشن' : 'خاموش'}`);
    return res.json({ ok: true });
  }

  const name = commandName(body.name ?? current.name);
  const response = str(body.response ?? current.response, 400);
  const aliasInput = body.aliases === undefined ? parseAliases(current.aliases) : body.aliases;
  if (!COMMAND_NAME.test(name) || !response) throw httpError(400, 'نام یا پاسخ دستور معتبر نیست');
  if (name === 'امتیاز') throw httpError(409, 'این نام برای دستور داخلی رزرو شده است');
  if (!Array.isArray(aliasInput) || aliasInput.length > 10) throw httpError(400, 'حداکثر ۱۰ نام جایگزین برای هر دستور ثبت کنید');
  const aliases = [...new Set(aliasInput.map(commandName).filter(Boolean))];
  if (aliases.length !== aliasInput.filter((alias) => str(alias, 30).trim()).length || aliases.some((alias) => !COMMAND_NAME.test(alias) || alias === name)) {
    throw httpError(400, 'نام جایگزین معتبر نیست یا تکراری است');
  }
  if (aliases.includes('امتیاز')) throw httpError(409, 'این نام برای دستور داخلی رزرو شده است');
  const existing = db.prepare('SELECT name, aliases FROM commands WHERE channel_id = ? AND id != ?').all(channelId, id);
  const usedNames = new Set(existing.flatMap((row) => [row.name, ...parseAliases(row.aliases)]));
  if ([name, ...aliases].some((value) => usedNames.has(value))) throw httpError(409, 'این نام یا نام جایگزین از قبل استفاده شده است');

  const role = str(body.required_role ?? current.required_role, 20);
  const cooldown = Number(body.cooldown_sec ?? current.cooldown_sec);
  const userCooldown = Number(body.user_cooldown_sec ?? current.user_cooldown_sec);
  const enabled = body.enabled === undefined ? !!current.enabled : body.enabled;
  const liveOnly = body.live_only === undefined ? !!current.live_only : body.live_only;
  if (!COMMAND_ROLES.includes(role)) throw httpError(400, 'سطح دسترسی دستور معتبر نیست');
  if (![cooldown, userCooldown].every((value) => Number.isInteger(value) && value >= 0 && value <= 3600)) throw httpError(400, 'کول‌داون باید عدد صحیح بین صفر و ۳۶۰۰ باشد');
  if (typeof enabled !== 'boolean' || typeof liveOnly !== 'boolean') throw httpError(400, 'وضعیت روشن/خاموش دستور معتبر نیست');

  const minMessages = Math.max(0, Math.min(1000, Math.floor(Number(body.min_messages ?? current.min_messages) || 0)));
  db.prepare(`UPDATE commands SET name = ?, response = ?, aliases = ?, enabled = ?, cooldown_sec = ?, user_cooldown_sec = ?, min_messages = ?, required_role = ?, live_only = ?
    WHERE id = ? AND channel_id = ?`).run(
    name, response, JSON.stringify(aliases), enabled ? 1 : 0, cooldown, userCooldown, minMessages, role, liveOnly ? 1 : 0, id, channelId,
  );
  auditReq(req, 'command_edit', `ویرایش دستور سفارشی !${name}`);
  res.json({ ok: true, item: db.prepare('SELECT * FROM commands WHERE id = ? AND channel_id = ?').get(id, req.channel.id) });
});

api.delete('/commands/:id', (req, res) => {
  const row = db.prepare('SELECT name FROM commands WHERE id = ? AND channel_id = ?').get(Number(req.params.id) || 0, req.channel.id);
  db.prepare('DELETE FROM commands WHERE id = ? AND channel_id = ?').run(Number(req.params.id) || 0, req.channel.id);
  if (row) auditReq(req, 'command_delete', `حذف دستور سفارشی !${row.name}`);
  res.json({ ok: true });
});

function timerMinimum(value) {
  if (!Number.isSafeInteger(value) || value < 0 || value > 10000) throw httpError(400, 'حداقل پیام معتبر نیست');
  return value;
}

api.get('/timers', (req, res) => {
  res.json({
    items: db.prepare('SELECT id, name, message, interval_sec, enabled, min_messages, last_sent FROM timers WHERE channel_id = ? ORDER BY id').all(req.channel.id),
    limit: planOfChannel(req.channel).timers,
  });
});

api.post('/timers', (req, res) => {
  const id = req.channel.id;
  const name = str(req.body.name, 40);
  const message = str(req.body.message, 400);
  const interval = Math.max(60, Math.min(Number(req.body.interval_sec) || 900, 86400));
  if (!name || !message) throw httpError(400, 'نام و متن تایمر لازم است');
  if (countOf('timers', id) >= planOfChannel(req.channel).timers) throw httpError(409, 'به سقف تایمرهای پلن خود رسیده‌اید');
  const created = db.prepare('INSERT INTO timers (channel_id, name, message, interval_sec, min_messages, enabled) VALUES (?, ?, ?, ?, ?, ?)')
    .run(id, name, message, interval, timerMinimum(req.body.min_messages ?? 0), req.body.enabled === false ? 0 : 1);
  auditReq(req, 'timer_create', `ساخت تایمر «${name}»`);
  res.json({ ok: true, item: db.prepare('SELECT * FROM timers WHERE id = ? AND channel_id = ?').get(created.lastInsertRowid, req.channel.id) });
});

api.patch('/timers/:id', (req, res) => {
  const id = Number(req.params.id) || 0;
  const channelId = req.channel.id;
  const current = db.prepare('SELECT * FROM timers WHERE id = ? AND channel_id = ?').get(id, channelId);
  if (!current) throw httpError(404, 'تایمر پیدا نشد');
  const body = req.body || {};
  const name = str(body.name ?? current.name, 40);
  const message = str(body.message ?? current.message, 400);
  const intervalValue = body.interval_sec === undefined ? current.interval_sec : Number(body.interval_sec);
  const enabled = body.enabled === undefined ? !!current.enabled : body.enabled;
  if (!name || !message || !Number.isInteger(intervalValue) || intervalValue < 60 || intervalValue > 86400 || intervalValue % 60 !== 0) {
    throw httpError(400, 'نام، متن یا فاصله‌ی تایمر معتبر نیست');
  }
  if (typeof enabled !== 'boolean') throw httpError(400, 'وضعیت روشن/خاموش تایمر معتبر نیست');
  db.prepare('UPDATE timers SET name = ?, message = ?, interval_sec = ?, enabled = ?, min_messages = ? WHERE id = ? AND channel_id = ?')
    .run(name, message, intervalValue, enabled ? 1 : 0, timerMinimum(body.min_messages ?? current.min_messages), id, channelId);
  auditReq(req, 'timer_edit', `ویرایش تایمر «${name}» (${enabled ? 'روشن' : 'خاموش'})`);
  res.json({ ok: true, item: db.prepare('SELECT * FROM timers WHERE id = ? AND channel_id = ?').get(id, req.channel.id) });
});

api.delete('/timers/:id', (req, res) => {
  const row = db.prepare('SELECT name FROM timers WHERE id = ? AND channel_id = ?').get(Number(req.params.id) || 0, req.channel.id);
  db.prepare('DELETE FROM timers WHERE id = ? AND channel_id = ?').run(Number(req.params.id) || 0, req.channel.id);
  if (row) auditReq(req, 'timer_delete', `حذف تایمر «${row.name}»`);
  res.json({ ok: true });
});

// ---- Song queue (batch 12): YouTube search, best match, one player ----
const songSearchLimit = rateLimit({ windowMs: 60e3, max: 30 });

function requireSongs(req) {
  if (!isFeatureEnabled(getSettings(req.channel.id), 'song_queue')) {
    throw httpError(403, 'قابلیت صف آهنگ در حال حاضر غیرفعال است');
  }
}
const publishSongs = (id) => realtime.publish(id, 'songs', songs.view(id));

api.get('/songs', (req, res) => res.json(songs.view(req.channel.id)));

api.post('/songs/search', songSearchLimit, wrap(async (req, res) => {
  requireSongs(req);
  const query = str(req.body.query, 150);
  if (!query) throw httpError(400, 'نام آهنگ را بنویس');
  const videoId = youtube.parseVideoId(query);
  if (videoId) {
    const info = await youtube.videoInfo(videoId);
    if (!info.ok) throw httpError(502, 'یوتیوب الان در دسترس نیست؛ کمی بعد دوباره تلاش کن');
    return res.json({ ok: true, items: [info.item] });
  }
  const found = await youtube.search(query, { maxDurationSec: getSettings(req.channel.id).song.max_duration_sec });
  if (!found.ok) throw httpError(502, 'یوتیوب الان در دسترس نیست؛ کمی بعد دوباره تلاش کن');
  res.json({ ok: true, items: found.items });
}));

api.post('/songs', songSearchLimit, wrap(async (req, res) => {
  requireSongs(req);
  const requestedBy = str(req.body.requested_by, 40) || req.channel.username || 'استریمر';
  let result;
  if (req.body.video && typeof req.body.video === 'object') {
    // Picked from the dashboard match list; re-validate the id shape.
    const v = req.body.video;
    result = songs.addResolved(req.channel.id, {
      video_id: str(v.video_id, 20), title: str(v.title, 200),
      duration_sec: Number(v.duration_sec) || null,
      thumbnail: str(v.thumbnail, 300) || null, channel_title: str(v.channel_title, 120),
    }, requestedBy, { source: 'dashboard', bypassLimits: true });
  } else {
    const query = str(req.body.query || req.body.title, 200);
    if (!query) throw httpError(400, 'نام آهنگ خالی است');
    result = await songs.requestSong(req.channel.id, query, requestedBy,
      { source: 'dashboard', bypassLimits: true });
  }
  if (!result.ok) throw httpError(422, result.message);
  publishSongs(req.channel.id);
  res.json({ ok: true, song: result.song, position: result.position, now_playing: result.now_playing, view: songs.view(req.channel.id) });
}));

api.post('/songs/control', (req, res) => {
  requireSongs(req);
  const action = str(req.body.action, 20);
  const r = songs.control(req.channel.id, action, req.body.value);
  if (!r.ok) throw httpError(400, r.message);
  publishSongs(req.channel.id);
  res.json({ ok: true, view: r.view });
});

api.post('/songs/reorder', (req, res) => {
  requireSongs(req);
  const r = songs.reorder(req.channel.id, req.body.ids);
  publishSongs(req.channel.id);
  res.json({ ok: true, view: r.view });
});

api.post('/songs/:id/remove', (req, res) => {
  requireSongs(req);
  const r = songs.removeSong(req.channel.id, Number(req.params.id) || 0);
  if (!r.ok) throw httpError(404, r.message);
  publishSongs(req.channel.id);
  res.json({ ok: true, view: r.view });
});

// Legacy status endpoint (older cockpit builds): map onto the engine.
api.post('/songs/:id/status', (req, res) => {
  requireSongs(req);
  const status = str(req.body.status, 10);
  if (!SONG_STATUS.includes(status)) throw httpError(400, 'وضعیت نامعتبر است');
  if (status === 'skipped' || status === 'done') songs.removeSong(req.channel.id, Number(req.params.id) || 0);
  publishSongs(req.channel.id);
  res.json({ ok: true, view: songs.view(req.channel.id) });
});

api.put('/songs/settings', (req, res) => {
  requireSongs(req);
  const next = updateSettings(req.channel.id, { song: req.body || {} });
  auditReq(req, 'song_settings', 'تغییر تنظیمات صف آهنگ');
  publishSongs(req.channel.id);
  res.json({ ok: true, settings: next.song, view: songs.view(req.channel.id) });
});

// Browser Source player link. Shares the overlay token (one private
// link family per channel); creating it here also enables the overlay.
api.get('/songs/player-link', (req, res) => {
  requireSongs(req);
  const st = overlay.status(req.channel.id);
  res.json({ enabled: st.enabled, path: '/song-player.html', shared_with_overlay: true });
});
api.post('/songs/player-link', (req, res) => {
  requireSongs(req);
  const token = overlay.rotate(req.channel.id);
  auditReq(req, 'song_player_link', 'ساخت/چرخش لینک پخش‌کننده آهنگ OBS');
  res.json({ ok: true, url: `/song-player.html#${token}` });
});

// Site player (dashboard/cockpit): same claim rules as the browser
// source, kind 'site'. Exactly one player holds the claim.
api.post('/songs/player/claim', (req, res) => {
  requireSongs(req);
  const playerId = str(req.body.player_id, 80);
  if (!playerId) throw httpError(400, 'شناسه پخش‌کننده لازم است');
  res.json(songs.claim(req.channel.id, playerId, 'site'));
});
api.post('/songs/player/ended', (req, res) => {
  requireSongs(req);
  const r = songs.playerEnded(req.channel.id, str(req.body.player_id, 80),
    Number(req.body.song_id) || 0, req.body.error === true);
  publishSongs(req.channel.id);
  res.json(r);
});
api.post('/songs/player/release', (req, res) => {
  requireSongs(req);
  res.json(songs.release(req.channel.id, str(req.body.player_id, 80)));
});

api.get('/donations', wrap(async (req, res) => {
  const view = await donationView(req.channel.id, 100);
  const live = db.prepare('SELECT is_live, started_at FROM live_state WHERE channel_id = ?').get(req.channel.id) || {};
  res.json({ items: view.donations, source: view.donations_source, donofa_public: view.donofa_public,
    stream: { is_live: !!live.is_live, started_at: live.is_live ? (live.started_at || null) : null } });
}));

// Donofa key: per streamer, stored server-side only, verified against
// Donofa before saving. Same handler as PUT (see saveDonofaKey).
api.post('/donofa/key', requireOwner, donofaKeyLimit, wrap(saveDonofaKey));

// Donation goal override + thanks text + minimum alert amount. goal_target 0 means "use the Donofa goal".
api.get('/donations/settings', (req, res) => {
  res.json(donofa.getSettings(req.channel.id));
});

api.put('/donations/settings', (req, res) => {
  const b = req.body || {};
  const patch = {};
  if (b.goal_title !== undefined) patch.goal_title = str(b.goal_title, 100) || null;
  if (b.goal_target !== undefined) {
    const t = Number(b.goal_target);
    if (!Number.isInteger(t) || t < 0 || t > 1e12) throw httpError(400, 'مبلغ هدف نامعتبر است');
    patch.goal_target = t;
  }
  if (b.thanks_text !== undefined) patch.thanks_text = str(b.thanks_text, 300);
  if (b.min_alert_amount !== undefined) {
    const m = Number(b.min_alert_amount);
    if (!Number.isInteger(m) || m < 0 || m > 1e12) throw httpError(400, 'حداقل مبلغ هشدار نامعتبر است');
    patch.min_alert_amount = m;
  }
  if (b.platform !== undefined) {
    if (!['donofa', 'reymit', 'both'].includes(b.platform)) throw httpError(400, 'پلتفرم دونیت نامعتبر است');
    patch.platform = b.platform;
  }
  const saved = donofa.saveSettings(req.channel.id, patch);
  if (saved.platform !== 'donofa' && reymit.hasToken(req.channel.id)) {
    reymit.sync(req.channel.id).catch((e) => log('warn', 'reymit', e.message, req.channel.id));
  }
  auditReq(req, 'donation_settings', 'ویرایش تنظیمات دونیت و هدف');
  res.json(saved);
});

// BotRix-style connect check. Kick's public API has no "list moderators" endpoint, so the
// moderator check is best-effort: the bot account + webhook subscriptions are verified
// exactly, and the moderator list is read from Kick's own site data when it is reachable.
// An inconclusive moderator check returns 'unknown' — never a false yes.
api.post('/connection/verify', wrap(async (req, res) => {
  res.json(await modVerify.verifyModerator(req.channel.id, { force: req.body?.force === true }));
}));

// §1 v2 — pairing code: the connections page shows a one-time 6-digit code;
// the streamer or a moderator types it in Kick chat and the bot marks the
// channel verified (see server/mod-pair-code.js). Owner-only: the code itself
// is only ever shown to the channel owner.
const modCodeLimit = rateLimit({ windowMs: 60e3, max: 5 });
api.get('/mod-code', requireOwner, (req, res) => {
  res.json({ ...modPairCode.getModPairCode(req.channel.id), ttl_ms: modPairCode.CODE_TTL_MS });
});
api.post('/mod-code', requireOwner, modCodeLimit, (req, res) => {
  res.json({ ...modPairCode.createModPairCode(req.channel.id), ttl_ms: modPairCode.CODE_TTL_MS });
});

// §1: live chat-connection status for the BotRix-style «اتصال به چت» wizard —
// whether the bot's listener is in this channel's chat, and the moderator state.
api.get('/chat/status', (req, res) => {
  const s = kickChat.status();
  const settings = getSettings(req.channel.id);
  const botRow = db.prepare('SELECT access_token FROM bot_account WHERE id = 1').get();
  res.json({
    listening: !!s.connected,
    subscribed_rooms: s.subscribed_rooms,
    chatroom_id: req.channel.chatroom_id || null,
    followers_count: req.channel.followers_updated_at ? Number(req.channel.followers_count) || 0 : null,
    followers_updated_at: req.channel.followers_updated_at || null,
    unresolved_channels: s.unresolved_channels,
    mod_status: settings.bot_mod_status || 'unknown',
    mod_method: settings.bot_mod_method || null,
    // Owner connects the bot account once in the admin panel; streamers
    // only see whether it is connected, nothing more.
    bot_connected: !!botRow?.access_token,
  });
});

// §1: manual chatroom id — Kick's website API (kick.com/api/v2) answers
// 403 from datacenter IPs, so the server can never resolve the room
// itself; the streamer reads it from kick.com/api/v2/channels/<slug> in
// their own browser (where Kick answers) and pastes it here. Stored via
// kickChat.setChatroomId, which persists it and subscribes immediately,
// so the room does not wait for the next 60s sync.
api.post('/chat/chatroom', wrap(async (req, res) => {
  const id = Number(String(req.body?.chatroom_id ?? '').trim());
  if (!Number.isSafeInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'invalid_chatroom_id', message: 'شناسه چت‌روم باید یک عدد معتبر باشد' });
  }
  const cid = kickChat.setChatroomId(req.channel.id, id);
  if (!cid) {
    return res.status(400).json({ error: 'invalid_chatroom_id', message: 'شناسه چت‌روم ثبت نشد' });
  }
  auditReq(req, 'chatroom_set', 'ثبت شناسه چت‌روم کانال');
  res.json({ ok: true, chatroom_id: cid, ...kickChat.status() });
}));

// Batch 19: Kick follower count reported by the streamer's own browser
// (official API has none; server-side kick.com/api/v2 403s datacenter
// IPs). Session channel only, sane bounds, at most one write per 5
// minutes — it feeds the KPI, !followers and the follower-goal widget.
api.post('/chat/followers', wrap(async (req, res) => {
  const count = Number(req.body?.followers_count);
  if (!Number.isSafeInteger(count) || count < 0 || count > 1e9) {
    return res.status(400).json({ error: 'invalid_followers', message: 'تعداد فالوور معتبر نیست' });
  }
  const prev = db.prepare('SELECT followers_updated_at FROM channels WHERE id = ?').get(req.channel.id);
  if (prev?.followers_updated_at && Date.now() - prev.followers_updated_at < 5 * 60e3) {
    return res.json({ ok: true, skipped: 'fresh' });
  }
  const avatar = typeof req.body?.avatar_url === 'string'
    && /^https:\/\//.test(req.body.avatar_url) ? req.body.avatar_url.slice(0, 500) : null;
  db.prepare('UPDATE channels SET followers_count = ?, followers_updated_at = ?, avatar_url = COALESCE(?, avatar_url) WHERE id = ?')
    .run(count, Date.now(), avatar, req.channel.id);
  realtime.publish(req.channel.id, 'counters', {});
  res.json({ ok: true, followers_count: count });
}));

// §1: proof-of-connection test message — the bot posts once in the channel's chat
// with its own account. Seeing it in chat proves the bot is connected; the bot's
// own message coming back through the chat feed also self-verifies its moderator
// badge, so the status is re-checked right after sending.
api.post('/chat/test', wrap(async (req, res) => {
  const id = await bot.say(req.channel.id, 'سلام! PatoghBot به چت وصل شد — اگر این پیام را می‌بینید، اتصال ربات به چت کار می‌کند.', { as: 'bot' });
  const v = await modVerify.verifyModerator(req.channel.id, { force: true }).catch(() => null);
  res.json({ ok: true, id, mod_status: v?.mod_status || getSettings(req.channel.id).bot_mod_status || 'unknown' });
}));

// ---------- change history (item D) + points management + admin view-as exit ----------

api.get('/history', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json({ items: audit.list(req.channel.id, 100) });
});

api.post('/points/adjust', (req, res) => {
  const result = points.adjustPoints(req.channel.id, req.body?.username, Number(req.body?.delta),
    `تغییر امتیاز از داشبورد توسط ${actorOf(req).actor}`);
  auditReq(req, 'points_adjust',
    `${result.applied > 0 ? '+' : ''}${result.applied} امتیاز برای ${result.username} (موجودی: ${result.points})`);
  res.json({ ok: true, ...result });
});

// Exit admin view-as: drop the view-as session, restore the browser's own
// streamer session if one was stashed on entry (pb_prev_session, set by
// admin-routes), else clear the cookie. Lands back on /admin.
api.post('/view-as/exit', (req, res) => {
  if (req.role !== 'admin') return res.status(403).json({ error: 'forbidden', message: 'حالت ادمین فعال نیست' });
  auditReq(req, 'admin_view_exit', 'خروج ادمین از داشبورد/کاکپیت کانال');
  session.deleteSession(req);
  const cookies = [];
  const prev = readCookie(req, 'pb_prev_session');
  const prevRow = prev
    ? db.prepare('SELECT token FROM sessions WHERE token = ? AND expires_at > ?').get(prev, Date.now())
    : null;
  cookies.push(prevRow ? session.setCookie(req, prev) : session.clearCookie(req));
  cookies.push(`pb_prev_session=; Path=/; HttpOnly; ${session.cookieAttrs(req)}; Max-Age=0`);
  res.setHeader('Set-Cookie', cookies);
  res.json({ ok: true, redirect: '/admin' });
});

function readCookie(req, name) {
  const header = req.headers.cookie || '';
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return null;
}

// Public Help / FAQ & support question endpoints (no LLM — matches owner-curated FAQ and logs gaps)
function publicHelpArticles(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.json({ items: adminStore.listHelpArticles({ q: str(req.query.q, 120), enabledOnly: true }) });
}

function publicSupportAsk(req, res) {
  if (!adminStore.isFlagEnabled('ai_support')) {
    throw httpError(503, 'بخش سوالات پشتیبانی در حال حاضر موقتاً غیرفعال است');
  }
  const sess = session.sessionOf(req);
  const channel = sess?.channel_id ? getChannel(sess.channel_id) : null;
  const result = adminStore.searchHelpArticles(req.body?.question, {
    channelId: channel?.id || null,
    askerName: channel?.username || str(req.body?.name, 40) || 'بازدیدکننده',
    source: str(req.body?.source, 20) || 'support',
  });
  res.setHeader('Cache-Control', 'no-store');
  res.json(result);
}

// Public, no login: aggregate numbers from the same tables the dashboards read. No identities, no secrets.
function publicStats(req, res) {
  const live = db.prepare('SELECT COALESCE(SUM(viewers), 0) AS v, COUNT(*) AS n FROM live_state WHERE is_live = 1').get();
  res.setHeader('Cache-Control', 'no-store');
  res.json({
    viewers: live.v,
    live_streams: live.n,
    active_streamers: db.prepare('SELECT COUNT(*) AS n FROM channels WHERE access_token IS NOT NULL').get().n,
    messages: db.prepare('SELECT COUNT(*) AS n FROM chat_messages').get().n,
    donations_total: db.prepare('SELECT COALESCE(SUM(amount), 0) AS n FROM donations').get().n,
  });
}

// Public, no login: popular categories from Kick's public v2 API, images served from this domain.
async function publicCategories(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    res.json({ items: await categories.popular(8) });
  } catch (e) {
    log('warn', 'categories', e.message);
    res.status(502).json({ items: [], message: 'فهرست کتگوری‌ها فعلاً در دسترس نیست' });
  }
}

// ---------- Telegram Mini App API (/api/tg/*): strictly initData HMAC auth, zero cookie auth ----------

tg.use(rateLimit({ windowMs: 60e3, max: 600 }));

function requireTgChannel(req, res, next) {
  res.setHeader('Cache-Control', 'no-store');
  if (!adminStore.isFlagEnabled('telegram_bot')) {
    return res.status(503).json({
      error: 'feature_disabled',
      message: 'ربات و کاکپیت تلگرام در حال حاضر توسط مالک سایت موقتاً غیرفعال است',
    });
  }
  const initData = String(req.get('x-telegram-init-data') || '').trim();
  const verified = telegramWebApp.verifyInitData(initData, process.env.TELEGRAM_BOT_TOKEN || config.telegram.token);
  if (!verified.ok) {
    return res.status(401).json({
      error: verified.error || 'telegram_auth_required',
      message: verified.message || 'این کاکپیت فقط از داخل تلگرام باز می‌شود',
    });
  }
  const requestedChannelId = Number(req.get('x-channel-id') || req.query.channel_id) || null;
  const access = telegramWebApp.resolveTelegramAccess(verified.tgUserId, requestedChannelId);
  if (!access.ok) {
    return res.status(403).json({
      error: access.error || 'not_linked',
      message: access.message || 'حساب تلگرام شما به این کانال متصل نیست',
    });
  }
  req.tgUser = verified.user;
  req.tgChannels = access.channels;
  req.channel = access.channel;
  req.role = access.role;
  req.moderatorId = access.moderatorId || null;
  next();
}
tg.use(requireTgChannel);

// Item G: linked moderators use the Mini App operationally (title,
// category, bot mute, Donofa sync) exactly like the web cockpit.
function tgActor(req) {
  if (req.role === 'moderator') {
    const row = req.moderatorId
      ? db.prepare('SELECT username FROM moderators WHERE channel_id = ? AND kick_user_id = ?').get(req.channel.id, req.moderatorId)
      : null;
    return { actor: row?.username || 'مادریتور', role: 'moderator' };
  }
  return { actor: req.channel?.slug || 'صاحب کانال', role: 'owner' };
}
function auditTg(req, action, details = '') {
  const a = tgActor(req);
  audit.record(req.channel.id, a.actor, a.role, action, details);
}

tg.put('/telegram/preferences', requireOwner, saveTelegramPreferences);

tg.get('/cockpit', wrap(async (req, res) => {
  const payload = await buildCockpitPayload(req.channel, req.role, req.moderatorId);
  const owner = req.role === 'owner';
  res.json({
    ...payload,
    telegram_preferences: getSettings(req.channel.id).telegram_preferences || {},
    tg_user: req.tgUser,
    channels: req.tgChannels,
    permissions: {
      is_owner: owner,
      can_edit_title: true,
      can_edit_category: true,
      can_view_donations: true,
      can_mute_bot: true,
      can_pin: true,
      can_chat: true,
    },
  });
}));

tg.get('/chat', (req, res) => {
  const filterKey = req.query.filter;
  const topChatterId = bot.topChatterOf(req.channel.id);
  const where = Object.hasOwn(CHAT_FILTERS, filterKey) ? CHAT_FILTERS[filterKey] : '';
  const rows = db.prepare(`SELECT * FROM chat_messages WHERE channel_id = ? AND deleted = 0 ${where} ORDER BY created_at DESC LIMIT 150`)
    .all(req.channel.id).reverse();
  res.json({ items: rows.map((row) => bot.toChatView(row, { topChatterId })) });
});

tg.post('/raffles', requireOwner, startDraw);
tg.post('/raffles/:id/draw', requireOwner, pickWinner);
tg.post('/raffles/:id/close', requireOwner, endDraw);
tg.post('/chat/say', wrap(async (req, res) => {
  const opts = req.role === 'moderator' ? { as: 'moderator', moderatorId: req.moderatorId } : { as: 'channel' };
  const replyTo = str(req.body?.reply_to_message_id, 64) || null;
  if (replyTo) opts.replyTo = replyTo;
  const id = await bot.say(req.channel.id, str(req.body?.text, 500), opts);
  res.json({ ok: true, id });
}));

tg.post('/chat/:id/pin', requireNotViewOnly, (req, res) => {
  const id = req.channel.id;
  const msgId = str(req.params.id, 64);
  const row = chatRow(id, msgId);
  const pin = !row.pinned;
  const prevPinned = db.prepare('SELECT id FROM chat_messages WHERE channel_id = ? AND pinned = 1').all(id);
  db.prepare('UPDATE chat_messages SET pinned = 0 WHERE channel_id = ?').run(id);
  if (pin) db.prepare('UPDATE chat_messages SET pinned = 1 WHERE id = ? AND channel_id = ?').run(row.id, id);
  const topChatterId = bot.topChatterOf(id);
  const view = pin ? bot.toChatView({ ...row, pinned: 1 }, { topChatterId }) : null;
  for (const prev of prevPinned) {
    if (prev.id !== row.id) realtime.publish(id, 'chat_update', { id: prev.id, pinned: false });
  }
  realtime.publish(id, 'chat_update', { id: row.id, pinned: pin });
  realtime.publish(id, 'pinned', view);
  res.json({ ok: true, pinned: pin, message: view });
});

tg.post('/chat/:id/approve', (req, res) => {
  const id = req.channel.id;
  const msgId = str(req.params.id, 64);
  chatRow(id, msgId);
  db.prepare('UPDATE chat_messages SET flagged = 0, flag_reason = NULL WHERE id = ? AND channel_id = ?').run(msgId, id);
  realtime.publish(id, 'chat_update', { id: msgId, flagged: false, flag_reason: null });
  res.json({ ok: true });
});

tg.post('/chat/:id/delete', requireNotViewOnly, wrap(async (req, res) => {
  await bot.remove(req.channel.id, str(req.params.id, 64), req.role === 'moderator' ? { as: 'moderator', moderatorId: req.moderatorId } : {});
  res.json({ ok: true });
}));

tg.get('/emotes', wrap(async (req, res) => {
  res.json({ items: await categories.channelEmotes(req.channel.slug) });
}));

// Operational Mini App routes — owner and linked moderators alike (item G).
tg.post('/stream/title', wrap(async (req, res) => {
  const title = await stream.setTitle(req.channel.id, req.body?.title);
  auditTg(req, 'stream_title', `تغییر عنوان استریم از تلگرام: ${str(title, 80)}`);
  res.json({ ok: true, title });
}));

tg.post('/stream/category', wrap(async (req, res) => {
  await stream.setCategory(req.channel.id, req.body?.category_id, req.body?.name, req.body?.thumb);
  auditTg(req, 'stream_category', `تغییر کتگوری استریم از تلگرام: ${str(req.body?.name, 60)}`);
  res.json({ ok: true });
}));

tg.get('/categories/search', wrap(async (req, res) => {
  res.json({ items: await categories.search(str(req.query.q, 100)) });
}));

tg.get('/categories/defaults', wrap(async (req, res) => {
  res.json(await categories.defaults(req.channel.id));
}));

tg.post('/categories/favorite', (req, res) => {
  res.json(categories.toggleFavorite(req.channel.id, req.body || {}));
});

tg.post('/donofa/sync', wrap(async (req, res) => {
  const id = req.channel.id;
  if (!donofa.hasKey(id)) throw httpError(409, 'ابتدا کلید Donofa را در پنل وب ثبت کنید');
  await donofa.sync(id, { forceBackfill: true });
  const { errors } = donofa.statusOf(id);
  if (errors.goal || errors.list) throw httpError(502, 'همگام‌سازی هدف یا فهرست دونیت‌ها کامل نشد');
  res.json({
    ok: true,
    synced_at: Date.now(),
    donofa_status: donofa.statusOf(id),
    goal: donofa.goalFor(id),
    donations: recentDonations(id, 10),
  });
}));

tg.post('/bot/mute', (req, res) => {
  const settings = updateSettings(req.channel.id, { muted: req.body?.muted === true });
  auditTg(req, 'bot_mute', settings.muted ? 'بی‌صدا کردن ربات از تلگرام' : 'خروج ربات از حالت بی‌صدا (تلگرام)');
  realtime.publish(req.channel.id, 'settings', settings);
  res.json({ ok: true, muted: settings.muted, bot_enabled: settings.bot_enabled });
});

module.exports = { auth, api, tg, publicStats, publicCategories, publicHelpArticles, publicSupportAsk };
