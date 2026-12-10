// Weather for the !هوا command. No API key needed, no self-HTTP: the
// bot process fetches the public sources directly, so the command keeps
// working while the PatoghBot website itself is down.
//
// Primary: Open-Meteo geocoding + forecast (keyless).
// Fallback: wttr.in (?format=j1, keyless) — same data, English
// descriptions mapped to Persian where known.

const weatherCache = new Map();
const WEATHER_TTL_MS = 10 * 60e3;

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

const WTTR_FA = new Map([
  ['sunny', 'آفتابی'],
  ['clear', 'صاف'],
  ['partly cloudy', 'نیمه‌ابری'],
  ['cloudy', 'ابری'],
  ['overcast', 'ابری'],
  ['mist', 'مه‌آلود'],
  ['fog', 'مه‌آلود'],
  ['smog', 'مه‌آلود و دودی'],
  ['haze', 'غبارآلود'],
  ['light rain', 'باران خفیف'],
  ['moderate rain', 'بارانی'],
  ['heavy rain', 'باران شدید'],
  ['light snow', 'برف خفیف'],
  ['moderate snow', 'برفی'],
  ['heavy snow', 'برف شدید'],
  ['thunderstorm', 'رعدوبرق'],
  ['light drizzle', 'نرمه‌باران خفیف'],
  ['drizzle', 'نرمه‌باران'],
]);

async function fetchFromOpenMeteo(city, timeoutMs) {
  const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=fa&format=json`;
  const geoRes = await fetch(geoUrl, { signal: AbortSignal.timeout(timeoutMs) });
  if (!geoRes.ok) throw new Error(`geo HTTP ${geoRes.status}`);
  const geo = await geoRes.json();
  const place = geo?.results?.[0];
  if (!place) return { notFound: true, query: city };

  const wxUrl = `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(place.latitude)}&longitude=${encodeURIComponent(place.longitude)}&current=temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code&timezone=auto`;
  const wxRes = await fetch(wxUrl, { signal: AbortSignal.timeout(timeoutMs) });
  if (!wxRes.ok) throw new Error(`wx HTTP ${wxRes.status}`);
  const wx = await wxRes.json();
  const current = wx?.current;
  if (!current) throw new Error('missing current weather');

  return {
    notFound: false,
    name: place.name || city,
    country: place.country || '',
    tempC: Math.round(Number(current.temperature_2m)),
    humidity: Math.round(Number(current.relative_humidity_2m)),
    windKmh: Math.round(Number(current.wind_speed_10m)),
    condition: WMO_FA.get(Number(current.weather_code)) || 'معتدل',
    updatedAt: Date.now(),
  };
}

async function fetchFromWttr(city, timeoutMs) {
  const res = await fetch(`https://wttr.in/${encodeURIComponent(city)}?format=j1`, {
    signal: AbortSignal.timeout(timeoutMs),
    headers: { 'User-Agent': 'PatoghBot/1.0' },
  });
  if (!res.ok) throw new Error(`wttr HTTP ${res.status}`);
  const data = await res.json();
  const cur = data?.current_condition?.[0];
  if (!cur) throw new Error('missing current weather');
  const area = data?.nearest_area?.[0];
  const desc = String(cur.weatherDesc?.[0]?.value || '').trim();
  return {
    notFound: false,
    name: area?.areaName?.[0]?.value || city,
    country: area?.country?.[0]?.value || '',
    tempC: Math.round(Number(cur.temp_C)),
    humidity: Math.round(Number(cur.humidity)),
    windKmh: Math.round(Number(cur.windspeedKmph)),
    condition: WTTR_FA.get(desc.toLowerCase()) || desc || 'معتدل',
    updatedAt: Date.now(),
  };
}

async function fetchWeather(rawCity, { timeoutMs = 5000 } = {}) {
  const city = String(rawCity || 'Tehran').trim().slice(0, 60) || 'Tehran';
  const key = city.toLowerCase();
  const hit = weatherCache.get(key);
  if (hit && Date.now() - hit.at < WEATHER_TTL_MS) return hit.value;

  let value;
  try {
    value = await fetchFromOpenMeteo(city, timeoutMs);
  } catch {
    value = await fetchFromWttr(city, timeoutMs);
  }
  if (!value.notFound) weatherCache.set(key, { value, at: value.updatedAt });
  return value;
}

async function replyWeather(cityArg) {
  try {
    const w = await fetchWeather(cityArg);
    if (w.notFound) return `شهری با نام «${w.query}» پیدا نشد؛ نام شهر را دقیق‌تر بنویسید.`;
    return `آب‌وهوای ${w.name}: ${w.condition} · دما ${w.tempC}°C · رطوبت ${w.humidity}% · باد ${w.windKmh} km/h`;
  } catch {
    return 'دریافت وضعیت آب‌وهوا فعلاً ممکن نشد؛ کمی بعد دوباره تلاش کنید.';
  }
}

function clearCacheForTest() {
  weatherCache.clear();
}

module.exports = { fetchWeather, replyWeather, clearCacheForTest };
