const crypto = require('crypto');
const config = require('./config');
const db = require('./db');
const realtime = require('./realtime');
const { log } = require('./log');
const { httpError } = require('./errors');
const { createDonofaWs } = require('./donofa-ws');
const secrets = require('./secrets');

const D = config.donofa;
// Fallback polling: while the live socket is down the REST API is polled
// every 20s (batch 18: was 60s — a dead socket meant donations could sit
// unseen for a minute). Even with a healthy socket a reconciliation poll
// runs every ~2 minutes, so a silently-dead socket can never freeze the list.
const FALLBACK_MS = 20e3;
const RECONCILE_MS = 2 * 60e3;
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
  // Batch 10: the Donofa key is sealed at rest with ENCRYPTION_KEY, same as
  // Kick tokens (legacy plaintext rows pass through secrets.open unchanged
  // and are sealed on next save).
  const raw = db.prepare('SELECT api_key FROM donofa_keys WHERE channel_id = ?').get(channelId)?.api_key || '';
  try { return secrets.open(raw); } catch { return ''; }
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
  // Compare in JS: sealed values differ per save (random IV), so the SQL
  // equality check that preserved last_backfill_at no longer works.
  const keepBackfill = !!prev && prev === next;
  db.prepare(`INSERT INTO donofa_keys (channel_id, api_key, updated_at, last_backfill_at) VALUES (?, ?, ?, 0)
    ON CONFLICT(channel_id) DO UPDATE SET api_key = excluded.api_key, updated_at = excluded.updated_at,
      last_backfill_at = CASE WHEN ? THEN donofa_keys.last_backfill_at ELSE 0 END`)
    .run(channelId, secrets.seal(next), Date.now(), keepBackfill ? 1 : 0);
  // Single source of truth: with a key, only key sync feeds the list —
  // drop any cached public-page slice so it can never linger beside it.
  publicCache.delete(channelId);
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
  publicCache.delete(channelId);
  db.prepare('DELETE FROM donofa_keys WHERE channel_id = ?').run(channelId);
  // Deleting the key purges the stored donation rows and goal cache too —
  // the UI confirm text says so explicitly. Nothing stale may linger and
  // later be mistaken for live data.
  db.prepare("DELETE FROM donations WHERE channel_id = ? AND source = 'donofa'").run(channelId);
  try { db.prepare('DELETE FROM donation_aliases WHERE channel_id = ?').run(channelId); } catch { /* pre-batch19 db */ }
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
// not be stored: amount <= 0, unpaid, invisible, or an unknown foreign
// currency (never summed as Toman). A known foreign currency (USD, EUR…)
// is preserved with its decimal original amount; ingest() converts it to
// the Toman equivalent at the fresh rate and stores both, so it appears
// in the donations list like a manual foreign receipt.
function normalizeDonation(raw) {
  const d = unwrap(raw);
  const fx = require('./foreign');
  const currency = fx.currencyOf(d.currency ?? d.currency_code);
  if (currency === undefined) return null;
  const status = d.status ?? d.state ?? d.payment_status;
  if (status !== undefined && status !== null && status !== ''
    && !PAID_STATUSES.has(String(status).trim().toLowerCase())) return null;
  if (d.isVisible === false || d.is_visible === false || d.visible === false) return null;
  const rawAmount = d.amount ?? d.price ?? d.value ?? d.total;
  const original_amount = currency ? fx.originalAmount(rawAmount) : null;
  if (currency && !original_amount) return null;
  // amount is the Toman figure; for foreign rows it is filled in by
  // ingest() after conversion (0 here means "not converted yet").
  const amount = currency ? 0 : parseAmount(rawAmount);
  if (!currency && !(amount > 0)) return null;
  const donorRaw = d.donorName ?? d.donor_name ?? d.name
    ?? (typeof d.donor === 'string' ? d.donor : d.donor?.name ?? d.donor?.username)
    ?? d.username ?? d.user?.name ?? d.user?.username ?? d.payer ?? d.payer_name ?? 'ناشناس';
  const donor = String(donorRaw || 'ناشناس').slice(0, 100);
  const message = d.message ?? d.text ?? d.comment ?? d.description ?? d.note ?? d.body;
  const at = parseDonationTime(d.createdAt ?? d.created_at ?? d.paidAt ?? d.paid_at
    ?? d.donatedAt ?? d.donated_at ?? d.date ?? d.time ?? d.timestamp ?? d.datetime ?? d.created);
  const goalIdRaw = d.goalId ?? d.goal_id ?? (d.goal && typeof d.goal === 'object' ? d.goal.id : d.goal);
  const idRaw = d.id ?? d.uuid ?? d.donate_id ?? d.donateId ?? d.donation_id ?? d.transaction_id ?? d.ref;
  const hasRealId = !(idRaw === undefined || idRaw === null || idRaw === '');
  return {
    donor,
    amount,
    currency: currency || null,
    original_amount,
    message: message ? String(message).slice(0, 300) : null,
    at,
    goalId: goalIdRaw === undefined || goalIdRaw === null || goalIdRaw === '' ? null : String(goalIdRaw),
    hasRealId,
    externalId: !hasRealId
      // Stable fallback key — same donation re-polled every minute maps to
      // the same row. (No Date.now() in here: that re-inserted forever.)
      // NOTE: this hash differs from the real Donofa id, and from the hash
      // of the same donation seen with its message/time — ingest() therefore
      // fuzzy-matches id-less rows instead of trusting this key alone.
      ? `h:${crypto.createHash('sha256').update(`${donor}|${currency ? `${original_amount} ${currency}` : amount}|${message || ''}|${at || ''}`).digest('hex')}`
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
    const fx = require('./foreign');
    const entries = [];
    for (const raw of items(await call(apiKey, '/api/v2/donates/top'))) {
      const d = unwrap(raw);
      const currency = fx.currencyOf(d.currency ?? d.currency_code);
      if (currency === undefined) continue;
      const name = d.donorName ?? d.donor_name ?? d.name
        ?? (typeof d.donor === 'string' ? d.donor : d.donor?.name) ?? d.username ?? 'ناشناس';
      if (currency) {
        // Foreign total: show the Toman equivalent, never the raw figure.
        const original = fx.originalAmount(d.amount ?? d.total ?? d.price);
        if (!original) continue;
        try {
          const q = await fx.quote(currency, original);
          entries.push({ name: String(name || 'ناشناس'), amount: q.amount, currency, original_amount: original });
        } catch { /* no fresh rate: omit rather than show a wrong sum */ }
        continue;
      }
      const amount = parseAmount(d.amount ?? d.total ?? d.price);
      if (amount > 0) entries.push({ name: String(name || 'ناشناس'), amount });
    }
    s.top = entries.slice(0, 10);
    s.topAt = Date.now();
    s.lastSyncAt = Math.max(s.lastSyncAt, s.topAt);
    s.errors.top = null;
    return s.top;
  } catch (e) {
    s.errors.top = errText(e, 'خطا در خواندن برترین دونیت‌ها');
    throw e;
  }
}

