const crypto = require('crypto');
const config = require('./config');
const db = require('./db');
const realtime = require('./realtime');
const bot = require('./bot');
const { isFeatureEnabled, getSettings: getChannelSettings } = require('./channels');
const { log } = require('./log');
const { httpError } = require('./errors');
const { createDonofaWs } = require('./donofa-ws');

const D = config.donofa;
// Fallback polling: while the live socket is down the REST API is polled
// once a minute. Even with a healthy socket a slow reconciliation poll runs
// every ~5 minutes, so a silently-dead socket can never freeze the list.
const FALLBACK_MS = 60e3;
const RECONCILE_MS = 5 * 60e3;
const BACKFILL_MS = 24 * 3600e3;
const GOAL_STALE_MS = 10 * 60e3;
const PUBLIC_TTL_MS = 5 * 60e3;
const PUBLIC_LABEL = 'از صفحه عمومی دونوفا — برای لیست کامل کلید دونوفا رو ثبت کن';
// The server runs in FRA: api.donofa.com answers first there; api.donofa.ir
// is the fallback on connection failure AND on HTTP 403/404/429/5xx (one
// host can refuse or lack the goal while the other answers fine). An
// explicit DONOFA_API_BASE env override wins over both.
const API_HOSTS = process.env.DONOFA_API_BASE
  ? [String(process.env.DONOFA_API_BASE).replace(/\/$/, '')]
  : ['https://api.donofa.com', 'https://api.donofa.ir'];
const PUBLIC_BASE = String(process.env.DONOFA_PUBLIC_BASE || 'https://donofa.ir').replace(/\/$/, '');
// Every streamer uses only their own Donofa key. Each channel has its own socket, goal and top list.
const state = new Map();
// Public-page fallback cache (no-key channels only). Never ingested into
// the donations table — it is a labeled, separate, read-only source.
const publicCache = new Map();

const stateOf = (channelId) => {
  let s = state.get(channelId);
  if (!s) {
    s = {
      goal: null,
      goalAt: 0,
      top: null,
      topAt: 0,
      ownerName: null,
      lastSyncAt: 0,
      // Per-path errors: a success on one path must never mask a failure
      // on another (goal vs list vs top vs socket).
      errors: { goal: null, list: null, top: null, ws: null },
      lastReconcileAt: Date.now(),
      goalRefreshTimer: null,
    };
    state.set(channelId, s);
  }
  return s;
};

function keyOf(channelId) {
  return db.prepare('SELECT api_key FROM donofa_keys WHERE channel_id = ?').get(channelId)?.api_key || '';
}

const hasKey = (channelId) => !!keyOf(channelId);

// The streamer enters only the bare Donofa key; the server adds the `Api `
// prefix itself when sending the Authorization header. A pasted `Api `
// prefix (any casing) and surrounding whitespace are stripped first, so the
// header is always exactly `Authorization: Api <bare-key>` — never `Api Api`.
function normalizeKey(raw) {
  return String(raw || '').trim().replace(/^api\s+/i, '').trim();
}
const authHeader = (apiKey) => `Api ${normalizeKey(apiKey)}`;

const errText = (e, fallback) => String(e?.message || fallback).slice(0, 180);

// Hosts tried in order. Connection failure, 403, 404, 429 and 5xx all move
// on to the next host; the last answer is returned when every host fails
// the same way. 401 (wrong key) and 2xx are final.
async function fetchWithFallback(apiKey, path) {
  let lastError = null;
  let lastRes = null;
  for (const host of API_HOSTS) {
    try {
      const res = await fetch(`${host}${path}`, {
        headers: { Authorization: authHeader(apiKey) },
        signal: AbortSignal.timeout(10000),
      });
      if (res.ok || res.status === 401) return res;
      lastRes = res;
      if (![403, 404, 429].includes(res.status) && res.status < 500) return res;
    } catch (e) {
      lastError = e;
    }
  }
  if (lastRes) return lastRes;
  throw lastError || new Error('ارتباط با سرور Donofa برقرار نشد');
}

const PLAN_MSG = 'دسترسی API دونوفا برای حساب/پلن شما فعال نیست (403)؛ پلن و دسترسی API را در داشبورد Donofa بررسی کنید';
const BAD_KEY_MSG = 'کلید Donofa معتبر نیست؛ کلید را از داشبورد Donofa خودتان بررسی کنید';

