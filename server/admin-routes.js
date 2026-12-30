const fs = require('fs');
const crypto = require('crypto');
const express = require('express');
const config = require('./config');
const db = require('./db');
const adminStore = require('./admin-store');
const { DEFAULT_PLANS, planOf, planStateOf, grantPro, revokeToFree } = require('./plans');
const { getChannel, getSettings, updateSettings, setChannelAdminFeature, dayKey, dayStart } = require('./channels');
const { rateLimit } = require('./ratelimit');
const { httpError } = require('./errors');
const realtime = require('./realtime');
const notifications = require('./notifications');
const telegram = require('./telegram');
const kickChat = require('./kick-chat');
const donofa = require('./donofa');
const botConnect = require('./bot-connect');
const botAccount = require('./bot-account');
const session = require('./session');
const audit = require('./audit');
const bugReports = require('./bug-reports');
const directory = require('./streamer-directory');
const knownBots = require('./known-bots');
const support = require('./support');
const { hasAccessClaim, publicCopy } = require('./public-copy');
const secrets = require('./secrets');
const totp = require('./totp');
const adminDevice = require('./admin-device-auth');
const systemHealth = require('./system-health');
const logCategories = require('./log-categories');
const adminDeployment = require('./admin-deployment');

const router = express.Router();
const ADMIN_SESSION_TTL_MS = 12 * 3600e3;
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const str = (v, max) => String(v ?? '').trim().slice(0, max);

const loginLimit = rateLimit({ windowMs: 60e3, max: 20 });

function expectedAdminKey() {
  return String(process.env.ADMIN_KEY || config.adminKey || '').trim();
}

function sha256Buf(value) {
  return crypto.createHash('sha256').update(String(value || ''), 'utf8').digest();
}

function keysMatch(provided, expected) {
  const a = String(provided || '').trim();
  const b = String(expected || '').trim();
  if (!a || !b) return false;
  return crypto.timingSafeEqual(sha256Buf(a), sha256Buf(b));
}

function hashToken(rawToken) {
  return crypto.createHash('sha256').update(String(rawToken || ''), 'utf8').digest('hex');
}

function clientIp(req) {
  return String(req.ip || req.socket?.remoteAddress || '').slice(0, 64);
}

function bearerToken(req) {
  const m = /^Bearer\s+([A-Za-z0-9._-]{24,512})$/.exec(String(req.get('authorization') || '').trim());
  return m ? m[1] : '';
}
// Signed admin session: verifies on any instance (serverless-safe).
function signAdminSession(expiresAt) {
  const payload = Buffer.from(JSON.stringify({ actor: 'مالک سایت', exp: expiresAt, nonce: crypto.randomBytes(16).toString('base64url') })).toString('base64url');
  const sig = crypto.createHmac('sha256', expectedAdminKey()).update('admin-session:' + payload).digest('base64url');
  return payload + '.' + sig;
}
function verifyAdminSession(token) {
  try {
    const i = String(token || '').lastIndexOf('.'); if (i <= 0) return null;
    const payload = token.slice(0, i), sig = token.slice(i + 1);
    const expected = crypto.createHmac('sha256', expectedAdminKey()).update('admin-session:' + payload).digest('base64url');
    const a = Buffer.from(sig), b = Buffer.from(expected);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!data || typeof data.exp !== 'number' || data.exp <= Date.now()) return null;
    return data;
  } catch { return null; }
}

function rejectAdmin(res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  return res.status(403).json({ error: 'forbidden', message: 'دسترسی نداری' });
}

function requireAdmin(req, res, next) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');

  const expected = expectedAdminKey();
  if (!expected) return rejectAdmin(res);

  const headerKey = String(req.get('x-admin-key') || '').trim();


  // Batch 10: the ADMIN_KEY itself is also accepted as a Bearer token
  // (timing-safe, same compare as x-admin-key) so Muse's Secure Vault
  // connector (bearer placement) can call /admin/api/* for health/logs.
  // Parsed loosely — the key is not constrained to the session-token
  // charset/length. Session-token Bearer behavior below is unchanged.
  const bearerKey = (/^Bearer\s+(.+)$/i.exec(String(req.get('authorization') || '').trim()) || [])[1]?.trim() || '';
  // Preserve existing server-to-server health/log reads; once a second
  // factor is enrolled, a bare admin key must not bypass the browser gate
  // for privileged mutations or sensitive reads.
  if ((headerKey && keysMatch(headerKey,expected)) || (bearerKey && keysMatch(bearerKey,expected))) {
    const clean=req.path.replace(/^\/api(?=\/)/,'');
    if (totpRow()?.secret && !(req.method==='GET' && ['/health','/logs','/entry'].includes(clean))) return rejectAdmin(res);
    req.adminActor='مالک سایت';
    return next();
  }
  const rawToken=bearerToken(req);
  if(rawToken){
    const row=db.prepare('SELECT token,actor,expires_at FROM admin_sessions WHERE token=?').get(hashToken(rawToken));
    // Signed tokens must also exist in the persistent store; revocation
    // and logout cannot be bypassed by a still-valid HMAC.
    const validSignature=!rawToken.includes('.') || !!verifyAdminSession(rawToken);
    if(row && row.expires_at>Date.now() && validSignature){
      req.adminActor=row.actor||'مالک سایت';
      req.adminSessionHash=row.token;
      return next();
    }
    if(row)db.prepare('DELETE FROM admin_sessions WHERE token=?').run(row.token);
  }

  return rejectAdmin(res);
}

// Retired shell. OAuth callbacks contain no console address or admin data.
router.get('/', (req, res) => {
  res.set({'Cache-Control':'no-store', 'X-Robots-Tag':'noindex, nofollow'});
  if (['bot','failed'].includes(req.query.auth)) {
    return res.type('html').send('<html dir="rtl" lang="fa"><meta charset="utf-8"><title>اتصال ربات</title><p>' +
      (req.query.auth === 'bot' ? 'پایان فرایند اتصال. وضعیت ربات را در پنل بررسی کنید.' :
        'اتصال ربات انجام نشد. از پنل دوباره تلاش کنید.') + '</p><button onclick="window.close()">بستن پنجره</button></html>');
  }
  res.sendStatus(404);
});

// ---------- Admin Auth ----------