// ---------- cross-path dedupe ----------
// The same donation reaches us through several paths (WS, /donates/last
// poll, /donates backfill) and the payload shapes differ: one path may
// carry the real Donofa id + true time + message while another carries
// none of those. Keying rows only by external_id then stored the same
// donation twice — once stamped with the fetch/connect time and no
// message (the 2026-12-11 live bug: a reversed block of «۳ ساعت پیش»
// duplicates above the true rows). So ingest fuzzy-matches whenever at
// least one side lacks a real id; two different REAL ids are always two
// donations (genuine repeats by the same donor for the same amount
// survive).
// Batch 19: donor identity must survive invisible differences between
// payload copies — Arabic ي/ك vs Persian ی/ک, ZWNJ, diacritics, double
// spaces — or the same donor never matches itself across paths.
const donorKey = (v) => String(v || '').normalize('NFC')
  .replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/ة/g, 'ه')
  .replace(/[\u200c\u200d\u064b-\u0652\u0640]/g, '')
  .trim().replace(/\s+/g, ' ').toLowerCase();
const msgKey = (v) => String(v || '').trim();
const isHashId = (id) => String(id || '').startsWith('h:');
const messageCompatible = (a, b) => !msgKey(a) || !msgKey(b) || msgKey(a) === msgKey(b);
const FUZZY_NEAR_MS = 10 * 60e3;
// Same donor+amount+identical non-empty message within 12h, one side
// id-less: one donation (a naive-vs-UTC parse shift is ~3.5h).
const FUZZY_MSG_MS = 12 * 3600e3;

// Batch 19 exact signature (the screenshot pairs): same donor + amount,
// both true times known and (near-)identical, exactly one side carrying
// the message. Two Donofa paths stamp the same donation with two
// different id strings, so this signature merges even when both ids are
// "real" — a genuine repeat in the same second, same amount, one with a
// message and one without, is far rarer than the systematic doubling.
const EXACT_SIG_MS = 10e3;
function exactSignature(aDonor, aAmount, aMessage, aAt, bDonor, bAmount, bMessage, bAt) {
  if (!aAt || !bAt || Math.abs(aAt - bAt) > EXACT_SIG_MS) return false;
  if (donorKey(aDonor) !== donorKey(bDonor) || aAmount !== bAmount) return false;
  return (!!msgKey(aMessage)) !== (!!msgKey(bMessage));
}

