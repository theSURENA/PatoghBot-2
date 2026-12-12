const faNumberFormatter = new Intl.NumberFormat('fa-IR');
const faPersianDateFormatter = new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

export function formatFaNumber(value: number): string {
  if (!Number.isFinite(value)) return '۰';
  return faNumberFormatter.format(Math.round(value));
}

export function formatFaDecimal(value: number, maxFraction = 1): string {
  if (!Number.isFinite(value)) return '۰';
  return new Intl.NumberFormat('fa-IR', {
    maximumFractionDigits: maxFraction,
  }).format(value);
}

export function formatFaCurrency(amount: number): string {
  return `${formatFaNumber(amount)} تومان`;
}

export function toPersianDigits(input: string | number): string {
  const map = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
  return String(input).replace(/\d/g, (d) => map[Number(d)] ?? d);
}

export function formatPersianDate(date: Date = new Date()): string {
  return faPersianDateFormatter.format(date);
}

export function formatTimeClock(date: Date = new Date(), use24h = true): string {
  const hours24 = date.getHours();
  const minutes = String(date.getMinutes()).padStart(2, '0');
  const seconds = String(date.getSeconds()).padStart(2, '0');
  if (use24h) {
    return `${toPersianDigits(String(hours24).padStart(2, '0'))}:${toPersianDigits(minutes)}:${toPersianDigits(seconds)}`;
  }
  const suffix = hours24 >= 12 ? 'ب.ظ' : 'ق.ظ';
  const hours12 = hours24 % 12 || 12;
  return `${toPersianDigits(String(hours12).padStart(2, '0'))}:${toPersianDigits(minutes)}:${toPersianDigits(seconds)} ${suffix}`;
}

export function formatDurationHMS(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(clamped / 3600);
  const m = Math.floor((clamped % 3600) / 60);
  const s = clamped % 60;
  return `${toPersianDigits(String(h).padStart(2, '0'))}:${toPersianDigits(String(m).padStart(2, '0'))}:${toPersianDigits(String(s).padStart(2, '0'))}`;
}

export function formatDurationMS(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(clamped / 60);
  const s = clamped % 60;
  return `${toPersianDigits(String(m).padStart(2, '0'))}:${toPersianDigits(String(s).padStart(2, '0'))}`;
}

export function formatRelativeTimeFa(isoOrTs: number | string, nowTs: number = Date.now()): string {
  const ts = typeof isoOrTs === 'string' ? new Date(isoOrTs).getTime() : isoOrTs;
  const diffSec = Math.max(0, Math.floor((nowTs - ts) / 1000));
  if (diffSec < 10) return 'هم‌اکنون';
  if (diffSec < 60) return `${formatFaNumber(diffSec)} ثانیه پیش`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${formatFaNumber(diffMin)} دقیقه پیش`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${formatFaNumber(diffHr)} ساعت پیش`;
  const diffDay = Math.floor(diffHr / 24);
  return `${formatFaNumber(diffDay)} روز پیش`;
}

export const KNOWN_TEMPLATE_VARS = [
  'name',
  'amount',
  'message',
  'reward',
  'count',
  'channel',
  'goal',
  'percent',
  'time',
  'months',
  'tier',
  'current',
] as const;

export function findUnknownTemplateVars(template: string): string[] {
  const matches = String(template ?? '').match(/\{([a-zA-Z0-9_]+)\}/g) ?? [];
  const unknown: string[] = [];
  for (const m of matches) {
    const key = m.slice(1, -1);
    if (!KNOWN_TEMPLATE_VARS.includes(key as (typeof KNOWN_TEMPLATE_VARS)[number])) {
      unknown.push(key);
    }
  }
  return unknown;
}

export interface TemplateContext {
  name?: string;
  amount?: number | string;
  message?: string;
  reward?: string;
  count?: number | string;
  channel?: string;
  goal?: number | string;
  current?: number | string;
  percent?: number | string;
  time?: string;
  months?: number | string;
  tier?: string;
}