db.exec('CREATE TABLE IF NOT EXISTS admin_totp (id INTEGER PRIMARY KEY CHECK(id=1), secret TEXT, pending_secret TEXT, recovery_hashes TEXT, enabled_at INTEGER)');
function totpRow(){return db.prepare('SELECT * FROM admin_totp WHERE id=1').get();}
function recoveryOk(input){const row=totpRow();if(!row?.recovery_hashes)return false;const hashes=JSON.parse(row.recovery_hashes);const h=hashToken(String(input||'').trim().toUpperCase());const i=hashes.indexOf(h);if(i<0)return false;hashes.splice(i,1);db.prepare('UPDATE admin_totp SET recovery_hashes=? WHERE id=1').run(JSON.stringify(hashes));return true;}
router.post('/api/login', loginLimit, (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  const expected=expectedAdminKey();
  const provided=String(req.body?.admin_key||'').trim();
  const code=String(req.body?.totp_code||'').trim();
  const trow=totpRow();
  const passwordOk=!!expected && keysMatch(provided,expected);
  const device=expected && trow?.secret ? adminDevice.lookup(req,expected) : null;
  const reject=()=>{
    adminStore.recordAudit('ناشناس','login_failed','admin','تلاش ناموفق ورود به پنل مالک',clientIp(req));
    return rejectAdmin(res);
  };
  if(!expected || (!passwordOk && (!device || provided)))return reject();
  if(trow?.secret){
    if(!passwordOk || !device || code){
      if(!code)return res.status(401).json({error:'totp_required',message:'برای دستگاه جدید یک‌بار رمز و کد Authenticator را در «تأیید دستگاه» وارد کنید.'});
      const bucket=device ? 'device:'+device.digest : 'password-enrollment';
      if(!adminDevice.allowAttempt(bucket))return res.status(429).json({error:'rate_limited',message:'تلاش‌های زیاد؛ ۱۵ دقیقه صبر کنید.'});
      let ok=false;
      try {ok=adminDevice.consumeCode(secrets.open(trow.secret),code) || (passwordOk && recoveryOk(code));}catch{ok=false;}
      if(!ok){adminStore.recordAudit('ناشناس','login_totp_failed','admin','کد ورود نامعتبر یا تکراری',clientIp(req));return res.status(401).json({error:'totp_required',message:'کد نامعتبر یا قبلاً استفاده شده است؛ کد بعدی را وارد کنید.'});}
      if(passwordOk && req.body?.remember_device===true)adminDevice.enroll(req,res,expected);
    }
  }else if(!passwordOk)return reject();
  const now = Date.now();
  db.prepare('DELETE FROM admin_sessions WHERE expires_at <= ?').run(now);
  const expiresAt = now + ADMIN_SESSION_TTL_MS;
  const rawToken = signAdminSession(expiresAt);
  db.prepare('INSERT INTO admin_sessions (token, actor, created_at, expires_at) VALUES (?, ?, ?, ?)')
    .run(hashToken(rawToken), 'مالک سایت', now, expiresAt);
  adminStore.recordAudit('مالک سایت', 'login_success', 'admin', 'ورود موفق به پنل مدیریت مالک', clientIp(req));
  res.json({ ok: true, token: rawToken, expires_at: expiresAt, actor: 'مالک سایت' });
});

router.post('/api/logout', requireAdmin, (req, res) => {
  if (req.adminSessionHash) {
    db.prepare('DELETE FROM admin_sessions WHERE token = ?').run(req.adminSessionHash);
  }
  adminStore.recordAudit(req.adminActor, 'logout', 'admin', 'خروج از پنل مدیریت مالک', clientIp(req));
  res.json({ ok: true });
});

// Protect everything below with requireAdmin
router.use('/api', requireAdmin);
require('./dashboard-announcements-routes').admin(router);
function revokeOtherManagementSessions(currentHash){
  db.prepare('DELETE FROM admin_sessions WHERE token<>?').run(currentHash||'');
  // View-as cookies grant channel access independently of the management
  // Bearer token. A device security reset must revoke those grants too.
  const tokens=db.prepare("SELECT token FROM sessions WHERE role='admin'").all();
  db.prepare("DELETE FROM sessions WHERE role='admin'").run();
  for(const {token} of tokens)realtime.revokeSession(token);
}
router.get('/api/totp/status',(req,res)=>{const r=totpRow();res.json({enabled:!!r?.secret,pending:!!r?.pending_secret,recovery_left:r?.recovery_hashes?JSON.parse(r.recovery_hashes).length:0,enabled_at:r?.enabled_at||null,trusted_devices:adminDevice.activeCount()});});
router.post('/api/totp/forget-devices',(req,res)=>{adminDevice.revokeAll(res);revokeOtherManagementSessions(req.adminSessionHash);adminStore.recordAudit(req.adminActor,'trusted_devices_revoked','admin','اعتماد دستگاه‌ها لغو شد',clientIp(req));res.json({ok:true});});
router.post('/api/totp/setup',(req,res)=>{if(totpRow()?.secret)return res.status(409).json({message:'Authenticator فعال است؛ برای تغییر ابتدا با کد فعلی غیرفعال کنید.'});const secret=totp.generateSecret();db.prepare('INSERT INTO admin_totp(id,pending_secret) VALUES(1,?) ON CONFLICT(id) DO UPDATE SET pending_secret=excluded.pending_secret').run(secrets.seal(secret));const label=encodeURIComponent('PatoghBot Admin');res.json({secret,otpauth:`otpauth://totp/${label}?secret=${secret}&issuer=PatoghBot&digits=6&period=30`});});
router.post('/api/totp/enable',(req,res)=>{const r=totpRow();if(r?.secret || !r?.pending_secret)return res.status(400).json({error:'no_pending',message:'اول راه‌اندازی را شروع کنید'});let secret;try{secret=secrets.open(r.pending_secret);}catch{return res.status(500).json({error:'sealed'});}if(!totp.verify(secret,req.body?.totp_code))return res.status(401).json({error:'bad_code',message:'کد Authenticator درست نیست'});const recovery=Array.from({length:8},()=>crypto.randomBytes(5).toString('hex').toUpperCase().replace(/(.{5})/,'$1-'));db.prepare('UPDATE admin_totp SET secret=?,pending_secret=NULL,recovery_hashes=?,enabled_at=? WHERE id=1').run(secrets.seal(secret),JSON.stringify(recovery.map(c=>hashToken(c))),Date.now());adminDevice.revokeAll(res);adminDevice.resetCodes();revokeOtherManagementSessions(req.adminSessionHash);adminStore.recordAudit(req.adminActor,'totp_enabled','admin','ورود دومرحله‌ای فعال شد',clientIp(req));res.json({ok:true,recovery_codes:recovery});});
router.post('/api/totp/disable',(req,res)=>{const r=totpRow();let ok=false;try{ok=r?.secret&&adminDevice.allowAttempt('disable')&&adminDevice.consumeCode(secrets.open(r.secret),req.body?.totp_code);}catch{}if(!ok)return res.status(401).json({error:'bad_code',message:'کد Authenticator درست نیست'});db.prepare('DELETE FROM admin_totp WHERE id=1').run();adminDevice.revokeAll(res);adminDevice.resetCodes();revokeOtherManagementSessions(req.adminSessionHash);res.json({ok:true});});

router.get('/api/entry', (req, res) => res.json({path: require('./management-entry').entryPath()}));
// Release status is read-only; the admin API never runs deployment commands.
router.get('/api/deployment', wrap(async (_req, res) => res.json(await adminDeployment.read())));

router.get('/api/donations', (req, res) => {
  const q = str(req.query.q, 80).toLowerCase();
  const days = [1,7,30].includes(Number(req.query.days)) ? Number(req.query.days) : 1;
  const start = dayStart() - (days - 1) * 86400e3;
  const provider = ['donofa','reymit','foreign'].includes(req.query.source) ? req.query.source : '';
  const filter = `FROM donations d JOIN channels c ON c.id=d.channel_id
    WHERE d.created_at >= ? AND instr(lower(c.slug), ?) > 0 AND (?='' OR d.source=?)`;
  const params = [start, q, provider, provider];
  const summary = db.prepare(`SELECT COUNT(*) AS total, COALESCE(SUM(d.amount),0) AS amount,
    COUNT(DISTINCT d.channel_id) AS channels ${filter}`).get(...params);
  const pages = Math.max(1,Math.ceil(summary.total/25));
  const page = Math.min(pages, Math.max(1, Math.floor(Number(req.query.page) || 1)));
  // Operational reconciliation needs neither donor identity nor message text.
  const items = db.prepare(`SELECT d.id,c.slug,d.amount,d.source,d.created_at,d.time_known ${filter}
    ORDER BY d.created_at DESC,d.id DESC LIMIT 25 OFFSET ?`).all(...params,(page-1)*25);
  res.json({...summary, items, pages, page, start});
});