// Checks the key against an endpoint that does not require a goal
// (/donates/last), so a valid key on an account with no goal yet is stored
// with a warning instead of being rejected. 403 is a plan/API-access
// limit, not a wrong key. Returns { ok, warning } — never stores anything.
async function verifyKey(apiKey) {
  const res = await fetchWithFallback(apiKey, '/api/v2/donates/last')
    .catch(() => { throw httpError(502, 'دونوفا در دسترس نیست؛ دوباره تلاش کنید'); });
  if (res.ok) return { ok: true, warning: null };
  if (res.status === 404) {
    return { ok: true, warning: 'کلید معتبر است، ولی هنوز هدفی در Donofa نساخته‌اید؛ برای نمایش هدف، در داشبورد Donofa یک هدف بسازید' };
  }
  if (res.status === 401) throw httpError(400, BAD_KEY_MSG);
  if (res.status === 403) throw httpError(400, PLAN_MSG);
  if (res.status === 429) throw httpError(502, 'دونوفا موقتاً محدودیت نرخ گذاشته؛ چند دقیقه دیگر دوباره تلاش کنید');
  throw httpError(502, `دونوفا در دسترس نیست (خطای ${res.status})؛ دوباره تلاش کنید`);
}

function saveKey(channelId, apiKey) {
  const next = normalizeKey(apiKey);
  const prev = keyOf(channelId);
  const replaced = !!prev && prev !== next;
  db.prepare(`INSERT INTO donofa_keys (channel_id, api_key, updated_at, last_backfill_at) VALUES (?, ?, ?, 0)
    ON CONFLICT(channel_id) DO UPDATE SET api_key = excluded.api_key, updated_at = excluded.updated_at,
      last_backfill_at = CASE WHEN donofa_keys.api_key = excluded.api_key THEN donofa_keys.last_backfill_at ELSE 0 END`)
    .run(channelId, next, Date.now());
  const s = stateOf(channelId);
  if (replaced || !prev) {
    // A new account must never inherit the old account's goal/top/errors,
    // and its socket must subscribe with the new key only.
    s.goal = null;
    s.goalAt = 0;
    s.top = null;
    s.topAt = 0;
    s.ownerName = null;
    s.errors = { goal: null, list: null, top: null, ws: null };
    if (replaced) {
      // Kill the old account's user.<old-key> subscription and resubscribe
      // with the new key. (First save connects via the sync() that follows.)
      wsClient.disconnect(channelId);
      connect(channelId);
    }
  }
}

function deleteKey(channelId) {
  db.prepare('DELETE FROM donofa_keys WHERE channel_id = ?').run(channelId);
  // Deleting the key purges the stored donation rows and goal cache too —
  // the UI confirm text says so explicitly. Nothing stale may linger and
  // later be mistaken for live data.
  db.prepare('DELETE FROM donations WHERE channel_id = ?').run(channelId);
  const s = state.get(channelId);
  if (s) {
    s.goal = null;
    s.goalAt = 0;
    s.top = null;
    s.topAt = 0;
    s.ownerName = null;
    s.errors = { goal: null, list: null, top: null, ws: null };
  }
  wsClient.disconnect(channelId);
  realtime.publish(channelId, 'counters', {});
  realtime.publish(channelId, 'goal', goalFor(channelId));
}

async function call(apiKey, path) {
  const res = await fetchWithFallback(apiKey, path).catch(() => {
    throw httpError(502, 'ارتباط با سرور Donofa برقرار نشد');
  });
  if (res.status === 401) throw httpError(502, BAD_KEY_MSG);
  if (res.status === 403) throw httpError(502, PLAN_MSG);
  if (res.status === 404) throw httpError(502, 'هنوز هدفی در Donofa نساخته‌اید؛ اول در داشبورد Donofa یک هدف بسازید');
  if (res.status === 429) throw httpError(502, 'دونوفا موقتاً محدودیت نرخ گذاشته؛ چند دقیقه دیگر دوباره تلاش کنید');
  if (!res.ok) throw httpError(502, `دونوفا: خطای ${res.status}`);
  return res.json();
}

// ---------- payload hardening ----------

const faDigits = (s) => String(s)
  .replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d))
  .replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));

// Amounts arrive as numbers, "12,500", "۱۲٬۵۰۰" or "12500 تومان".
function parseAmount(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? Math.round(v) : 0;
  if (typeof v !== 'string') return 0;
  const cleaned = faDigits(v).replace(/[,\s٬_]/g, '').replace(/تومان|ریال|IRT|IRR/gi, '');
  const n = Number(cleaned);
  return Number.isFinite(n) ? Math.round(n) : 0;
}

function tehranOffsetMs(atMs) {
  // Offset of Asia/Tehran at an instant, via Intl (no fixed +03:30 guess).
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Tehran', hour12: false,
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
  }).formatToParts(new Date(atMs));
  const p = Object.fromEntries(parts.map((x) => [x.type, Number(x.value)]));
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour % 24, p.minute, p.second);
  return asUtc - Math.floor(atMs / 1000) * 1000;
}

