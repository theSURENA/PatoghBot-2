const marketCache = { value: null, at: 0 };
const weatherCache = new Map();

const MARKET_TTL_MS = 5 * 60e3;
const WEATHER_TTL_MS = 10 * 60e3;

const clockFormatter = new Intl.DateTimeFormat('fa-IR', {
  timeZone: 'Asia/Tehran',
  hour: '2-digit',
  minute: '2-digit',
});

const dateFormatter = new Intl.DateTimeFormat('fa-IR', {
  timeZone: 'Asia/Tehran',
  weekday: 'long',
  year: 'numeric',
  month: 'long',
  day: 'numeric',
});

function tehranTimeText(ts = Date.now()) {
  return clockFormatter.format(new Date(ts));
}

function tehranDateText(ts = Date.now()) {
  return dateFormatter.format(new Date(ts));
}

function parseRialToToman(raw) {
  const digits = String(raw || '').replace(/[^\d.]/g, '');
  const num = Number(digits);
  if (!Number.isFinite(num) || num <= 0) return null;
  return Math.round(num / 10);
}

function formatNum(n) {
  return Math.round(Number(n) || 0).toLocaleString('en-US');
}

async function fetchMarketRates() {
  if (marketCache.value && Date.now() - marketCache.at < MARKET_TTL_MS) {
    return marketCache.value;
  }
  const res = await fetch('https://call.tgju.org/ajax.json', {
    signal: AbortSignal.timeout(5000),
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  const cur = data?.current || {};
  const usd = parseRialToToman(cur.price_dollar_rl?.p);
  const eur = parseRialToToman(cur.price_eur?.p);
  const sekee = parseRialToToman(cur.sekee?.p);
  const sekeb = parseRialToToman(cur.sekeb?.p);
  const geram18 = parseRialToToman(cur.geram18?.p);

  if (!usd && !eur && !sekee && !geram18) {
    throw new Error('empty market payload');
  }

  const result = {
    usd,
    eur,
    sekee,
    sekeb,
    geram18,
    updatedAt: Date.now(),
  };
  marketCache.value = result;
  marketCache.at = result.updatedAt;
  return result;
}

const WMO_FA = new Map([
  [0, 'آفتابی و صاف'],
  [1, 'عمدتاً صاف'],
  [2, 'نیمه‌ابری'],
  [3, 'ابری'],
  [45, 'مه‌آلود'],
  [48, 'مه یخ‌زده'],
  [51, 'نرمه‌باران خفیف'],
  [53, 'نرمه‌باران'],
  [55, 'نرمه‌باران شدید'],
  [61, 'باران خفیف'],
  [63, 'بارانی'],
  [65, 'باران شدید'],
  [71, 'برف خفیف'],
  [73, 'برفی'],
  [75, 'برف شدید'],
  [80, 'رگبار خفیف'],
  [81, 'رگبار باران'],
  [82, 'رگبار شدید'],
  [95, 'رعدوبرق'],
  [96, 'رعدوبرق همراه با تگرگ'],
  [99, 'طوفان تندری'],
]);

async function fetchWeather(rawCity) {
  const city = String(rawCity || 'Tehran').trim().slice(0, 60) || 'Tehran';
  const key = city.toLowerCase();
  const hit = weatherCache.get(key);
  if (hit && Date.now() - hit.at < WEATHER_TTL_MS) return hit.value;

  const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=fa&format=json`;
  const geoRes = await fetch(geoUrl, { signal: AbortSignal.timeout(5000) });
  if (!geoRes.ok) throw new Error(`geo HTTP ${geoRes.status}`);
  const geo = await geoRes.json();
  const place = geo?.results?.[0];
  if (!place) return { notFound: true, query: city };

  const wxUrl = `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(place.latitude)}&longitude=${encodeURIComponent(place.longitude)}&current=temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code&timezone=auto`;
  const wxRes = await fetch(wxUrl, { signal: AbortSignal.timeout(5000) });
  if (!wxRes.ok) throw new Error(`wx HTTP ${wxRes.status}`);
  const wx = await wxRes.json();
  const current = wx?.current;
  if (!current) throw new Error('missing current weather');

  const value = {
    notFound: false,
    name: place.name || city,
    country: place.country || '',
    tempC: Math.round(Number(current.temperature_2m)),
    humidity: Math.round(Number(current.relative_humidity_2m)),
    windKmh: Math.round(Number(current.wind_speed_10m)),
    condition: WMO_FA.get(Number(current.weather_code)) || 'معتدل',
    updatedAt: Date.now(),
  };
  weatherCache.set(key, { value, at: value.updatedAt });
  return value;
}

async function replyCurrency(kind) {
  try {
    const r = await fetchMarketRates();
    // Shared chat text cannot be per-viewer device time; label the zone
    // explicitly so nobody reads it as their own clock (batch 7).
    const stamp = `به‌روزرسانی ${tehranTimeText(r.updatedAt)} به وقت تهران`;
    if (kind === 'usd') {
      return r.usd ? `نرخ لحظه‌ای دلار: ${formatNum(r.usd)} تومان (${stamp})` : 'نرخ دلار فعلاً در دسترس نیست';
    }
    if (kind === 'eur') {
      return r.eur ? `نرخ لحظه‌ای یورو: ${formatNum(r.eur)} تومان (${stamp})` : 'نرخ یورو فعلاً در دسترس نیست';
    }
    if (kind === 'gold') {
      return r.geram18 ? `نرخ لحظه‌ای طلای ۱۸ عیار: ${formatNum(r.geram18)} تومان (${stamp})` : 'نرخ طلا فعلاً در دسترس نیست';
    }
    if (kind === 'coin') {
      const parts = [];
      if (r.sekee) parts.push(`سکه امامی: ${formatNum(r.sekee)} تومان`);
      if (r.geram18) parts.push(`طلای ۱۸ عیار: ${formatNum(r.geram18)} تومان`);
      return parts.length ? `${parts.join(' | ')} (${stamp})` : 'نرخ سکه و طلا فعلاً در دسترس نیست';
    }
    const parts = [];
    if (r.usd) parts.push(`دلار: ${formatNum(r.usd)}`);
    if (r.eur) parts.push(`یورو: ${formatNum(r.eur)}`);
    if (r.sekee) parts.push(`سکه امامی: ${formatNum(r.sekee)}`);
    return parts.length ? `نرخ بازار (تومان) — ${parts.join(' | ')} (${stamp})` : 'در حال حاضر نرخ ارز و طلا در دسترس نیست.';
  } catch {
    return 'نرخ لحظه‌ای ارز و طلا در دسترس نیست.';
  }
}

async function replyWeather(cityArg) {
  try {
    const w = await fetchWeather(cityArg);
    if (w.notFound) return `شهری با نام «${w.query}» پیدا نشد؛ نام شهر را دقیق‌تر بنویسید.`;
    return `آب‌وهوای ${w.name}: ${w.condition} · دما ${w.tempC}°C · رطوبت ${w.humidity}% · باد ${w.windKmh} km/h`;
  } catch {
    return 'اطلاعات آب‌وهوا در دسترس نیست.';
  }
}

function clearCachesForTest() {
  marketCache.value = null;
  marketCache.at = 0;
  weatherCache.clear();
}

module.exports = {
  fetchMarketRates,
  fetchWeather,
  replyCurrency,
  replyWeather,
  tehranTimeText,
  tehranDateText,
  clearCachesForTest,
};
