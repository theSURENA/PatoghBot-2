import { formatDateTime, digits } from './format.mjs';

export const cities = {
  تهران: [35.69, 51.39],
  تبریز: [38.08, 46.29],
  ارومیه: [37.55, 45.07],
  اردبیل: [38.25, 48.3],
  کرج: [35.84, 50.94],
  ایلام: [33.64, 46.42],
  بوشهر: [28.92, 50.84],
  شهرکرد: [32.33, 50.86],
  بیرجند: [32.87, 59.22],
  مشهد: [36.3, 59.61],
  بجنورد: [37.47, 57.33],
  اهواز: [31.32, 48.67],
  زنجان: [36.67, 48.48],
  سمنان: [35.58, 53.4],
  زاهدان: [29.49, 60.86],
  شیراز: [29.59, 52.58],
  قزوین: [36.27, 50],
  قم: [34.64, 50.88],
  سنندج: [35.31, 46.99],
  کرمان: [30.28, 57.08],
  کرمانشاه: [34.31, 47.07],
  یاسوج: [30.67, 51.59],
  گرگان: [36.84, 54.44],
  رشت: [37.28, 49.58],
  خرم‌آباد: [33.49, 48.36],
  ساری: [36.56, 53.06],
  اراک: [34.09, 49.69],
  بندرعباس: [27.18, 56.27],
  همدان: [34.8, 48.52],
  یزد: [31.9, 54.36],
  اصفهان: [32.65, 51.67],
};
const rad = Math.PI / 180;
const day = 86400000;
const clock = (n) =>
  [Math.floor(n / 3600), Math.floor(n / 60) % 60, Math.floor(n) % 60]
    .map((v) => String(v).padStart(2, '0'))
    .join(':');
const tehran = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Tehran',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});
// NOAA fractional-year approximation. The returned instants are UTC. No
// geolocation, calendar service, city name or coordinates leave the browser.
export function prayerTimes(date, city, method) {
  const [lat, lon] = cities[city] || cities.تهران;
  const year = new Date(date).getUTCFullYear();
  const base = Date.UTC(year, 0, 1);
  const hours = method === 'مؤسسهٔ ژئوفیزیک تهران' ? [17.7, 4.5] : [16, 4];
  return hours.map((angle, i) => {
    let minutes = 720 - 4 * lon + (i ? 360 : -360);
    for (let j = 0; j < 3; j++) {
      const a = (2 * Math.PI * (date - base + (minutes - 720) * 60000)) / (Date.UTC(year + 1, 0, 1) - base);
      const eq =
        229.18 *
        (0.000075 +
          0.001868 * Math.cos(a) -
          0.032077 * Math.sin(a) -
          0.014615 * Math.cos(2 * a) -
          0.040849 * Math.sin(2 * a));
      const dec =
        0.006918 -
        0.399912 * Math.cos(a) +
        0.070257 * Math.sin(a) -
        0.006758 * Math.cos(2 * a) +
        0.000907 * Math.sin(2 * a) -
        0.002697 * Math.cos(3 * a) +
        0.00148 * Math.sin(3 * a);
      const cosH =
        (-Math.sin(angle * rad) - Math.sin(lat * rad) * Math.sin(dec)) /
        (Math.cos(lat * rad) * Math.cos(dec));
      minutes = 720 - 4 * lon - eq + ((i ? 4 : -4) * Math.acos(cosH)) / rad;
    }
    return date + Math.round(minutes) * 60000;
  });
}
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
  if (o.timer === 'افطار و سحر') {
    if (o.method === 'دستی') {
      const seconds = targetTime(o, c.timeZone, now);
      return seconds == null ? 'زمان را بررسی کنید' : clock(seconds);
    }
    const date = day * Math.floor((now + 3.5 * 3600000) / day);
    const times = prayerTimes(date, o.city, o.method),
      next = prayerTimes(date + day, o.city, o.method);
    const first = times[0] > now ? 0 : times[1] > now ? 1 : 2;
    const left = Math.ceil(((first === 2 ? next[0] : times[first]) - now) / 1000);
    const label = first === 1 ? 'افطار' : 'سحر';
    const both = o.both ? ' · سحر ' + tehran.format(times[0]) + ' · افطار ' + tehran.format(times[1]) : '';
    return o.city + ' · تا ' + label + ' ' + clock(left) + both;
  }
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