// Donation timestamps: ISO with zone, naive "YYYY-MM-DD HH:mm:ss" (Tehran
// wall time — the server runs in FRA, so Date.parse would shift it), or
// epoch seconds/milliseconds as number or numeric string. Returns ms or
// null when there is no usable date (never a fabricated Date.now() here).
function parseDonationTime(v) {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'number' || /^\d{9,16}$/.test(String(v).trim())) {
    const n = Number(v);
    if (!Number.isFinite(n) || n <= 0) return null;
    if (n >= 1e12) return Math.round(n); // epoch ms
    if (n >= 1e9) return Math.round(n * 1000); // epoch s
    return null;
  }
  const s = String(v).trim();
  const naive = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?$/.exec(s)
    || /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (naive) {
    const [, y, mo, d, h = 0, mi = 0, sec = 0] = naive;
    const wallAsUtc = Date.UTC(+y, +mo - 1, +d, +h, +mi, +sec);
    return wallAsUtc - tehranOffsetMs(wallAsUtc);
  }
  const parsed = Date.parse(s);
  return Number.isFinite(parsed) ? parsed : null;
}

const unwrap = (d) => {
  let cur = d;
  for (let i = 0; i < 3 && cur && typeof cur === 'object' && !Array.isArray(cur); i += 1) {
    const inner = cur.donate || cur.donation || cur.payload
      || (cur.data && typeof cur.data === 'object' && !Array.isArray(cur.data) ? cur.data : null);
    if (!inner || inner === cur) break;
    cur = inner;
  }
  return cur && typeof cur === 'object' ? cur : {};
};

const PAID_STATUSES = new Set(['paid', 'success', 'successful', 'completed', 'complete', 'approved', 'done', 'پرداخت‌شده', 'موفق']);

// One donation in any known shape → normalized row, or null when it must
// not be stored: amount <= 0, unpaid, invisible, or non-Toman currency
// (never summed as Toman).
function normalizeDonation(raw) {
  const d = unwrap(raw);
  const currency = String(d.currency ?? d.currency_code ?? '').trim().toUpperCase();
  if (currency && currency !== 'IRT' && currency !== 'TOMAN') return null;
  const status = d.status ?? d.state ?? d.payment_status;
  if (status !== undefined && status !== null && status !== ''
    && !PAID_STATUSES.has(String(status).trim().toLowerCase())) return null;
  if (d.isVisible === false || d.is_visible === false || d.visible === false) return null;
  const amount = parseAmount(d.amount ?? d.price ?? d.value ?? d.total);
  if (!(amount > 0)) return null;
  const donorRaw = d.donorName ?? d.donor_name ?? d.name
    ?? (typeof d.donor === 'string' ? d.donor : d.donor?.name ?? d.donor?.username)
    ?? d.username ?? d.user?.name ?? d.user?.username ?? d.payer ?? 'ناشناس';
  const donor = String(donorRaw || 'ناشناس').slice(0, 100);
  const message = d.message ?? d.text ?? d.comment;
  const at = parseDonationTime(d.createdAt ?? d.created_at ?? d.paidAt ?? d.paid_at ?? d.date ?? d.time ?? d.timestamp);
  const goalIdRaw = d.goalId ?? d.goal_id ?? (d.goal && typeof d.goal === 'object' ? d.goal.id : d.goal);
  const idRaw = d.id ?? d.uuid ?? d.donate_id ?? d.donation_id ?? d.transaction_id ?? d.ref;
  return {
    donor,
    amount,
    message: message ? String(message).slice(0, 300) : null,
    at,
    goalId: goalIdRaw === undefined || goalIdRaw === null || goalIdRaw === '' ? null : String(goalIdRaw),
    externalId: idRaw === undefined || idRaw === null || idRaw === ''
      // Stable fallback key — same donation re-polled every minute maps to
      // the same row. (No Date.now() in here: that re-inserted forever.)
      ? `h:${crypto.createHash('sha256').update(`${donor}|${amount}|${message || ''}|${at || ''}`).digest('hex')}`
      : String(idRaw),
  };
}

const items = (d) => (Array.isArray(d) ? d
  : Array.isArray(d?.data) ? d.data
    : Array.isArray(d?.donates) ? d.donates
      : Array.isArray(d?.items) ? d.items
        : Array.isArray(d?.data?.items) ? d.data.items
          : Array.isArray(d?.data?.donates) ? d.data.donates : []);

function pageInfo(d, page, count, firstPageSize) {
  const meta = d?.meta || d?.pagination || d?.data?.meta || d?.data?.pagination || {};
  const lastPage = Number(meta.last_page ?? meta.lastPage ?? meta.total_pages ?? meta.totalPages ?? d?.last_page ?? d?.total_pages) || 0;
  if (lastPage) return page < lastPage;
  if (meta.next_page_url || d?.next_page_url || d?.next) return true;
  if (count === 0) return false;
  // No pagination metadata: a full page suggests another; a short page ends it.
  return firstPageSize > 0 && count >= firstPageSize;
}

