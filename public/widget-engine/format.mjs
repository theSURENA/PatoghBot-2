// Shared by the overlay, the editor preview and the server. Never use the
// browser's local zone: OBS and the dashboard may run on different devices.
export const TEHRAN = 'Asia/Tehran';
const persian = '۰۱۲۳۴۵۶۷۸۹';
const latin = '0123456789';

export function digits(text, numerals = 'fa') {
  const target = numerals === 'en' ? latin : persian;
  // All three Unicode digit sets start on a multiple of 16.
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

// convertedIrt comes from the event's immutable exchange-rate snapshot.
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
    // A saved IANA name may not exist in an older embedded browser.
    try {
      lastCalendar = calendar(timeZone);
    } catch {
      lastCalendar = defaultCalendar;
    }
    lastZone = timeZone;
  }
  return lastCalendar;
}

// ISO instant or milliseconds since epoch. Keep each timestamp in a dir=ltr island.
export function formatDateTime(at, numerals = 'fa', timeZone = TEHRAN) {
  if (at == null) return '—';
  const instant = new Date(at);
  if (!Number.isFinite(instant.getTime())) return '—';
  const parts = dateFormatter(timeZone).formatToParts(instant);
  const { year, month, day, hour, minute } = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return digits(`${year}/${month}/${day} — ${hour}:${minute}`, numerals);
}