function fuzzyCandidate(rows, n, knownAt) {
  const cands = rows.filter((c) => {
    if (c.external_id === n.externalId) return false;
    if (donorKey(c.donor) !== donorKey(n.donor) || c.amount !== n.amount) return false;
    if (!messageCompatible(c.message, n.message)) return false;
    // Both sides carry a real Donofa id and they differ → distinct,
    // unless the exact screenshot signature says otherwise.
    if (n.hasRealId && !isHashId(c.external_id)
      && !exactSignature(c.donor, c.amount, c.message, c.time_known ? c.created_at : 0,
        n.donor, n.amount, n.message, knownAt || 0)) return false;
    const cKnown = c.time_known && c.created_at > 0;
    if (!knownAt || !cKnown) return true; // one side has no true time to disagree
    const dt = Math.abs(c.created_at - knownAt);
    if (dt <= FUZZY_NEAR_MS) return true;
    return dt <= FUZZY_MSG_MS && msgKey(c.message) && msgKey(c.message) === msgKey(n.message);
  });
  // Prefer an exact message match, then a known-time row, then the newest.
  cands.sort((a, b) => {
    const score = (c) => (msgKey(c.message) && msgKey(c.message) === msgKey(n.message) ? 4 : 0)
      + (c.time_known && c.created_at > 0 ? 2 : 0) + (!isHashId(c.external_id) ? 1 : 0);
    return score(b) - score(a) || (b.created_at || 0) - (a.created_at || 0) || b.id - a.id;
  });
  return cands[0] || null;
}

// Richest-row merge: a message is never overwritten by an empty one, a
// true time is never overwritten by fetch time, a real id replaces a
// hash id. Returns the merged field set for the kept row.
function mergeFields(kept, incoming) {
  const message = msgKey(incoming.message).length > msgKey(kept.message).length
    ? incoming.message : kept.message;
  const donor = kept.donor && kept.donor !== 'ناشناس' ? kept.donor : incoming.donor;
  return {
    donor,
    amount: incoming.amount,
    message: message || null,
    created_at: incoming.at || kept.created_at || 0,
    time_known: incoming.at ? 1 : (kept.time_known && kept.created_at > 0 ? 1 : 0),
    goal_id: incoming.goalId || kept.goal_id || null,
    external_id: isHashId(kept.external_id) && incoming.hasRealId ? incoming.externalId : kept.external_id,
  };
}

// A donation is stored once. A source with no timestamp is stored as
// time-unknown (created_at 0, time_known 0) — never stamped with the
// fetch/connect time, which made old donations look brand new and, via
// id-DESC ordering of the equal stamps, reversed. The one exception is
// the live socket: arrival there IS the event time. Live alerts/thanks
// fire only for genuinely new rows, never for a merged duplicate.
// Batch 19: ids of merged-away duplicates stay resolvable forever.
function recordAlias(channelId, externalId, donationId) {
  if (!externalId || !donationId) return;
  try {
    db.prepare(`INSERT INTO donation_aliases (channel_id, external_id, donation_id, created_at)
      VALUES (?, ?, ?, ?) ON CONFLICT(channel_id, external_id)
      DO UPDATE SET donation_id = excluded.donation_id`)
      .run(channelId, String(externalId), donationId, Date.now());
  } catch { /* alias is belt-and-braces; never break ingest */ }
}
function aliasTarget(channelId, externalId) {
  try {
    const a = db.prepare('SELECT donation_id FROM donation_aliases WHERE channel_id = ? AND external_id = ?')
      .get(channelId, String(externalId));
    if (!a) return null;
    return db.prepare('SELECT * FROM donations WHERE channel_id = ? AND id = ?')
      .get(channelId, a.donation_id) || null;
  } catch { return null; }
}