// The live v2 shape is `{ goal: { title, total, progress, ... } }`; other
// shapes use target/amount + current/collected, and the public page uses
// targetAmount/currentAmount. All are accepted. `present` tells whether
// the payload actually carried goal numbers — an empty/partial payload
// must never overwrite a good cached goal with 0/0.
function normGoal(d) {
  const g = d?.goal && !Array.isArray(d.goal) ? d.goal
    : d?.data && !Array.isArray(d.data) ? d.data : d || {};
  const ownerName = g.user?.name || g.user?.username || g.channel || g.owner || g.account || null;
  const targetRaw = g.total ?? g.target ?? g.targetAmount ?? g.amount;
  const currentRaw = g.progress ?? g.current ?? g.currentAmount ?? g.collected ?? g.raised;
  return {
    id: g.id === undefined || g.id === null ? null : String(g.id),
    title: String(g.title ?? g.name ?? 'هدف دونیت'),
    hasTitle: !!(g.title ?? g.name),
    target: parseAmount(targetRaw),
    current: parseAmount(currentRaw),
    present: targetRaw !== undefined || currentRaw !== undefined,
    ownerName: ownerName ? String(ownerName) : null,
  };
}

function applyGoal(channelId, ng) {
  const s = stateOf(channelId);
  if (!ng.present) {
    s.errors.goal = 'پاسخ هدف دونوفا ناقص بود؛ هدف قبلی نگه داشته شد';
    return false;
  }
  if (s.goal && s.goal.target > 0 && ng.target === 0 && ng.current === 0 && !ng.hasTitle) {
    s.errors.goal = 'پاسخ هدف دونوفا خالی بود؛ هدف قبلی نگه داشته شد';
    return false;
  }
  if (ng.ownerName) s.ownerName = ng.ownerName;
  s.goal = { id: ng.id, title: ng.title, target: ng.target, current: ng.current };
  s.goalAt = Date.now();
  s.lastSyncAt = Math.max(s.lastSyncAt, s.goalAt);
  s.errors.goal = null;
  realtime.publish(channelId, 'goal', goalFor(channelId));
  return true;
}

async function refreshGoal(channelId) {
  const apiKey = keyOf(channelId);
  if (!apiKey) return;
  const s = stateOf(channelId);
  try {
    applyGoal(channelId, normGoal(await call(apiKey, '/api/v2/goals/default')));
  } catch (e) {
    s.errors.goal = errText(e, 'خطا در همگام‌سازی دونوفا');
    log('warn', 'donofa', e.message, channelId);
  }
}

// Coalesce the refreshGoal burst: a backfill/poll ingesting many rows asks
// for one goal refresh, not one per row.
function scheduleGoalRefresh(channelId) {
  const s = stateOf(channelId);
  if (s.goalRefreshTimer) return;
  s.goalRefreshTimer = setTimeout(() => {
    s.goalRefreshTimer = null;
    refreshGoal(channelId).catch((e) => log('warn', 'donofa', e.message, channelId));
  }, 2000);
  if (typeof s.goalRefreshTimer.unref === 'function') s.goalRefreshTimer.unref();
}

async function top(channelId) {
  const apiKey = keyOf(channelId);
  if (!apiKey) return [];
  const s = stateOf(channelId);
  if (s.top && Date.now() - s.topAt < 60e3) return s.top;
  try {
    s.top = items(await call(apiKey, '/api/v2/donates/top'))
      .map((raw) => {
        const d = unwrap(raw);
        const currency = String(d.currency ?? '').trim().toUpperCase();
        if (currency && currency !== 'IRT' && currency !== 'TOMAN') return null;
        const amount = parseAmount(d.amount ?? d.total ?? d.price);
        if (!(amount > 0)) return null;
        const name = d.donorName ?? d.donor_name ?? d.name
          ?? (typeof d.donor === 'string' ? d.donor : d.donor?.name) ?? d.username ?? 'ناشناس';
        return { name: String(name || 'ناشناس'), amount };
      })
      .filter(Boolean)
      .slice(0, 10);
    s.topAt = Date.now();
    s.lastSyncAt = Math.max(s.lastSyncAt, s.topAt);
    s.errors.top = null;
    return s.top;
  } catch (e) {
    s.errors.top = errText(e, 'خطا در خواندن برترین دونیت‌ها');
    throw e;
  }
}