// ---------- 1. Overview ----------

router.get('/api/overview', (req, res) => {
  const start = dayStart();
  const today = dayKey();
  let dbOk = true;
  let dbSizeKb = 0;
  try {
    db.prepare('SELECT 1').get();
    if (fs.existsSync(config.dbPath)) {
      dbSizeKb = Math.round(fs.statSync(config.dbPath).size / 1024);
    }
  } catch {
    dbOk = false;
  }

  const totalStreamers = db.prepare('SELECT COUNT(*) AS n FROM channels').get().n;
  // A bare login is not a streamer: count only channels with evidence of
  // streaming (recorded session / live state / public directory presence).
  const regStats = directory.registeredStats();
  const dirCounts = directory.listDirectory({ limit: 1 }).counts;
  const connectedKick = db.prepare('SELECT COUNT(*) AS n FROM channels WHERE access_token IS NOT NULL').get().n;
  const liveNow = db.prepare('SELECT COUNT(*) AS n, COALESCE(SUM(viewers), 0) AS viewers FROM live_state WHERE is_live = 1').get();
  const chatToday = db.prepare('SELECT COUNT(*) AS n FROM chat_messages WHERE created_at >= ?').get(start).n;
  const chatTotal = db.prepare('SELECT COUNT(*) AS n FROM chat_messages').get().n;
  const donationsToday = db.prepare('SELECT COUNT(*) AS n, COALESCE(SUM(amount), 0) AS amount FROM donations WHERE created_at >= ?').get(start);
  const donationsTotal = db.prepare('SELECT COUNT(*) AS n, COALESCE(SUM(amount), 0) AS amount FROM donations').get();
  const botMsgsToday = db.prepare('SELECT COALESCE(SUM(bot_messages), 0) AS n FROM usage WHERE day = ?').get(today).n;
  const tgLinks = db.prepare('SELECT COUNT(*) AS n FROM telegram_links').get().n;
  const donofaKeys = db.prepare('SELECT COUNT(*) AS n FROM donofa_keys').get().n;
  const openQuestions = db.prepare("SELECT COUNT(*) AS n FROM support_questions WHERE status = 'open'").get().n;
  const recentErrors24h = db.prepare("SELECT COUNT(*) AS n FROM logs WHERE level = 'error' AND created_at >= ?").get(Date.now() - 86400e3).n;

  const mem = process.memoryUsage();
  const apiMetrics = adminStore.getApiMetrics(today);
  const planBreakdown = db.prepare('SELECT plan, COUNT(*) AS n FROM channels GROUP BY plan').all();

  res.json({
    fetched_at: Date.now(),
    streamers: {
      total: totalStreamers,
      registered: regStats.registered,
      actual_streamers: regStats.streamers,
      never_streamed: regStats.never_streamed,
      directory_live_now: dirCounts.live_now,
      directory_total: dirCounts.total,
      directory_registered: dirCounts.registered,
      kick_connected: connectedKick,
      live_now: Number(liveNow.n) || 0,
      live_viewers: Number(liveNow.viewers) || 0,
      telegram_linked: tgLinks,
      donofa_connected: donofaKeys,
      by_plan: planBreakdown,
    },
    activity_today: {
      chat_messages: chatToday,
      chat_total: chatTotal,
      bot_messages: botMsgsToday,
      donations_count: Number(donationsToday.n) || 0,
      donations_amount: Number(donationsToday.amount) || 0,
      donations_total_count: Number(donationsTotal.n) || 0,
      donations_total_amount: Number(donationsTotal.amount) || 0,
    },
    api_usage: apiMetrics,
    support_open: openQuestions,
    bug_reports_open: bugReports.openCount(),
    errors_24h: recentErrors24h,
    system: {
      db_ok: dbOk,
      db_size_kb: dbSizeKb,
      uptime_sec: Math.round(process.uptime()),
      memory_mb: Math.round(mem.rss / 1048576),
      node: process.version,
      kick_chat_ws: kickChat.status(),
      telegram: telegram.botStatus(),
    },
  });
});

// ---------- 2. Streamers ----------

function formatStreamerRow(row, todayStart, todayKey) {
  let parsed = {};
  try { parsed = JSON.parse(row.settings || '{}'); } catch { parsed = {}; }
  const botEnabled = parsed.bot_enabled !== false && parsed.muted !== true;
  const adminDisabled = Array.isArray(parsed.admin_disabled_features) ? parsed.admin_disabled_features : [];
  const msgToday = db.prepare('SELECT COUNT(*) AS n FROM chat_messages WHERE channel_id = ? AND created_at >= ?').get(row.id, todayStart).n;
  const botToday = db.prepare('SELECT bot_messages FROM usage WHERE channel_id = ? AND day = ?').get(row.id, todayKey)?.bot_messages || 0;
  const cmdCount = db.prepare('SELECT COUNT(*) AS n FROM commands WHERE channel_id = ?').get(row.id).n;
  const timerCount = db.prepare('SELECT COUNT(*) AS n FROM timers WHERE channel_id = ?').get(row.id).n;

  return {
    id: row.id,
    slug: row.slug,
    username: row.username,
    plan: DEFAULT_PLANS[row.plan] ? row.plan : 'free',
    plan_expires_at: row.plan_expires_at || null,
    pro_claimed_at: row.pro_claimed_at || null,
    plan_state: planStateOf(row),
    kick_connected: Boolean(row.access_token),
    telegram_linked: Boolean(row.tg_chat_id),
    donofa_configured: Boolean(row.donofa_hint_src),
    donofa_hint: adminStore.maskSecret((() => { try { return secrets.open(row.donofa_hint_src || ''); } catch { return ''; } })()).hint,
    is_live: Boolean(row.is_live),
    // Known bot accounts (e.g. the owner's Khamseh bot) carry a bot
    // badge in admin lists and never count as streamers.
    is_bot: knownBots.isKnownBotUsername(row.slug) || knownBots.isKnownBotUsername(row.username),
    ever_streamed: Boolean(row.ever_streamed)
      && !knownBots.isKnownBotUsername(row.slug) && !knownBots.isKnownBotUsername(row.username),
    title: row.live_title || '',
    category_name: row.category_name || '',
    viewers: Number(row.viewers) || 0,
    bot_enabled: botEnabled,
    moderator_verified: parsed.bot_mod_status === 'verified',
    admin_disabled_features: adminDisabled,
    messages_today: msgToday,
    bot_messages_today: botToday,
    commands_count: cmdCount,
    timers_count: timerCount,
    created_at: row.created_at,
  };
}