// Foreign-currency Donofa donation: convert at the fresh rate (same
// quote as manual foreign receipts) and store original + Toman
// equivalent + rate, source stays 'donofa'. Async only on this path;
// Toman ingest stays synchronous. When no fresh rate exists nothing is
// stored and the next poll/backfill retries — never summed raw.
async function ingestForeign(channelId, n, live, opts = {}) {
  const knownAt = n.at || (live ? Date.now() : null);
  const exact = db.prepare('SELECT * FROM donations WHERE channel_id = ? AND external_id = ?')
    .get(channelId, n.externalId) || aliasTarget(channelId, n.externalId);
  const sameReceipt = (row) => row.currency === n.currency
    && Number(row.original_amount) === Number(n.original_amount);
  if (exact && sameReceipt(exact)) {
    // Re-poll of a stored receipt: enrich message/time/goal only, the
    // historical rate and Toman equivalent never move.
    const message = msgKey(n.message) ? n.message : exact.message;
    const created = exact.time_known && exact.created_at > 0 ? exact.created_at : (knownAt || 0);
    const changed = message !== exact.message || created !== exact.created_at
      || (n.goalId && n.goalId !== exact.goal_id);
    if (changed) {
      db.prepare('UPDATE donations SET donor = ?, message = ?, created_at = ?, time_known = ?, goal_id = ? WHERE id = ?')
        .run(n.donor, message, created, created ? 1 : 0, n.goalId || exact.goal_id, exact.id);
      if (!opts.defer) realtime.publish(channelId, 'counters', {});
    }
    return changed ? { updated: true, foreign: true } : { duplicate: true, foreign: true };
  }
  if (!exact) {
    // Id-less copy of a stored receipt (same donor/currency/original,
    // compatible message/time, one side hash-keyed): one donation.
    const twin = db.prepare(`SELECT * FROM donations WHERE channel_id = ? AND COALESCE(source,'donofa') = 'donofa'
      AND currency = ?`).all(channelId, n.currency).find((c) =>
      Number(c.original_amount) === Number(n.original_amount)
      && donorKey(c.donor) === donorKey(n.donor) && messageCompatible(c.message, n.message)
      && (isHashId(c.external_id) || !n.hasRealId)
      && (!(c.time_known && c.created_at > 0) || !knownAt
        || Math.abs(c.created_at - knownAt) <= FUZZY_NEAR_MS
        || (Math.abs(c.created_at - knownAt) <= FUZZY_MSG_MS
          && msgKey(c.message) && msgKey(c.message) === msgKey(n.message))));
    if (twin) {
      if (!msgKey(twin.message) && n.message) {
        db.prepare('UPDATE donations SET message = ? WHERE id = ?').run(n.message, twin.id);
      }
      recordAlias(channelId, n.externalId, twin.id);
      return { duplicate: true, foreign: true };
    }
  }
  let q;
  try {
    q = await require('./foreign').quote(n.currency, n.original_amount);
  } catch (e) {
    log('warn', 'donofa', `دونیت ارزی ثبت نشد: ${e.message}`, channelId);
    return { skipped: true, foreign: true, reason: e.message };
  }
  const at = knownAt || 0;
  let donationId;
  if (exact) { // corrected amount/currency under the same Donofa id
    db.prepare(`UPDATE donations SET donor = ?, amount = ?, message = ?, created_at = ?, time_known = ?,
      goal_id = ?, original_amount = ?, currency = ?, rate_toman = ?, rate_at = ?, rate_source = ? WHERE id = ?`)
      .run(n.donor, q.amount, n.message, at || exact.created_at, at || exact.created_at ? 1 : 0,
        n.goalId || exact.goal_id, n.original_amount, n.currency, q.rate_toman, q.rate_at, q.rate_source, exact.id);
    donationId = exact.id;
    if (!opts.defer) { realtime.publish(channelId, 'counters', {}); scheduleGoalRefresh(channelId); }
    return { updated: true, foreign: true, amount: q.amount };
  }
  const insertedRow = db.prepare(`INSERT INTO donations (channel_id, external_id, donor, amount, message,
      created_at, goal_id, time_known, source, original_amount, currency, rate_toman, rate_at, rate_source)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'donofa', ?, ?, ?, ?, ?)
    ON CONFLICT(channel_id, external_id) DO NOTHING`)
    .run(channelId, n.externalId, n.donor, q.amount, n.message, at, n.goalId, at ? 1 : 0,
      n.original_amount, n.currency, q.rate_toman, q.rate_at, q.rate_source);
  if (!insertedRow.changes) return { duplicate: true, foreign: true }; // WS+poll race
  donationId = insertedRow.lastInsertRowid;
  let chatQueued = 0;
  if (live || (opts.poll && knownAt && Math.abs(Date.now() - knownAt) < 120000)) {
    chatQueued = require('./flows/triggers').emit(channelId, 'donation', donationId,
      { provider: 'donofa', name: n.donor, message: n.message, amount: q.amount, approximate: true })?.chatQueued || 0;
  }
  if (live) {
    const s = stateOf(channelId);
    s.lastSyncAt = Math.max(s.lastSyncAt, Date.now());
    s.errors.ws = null;
    const event = { donor: n.donor, amount: q.amount, message: n.message, at, created_at: at,
      time_known: at ? 1 : 0, currency: n.currency, original_amount: n.original_amount,
      rate_toman: q.rate_toman, rate_at: q.rate_at, rate_source: q.rate_source, source: 'donofa' };
    realtime.publish(channelId, 'donation', event);
    require('./telegram').notifyChannel(channelId, event)
      .catch((e) => log('warn', 'telegram', e.message, channelId));
    require('./donation-thanks').maybeThank(channelId,
      { donor: n.donor, amount: q.amount, chatQueued, approximate: true, source: 'donofa' });
    try {
      require('./donation-gif').runForDonation(channelId,
        { donor: n.donor, amount: q.amount, message: n.message, source: 'donofa', externalId: n.externalId });
    } catch (e) { log('warn', 'donofa', `گیف دونیت: ${e.message}`, channelId); }
  }
  if (!opts.defer) {
    realtime.publish(channelId, 'counters', {});
    scheduleGoalRefresh(channelId);
  }
  return { inserted: true, foreign: true, amount: q.amount };
}

