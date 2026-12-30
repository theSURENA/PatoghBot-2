// Fictional preview-only stream session. No account records, provider calls,
// audio URLs, generated data writes or live stream identifiers belong here.
// Every event is marked test and carries a synthetic (non-platform) ID.
import { alerts, familyOf } from '../widget-engine/catalog.mjs';
const cast = [
  { displayName: 'آوا · مهتاب', badges: ['moderator'] },
  { displayName: 'Pixel & Pebble', badges: ['subscriber','top_chatter'] },
  { displayName: 'کیان · موج', badges: ['guest_streamer'] },
  { displayName: 'Nima · Cloud', badges: ['vip'] },
  { displayName: 'ترنم · آبی', badges: [] },
  { displayName: 'Moss & Moon', badges: ['subscriber'] },
  { displayName: 'رها · باران', badges: [] },
  { displayName: 'کیکو · دانه', badges: [] },
];
const entries = [
  'سلام، صدا و تصویر اوکیه؟ 👋',
  'GG! That was so close 😄',
  'چه دفاعی بود! تا آخرین ثانیه امیدوار بودم',
  'nice timing 🔥',
  'به تازه‌واردها خوش اومد می‌گم 💚',
  'این دست رو هم تیمی بریم؟',
  'حالا نوبت بازی بعدی شد؟',
  'همین تنظیم دوربین خوبه 👌',
  'a clean round, well played!',
  'اون حرکت آخر رو دوباره نشون بده 😅',
];
const donationMessages = [
  'برای یه استریم پرانرژی، خسته نباشی 💚',
  'امشب خیلی خوش گذشت. ادامه بده!',
  'برای بهتر شدن ستاپ استریم 🎉',
  'اینم حمایت کوچیک من، موفق باشی',
];
const donationAmounts = [185000, 74000, 320000, 49000, 125000, 560000];
const songTitles = [
  'چراغ‌های خیالی · گروه ساختگیِ شب',
  'مدار کاغذی · پروژهٔ فرضیِ ماه',
  'Sky in a Bottle · Imaginary Lantern',
];
// Only metadata for fictional tracks; no music is rendered or fetched.
export const SAMPLE_SONGS = Object.freeze([...songTitles]);
export const SAMPLE_CHAT_MESSAGES = Object.freeze([...entries]);
const valid = new Set([...Object.keys(alerts), 'chat', 'song']);
const indexOf = (input) => Number.isSafeInteger(input) && input >= 0 ? input % 1000 : 0;
function actorAt(i, chat = false) {
  const actor = cast[i % cast.length];
  return {displayName: actor.displayName, ...(chat ? {badges: [...actor.badges]} : {})};
}

export function sampleEvent(type = 'follow', index = 0, at = Date.now()) {
  const kind = valid.has(type) ? type : 'follow';
  const i = indexOf(index);
  const event = {
    id: 'demo-fixture-' + kind + '-' + i,
    source: 'test',
    kind,
    at: new Date(Number.isFinite(at) ? at : Date.now()).toISOString(),
    actor: actorAt(i, kind === 'chat'),
    message: '',
  };
  switch (kind) {
    case 'chat':
      event.message = entries[i % entries.length];
      event.operator = event.actor.badges.includes('moderator');
      break;
    case 'donation':
      event.amount = {value: donationAmounts[i % donationAmounts.length], currency: 'IRT'};
      event.message = donationMessages[i % donationMessages.length];
      break;
    case 'follow':
      event.message = i % 2 ? '' : 'تازه رسیدم، خوشحالم اینجام! ✨';
      break;
    case 'sub':
      event.months = 1;
      event.message = 'بالاخره عضو جمع شدم 💚';
      break;
    case 'resub':
      event.months = [4, 7, 2, 12][i % 4];
      event.message = 'یه ماه دیگه کنار هم!';
      break;
    case 'giftsub':
      event.count = 1;
      event.message = 'برای یکی از بچه‌های چت 🎁';
      break;
    case 'giftsub_bulk':
      event.count = [5, 3, 10, 2][i % 4];
      event.message = 'هدیه برای بچه‌های جمع!';
      break;
    case 'platform_currency':
      event.count = [75, 125, 250, 50][i % 4];
      event.reward = 'KICKs';
      break;
    case 'raid':
    case 'host':
      event.count = [24, 13, 46, 7][i % 4];
      event.message = 'از استریم خودمون اومدیم، سلام به همه! 👋';
      break;
    case 'points_redeem':
      event.reward = ['یه لیوان آب', 'انتخاب شکلک', 'استراحت کوتاه'][i % 3];
      event.count = 1;
      break;
    case 'membership':
      event.reward = 'عضو تازهٔ باشگاه';
      break;
    case 'level_up':
      event.count = [8, 12, 3, 16][i % 4];
      event.actor.tier = event.count;
      break;
    case 'streak':
      event.count = [5, 9, 4, 12][i % 4];
      break;
    case 'purchase':
      event.amount = {value: [45000, 89000, 135000][i % 3], currency: 'IRT'};
      event.reward = 'بستهٔ شکلک نمونه';
      break;
    case 'song':
      event.message = songTitles[i % songTitles.length];
      break;
    case 'custom':
      event.message = 'خوش اومدی! تا چند دقیقه دیگه شروع می‌کنیم ✨';
      break;
  }
  return event;
}