router.get('/api/streamers', (req, res) => {
  const q = str(req.query.q, 80).toLowerCase();
  const planFilter = ['free', 'pro', 'ultra'].includes(req.query.plan) ? req.query.plan : '';
  const liveFilter = req.query.live === '1' ? 'live' : req.query.live === '0' ? 'offline' : '';
  const limit = Math.min(Math.max(1, Number(req.query.limit) || 12), 50);
  const page = Math.max(1, Number(req.query.page) || 1);

  const rows = db.prepare(`
    SELECT c.id, c.slug, c.username, c.plan, c.plan_expires_at, c.pro_claimed_at, c.access_token, c.settings, c.created_at,
      ls.is_live, ls.title AS live_title, ls.category_name, ls.viewers,
      tl.chat_id AS tg_chat_id,
      dk.api_key AS donofa_hint_src,
      CASE WHEN ${directory.EVER_STREAMED_SQL} THEN 1 ELSE 0 END AS ever_streamed
    FROM channels c
    LEFT JOIN live_state ls ON ls.channel_id = c.id
    LEFT JOIN telegram_links tl ON tl.channel_id = c.id
    LEFT JOIN donofa_keys dk ON dk.channel_id = c.id
    ORDER BY COALESCE(ls.is_live, 0) DESC, c.created_at DESC
  `).all();

  const filtered = rows.filter((r) => {
    if (req.query.exact && r.id !== Number(req.query.exact)) return false;
    if (q) {
      const hay = `${r.id} ${r.slug} ${r.username}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    const effectivePlan = DEFAULT_PLANS[r.plan] ? r.plan : 'free';
    if (req.query.issues === '1') {
      let settings = {};
      try { settings = JSON.parse(r.settings || '{}'); } catch {}
      if (r.access_token && settings.bot_mod_status === 'verified' && settings.bot_enabled !== false && !settings.muted) return false;
    }
    if (planFilter && effectivePlan !== planFilter) return false;
    if (liveFilter === 'live' && !r.is_live) return false;
    if (liveFilter === 'offline' && r.is_live) return false;
    return true;
  });

  const total = filtered.length;
  const pages = Math.max(1, Math.ceil(total / limit));
  const curPage = Math.min(page, pages);
  const startIdx = (curPage - 1) * limit;
  const tStart = dayStart();
  const tKey = dayKey();
  const items = filtered.slice(startIdx, startIdx + limit).map((r) => formatStreamerRow(r, tStart, tKey));

  res.json({ items, total, page: curPage, limit, pages, counts: directory.registeredStats() });
});


// Full streamer detail for the site owner: every channel-scoped record,
// with secret-shaped fields stripped. View is audit-logged.
const SECRET_KEY = /(token|secret|password|api[_-]?key|refresh|authorization|cookie|sealed|hash)/i;
function stripSecrets(value) {
  if (Array.isArray(value)) return value.map(stripSecrets);
  if (value && typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      if (SECRET_KEY.test(k)) { out[k] = v ? '[set]' : v; continue; }
      out[k] = stripSecrets(v);
    }
    return out;
  }
  if (typeof value === 'string' && (value.startsWith('{') || value.startsWith('['))) {
    try { return stripSecrets(JSON.parse(value)); } catch { return value; }
  }
  return value;
}
router.get('/api/streamers/:id/full', (req, res) => {
  const id = Number(req.params.id) || 0;
  const ch = getChannel(id);
  if (!ch) throw httpError(404, 'استریمر پیدا نشد');
  const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map((r) => r.name);
  const sections = {};
  for (const table of tables) {
    if (!/^[a-z_]+$/.test(table)) continue;
    const cols = db.prepare(`PRAGMA table_info(${table})`).all().map((c) => c.name);
    const scope = cols.includes('channel_id') ? 'channel_id' : table === 'channels' ? 'id' : null;
    if (!scope) continue;
    try {
      const count = db.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE ${scope} = ?`).get(id).n;
      if (!count) continue;
      const order = cols.includes('created_at') ? ' ORDER BY created_at DESC' : cols.includes('id') ? ' ORDER BY id DESC' : '';
      const rows = db.prepare(`SELECT * FROM ${table} WHERE ${scope} = ?${order} LIMIT 100`).all(id);
      sections[table] = { count, rows: stripSecrets(rows) };
    } catch { /* table shape differs; skip */ }
  }
  adminStore.recordAudit(req.adminActor, 'streamer_full_view', `${ch.slug} (#${id})`, 'مشاهده جزئیات کامل استریمر', clientIp(req));
  audit.record(id, 'ادمین سایت', 'admin', 'admin_full_view', 'مشاهده جزئیات کامل کانال در پنل ادمین');
  res.json({ ok: true, channel_id: id, slug: ch.slug, settings: stripSecrets(getSettings(id)), sections });
});

router.patch('/api/streamers/:id/plan', (req, res) => {
  const id = Number(req.params.id) || 0;
  const plan = str(req.body?.plan, 20);
  if (!DEFAULT_PLANS[plan]) throw httpError(400, 'پلن نامعتبر است');
  const ch = getChannel(id);
  if (!ch) throw httpError(404, 'استریمر پیدا نشد');
  // Batch 7 item 5: granting Pro sets an expiry (+30 days by default, or a
  // custom `days`); revoking to Free clears it. Ultra stays a legacy
  // no-expiry assignment until that plan is actually launched.
  let state;
  if (plan === 'pro') state = grantPro(id, req.body?.days === undefined ? 30 : Number(req.body.days));
  else if (plan === 'free') state = revokeToFree(id);
  else {
    db.prepare('UPDATE channels SET plan = ?, plan_expires_at = NULL WHERE id = ?').run(plan, id);
    state = planStateOf(getChannel(id));
  }
  adminStore.recordAudit(req.adminActor, 'streamer_plan_change', `${ch.slug} (#${id})`,
    `${ch.plan} -> ${plan}${state.expires_at ? ` (expires ${new Date(state.expires_at).toISOString()})` : ''}`, clientIp(req));
  audit.record(id, 'ادمین سایت', 'admin', 'plan_change',
    plan === 'pro' ? 'فعال‌سازی پلن پرو توسط ادمین سایت' : `تغییر پلن کانال به ${plan} توسط ادمین سایت`);
  res.json({ ok: true, channel_id: id, plan, plan_details: planOf(plan), plan_state: state });
});

router.patch('/api/streamers/:id/bot', (req, res) => {
  const id = Number(req.params.id) || 0;
  const ch = getChannel(id);
  if (!ch) throw httpError(404, 'استریمر پیدا نشد');
  if (typeof req.body?.enabled !== 'boolean') throw httpError(400, 'مقدار enabled باید بولین باشد');
  const enabled = req.body.enabled;
  const next = updateSettings(id, { bot_enabled: enabled });
  realtime.publish(id, 'settings', next);
  adminStore.recordAudit(req.adminActor, 'streamer_bot_toggle', `${ch.slug} (#${id})`, enabled ? 'روشن شد' : 'خاموش شد', clientIp(req));
  audit.record(id, 'ادمین سایت', 'admin', 'bot_toggle', enabled ? 'روشن کردن ربات از پنل ادمین' : 'خاموش کردن ربات از پنل ادمین');
  res.json({ ok: true, channel_id: id, bot_enabled: next.bot_enabled });
});

router.patch('/api/streamers/:id/feature', (req, res) => {
  const id = Number(req.params.id) || 0;
  const ch = getChannel(id);
  if (!ch) throw httpError(404, 'استریمر پیدا نشد');
  const feature = str(req.body?.feature, 40);
  const validKeys = new Set(adminStore.DEFAULT_FLAGS.map((f) => f.key));
  if (!validKeys.has(feature)) throw httpError(400, 'قابلیت معتبر نیست');
  if (typeof req.body?.enabled !== 'boolean') throw httpError(400, 'مقدار enabled باید بولین باشد');
  const next = setChannelAdminFeature(id, feature, req.body.enabled);
  realtime.publish(id, 'settings', next);
  adminStore.recordAudit(
    req.adminActor,
    'streamer_feature_toggle',
    `${ch.slug} (#${id})`,
    `${feature} => ${req.body.enabled ? 'فعال' : 'غیرفعال'}`,
    clientIp(req),
  );
  audit.record(id, 'ادمین سایت', 'admin', 'feature_toggle', `قابلیت ${feature}: ${req.body.enabled ? 'فعال' : 'غیرفعال'} (پنل ادمین)`);
  res.json({ ok: true, channel_id: id, feature, enabled: req.body.enabled, admin_disabled_features: next.admin_disabled_features });
});

