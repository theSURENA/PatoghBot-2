const { hasAccessClaim, publicCopy } = require('./public-copy');
const crypto = require('crypto');
const db = require('./db');
const { normalize } = require('./persian');
const { httpError } = require('./errors');
const { log } = require('./log');

const tehranFmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tehran', year: 'numeric', month: '2-digit', day: '2-digit' });
const dayKey = (ts = Date.now()) => tehranFmt.format(new Date(ts));
const dayStart = (ts = Date.now()) => Date.parse(`${dayKey(ts)}T00:00:00+03:30`);

const COMMAND_NAME = /^[\p{L}\p{N}_]{1,30}$/u;
const COMMAND_ROLES = ['all', 'subscriber', 'vip', 'moderator', 'broadcaster'];

const DEFAULT_FLAGS = [
  { key: 'kick_chat_bot', label: 'ربات چت کانال', category: 'هسته', description: 'پاسخ‌گویی خودکار ربات به دستورها در چت کانال', enabled: true },
  { key: 'telegram_bot', label: 'ربات تلگرام و اتاق کنترل تلگرام', category: 'اتصال', description: 'ربات تلگرام، دستورها، گزارش پایان استریم و Mini App تلگرام', enabled: true },
  { key: 'song_queue', label: 'صف آهنگ', category: 'امکانات', description: 'مدیریت صف آهنگ از داشبورد، اتاق کنترل و تلگرام', enabled: true },
  { key: 'tts', label: 'تبدیل متن به گفتار (TTS)', category: 'آینده', description: 'پخش صوتی پیام یا دونیت (در دست توسعه)', enabled: false },
  { key: 'loyalty', label: 'امتیاز، سطح و فروشگاه وفاداری', category: 'وفاداری', description: 'محاسبه امتیاز چت، XP، استریک، بلیت و جوایز', enabled: true },
  { key: 'timers', label: 'تایمرهای دوره‌ای و یادآور', category: 'خودکار', description: 'ارسال زمان‌بندی‌شده پیام‌ها و !تایمر', enabled: true },
  { key: 'greeting', label: 'خوش‌آمدگویی شروع استریم', category: 'خودکار', description: 'ارسال پیام خودکار هنگام آنلاین‌شدن کانال', enabled: true },
  { key: 'filters', label: 'فیلترهای نظارت چت', category: 'مادریشن', description: 'علامت‌گذاری لینک، واژه‌های ممنوع و پیام‌های تکراری', enabled: true },
  { key: 'donofa_thanks', label: 'تشکر خودکار دونیت Donofa', category: 'دونیت', description: 'پیام تشکر ربات هنگام دریافت دونیت زنده', enabled: true },
  { key: 'raffles_polls', label: 'قرعه‌کشی و نظرسنجی زنده', category: 'تعامل', description: 'قرعه‌کشی (!شرکت) و نظرسنجی (!رای)', enabled: true },
  { key: 'live_rates', label: 'نرخ ارز، طلا، سکه و آب‌وهوا', category: 'داده زنده', description: 'دستورهای !دلار، !طلا، !ارز، !سکه، !هوا، !ساعت و !تاریخ', enabled: true },
  { key: 'yalda_theme', label: 'تم موقت شب یلدا', category: 'ظاهر سایت', description: 'المان‌های یلدایی سایت؛ بعد از شب یلدا خودکار خاموش می‌شود', enabled: true },
  { key: 'ai_support', label: 'دستیار پشتیبانی راهنما', category: 'پشتیبانی', description: 'جست‌وجوی پاسخ از راهنما و ثبت سوالات بی‌جواب برای مالک', enabled: true },
];

