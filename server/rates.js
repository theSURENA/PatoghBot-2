// Live market rates for chat commands (!دلار !یورو !تتر !بیت‌کوین
// !اتریوم !سکه !طلا !ارز). No API key needed, no self-HTTP: the bot
// process fetches the public sources directly, so commands keep working
// while the PatoghBot website itself is down.
//
// Primary: NerkhAra (nerkhara.com/api/v1/latest.json — keyless, fresh
// every ~10 min). Its `price` is already in Toman for fiat/coin/gold;
// crypto is priced in USDT with a `price_irt` Toman figure (same
// convention the market API uses).
// Fallback: tgju's own live feed (call.tgju.org/ajax.json), prices in
// Rial under data.current.*.p — divided by 10 for Toman. tgju has no
// crypto, so crypto commands fail honestly when NerkhAra is down.

const NERKHARA_URL = 'https://nerkhara.com/api/v1/latest.json';
const TGJU_URL = 'https://call.tgju.org/ajax.json';
const RATES_CACHE_MS = 5 * 60 * 1000;

let cache = null; // { at, items, source }

function formatNum(n) {
  return Math.round(Number(n) || 0).toLocaleString('en-US');
}

function formatChange(changePct) {
  if (typeof changePct !== 'number' || !Number.isFinite(changePct)) return '';
  const arrow = changePct > 0 ? '▲' : changePct < 0 ? '▼' : '';
  return ` (${arrow}${Math.abs(changePct).toLocaleString('en-US', { maximumFractionDigits: 2 })}٪)`;
}

function parseTgjuPrice(value) {
  if (value == null) return null;
  const raw = value && typeof value === 'object' ? value.p : value;
  const num = Number(String(raw || '').replace(/[^\d.]/g, ''));
  if (!Number.isFinite(num) || num <= 0) return null;
  return num / 10; // Rial -> Toman
}

async function fetchFromNerkhara(timeoutMs) {
  const res = await fetch(NERKHARA_URL, {
    signal: AbortSignal.timeout(timeoutMs),
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) throw new Error(`nerkhara HTTP ${res.status}`);
  const data = await res.json();
  const items = {};
  const list = Array.isArray(data?.items) ? data.items : [];
  for (const it of list) {
    if (it && it.id && typeof it.price === 'number') {
      items[it.id] = {
        updated: it.updated_utc ? Date.parse(it.updated_utc.replace(/Z?$/, 'Z')) : undefined,
        stale: !!data.stale || !!it.stale || (it.unit !== 'IRT' && !(it.unit === 'USDT' && typeof it.price_irt === 'number')),
        price: it.price,
        change_pct: it.change_pct,
        unit: it.unit,
        toman: (it.unit === 'USDT' && typeof it.price_irt === 'number') ? it.price_irt : it.price,
      };
    }
  }
  if (!Object.keys(items).length) throw new Error('empty nerkhara payload');
  return { items, source: 'nerkhara.com' };
}

async function fetchFromTgju(timeoutMs) {
  const res = await fetch(`${TGJU_URL}?cb=${Date.now()}`, {
    signal: AbortSignal.timeout(timeoutMs),
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) throw new Error(`tgju HTTP ${res.status}`);
  const data = await res.json();
  const cur = (data && typeof data === 'object' && data.current) || {};
  const pick = (key) => {
    const toman = parseTgjuPrice(cur[key]);
    return toman == null ? null : { price: toman, toman, change_pct: null, unit: 'IRT' };
  };
  const items = {
    usd: pick('price_dollar_rl'),
    eur: pick('price_eur'),
    'coin-emami': pick('sekee'),
    'coin-bahar-azadi': pick('sekeb'),
    'gold-18k': pick('geram18'),
  };
  for (const key of Object.keys(items)) if (!items[key]) delete items[key];
  if (!Object.keys(items).length) throw new Error('empty tgju payload');
  return { items, source: 'tgju.org' };
}

// { items, source } or null when both sources fail. Whatever source
// succeeds (NerkhAra or the tgju fallback) is cached for 5 minutes, so
// !دلار followed by !سکه costs a single upstream call.
async function fetchRateItems({ timeoutMs = 8000 } = {}) {
  const now = Date.now();
  if (cache && now - cache.at < RATES_CACHE_MS) return cache;
  try {
    const fresh = await fetchFromNerkhara(timeoutMs);
    cache = { at: now, ...fresh };
    return cache;
  } catch {
    // Fall through to tgju.
  }
  try {
    const fallback = await fetchFromTgju(timeoutMs);
    cache = { at: now, ...fallback };
    return cache;
  } catch {
    return null;
  }
}

const RATE_LABELS = {
  usd: 'دلار',
  eur: 'یورو',
  usdt: 'تتر',
  btc: 'بیت‌کوین',
  eth: 'اتریوم',
  'coin-emami': 'سکه امامی',
  'gold-18k': 'طلای ۱۸ عیار',
};

function lineFor(items, id) {
  const item = items[id];
  if (!item || item.toman == null) return null;
  const label = RATE_LABELS[id] || id;
  const suffix = id === 'gold-18k' ? ' تومان/گرم' : ' تومان';
  let line = `${label}: ${formatNum(item.toman)}${suffix}${formatChange(item.change_pct)}`;
  if (item.unit === 'USDT' && typeof item.price === 'number') {
    line += ` (${Number(item.price).toLocaleString('en-US', { maximumFractionDigits: 2 })} دلار)`;
  }
  return line;
}

// kind: 'usd' | 'eur' | 'usdt' | 'btc' | 'eth' | 'coin' | 'gold' | 'fx'
async function replyRate(kind) {
  try {
    const fetched = await fetchRateItems();
    if (!fetched) return 'دریافت نرخ لحظه‌ای فعلاً ممکن نشد؛ کمی بعد دوباره تلاش کنید.';
    const { items } = fetched;
    if (kind === 'usd' || kind === 'eur' || kind === 'usdt' || kind === 'btc' || kind === 'eth') {
      const line = lineFor(items, kind);
      return line || `نرخ ${RATE_LABELS[kind]} فعلاً در دسترس نیست`;
    }
    if (kind === 'gold') {
      const line = lineFor(items, 'gold-18k');
      return line || 'نرخ طلا فعلاً در دسترس نیست';
    }
    if (kind === 'coin') {
      const parts = [lineFor(items, 'coin-emami'), lineFor(items, 'gold-18k')].filter(Boolean);
      return parts.length ? parts.join(' | ') : 'نرخ سکه و طلا فعلاً در دسترس نیست';
    }
    // fx: compact summary of dollar, euro and emami coin.
    const parts = [lineFor(items, 'usd'), lineFor(items, 'eur'), lineFor(items, 'coin-emami')].filter(Boolean);
    return parts.length ? `نرخ بازار (تومان) — ${parts.join(' | ')}` : 'دریافت نرخ لحظه‌ای فعلاً ممکن نشد';
  } catch {
    return 'دریافت نرخ لحظه‌ای فعلاً ممکن نشد؛ کمی بعد دوباره تلاش کنید.';
  }
}

function clearCacheForTest() {
  cache = null;
}

module.exports = { fetchRateItems, replyRate, clearCacheForTest, RATE_LABELS };