// ---------- 2b. Admin view-as + bug reports ----------

// Enter a streamer's dashboard/cockpit as admin (item C). Creates a normal
// session row with role 'admin' bound to the target channel and sets it as
// the pb_session cookie; the browser's own streamer session (if any) is
// stashed in pb_prev_session and restored on exit (POST /api/view-as/exit).
// Entry is audit-logged in the channel's own history and the admin audit.
router.post('/api/streamers/:id/view-as', (req, res) => {
  const id = Number(req.params.id) || 0;
  const ch = getChannel(id);
  if (!ch) throw httpError(404, 'استریمر پیدا نشد');
  const target = req.body?.target === 'cockpit' ? '/cockpit.html' : '/dashboard.html';
  const cookies = [];
  const prevToken = (() => {
    const header = req.headers.cookie || '';
    for (const part of header.split(';')) {
      const i = part.indexOf('=');
      if (i > 0 && part.slice(0, i).trim() === 'pb_session') return decodeURIComponent(part.slice(i + 1).trim());
    }
    return null;
  })();
  const prevRow = prevToken
    ? db.prepare("SELECT token FROM sessions WHERE token = ? AND role != 'admin' AND expires_at > ?").get(prevToken, Date.now())
    : null;
  if (prevRow) {
    cookies.push(`pb_prev_session=${prevToken}; Path=/; HttpOnly; ${session.cookieAttrs(req)}; Max-Age=${session.TTL_MS / 1000}`);
  }
  cookies.push(session.setCookie(req, session.createSession(id, 'admin', null),session.ADMIN_VIEW_TTL_MS));
  res.setHeader('Set-Cookie', cookies);
  adminStore.recordAudit(req.adminActor, 'admin_view_as', `${ch.slug} (#${id})`, `ورود به ${target === '/cockpit.html' ? 'کاکپیت' : 'داشبورد'} کانال`, clientIp(req));
  audit.record(id, 'ادمین سایت', 'admin', 'admin_view_enter', 'ورود ادمین به داشبورد/کاکپیت کانال');
  res.json({ ok: true, channel_id: id, slug: ch.slug, redirect: target });
});

// !باگ reports from chat (item A): list + resolve, admin-only.
router.get('/api/bug-reports', (req, res) => {
  const status = ['open', 'resolved'].includes(req.query.status) ? req.query.status : '';
  res.json({ items: bugReports.listReports({ status, limit: req.query.limit }), open_count: bugReports.openCount() });
});

router.post('/api/bug-reports/:id/resolve', (req, res) => {
  const id = Number(req.params.id) || 0;
  if (!bugReports.resolveReport(id, req.adminActor)) throw httpError(404, 'گزارش پیدا نشد یا قبلاً حل شده است');
  adminStore.recordAudit(req.adminActor, 'bug_report_resolve', `#${id}`, 'علامت‌گذاری گزارش باگ به‌عنوان حل‌شده', clientIp(req));
  res.json({ ok: true, open_count: bugReports.openCount() });
});

// ---------- 2c. Persian streamer directory (استریمرهای کیک) ----------

// Public directory (Kick fa live list + twitchfarsi), admin-only view.
router.post('/api/directory', wrap(async (req, res) => {
  const item = await directory.addVerifiedChannel(req.body?.slug);
  adminStore.recordAudit(req.adminActor, 'directory_add', item.slug, 'اعتبارسنجی کانال و نشان مهمان', clientIp(req));
  res.json({ok:true,item});
}));

router.post('/api/directory/badge',(req,res)=>{
  const slug = str(req.body?.slug,64).toLowerCase();
  if (!/^[a-z0-9_-]+$/.test(slug) || directory.isExcluded(slug) || knownBots.isKnownBotUsername(slug) ||
      typeof req.body.enabled !== 'boolean') throw httpError(400,'این شناسه مجاز نیست.');
  if (!db.prepare('UPDATE directory_streamers SET manual_badge=? WHERE slug=? AND kick_url IS NOT NULL').run(+req.body.enabled,slug).changes)
    throw httpError(404,'شناسه در فهرست کانال‌های تأییدشده پیدا نشد.');
  directory.refreshGuestIndex();
  adminStore.recordAudit(req.adminActor,'directory_badge',slug,req.body.enabled?'اعطای نشان':'برداشتن نشان دستی',clientIp(req));
  res.json({ok:true});
});
router.get('/api/directory/approvals', (req, res) => {
  res.json({ ok: true, ...directory.approvalsCheck() });
});
router.get('/api/directory', (req, res) => {
  res.json(directory.listDirectory({ q: str(req.query.q, 80), limit: req.query.limit }));
});

router.post('/api/directory/refresh', wrap(async (req, res) => {
  const source = ['kick', 'twitchfarsi', 'full'].includes(req.body?.source) ? req.body.source : 'all';
  const results = await directory.syncAll({ force: true, source });
  adminStore.recordAudit(req.adminActor, 'directory_refresh', source,
    results.map((r) => `${r.source}: ${r.ok ? `ok (${r.count ?? '—'})` : `failed (${r.error || '?'})`}`).join(' · '),
    clientIp(req));
  res.json({ ok: results.every((r) => r.ok), results, ...directory.listDirectory({}) });
}));

// ---------- Site header announcement (editable from admin panel) ----------

router.get('/api/site-announcement', (req, res) => {
  res.json({ ok: true, item: adminStore.getSiteAnnouncement() });
});

router.put('/api/site-announcement', (req, res) => {
  const text = [req.body?.title, req.body?.message].join(' ');
  if (req.body?.active !== false && (hasAccessClaim(text) || publicCopy(text) !== text)) {
    return res.status(400).json({ error: 'پیش از انتشار، نام سرویس پخش و ادعای دسترسی را از متن اعلان بردارید.' });
  }
  const item = adminStore.setSiteAnnouncement({
    title: str(req.body?.title, 160),
    message: str(req.body?.message, 500),
    audience: str(req.body?.audience, 10),
    active: req.body?.active !== false,
  });
  adminStore.recordAudit(req.adminActor, 'site_announcement_update', 'header',
    `${item.active ? 'فعال' : 'غیرفعال'}: ${item.title}`.slice(0, 160), clientIp(req));
  res.json({ ok: true, item });
});

// ---------- 3. Global Feature Flags ----------

router.get('/api/flags', (req, res) => {
  res.json({ items: adminStore.listFlags() });
});

router.patch('/api/flags/:key', (req, res) => {
  if (typeof req.body?.enabled !== 'boolean') throw httpError(400, 'مقدار enabled باید بولین باشد');
  const updated = adminStore.setFlag(str(req.params.key, 40), req.body.enabled);
  adminStore.recordAudit(
    req.adminActor,
    'global_flag_toggle',
    updated.key,
    `${updated.label} => ${updated.enabled ? 'روشن' : 'خاموش'}`,
    clientIp(req),
  );
  res.json({ ok: true, item: updated, items: adminStore.listFlags() });
});

// ---------- 4. Global Commands ----------