const DEFAULT_PLANS = [
  {
    id: 'free',
    name: 'رایگان',
    price_toman: 0,
    bot_messages_per_day: 100,
    max_commands: 5,
    max_timers: 1,
    description: 'برای شروع استریم با امکانات اصلی چت، دستورات داخلی و تلگرام',
    features: ['kick_chat_bot', 'telegram_bot', 'live_rates', 'greeting', 'filters', 'timers', 'loyalty', 'raffles_polls', 'donofa_thanks'],
  },
  {
    id: 'pro',
    name: 'پرو',
    price_toman: null,
    bot_messages_per_day: 1000,
    max_commands: 50,
    max_timers: 10,
    description: 'برای استریمرهای فعال با سقف بالای دستورها، تایمرها و صف آهنگ',
    features: ['kick_chat_bot', 'telegram_bot', 'song_queue', 'live_rates', 'greeting', 'filters', 'timers', 'loyalty', 'raffles_polls', 'donofa_thanks', 'ai_support'],
  },
  {
    id: 'ultra',
    name: 'الترا',
    price_toman: null,
    bot_messages_per_day: 10000,
    max_commands: 500,
    max_timers: 50,
    description: 'بالاترین ظرفیت برای کانال‌های بزرگ',
    features: ['kick_chat_bot', 'telegram_bot', 'song_queue', 'tts', 'live_rates', 'greeting', 'filters', 'timers', 'loyalty', 'raffles_polls', 'donofa_thanks', 'ai_support'],
  },
];

const DEFAULT_HELP_ARTICLES = [
  {
    title: 'چطور ربات PATOGHbot را مادریتور کنم؟',
    category: 'اتصال و راه‌اندازی',
    keywords: 'ماد مادریتور mod PATOGHbot ربات چت دستور',
    content: 'در چت کانال استریم خودتان دستور /mod PATOGHbot را بفرستید و سپس در صفحه اتصال‌های PatoghBot روی «بررسی وضعیت مادریتور» بزنید تا تایید شود.',
    sort_order: 1,
  },
  {
    title: 'چطور اتاق کنترل را امتحان کنم؟',
    category: 'عمومی',
    keywords: 'اتاق کنترل پیش‌نمایش آزمایش دمو',
    content: 'در صفحهٔ ورود، نسخهٔ نمایشی را انتخاب کنید. این نسخه به کانال واقعی وصل نیست.',
    sort_order: 2,
  },
  {
    title: 'چطور تلگرام را به کانال وصل کنم؟',
    category: 'تلگرام',
    keywords: 'تلگرام telegram ربات گروه start اتصال گزارش',
    content: 'در صفحه اتصال‌ها روی دکمه بزرگ «اتصال به تلگرام» کلیک کنید، ربات تلگرام باز می‌شود و دکمه Start را بزنید. برای گروه، ربات را در گروه عضو کرده و دستور شروع را از بخش اتصال‌ها همراه کد بفرستید.',
    sort_order: 3,
  },
  {
    title: 'تنظیم کلید Donofa و حلقه هدف دونیت',
    category: 'دونیت و Donofa',
    keywords: 'دونوفا donofa کلید api دونیت هدف تومانی obs',
    content: 'کلید API را از پنل Donofa کپی کرده و در صفحه اتصال‌ها ثبت کنید. حلقه هدف دونیت و تشکر خودکار بلافاصله فعال می‌شوند و کلید شما هرگز نمایش داده نمی‌شود.',
    sort_order: 4,
  },
  {
    title: 'دستورهای داخلی زنده (!هوا، !طلا، !ارز، !تایمر)',
    category: 'دستورها',
    keywords: 'دستور هوا طلا دلار ارز سکه تایمر ساعت فال شعر لطیفه',
    content: 'دستورهای !هوا تهران، !دلار، !طلا، !سکه، !ارز، !ساعت، !تاریخ، !شعر، !لطیفه، !فال، !حدس و !تایمر <دقیقه> <متن> به‌صورت ۲۴ ساعته در چت کانال فعال هستند.',
    sort_order: 5,
  },
];

const DEFAULT_ANNOUNCEMENT = {
  title: 'نسخه‌ی جدید ویجت‌های Liquid Glass فعال شد',
  message: '۲۴ ویجت جدید همراه با زنجیره‌ی اکشن چنل‌پوینت و گیف دونیت در پنل شما آماده است.',
  audience: 'all',
  active: 1,
};