// A donation is stored once by its Donofa id (or the stable hash fallback);
// a repeat with corrected amount/message updates the row instead of being
// swallowed. Live alerts/thanks fire only for genuinely new rows.
function ingest(channelId, raw, live, opts = {}) {
  const n = normalizeDonation(raw);
  if (!n) return { skipped: true };
  const at = n.at || Date.now();
  const existing = db.prepare('SELECT donor, amount, message, created_at, goal_id FROM donations WHERE channel_id = ? AND external_id = ?')
    .get(channelId, n.externalId);
  db.prepare(`INSERT INTO donations (channel_id, external_id, donor, amount, message, created_at, goal_id)
    VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(channel_id, external_id) DO UPDATE SET
      donor = excluded.donor, amount = excluded.amount, message = excluded.message,
      created_at = CASE WHEN ? THEN excluded.created_at ELSE donations.created_at END,
      goal_id = COALESCE(excluded.goal_id, donations.goal_id)`)
    .run(channelId, n.externalId, n.donor, n.amount, n.message, at, n.goalId, n.at ? 1 : 0);
  const inserted = !existing;
  const changed = inserted || existing.amount !== n.amount || existing.message !== n.message || existing.donor !== n.donor;
  if (!changed) return { duplicate: true };
  const s = stateOf(channelId);
  if (live) {
    s.lastSyncAt = Math.max(s.lastSyncAt, Date.now());
    s.errors.ws = null;
    realtime.publish(channelId, 'donation', { donor: n.donor, amount: n.amount, message: n.message, at, created_at: at });
    if (inserted) {
      // Automatic thanks, only when bot + donofa_thanks are enabled and amount clears threshold.
      const ds = getSettings(channelId);
      const chSettings = getChannelSettings(channelId);
      if (isFeatureEnabled(chSettings, 'donofa_thanks') && ds.thanks_text && n.amount >= ds.min_alert_amount) {
        const text = ds.thanks_text.replaceAll('{donor}', n.donor).replaceAll('{amount}', String(n.amount));
        bot.say(channelId, text).catch((e) => log('warn', 'donofa', `تشکر خودکار: ${e.message}`, channelId));
      }
    }
  }
  if (!opts.defer) {
    realtime.publish(channelId, 'counters', {});
    scheduleGoalRefresh(channelId);
  }
  return { inserted, updated: !inserted };
}

// A goal event off the live socket carries the goal itself: apply it
// straight to the cached goal instead of waiting for the next poll.
function applyGoalEvent(channelId, data, event) {
  const s = stateOf(channelId);
  if (applyGoal(channelId, normGoal(data))) {
    s.lastSyncAt = Math.max(s.lastSyncAt, Date.now());
    s.errors.ws = null;
    if (event === '.goal.completed') realtime.publish(channelId, 'goal_completed', goalFor(channelId));
  }
}

// Live feed: one socket per streamer, built in server/donofa-ws.js.
// `wsClient` is a `let` only so tests can inject a stub socket (see
// _setWsClient below); production always uses the real one.
let wsClient = createDonofaWs({
  wsUrl: D.wsUrl,
  log,
  onDonate: (channelId, data) => {
    try { ingest(channelId, data, true); } catch (e) {
      log('warn', 'donofa', `دونیت نامعتبر: ${e.message}`, channelId);
    }
  },
  onGoal: (channelId, data, event) => {
    try { applyGoalEvent(channelId, data, event); } catch (e) {
      log('warn', 'donofa', `رویداد هدف نامعتبر: ${e.message}`, channelId);
    }
  },
  onTimer: (channelId, data) => {
    realtime.publish(channelId, 'donofa_timer', { ...(typeof data === 'object' && data ? data : { value: data }), received_at: Date.now() });
  },
  onStatus: (channelId, status, error) => {
    const s = stateOf(channelId);
    if (status === 'connected') s.errors.ws = null;
    else if (error) s.errors.ws = String(error).slice(0, 180);
  },
});

function connect(channelId) {
  const apiKey = keyOf(channelId);
  if (!apiKey) return;
  wsClient.connect(channelId, normalizeKey(apiKey));
}

async function pollLast(channelId) {
  const apiKey = keyOf(channelId);
  if (!apiKey) return;
  const s = stateOf(channelId);
  try {
    for (const d of items(await call(apiKey, '/api/v2/donates/last'))) ingest(channelId, d, false);
    s.lastSyncAt = Math.max(s.lastSyncAt, Date.now());
    s.errors.list = null;
  } catch (e) {
    s.errors.list = errText(e, 'خطا در همگام‌سازی دونوفا');
    log('warn', 'donofa', e.message, channelId);
  }
}