function ingest(channelId, raw, live, opts = {}) {
  const n = normalizeDonation(raw);
  if (!n) return { skipped: true };
  if (n.currency) return ingestForeign(channelId, n, live, opts);
  const knownAt = n.at || (live ? Date.now() : null);
  // Donofa ingest only ever matches Donofa rows (never a Reymit twin,
  // never a foreign-currency receipt whose converted sum coincides).
  const rows = db.prepare("SELECT * FROM donations WHERE channel_id = ? AND amount = ? AND COALESCE(source, 'donofa') = 'donofa' AND currency IS NULL")
    .all(channelId, n.amount);
  // Exact id match regardless of amount, so a corrected amount updates
  // the row instead of colliding with the UNIQUE constraint. An alias
  // hit means this id was merged away before — update the kept row.
  const exact = db.prepare('SELECT * FROM donations WHERE channel_id = ? AND external_id = ?')
    .get(channelId, n.externalId) || aliasTarget(channelId, n.externalId);
  const target = exact || fuzzyCandidate(rows, n, knownAt);
  let inserted = false;
  let changed = false;
  let chatQueued = 0;
  let at = knownAt || 0;
  if (target) {
    const merged = mergeFields(target, { ...n, at: knownAt });
    at = merged.created_at;
    changed = merged.donor !== target.donor || merged.amount !== target.amount
      || merged.message !== target.message || merged.created_at !== target.created_at
      || merged.time_known !== target.time_known || merged.external_id !== target.external_id
      || merged.goal_id !== target.goal_id || !!target.currency;
    if (changed) {
      // A Toman correction under a formerly foreign id clears the
      // receipt fields so the list never shows a stale original amount.
      db.prepare(`UPDATE donations SET donor = ?, amount = ?, message = ?, created_at = ?,
        time_known = ?, goal_id = ?, external_id = ?, currency = NULL, original_amount = NULL,
        rate_toman = NULL, rate_at = NULL, rate_source = NULL WHERE id = ?`)
        .run(merged.donor, merged.amount, merged.message, merged.created_at,
          merged.time_known, merged.goal_id, merged.external_id, target.id);
    }
    // Whichever id lost the merge becomes an alias of the kept row, so
    // its path exact-matches next poll instead of re-inserting the pair.
    if (n.externalId !== merged.external_id) recordAlias(channelId, n.externalId, target.id);
    if (target.external_id !== merged.external_id) recordAlias(channelId, target.external_id, target.id);
  } else {
    const donationRow = db.prepare(`INSERT INTO donations (channel_id, external_id, donor, amount, message, created_at, goal_id, time_known)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(channelId, n.externalId, n.donor, n.amount, n.message, knownAt || 0, n.goalId, knownAt ? 1 : 0);
    if (live || opts.poll && knownAt && Math.abs(Date.now()-knownAt)<120000) {
      chatQueued = require('./flows/triggers').emit(channelId,'donation',donationRow.lastInsertRowid,{provider:'donofa',name:n.donor,message:n.message,amount:n.amount})?.chatQueued || 0;
    }
    inserted = true;
    changed = true;
  }
  if (!changed) return { duplicate: true };
  const s = stateOf(channelId);
  if (live) {
    s.lastSyncAt = Math.max(s.lastSyncAt, Date.now());
    s.errors.ws = null;
    realtime.publish(channelId, 'donation', { donor: n.donor, amount: n.amount, message: n.message, at, created_at: at, time_known: at ? 1 : 0 });
    if (inserted) {
      require('./telegram').notifyChannel(channelId, n).catch((e) => log('warn', 'telegram', e.message, channelId));
      // One chat reply only: settings thanks stands down when an
      // automation flow already queued its chat reply for this donation.
      require('./donation-thanks').maybeThank(channelId,
        { donor: n.donor, amount: n.amount, chatQueued, source: 'donofa' });
      // Donation GIF (batch 18): only genuinely new live rows fire the
      // amount-range alert; merged duplicates/backfill never replay.
      try {
        require('./donation-gif').runForDonation(channelId, {
          donor: n.donor, amount: n.amount, message: n.message,
          source: 'donofa', externalId: n.externalId,
        });
      } catch (e) { log('warn', 'donofa', `گیف دونیت: ${e.message}`, channelId); }
    }
  }
  if (!opts.defer) {
    realtime.publish(channelId, 'counters', {});
    scheduleGoalRefresh(channelId);
  }
  return { inserted, updated: !inserted, merged: !!target && !exact };
}

// Batch 19 query-layer belt-and-braces: collapse exact-signature pairs
// in any row list (dashboard list, counters, top donators, widgets) so
// sums can never double-count even before the cleanup migration runs.
// Keeps the richest row (the one with the message), pairs greedily 1:1.
function collapseDonations(rows) {
  const out = [];
  const consumed = new Set();
  const list = Array.isArray(rows) ? rows : [];
  for (let i = 0; i < list.length; i += 1) {
    if (consumed.has(i)) continue;
    const a = list[i];
    // foreign receipts are distinct payments: never collapse them away
    if (a.source === 'foreign' || a.currency) { out.push(a); continue; }
    let keep = a;
    for (let j = i + 1; j < list.length; j += 1) {
      if (consumed.has(j)) continue;
      const b = list[j];
      if (b.source === 'foreign' || b.currency) continue;
      if ((a.source || 'donofa') !== (b.source || 'donofa')) continue;
      if (exactSignature(a.donor, a.amount, a.message, a.time_known === 0 ? 0 : a.created_at,
        b.donor, b.amount, b.message, b.time_known === 0 ? 0 : b.created_at)
        || (keep !== a && exactSignature(keep.donor, keep.amount, keep.message, keep.time_known === 0 ? 0 : keep.created_at,
        b.donor, b.amount, b.message, b.time_known === 0 ? 0 : b.created_at))) {
        consumed.add(j);
        if (!msgKey(keep.message) && msgKey(b.message)) keep = b;
      }
    }
    out.push(keep);
  }
  return out;
}

// Cleanup for rows duplicated before the fuzzy ingest existed. A
// fetch-stamped re-ingest shows up as a tight cluster (many rows stamped
// within seconds at connect) whose members each have a richer
// counterpart (same donor+amount, compatible message) at a far-away
// true time. Those cluster rows merge into their counterparts; plain
// id-less/unknown-time duplicates merge by the same rules as ingest.
// Idempotent; logs how many rows were removed per channel.
function dedupeDonations(onlyChannelId = null) {
  const channelIds = onlyChannelId
    ? [onlyChannelId]
    : db.prepare('SELECT DISTINCT channel_id FROM donations').all().map((r) => r.channel_id);
  const perChannel = {};
  let removedTotal = 0;
  for (const channelId of channelIds) {
    let removed = 0;
    // Fetch-batch suspects are snapshotted once, before any merge: as
    // duplicates are removed the cluster shrinks below the detection
    // threshold and the rest would escape.
    const suspects = new Set();
    {
      const rows = db.prepare("SELECT * FROM donations WHERE channel_id = ? AND source != 'foreign' AND currency IS NULL ORDER BY id").all(channelId);
      const counterpartOf = (row) => rows.filter((c) => c.id !== row.id
        && donorKey(c.donor) === donorKey(row.donor) && c.amount === row.amount
        && messageCompatible(c.message, row.message)
        && (!(c.time_known && c.created_at > 0) || !(row.time_known && row.created_at > 0)
          || Math.abs(c.created_at - row.created_at) > 3600e3));
      // >=4 known-time rows inside 15s, at least 3 of them poorer than a
      // far-away counterpart.
      const timed = rows.filter((r) => r.time_known && r.created_at > 0)
        .sort((a, b) => a.created_at - b.created_at);
      for (let i = 0; i < timed.length; i += 1) {
        const win = timed.filter((r) => r.created_at >= timed[i].created_at
          && r.created_at - timed[i].created_at <= 15e3);
        if (win.length < 4) continue;
        const poor = win.filter((r) => counterpartOf(r).some((c) => msgKey(c.message) && !msgKey(r.message)
          || (!isHashId(c.external_id) && isHashId(r.external_id)) || !msgKey(r.message)));
        if (poor.length >= 3) poor.forEach((r) => suspects.add(r.id));
      }
    }
    for (;;) {
      const rows = db.prepare("SELECT * FROM donations WHERE channel_id = ? AND source != 'foreign' AND currency IS NULL ORDER BY id").all(channelId);
      if (rows.length < 2) break;
      const richness = (r) => (msgKey(r.message) ? 4 : 0) + (!isHashId(r.external_id) ? 2 : 0)
        + (r.time_known && r.created_at > 0 ? 1 : 0) - (suspects.has(r.id) ? 10 : 0);
      let mergedPair = null;
      outer: for (const a of rows) {
        for (const b of rows) {
          if (b.id <= a.id) continue;
          if (donorKey(a.donor) !== donorKey(b.donor) || a.amount !== b.amount) continue;
          if (!messageCompatible(a.message, b.message)) continue;
          const aKnown = a.time_known && a.created_at > 0;
          const bKnown = b.time_known && b.created_at > 0;
          const dt = aKnown && bKnown ? Math.abs(a.created_at - b.created_at) : null;
          const oneHash = isHashId(a.external_id) || isHashId(b.external_id);
          const suspectPair = (suspects.has(a.id) && !suspects.has(b.id))
            || (suspects.has(b.id) && !suspects.has(a.id));
          // Batch 19: exact-signature pairs merge even with two real
          // ids (same source only — a Donofa and a Reymit gift are two
          // gifts). Greedy 1:1 pairing in this loop keeps a third
          // identical row alive as a possible genuine repeat.
          const exactSig = (a.source || 'donofa') === (b.source || 'donofa')
            && exactSignature(a.donor, a.amount, a.message, aKnown ? a.created_at : 0,
              b.donor, b.amount, b.message, bKnown ? b.created_at : 0);
          const mergeable = suspectPair || exactSig
            || (oneHash && dt === null)
            || (oneHash && dt <= FUZZY_NEAR_MS)
            || (oneHash && dt <= FUZZY_MSG_MS && msgKey(a.message) && msgKey(a.message) === msgKey(b.message));
          if (mergeable) { mergedPair = [a, b]; break outer; }
        }
      }
      if (!mergedPair) break;
      const [a, b] = mergedPair;
      const kept = richness(a) >= richness(b) ? a : b;
      const gone = kept === a ? b : a;
      const merged = mergeFields(kept, {
        donor: gone.donor, amount: gone.amount, message: gone.message,
        at: suspects.has(gone.id) ? null : (gone.time_known && gone.created_at > 0 ? gone.created_at : null),
        goalId: gone.goal_id, hasRealId: !isHashId(gone.external_id), externalId: gone.external_id,
      });
      // A suspect's stamp is fetch time, never the true time; if the kept
      // row is the suspect side's counterpart its own time already won.
      if (suspects.has(kept.id) && gone.time_known && gone.created_at > 0) {
        merged.created_at = gone.created_at;
        merged.time_known = 1;
      }
      db.transaction(() => {
        db.prepare(`UPDATE donations SET donor = ?, amount = ?, message = ?, created_at = ?,
          time_known = ?, goal_id = ?, external_id = ? WHERE id = ?`)
          .run(merged.donor, merged.amount, merged.message, merged.created_at,
            merged.time_known, merged.goal_id, merged.external_id, kept.id);
        db.prepare('DELETE FROM donations WHERE id = ?').run(gone.id);
      })();
      recordAlias(channelId, gone.external_id, kept.id);
      if (kept.external_id !== merged.external_id) recordAlias(channelId, kept.external_id, kept.id);
      removed += 1;
    }
    if (removed) {
      perChannel[channelId] = removed;
      removedTotal += removed;
      log('info', 'donofa', `پاک‌سازی دونیت‌های تکراری: ${removed} ردیف تکراری حذف شد`, channelId);
      realtime.publish(channelId, 'counters', {});
    }
  }
  return { removed: removedTotal, perChannel };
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
    // Foreign-currency rows convert asynchronously; Toman stays sync.
    try {
      Promise.resolve(ingest(channelId, data, true))
        .catch((e) => log('warn', 'donofa', `دونیت نامعتبر: ${e.message}`, channelId));
    } catch (e) {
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
    for (const d of items(await call(apiKey, '/api/v2/donates/last'))) await ingest(channelId, d, false, {poll:true});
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
        const r = await ingest(channelId, raw, false, { defer: true });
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
// isVisible}). Only paid, visible donations are returned; foreign ones
// carry currency/original_amount with amount 0 until publicDonations()
// fills the Toman equivalent. This is a latest-slice view, never a full
// history — callers label it as such.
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
    // Batch 13/18: the RSC payload embeds the same donation more than
    // once, sometimes with an id in one copy and without in another,
    // sometimes with the message or the timestamp present in only one
    // copy, or the time rounded a few seconds apart — externalId /
    // exact-content dedupe alone then doubles the dashboard list.
    // Fuzzy identity: same donor + amount, messages equal or one side
    // empty, times equal / one side missing / within 60s = one gift.
    // The kept row is enriched from the richer copy.
    const twin = donations.find((d) => donorKey(d.donor) === donorKey(n.donor)
      && (n.currency
        ? d.currency === n.currency && Number(d.original_amount) === Number(n.original_amount)
        : !d.currency && d.amount === n.amount)
      && messageCompatible(d.message, n.message)
      && (!d.created_at || !n.at || Math.abs(d.created_at - n.at) <= 60e3));
    seen.add(n.externalId);
    if (twin) {
      if (!msgKey(twin.message) && n.message) twin.message = n.message;
      if (!twin.created_at && n.at) { twin.created_at = n.at; twin.time_known = 1; }
      if (!twin.goal_id && n.goalId) twin.goal_id = n.goalId;
      continue;
    }
    donations.push({
      donor: n.donor, amount: n.amount, message: n.message,
      created_at: n.at || 0, time_known: n.at ? 1 : 0, goal_id: n.goalId,
      ...(n.currency ? { currency: n.currency, original_amount: n.original_amount } : {}),
    });
  }
  donations.sort((a, b) => (b.time_known - a.time_known) || (b.created_at - a.created_at));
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
      if (parsed) {
        // Foreign slice rows get their Toman equivalent at the fresh
        // rate; without a rate the row is omitted, never shown as 0/raw.
        const fx = require('./foreign');
        const converted = [];
        for (const d of parsed.donations) {
          if (!d.currency) { converted.push(d); continue; }
          try {
            const q = await fx.quote(d.currency, d.original_amount);
            converted.push({ ...d, amount: q.amount, rate_toman: q.rate_toman,
              rate_at: q.rate_at, rate_source: q.rate_source });
          } catch { /* omit until a fresh rate exists */ }
        }
        parsed.donations = converted;
      }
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

function goalFor(channelId) {
  const s = stateOf(channelId);
  const configured = hasKey(channelId);
  const localRows = collapseDonations(db.prepare('SELECT donor, amount, message, created_at, time_known, source, currency FROM donations WHERE channel_id = ?').all(channelId));
  const local = { n: localRows.length, s: localRows.reduce((sum, r) => sum + (Number(r.amount) || 0), 0) };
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
  const reymit = require('./reymit');
  const rg = reymit.hasToken(channelId) && reymit.statusOf(channelId).goal;
  if (rg && (reymit.platformOf(channelId)==='reymit' || !configured)) goal = {...rg};
  const primary = goal.source === 'public' ? 'donofa' : goal.source;
  if (['donofa','reymit'].includes(primary)) {
    goal.current = Number(goal.current || 0) + localRows.reduce((sum,r) => sum + (r.source===primary ? 0 : Number(r.amount)),0);
  }
  goal.approximate = localRows.some(r => r.source === 'foreign' || r.currency);
  goal.configured = configured;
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
    platform: ['donofa', 'reymit', 'both'].includes(row?.platform) ? row.platform : 'donofa',
  };
}

function saveSettings(channelId, patch) {
  const cur = getSettings(channelId);
  const next = {
    goal_title: patch.goal_title !== undefined ? patch.goal_title : cur.goal_title,
    goal_target: patch.goal_target !== undefined ? patch.goal_target : cur.goal_target,
    thanks_text: patch.thanks_text !== undefined ? patch.thanks_text : cur.thanks_text,
    min_alert_amount: patch.min_alert_amount !== undefined ? patch.min_alert_amount : cur.min_alert_amount,
    platform: ['donofa', 'reymit', 'both'].includes(patch.platform) ? patch.platform : cur.platform,
  };
  db.prepare(`INSERT INTO donation_settings (channel_id, goal_title, goal_target, thanks_text, min_alert_amount, platform, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(channel_id) DO UPDATE SET goal_title = excluded.goal_title, goal_target = excluded.goal_target,
      thanks_text = excluded.thanks_text, min_alert_amount = excluded.min_alert_amount,
      platform = excluded.platform, updated_at = excluded.updated_at`)
    .run(channelId, next.goal_title, next.goal_target, next.thanks_text, next.min_alert_amount, next.platform, Date.now());
  return next;
}

// Brings one streamer's feed up to date now: the socket, the goal, the
// last donations, and the full-history backfill when it is due (key save
// resets the backfill clock, so a fresh/replaced key backfills at once).
async function sync(channelId, opts = {}) {
  if (!hasKey(channelId)) return;
  connect(channelId);
  await refreshGoal(channelId);
  // Backfill (full shape) before the last-poll, so a poorer poll shape
  // merges into the true rows instead of landing first as duplicates.
  await backfill(channelId, { force: !!opts.forceBackfill });
  await pollLast(channelId);
  stateOf(channelId).lastReconcileAt = Date.now();
}

// Tick (every 20s): channels whose socket is down get REST polling;
// channels with a live socket get the ~2-minute reconciliation poll
// (goal + last + daily backfill check) instead of nothing at all.
function fallbackTick() {
  for (const { channel_id: id } of db.prepare('SELECT channel_id FROM donofa_keys').all()) {
    connect(id);
    const s = stateOf(id);
    if (wsClient.isConnected(id) && Date.now() - s.lastReconcileAt < RECONCILE_MS) continue;
    s.lastReconcileAt = Date.now();
    (async () => {
      await refreshGoal(id);
      await backfill(id);
      await pollLast(id);
    })().catch((e) => log('warn', 'donofa', e.message, id));
  }
}

function start() {
  // Collapse duplicates stored before cross-path dedupe existed.
  try { dedupeDonations(); } catch (e) { log('warn', 'donofa', `پاک‌سازی دونیت تکراری: ${e.message}`); }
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
  PUBLIC_LABEL, dedupeDonations, collapseDonations, exactSignature, donorKey,
  recordAlias, _setWsClient, _clearPublicCache,
};