router.get('/api/commands', (req, res) => {
  res.json(adminStore.listGlobalCommands({
    q: str(req.query.q, 60),
    page: req.query.page,
    limit: req.query.limit || 12,
  }));
});

router.post('/api/commands', (req, res) => {
  const item = adminStore.createGlobalCommand(req.body || {});
  adminStore.recordAudit(req.adminActor, 'global_command_create', `!${item.name}`, 'ثبت دستور', clientIp(req));
  res.json({ ok: true, item });
});

router.patch('/api/commands/:id', (req, res) => {
  const item = adminStore.updateGlobalCommand(req.params.id, req.body || {});
  adminStore.recordAudit(req.adminActor, 'global_command_update', `!${item.name}`, `enabled=${item.enabled}`, clientIp(req));
  res.json({ ok: true, item });
});

router.delete('/api/commands/:id', (req, res) => {
  const id = Number(req.params.id) || 0;
  adminStore.deleteGlobalCommand(id);
  adminStore.recordAudit(req.adminActor, 'global_command_delete', `#${id}`, 'دستور سراسری حذف شد', clientIp(req));
  res.json({ ok: true });
});

// ---------- 5. System Health, Errors & Audit Logs ----------

router.get('/api/health', (req, res) => {
  let dbOk = true;
  let dbSizeBytes = 0;
  let walSizeBytes = 0;
  try {
    db.prepare('SELECT 1').get();
    if (fs.existsSync(config.dbPath)) dbSizeBytes = fs.statSync(config.dbPath).size;
    if (fs.existsSync(config.dbPath + '-wal')) walSizeBytes = fs.statSync(config.dbPath + '-wal').size;
  } catch {
    dbOk = false;
  }
  const botAcc = botAccount.getRow(db);
  const donofaRows = db.prepare('SELECT channel_id FROM donofa_keys').all();
  const donofaStatuses = donofaRows.map((r) => donofa.statusOf(r.channel_id));
  const donofaLiveCount = donofaStatuses.filter((s) => s.status === 'connected').length;
  const donofaLastSync = Math.max(0, ...donofaStatuses.map((s) => Number(s.last_sync_at) || 0)) || null;
  const chatWs = kickChat.status();
  const tg = telegram.botStatus();
  const supportStatus = support.getSupportStatus();
  const resources = systemHealth.collectResources({ dbPath: config.dbPath });
  const maxAt = (sql) => { try { return db.prepare(sql).get()?.at || null; } catch { return null; } };
  const lastChatAt = maxAt('SELECT MAX(created_at) AS at FROM chat_messages');
  const lastWebhookAt = maxAt('SELECT MAX(created_at) AS at FROM processed_webhooks');
  const lastDonationAt = maxAt('SELECT MAX(created_at) AS at FROM donations');
  const directoryLastSuccess = maxAt('SELECT MAX(last_success_at) AS at FROM directory_sync_state');
  const directoryError = (() => { try { return db.prepare("SELECT last_error FROM directory_sync_state WHERE last_error IS NOT NULL ORDER BY last_attempt_at DESC LIMIT 1").get()?.last_error || null; } catch { return null; } })();

  // One row per service: honest ok/detail plus the last time it
  // demonstrably worked (null = never / not recorded, never invented).
  const services = [
    { key: 'database', label: 'دیتابیس', ok: dbOk, detail: dbOk ? 'پاسخ می‌دهد' : 'پاسخ نمی‌دهد', last_success_at: dbOk ? Date.now() : null, last_error: null },
    { key: 'kick_chat', label: 'شنود چت کانال‌ها', ok: chatWs.connected, detail: chatWs.connected ? `${chatWs.subscribed_rooms} روم متصل` : 'متصل نیست', last_success_at: lastChatAt, last_error: null },
    { key: 'webhook', label: 'وب‌هوک رویدادها', ok: Boolean(lastWebhookAt), detail: lastWebhookAt ? 'رویداد دریافت شده' : 'هنوز رویدادی ثبت نشده', last_success_at: lastWebhookAt, last_error: null },
    { key: 'bot_account', label: 'حساب PATOGHbot', ok: Boolean(botAcc?.access_token), detail: botAcc?.access_token ? `@${botAcc.username}` : 'متصل نیست', last_success_at: botAcc?.updated_at || null, last_error: null },
    { key: 'telegram', label: 'ربات تلگرام', ok: tg.configured && !tg.last_poll_error, detail: tg.configured ? `@${tg.username || 'bot'} · ${tg.linked_channels} کانال` : 'تنظیم‌نشده', last_success_at: tg.last_poll_ok_at || null, last_error: tg.last_poll_error || null },
    { key: 'donofa', label: 'دونوفا', ok: donofaLiveCount > 0, detail: `${donofaLiveCount} از ${donofaRows.length} کانال زنده`, last_success_at: donofaLastSync, last_error: donofaStatuses.find((s) => s.error)?.error || null },
    { key: 'donations', label: 'ثبت دونیشن', ok: Boolean(lastDonationAt), detail: lastDonationAt ? 'دونیشن ثبت شده' : 'هنوز دونیشنی ثبت نشده', last_success_at: lastDonationAt, last_error: null },
    { key: 'directory', label: 'دایرکتوری استریمرها', ok: Boolean(directoryLastSuccess) && !directoryError, detail: directoryError ? 'آخرین همگام‌سازی خطا داشت' : 'همگام‌سازی انجام شده', last_success_at: directoryLastSuccess, last_error: directoryError },
    { key: 'support', label: 'پشتیبانی هوشمند', ok: supportStatus.ai_configured, detail: supportStatus.ai_configured ? 'کلید هوش مصنوعی تنظیم است' : 'کلید تنظیم نشده', last_success_at: supportStatus.last_ok || null, last_error: supportStatus.last_error ? `${supportStatus.last_error.model || ''} ${supportStatus.last_error.status || ''}`.trim() : null },
    { key: 'backup', label: 'پشتیبان دیتابیس و فایل‌ها',
      ok: resources.backup?.state === 'verified',
      detail: !resources.backup ? 'پشتیبان محلی پیدا نشد'
        : resources.backup.state === 'verified' ? 'پشتیبان رمزگذاری‌شدهٔ محلی؛ آخرین بازیابی آزمایشی موفق'
        : resources.backup.state === 'stale' ? 'پشتیبان تأییدشده قدیمی است؛ پشتیبان تازه لازم است'
        : 'فایل محلی پیدا شد ولی سلامت یا بازیابی آن تأیید نشده است',
      last_success_at: resources.backup?.last_verified_at || null,
      last_error: resources.backup && resources.backup.state !== 'verified' ? 'نسخهٔ تازه و تأییدشده موجود نیست' : null },
  ];

  res.json({
    server: {
      ok: true,
      uptime_sec: Math.round(process.uptime()),
      memory_mb: Math.round(process.memoryUsage().rss / 1048576),
      node: process.version,
    },
    resources,
    services,
    database: {
      ok: dbOk,
      size_kb: Math.round(dbSizeBytes / 1024),
      size_bytes: dbSizeBytes,
      wal_size_bytes: walSizeBytes,
      wal: true,
    },
    kick: {
      client_configured: Boolean(config.kick.clientId && config.kick.clientSecret),
      client_id_hint: adminStore.maskSecret(config.kick.clientId).hint,
      bot_account: botAcc ? {
        configured: Boolean(botAcc.access_token),
        username: botAcc.username,
        kick_user_id: botAcc.kick_user_id,
        updated_at: botAcc.updated_at,
        durable_env: Boolean(botAccount.envBot()),
        env_name: botAccount.ENV_NAME,
      } : { configured: false, durable_env: Boolean(botAccount.envBot()), env_name: botAccount.ENV_NAME },
      chat_ws: chatWs,
    },
    telegram: tg,
    donofa: {
      configured_channels: donofaRows.length,
      connected_channels: donofaLiveCount,
      last_sync_at: donofaLastSync,
    },
    support: supportStatus,
  });
});