// Full-history backfill: page GET /api/v2/donates (array or paginated
// shapes) and ingest deduped, so the stored list/counters stop being a
// subset that can never match the goal. Runs on key save (via sync) and
// daily. An endpoint that ignores ?page is detected by repeated ids.
async function backfill(channelId, { force = false } = {}) {
  const apiKey = keyOf(channelId);
  if (!apiKey) return null;
  const row = db.prepare('SELECT last_backfill_at FROM donofa_keys WHERE channel_id = ?').get(channelId);
  if (!force && row?.last_backfill_at && Date.now() - row.last_backfill_at < BACKFILL_MS) return null;
  const s = stateOf(channelId);
  const seenIds = new Set();
  let pages = 0;
  let inserted = 0;
  let updated = 0;
  let skipped = 0;
  let firstPageSize = 0;
  try {
    for (let page = 1; page <= 100; page += 1) {
      const payload = await call(apiKey, `/api/v2/donates?page=${page}`);
      const list = items(payload);
      pages += 1;
      if (page === 1) firstPageSize = list.length;
      let fresh = 0;
      for (const raw of list) {
        const n = normalizeDonation(raw);
        if (!n) { skipped += 1; continue; }
        if (seenIds.has(n.externalId)) continue;
        seenIds.add(n.externalId);
        fresh += 1;
        const r = ingest(channelId, raw, false, { defer: true });
        if (r.inserted) inserted += 1;
        else if (r.updated) updated += 1;
        else if (r.skipped) skipped += 1;
      }
      if (!list.length || fresh === 0) break;
      if (!pageInfo(payload, page, list.length, firstPageSize)) break;
    }
    db.prepare('UPDATE donofa_keys SET last_backfill_at = ? WHERE channel_id = ?').run(Date.now(), channelId);
    s.lastSyncAt = Math.max(s.lastSyncAt, Date.now());
    s.errors.list = null;
    realtime.publish(channelId, 'counters', {});
    scheduleGoalRefresh(channelId);
    return { pages, seen: seenIds.size, inserted, updated, skipped };
  } catch (e) {
    s.errors.list = errText(e, 'خطا در دریافت تاریخچه دونیت‌ها');
    log('warn', 'donofa', `backfill: ${e.message}`, channelId);
    return null;
  }
}

// ---------- public-page fallback (no key) ----------

