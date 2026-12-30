const { hasAccessClaim, publicCopy } = require('./public-copy');
process.on('uncaughtException', (e) => console.error('uncaughtException', e));
process.on('unhandledRejection', (e) => console.error('unhandledRejection', e));

const path = require('path');
const http = require('http');
const express = require('express');
const { rateLimit } = require('./ratelimit');

const app = express();
app.disable('x-powered-by');
app.use(require('./compress').compress());
app.set('trust proxy', true);

// Security headers. CSP is enforced for scripts (no inline scripts remain: common.js adds
// the `js` class) and for styles: all former inline style="..." attributes now live as
// utility classes in public/css/app.css, so style-src is 'self' only. JS el.style.*
// assignments are unaffected by CSP style-src (CSSOM sets are not inline styles).
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  const miniPage = require('./mini-entry').paths.includes(req.path);
  const isDashboard = req.path === '/' || req.path === '/app' || req.path.startsWith('/app/');
  const scriptSrc = miniPage ? "script-src 'self' https://telegram.org" : isDashboard ? "script-src 'self' https://www.youtube.com https://s.ytimg.com" : "script-src 'self'";
  const isWidgetPage = req.path === '/widgets' || req.path.startsWith('/widgets/') || req.path.startsWith('/widget/');
  const isAppPage = req.path==='/assistant-sponsor.html' || miniPage || ['/monitor.html','/obs-monitor','/raffle-overlay'].includes(req.path) || req.path === app.locals.managementEntry || req.path === '/' || req.path === '/app' || req.path.startsWith('/app/');
  const styleSrc = (isWidgetPage || isAppPage) ? "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com" : "style-src 'self'";
  const fontSrc = (isWidgetPage || isAppPage) ? "font-src 'self' data: https://fonts.gstatic.com" : "font-src 'self'";
  const chatFrame = isAppPage ? "frame-src 'self' https://kick.com" + (isDashboard ? " https://www.youtube.com https://www.youtube-nocookie.com" : "") + "; " : '';
  const mediaSrc = isAppPage ? "media-src 'self' https: blob:; " : isWidgetPage ? "media-src 'self' https: data:; " : '';
  res.setHeader('Content-Security-Policy', `default-src 'self'; img-src 'self' data: https:; ${scriptSrc}; ${styleSrc}; connect-src 'self' wss: ws: https://kick.com; ${fontSrc}; ${mediaSrc}${chatFrame}base-uri 'self'; form-action 'self'`);
  next();
});

app.get('/widget-engine/sandbox.html', require('./widget-sandbox'));
app.use('/widget-engine', (req, res, next) => {
  res.set('Referrer-Policy', 'no-referrer');
  res.set('Content-Security-Policy', "default-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'");
  next();
});

const port = Number(process.env.PORT) || 3000;
let startupError = null;

// The platform reserves /healthz, so the status lives under /api. Mounted before anything can fail.
const hasEnv = (name) => Boolean(String(process.env[name] || '').trim());
const requestOrigin = (req) => {
  const host = String(req.get('x-forwarded-host') || req.get('host') || '').split(',')[0].trim();
  if (!host) return '';
  const xfProto = String(req.get('x-forwarded-proto') || '').split(',')[0].trim().toLowerCase();
  const isLocal = /^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(host);
  const proto = xfProto || (req.secure || (!isLocal && /\.run\.app$/i.test(host)) ? 'https' : (req.protocol || 'http'));
  return `${proto}://${host}`;
};
// Batch 10: the first login requests full access (moderation + rewards
// included); the app owner enabled every scope in the Kick portal. A stale
// KICK_SCOPES env is unioned with this set, never allowed to shrink it.
const KICK_SCOPES = 'user:read channel:read channel:write chat:write events:subscribe moderation:chat_message:manage moderation:ban channel:rewards:read channel:rewards:write streamkey:read kicks:read ads:read ads:write';
const KICK_BASIC_SCOPES = KICK_SCOPES;
const KICK_MODERATION_SCOPES = 'moderation:chat_message:manage moderation:ban';

