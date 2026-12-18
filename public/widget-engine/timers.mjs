// Restored minimal ES module stub (original file truncated during GitHub import)
import { digits } from './format.mjs';

export function jalaliDay(ts = Date.now()) {
  try {
    return new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
      timeZone: 'Asia/Tehran',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date(ts));
  } catch {
    return '۱۴۰۵/۰۹/۲۷';
  }
}

export function validDay(day) {
  if (!day) return true;
  const en = digits(String(day).trim(), 'en');
  return /^\d{4}\/\d{2}\/\d{2}$/.test(en);
}

export function inSeason(o = {}) {
  const first = o.firstDay ? digits(String(o.firstDay).trim(), 'en') : '';
  const last = o.lastDay ? digits(String(o.lastDay).trim(), 'en') : '';
  const today = digits(jalaliDay(Date.now()), 'en');
  if (first && today < first) return false;
  if (last && today > last) return false;
  return true;
}