// Bot-account connection is owner-only: the owner connects PATOGHbot once
// here and every streamer shares the single global bot_account row. The
// panel token lives only in page memory, so this returns a one-time
// ticket URL for the OAuth redirect (see bot-connect.js). Identity
// validation in the callback still stores only the genuine PATOGHbot.
// Sealed durable copy of the central bot account for the host env
// (PATOGH_BOT_ACCOUNT_SEALED). Admin-authenticated only; the blob is
// AES-GCM sealed and useless without ENCRYPTION_KEY. Paste it into
// host env once after connecting PATOGHbot and every instance
// keeps the connection across logins and redeploys.
router.get('/api/bot-connect/sealed', (req, res) => {
  const row = botAccount.getRow(db);
  const sealed = botAccount.sealBotRow(row);
  res.setHeader('Cache-Control', 'no-store');
  res.json({
    ok: Boolean(sealed),
    connected: Boolean(row?.access_token),
    durable_env: Boolean(botAccount.envBot()),
    env_name: botAccount.ENV_NAME,
    sealed,
  });
});

router.post('/api/bot-connect/start', (req, res) => {
  const scope = req.body?.scope === 'moderation' ? 'moderation' : 'default';
  const ticket = botConnect.createTicket(scope);
  adminStore.recordAudit(req.adminActor, 'bot_connect_start', 'PATOGHbot', `scope=${scope}`, clientIp(req));
  res.json({ ok: true, url: `/auth/kick/start?role=bot&ticket=${ticket}` });
});

router.get('/api/logs', (req, res) => {
  const level = ['info', 'warn', 'error'].includes(req.query.level) ? req.query.level : null;
  const channel = Number(req.query.channel_id) || null;
  const category = logCategories.CATEGORIES[req.query.category] ? req.query.category : null;
  const grouped = req.query.group !== '0';
  const limit = Math.min(Math.max(1, Number(req.query.limit) || 20), 100);
  const page = Math.max(1, Number(req.query.page) || 1);
  // Category filter = its source list; 'other' = everything unmapped.
  const catSources = category && category !== 'other' ? logCategories.sourcesOf(category) : null;
  const knownSources = Object.values(logCategories.CATEGORIES).flatMap((c) => c.sources);
  let catSql = '';
  let catParams = [];
  if (catSources?.length) {
    catSql = ` AND source IN (${catSources.map(() => '?').join(',')})`;
    catParams = catSources;
  } else if (category === 'other') {
    catSql = ` AND source NOT IN (${knownSources.map(() => '?').join(',')})`;
    catParams = knownSources;
  }
  const where = `WHERE (? IS NULL OR level = ?) AND (? IS NULL OR channel_id = ?)${catSql}`;
  const whereParams = [level, level, channel, channel, ...catParams];

  const total = db.prepare(`SELECT COUNT(*) AS n FROM logs ${where}`).get(...whereParams).n;
  // Grouping folds repeats within a wider window, then pages the groups.
  const fetchLimit = grouped ? Math.min(limit * 10, 500) : limit;
  const pages = Math.max(1, Math.ceil(total / limit));
  const curPage = Math.min(page, pages);
  const offset = grouped ? 0 : (curPage - 1) * limit;
  const rows = db.prepare(`SELECT id, level, source, channel_id, message, created_at FROM logs
    ${where} ORDER BY id DESC LIMIT ? OFFSET ?`).all(...whereParams, fetchLimit, offset);
  const allItems = grouped ? logCategories.groupLogs(rows) : rows.map((r) => ({ ...logCategories.decorate(r), count: 1, first_at: r.created_at, last_at: r.created_at }));
  const items = grouped ? allItems.slice((curPage - 1) * limit, curPage * limit) : allItems;

  // 24h summary per Persian category + level for the filter chips.
  const since = Date.now() - 86400e3;
  const summaryRows = db.prepare('SELECT level, source, COUNT(*) AS n FROM logs WHERE created_at >= ? GROUP BY level, source').all(since);
  const summary = {};
  for (const [key, cat] of Object.entries(logCategories.CATEGORIES)) summary[key] = { label: cat.label, total: 0, error: 0, warn: 0, info: 0 };
  for (const r of summaryRows) {
    const bucket = summary[logCategories.categoryOf(r.source)];
    bucket.total += r.n;
    if (bucket[r.level] != null) bucket[r.level] += r.n;
  }
  res.json({
    items, total, page: curPage, limit, pages, grouped,
    categories: Object.entries(logCategories.CATEGORIES).map(([key, cat]) => ({ key, label: cat.label })),
    summary_24h: summary,
  });
});

router.get('/api/audit', (req, res) => {
  res.json(adminStore.listAudit({ page: req.query.page, limit: req.query.limit || 15 }));
});

// ---------- 6. Telegram Broadcast ----------

function broadcastTargetRows(planFilter = 'all') {
  const validPlan = ['free', 'pro', 'ultra'].includes(planFilter) ? planFilter : 'all';
  const rows = db.prepare(`
    SELECT c.id, c.slug, c.username, c.plan, tl.chat_id
    FROM telegram_links tl
    JOIN channels c ON c.id = tl.channel_id
    ORDER BY c.username ASC
  `).all();
  return validPlan === 'all' ? rows : rows.filter((r) => (DEFAULT_PLANS[r.plan] ? r.plan : 'free') === validPlan);
}

router.get('/api/broadcast/targets', (req, res) => {
  const planFilter = str(req.query.plan || 'all', 20);
  const rows = broadcastTargetRows(planFilter);
  res.json({
    plan_filter: ['free', 'pro', 'ultra'].includes(planFilter) ? planFilter : 'all',
    count: rows.length,
    telegram_configured: telegram.botStatus().configured,
    recipients: rows.slice(0, 50).map((r) => ({ id: r.id, slug: r.slug, username: r.username, plan: r.plan })),
  });
});

router.get('/api/broadcasts', (req, res) => {
  const items = db.prepare('SELECT id, message, plan_filter, target_count, sent_count, failed_count, actor, created_at FROM admin_broadcasts ORDER BY id DESC LIMIT 15').all();
  res.json({ items });
});

router.post('/api/broadcast', wrap(async (req, res) => {
  const message = str(req.body?.message, 2000);
  const planFilter = ['free', 'pro', 'ultra'].includes(req.body?.plan_filter) ? req.body.plan_filter : 'all';
  if (!message) throw httpError(400, 'متن پیام نمی‌تواند خالی باشد');
  if (req.body?.confirm !== true) throw httpError(400, 'تایید نهایی قبل از ارسال اعلان الزامی است');

  const rows = broadcastTargetRows(planFilter);
  const chatIds = rows.map((r) => r.chat_id);
  const result = chatIds.length
    ? await telegram.sendBroadcast(chatIds, message)
    : { targeted: 0, sent: 0, failed: 0 };

  const now = Date.now();
  const info = db.prepare(`INSERT INTO admin_broadcasts (message, plan_filter, target_count, sent_count, failed_count, actor, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)`)
    .run(message, planFilter, result.targeted, result.sent, result.failed, req.adminActor, now);
  adminStore.recordAudit(
    req.adminActor,
    'telegram_broadcast',
    planFilter,
    `ارسال به ${result.sent}/${result.targeted} استریمر (خطا: ${result.failed})`,
    clientIp(req),
  );
  res.json({
    ok: true,
    id: Number(info.lastInsertRowid),
    ...result,
    plan_filter: planFilter,
    created_at: now,
  });
}));