function unescapeRsc(html) {
  return String(html || '')
    .replace(/\\u([0-9a-fA-F]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/\\"/g, '"')
    .replace(/\\\//g, '/')
    .replace(/\\n/g, '\n');
}

// Flat {...} object text around an index (donation/goal objects on the
// public page are flat). Returns null when the braces do not line up.
function flatObjectAt(text, idx) {
  const start = text.lastIndexOf('{', idx);
  const end = text.indexOf('}', idx);
  if (start < 0 || end < 0 || end - start > 4000) return null;
  return text.slice(start, end + 1);
}

function fieldOf(objText, name) {
  const m = new RegExp(`"${name}"\\s*:\\s*("(?:[^"\\\\]|\\\\.)*"|-?\\d+(?:\\.\\d+)?|true|false|null)`).exec(objText);
  if (!m) return undefined;
  const raw = m[1];
  if (raw.startsWith('"')) {
    try { return JSON.parse(raw); } catch { return raw.slice(1, -1); }
  }
  if (raw === 'true') return true;
  if (raw === 'false') return false;
  if (raw === 'null') return null;
  return Number(raw);
}

// Parse donofa.ir/<slug>: a Next.js page whose RSC payload embeds goals
// (targetAmount/currentAmount) and the latest donates slice
// ({id,donorName,message,currency,amount,createdAt,status,goalId,
// isVisible}). Only paid, visible, Toman donations are returned. This is
// a latest-slice view, never a full history — callers label it as such.
function parsePublicPage(html) {
  const text = unescapeRsc(html);
  const donations = [];
  const seen = new Set();
  for (const m of text.matchAll(/"donorName"\s*:/g)) {
    const obj = flatObjectAt(text, m.index);
    if (!obj) continue;
    const n = normalizeDonation({
      id: fieldOf(obj, 'id'),
      donorName: fieldOf(obj, 'donorName'),
      message: fieldOf(obj, 'message'),
      currency: fieldOf(obj, 'currency'),
      amount: fieldOf(obj, 'amount'),
      createdAt: fieldOf(obj, 'createdAt'),
      status: fieldOf(obj, 'status'),
      goalId: fieldOf(obj, 'goalId'),
      isVisible: fieldOf(obj, 'isVisible'),
    });
    if (!n || seen.has(n.externalId)) continue;
    seen.add(n.externalId);
    donations.push({
      donor: n.donor, amount: n.amount, message: n.message,
      created_at: n.at || 0, goal_id: n.goalId,
    });
  }
  donations.sort((a, b) => b.created_at - a.created_at);
  const goals = [];
  for (const m of text.matchAll(/"targetAmount"\s*:/g)) {
    const obj = flatObjectAt(text, m.index);
    if (!obj) continue;
    const target = parseAmount(fieldOf(obj, 'targetAmount'));
    const current = parseAmount(fieldOf(obj, 'currentAmount'));
    if (!(target > 0) && !(current > 0)) continue;
    const id = fieldOf(obj, 'id');
    goals.push({
      id: id === undefined || id === null ? null : String(id),
      title: String(fieldOf(obj, 'title') ?? fieldOf(obj, 'name') ?? 'هدف دونیت'),
      target,
      current,
    });
  }
  let goal = null;
  if (goals.length) {
    const referenced = donations.find((d) => d.goal_id)?.goal_id;
    goal = goals.find((g) => referenced && g.id === referenced)
      || goals.find((g) => g.target > 0) || goals[0];
  }
  if (!goal && !donations.length) return null;
  return { goal, donations: donations.slice(0, 20) };
}

// Cached (≥5 min), stale-on-error public data for a no-key channel, or
// null when the slug page does not exist / carries no data. The result is
// display-only and is NEVER written to the donations table.
async function publicDonations(channelId, { force = false } = {}) {
  if (hasKey(channelId)) return null;
  const ch = db.prepare('SELECT slug FROM channels WHERE id = ?').get(channelId);
  const slug = String(ch?.slug || '').trim().toLowerCase();
  if (!/^[a-z0-9_-]+$/.test(slug)) return null;
  const cached = publicCache.get(channelId);
  if (!force && cached && Date.now() - cached.at < PUBLIC_TTL_MS) {
    return cached.data ? { ...cached.data, stale: false } : null;
  }
  if (cached?.inflight) return cached.inflight;
  const inflight = (async () => {
    try {
      const res = await fetch(`${PUBLIC_BASE}/${encodeURIComponent(slug)}`, {
        headers: { Accept: 'text/html', 'User-Agent': 'PatoghBot/1.0 (donation goal display)' },
        signal: AbortSignal.timeout(6000),
      });
      if (!res.ok) throw new Error(`public page ${res.status}`);
      const parsed = parsePublicPage(await res.text());
      const data = parsed ? {
        source: 'public',
        label: PUBLIC_LABEL,
        goal: parsed.goal ? { ...parsed.goal, source: 'public' } : null,
        donations: parsed.donations,
        fetched_at: Date.now(),
      } : null;
      publicCache.set(channelId, { at: Date.now(), data });
      return data ? { ...data, stale: false } : null;
    } catch (e) {
      // Stale-on-error: keep showing the last good public snapshot, marked.
      if (cached?.data) {
        publicCache.set(channelId, { at: Date.now(), data: cached.data });
        return { ...cached.data, stale: true };
      }
      publicCache.set(channelId, { at: Date.now(), data: null });
      log('warn', 'donofa', `صفحه عمومی دونوفا: ${e.message}`, channelId);
      return null;
    }
  })();
  publicCache.set(channelId, { at: cached?.at || 0, data: cached?.data || null, inflight });
  try { return await inflight; } finally {
    const cur = publicCache.get(channelId);
    if (cur?.inflight === inflight) delete cur.inflight;
  }
}

const publicCached = (channelId) => {
  const cached = publicCache.get(channelId);
  if (!cached?.data) return null;
  return { ...cached.data, stale: Date.now() - cached.at >= PUBLIC_TTL_MS };
};

// Whose Donofa account this goal belongs to. The v2 goal payload carries no
// account/channel name, so when the API does not name the account the label
// falls back to the streamer's channel name plus the fact that it comes
// from their own key — never another streamer's key.
function ownerLabel(channelId) {
  const s = stateOf(channelId);
  if (s.ownerName) return s.ownerName;
  const row = db.prepare('SELECT slug, username FROM channels WHERE id = ?').get(channelId);
  const name = row?.username || row?.slug || `channel-${channelId}`;
  return hasKey(channelId) ? `${name} — کلید دونوفای خودش` : `${name} — کلید دونوفا ثبت نشده`;
}

function goalFor(channelId) {
  const s = stateOf(channelId);
  const configured = hasKey(channelId);
  const local = db.prepare('SELECT COUNT(*) AS n, COALESCE(SUM(amount), 0) AS s FROM donations WHERE channel_id = ?').get(channelId);
  let goal;
  if (configured && s.goal) {
    goal = {
      ...s.goal, source: 'donofa', fetched_at: s.goalAt,
      stale: !s.goalAt || Date.now() - s.goalAt > GOAL_STALE_MS || !!s.errors.goal,
    };
  } else if (!configured && publicCached(channelId)?.goal) {
    const pub = publicCached(channelId);
    goal = { ...pub.goal, source: 'public', fetched_at: pub.fetched_at, stale: pub.stale };
  } else if (configured) {
    // Key saved but the goal has not been fetched yet — say so, do not
    // present the local sum as the Donofa goal.
    goal = { title: 'هدف دونیت', target: 0, current: local.s, source: 'donofa_pending', fetched_at: 0, stale: true };
  } else {
    goal = { title: 'هدف دونیت', target: 0, current: local.s, source: 'unconfigured', fetched_at: 0, stale: false };
  }
  goal.configured = configured;
  goal.owner_label = ownerLabel(channelId);
  goal.donations_count_local = local.n;
  goal.donations_total_local = local.s;
  // Goal progress (Donofa) and the stored list have different scopes; when
  // their sums differ the UI must say so instead of looking inconsistent.
  goal.scope_mismatch = goal.source === 'donofa' && local.s !== goal.current;
  // The streamer can override the goal title and target; the raised amount still comes from Donofa/public/local.
  const over = getSettings(channelId);
  if (over.goal_target > 0) {
    return { ...goal, title: over.goal_title || goal.title, target: over.goal_target, custom: true };
  }
  return { ...goal, custom: false };
}

function statusOf(channelId) {
  const configured = hasKey(channelId);
  const s = stateOf(channelId);
  const pub = configured ? null : publicCached(channelId);
  const base = {
    configured,
    last_sync_at: configured ? (s.lastSyncAt || 0) : 0,
    errors: { ...s.errors },
    error: s.errors.goal || s.errors.list || s.errors.top || s.errors.ws || null,
    goal_fetched_at: s.goalAt || 0,
    goal_stale: configured ? (!s.goalAt || Date.now() - s.goalAt > GOAL_STALE_MS || !!s.errors.goal) : false,
    last_backfill_at: configured
      ? (db.prepare('SELECT last_backfill_at FROM donofa_keys WHERE channel_id = ?').get(channelId)?.last_backfill_at || 0)
      : 0,
    public: pub ? { available: true, fetched_at: pub.fetched_at, stale: pub.stale, label: PUBLIC_LABEL } : null,
  };
  if (!configured) return { ...base, status: 'unconfigured', ws_status: 'disconnected', error: null, errors: { goal: null, list: null, top: null, ws: null } };
  const wsStatus = wsClient.status(channelId);
  const apiOk = s.lastSyncAt > 0 && !s.errors.goal && !s.errors.list;
  let status = 'reconnecting';
  if (wsStatus === 'connected' || apiOk) status = 'connected';
  else if ((s.errors.goal || s.errors.list) && wsStatus !== 'connecting') status = 'disconnected';
  return { ...base, status, ws_status: wsStatus };
}

function getSettings(channelId) {
  const row = db.prepare('SELECT * FROM donation_settings WHERE channel_id = ?').get(channelId);
  return {
    goal_title: row?.goal_title || null,
    goal_target: row?.goal_target || 0,
    thanks_text: row?.thanks_text || '',
    min_alert_amount: row?.min_alert_amount || 0,
  };
}

function saveSettings(channelId, patch) {
  const cur = getSettings(channelId);
  const next = {
    goal_title: patch.goal_title !== undefined ? patch.goal_title : cur.goal_title,
    goal_target: patch.goal_target !== undefined ? patch.goal_target : cur.goal_target,
    thanks_text: patch.thanks_text !== undefined ? patch.thanks_text : cur.thanks_text,
    min_alert_amount: patch.min_alert_amount !== undefined ? patch.min_alert_amount : cur.min_alert_amount,
  };
  db.prepare(`INSERT INTO donation_settings (channel_id, goal_title, goal_target, thanks_text, min_alert_amount, updated_at)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(channel_id) DO UPDATE SET goal_title = excluded.goal_title, goal_target = excluded.goal_target,
      thanks_text = excluded.thanks_text, min_alert_amount = excluded.min_alert_amount, updated_at = excluded.updated_at`)
    .run(channelId, next.goal_title, next.goal_target, next.thanks_text, next.min_alert_amount, Date.now());
  return next;
}

// Brings one streamer's feed up to date now: the socket, the goal, the
// last donations, and the full-history backfill when it is due (key save
// resets the backfill clock, so a fresh/replaced key backfills at once).
async function sync(channelId, opts = {}) {
  if (!hasKey(channelId)) return;
  connect(channelId);
  await refreshGoal(channelId);
  await pollLast(channelId);
  await backfill(channelId, { force: !!opts.forceBackfill });
  stateOf(channelId).lastReconcileAt = Date.now();
}

// Tick (every minute): channels whose socket is down get REST polling;
// channels with a live socket get the slow ~5-minute reconciliation poll
// (goal + last + daily backfill check) instead of nothing at all.
function fallbackTick() {
  for (const { channel_id: id } of db.prepare('SELECT channel_id FROM donofa_keys').all()) {
    connect(id);
    const s = stateOf(id);
    if (wsClient.isConnected(id) && Date.now() - s.lastReconcileAt < RECONCILE_MS) continue;
    s.lastReconcileAt = Date.now();
    (async () => {
      await refreshGoal(id);
      await pollLast(id);
      await backfill(id);
    })().catch((e) => log('warn', 'donofa', e.message, id));
  }
}

function start() {
  fallbackTick();
  setInterval(fallbackTick, FALLBACK_MS).unref();
}

// Test-only: swap the live socket client for a stub so tests can drive
// connect/isConnected without network. Production never calls this.
function _setWsClient(client) { wsClient = client; }
function _clearPublicCache() { publicCache.clear(); }

module.exports = {
  start, sync, goalFor, top, saveKey, deleteKey, hasKey, verifyKey, ingest,
  getSettings, saveSettings, statusOf, normalizeKey, backfill, publicDonations,
  parsePublicPage, normalizeDonation, parseAmount, parseDonationTime,
  PUBLIC_LABEL, _setWsClient, _clearPublicCache,
};