export function sampleChat(now = Date.now(), customText = '', count = 6) {
  const ages = [2, 8, 17, 24, 31, 43, 56, 65, 74, 89];
  return ages.slice(0, Math.max(1, Math.min(ages.length, count))).map((age, i) => {
    const event = sampleEvent('chat', i, now - age * 1000);
    if (!i && customText) event.message = customText;
    return event;
  });
}

export function sampleFeed(options = {}, now = Date.now()) {
  const types = ['donation', 'giftsub_bulk', 'follow', 'raid', 'resub','donation','points_redeem','sub'];
  const requested = Object.keys(alerts).find(kind => alerts[kind][0] === options.event);
  const minimum = Number(options.minimum) || 0;
  // A positive amount filter intentionally hides non-financial alerts.
  const kinds = requested ? Array(5).fill(requested) : minimum > 0 ? Array(5).fill('donation') : types;
  const ages = [5, 23, 48, 76, 108, 167, 215, 300];
  return kinds.map((kind, i) => {
    const event = sampleEvent(kind, i, now - ages[i] * 1000);
    if (kind === 'donation' && minimum > 0 && event.amount.value < minimum)
      event.amount.value = Math.ceil(minimum);
    return event;
  }).filter(e => !minimum || (e.amount?.value || 0) >= minimum)
    .slice(0, Math.max(1, Math.min(8, options.limit || 8)));
}

export function sampleReport(options = {}) {
  const periodSize = { جلسه: 4, امروز: 5, هفته: 7, ماه: 9, 'همهٔ زمان‌ها': 10 };
  const count = periodSize[options.period] || 4;
  const history = [0, 1, 2, 0, 3, 1, 4, 2, 5, 0].slice(0,count).map((i, n) => ({
    name: actorAt(i).displayName, amount: donationAmounts[n % donationAmounts.length], count: 1,
  }));
  if (options.label === 'تعداد رویدادها') return [{name:'رویداد', count:count*13+7}];
  if (options.label === 'مجموع حمایت') return [{name:'مجموع', count:history.length, amount:history.reduce((sum,r)=>sum+r.amount,0)}];
  if (options.label === 'آخرین حمایت') return history.slice(0,1);
  if (options.label === 'بزرگ‌ترین حمایت') return [...history].sort((a,b)=>b.amount-a.amount).slice(0,1);
  const groups = new Map();
  for (const item of history) {
    const old = groups.get(item.name);
    if (old) { old.amount += item.amount; old.count++; }
    else groups.set(item.name,{...item});
  }
  return [...groups.values()].sort((a,b)=>b.amount-a.amount||b.count-a.count).slice(0, options.limit || 8);
}