// ---------- 7. AI Support FAQ & Unanswered Questions ----------

router.get('/api/support', (req, res) => {
  res.json({
    ai_support_enabled: adminStore.isFlagEnabled('ai_support'),
    articles: adminStore.listHelpArticles({ q: str(req.query.q, 80) }),
    questions: adminStore.listSupportQuestions({
      status: str(req.query.status, 20),
      page: req.query.page,
      limit: req.query.limit || 10,
    }),
  });
});

router.post('/api/support/articles', (req, res) => {
  const item = adminStore.createHelpArticle(req.body || {});
  adminStore.recordAudit(req.adminActor, 'help_article_create', item.title, item.category, clientIp(req));
  res.json({ ok: true, item });
});

router.patch('/api/support/articles/:id', (req, res) => {
  const item = adminStore.updateHelpArticle(req.params.id, req.body || {});
  adminStore.recordAudit(req.adminActor, 'help_article_update', item.title, `enabled=${item.enabled}`, clientIp(req));
  res.json({ ok: true, item });
});

router.delete('/api/support/articles/:id', (req, res) => {
  const id = Number(req.params.id) || 0;
  adminStore.deleteHelpArticle(id);
  adminStore.recordAudit(req.adminActor, 'help_article_delete', `#${id}`, 'مقاله راهنما حذف شد', clientIp(req));
  res.json({ ok: true });
});

router.post('/api/support/questions/:id/answer', (req, res) => {
  const item = adminStore.answerSupportQuestion(req.params.id, {
    answer: req.body?.answer,
    publishToFaq: req.body?.publish_to_faq === true,
    faqTitle: req.body?.faq_title,
    faqCategory: req.body?.faq_category,
  });
  adminStore.recordAudit(
    req.adminActor,
    'support_question_answer',
    `#${item.id}`,
    req.body?.publish_to_faq ? 'پاسخ داده شد و به راهنما اضافه شد' : 'پاسخ ثبت شد',
    clientIp(req),
  );
  res.json({ ok: true, item });
});

router.post('/api/support/questions/:id/dismiss', (req, res) => {
  const item = adminStore.dismissSupportQuestion(req.params.id);
  adminStore.recordAudit(req.adminActor, 'support_question_dismiss', `#${item.id}`, 'رد/بسته شد', clientIp(req));
  res.json({ ok: true, item });
});

router.delete('/api/support/questions/:id', (req, res) => {
  const id = Number(req.params.id) || 0;
  adminStore.deleteSupportQuestion(id);
  adminStore.recordAudit(req.adminActor, 'support_question_delete', `#${id}`, 'سوال حذف شد', clientIp(req));
  res.json({ ok: true });
});

// ---------- 9. Notifications (اعلان به استریمرها — بالای داشبورد) ----------

// ادمین به همه استریمرها یا یک استریمر خاص اعلان می‌فرستد؛ اعلان در همان
// جدول notifications ذخیره می‌شود و با زنگ داشبورد خوانده می‌شود.
router.post('/api/notifications', (req, res) => {
  const title = str(req.body?.title, 140);
  const body = str(req.body?.body || req.body?.message, 1000);
  const kind = ['info', 'warning', 'update'].includes(req.body?.kind) ? req.body.kind : 'info';
  if (!title) throw httpError(400, 'عنوان اعلان نمی‌تواند خالی باشد');
  if (req.body?.confirm !== true) throw httpError(400, 'تایید نهایی قبل از ارسال اعلان الزامی است');

  const target = req.body?.channel_id;
  let channelId = null;
  let targetCount = 0;
  if (target === 'all' || target === undefined || target === null || target === '') {
    targetCount = db.prepare('SELECT COUNT(*) AS n FROM channels').get().n;
  } else {
    channelId = Number(target) || 0;
    const ch = getChannel(channelId);
    if (!ch) throw httpError(404, 'استریمر پیدا نشد');
    targetCount = 1;
  }

  const id = notifications.createNotification({ channelId, title, body, kind, actor: req.adminActor });
  adminStore.recordAudit(
    req.adminActor,
    'notification_send',
    channelId ? `#${channelId}` : 'همه استریمرها',
    `${title.slice(0, 80)} (${targetCount} گیرنده)`,
    clientIp(req),
  );
  res.json({ ok: true, id, channel_id: channelId, target_count: targetCount, kind });
});

// لیست اعلان‌های ارسالی اخیر (برای پنل ادمین).
router.get('/api/notifications', (req, res) => {
  res.json({ items: notifications.listRecent({ limit: req.query.limit || 20 }) });
});

// ---------- 8. Plans ----------

router.get('/api/plans', (req, res) => {
  res.json({
    items: adminStore.listPlans(),
    available_features: adminStore.DEFAULT_FLAGS.map((f) => ({ key: f.key, label: f.label })),
  });
});

router.patch('/api/plans/:id', (req, res) => {
  const item = adminStore.updatePlan(req.params.id, req.body || {});
  adminStore.recordAudit(
    req.adminActor,
    'plan_config_update',
    item.id,
    `msgs=${item.botMessagesPerDay}, cmds=${item.commands}, timers=${item.timers}`,
    clientIp(req),
  );
  res.json({ ok: true, item });
});

// ---------- Backwards-compatible legacy admin API routes ----------

router.get('/logs', requireAdmin, (req, res) => {
  const level = ['info', 'warn', 'error'].includes(req.query.level) ? req.query.level : null;
  const channel = Number(req.query.channel_id) || null;
  const items = db.prepare(`SELECT id, level, source, channel_id, message, created_at FROM logs
    WHERE (? IS NULL OR level = ?) AND (? IS NULL OR channel_id = ?) ORDER BY id DESC LIMIT ?`)
    .all(level, level, channel, channel, Math.min(Number(req.query.limit) || 200, 500));
  res.json({ items });
});

router.post('/plan', requireAdmin, (req, res) => {
  const plan = str(req.body?.plan, 10);
  if (!DEFAULT_PLANS[plan]) throw httpError(400, 'پلن نامعتبر است');
  const chId = Number(req.body?.channel_id) || 0;
  if (!getChannel(chId)) throw httpError(404, 'کانال پیدا نشد');
  let state;
  if (plan === 'pro') state = grantPro(chId, req.body?.days === undefined ? 30 : Number(req.body.days));
  else if (plan === 'free') state = revokeToFree(chId);
  else {
    db.prepare('UPDATE channels SET plan = ?, plan_expires_at = NULL WHERE id = ?').run(plan, chId);
    state = planStateOf(getChannel(chId));
  }
  adminStore.recordAudit(req.adminActor, 'streamer_plan_change', `#${chId}`, `-> ${plan}`, clientIp(req));
  audit.record(chId, 'ادمین سایت', 'admin', 'plan_change', `تغییر پلن کانال به ${plan} توسط ادمین سایت`);
  res.json({ ok: true, plan_state: state });
});

module.exports = router;