export function interpolateTemplate(template: string, ctx: TemplateContext): string {
  if (!template) return '';
  return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (full, key: string) => {
    switch (key) {
      case 'name':
        return ctx.name ?? '';
      case 'amount':
        return typeof ctx.amount === 'number' ? formatFaNumber(ctx.amount) : (ctx.amount ?? '۰');
      case 'message':
        return ctx.message ?? '';
      case 'reward':
        return ctx.reward ?? '';
      case 'count':
        return typeof ctx.count === 'number' ? formatFaNumber(ctx.count) : (ctx.count ?? '۰');
      case 'channel':
        return ctx.channel ?? 'پاتوق گیم';
      case 'goal':
        return typeof ctx.goal === 'number' ? formatFaNumber(ctx.goal) : (ctx.goal ?? '۰');
      case 'current':
        return typeof ctx.current === 'number' ? formatFaNumber(ctx.current) : (ctx.current ?? '۰');
      case 'percent':
        return typeof ctx.percent === 'number' ? formatFaNumber(ctx.percent) : (ctx.percent ?? '۰');
      case 'time':
        return ctx.time ?? '';
      case 'months':
        return typeof ctx.months === 'number' ? formatFaNumber(ctx.months) : (ctx.months ?? '۱');
      case 'tier':
        return ctx.tier ?? '۱';
      default:
        return full;
    }
  });
}

export function parseHexColor(hex: string): { r: number; g: number; b: number } | null {
  const clean = String(hex ?? '').trim().replace(/^#/, '');
  if (!/^[0-9a-fA-F]{3}$|^[0-9a-fA-F]{6}$/.test(clean)) return null;
  const full = clean.length === 3
    ? clean.split('').map((c) => c + c).join('')
    : clean;
  const num = parseInt(full, 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

export function isValidHexColor(hex: string): boolean {
  return parseHexColor(hex) !== null;
}

export function hexToRgba(hex: string, alpha = 1): string {
  const rgb = parseHexColor(hex);
  if (!rgb) return hex;
  const a = Math.max(0, Math.min(1, alpha));
  return `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${a})`;
}

function relativeLuminance(rgb: { r: number; g: number; b: number }): number {
  const [rs, gs, bs] = [rgb.r, rgb.g, rgb.b].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * rs + 0.7152 * gs + 0.0722 * bs;
}

export function getContrastRatio(hex1: string, hex2: string): number | null {
  const c1 = parseHexColor(hex1);
  const c2 = parseHexColor(hex2);
  if (!c1 || !c2) return null;
  const l1 = relativeLuminance(c1);
  const l2 = relativeLuminance(c2);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

export function clampRange(value: number, min: number, max: number): { value: number; clamped: boolean } {
  if (!Number.isFinite(value)) return { value: min, clamped: true };
  if (value < min) return { value: min, clamped: true };
  if (value > max) return { value: max, clamped: true };
  return { value, clamped: false };
}

export function generateToken(length = 24): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  let result = '';
  for (let i = 0; i < length; i++) {
    result += chars[Math.floor(Math.random() * chars.length)];
  }
  return result;
}

export function generateWidgetId(): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `w_${Date.now().toString(36)}_${rand}`;
}

export function isValidUrlOrRelative(value: string): boolean {
  if (!String(value ?? '').trim()) return true;
  if (value.startsWith('blob:') || value.startsWith('data:') || value.startsWith('/')) return true;
  try {
    const u = new URL(value);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

export function filterProfanity(text: string, bannedWords: string[], mode: 'hide' | 'mask'): { hidden: boolean; text: string } {
  if (!bannedWords.length) return { hidden: false, text };
  const activeWords = bannedWords.map((w) => w.trim()).filter(Boolean);
  if (!activeWords.length) return { hidden: false, text };
  let out = text;
  let matched = false;
  for (const word of activeWords) {
    const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escaped, 'gi');
    if (regex.test(out)) {
      matched = true;
      out = out.replace(regex, '***');
    }
  }
  if (matched && mode === 'hide') {
    return { hidden: true, text: '' };
  }
  return { hidden: false, text: out };
}