const unwrapRedirectTarget = (raw) => {
  let current = String(raw || '').trim().replace(/^['"]|['"]$/g, '');
  for (let i = 0; i < 3 && current; i += 1) {
    try {
      const parsed = new URL(current);
      if (/^l\.meta\.ai$/i.test(parsed.hostname)) {
        const target = parsed.searchParams.get('u');
        if (!target) return '';
        current = String(target).trim().replace(/^['"]|['"]$/g, '');
        continue;
      }
    } catch {
      return current;
    }
    break;
  }
  return current;
};

const cleanRedirectOverride = (raw) => {
  const v = unwrapRedirectTarget(raw).replace(/\/+$/, '');
  if (!v) return '';
  try {
    const u = new URL(v);
    if (!['http:', 'https:'].includes(u.protocol) || u.hash) return '';
    if (/(^|\.)(freemilk\.app|l\.meta\.ai)$/i.test(u.hostname)) return '';
    if (u.pathname.length > 1) u.pathname = u.pathname.replace(/\/+$/, '');
    return u.toString().replace(/\/+$/, '');
  } catch {
    return '';
  }
};

const STARTED_AT = Date.now();
app.get('/api/status', (req, res) => {
  const origin = requestOrigin(req);
  const rawRedirectOverride = String(process.env.KICK_REDIRECT_URI || '').trim().replace(/^['"]|['"]$/g, '');
  const kickRedirectOverride = cleanRedirectOverride(rawRedirectOverride);
  const kickRedirectInvalid = Boolean(rawRedirectOverride && !kickRedirectOverride);
  const rawScopes = String(process.env.KICK_SCOPES || '').trim().replace(/^['"]|['"]$/g, '');
  const kickScopes = [...new Set(`${rawScopes} ${KICK_SCOPES}`.split(/\s+/).filter((s) => s && s !== 'subscriptions:read'))].join(' ');
  res.setHeader('Cache-Control', 'no-store');
  res.json({
    ok: !startupError,
    overall: startupError ? 'offline' : 'operational',
    checkedAt: new Date().toLocaleString('fa-IR', {timeZone: 'Asia/Tehran'}),
    services: [
      {name: 'سرور پاتوق‌بات', status: startupError ? 'offline' : 'operational'},
      {name: 'پیکربندی ورود استریم', status: hasEnv('KICK_CLIENT_ID') && hasEnv('KICK_CLIENT_SECRET') && !kickRedirectInvalid ? 'operational' : 'degraded'},
      {name: 'پیکربندی همراه تلگرام', status: hasEnv('TELEGRAM_BOT_TOKEN') ? 'operational' : 'degraded'},
    ],
    startupError,
    node: process.version,
    port,
    started_at: STARTED_AT,
    server_time: Date.now(),
    kick_ready: hasEnv('KICK_CLIENT_ID') && hasEnv('KICK_CLIENT_SECRET'),
    kick_callback_url: kickRedirectOverride || (origin ? `${origin}/auth/kick/callback` : ''),
    kick_redirect_overridden: Boolean(kickRedirectOverride),
    kick_redirect_source: kickRedirectOverride ? 'env' : 'origin',
    kick_redirect_override_invalid: kickRedirectInvalid,
    kick_webhook_url: origin ? `${origin}/webhooks/kick` : '',
    kick_scopes: kickScopes,
    kick_basic_scopes: KICK_BASIC_SCOPES,
    // Batch 10: one full-access login; moderation + rewards ride the first
    // grant, no opt-in re-login for new features.
    kick_moderation_scopes: KICK_MODERATION_SCOPES,
    kick_scopes_include_moderation: kickScopes.split(/\s+/).includes('moderation:ban'),
    kick_scopes_include_rewards: kickScopes.split(/\s+/).includes('channel:rewards:read')
      && kickScopes.split(/\s+/).includes('channel:rewards:write'),
    // Round-4 §15: Kick tokens are sealed at rest only while ENCRYPTION_KEY
    // is set; without it the value is plaintext exactly as before.
    sealing_active: (() => { try { return require('./secrets').active(); } catch { return false; } })(),
    // Platform capability only: whether THIS channel has a Donofa key is per-channel
    // and comes from /api/me (donofa_ready). Never report it as true here.
    donofa_supported: true,
    telegram_ready: hasEnv('TELEGRAM_BOT_TOKEN'),
    telegram_bot_username: String(process.env.TELEGRAM_BOT_USERNAME || '').trim().replace(/^@/, '') || null,
  });
});
// Site header announcement: public read, admin-editable (batch 28).
app.get('/api/announcement', (req, res) => {
  try {
    const { getSiteAnnouncement, DEFAULT_ANNOUNCEMENT } = require('./admin-store');
    const item = getSiteAnnouncement();
    res.setHeader('Cache-Control', 'no-store');
    // Hide the old widget launch notice while widgets are closed. Keep the original in the editor.
    const oldNotice = item.title === DEFAULT_ANNOUNCEMENT.title && item.message === DEFAULT_ANNOUNCEMENT.message;
    if (oldNotice || hasAccessClaim(item.title + ' ' + item.message)) {
      return res.json({ ok: true, item: { title: '', message: '', audience: 'all', active: false } });
    }
    return res.json({ ok: true, item: { ...item, title: publicCopy(item.title), message: publicCopy(item.message) } });
  } catch {
    return res.json({ ok: true, item: { title: '', message: '', audience: 'all', active: false } });
  }
});
// Kick emote images proxied through our own origin (batch 28): the SPA
// dock/cockpit render [emote:id:name] tokens as images; going through the
// server keeps them loading wherever files.kick.com is slow/blocked and
// lets us cache hard. Id is digits-only, so the upstream URL cannot be
// steered by chat text.
app.get('/api/emote/:id', rateLimit({ windowMs: 60e3, max: 600 }), async (req, res) => {
  const id = String(req.params.id || '');
  if (!/^\d{1,20}$/.test(id)) return res.status(400).end();
  try {
    const upstream = await fetch(`https://files.kick.com/emotes/${id}/fullsize`, {
      signal: AbortSignal.timeout(8000),
    });
    if (!upstream.ok) return res.status(404).end();
    const buf = Buffer.from(await upstream.arrayBuffer());
    if (!buf.length || buf.length > 2 * 1024 * 1024) return res.status(502).end();
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'public, max-age=86400, immutable');
    return res.send(buf);
  } catch {
    return res.status(502).end();
  }
});
app.get('/api/yalda', (req, res) => {
  let flagOn = true;
  try { flagOn = require('./admin-store').isFlagEnabled('yalda_theme', true); } catch { /* pre-seed */ }
  // Auto-off after Yalda night (2026-12-23 Tehran) unless admin re-enables later years.
  const beforeCutoff = Date.now() < Date.parse('2026-12-23T00:00:00+03:30');
  res.json({ enabled: flagOn && beforeCutoff });
});

// Batch 15 part 1: /widgets (gallery + editor) needs the same session as
// the dashboard; moderators with a picked channel count too. A moderator
// who has not picked a channel yet goes to the moderator picker, a guest
// to login. Registered before static so the SPA shell is never served
// unauthenticated; hashed assets are public by design (see above).
app.use((req, res, next) => {
  if (req.method !== 'GET') return next();
  const isShell = req.path === '/widgets' || req.path === '/widgets/' || req.path === '/widgets/index.html'
    || /^\/widgets\/[A-Za-z0-9_-]+$/.test(req.path);
  if (!isShell) return next();
  let sess = null;
  try { sess = require('./session').sessionOf(req); } catch { sess = null; }
  if (!sess) return res.redirect('/login.html?next=%2Fwidgets');
  if (!sess.channel_id) return res.redirect('/moderator.html');
  if (req.path !== '/widgets' && req.path !== '/widgets/') {
    return res.sendFile(path.join(__dirname, '..', 'public', 'widgets', 'index.html'));
  }
  return next();
});


// New Studio UI is the base site (Shimizu, 2026-12-13): the React SPA in
// public/app (source: app-src/) serves the homepage and every app page.
// Legacy .html pages redirect into the SPA; OBS surfaces (monitor, overlay,
// song player, redeem overlay, telegram mini-app, widget renderer) keep
// their exact URLs so existing streamers' links never break.
const SPA_SHELL = path.join(__dirname, '..', 'public', 'app', 'index.html');
const LEGACY_TO_SPA = {
  '/index.html': '/',
  '/dashboard.html': '/app/#/dashboard',
  '/cockpit.html': '/app/#/cockpit',
  '/login.html': '/app/#/login',
  '/pricing.html': '/app/#/public',
  '/docs.html': '/app/#/support',
  '/status.html': '/app/#/public?tab=status',
  '/status': '/app/#/public?tab=status',
  '/leaderboard.html': '/app/#/public?tab=leaderboard',
  '/leaderboard': '/app/#/public?tab=leaderboard',
  '/privacy.html': '/app/#/public?tab=privacy',
  '/terms.html': '/app/#/public?tab=terms',
  '/watch.html': '/app/#/public?tab=leaderboard',
  '/smart.html': '/app/#/public?tab=guide',
  '/connections.html': '/app/#/connections',
  '/moderator.html': '/app/#/login',
  '/qr.html': '/app/#/login',
};
app.use((req, res, next) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return next();
  // SPA shell must never be cached by browser/CDN: a stale shell pins the
  // old hashed bundle and the site looks undeployed after a release.
  res.setHeader('Cache-Control', 'no-store');
  if (require('./mini-entry').paths.includes(req.path)) return require('./mini-entry').serve(SPA_SHELL,res,next);
  if (req.path === '/' || req.path === '/app' || req.path === '/app/'
    // Telegram aliases '/cockpit-tg.html', '/miniapp', '/tg' are served above.
    || req.path === '/monitor.html' || req.path === '/obs-monitor'
    || req.path === '/raffle-overlay') {
    return res.sendFile(SPA_SHELL);
  }
  if (req.path === '/qr.html' && /^[A-HJ-NP-Z2-9]{8}$/.test(String(req.query.code))) {
    return res.redirect(302, '/app/?code=' + req.query.code + (req.query.auth === 'failed' ? '&auth=failed' : '') + '#/login');
  }
  if (['/dashboard.html', '/login.html'].includes(req.path) && req.query.auth === 'failed') {
    return res.redirect(302, '/app/?auth=failed#/login');
  }
  if (['/watch.html', '/leaderboard', '/leaderboard.html'].includes(req.path) && typeof req.query.channel === 'string') {
    return res.redirect(302, '/app/?channel=' + encodeURIComponent(req.query.channel.slice(0, 100)) + '#/public?tab=leaderboard');
  }
  const target = LEGACY_TO_SPA[req.path];
  if (target) {
    const qs = req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '';
    return res.redirect(302, target + (target.includes('#') ? '' : qs));
  }
  return next();
});

// Static files are mounted before the modules load, so the landing page works even if the backend fails.
// HTML, CSS and JS revalidate on every load so a deploy is visible at once; fonts stay cached.
app.use(express.static(path.join(__dirname, '..', 'public'), {
  etag: true,
  setHeaders(res, filePath) {
    if (/[\\/]fonts[\\/]/.test(filePath)) res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    // اسِت‌های هش‌دار بیلد Vite (/app/assets/*-HASH.js|css) هیچ‌وقت با همان
    // نام عوض نمی‌شوند؛ کش یک‌ساله یعنی لودهای بعدی بدون رفت‌وبرگشت.
    else if (/[\\/]app[\\/]assets[\\/]/.test(filePath)) res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    else res.setHeader('Cache-Control', 'no-cache');
  },
}));

const server = http.createServer(app);
server.keepAliveTimeout = 65000;
server.headersTimeout = 66000;
server.listen(port, '0.0.0.0', () => console.log(`PatoghBot listening on ${port}`));

try {
  const config = require('./config');
  const realtime = require('./realtime');
  const categories = require('./categories');
  const webhooks = require('./webhooks');
  const donofa = require('./donofa');
  const telegram = require('./telegram');
  const poller = require('./poller');
  const heartbeat = require('./heartbeat');
  const kickChat = require('./kick-chat');
  const modVerify = require('./mod-verify');
  const overlay = require('./overlay');
  const monitor = require('./monitor');
  const stream = require('./stream');
  const bot = require('./bot');
  const { rateLimit } = require('./ratelimit');
  const routes = require('./routes');
  const adminRoutes = require('./admin-routes');
  const streamerDirectory = require('./streamer-directory');
  const support = require('./support');
  const notifications = require('./notifications');
  const adminStore = require('./admin-store');
  const qr = require('./qr');
  const { log, pruneLogs } = require('./log');
  const { DAY } = require('./channels');
  const idPresent = Boolean(String(config.kick.clientId || '').trim());
  const secretPresent = Boolean(String(config.kick.clientSecret || '').trim());
  const publicUrlExact = (process.env.PUBLIC_URL || '') === config.publicUrl;
  log('info', 'config', `KICK_CLIENT_ID present=${idPresent}; KICK_CLIENT_SECRET present=${secretPresent}; PUBLIC_URL exact=${publicUrlExact}`);

  // Record real API request counts and error metrics across server endpoints.
  app.use((req, res, next) => {
    const p = req.path || '';
    let bucket = null;
    if (p.startsWith('/api/tg')) bucket = 'tg';
    else if (p.startsWith('/api/')) bucket = 'api';
    else if (p.startsWith('/webhooks/')) bucket = 'webhook';
    else if (p.startsWith('/auth/')) bucket = 'auth';
    else if (p.startsWith('/admin/api/')) bucket = 'admin';
    if (!bucket) return next();
    res.on('finish', () => {
      try { adminStore.recordApiMetric(bucket, res.statusCode >= 500); } catch {}
    });
    next();
  });

  // Kick signs the raw body, so this route gets the bytes before any JSON parsing.
  app.post('/webhooks/kick', express.raw({ type: '*/*', limit: '256kb' }), webhooks.handle);
  app.use('/api/settings/import', express.json({ limit: '4mb' }));
  // Redeem-action media upload: base64 JSON, caps enforced in redeem-actions.
  app.use('/api/channel-points/media', express.json({ limit: '12mb' }));
  // Widget configs carry design + custom CSS; capped again in widgets.js.
  app.use('/api/widget-studio/profiles/import',express.json({ limit: '1mb' }));
  app.use('/api/widget-studio', express.json({ limit: '128kb' }));
  app.use('/api/widgets', express.json({ limit: '256kb' }));
  app.use(express.json({ limit: '32kb' }));
  app.post('/hooks/support', rateLimit({windowMs:60000,max:60}), async (req,res,next) => {
    try {
      const fx = require('./foreign');
      const auth = req.headers.authorization;
      res.json(await fx.record(fx.authorize(auth),req.body,auth));
    } catch(e) { next(e); }
  });
  require('./flows/inputs').mount(app,rateLimit({windowMs:60000,max:90}));
  app.get('/api/overlay/redeems', rateLimit({windowMs:60000,max:300}), require('./redeem-source').serve);
  app.get('/api/overlay/events', rateLimit({ windowMs: 60e3, max: 300 }), async (req, res) => {
    const match = /^Bearer ([A-Za-z0-9_-]{43})$/.exec(req.get('authorization') || '');
    const result = match ? await overlay.data(match[1], req.query.events, req.query.donations, req.query.redeems).catch(() => null) : null;
    if (!result) return res.status(401).json({ error: 'not_authorized' });
    res.setHeader('Cache-Control', 'no-store');
    res.json(result);
  });
  app.get('/api/overlay/raffle', rateLimit({ windowMs: 60e3, max: 300 }), (req, res) => {
    const match = /^Bearer ([A-Za-z0-9_-]{43})$/.exec(req.get('authorization') || '');
    const channelId = match ? overlay.channelIdOfToken(match[1]) : null;
    if (!channelId) return res.status(401).json({ error: 'not_authorized' });
    const rafflesPolls = require('./raffles-polls');
    const active = rafflesPolls.activeRaffle(channelId);
    const latest = rafflesPolls.listRaffles(channelId, 1)[0] || null;
    res.setHeader('Cache-Control', 'no-store');
    res.json({ active: active ? { id: active.id, title: active.title, keyword: active.keyword,
      entries: (active.entries || []).map((e) => e.username), winner: active.winner_username || null } : null,
      latest_winner: latest?.winner_username || null, latest_title: latest?.title || null });
  });
  app.get('/api/redeem-media/:id', rateLimit({ windowMs: 60e3, max: 300 }), (req, res) => {
    const speech = require('./db').prepare("SELECT data, 'audio/wav' AS mime FROM flow_audio WHERE id=? AND created>?").get(req.params.id,Date.now()-300000);
    const media = speech || require('./redeem-actions').mediaById(req.params.id);
    if (!media) return res.status(404).json({ error: 'not_found' });
    res.setHeader('Content-Type', media.mime);
    res.setHeader('Cache-Control', speech?'private, no-store':'public, max-age=86400, immutable');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return res.send(media.data);
  });
  app.use('/auth', routes.auth);
  app.use('/qr', qr.router);
  app.get('/api/calendar',rateLimit({windowMs:60000,max:90}),(_req,res)=>res.set('Cache-Control','no-store').json(require('./assistant/store').publicBoard()));
  app.get('/api/public-stats', routes.publicStats);
  app.get('/api/watch/:channel', rateLimit({ windowMs: 60e3, max: 120 }), require('./watchtime').handler);
  app.get('/api/public-categories', routes.publicCategories);
  app.get('/api/help-faq', routes.publicHelpArticles);
  app.post('/api/support/ask', rateLimit({ windowMs: 60e3, max: 30 }), routes.publicSupportAsk);
  // چت پشتیبانی هوشمند (Gemini) + اعلان‌های استریمرها — روت‌های جدا از
  // routes.api تا بدون سشن هم چت کار کند و اعلان‌ها سشن خودشان را بخوانند.
  app.use('/api/support', support.router);
  app.use('/api/notifications', notifications.router);
  // Round-4 §13 — private OBS monitor data: token only, no login, so the
  // OBS browser dock (no session cookie) can read it. Registered before the
  // /api router, whose requireChannel would reject a cookieless request.
  app.use('/api/song-player', (_req,res)=>res.status(410).json({message:'پخش موسیقی فقط داخل سایت است.'}));
  app.get('/api/monitor/data', rateLimit({ windowMs: 60e3, max: 120 }), async (req, res) => {
    const result = await monitor.data(String(req.query.token || ''));
    if (!result) return res.status(401).json({ error: 'not_authorized', message: 'توکن مانیتور معتبر نیست' });
    res.setHeader('Cache-Control', 'no-store');
    res.json(result);
  });
  // Fast, independently polled chat read: a slow donation/emote request must
  // not block the streamer from seeing messages. The bearer is the same
  // private dock token, never a separate permission or public read route.
  app.get('/api/monitor/chat', rateLimit({ windowMs:60e3,max:120 }), monitor.chatHandler);
  // Monitor chat send (2026-12-11): the streamer's private dock can post
  // in chat as the channel, with the same private token that reads the
  // dock — no session cookie in OBS. The link IS the key: anyone holding
  // it can post as the streamer, so it must stay private; the dashboard
  // can rotate/revoke it. Rate-limited hard (a dock is one typist) and
  // capped at 500 chars, like /chat/say.
  app.post('/api/monitor/send', rateLimit({ windowMs: 60e3, max: 20 }), async (req, res) => {
    const channelId = monitor.channelIdOfToken(String(req.body?.token || ''));
    if (!channelId) return res.status(401).json({ error: 'not_authorized', message: 'توکن مانیتور معتبر نیست' });
    const text = String(req.body?.text || '').trim().slice(0, 500);
    if (!text) return res.status(400).json({ error: 'empty_text', message: 'متن پیام خالی است' });
    // Reply support: same reply_to_message_id mechanism as cockpit send;
    // bot.say only honours it when the message belongs to this channel.
    const replyTo = String(req.body?.reply_to_message_id || '').trim().slice(0, 64) || null;
    try {
      const id = await bot.say(channelId, text, { as: 'channel', replyTo });
      res.json({ ok: true, id });
    } catch (e) {
      log('warn', 'server', `monitor send failed: ${e.message}`);
      res.status(502).json({ error: 'send_failed', message: 'ارسال پیام ناموفق بود — اتصال سرویس پخش را بررسی کنید' });
    }
  });
  // Monitor title/category edits (2026-12-11): same private token, same
  // stream.setTitle/setCategory path the cockpit uses (streamer's stored
  // Kick token, channel:write). Kick rejections surface as a clear
  // Persian error, never a silent no-op.
  const monitorWriteLimit = rateLimit({ windowMs: 60e3, max: 20 });
  app.post('/api/monitor/title', monitorWriteLimit, async (req, res) => {
    const channelId = monitor.channelIdOfToken(String(req.body?.token || ''));
    if (!channelId) return res.status(401).json({ error: 'not_authorized', message: 'توکن مانیتور معتبر نیست' });
    const title = String(req.body?.title || '').trim().slice(0, 140);
    if (!title) return res.status(400).json({ error: 'empty_title', message: 'عنوان خالی است' });
    try {
      const saved = await stream.setTitle(channelId, title);
      res.json({ ok: true, title: saved });
    } catch (e) {
      log('warn', 'server', `monitor title failed: ${e.message}`);
      res.status(e.httpStatus && e.httpStatus < 500 ? e.httpStatus : 502).json({ error: 'title_failed', message: e.httpStatus && e.httpStatus < 500 ? e.message : 'تغییر عنوان ناموفق بود — سرویس پخش درخواست را رد کرد؛ اتصال سرویس پخش را بررسی کنید' });
    }
  });
  app.post('/api/monitor/category', monitorWriteLimit, async (req, res) => {
    const channelId = monitor.channelIdOfToken(String(req.body?.token || ''));
    if (!channelId) return res.status(401).json({ error: 'not_authorized', message: 'توکن مانیتور معتبر نیست' });
    const categoryId = Number(req.body?.category_id);
    if (!Number.isInteger(categoryId) || categoryId < 1) {
      return res.status(400).json({ error: 'invalid_category', message: 'شناسه کتگوری نامعتبر است' });
    }
    try {
      await stream.setCategory(channelId, categoryId, String(req.body?.name || '').slice(0, 100), null);
      res.json({ ok: true, category_id: categoryId });
    } catch (e) {
      log('warn', 'server', `monitor category failed: ${e.message}`);
      res.status(e.httpStatus && e.httpStatus < 500 ? e.httpStatus : 502).json({ error: 'category_failed', message: e.httpStatus && e.httpStatus < 500 ? e.message : 'تغییر کتگوری ناموفق بود — سرویس پخش درخواست را رد کرد؛ اتصال سرویس پخش را بررسی کنید' });
    }
  });
  // Name-only category search for the dock picker (same data as cockpit).
  app.get('/api/monitor/categories', rateLimit({ windowMs: 60e3, max: 60 }), async (req, res) => {
    const channelId = monitor.channelIdOfToken(String(req.query.token || ''));
    if (!channelId) return res.status(401).json({ error: 'not_authorized', message: 'توکن مانیتور معتبر نیست' });
    try {
      const items = await categories.search(String(req.query.q || '').slice(0, 100));
      res.setHeader('Cache-Control', 'no-store');
      res.json({ items: items.map((c) => ({ id: c.id, name: c.name, thumbnail: c.thumbnail })) });
    } catch (e) {
      log('warn', 'server', `monitor categories failed: ${e.message}`);
      res.status(502).json({ items: [], message: 'جستجوی کتگوری فعلاً در دسترس نیست' });
    }
  });
  // Batch 15 part 1: OBS Browser Source renderer. Public page (no
  // session in OBS), transparent; data endpoints are token-only and the
  // token must belong to a widget of the requested type.
  const widgetsModule = require('./widgets');
  app.get('/widget/:type', (req, res) => {
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(path.join(__dirname, '..', 'public', 'widgets', 'index.html'));
  });
  app.get('/api/widget-render/config', rateLimit({ windowMs: 60e3, max: 300 }), (req, res) => {
    const out = widgetsModule.renderConfig(String(req.query.token || ''), String(req.query.type || ''));
    if (!out) return res.status(401).json({ error: 'not_authorized', message: 'لینک ویجت معتبر نیست' });
    res.setHeader('Cache-Control', 'no-store');
    res.json(out);
  });
  app.get('/api/widget-render/events', rateLimit({ windowMs: 60e3, max: 900 }), async (req, res) => {
    // Batch 18 long-poll: ?wait=1 holds an empty answer up to 15s and
    // wakes the moment realtime.publish fires for the channel, so OBS
    // sees chat/donations/redeems in well under a second instead of
    // up to a full 2s poll interval late.
    const waitMs = String(req.query.wait || '') === '1' ? 15000 : 0;
    const out = await widgetsModule.renderEvents(
      String(req.query.token || ''), String(req.query.type || ''), String(req.query.cursor || ''), waitMs,
    ).catch(() => null);
    if (!out) return res.status(401).json({ error: 'not_authorized', message: 'لینک ویجت معتبر نیست' });
    res.setHeader('Cache-Control', 'no-store');
    res.json(out);
  });
  app.use('/api/widget-source', require('./widget-studio').source);
  app.use('/api/tg', routes.tg);
  app.use('/api', routes.api);
  require('./management-entry').mount(app);
  app.use('/admin', adminRoutes);
  app.get('/img', categories.imageProxy);

  realtime.attach(server);

  server.once('listening', () => {
    if (!config.adminKey) log('warn', 'server', 'ADMIN_KEY تنظیم نشده؛ بخش مدیریت غیرفعال است');
    pruneLogs();
    setInterval(pruneLogs, DAY).unref();
    // Repo-3 §4: expired-session cleanup at startup + daily.
    try { require('./session').pruneExpiredSessions(); } catch { /* db not ready */ }
    setInterval(() => { try { require('./session').pruneExpiredSessions(); } catch { /* ignore */ } }, DAY).unref();
    require('./flows/worker').start();
    require('./assistant/control').start();
    donofa.start();
    require('./reymit').start();
    telegram.start();
    poller.start();
    heartbeat.start();
    kickChat.start();
    // Persian streamer directory (admin panel): Kick fa live list every
    // ~5 min, twitchfarsi daily; DB last-attempt guards prevent hammering
    // either source across restarts. PATOGH_DIRECTORY_SYNC=off disables.
    streamerDirectory.start();
    // §1: re-check moderator status on every server start, then every 30 minutes,
    // so a /mod given after login is picked up without a manual check.
    modVerify.verifyAllModerators().catch((e) => log('warn', 'server', `بررسی مادریتور هنگام استارت: ${e.message}`));
    setInterval(() => { modVerify.verifyAllModerators().catch(() => {}); }, 30 * 60e3).unref();
  });
} catch (e) {
  startupError = `${e.message}\n${(e.stack || '').split('\n').slice(0, 6).join('\n')}`.slice(0, 2000);
  console.error('startup failed', e);
}

// Round-4 §15 — a browser navigation to an unknown path gets the HTML 404
// page; API/webhook clients keep the JSON error.
app.use((req, res) => {
  const accept = String(req.get('accept') || '');
  if (req.method === 'GET' && accept.includes('text/html') && !req.path.startsWith('/api/') && !req.path.startsWith('/webhooks/') && !req.path.startsWith('/auth/')) {
    return res.status(404).sendFile(SPA_SHELL);
  }
  res.status(404).json({ error: 'not_found', message: 'پیدا نشد' });
});

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  const status = err.httpStatus || err.status || 500;
  if (res.headersSent) return;
  const safe = status >= 500 ? 'خطای داخلی سرور' : (err.httpStatus ? err.message : 'درخواست نامعتبر است');
  const code = typeof err.code === 'string' && /^[a-z0-9_]+$/.test(err.code) ? err.code : null;
  res.status(status).json({ error: status >= 500 ? 'server' : 'bad_request', message: safe, ...(code ? { code } : {}) });
});
