export const TEHRAN = 'Asia/Tehran';
const persian = '۰۱۲۳۴۵۶۷۸۹';
const latin = '0123456789';

export function digits(text, numerals = 'fa') {
  const target = numerals === 'en' ? latin : persian;
  return String(text ?? '').replace(/[0-9۰-۹٠-٩]/g, (ch) => target[ch.charCodeAt(0) & 15]);
}

const numbers = {
  fa: new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 18 }),
  en: new Intl.NumberFormat('en-US', { maximumFractionDigits: 18 }),
};

export function formatNumber(value, numerals = 'fa') {
  if (!Number.isFinite(value)) return '—';
  return numbers[numerals === 'en' ? 'en' : 'fa'].format(value);
}

function tomans(value, numerals) {
  if (Math.abs(value) >= 10_000_000_000) {
    return formatNumber(Math.round(value / 1_000_000) / 1000, numerals) + ' میلیارد تومان';
  }
  return formatNumber(value, numerals) + ' تومان';
}

const units = new Map([
  ['USD', 'دلار'],
  ['EUR', 'یورو'],
  ['CRYPTO', 'رمزارز'],
]);

export function formatAmount(amount, numerals = 'fa') {
  const { value, currency = 'IRT', convertedIrt } = amount ?? {};
  if (!Number.isFinite(value)) return '—';
  if (currency === 'IRT') return tomans(value, numerals);
  if (currency === 'IRR') return tomans(value / 10, numerals);
  if (!units.has(currency)) return '—';
  const original = formatNumber(value, numerals) + ' ' + units.get(currency);
  return Number.isFinite(convertedIrt)
    ? original + ' (معادل ' + tomans(convertedIrt, numerals) + ')'
    : original;
}

function calendar(timeZone) {
  return new Intl.DateTimeFormat('en-US-u-ca-persian-nu-latn', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone,
  });
}

const defaultCalendar = calendar(TEHRAN);
let lastZone;
let lastCalendar;

function dateFormatter(timeZone) {
  if (!timeZone || timeZone === TEHRAN) return defaultCalendar;
  if (timeZone !== lastZone) {
    try {
      lastCalendar = calendar(timeZone);
    } catch {
      lastCalendar = defaultCalendar;
    }
    lastZone = timeZone;
  }
  return lastCalendar;
}

export function formatDateTime(at, numerals = 'fa', timeZone = TEHRAN, clockOnly = false) {
  if (at == null) return '—';
  const instant = new Date(at);
  if (!Number.isFinite(instant.getTime())) return '—';
  const parts = dateFormatter(timeZone).formatToParts(instant);
  const { year, month, day, hour, minute } = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return digits((clockOnly ? '' : `${year}/${month}/${day} — `) + `${hour}:${minute}`, numerals);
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

// Choose a paragraph by its first strong letter; browser bidi still handles the content.
export function textDirection(value) {
  const first=String(value??'').match(/\p{Letter}/u)?.[0];
  return !first?'':/[\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Syriac}\p{Script=Thaana}\p{Script=Nko}]/u.test(first)?'rtl':'ltr';
}
const physical=v=>['left','right','center'].includes(v);
export function languageAlignment(c,text) {
  const dir=textDirection(text),t=c.typography||{};
  const selected=dir==='rtl'?t.faAlign:dir==='ltr'?t.enAlign:'';
  return physical(selected)?selected:physical(t.align)?t.align:
    t.align==='end'?(c.layout?.direction==='ltr'?'right':'left'):'';
}
export function alignText(el,c,text,chat=false) {
  const align=languageAlignment(c,text),d=c.layout?.direction;
  el.style.setProperty('text-align',align,align?'important':'');
  if(chat||el.tagName==='STRONG'){
    el.style.marginLeft=align?align==='left'?'0':'auto':'';
    el.style.marginRight=align?align==='right'?'0':'auto':'';
    if(!chat)el.style.justifyContent=align;
  }
  if(chat)el.style.direction=el.dir=['ltr','rtl'].includes(d)?d:
    d==='auto'||align?textDirection(text)||'rtl':'rtl';
}
