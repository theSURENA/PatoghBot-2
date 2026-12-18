// ابزارهای قالب‌بندی، رنگ و تصادفی‌سازی پایدار برای موتور ویجت (بدون وابستگی)

const FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹';

export function digits(value, mode = 'fa') {
  const str = String(value ?? '');
  if (mode === 'en') {
    return str.replace(/[۰-۹]/g, (d) => String(FA_DIGITS.indexOf(d)));
  }
  return str.replace(/\d/g, (d) => FA_DIGITS[Number(d)]);
}

/** قالب‌بندی تاریخ و زمان با پشتیبانی از ۳ آرگومان (ts, numerals, timeZone) و سازگاری ۲ آرگومانی */
export function formatDateTime(ts = Date.now(), numerals = 'fa', timeZone = 'Asia/Tehran') {
  let num = numerals;
  let tz = timeZone;
  if (numerals && (String(numerals).includes('/') || numerals === 'UTC')) {
    tz = numerals;
    num = 'fa';
  }
  try {
    const out = new Intl.DateTimeFormat('fa-IR', {
      timeZone: tz || 'Asia/Tehran',
      dateStyle: 'short',
      timeStyle: 'short',
    }).format(new Date(ts));
    return num === 'en' ? digits(out, 'en') : out;
  } catch {
    return digits(new Date(ts).toISOString().slice(0, 16).replace('T', ' '), num === 'en' ? 'en' : 'fa');
  }
}

export function isHexColor(value) {
  return typeof value === 'string' && /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(value.trim());
}

export function normalizeHex(value, fallback = '#F5B544') {
  if (!isHexColor(value)) return fallback;
  const raw = value.trim();
  if (raw.length === 4) {
    return (
      '#' +
      raw[1] +
      raw[1] +
      raw[2] +
      raw[2] +
      raw[3] +
      raw[3]
    ).toUpperCase();
  }
  return raw.slice(0, 7).toUpperCase();
}

export function hexToRgb(hex) {
  const clean = normalizeHex(hex, '#000000').slice(1, 7);
  const num = parseInt(clean, 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

export function hexToRgba(hex, alpha = 1) {
  const { r, g, b } = hexToRgb(hex);
  const a = clamp(Number(alpha), 0, 1);
  return `rgba(${r}, ${g}, ${b}, ${Number(a.toFixed(3))})`;
}

function channelLuminance(c) {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

export function relativeLuminance(hex) {
  const { r, g, b } = hexToRgb(hex);
  return 0.2126 * channelLuminance(r) + 0.7152 * channelLuminance(g) + 0.0722 * channelLuminance(b);
}

export function contrastRatio(hexA, hexB) {
  if (!isHexColor(hexA) || !isHexColor(hexB)) return 21;
  const l1 = relativeLuminance(hexA);
  const l2 = relativeLuminance(hexB);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return Number(((lighter + 0.05) / (darker + 0.05)).toFixed(2));
}

export function clamp(value, min, max) {
  const n = Number(value);
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, n));
}

/** مولد عدد شبه‌تصادفی پایدار با seed متنی/عددی برای ذرات ثابت */
export function seededRandom(seed = 'patogh') {
  const str = String(seed || 'patogh');
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return function next() {
    h = (h + 0x6d2b79f5) >>> 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