// Adapt only a passive preview/test fixture to its widget type. User-entered
// titles, options, custom chat text and manual playlists remain authoritative.
export function sampleForWidget(widget, requested, index = 0, now = Date.now(), options = {}) {
  const kind = familyOf(widget);
  const fallback = {
    W00: 'custom', W04: 'donation', W09: 'chat', W10: 'chat', W16: 'chat',
    W23: 'song', W38: 'chat',
  }[kind];
  const reportKind=kind==='W06'&&options.label&&options.label!=='رویدادهای اخیر'?'donation':null;
  const event = sampleEvent(fallback || reportKind || requested, index, now);
  if (kind === 'W16') event.message = '💚 ✨ 🎉 🔥';
  if (kind === 'W10') event.message = 'قوانین چت: احترام متقابل و بدون اسپم 💚';
  if (kind === 'W04' && Number(options.minimum)>event.amount.value) event.amount.value = Number(options.minimum);
  if (kind === 'W23' && typeof options.list === 'string' && options.list.trim()) {
    const tracks = options.list.split('\n').map(s=>s.trim()).filter(Boolean);
    event.message = tracks[indexOf(index)%tracks.length];
  }
  return event;
}

export function sampleList(kind, format) {
  if (kind === 'W27' && format === 'وظایف') return ['آماده‌کردن بازی بعدی','چک کردن صدا','پاسخ به سؤال چت','وقفهٔ کوتاه'];
  if (kind === 'W27' && format === 'بینگو') return ['برد تیمی','نجات لحظهٔ آخر','سه راند پشت سر هم','جواب درست','برای شادی GG!'];
  if (kind === 'W17') return ['تنظیمات تصویر','یک دست بازی','پاسخ به سؤال‌ها','استراحت'];
  return cast.slice(0,7).map(a=>a.displayName);
}

export function sampleProgress(kind, scenario = 'mid') {
  if (scenario === 'start') return 0;
  if (scenario === 'end') return 1;
  return ({ W05: .64, W21: .48, W22: .67, W35: .58 })[familyOf(kind)] || .42;
}

export function samplePoll(labels, scenario = 'mid') {
  const options = labels.length === 2 && labels[0] === 'گزینهٔ اول' && labels[1] === 'گزینهٔ دوم'
    ? ['ادامهٔ همین بازی','یک دست بازی جدید'] : labels;
  const votes = options.map((_, i) => scenario === 'start' ? 0 : [28,19,7,4,3,2,1,1][i] || 1);
  const sum = votes.reduce((a,b)=>a+b,0);
  const exact = votes.map(n=>sum ? n*100/sum : 0);
  const percentages = exact.map(Math.floor);
  let rest = sum ? 100 - percentages.reduce((a,b)=>a+b,0) : 0;
  const fractions = exact.map((n,i)=>({i,f:n-percentages[i]})).sort((a,b)=>b.f-a.f||a.i-b.i);
  for (const {i} of fractions) if (rest-- > 0) percentages[i]++;
  return options.map((label,i)=>({label,votes:votes[i],percent:percentages[i]}));
}

export function sampleTimerConfig(config, scenario) {
  const o = config.options;
  if (scenario !== 'mid' || o.start || o.elapsed || o.trigger !== 'دستی') return config;
  const elapsed = o.timer==='کرنومتر' ? 83 : Math.max(0,Math.floor(o.seconds*.3));
  return {...config,options:{...o,elapsed}};
}

export function sampleEvents(kind,event,chat,type,options) {
  if (['W09','W38'].includes(kind)) return [...chat];
  if (event?.source==='test') return [event];
  if (['W06','W07','W25','W24'].includes(kind)) return sampleFeed(options);
  return [sampleForWidget(kind,type,0,Date.now(),options)];
}

export function sampleValue(kind,o,total,scenario) {
  const count=o.count||0;
  return count+(!total&&!count ? Math.round((o.target||10)*sampleProgress(kind,scenario)) : total);
}

export function sampleDraw(kind,choices,draw,scenario,num) {
  if (kind==='W20' && scenario!=='end' && !draw) return num(choices.length)+' شرکت‌کننده';
  return (kind==='W20'?'برنده · ':'')+choices[draw%choices.length];
}

export function sampleCounter(o,total,scenario){return !total&&!o.count&&scenario!=='start'?7:total}
export function sampleTimerText(c,scenario,run,opened,total,render) {
  if(scenario==='end')return c.options.finish;
  const config=run?{...c,options:{...c.options,start:opened}}:sampleTimerConfig(c,scenario);
  return render(config,Date.now(),total,opened);
}