function ensureSeeded() {
  const now = Date.now();
  // Site header announcement (batch 28): seeded once with the owner's text;
  // INSERT OR IGNORE so admin edits are never overwritten on restart.
  db.prepare(`INSERT OR IGNORE INTO site_announcement (id, title, message, audience, active, updated_at)
    VALUES (1, ?, ?, ?, ?, ?)`)
    .run(DEFAULT_ANNOUNCEMENT.title, DEFAULT_ANNOUNCEMENT.message, DEFAULT_ANNOUNCEMENT.audience, DEFAULT_ANNOUNCEMENT.active, now);
  const insFlag = db.prepare(`INSERT OR IGNORE INTO global_feature_flags (key, label, category, description, enabled, updated_at)
    VALUES (?, ?, ?, ?, ?, ?)`);
  for (const f of DEFAULT_FLAGS) {
    insFlag.run(f.key, f.label, f.category, f.description, f.enabled ? 1 : 0, now);
  }

  const insPlan = db.prepare(`INSERT OR IGNORE INTO plan_configs (id, name, price_toman, bot_messages_per_day, max_commands, max_timers, features, description, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  for (const p of DEFAULT_PLANS) {
    insPlan.run(p.id, p.name, p.price_toman, p.bot_messages_per_day, p.max_commands, p.max_timers, JSON.stringify(p.features), p.description, now);
  }

  const articleCount = db.prepare('SELECT COUNT(*) AS n FROM help_articles').get().n;
  if (articleCount === 0) {
    const insArt = db.prepare('INSERT INTO help_articles (title, category, keywords, content, enabled, sort_order, updated_at) VALUES (?, ?, ?, ?, 1, ?, ?)');
    for (const a of DEFAULT_HELP_ARTICLES) {
      insArt.run(a.title, a.category, a.keywords, a.content, a.sort_order, now);
    }
  }
}

ensureSeeded();

// ---------- Secrets masking & audit logs ----------

function maskSecret(val) {
  const s = String(val || '').trim();
  if (!s) return { configured: false, hint: 'تنظیم‌نشده' };
  const suffix = s.length >= 4 ? s.slice(-4) : s.slice(-1);
  return { configured: true, hint: `••••${suffix}` };
}

function recordAudit(actor, action, target = '', details = '', ip = '') {
  const now = Date.now();
  const cleanActor = String(actor || 'مالک سایت').slice(0, 60);
  const cleanAction = String(action || '').slice(0, 100);
  const cleanTarget = String(target || '').slice(0, 120);
  const cleanDetails = String(details || '').slice(0, 800);
  const cleanIp = String(ip || '').slice(0, 64);
  db.prepare('INSERT INTO admin_audit_logs (actor, action, target, details, ip, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .run(cleanActor, cleanAction, cleanTarget, cleanDetails, cleanIp, now);
  log('info', 'admin', `${cleanAction}${cleanTarget ? ` [${cleanTarget}]` : ''}${cleanDetails ? `: ${cleanDetails}` : ''}`);
}

function listAudit({ page = 1, limit = 20 } = {}) {
  const safeLimit = Math.min(Math.max(1, Number(limit) || 20), 100);
  const safePage = Math.max(1, Number(page) || 1);
  const total = db.prepare('SELECT COUNT(*) AS n FROM admin_audit_logs').get().n;
  const pages = Math.max(1, Math.ceil(total / safeLimit));
  const curPage = Math.min(safePage, pages);
  const offset = (curPage - 1) * safeLimit;
  const items = db.prepare('SELECT id, actor, action, target, details, ip, created_at FROM admin_audit_logs ORDER BY id DESC LIMIT ? OFFSET ?')
    .all(safeLimit, offset);
  return { items, total, page: curPage, limit: safeLimit, pages };
}

// ---------- API metrics ----------

function recordApiMetric(bucket, isError = false) {
  const col = ['api', 'tg', 'webhook', 'auth', 'admin'].includes(bucket) ? `${bucket}_requests` : 'api_requests';
  const day = dayKey();
  const errInc = isError ? 1 : 0;
  db.prepare(`INSERT INTO api_metrics (day, total_requests, ${col}, error_requests, updated_at)
    VALUES (?, 1, 1, ?, ?)
    ON CONFLICT(day) DO UPDATE SET
      total_requests = api_metrics.total_requests + 1,
      ${col} = api_metrics.${col} + 1,
      error_requests = api_metrics.error_requests + ?,
      updated_at = excluded.updated_at`)
    .run(day, errInc, Date.now(), errInc);
}

function getApiMetrics(day = dayKey()) {
  const today = db.prepare('SELECT * FROM api_metrics WHERE day = ?').get(day) || {
    day, total_requests: 0, api_requests: 0, tg_requests: 0, webhook_requests: 0, auth_requests: 0, admin_requests: 0, error_requests: 0,
  };
  const totals = db.prepare(`SELECT COALESCE(SUM(total_requests), 0) AS total_requests,
    COALESCE(SUM(error_requests), 0) AS error_requests FROM api_metrics`).get();
  return { today, totals };
}

// ---------- Global Feature Flags ----------

function listFlags() {
  ensureSeeded();
  return db.prepare('SELECT key, label, category, description, enabled, updated_at FROM global_feature_flags ORDER BY rowid ASC')
    .all()
    .map((r) => ({ ...r, enabled: !!r.enabled }));
}

function isFlagEnabled(key) {
  if (!key) return true;
  const row = db.prepare('SELECT enabled FROM global_feature_flags WHERE key = ?').get(String(key));
  if (!row) return key !== 'tts';
  return !!row.enabled;
}

function disabledFlagKeys() {
  return db.prepare('SELECT key FROM global_feature_flags WHERE enabled = 0').all().map((r) => r.key);
}

function setFlag(key, enabled) {
  const existing = db.prepare('SELECT key, label FROM global_feature_flags WHERE key = ?').get(String(key));
  if (!existing) throw httpError(404, 'کلید قابلیت پیدا نشد');
  const val = enabled === true ? 1 : 0;
  db.prepare('UPDATE global_feature_flags SET enabled = ?, updated_at = ? WHERE key = ?').run(val, Date.now(), existing.key);
  return { ...existing, enabled: !!val };
}

// ---------- Site header announcement ----------

function getSiteAnnouncement() {
  ensureSeeded();
  const row = db.prepare('SELECT title, message, audience, active, updated_at FROM site_announcement WHERE id = 1').get();
  if (!row) return { ...DEFAULT_ANNOUNCEMENT, active: true, updated_at: 0 };
  return { title: row.title, message: row.message, audience: row.audience, active: !!row.active, updated_at: row.updated_at };
}

function setSiteAnnouncement({ title, message, audience, active } = {}) {
  ensureSeeded();
  const cleanTitle = String(title ?? '').trim().slice(0, 160);
  const cleanMessage = String(message ?? '').trim().slice(0, 500);
  const cleanAudience = ['all', 'free', 'pro'].includes(audience) ? audience : 'all';
  if (active && (!cleanTitle || !cleanMessage)) throw httpError(400, 'عنوان و متن اعلان هدر سایت را بنویسید');
  db.prepare(`INSERT INTO site_announcement (id, title, message, audience, active, updated_at)
    VALUES (1, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET title = excluded.title, message = excluded.message,
      audience = excluded.audience, active = excluded.active, updated_at = excluded.updated_at`)
    .run(cleanTitle, cleanMessage, cleanAudience, active ? 1 : 0, Date.now());
  return getSiteAnnouncement();
}

// ---------- Plans ----------

function formatPlanRow(row) {
  let features = [];
  try {
    const parsed = JSON.parse(row.features || '[]');
    if (Array.isArray(parsed)) features = parsed;
  } catch { features = []; }
  return {
    id: row.id,
    name: row.name,
    priceToman: row.price_toman === null || row.price_toman === undefined ? null : Number(row.price_toman),
    botMessagesPerDay: Number(row.bot_messages_per_day),
    commands: Number(row.max_commands),
    timers: Number(row.max_timers),
    features,
    description: row.description || '',
    updated_at: row.updated_at,
  };
}

function listPlans() {
  ensureSeeded();
  return db.prepare('SELECT * FROM plan_configs ORDER BY CASE id WHEN \'free\' THEN 1 WHEN \'pro\' THEN 2 ELSE 3 END').all().map(formatPlanRow);
}

function getPlan(id) {
  ensureSeeded();
  const row = db.prepare('SELECT * FROM plan_configs WHERE id = ?').get(String(id || 'free'))
    || db.prepare('SELECT * FROM plan_configs WHERE id = ?').get('free');
  return row ? formatPlanRow(row) : DEFAULT_PLANS[0];
}

function updatePlan(id, patch = {}) {
  const existing = db.prepare('SELECT * FROM plan_configs WHERE id = ?').get(String(id || ''));
  if (!existing) throw httpError(404, 'پلن پیدا نشد');
  const cur = formatPlanRow(existing);
  const name = patch.name !== undefined ? String(patch.name || '').trim().slice(0, 40) : cur.name;
  if (!name) throw httpError(400, 'نام پلن نمی‌تواند خالی باشد');

  const botMessagesPerDay = patch.botMessagesPerDay !== undefined ? Number(patch.botMessagesPerDay) : cur.botMessagesPerDay;
  const commands = patch.commands !== undefined ? Number(patch.commands) : cur.commands;
  const timers = patch.timers !== undefined ? Number(patch.timers) : cur.timers;
  if (![botMessagesPerDay, commands, timers].every((n) => Number.isInteger(n) && n >= 0 && n <= 1000000)) {
    throw httpError(400, 'سقف‌های عددی پلن معتبر نیست');
  }

  let features = cur.features;
  if (patch.features !== undefined) {
    if (!Array.isArray(patch.features)) throw httpError(400, 'لیست قابلیت‌های پلن باید آرایه باشد');
    const knownKeys = new Set(DEFAULT_FLAGS.map((f) => f.key));
    features = [...new Set(patch.features.map((k) => String(k || '').trim()).filter((k) => knownKeys.has(k)))];
  }

  const description = patch.description !== undefined ? String(patch.description || '').trim().slice(0, 300) : cur.description;
  const now = Date.now();
  db.prepare(`UPDATE plan_configs SET name = ?, bot_messages_per_day = ?, max_commands = ?, max_timers = ?, features = ?, description = ?, updated_at = ? WHERE id = ?`)
    .run(name, botMessagesPerDay, commands, timers, JSON.stringify(features), description, now, existing.id);
  return getPlan(existing.id);
}

// ---------- Global Commands ----------

function parseAliases(raw) {
  try {
    const arr = JSON.parse(raw || '[]');
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

function parseGlobalCommandInput(body = {}) {
  const name = String(body.name || '').trim().replace(/^[!؟?./]+/, '').toLowerCase();
  const response = String(body.response || '').trim().slice(0, 450);
  if (!COMMAND_NAME.test(name) || !response) {
    throw httpError(400, 'نام یا متن پاسخ دستور معتبر نیست');
  }
  const aliasRaw = Array.isArray(body.aliases)
    ? body.aliases
    : String(body.aliases || '').split(',').map((s) => s.trim()).filter(Boolean);
  const aliases = [...new Set(aliasRaw.map((a) => String(a).trim().replace(/^[!؟?./]+/, '').toLowerCase()).filter((a) => a && a !== name && COMMAND_NAME.test(a)))].slice(0, 10);
  const cooldownSec = Number(body.cooldown_sec ?? 10);
  if (!Number.isInteger(cooldownSec) || cooldownSec < 0 || cooldownSec > 3600) {
    throw httpError(400, 'کول‌داون باید عدد صحیح بین ۰ تا ۳۶۰۰ باشد');
  }
  const requiredRole = String(body.required_role || 'all').trim();
  if (!COMMAND_ROLES.includes(requiredRole)) throw httpError(400, 'سطح دسترسی دستور معتبر نیست');
  const enabled = body.enabled !== false ? 1 : 0;
  return { name, response, aliases, cooldownSec, requiredRole, enabled };
}

function formatGlobalCommand(row) {
  return {
    id: row.id,
    name: row.name,
    response: row.response,
    aliases: parseAliases(row.aliases),
    enabled: !!row.enabled,
    cooldown_sec: Number(row.cooldown_sec) || 0,
    required_role: row.required_role || 'all',
    uses: Number(row.uses) || 0,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

function listGlobalCommands({ page = 1, limit = 20, q = '' } = {}) {
  const safeLimit = Math.min(Math.max(1, Number(limit) || 20), 100);
  const safePage = Math.max(1, Number(page) || 1);
  const query = String(q || '').trim().toLowerCase();
  const all = db.prepare('SELECT * FROM global_commands ORDER BY id DESC').all().map(formatGlobalCommand);
  const filtered = query
    ? all.filter((c) => c.name.includes(query) || c.response.toLowerCase().includes(query) || c.aliases.some((a) => a.includes(query)))
    : all;
  const total = filtered.length;
  const pages = Math.max(1, Math.ceil(total / safeLimit));
  const curPage = Math.min(safePage, pages);
  const items = filtered.slice((curPage - 1) * safeLimit, curPage * safeLimit);
  return { items, total, page: curPage, limit: safeLimit, pages };
}

function createGlobalCommand(body) {
  const v = parseGlobalCommandInput(body);
  const dup = db.prepare('SELECT id FROM global_commands WHERE name = ?').get(v.name);
  if (dup) throw httpError(409, 'دستور سراسری با این نام قبلاً ثبت شده است');
  const now = Date.now();
  const info = db.prepare(`INSERT INTO global_commands (name, response, aliases, enabled, cooldown_sec, required_role, uses, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)`).run(v.name, v.response, JSON.stringify(v.aliases), v.enabled, v.cooldownSec, v.requiredRole, now, now);
  return formatGlobalCommand(db.prepare('SELECT * FROM global_commands WHERE id = ?').get(info.lastInsertRowid));
}

function updateGlobalCommand(id, body) {
  const row = db.prepare('SELECT * FROM global_commands WHERE id = ?').get(Number(id) || 0);
  if (!row) throw httpError(404, 'دستور سراسری پیدا نشد');
  const merged = {
    name: body.name !== undefined ? body.name : row.name,
    response: body.response !== undefined ? body.response : row.response,
    aliases: body.aliases !== undefined ? body.aliases : parseAliases(row.aliases),
    cooldown_sec: body.cooldown_sec !== undefined ? body.cooldown_sec : row.cooldown_sec,
    required_role: body.required_role !== undefined ? body.required_role : row.required_role,
    enabled: body.enabled !== undefined ? body.enabled : !!row.enabled,
  };
  const v = parseGlobalCommandInput(merged);
  const dup = db.prepare('SELECT id FROM global_commands WHERE name = ? AND id != ?').get(v.name, row.id);
  if (dup) throw httpError(409, 'دستور سراسری دیگری با این نام وجود دارد');
  const now = Date.now();
  db.prepare(`UPDATE global_commands SET name = ?, response = ?, aliases = ?, enabled = ?, cooldown_sec = ?, required_role = ?, updated_at = ? WHERE id = ?`)
    .run(v.name, v.response, JSON.stringify(v.aliases), v.enabled, v.cooldownSec, v.requiredRole, now, row.id);
  return formatGlobalCommand(db.prepare('SELECT * FROM global_commands WHERE id = ?').get(row.id));
}

function deleteGlobalCommand(id) {
  const r = db.prepare('DELETE FROM global_commands WHERE id = ?').run(Number(id) || 0);
  if (!r.changes) throw httpError(404, 'دستور سراسری پیدا نشد');
  return true;
}

function findActiveGlobalCommand(nameLower) {
  const rows = db.prepare('SELECT * FROM global_commands WHERE enabled = 1 ORDER BY id DESC').all();
  return rows.find((r) => r.name === nameLower || parseAliases(r.aliases).includes(nameLower)) || null;
}

function activeGlobalCommandNames() {
  return db.prepare('SELECT name FROM global_commands WHERE enabled = 1 ORDER BY id DESC').all().map((r) => r.name);
}

// ---------- Help / FAQ & Unanswered Support Questions ----------

function listHelpArticles({ q = '', enabledOnly = false } = {}) {
  ensureSeeded();
  const query = normalize(String(q || '')).toLowerCase();
  const rows = db.prepare(`SELECT * FROM help_articles ${enabledOnly ? 'WHERE enabled = 1' : ''} ORDER BY sort_order ASC, id DESC`).all();
  const items = rows.filter(r => !enabledOnly || !hasAccessClaim([r.title, r.category, r.keywords, r.content].join(' ')))
    .map(r => ({
      ...r, enabled: !!r.enabled,
      ...(enabledOnly && {
        title: publicCopy(r.title), category: publicCopy(r.category),
        keywords: publicCopy(r.keywords), content: publicCopy(r.content),
      }),
    }));
  if (!query) return items;
  return items.filter((a) => normalize(`${a.title} ${a.keywords} ${a.content} ${a.category}`).toLowerCase().includes(query));
}

function createHelpArticle(body = {}) {
  const title = String(body.title || '').trim().slice(0, 140);
  const category = String(body.category || 'عمومی').trim().slice(0, 60) || 'عمومی';
  const keywords = String(body.keywords || '').trim().slice(0, 300);
  const content = String(body.content || '').trim().slice(0, 2000);
  const enabled = body.enabled !== false ? 1 : 0;
  const sortOrder = Number.isInteger(Number(body.sort_order)) ? Number(body.sort_order) : 10;
  if (!title || !content) throw httpError(400, 'عنوان و متن راهنما نمی‌تواند خالی باشد');
  const now = Date.now();
  const info = db.prepare('INSERT INTO help_articles (title, category, keywords, content, enabled, sort_order, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(title, category, keywords, content, enabled, sortOrder, now);
  return { ...db.prepare('SELECT * FROM help_articles WHERE id = ?').get(info.lastInsertRowid), enabled: !!enabled };
}

function updateHelpArticle(id, body = {}) {
  const row = db.prepare('SELECT * FROM help_articles WHERE id = ?').get(Number(id) || 0);
  if (!row) throw httpError(404, 'مقاله راهنما پیدا نشد');
  const title = body.title !== undefined ? String(body.title || '').trim().slice(0, 140) : row.title;
  const category = body.category !== undefined ? String(body.category || '').trim().slice(0, 60) : row.category;
  const keywords = body.keywords !== undefined ? String(body.keywords || '').trim().slice(0, 300) : row.keywords;
  const content = body.content !== undefined ? String(body.content || '').trim().slice(0, 2000) : row.content;
  const enabled = body.enabled !== undefined ? (body.enabled ? 1 : 0) : row.enabled;
  if (!title || !content) throw httpError(400, 'عنوان و متن راهنما نمی‌تواند خالی باشد');
  const now = Date.now();
  db.prepare('UPDATE help_articles SET title = ?, category = ?, keywords = ?, content = ?, enabled = ?, updated_at = ? WHERE id = ?')
    .run(title, category || 'عمومی', keywords, content, enabled, now, row.id);
  return { ...db.prepare('SELECT * FROM help_articles WHERE id = ?').get(row.id), enabled: !!enabled };
}

function deleteHelpArticle(id) {
  const r = db.prepare('DELETE FROM help_articles WHERE id = ?').run(Number(id) || 0);
  if (!r.changes) throw httpError(404, 'مقاله راهنما پیدا نشد');
  return true;
}

const FAQ_STOPWORDS = new Set([
  'چطور', 'چگونه', 'چرا', 'چیست', 'کدام', 'آیا', 'است', 'هست', 'نیست', 'شود', 'میشود',
  'کنم', 'کنی', 'کند', 'کنیم', 'دارم', 'دارد', 'دارند', 'برای', 'بدون', 'درباره', 'این', 'آن',
  'را', 'به', 'در', 'از', 'با', 'تا', 'که', 'یا', 'یک', 'هم', 'من', 'تو', 'شما', 'خود', 'تنظیم',
]);

function searchHelpArticles(rawQuestion, { channelId = null, askerName = 'کاربر', source = 'support' } = {}) {
  ensureSeeded();
  const question = String(rawQuestion || '').trim().slice(0, 500);
  if (!question) throw httpError(400, 'سوال خالی است');
  const tokens = [...new Set(
    normalize(question)
      .toLowerCase()
      .split(/[\s،.؟?!,/\\-]+/)
      .filter((t) => t.length >= 2 && !FAQ_STOPWORDS.has(t)),
  )];
  const articles = listHelpArticles({ enabledOnly: true });
  let best = null;
  let bestScore = 0;

  for (const art of articles) {
    const hayTitle = normalize(art.title).toLowerCase();
    const hayKeys = normalize(art.keywords).toLowerCase();
    const hayBody = normalize(art.content).toLowerCase();
    let score = 0;
    for (const tok of tokens) {
      if (hayTitle.includes(tok)) score += 3;
      if (hayKeys.includes(tok)) score += 3;
      if (hayBody.includes(tok)) score += 1;
    }
    if (score > bestScore) {
      bestScore = score;
      best = art;
    }
  }

  if (best && bestScore >= 4) {
    return { answered: true, article: best, question_id: null };
  }

  const now = Date.now();
  const info = db.prepare('INSERT INTO support_questions (channel_id, asker_name, source, question, status, created_at) VALUES (?, ?, ?, ?, \'open\', ?)')
    .run(channelId || null, String(askerName || 'کاربر').slice(0, 60), String(source || 'support').slice(0, 30), question, now);
  return {
    answered: false,
    article: null,
    question_id: Number(info.lastInsertRowid),
    message: 'پاسخ دقیقی در راهنما پیدا نشد؛ سوال شما برای بررسی مالک ثبت شد.',
  };
}

function listSupportQuestions({ status = '', page = 1, limit = 15 } = {}) {
  const safeLimit = Math.min(Math.max(1, Number(limit) || 15), 100);
  const safePage = Math.max(1, Number(page) || 1);
  const st = ['open', 'answered', 'dismissed'].includes(status) ? status : '';
  const total = st
    ? db.prepare('SELECT COUNT(*) AS n FROM support_questions WHERE status = ?').get(st).n
    : db.prepare('SELECT COUNT(*) AS n FROM support_questions').get().n;
  const pages = Math.max(1, Math.ceil(total / safeLimit));
  const curPage = Math.min(safePage, pages);
  const offset = (curPage - 1) * safeLimit;
  const items = st
    ? db.prepare('SELECT * FROM support_questions WHERE status = ? ORDER BY CASE status WHEN \'open\' THEN 0 ELSE 1 END, id DESC LIMIT ? OFFSET ?').all(st, safeLimit, offset)
    : db.prepare('SELECT * FROM support_questions ORDER BY CASE status WHEN \'open\' THEN 0 ELSE 1 END, id DESC LIMIT ? OFFSET ?').all(safeLimit, offset);
  return { items, total, page: curPage, limit: safeLimit, pages };
}

function answerSupportQuestion(id, { answer, publishToFaq = false, faqTitle = '', faqCategory = 'سوالات متداول' } = {}) {
  const row = db.prepare('SELECT * FROM support_questions WHERE id = ?').get(Number(id) || 0);
  if (!row) throw httpError(404, 'سوال پیدا نشد');
  const cleanAnswer = String(answer || '').trim().slice(0, 2000);
  if (!cleanAnswer) throw httpError(400, 'متن پاسخ نمی‌تواند خالی باشد');
  let articleId = row.article_id || null;
  if (publishToFaq && row.source === 'account-ticket') throw httpError(400, 'تیکت شخصی قابل انتشار نیست.');
  if (publishToFaq) {
    const art = createHelpArticle({
      title: String(faqTitle || row.question).trim().slice(0, 140),
      category: faqCategory,
      keywords: row.question.slice(0, 150),
      content: cleanAnswer,
      enabled: true,
    });
    articleId = art.id;
  }
  const now = Date.now();
  db.prepare('UPDATE support_questions SET status = \'answered\', admin_answer = ?, article_id = ?, answered_at = ? WHERE id = ?')
    .run(cleanAnswer, articleId, now, row.id);
  return db.prepare('SELECT * FROM support_questions WHERE id = ?').get(row.id);
}

function dismissSupportQuestion(id) {
  const r = db.prepare('UPDATE support_questions SET status = \'dismissed\', answered_at = ? WHERE id = ?').run(Date.now(), Number(id) || 0);
  if (!r.changes) throw httpError(404, 'سوال پیدا نشد');
  return db.prepare('SELECT * FROM support_questions WHERE id = ?').get(Number(id));
}

function deleteSupportQuestion(id) {
  const r = db.prepare('DELETE FROM support_questions WHERE id = ?').run(Number(id) || 0);
  if (!r.changes) throw httpError(404, 'سوال پیدا نشد');
  return true;
}

module.exports = {
  dayKey,
  dayStart,
  DEFAULT_FLAGS,
  DEFAULT_PLANS,
  ensureSeeded,
  maskSecret,
  recordAudit,
  listAudit,
  recordApiMetric,
  getApiMetrics,
  listFlags,
  DEFAULT_ANNOUNCEMENT,
  getSiteAnnouncement,
  setSiteAnnouncement,
  isFlagEnabled,
  disabledFlagKeys,
  setFlag,
  listPlans,
  getPlan,
  updatePlan,
  listGlobalCommands,
  createGlobalCommand,
  updateGlobalCommand,
  deleteGlobalCommand,
  findActiveGlobalCommand,
  activeGlobalCommandNames,
  listHelpArticles,
  createHelpArticle,
  updateHelpArticle,
  deleteHelpArticle,
  searchHelpArticles,
  listSupportQuestions,
  answerSupportQuestion,
  dismissSupportQuestion,
  deleteSupportQuestion,
};
