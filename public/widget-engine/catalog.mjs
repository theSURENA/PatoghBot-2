import {hasEmotes} from '../widget-gaming/instruments.mjs';
import { brushes } from './ink.mjs';
import { digits } from './format.mjs';
import { cities, validDay } from './timers.mjs';
import { socialModes, socialTransitions, socialLayouts, validSocialAccounts } from './social.mjs';
export const alerts = {
  donation: ['حمایت', '{name} حمایت کرد', '{amount}'],
  follow: ['فالو', '{name} دنبال کرد', 'ممنون که هستی'],
  sub: ['ساب', '{name} ساب شد', '{months} ماه'],
  resub: ['تمدید', '{name} دوباره ساب شد', '{months} ماه است'],
  giftsub: ['هدیه', '{name} هدیه داد', '{count} ساب'],
  giftsub_bulk: ['هدیهٔ گروهی', '{count} هدیه از {name}', 'بین {count} نفر تقسیم شد'],
  platform_currency: ['ارز پلتفرم', '{name} {amount} فرستاد', '{reward}'],
  raid: ['رید', '{name} با {viewers} نفر آمد', 'خوش آمدی'],
  host: ['میزبانی', '{name} مهمان‌نواز ما شد', '{viewers} نفر بیننده'],
  points_redeem: ['جایزه', '{name} جایزه گرفت', '{reward}'],
  membership: ['باشگاه', '{name} عضو باشگاه شد', '{reward}'],
  level_up: ['ارتقای سطح', '{name} به سطح {count} رسید', 'ادامه بده'],
  streak: ['رکورد', 'رکورد تازه برای {name}', '{count} بار'],
  purchase: ['خرید', '{name} خرید کرد', '{amount}'],
  custom: ['دلخواه', '{name}', '{message}'],
};
export const sounds = [
  'خاموش',
  ...['قطره', 'بلور', 'زنگ', 'جرقه', 'ستاره', 'جشن'].flatMap((name) =>
    ['آرام', 'بالا', 'پژواک', 'پرش'].map((v) => name + ' ' + v),
  ),
];
export const templates = [
  'به‌زودی شروع می‌کنیم',
  'چند لحظه استراحت',
  'تا دیدار بعد',
  'پخش آفلاین است',
  'در حال گفت‌وگو',
  'شروع مسابقه',
  'لحظات برتر',
  'شب یلدا مبارک',
  'نوروز مبارک',
  'وقت افطار',
  'وقفهٔ کوتاه',
  'پایان مسابقه',
];
const rows = [
  ['آلرت یکپارچه', 600, 200, 'آلرت', 'آمادهٔ دریافت رویداد'],
  ['آلرت شرطی', 600, 200, 'آلرت', 'حمایت ویژه'],
  ['صف آلرت', 400, 120, 'آلرت', 'در صف پخش'],
  ['خواندن پیام', 600, 200, 'آلرت', 'پیام تازه'],
  ['هدف حمایت', 600, 120, 'آمار', 'حمایت این ماه'],
  ['برچسب‌ها', 400, 600, 'آمار', 'آخرین حامیان'],
  ['فهرست رویداد', 400, 600, 'آمار', 'تازه‌ها'],
  ['شمارنده', 300, 120, 'آمار', 'امتیاز'],
  ['چت روی تصویر', 400, 800, 'چت', 'گفت‌وگو'],
  ['پیام سنجاق‌شده', 900, 220, 'چت', 'پیام منتخب'],
  ['صفحه‌های پخش', 1920, 1080, 'صحنه', 'به‌زودی شروع می‌کنیم'],
  ['قاب دوربین', 480, 270, 'صحنه', 'پخش زنده'],
  ['گذار صحنه', 1920, 1080, 'صحنه', 'پاتوق'],
  ['پنل کانال', 800, 400, 'صحنه', 'دربارهٔ کانال', 'به جمع ما خوش اومدی!'],
  ['حالت خالی', 600, 200, 'صحنه', 'منتظر اولین رویداد'],
  ['باران شکلک', 1920, 1080, 'سرگرمی', 'جشن شکلک‌ها'],
  ['ساعت و تایمر', 400, 140, 'ابزار', 'تا شروع پخش'],
  ['نوشتهٔ گردشی', 900, 180, 'صحنه', 'با ما همراه باشید'],
  ['نظرسنجی', 700, 400, 'سرگرمی', 'کدام را انتخاب می‌کنی؟'],
  ['گردونه و قرعه‌کشی', 500, 500, 'سرگرمی', 'قرعه‌کشی'],
  ['جام حمایت', 400, 500, 'سرگرمی', 'جام پاتوق'],
  ['باس و قطار حمایت', 600, 240, 'بازی', 'قدرت قهرمان'],
  ['در حال پخش', 400, 120, 'سرگرمی', 'موسیقی'],
  ['تیتراژ پایانی', 1920, 1080, 'صحنه', 'سپاس از همراهی شما'],
  ['فعالیت اخیر', 500, 300, 'آمار', 'در کانون توجه'],
  ['زیرنویس و نتیجه', 900, 140, 'صحنه', 'مسابقهٔ امروز'],
  ['صف بازی و بینگو', 500, 500, 'بازی', 'برنامهٔ امروز'],
  ['کارت و اکشن', 400, 560, 'بازی', 'کارت شانس'],
  ['بوم تعاملی', 600, 600, 'بازی', 'بوم گروهی'],
  ['متن دستی', 1400, 200, 'چت', 'زیرنویس', 'منتظر متن'],
  ['نقاشی روی تصویر', 1920, 1080, 'سرگرمی', 'نقاشی'],
  ['ویجت سفارشی', 600, 400, 'ابزار', 'ساختهٔ من', 'متن دلخواه'],
  ['تایم‌لاین و حرکت', 900, 400, 'صحنه', 'پاتوق'],
  ['بازی چتی', 480, 520, 'بازی', 'دوز'],
  ['فروشگاه و خیریه', 600, 240, 'آمار', 'کمک به خیریه'],
  ['دارایی‌های کانال', 512, 512, 'ابزار', 'نشان کانال'],
  ['مناسبت‌ها', 1920, 1080, 'صحنه', 'یلدا مبارک'],
  ['چت زنده · منبع دوم', 400, 800, 'چت', 'چت یکپارچه'],
  ['آزمون پخش', 600, 200, 'ابزار', 'تست پخش', 'صدا و تصویر را بررسی کنید'],
  ['سازندهٔ ساده', 600, 200, 'ابزار', 'شمارندهٔ سکه'],
  ['کتابخانهٔ قالب', 1920, 1080, 'صحنه', 'به‌زودی شروع می‌کنیم'],
  ['کتابخانهٔ صدا', 600, 200, 'ابزار', 'پیش‌شنیدن'],
  ['راهنمای نصب', 800, 360, 'ابزار', 'نصب منبع مرورگر'],
  ['شبکه و قلم مرورگر', 600, 240, 'ابزار', 'وضعیت پخش'],
  ['انتقال تنظیمات', 600, 200, 'ابزار', 'پروفایل من'],
  ['صحنهٔ ترکیبی', 1920, 1080, 'صحنه', 'صحنهٔ اصلی'],
  ['شبکه‌های اجتماعی', 720, 240, 'صحنه', 'ما را دنبال کنید'],
];
export const catalog = rows.map(([title, width, height, category, heading, subtitle = ''], i) => {
  const id = i === 45 ? 'scene' : 'W' + String(i < 45 ? i + 1 : i).padStart(2, '0');
  return {
    id,
    title,
    category,
    width,
    height,
    portrait: width === 1920 ? [1080, 1920] : [Math.min(1080, width), height],
    fields: { title: [heading, 64], subtitle: [subtitle, 240] },
    render(c, e, format) {
      return { title: format(c.title || title), subtitle: format(e?.message || c.subtitle), empty: false };
    },
  };
});
const count = ['مقدار', 0, 0, 1e12],
  target = ['هدف', 1000000, 1, 1e12],
  list = ['هر مورد در یک خط', '', 1200],
  seconds = ['مدت به ثانیه', 60, 1, 86400],
  speed = ['فاصله به ثانیه', 5, 1, 180],
  limit = ['تعداد سطر', 8, 1, 30];
