import { formatDateTime, digits } from './format.mjs';

const clock = (n) =>
  [Math.floor(n / 3600), Math.floor(n / 60) % 60, Math.floor(n) % 60]
    .map((v) => String(v).padStart(2, '0'))
    .join(':');
const localClocks = new Map();
function targetTime(o, zone, now) {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(digits(o.clock, 'en'));
  if (!match) return null;
  if (!localClocks.has(zone)) {
    if (localClocks.size >= 10) localClocks.clear();
    localClocks.set(
      zone,
      new Intl.DateTimeFormat('en-GB', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        timeZone: zone,
        hourCycle: 'h23',
      }),
    );
  }
  const [h, m, s] = localClocks.get(zone).format(now).split(':').map(Number);
  return (86400 + (+match[1] - h) * 3600 + (+match[2] - m) * 60 - s) % 86400;
}
export function timerText(c, now, total = 0, opened = now) {
  const o = c.options;
  const start = o.start || (o.trigger === 'باز شدن منبع' && !o.elapsed ? opened : 0);
  const elapsed = (o.elapsed || 0) + (start ? Math.max(0, Math.floor((now - start) / 1000)) : 0);
  if (o.timer === 'ساعت') return formatDateTime(now, c.numerals, c.timeZone);
  if (o.timer === 'کرنومتر') return clock(elapsed);
  if (o.timer === 'تمرکز و استراحت') {
    const work = (o.work || 25) * 60,
      cycle = work + (o.rest || 5) * 60,
      phase = elapsed % cycle;
    return (phase < work ? 'تمرکز ' : 'استراحت ') + clock((phase < work ? work : cycle) - phase);
  }
  const remain =
    o.trigger === 'ساعت هدف'
      ? targetTime(o, c.timeZone, now)
      : Math.min(o.maxSeconds || 86400, o.seconds + total) - elapsed;
  if (remain == null) return 'زمان را بررسی کنید';
  return remain > 0 ? clock(remain) : o.finish || 'زمان تمام شد';
}

// Tehran civil dates, inclusive at both ends. The on-air source and dashboard
// can be in different device time zones.
export const jalaliDay = (ms) => formatDateTime(ms, 'en').slice(0, 10);
export function validDay(value) {
  if (typeof value !== 'string') return false;
  if (!value) return true;
  const date = digits(value, 'en');
  if (!/^1[34]\d{2}\/\d\d\/\d\d$/.test(date)) return false;
  const [year, month, day] = date.split('/').map(Number);
  if (month < 1 || month > 12 || day < 1 || day > (month < 7 ? 31 : 30)) return false;
  if (month === 12 && day === 30) {
    return [19, 20, 21].some((d) => jalaliDay(Date.UTC(year + 622, 2, d, 9)) === date);
  }
  return true;
}
export function inSeason(o, now = Date.now()) {
  const day = jalaliDay(now);
  return (!o.firstDay || day >= digits(o.firstDay, 'en')) && (!o.lastDay || day <= digits(o.lastDay, 'en'));
}