const event = ['نوع رویداد', ['همه', ...Object.values(alerts).map((row) => row[0])]];
export const types = {
  W01: { offline: ['پنهان هنگام آفلاین', true], rateLimit: ['حداکثر در دقیقه', 10, 1, 60] },
  W02: {
    event,
    matchBy: ['معیار بازه', ['مبلغ', 'ماه', 'سطح', 'تعداد']],
    rule: ['اولویت بازه', ['بالاترین آستانه', 'اولین تطبیق']],
    variants: ['بازه‌ها', null],
    threshold: ['حداقل مبلغ', 100000, 0, 1e12],
    premium: ['آستانهٔ تمام‌صفحه', 500000, 0, 1e12],
    special: ['متن تمام‌صفحه', 'حمایت طلایی از {name}', 120],
    headline: ['متن جایگزین', 'حمایت ویژه از {name}', 120],
  },
  W03: { badge: ['نمایش تعداد در صف', true] },
  W04: {
    minimum: ['حداقل مبلغ', 50000, 0, 1e12],
    cooldown: ['فاصلهٔ خواندن پیام یک نفر', 10, 0, 300],
    rate: ['سرعت خواندن', 1, 0.5, 2],
    pitch: ['زیر و بمی', 1, 0.5, 2],
    maxChars: ['سقف نویسه', 120, 10, 320],
  },
  W05: {
    source: ['منبع', ['حمایت', 'فالو', 'ساب', 'دستی', 'ارز پلتفرم', 'امتیاز']],
    baseline: ['مبنای هدف', 0, 0, 1e15],
    priorBaseline: ['مبنای قبلی', 0, 0, 1e15],
    priorCount: ['اصلاح قبلی', 0, -1e12, 1e12],
    resetAt: ['زمان شروع دوباره', 0, 0, 1e15],
    reached: ['پس از رسیدن به هدف', ['حفظ نتیجه', 'رشد پنجاه‌درصدی', 'دور تازه']],
    milestones: ['تا پنج درصد مهم با ویرگول', '۳۰،۶۰،۱۰۰', 60],
    markSound: ['صدای عبور از مرحله', sounds],
    markColor: ['رنگ مرحله', '#f5b544', 7],
    target,
    count: ['اصلاح دستی', 0, -1e12, 1e12],
    shape: ['نمودار', ['نوار', 'حلقه', 'قلب', 'ستاره', 'جان', 'دماسنج', 'ساعت شنی']],
    percent: ['درصد', true],
    remaining: ['مانده', true],
  },
  W06: {
    label: [
      'نوع گزارش',
      ['رویدادهای اخیر', 'برترین حامیان', 'آخرین حمایت', 'بزرگ‌ترین حمایت', 'مجموع حمایت', 'تعداد رویدادها'],
    ],
    period: ['بازه به وقت تهران', ['جلسه', 'امروز', 'هفته', 'ماه', 'همهٔ زمان‌ها']],
    medal: ['مدال سه نفر اول', true],
    template: ['قالب گزارش', '{name} · {amount}', 120],
    hideZero: ['پنهان کردن صفر', true],
    display: ['نمایش', ['فهرست', 'نوار روان', 'چرخش']],
    speed,
    event,
    order: ['ترتیب', ['تازه‌ترین', 'بیشترین']],
    limit,
  },
  W07: { minimum: ['حداقل مبلغ', 0, 0, 1e12], event, display: ['نمایش', ['فهرست', 'نوار روان']], limit },
  W08: {
    command: ['فرمان مدیر', '!death', 30],
    cooldown: ['فاصلهٔ فرمان', 5, 0, 300],
    event,
    count,
    step: ['گام', 1, 1, 10000],
    unit: ['واحد', 'بار', 20],
  },
  W09: { limit, hideCommands: ['پنهان کردن فرمان‌ها', true], prefix: ['پیشوند', '', 20] },
  W10: { keyword: ['کلیدواژه', '', 30], pin: ['پیام ثابت', '', 240] },
  W11: { screen: ['نوع صفحه', templates], seconds, start: ['زمان آغاز', 0, 0, 9e12] },
  W12: {
    frame: ['شکل', ['مستطیل', 'دایره', 'هشت‌ضلعی']],
    stroke: ['ضخامت', 5, 1, 32],
    label: ['نمایش عنوان', true],
  },
  W13: { direction: ['حرکت', ['راست', 'چپ', 'بالا', 'پایین']], transition: ['مدت حرکت', 1, 0.2, 5] },
  W14: { qr: ['رمزینه', '', 5000], list: ['بخش‌ها', 'برنامهٔ پخش\nقوانین گفت‌وگو\nراه‌های حمایت', 600] },
  W15: { symbol: ['نشان', ['✦', '☾', '♡', '◌']] },
  W16: { emoji: ['شکلک', '✨ 🌸 💛', 48], particles: ['تعداد', 16, 1, 40] },
  W17: {
    trigger: ['آغاز', ['دستی', 'باز شدن منبع', 'ساعت هدف']],
    elapsed: ['زمان سپری‌شده', 0, 0, 1e10],
    finish: ['متن پایان', 'زمان تمام شد', 90],
    method: ['روش محاسبه', ['مؤسسهٔ ژئوفیزیک تهران', 'جعفری', 'دستی']],
    city: ['شهر', Object.keys(cities)],
    both: ['نمایش هر دو زمان', true],
    work: ['دقیقهٔ تمرکز', 25, 1, 240],
    rest: ['دقیقهٔ استراحت', 5, 1, 60],
    maxSeconds: ['سقف زمان به ثانیه', 86400, 1, 604800],
    addFollow: ['فالو، ثانیه', 30, 0, 3600],
    addSub: ['ساب، ثانیه', 60, 0, 3600],
    addCurrency: ['ارز، ثانیه', 300, 0, 3600],
    zeroSound: ['صدای پایان', sounds],
    timer: ['نوع', ['شمارش معکوس', 'دوناتون', 'کرنومتر', 'ساعت', 'افطار و سحر', 'تمرکز و استراحت', 'کارها']],
    seconds,
    start: ['زمان آغاز', 0, 0, 9e12],
    extra: ['ثانیه برای هر تومان', 1, 0, 3600],
    clock: ['ساعت هدف محلی', '18:00', 5],
    list,
  },
  W18: { list: ['جمله‌ها', 'به پاتوق خوش اومدی!\nبا ما همراه باش', 600], speed },
  W19: { list: ['گزینه‌ها', 'گزینهٔ اول\nگزینهٔ دوم', 320], limit: ['تعداد گزینه', 4, 2, 8] },
  W20: { list, draw: ['شمارهٔ قرعه', 0, 0, 1e9] },
  W21: { count, target: ['گنجایش', 50, 1, 5000], symbol: ['نشان', ['⭐', '💎', '💛', '🌷']] },
  W22: { target, count, shape: ['حالت', ['باس', 'قطار', 'ترکیب']] },
  W23: { list: ['فهرست پخش دستی', '', 800], speed },
  W24: { list, speed: ['زمان حرکت', 20, 5, 120] },
  W25: { event, limit },
  W26: {
    modeLabel: ['نوع', ['بنر', 'نتیجه', 'نوار خبر']],
    home: ['تیم نخست', 'میزبان', 32],
    away: ['تیم دوم', 'مهمان', 32],
    left: count,
    right: ['امتیاز مهمان', 0, 0, 999],
  },
  W27: { format: ['نوع', ['صف', 'وظایف', 'بینگو']], list },
  W28: { list: ['کارت‌ها', 'ستاره\nامتیاز دوبرابر\nشانس دوباره', 500], draw: ['شمارهٔ کارت', 0, 0, 1e9] },
  W29: { pixels: ['نقاشی', '', 1024] },
  W30: { caption: ['متن دستی', '', 500] },
  W31: {
    pixels: ['نقاشی', '', 1024],
    tool: ['ابزار نقاشی', brushes],
    penColor: ['رنگ قلم', '#f5b544', 7],
    thickness: ['ضخامت قلم', 6, 1, 48],
    opacity: ['کدری قلم', 0.5, 0.05, 1],
    fadeAfter: ['زمان پاک شدن به ثانیه (صفر برای ماندن)', 0, 0, 3600],
    space: ['فضای نقاشی', ['تمام صفحه', 'نیمهٔ راست']],
    guestLink: ['اجازهٔ ساخت لینک مهمان', true],
    guestTokenTTL: ['اعتبار لینک مهمان به دقیقه', 30, 1, 120],
    guestCanClear: ['اجازهٔ پاک کردن به مهمان', false],
  },
  W32: {},
  W33: {
    frames: ['کی‌فریم‌ها', null],
    easing: ['شتاب حرکت', ['نرم', 'خطی', 'منحنی']],
    previewOnSelect: ['پیش‌نمایش با انتخاب', true],
    seconds: ['مدت حرکت', 3, 1, 60],
    x: ['حرکت افقی', 80, -800, 800],
    y: ['حرکت عمودی', 0, -500, 500],
    angle: ['چرخش', 15, -360, 360],
    scale: ['مقیاس', 1.2, 0.2, 3],
    opacity: ['شفافیت', 0.8, 0, 1],
    loop: ['تکرار', true],
  },
  W34: {
    game: ['نوع بازی', ['دوز', 'حدس کلمه']],
    board: ['جدول', '---------', 9],
    word: ['کلمه', 'بهارت', 5],
    guess: ['حدس', '', 5],
  },
  W35: { target, count, list },
  W36: {
    qr: ['رمزینه', '', 5000],
    symbol: ['طرح', ['✦', '☾', '♡', '♛', '✿']],
    size: ['اندازه', 120, 24, 320],
  },
  W37: {
    particles: ['تعداد ذرات', 20, 0, 30],
    border: ['قاب رنگی', true],
    season: [
      'مناسبت',
      ['یلدا', 'نوروز', 'رمضان', 'هالووین', 'کریسمس', 'ولنتاین', 'برف', 'عید پاک', 'جام جهانی'],
    ],
    intensity: ['شدت حرکت', 1, 0.25, 3],
    firstDay: ['آغاز شمسی (سال/ماه/روز)', '', 10],
    lastDay: ['پایان شمسی (سال/ماه/روز)', '', 10],
  },
  W38: { prefix: ['پیشوند', 'پخش', 20], limit, hideCommands: ['پنهان کردن فرمان‌ها', true] },
  W39: {},
  W40: { prompt: ['توضیح', 'یک شمارنده سکه با انیمیشن ساده', 160], count },
  W41: { screen: ['نوع صفحه', templates] },
  W42: { favorites: ['صداهای دلخواه', '', 600] },
  W43: { platform: ['نرم‌افزار', ['OBS', 'Meld']] },
  W44: {},
  W45: {},
  W46: {
    socialAccounts: ['حساب‌های اجتماعی', null],
    socialMode: ['حالت نمایش', socialModes],
    socialInterval: ['فاصلهٔ تغییر (ثانیه)', 5, 2, 60],
    socialTransition: ['حرکت تغییر حساب', socialTransitions],
    socialLayout: ['چیدمان گروه', socialLayouts],
    socialIcon: ['نمایش آیکن', true],
    socialPlatform: ['نام پلتفرم', true],
  },
  scene: {},
};
export const familyOf = (id) => (/^W17[a-g]$/.test(id) ? 'W17' : /^W05[b-e]$/.test(id) ? 'W05' : id);
for (const [i, type] of types.W17.timer[1].entries()) {
  const id = 'W17' + 'abcdefg'[i],
    base = catalog[16];
  catalog.push({
    ...base,
    id,
    category: 'زمان‌سنج‌ها',
    title: type,
    fields: { ...base.fields, title: [type, 64] },
    width: i === 4 ? 900 : 600,
    height: i === 6 ? 500 : 180,
  });
  types[id] = { ...types.W17, timer: ['نوع', [type]] };
}
for (const [i, label] of ['دوم', 'سوم', 'چهارم', 'پنجم'].entries()) {
  const id = 'W05' + 'bcde'[i],
    base = catalog[4],
    title = 'هدف ' + label;
  catalog.push({ ...base, id, title, fields: { ...base.fields, title: [title, 64] } });
  types[id] = types.W05;
}
export const options = (id) => ({
  ...types[id],
  ...(['scene', 'W00'].includes(id)
    ? {}
    : {
        sound: ['صدا', sounds],
        volume: ['بلندی صدا', 0.35, 0, 1],
        filter: ['حذف واژه‌ها با ویرگول', '', 320],
      }),
});
export const ruleFields = (type) => ({
  enabled: ['فعال', !['purchase', 'streak'].includes(type)],
  layout: ['چیدمان', ['کارت', 'بنر', 'تمام‌صفحه']],
  line1: ['خط اول', alerts[type][1], 120],
  line2: ['خط دوم', alerts[type][2], 180],
  media: ['رسانه', '', 40],
  audio: ['فایل صدا', '', 32],
  position: ['جای رسانه', ['راست', 'چپ', 'بالا', 'پس‌زمینه']],
  mediaScale: ['مقیاس رسانه', 1, 0.25, 3],
  line1Color: ['رنگ خط اول', '', 7],
  line2Color: ['رنگ خط دوم', '', 7],
  nameSize: ['اندازهٔ عنوان', 32, 12, 72],
  messageSize: ['اندازهٔ پیام', 22, 10, 60],
  wordFilter: ['واژه‌های ممنوع این رویداد', '', 240],
  minAmount: ['حداقل مبلغ', 0, 0, 1e12],
  minMonths: ['حداقل ماه', 0, 0, 1200],
  duration: ['مدت نمایش', 8, 2, 60],
  delay: ['تأخیر', 0, 0, 30],
  hideMessage: ['پنهان کردن پیام', false],
  review: ['تأیید پیش از پخش', false],
  sound: ['صدای اختصاصی', sounds],
  effect: ['حرکت متن', ['محو', 'جهش', 'لغزش', 'بدون حرکت']],
  icon: [
    'نشانه',
    [
      '✦',
      '♡',
      '🎁',
      '🌟',
      '💎',
      '🏆',
      '🌱',
      '⚡',
      '☾',
      '☀',
      '💛',
      '🌷',
      '🌸',
      '🎉',
      '👑',
      '💫',
      '🍉',
      '🎯',
      '🎵',
      '💌',
      '🔔',
      '🕹',
      '🌈',
      '🪙',
    ],
  ],
});
export const frameFields = {
  at: ['زمان به درصد', 50, 1, 99],
  ...Object.fromEntries(['x', 'y', 'angle', 'scale', 'opacity'].map((k) => [k, types.W33[k]])),
};
export const variantFields = {
  from: ['از', 0, 0, 1e12],
  to: ['تا (منفی یک برای نامحدود)', -1, -1, 1e12],
  headline: ['متن جایگزین', '', 120],
  layout: ['چیدمان', ['کارت', 'تمام‌صفحه', 'بنر']],
  effect: ['جلوه', ['ساده', 'طلایی', 'طلایی با ذره']],
  duration: ['مدت نمایش', 8, 2, 60],
  media: ['رسانه', '', 40],
  audio: ['فایل صدا', '', 32],
  sound: ['صدا', sounds],
};
export function suggestedVariants(o) {
  const base = initialFields(variantFields);
  return [
    { ...base, from: o.premium, headline: o.special, layout: 'تمام‌صفحه', effect: 'طلایی با ذره' },
    { ...base, from: o.threshold, to: o.premium - 1, headline: o.headline, effect: 'طلایی' },
    { ...base, to: o.threshold - 1 },
  ].filter((v) => v.to < 0 || v.from <= v.to);
}
export function variation(o, e) {
  const n = { مبلغ: e.amount?.value, ماه: e.months, تعداد: e.count, سطح: e.actor?.tier }[o.matchBy] ?? 0;
  const variants = o.variants.length ? o.variants : suggestedVariants(o);
  const matching = variants.filter((v) => n >= v.from && (v.to < 0 || n <= v.to));
  return o.rule === 'اولین تطبیق' ? matching[0] : matching.sort((a, b) => b.from - a.from)[0];
}
export function playbackRule(kind, c, e) {
  return kind === 'W02' ? variation(c.options, e) : c.rules?.[e.kind];
}
export function keyframes(o) {
  return [
    { offset: 0, transform: 'none', opacity: 1 },
    ...[...o.frames, { ...o, at: 100 }].map((f) => ({
      offset: f.at / 100,
      opacity: f.opacity,
      transform: 'translate(' + f.x + 'px,' + f.y + 'px) rotate(' + f.angle + 'deg) scale(' + f.scale + ')',
    })),
  ];
}
export function initialFields(schema) {
  return Object.fromEntries(
    Object.entries(schema).map(([key, [, value]]) => [
      key,
      value === null ? [] : Array.isArray(value) ? value[0] : value,
    ]),
  );
}
export function validFields(data, schema) {
  if (
    !data ||
    typeof data !== 'object' ||
    Array.isArray(data) ||
    Object.keys(data).length !== Object.keys(schema).length
  )
    return false;
  if (data.firstDay && data.lastDay && digits(data.firstDay, 'en') > digits(data.lastDay, 'en')) return false;
  return Object.entries(schema).every(([key, [, value, min, max]]) => {
    const item = data[key];
    if (key === 'firstDay' || key === 'lastDay') return validDay(item);
    if (key === 'favorites')
      return (
        typeof item === 'string' &&
        item.length <= 600 &&
        (!item || item.split('|').every((v) => v !== 'خاموش' && sounds.includes(v)))
      );
    if (key === 'socialAccounts') return validSocialAccounts(item);
    if (key === 'frames')
      return (
        Array.isArray(item) &&
        item.length <= 20 &&
        item.every((f, i) => validFields(f, frameFields) && (!i || f.at > item[i - 1].at))
      );
    if (key === 'variants')
      return (
        Array.isArray(item) &&
        item.length <= 12 &&
        item.every((v) => validFields(v, variantFields) && (v.to === -1 || v.to >= v.from))
      );
    if (key === 'qr')
      return (
        typeof item === 'string' &&
        (!item || (/^[01]+$/.test(item) && item.length <= 5000 && Number.isInteger(Math.sqrt(item.length))))
      );
    if (key === 'media')
      return typeof item === 'string' && (!item || /^(image|video):[a-f0-9]{32}$/.test(item));
    if (key === 'audio') return typeof item === 'string' && (!item || /^[a-f0-9]{32}$/.test(item));
    if (key.endsWith('Color')) return typeof item === 'string' && (!item || /^#[a-f0-9]{6}$/i.test(item));
    if (Array.isArray(value)) return value.includes(item);
    if (typeof item !== typeof value) return false;
    if (typeof value === 'number')
      return (
        Number.isFinite(item) &&
        item >= min &&
        item <= max &&
        (!Number.isInteger(min) || !Number.isInteger(value) || Number.isInteger(item))
      );
    return typeof value !== 'string' || item.length <= min;
  });
}
export const initialRules = Object.fromEntries(
  Object.keys(alerts).map((type) => [type, initialFields(ruleFields(type))]),
);
export function accepts(id, c, e) {
  id = familyOf(id);
  if (!c.enabled) return false;
  if (e.source === 'test') return true;
  if (id === 'scene') return c.layers.some((l) => !l.hidden && !(e.kind==='donation' && ['W09','W38'].includes(l.kind)) && accepts(l.kind, l.config, e));
  if (id === 'W10' && (c.options.pin || !c.options.keyword?.trim())) return false;
  if (id === 'W08' && e.kind === 'chat')
    return e.operator && !!c.options.command && e.message.trim() === c.options.command;
  if (id === 'W11' && e.kind === 'chat')
    return e.operator && ['!brb', '!starting', '!ending'].includes(e.message.trim());
  if (id === 'W34') return e.kind === 'chat' && /^!(play|move|guess)( |$)/.test(e.message);
  if (id==='W16' && !hasEmotes(e.message))return false;
  if (['W09','W38'].includes(id) && e.kind==='donation' && e.amount)
    return c.layout?.showTips===true;
  if (['W09', 'W10', 'W16', 'W19', 'W20', 'W27', 'W38'].includes(id))
    return (
      e.kind === 'chat' &&
      (id !== 'W27' || (c.options.format === 'صف' && e.message.trim() === '!join')) &&
      (!c.options.hideCommands || !e.message.startsWith('!')) &&
      (!c.options.keyword || e.message.includes(c.options.keyword))
    );
  if (id === 'W23') return e.kind === 'song';
  if (!Object.hasOwn(alerts, e.kind)) return false;
  if (id === 'W01') {
    const r = c.rules[e.kind];
    return r.enabled && (e.amount?.value || 0) >= r.minAmount && (e.months || 0) >= r.minMonths;
  }
  const opt = c.options;
  if (id === 'W06' && opt.label !== 'رویدادهای اخیر')
    return e.kind === 'donation' || opt.label === 'تعداد رویدادها';
  if (opt?.event && opt.event !== 'همه' && alerts[e.kind][0] !== opt.event) return false;
  if (id === 'W02') {
    const relevant = {
      مبلغ: e.kind === 'donation',
      ماه: ['sub', 'resub'].includes(e.kind),
      سطح: e.actor?.tier > 0,
      تعداد: ['giftsub', 'giftsub_bulk', 'raid', 'host', 'platform_currency'].includes(e.kind),
    };
    return (opt.event !== 'همه' || relevant[opt.matchBy]) && !!variation(opt, e);
  }
  if (id === 'W04') return e.kind === 'donation' && !!e.message && (e.amount?.value || 0) >= opt.minimum;
  if (id === 'W07' && (e.amount?.value || 0) < opt.minimum) return false;
  if (id === 'W27') return false;
  if (id === 'W05')
    return (
      {
        حمایت: 'donation',
        ساب: 'sub',
        فالو: 'follow',
        'ارز پلتفرم': 'platform_currency',
        امتیاز: 'points_redeem',
      }[opt.source] === e.kind
    );
  if (id === 'W17')
    return (
      opt.timer === 'دوناتون' &&
      ['donation', 'follow', 'sub', 'resub', 'giftsub', 'giftsub_bulk', 'platform_currency'].includes(e.kind)
    );
  if (id === 'W35') return e.kind === 'donation';
  return ['W04', 'W06', 'W07', 'W08', 'W21', 'W22', 'W24', 'W25', 'W28', 'W32'].includes(id);
}
