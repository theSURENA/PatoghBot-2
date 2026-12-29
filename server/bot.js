const crypto = require('crypto');
const db = require('./db');
const kick = require('./kick');
const realtime = require('./realtime');
const { log } = require('./log');
const { httpError } = require('./errors');
const { dayKey, getChannel, getSettings, isBotEnabled, isFeatureEnabled, isKnownStreamer } = require('./channels');
const { planOfChannel } = require('./plans');
const rewards = require('./rewards');
const points = require('./points');
const knownBots = require('./known-bots');
const liveData = require('./live-data');
const rates = require('./rates');
const weather = require('./weather');
const { FunStore } = require('./commands/fun');
let funData;
try { funData = require('./data/fun.json'); } catch { funData = { eightBall: [], jokes: [], riddles: [], trivia: [] }; }
const rafflesPolls = require('./raffles-polls');
const social = require('./social');
const adminStore = require('./admin-store');
const bugReports = require('./bug-reports');
const songs = require('./songs');
const youtube = require('./youtube');
const directory = require('./streamer-directory');
const engagement = require('./engagement');
const variables = require('./variables');
const customCommands = require('./custom-commands');

// The bot account sends and deletes chat as a moderator the streamer added in their own chat.
const cooldowns = new Map();
const builtinCooldowns = new Map();
const guessGames = new Map();

// Fun content is per-channel: each channel gets its own FunStore, so a
// riddle/trivia asked in one channel never leaks into another. Cycles
// are in-memory (persisted fun-state from an earlier single-channel bot
// was deliberately not ported); a restart reshuffles them.
const funStores = new Map();
function funFor(channelId) {
  let store = funStores.get(channelId);
  if (!store) {
    store = new FunStore(funData);
    funStores.set(channelId, store);
  }
  return store;
}

// Award points for a game win (riddle/trivia). Only when the loyalty
// feature is on and the user already has a row; returns the amount
// actually awarded (0 when loyalty is off).
function awardGamePoints(channelId, sender, settings, amount, note) {
  if (!isFeatureEnabled(settings, 'loyalty')) return 0;
  const row = db.prepare('SELECT kick_user_id FROM users WHERE channel_id = ? AND kick_user_id = ?').get(channelId, sender.id);
  if (!row) return 0;
  db.prepare('UPDATE users SET points = points + ?, experience = experience + ? WHERE channel_id = ? AND kick_user_id = ?')
    .run(amount, amount, channelId, sender.id);
  db.prepare('INSERT INTO point_transactions (channel_id, kick_user_id, delta, type, note, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .run(channelId, sender.id, amount, 'earn', note, Date.now());
  return amount;
}

// §1: when the bot is explicitly NOT a moderator, commands must not stay silent —
// the bot explains why instead of answering, at most once per channel per 10 minutes.
// An inconclusive ('unknown') status never blocks a command; the status is re-checked
// on server start, every 30 minutes, on login and from the connections page.
const NOT_MOD_EXPLAIN_MS = 10 * 60e3;
const NOT_MOD_EXPLAIN_TEXT = 'هنوز مادریتورم نکرده‌ای — دستور /mod PATOGHbot را در چت بزن تا دستورها جواب داده شوند.';
const notModExplainedAt = new Map();

const LOYALTY_COMMANDS = new Set([
  'points', 'level', 'streak', 'tickets', 'watchtime',
  'top', 'topxp', 'topstreak', 'topwatchtime', 'give', 'shop', 'buy', 'rank', 'gamble',
]);
const RAFFLE_POLL_COMMANDS = new Set(['enter', 'vote', 'rafflecmd', 'pollcmd']);
const LIVE_RATE_COMMANDS = new Set(['usd', 'eur', 'coin', 'usdt', 'btc', 'eth', 'weather', 'date']);
const SONG_COMMANDS = new Set(['songrequest', 'currentsong', 'songqueue', 'songskip', 'wrongsong', 'songpause', 'songresume', 'songvol', 'songstop']);
const DROP_COMMANDS = new Set(['pdrops']);
const PREDICTION_COMMANDS = new Set(['bet']);
const QUEUE_COMMANDS = new Set(['joinq', 'leaveq', 'posq', 'queuecmd']);

const channelLinks = require('./channel-links');
const BUILTIN_CATALOG = [
  { key: 'socials', name: 'شبکه‌ها', aliases: ['socials', 'شبکه', 'لینک‌ها', 'links'], role: 'all', category: 'عمومی', description: 'لینک‌های عمومی شبکه‌های اجتماعی کانال', example: '!شبکه‌ها' },
  { key: 'messages', name: 'پیام‌هایم', aliases: ['messages', 'پیامهایم', 'چت‌هایم'], role: 'all', category: 'وفاداری', description: 'تعداد پیام‌های من در این کانال', example: '!پیام‌هایم' },
  { key: 'commands', name: 'راهنما', aliases: ['help', 'دستورات', 'commands'], role: 'all', category: 'عمومی', description: 'فهرست دستورهای فعال کانال', example: '!راهنما' },
  { key: 'weather', name: 'هوا', aliases: ['آب‌وهوا', 'ابوهوا', 'weather'], role: 'all', category: 'نرخ و آب‌وهوا', description: 'وضعیت آب‌وهوای شهر دلخواه (پیش‌فرض تهران)', example: '!هوا تهران' },
  { key: 'usd', name: 'دلار', aliases: ['usd', 'dollar'], role: 'all', category: 'نرخ و آب‌وهوا', description: 'نرخ لحظه‌ای دلار (تومان) از منبع بازار', example: '!دلار' },
  { key: 'eur', name: 'یورو', aliases: ['eur', 'euro'], role: 'all', category: 'نرخ و آب‌وهوا', description: 'نرخ لحظه‌ای یورو (تومان) از منبع بازار', example: '!یورو' },
  { key: 'coin', name: 'نرخ‌سکه', aliases: ['coin', 'طلا', 'gold'], role: 'all', category: 'نرخ و آب‌وهوا', description: 'نرخ لحظه‌ای سکه امامی و گرم طلای ۱۸ عیار', example: '!نرخ‌سکه' },
  { key: 'usdt', name: 'تتر', aliases: ['usdt', 'tether'], role: 'all', category: 'نرخ و آب‌وهوا', description: 'نرخ لحظه‌ای تتر (تومان)', example: '!تتر' },
  { key: 'btc', name: 'بیت‌کوین', aliases: ['btc', 'bitcoin', 'بیتکوین'], role: 'all', category: 'نرخ و آب‌وهوا', description: 'قیمت لحظه‌ای بیت‌کوین (تومان و دلار)', example: '!بیت‌کوین' },
  { key: 'eth', name: 'اتریوم', aliases: ['eth', 'ethereum'], role: 'all', category: 'نرخ و آب‌وهوا', description: 'قیمت لحظه‌ای اتریوم (تومان و دلار)', example: '!اتریوم' },
  { key: 'date', name: 'تاریخ', aliases: ['date'], role: 'all', category: 'نرخ و آب‌وهوا', description: 'تاریخ شمسی امروز به وقت تهران', example: '!تاریخ' },
  { key: 'points', name: 'سکه', aliases: ['points'], role: 'all', category: 'وفاداری', description: 'سکه و استریک خودتان یا کاربر منشن‌شده', example: '!سکه @user' },
  { key: 'rank', name: 'رتبه', aliases: ['رنک', 'rank'], role: 'all', category: 'وفاداری', description: 'جایگاه فعلی شما در لیدربورد کانال', example: '!رتبه' },
  { key: 'level', name: 'سطح', aliases: ['level', 'تجربه', 'xp'], role: 'all', category: 'وفاداری', description: 'سطح و تجربهٔ فعلی و XP مورد نیاز تا سطح بعد', example: '!سطح' },
  { key: 'streak', name: 'استریک', aliases: ['streak'], role: 'all', category: 'وفاداری', description: 'تعداد شب‌های پیاپی حضور در استریم', example: '!استریک' },
  { key: 'tickets', name: 'بلیت', aliases: ['tickets'], role: 'all', category: 'وفاداری', description: 'تعداد بلیت تماشای فعال در چت', example: '!بلیت' },
  { key: 'watchtime', name: 'تماشا', aliases: ['watchtime'], role: 'all', category: 'وفاداری', description: 'تخمین حضور فعال در چت استریم', example: '!تماشا' },
  { key: 'top', name: 'برتر', aliases: ['top'], role: 'all', category: 'وفاداری', description: '۳ نفر برتر سکه در کانال', example: '!top' },
  { key: 'topxp', name: 'topxp', aliases: ['toplevel','برترتجربه','برترین‌سطح'], role: 'all', category: 'وفاداری', description: '۳ نفر برتر تجربه و سطح', example: '!topxp' },
  { key: 'topstreak', name: 'topstreak', aliases: ['برتراستریک'], role: 'all', category: 'وفاداری', description: '۳ نفر برتر استریک روزانه', example: '!topstreak' },
  { key: 'topwatchtime', name: 'topwatchtime', aliases: ['برترتماشا'], role: 'all', category: 'وفاداری', description: '۳ نفر برتر حضور فعال', example: '!topwatchtime' },
  { key: 'give', name: 'انتقال', aliases: ['give'], role: 'broadcaster', category: 'وفاداری', description: 'انتقال سکه فقط توسط استریمر (حداکثر ۱۰۰۰)', example: '!give @user 50' },
  { key: 'shop', name: 'فروشگاه', aliases: ['shop'], role: 'all', category: 'وفاداری', description: 'مشاهده جایزه‌های سکه‌ای کانال', example: '!فروشگاه' },
  { key: 'buy', name: 'خرید', aliases: ['buy'], role: 'all', category: 'وفاداری', description: 'درخواست خرید جایزه با شماره ردیف', example: '!buy 1' },
  { key: 'status', name: 'وضعیت', aliases: ['status'], role: 'all', category: 'استریم', description: 'خلاصه وضعیت آنلاین/آفلاین، عنوان، کتگوری و بینندگان', example: '!وضعیت' },
  { key: 'goal', name: 'هدف', aliases: ['goal'], role: 'all', category: 'استریم', description: 'پیشرفت فعلی هدف دونیت کانال', example: '!هدف' },
  { key: 'donate', name: 'دونیت', aliases: ['donate', 'حمایت'], role: 'all', category: 'استریم', description: 'لینک‌های ثبت‌شدهٔ دونوفا و ریمیت', example: '!دونیت' },
  { key: 'promise',name:'قول',aliases:['ghol','promise'],role:'all',category:'استریم',description:'ثبت پیشنهاد با تأیید تیم پخش',example:'!قول بازی بعدی' },
  { key: 'clip', name: 'کلیپ', aliases: ['clip'], role: 'all', category: 'استریم', description: 'نشانی کانال و ثبت لحظه برای ساخت کلیپ', example: '!کلیپ' },
  { key: 'title', name: 'عنوان', aliases: ['title'], role: 'all', category: 'استریم', description: 'نمایش عنوان فعلی استریم', example: '!عنوان' },
  { key: 'category', name: 'کتگوری', aliases: ['category', 'game','بازی','دسته'], role: 'all', category: 'استریم', description: 'نمایش کتگوری فعلی استریم', example: '!کتگوری' },
  { key: 'viewers', name: 'بیننده', aliases: ['بینندگان', 'viewers'], role: 'all', category: 'استریم', description: 'تعداد بینندگان فعلی استریم', example: '!بیننده' },
  { key: 'uptime', name: 'uptime', aliases: ['مدت','آپتایم','زمان‌پخش'], role: 'all', category: 'استریم', description: 'مدت زمان سپری‌شده از شروع استریم', example: '!uptime' },
  { key: 'timer', name: 'تایمر', aliases: ['timer', 'یادآور'], role: 'moderator', category: 'ابزار', description: 'یادآور خودکار در چت پس از N دقیقه (برای ماد و استریمر)', example: '!تایمر 5 استراحت کوتاه' },
  { key: 'shoutout', name: 'so', aliases: ['شات‌اوت', 'شاتاوت', 'shoutout'], role: 'moderator', category: 'استریم', description: 'معرفی یک استریمر دیگر در چت با پیوند کانالش (فقط ماد و استریمر)', example: '!so @username' },
  { key: 'enter', name: 'شرکت', aliases: ['enter'], role: 'all', category: 'تعامل و سرگرمی', description: 'ثبت‌نام در قرعه‌کشی فعال کانال', example: 'شرکت' },
  { key: 'vote', name: 'رای', aliases: ['رأی', 'vote'], role: 'all', category: 'تعامل و سرگرمی', description: 'ثبت رأی در نظرسنجی زنده با شماره گزینه', example: '!رای 1' },
  { key: 'rafflecmd', name: 'قرعه‌کشی', aliases: ['قرعه', 'raffle'], role: 'all', category: 'تعامل و سرگرمی', description: 'وضعیت قرعه‌کشی یا مدیریت شروع/برنده‌کشی توسط مادریتور', example: '!قرعه‌کشی جایزه' },
  { key: 'pollcmd', name: 'نظرسنجی', aliases: ['poll'], role: 'all', category: 'تعامل و سرگرمی', description: 'وضعیت نظرسنجی یا ساخت نظرسنجی سریع با | توسط مادریتور', example: '!نظرسنجی بازی؟ | GTA | CS2' },
  { key: 'guess', name: 'حدس', aliases: ['guess'], role: 'all', category: 'تعامل و سرگرمی', description: 'بازی حدس عدد بین ۱ تا ۱۰۰ در چت', example: '!حدس 42' },
  { key: 'poem', name: 'شعر', aliases: ['حافظ', 'poem'], role: 'all', category: 'تعامل و سرگرمی', description: 'یک بیت شعر فارسی تصادفی', example: '!شعر' },
  { key: 'fortune', name: 'فال', aliases: ['fortune', 'تاروت'], role: 'all', category: 'تعامل و سرگرمی', description: 'فال و پیام تصادفی برای حال‌وهوای چت', example: '!فال' },
  { key: 'luck', name: 'شانس', aliases: ['luck'], role: 'all', category: 'تعامل و سرگرمی', description: 'درصد شانس امروز شما در استریم', example: '!شانس' },
  { key: 'quote', name: 'نقل‌قول', aliases: ['نقل', 'نقلقول', 'quote'], role: 'all', category: 'تعامل و سرگرمی', description: 'جمله و نقل‌قول تصادفی', example: '!نقل‌قول' },
  { key: '8ball', name: '8ball', aliases: ['magicball','گوی','گوی‌جادویی'], role: 'all', category: 'تعامل و سرگرمی', description: 'پاسخ تصادفی به سؤال بله/خیر', example: '!8ball امشب می‌بریم؟' },
  { key: 'joke', name: 'لطیفه', aliases: ['جوک', 'joke'], role: 'all', category: 'تعامل و سرگرمی', description: 'جوک و لطیفه تصادفی استریم', example: '!لطیفه' },
  { key: 'riddle', name: 'معما', aliases: ['riddle'], role: 'all', category: 'تعامل و سرگرمی', description: 'طرح معما و پاسخ با !معما جواب', example: '!معما' },
  { key: 'riddleAnswer', name: 'جواب', aliases: ['answer', 'پاسخ'], role: 'all', category: 'تعامل و سرگرمی', description: 'نمایش جواب معمای فعال کانال', example: '!جواب' },
  { key: 'trivia', name: 'تریویا', aliases: ['trivia'], role: 'all', category: 'تعامل و سرگرمی', description: 'سؤال اطلاعات عمومی؛ اولین جواب درست ۱۰ سکه می‌گیرد', example: '!تریویا' },
  { key: 'duel', name: 'دوئل', aliases: ['duel'], role: 'all', category: 'تعامل و سرگرمی', description: 'دوئل تصادفی با یک چتر دیگر', example: '!دوئل @user' },
  { key: 'rps', name: 'سنگ', aliases: ['rps'], role: 'all', category: 'تعامل و سرگرمی', description: 'سنگ، کاغذ، قیچی با ربات', example: '!سنگ سنگ' },
  { key: 'roll', name: 'تاس', aliases: ['roll'], role: 'all', category: 'تعامل و سرگرمی', description: 'تاس تصادفی بین ۱ تا عدد دلخواه (پیش‌فرض ۱۰۰)', example: '!تاس 100' },
  { key: 'gamble', name: 'شرط', aliases: ['gamble'], role: 'all', category: 'تعامل و سرگرمی', description: 'شرط سکه‌ای با تاس ۱ تا ۱۰۰ (حداکثر ۱۰۰۰)', example: '!شرط 10' },
  { key: 'bug', name: 'باگ', aliases: ['bug', 'گزارش'], role: 'all', category: 'عمومی', description: 'گزارش باگ به تیم پاتوق‌بات با زمینه‌ی چت (برای هر بیننده)', example: '!باگ دستور دلار جواب نمی‌ده' },
  { key: 'user', name: 'کاربر', aliases: ['user', 'profile', 'پروفایل'], role: 'all', category: 'وفاداری', description: 'کارت پروفایل: سکه، رتبه، سطح و استریک', example: '!کاربر @user' },
  { key: 'songrequest', name: 'آهنگ', aliases: ['play', 'sr', 'درخواست‌آهنگ', 'درخواست'], role: 'all', category: 'صف آهنگ', description: 'درخواست آهنگ با نام آهنگ و خواننده', example: '!آهنگ نام خواننده نام آهنگ' },
  { key: 'currentsong', name: 'آهنگ‌فعلی', aliases: ['song', 'currentsong', 'الان‌چی‌پخش‌میشه'], role: 'all', category: 'صف آهنگ', description: 'آهنگ در حال پخش و درخواست‌دهنده‌اش', example: '!آهنگ‌فعلی' },
  { key: 'songqueue', name: 'صف‌آهنگ', aliases: ['queue', 'صف', 'songs'], role: 'all', category: 'صف آهنگ', description: 'فهرست صف آهنگ', example: '!صف‌آهنگ' },
  { key: 'songskip', name: 'ردکن', aliases: ['skip', 'اسکیپ'], role: 'all', category: 'صف آهنگ', description: 'رد کردن آهنگ فعلی (درخواست‌دهنده و ماد فوری، بقیه با رأی)', example: '!ردکن' },
  { key: 'wrongsong', name: 'اشتباه‌شد', aliases: ['wrongsong'], role: 'all', category: 'صف آهنگ', description: 'حذف آخرین آهنگ درخواستی خودتان از صف', example: '!اشتباه‌شد' },
  { key: 'songpause', name: 'توقف‌آهنگ', aliases: ['songpause'], role: 'moderator', category: 'صف آهنگ', description: 'توقف موقت پخش آهنگ (ماد و استریمر)', example: '!توقف‌آهنگ' },
  { key: 'songresume', name: 'ادامه‌آهنگ', aliases: ['songresume'], role: 'moderator', category: 'صف آهنگ', description: 'ادامه پخش آهنگ (ماد و استریمر)', example: '!ادامه‌آهنگ' },
  { key: 'songvol', name: 'صدای‌آهنگ', aliases: ['songvol', 'volume'], role: 'moderator', category: 'صف آهنگ', description: 'تنظیم صدای پخش آهنگ از ۰ تا ۱۰۰ (ماد و استریمر)', example: '!صدای‌آهنگ 60' },
  { key: 'songstop', name: 'قطع‌آهنگ', aliases: ['songstop'], role: 'moderator', category: 'صف آهنگ', description: 'قطع پخش و خالی‌کردن صف آهنگ (ماد و استریمر)', example: '!قطع‌آهنگ' },
  { key: 'followage', name: 'followage', aliases: ['فالوایج', 'فالوایح', 'ازکی‌فالو'], role: 'all', category: 'استریم', description: 'از کی کانال را فالو کرده‌ای (از رویداد فالو یا اولین حضور در چت)', example: '!followage' },
  { key: 'followers', name: 'فالوورها', aliases: ['followers', 'فالوور'], role: 'all', category: 'استریم', description: 'تعداد فالوورهای کانال', example: '!فالوورها' },
  { key: 'pdrops', name: 'دراپ', aliases: ['pdrops', 'pointdrop'], role: 'moderator', category: 'تعامل و سرگرمی', description: 'دراپ سکه: ماد شروع می‌کند، بیننده‌ها با دستور دریافت می‌گیرند', example: '!دراپ 100 5' },
  { key: 'bet', name: 'پیش‌بینی', aliases: ['bet', 'prediction'], role: 'all', category: 'تعامل و سرگرمی', description: 'پیش‌بینی با سکه: ساخت با ماد، شرط با بیننده‌ها، پرداخت متناسب', example: '!پیش‌بینی 1 50' },
  { key: 'joinq', name: 'ورودصف', aliases: ['joinq', 'ورودبه‌صف'], role: 'all', category: 'تعامل و سرگرمی', description: 'ورود به صف بیننده‌ها (بازی با بیننده و…)', example: '!ورودصف' },
  { key: 'leaveq', name: 'خروج‌ازصف', aliases: ['leaveq'], role: 'all', category: 'تعامل و سرگرمی', description: 'خروج از صف بیننده‌ها', example: '!خروج‌ازصف' },
  { key: 'posq', name: 'جای‌صف', aliases: ['posq', 'موقعیت‌صف'], role: 'all', category: 'تعامل و سرگرمی', description: 'جایگاه شما در صف بیننده‌ها', example: '!جای‌صف' },
  { key: 'queuecmd', name: 'مدیریت‌صف', aliases: ['queuecmd', 'openq', 'closeq', 'nextq'], role: 'moderator', category: 'تعامل و سرگرمی', description: 'باز/بسته‌کردن صف و صدا زدن نفر بعد (ماد و استریمر)', example: '!مدیریت‌صف باز' },
  { key: 'addcom', name: 'addcom', aliases: ['ساخت‌دستور'], role: 'moderator', category: 'ابزار', description: 'ساخت دستور سفارشی از داخل چت با متغیرها (ماد و استریمر)', example: '!addcom سلام درود $(sender)' },
  { key: 'editcom', name: 'editcom', aliases: ['ویرایش‌دستور'], role: 'moderator', category: 'ابزار', description: 'ویرایش دستور سفارشی از داخل چت (ماد و استریمر)', example: '!editcom سلام پاسخ تازه' },
  { key: 'delcom', name: 'delcom', aliases: ['حذف‌دستور'], role: 'moderator', category: 'ابزار', description: 'حذف دستور سفارشی از داخل چت (ماد و استریمر)', example: '!delcom سلام' },
];

const POEMS = [
  'شب تاریک و بیم موج و گردابی چنین هایل · کجا دانند حال ما سبکباران ساحل‌ها — حافظ',
  'بنی‌آدم اعضای یک پیکرند · که در آفرینش ز یک گوهرند — سعدی',
  'تا در طلب گوهر کانی، کانی · تا در هوس لقمه نانی، نانی — مولانا',
  'گر دست دهد ز مغز گندم نانی · وز می دو منی ز گوسفندی رانی — خیام',
  'در ناامیدی بسی امید است · پایان شب سیه سپید است — نظامی',
  'توانا بود هر که دانا بود · ز دانش دل پیر برنا بود — فردوسی',
  'ای که دستت می‌رسد کاری بکن · پیش از آن کز تو نیاید هیچ کار — سعدی',
  'به جهان خرم از آنم که جهان خرم از اوست · عاشقم بر همه عالم که همه عالم از اوست — سعدی',
  'از دی که گذشت هیچ از او یاد مکن · فردا که نیامده‌ست فریاد مکن — خیام',
  'بیا تا گل برافشانیم و می در ساغر اندازیم · فلک را سقف بشکافیم و طرحی نو دراندازیم — حافظ',
  'تو مپندار که مجنون سر خود مجنون شد · از سمک تا به سماکش کشش چرخ کشید — مولانا',
  'هر که در این بزم مقرب‌تر است · جام بلا بیشترش می‌دهند — حافظ',
  'دل هر که صافی شد ز غبار هوا · آینه‌ی غیب‌نما شود از صفا — عطار',
  'چو ایران نباشد تن من مباد · بدین بوم و بر زنده یک تن مباد — فردوسی',
];

const FORTUNES = [
  'امروز ستاره بختت روشن است؛ یه ریسک هوشمندانه نتیجه خوبی می‌ده.',
  'خبر خوب نزدیکه؛ صبر و تمرکزت توی بازی و کار جواب می‌ده.',
  'امروز وقت همکاری و حال خوبه؛ با رفقات هماهنگ شو.',
  'یه اتفاق غافلگیرکننده توی چت منتظرته؛ آماده باش!',
  'انرژی مثبتت امروز جمع رو گرم نگه می‌داره.',
];

const QUOTES = [
  'پیروزی بزرگ از قدم‌های کوچیک ولی مداوم ساخته می‌شه.',
  'مهم نیست چند بار باختی؛ مهم اینه با تجربه بیشتر برگردی.',
  'بهترین استریم‌ها اونایی هستن که حال چت خوبه.',
  'تمرکز روی مسیر، نتیجه رو خودش به دنبال میاره.',
  'کار تیمی همیشه از بازی انفرادی قوی‌تره.',
];

const BUILTIN_COMMANDS = new Map();
for (const entry of BUILTIN_CATALOG) {
  BUILTIN_COMMANDS.set(entry.name.toLowerCase(), entry.key);
  for (const alias of entry.aliases) {
    BUILTIN_COMMANDS.set(alias.toLowerCase(), entry.key);
  }
}

function builtinCatalogFor(channelId) {
  const settings = getSettings(channelId);
  const overrides = settings.builtin_overrides && typeof settings.builtin_overrides === 'object'
    ? settings.builtin_overrides
    : {};
  const prefix = settings.prefix || '!';
  const items = BUILTIN_CATALOG.map((item) => {
    const ov = overrides[item.key] || {};
    return {
      ...item,
      prefix,
      enabled: ov.enabled !== false,
      cooldown_sec: Number.isInteger(ov.cooldown_sec) ? ov.cooldown_sec : 5,
      required_role: ov.required_role || item.role || 'all',
    };
  });
  // Social commands exist only while the streamer saved an account on that
  // network (several per platform list in one reply); they appear in
  // !راهنما and the dashboard automatically.
  for (const s of social.socialCommandsFor(settings)) {
    const saved = settings.builtin_overrides?.[s.key] || {};
    items.push({
      key: s.key,
      name: s.commands[1] || s.commands[0],
      aliases: s.commands,
      role: 'all',
      category: 'شبکه‌های اجتماعی',
      description: `${s.label} استریمر: ${s.accounts.map((a) => a.url || `@${a.handle}`).join(' | ')}`,
      example: `!${s.commands[0]}`,
      prefix,
      enabled: saved.enabled !== false,
      cooldown_sec: saved.cooldown_sec ?? 0,
      required_role: saved.required_role || 'all',
    });
  }
  return items;
}

function quota(channel) {
  const used = db.prepare('SELECT bot_messages FROM usage WHERE channel_id = ? AND day = ?').get(channel.id, dayKey())?.bot_messages || 0;
  return { used, limit: planOfChannel(channel).botMessagesPerDay };
}

// Loud logs are throttled per channel+key so a persistent failure (a
// wrong bot account, a disabled bot, a failing send) is visible in the
// logs without one line per chat message. First occurrence always logs.
const loudLogAt = new Map();
function logLoudOnce(channelId, key, level, source, message, windowMs = 60e3) {
  const k = `${channelId}:${key}`;
  const now = Date.now();
  if (now - (loudLogAt.get(k) || 0) < windowMs) return;
  loudLogAt.set(k, now);
  log(level, source, message, channelId);
}

// HARD RULE: command replies (and deletes) go out ONLY from the
// PATOGHbot account, with ONLY the bot's own OAuth token. The stored
// bot_account row is not trusted on its own — the OAuth callback can
// store any account the user logs in with. Refuses loudly when the
// stored account is not PATOGHbot, or is the streamer of this channel.
function assertBotIdentity(channelId) {
  const botRow = db.prepare('SELECT kick_user_id, username, access_token FROM bot_account WHERE id = 1').get() || null;
  const problem = knownBots.botIdentityProblem(botRow, channelId);
  if (!problem) return;
  if (problem === 'not_connected') return; // kick.api throws the 409 below
  const detail = problem === 'is_streamer'
    ? 'حساب ربات همان حساب استریمر است'
    : `حساب ربات «${botRow?.username || '؟'}» است، نه PATOGHbot`;
  logLoudOnce(channelId, `bot_identity:${problem}`, 'error', 'bot',
    `${detail} — پیام با حساب ربات فرستاده نشد؛ حساب PATOGHbot را در داشبورد دوباره متصل کنید`, 10 * 60e3);
  throw httpError(409, 'حساب ربات درست متصل نیست — حساب PATOGHbot را در داشبورد دوباره متصل کنید');
}

// The id to exclude from leaderboards: only the genuine bot account.
// A misconfigured bot_account (the streamer) must never be excluded
// from their own channel's leaderboard.
function botExclusionId() {
  const row = knownBots.validBotRow(db.prepare('SELECT kick_user_id, username FROM bot_account WHERE id = 1').get() || null);
  return row ? Number(row.kick_user_id) : -1;
}

function topChatterOf(channelId) {
  const session = db.prepare('SELECT id FROM stream_sessions WHERE channel_id = ? AND ended_at IS NULL ORDER BY id DESC LIMIT 1').get(channelId);
  if (!session) return null;
  const botRow = knownBots.validBotRow(db.prepare('SELECT kick_user_id, username FROM bot_account WHERE id = 1').get() || null);
  const rows = db.prepare('SELECT kick_user_id, username, message_count FROM session_chatter_stats WHERE session_id = ? AND message_count > 0 ORDER BY message_count DESC, updated_at ASC LIMIT 10').all(session.id);
  const top = rows.find((row) => !knownBots.isKnownBot(row.username, row.kick_user_id, botRow, []));
  return top ? Number(top.kick_user_id) : null;
}

// Channel slug cache for the guest-streamer owner check (slugs rarely
// change; a stale entry only affects the «استریمر مهمان» badge).
const channelSlugCache = new Map();
function channelSlugOf(channelId) {
  const id = Number(channelId);
  if (!Number.isSafeInteger(id) || id <= 0) return '';
  if (!channelSlugCache.has(id)) {
    channelSlugCache.set(id, String(getChannel(id)?.slug || '').toLowerCase());
  }
  return channelSlugCache.get(id);
}

function toChatView(r, ctx = null) {
  let rawBadges = [];
  try { rawBadges = JSON.parse(r.badges || '[]'); } catch { rawBadges = []; }
  const safeCtx = ctx && typeof ctx === 'object' && !Array.isArray(ctx) ? ctx : {};
  // Only a genuine bot account may badge anyone as the bot: when the
  // stored bot_account is the streamer, the raw row would badge the
  // streamer as 'bot' in the cockpit — the exact identity confusion
  // reported from the live channel.
  const rawBotRow = safeCtx.botRow !== undefined ? safeCtx.botRow : (db.prepare('SELECT kick_user_id, username FROM bot_account WHERE id = 1').get() || null);
  const botRow = knownBots.validBotRowForChannel(rawBotRow, r.channel_id);
  const streamerUsernames = safeCtx.streamerUsernames !== undefined ? safeCtx.streamerUsernames : (getSettings(r.channel_id).streamer_usernames || []);
  const topChatterId = safeCtx.topChatterId !== undefined ? safeCtx.topChatterId : null;
  const knownStreamer = safeCtx.knownStreamer !== undefined ? safeCtx.knownStreamer : isKnownStreamer(r.sender_id, r.username);
  // «استریمر مهمان»: a Persian Kick streamer from the directory visiting
  // this chat (never the channel owner). In-memory lookup, no DB query.
  const guest = directory.guestFields(r.username, {
    senderId: r.sender_id,
    ownerId: r.channel_id,
    ownerSlug: safeCtx.channelSlug !== undefined ? safeCtx.channelSlug : channelSlugOf(r.channel_id),
    knownStreamer,
  });
  const isTopChatter = !!(topChatterId && Number(r.sender_id) === Number(topChatterId));
  const badges = knownBots.normalizeBadges(rawBadges, {
    channelId: r.channel_id,
    senderId: r.sender_id,
    username: r.username,
    streamerUsernames,
    // A guest streamer gets the «استریمر مهمان» pill instead of the plain
    // broadcaster badge — never both.
    knownStreamer: guest.guest_streamer ? false : knownStreamer,
    isTopChatter,
    botRow,
  });
  return {
    id: r.id,
    sender_id: r.sender_id,
    username: r.username,
    color: r.color,
    // Directory exclusion only blocks guest badge + listing; real badges show.
    badges,
    ...knownBots.kickLevelFields(badges),
    ...guest,
    content: r.content,
    reply_to_id: r.reply_to_id || null,
    reply_to_username: r.reply_to_username || null,
    reply_to_content: r.reply_to_content || null,
    flagged: !!r.flagged,
    flag_reason: r.flag_reason || null,
    pinned: !!r.pinned,
    deleted: !!r.deleted,
    is_command: !!r.is_command,
    created_at: r.created_at,
  };
}

// as 'bot': the PATOGHbot account, for automatic replies, timers and greetings.
// as 'channel': the streamer's own token, for messages the streamer sends from the cockpit or Telegram.
// as 'moderator': the logged-in moderator's own token, so their cockpit messages go out under their name.
async function say(channelId, content, { as = 'bot', moderatorId = null, replyTo = null } = {}) {
  const channel = getChannel(channelId);
  if (!channel) throw httpError(404, 'کانال پیدا نشد');
  const text = String(content || '').trim().slice(0, 500);
  if (!text) throw httpError(400, 'متن خالی است');
  const settings = getSettings(channelId);
  if (as === 'bot' && !isBotEnabled(settings)) {
    throw httpError(409, adminStore.isFlagEnabled('kick_chat_bot') ? 'پاتوق‌بات خاموش است' : 'ربات چت توسط مالک سایت موقتاً غیرفعال شده است');
  }
  if (as === 'bot') assertBotIdentity(channelId);
  const q = quota(channel);
  if (q.used >= q.limit) throw httpError(429, `سقف ${q.limit} پیام روزانه ربات برای پلن شما پر شده است`);

  const own = as === 'channel';
  const mod = as === 'moderator';
  if (own && !channel.access_token) throw httpError(409, 'ورود دوباره لازم است');
  if (mod && !moderatorId) throw httpError(400, 'مادریتور مشخص نیست');

  const replyRow = replyTo
    ? db.prepare('SELECT id, username, content FROM chat_messages WHERE id = ? AND channel_id = ?').get(String(replyTo), channelId)
    : null;
  const body = { type: 'user', broadcaster_user_id: channelId, content: text };
  if (replyRow) body.reply_to_message_id = replyRow.id;

  let res;
  if (mod) {
    const token = await kick.moderatorToken(channelId, moderatorId);
    res = await kick.requestWithToken(token, '/public/v1/chat', { method: 'POST', body });
  } else {
    res = await kick.api('/public/v1/chat', { kind: own ? 'channel' : 'bot', channelId, method: 'POST', body });
  }

  const sender = own
    ? { id: channelId, username: channel.username }
    : mod
      ? db.prepare('SELECT kick_user_id AS id, username FROM moderators WHERE channel_id = ? AND kick_user_id = ?').get(channelId, moderatorId) || { id: moderatorId, username: 'مادریتور' }
      : db.prepare('SELECT kick_user_id AS id, username FROM bot_account WHERE id = 1').get() || { id: 0, username: 'PATOGHbot' };
  const row = {
    id: res?.data?.message_id || `local-${Date.now()}`,
    channel_id: channelId,
    sender_id: sender.id,
    username: sender.username,
    color: own ? null : '#53FC18',
    badges: JSON.stringify(own ? [{ type: 'broadcaster', text: 'استریمر' }] : mod ? [{ type: 'moderator', text: 'مادریشن' }] : [{ type: 'bot', text: 'ربات' }]),
    content: text,
    reply_to_id: replyRow?.id || null,
    reply_to_username: replyRow?.username || null,
    reply_to_content: replyRow?.content || null,
    flagged: 0,
    pinned: 0,
    deleted: 0,
    is_command: as !== 'bot' && text.startsWith(settings.prefix) ? 1 : 0,
    created_at: Date.now(),
  };
  const inserted = db.prepare(`INSERT OR IGNORE INTO chat_messages (id, channel_id, sender_id, username, color, badges, content, reply_to_id, reply_to_username, reply_to_content, flagged, pinned, deleted, is_command, created_at)
    VALUES (@id, @channel_id, @sender_id, @username, @color, @badges, @content, @reply_to_id, @reply_to_username, @reply_to_content, @flagged, @pinned, @deleted, @is_command, @created_at)`).run(row);
  db.prepare(`INSERT INTO usage (channel_id, day, bot_messages) VALUES (?, ?, 1)
    ON CONFLICT(channel_id, day) DO UPDATE SET bot_messages = bot_messages + 1`).run(channelId, dayKey());
  if(inserted.changes) {
    realtime.publish(channelId, 'chat', toChatView(row));
    // A real owner/moderator chat message sent through the dock or control
    // room may be stored before its Kick echo. That echo is deduped, so
    // relay eligible text to display-only widgets here as well.
    if(as!=='bot' && !row.is_command) {
      const pair=require('./mod-pair-code');
      const code=pair.getModPairCode(channelId).code;
      const isPair=code && pair.extractCodes(text).includes(code);
      const blocked=isFeatureEnabled(settings,'filters') && require('./moderation-filter')
        .moderationReasons(text,settings.banned_words,settings.moderation_filters).length>0;
      const assistant=require('./assistant/store');
      const spoiler=assistant.spoiler(assistant.read(channelId).prefs,text);
      if(!isPair && !blocked && !spoiler) require('./widget-events').capture(channelId,'chat',row.id,{
        uid:sender.id,name:sender.username,message:text,badges:JSON.parse(row.badges).map(b=>b.type),displayOnly:true,
      },row.created_at);
      else db.prepare('UPDATE chat_messages SET widget_chat_public=-1 WHERE channel_id=? AND id=?').run(channelId,row.id);
    }
  }
  // A command sent from the control room is stored here before Kick's
  // webhook/Pusher echo arrives. That echo is then correctly ignored as a
  // duplicate row, so it must not be the only path that runs the command.
  // The insert result is the atomic claim: if the echo won the race and
  // inserted first, onChat runs it; otherwise run it here, exactly once.
  if (inserted.changes && row.is_command) {
    await runCommand(channelId, {
      id: sender.id,
      username: sender.username,
      badges: JSON.parse(row.badges),
    }, text).catch((e) => log('warn', 'bot', e.message, channelId));
  }
  return row.id;
}

const DELETE_SCOPE_ERROR = 'حساب ربات اجازه‌ی حذف پیام ندارد؛ scope «moderation:chat_message:manage» را در اپ سرویس پخش فعال کنید و حساب ربات را دوباره متصل کنید.';

async function remove(channelId, messageId, { as = 'bot', moderatorId = null } = {}) {
  if (as === 'bot') assertBotIdentity(channelId);
  try {
    if (as === 'moderator') {
      const token = await kick.moderatorToken(channelId, moderatorId);
      await kick.requestWithToken(token, `/public/v1/chat/${encodeURIComponent(messageId)}`, { method: 'DELETE' });
    } else {
      await kick.api(`/public/v1/chat/${encodeURIComponent(messageId)}`, { kind: 'bot', channelId, method: 'DELETE' });
    }
  } catch (e) {
    if (e.upstreamStatus === 401) throw httpError(409, 'توکن حساب ربات این اقدام را نپذیرفت؛ حساب ربات را دوباره متصل کنید.');
    if (e.upstreamStatus === 403) throw httpError(403, DELETE_SCOPE_ERROR);
    throw e;
  }
  db.prepare('UPDATE chat_messages SET deleted = 1, pinned = 0 WHERE id = ? AND channel_id = ?').run(messageId, channelId);
  realtime.publish(channelId, 'chat_update', { id: messageId, deleted: true });
}

const userCooldowns = new Map();
const giveCooldowns = new Map();
const aliasesOf = (row) => {
  try { const value = JSON.parse(row.aliases || '[]'); return Array.isArray(value) ? value : []; } catch { return []; }
};

function canUseCommand(channelId, sender, role) {
  if (role === 'all') return true;
  const badges = (sender.badges || []).map((badge) => String(typeof badge === 'string' ? badge : badge?.type || '').toLowerCase());
  const broadcaster = Number(sender.id) === Number(channelId) || badges.includes('broadcaster');
  // Explicit selections are a union. Keep legacy single-role hierarchy
  // for commands that the streamer has not edited.
  if (role.startsWith('only:')) return role.slice(5).split(',').some(r =>
    r === 'broadcaster' ? broadcaster : badges.includes(r) || (r === 'subscriber' && badges.includes('founder')));
  if (role === 'og') return badges.includes('og');
  const moderator = broadcaster || badges.includes('moderator');
  const vip = moderator || badges.includes('vip');
  const subscriber = vip || badges.some((badge) => ['subscriber', 'founder', 'og'].includes(badge));
  if (role === 'subscriber') return subscriber;
  if (role === 'vip') return vip;
  if (role === 'moderator') return moderator;
  return role === 'broadcaster' && broadcaster;
}

// Batch 14: full BotRix-style variables engine (server/variables.js);
// legacy {user}/{counter}/{random:a-b} placeholders still work there.
async function expandCommand(template, channelId, sender, cmd, count, args = []) {
  return variables.expand(template, {
    channelId, sender, args, count,
    bumpCount: (delta) => {
      if (!cmd?.id) return count;
      db.prepare('UPDATE commands SET uses = MAX(0, uses + ?) WHERE id = ? AND channel_id = ?')
        .run(delta, cmd.id, channelId);
      return db.prepare('SELECT uses FROM commands WHERE id = ? AND channel_id = ?')
        .get(cmd.id, channelId)?.uses ?? count;
    },
  });
}

function formatToman(n) {
  return Math.round(Number(n) || 0).toLocaleString('en-US');
}

function handleGuessCommand(channelId, sender, settings, args) {
  const isMod = canUseCommand(channelId, sender, 'moderator');
  const first = String(args[0] || '').trim().toLowerCase();
  if ((first === 'شروع' || first === 'جدید' || first === 'reset' || first === 'start') && isMod) {
    const target = crypto.randomInt(1, 101);
    guessGames.set(channelId, { target, attempts: 0, startedAt: Date.now() });
    return `بازی حدس عدد (۱ تا ۱۰۰) شروع شد! حدس خودتان را بفرستید: ${settings.prefix}حدس 42`;
  }
  let game = guessGames.get(channelId);
  if (!game) {
    game = { target: crypto.randomInt(1, 101), attempts: 0, startedAt: Date.now() };
    guessGames.set(channelId, game);
  }
  const num = Number(first);
  if (!Number.isInteger(num) || num < 1 || num > 100) {
    return `@${sender.username} یک عدد بین ۱ تا ۱۰۰ حدس بزنید؛ مثلاً ${settings.prefix}حدس 42`;
  }
  game.attempts += 1;
  if (num < game.target) return `@${sender.username} عدد ${num} کمتر است — بالاتر برو`;
  if (num > game.target) return `@${sender.username} عدد ${num} بیشتر است — پایین‌تر بیا`;
  const tries = game.attempts;
  guessGames.delete(channelId);
  if (isFeatureEnabled(settings, 'loyalty')) {
    db.prepare('UPDATE users SET points = points + 5, experience = experience + 5 WHERE channel_id = ? AND kick_user_id = ?')
      .run(channelId, sender.id);
    db.prepare('INSERT INTO point_transactions (channel_id, kick_user_id, delta, type, note, created_at) VALUES (?, ?, ?, ?, ?, ?)')
      .run(channelId, sender.id, 5, 'earn', 'برنده بازی حدس عدد', Date.now());
    return `آفرین @${sender.username}! عدد درست ${num} بود (${tries} حدس) و ۵ سکه گرفتی!`;
  }
  return `آفرین @${sender.username}! عدد درست ${num} بود (با ${tries} حدس).`;
}

function handlePollCommand(channelId, sender, settings, args) {
  const joined = args.join(' ').trim();
  const isMod = canUseCommand(channelId, sender, 'moderator');
  if (isMod && ['پایان', 'بستن', 'close', 'end'].includes(joined.toLowerCase())) {
    const active = rafflesPolls.activePoll(channelId);
    if (!active) return 'نظرسنجی فعالی برای بستن وجود ندارد.';
    const closed = rafflesPolls.closePoll(channelId, active.id);
    const winner = [...(closed.options || [])].sort((a, b) => b.votes - a.votes)[0];
    if (winner && closed.total_votes > 0) {
      return `نظرسنجی «${closed.question}» بسته شد — برنده: ${winner.label} (${winner.percent}٪ از ${closed.total_votes} رأی)`;
    }
    return `نظرسنجی «${closed.question}» بسته شد.`;
  }
  if (isMod && joined.includes('|')) {
    const segs = joined.split('|').map((s) => s.trim()).filter(Boolean);
    if (segs.length >= 3) {
      const created = rafflesPolls.createPoll(channelId, { question: segs[0], options: segs.slice(1) });
      const optsText = created.options.map((o) => `${o.index}. ${o.label}`).join(' | ');
      return `نظرسنجی شروع شد: ${created.question} — ${optsText} (رأی با ${settings.prefix}رای شماره)`;
    }
  }
  const active = rafflesPolls.activePoll(channelId);
  if (!active) return 'در حال حاضر نظرسنجی فعالی باز نیست.';
  const optsText = active.options.map((o) => `${o.index}. ${o.label} (${o.votes})`).join(' | ');
  return `نظرسنجی: ${active.question} — ${optsText} | رأی با ${settings.prefix}رای شماره`;
}

function handleRaffleCommand(channelId, sender, settings, args) {
  const joined = args.join(' ').trim();
  const isMod = canUseCommand(channelId, sender, 'moderator');
  const lower = joined.toLowerCase();
  if (isMod && ['پایان', 'بستن', 'close', 'end'].includes(lower)) {
    const active = rafflesPolls.activeRaffle(channelId);
    if (!active) return 'قرعه‌کشی فعالی باز نیست.';
    rafflesPolls.closeRaffle(channelId, active.id);
    return `قرعه‌کشی «${active.title}» بسته شد.`;
  }
  if (isMod && ['کشیدن', 'قرعه', 'برنده', 'برنده‌کشی', 'draw'].includes(lower)) {
    const active = rafflesPolls.activeRaffle(channelId);
    if (!active) return 'قرعه‌کشی فعالی باز نیست.';
    try {
      const drawn = rafflesPolls.drawRaffle(channelId, active.id);
      return `برنده قرعه‌کشی «${drawn.title}»: @${drawn.winner_username} (از بین ${drawn.entries_count} شرکت‌کننده)!`;
    } catch (e) {
      return e.message;
    }
  }
  if (isMod && joined) {
    const created = rafflesPolls.createRaffle(channelId, { title: joined });
    return `قرعه‌کشی «${created.title}» شروع شد! برای شرکت بنویسید: ${settings.prefix}شرکت`;
  }
  const active = rafflesPolls.activeRaffle(channelId);
  if (!active) return 'در حال حاضر قرعه‌کشی فعالی باز نیست.';
  return `قرعه‌کشی فعال: «${active.title}» (${active.entries_count} شرکت‌کننده) — برای شرکت بنویسید: ${settings.prefix}شرکت`;
}


// !so shoutout (batch 7 item 4): mods + broadcaster only (enforced here as
// well as by the catalog role, so a dashboard role override cannot open it
// to viewers). One shoutout per channel per 30s. Directory-known targets
// get their last category/title and live state; unknown-but-valid slugs
// still get a plain shoutout with the channel link.
const SHOUTOUT_COOLDOWN_MS = 30e3;
const shoutoutAt = new Map();
const SHOUTOUT_SLUG_RE = /^[a-z0-9_]{3,25}$/;

function shoutoutReply(channelId, sender, settings, args) {
  if (!canUseCommand(channelId, sender, 'moderator')) return null;
  const slug = String(args[0] || '').trim().replace(/^@/, '').toLowerCase();
  if (!SHOUTOUT_SLUG_RE.test(slug)) {
    return `@${sender.username} روش استفاده: ${settings.prefix}so @username`;
  }
  const now = Date.now();
  const waitMs = SHOUTOUT_COOLDOWN_MS - (now - (shoutoutAt.get(channelId) || 0));
  if (waitMs > 0) {
    return `@${sender.username} شات‌اوت بعدی ${Math.ceil(waitMs / 1000)} ثانیه دیگر ممکن است.`;
  }
  shoutoutAt.set(channelId, now);
  // Batch 19: record the shoutout so the shoutout widget (and feed)
  // shows it live — it was test-event-only before.
  try {
    db.prepare('INSERT INTO events (channel_id, type, username, amount, created_at) VALUES (?, ?, ?, 0, ?)')
      .run(channelId, 'shoutout', slug, now);
    realtime.publish(channelId, 'event', { type: 'shoutout', username: slug, at: now });
  } catch { /* shoutout reply must never fail on the event write */ }
  const link = `kick.com/${slug}`;
  // Only directory rows with a known Kick slug describe this Kick channel;
  // a twitchfarsi-only row (kick_url NULL) may be a different slug entirely.
  const dir = db.prepare(`SELECT display_name, is_live, last_viewers, last_category, last_title
    FROM directory_streamers WHERE slug = ? AND kick_url IS NOT NULL`).get(slug);
  if (!dir) {
    return `یه سر به کانال @${slug} بزنید و فالوش کنید: ${link}`;
  }
  const display = String(dir.display_name || slug).trim() || slug;
  const bits = [`امروز مهمون داریم: ${display} (@${slug})`];
  if (dir.is_live) {
    bits.push(`همین حالا زنده است${Number(dir.last_viewers) > 0 ? ` با ${Number(dir.last_viewers)} بیننده` : ''}`);
  }
  const category = String(dir.last_category || '').trim();
  const title = String(dir.last_title || '').trim();
  if (category) bits.push(`کتگوری: ${category}`);
  if (title) bits.push(`«${title.slice(0, 120)}»`);
  bits.push(`فالوش کنید: ${link}`);
  return bits.join(' | ').slice(0, 500);
}

// --- Batch 14 engagement handlers (drops / predictions / queue / com) ---
const faN = engagement.faNum;

function handleDropCommand(channelId, sender, settings, args) {
  const sub = String(args[0] || '').toLowerCase();
  if (sub === 'وضعیت' || sub === 'status') {
    const d = engagement.activeDrop(channelId);
    return d
      ? `دراپ فعال: ${faN(d.amount)} سکه، ${faN(d.claims)} نفر گرفته‌اند؛ برای گرفتن بزن ${settings.prefix}${d.claim_command}`
      : 'دراپ فعالی نیست.';
  }
  if (sub === 'پایان' || sub === 'stop' || sub === 'تمام') {
    const d = engagement.stopDrop(channelId);
    return d ? `دراپ تمام شد؛ ${faN(d.claims)} نفر ${faN(d.amount)} سکه گرفتند.` : 'دراپ فعالی نیست.';
  }
  const amount = Number(args[0]);
  const minutes = Number(args[1]) || 5;
  const claim = args[2] || 'دریافت';
  try {
    const d = engagement.startDrop(channelId, { amount, minutes, claimCommand: claim, by: sender.username });
    realtime.publish(channelId, 'engagement', {});
    return `🎁 دراپ سکه شروع شد! ${faN(d.amount)} سکه برای هر نفر؛ تا ${faN(minutes)} دقیقه دیگر بزن ${settings.prefix}${d.claim_command} تا بگیری.`;
  } catch (e) { return e.message; }
}

function predictionText(pred, settings) {
  const lines = pred.options.map((o, i) =>
    `${faN(i + 1)}) ${o} — ${faN(pred.pools[i])} سکه`);
  return `🔮 پیش‌بینی: ${pred.title}\n${lines.join('\n')}\nشرط: ${settings.prefix}پیش‌بینی شماره گزینه مقدار (مثال: ${settings.prefix}پیش‌بینی 1 50)`;
}

function handleBetCommand(channelId, sender, settings, args) {
  const isMod = canUseCommand(channelId, sender, 'moderator');
  const sub = String(args[0] || '').toLowerCase();
  try {
    if (sub === 'ساخت' || sub === 'create') {
      if (!isMod) return 'ساخت پیش‌بینی فقط برای ماد و استریمر است.';
      const rest = args.slice(1).join(' ');
      const [title, ...opts] = rest.split('|').map((s) => s.trim());
      const pred = engagement.createPrediction(channelId, { title, options: opts, by: sender.username });
      realtime.publish(channelId, 'engagement', {});
      return predictionText(pred, settings);
    }
    if (sub === 'بستن' || sub === 'lock' || sub === 'قفل') {
      if (!isMod) return 'بستن پیش‌بینی فقط برای ماد و استریمر است.';
      const pred = engagement.lockPrediction(channelId);
      realtime.publish(channelId, 'engagement', {});
      return `شرط‌بندی بسته شد. مجموع استخر: ${faN(pred.total_pool)} سکه از ${faN(pred.bettors)} نفر.`;
    }
    if (sub === 'نتیجه' || sub === 'result') {
      if (!isMod) return 'اعلام نتیجه فقط برای ماد و استریمر است.';
      const { prediction, payouts, refunded } = engagement.resolvePrediction(channelId, Number(args[1]) - 1);
      realtime.publish(channelId, 'engagement', {});
      const win = prediction.options[prediction.winning_option];
      if (refunded) return `نتیجه پیش‌بینی «${prediction.title}»: ${win} — برنده‌ای نبود، همه شرط‌ها برگشت.`;
      const top = payouts.sort((a, b) => b.amount - a.amount).slice(0, 5)
        .map((p) => `@${p.username} ${faN(p.amount)}`).join('، ');
      return `🏆 نتیجه پیش‌بینی «${prediction.title}»: ${win} برنده شد! پرداخت‌ها: ${top}`;
    }
    if (sub === 'لغو' || sub === 'cancel') {
      if (!isMod) return 'لغو پیش‌بینی فقط برای ماد و استریمر است.';
      const r = engagement.cancelPrediction(channelId);
      realtime.publish(channelId, 'engagement', {});
      return `پیش‌بینی لغو شد؛ ${faN(r.total)} سکه به ${faN(r.refunded)} نفر برگشت.`;
    }
    if (!args.length || sub === 'وضعیت' || sub === 'status') {
      const pred = engagement.activePrediction(channelId);
      return pred ? predictionText(pred, settings) : 'پیش‌بینی فعالی نیست.';
    }
    const r = engagement.placeBet(channelId, sender, Number(args[0]) - 1, Number(args[1]));
    realtime.publish(channelId, 'engagement', {});
    return `@${sender.username} شرطت ثبت شد: ${faN(r.amount)} سکه روی «${r.option}». استخر تا الان ${faN(r.prediction.total_pool)} سکه.`;
  } catch (e) { return e.message; }
}

function handleQueueCommand(channelId, sender, settings, command, args, invoked) {
  try {
    if (command === 'joinq') {
      const r = engagement.joinQueue(channelId, sender, args.join(' '));
      realtime.publish(channelId, 'engagement', {});
      return r.already
        ? `@${sender.username} از قبل توی صف هستی؛ جایگاهت ${faN(r.entry.position)} از ${faN(r.view.total)} نفر.`
        : `@${sender.username} وارد صف شدی؛ جایگاهت ${faN(r.entry.position)} از ${faN(r.view.total)} نفر.`;
    }
    if (command === 'leaveq') {
      const r = engagement.leaveQueue(channelId, sender);
      realtime.publish(channelId, 'engagement', {});
      return r.removed ? `@${sender.username} از صف خارج شدی.` : `@${sender.username} توی صف نیستی.`;
    }
    if (command === 'posq') {
      const r = engagement.queuePosition(channelId, sender);
      return r.entry
        ? `@${sender.username} جایگاهت در صف ${faN(r.entry.position)} از ${faN(r.view.total)} نفر است.`
        : `@${sender.username} توی صف نیستی؛ با ${settings.prefix}ورودصف وارد شو.`;
    }
    // queuecmd (moderator)
    let sub = String(args[0] || '').toLowerCase();
    if (invoked === 'openq') sub = 'باز';
    if (invoked === 'closeq') sub = 'بسته';
    if (invoked === 'nextq') sub = 'بعد';
    if (sub === 'باز' || sub === 'open') {
      const v = engagement.setQueueOpen(channelId, true, args.slice(1).join(' '));
      realtime.publish(channelId, 'engagement', {});
      return `صف باز شد${v.title ? ` (${v.title})` : ''}؛ با ${settings.prefix}ورودصف وارد شوید.`;
    }
    if (sub === 'بسته' || sub === 'close') {
      engagement.setQueueOpen(channelId, false);
      realtime.publish(channelId, 'engagement', {});
      return 'صف بسته شد.';
    }
    if (sub === 'بعد' || sub === 'next') {
      const r = engagement.nextInQueue(channelId);
      realtime.publish(channelId, 'engagement', {});
      return r.called
        ? `نفر بعد: @${r.called.username}${r.called.note ? ` (${r.called.note})` : ''} — ${faN(r.view.total)} نفر در صف مانده‌اند.`
        : 'صف خالی است.';
    }
    if (sub === 'حذف' || sub === 'remove') {
      const r = engagement.removeFromQueue(channelId, args[1]);
      realtime.publish(channelId, 'engagement', {});
      return r.removed ? `@${String(args[1]).replace(/^@/, '')} از صف حذف شد.` : 'چنین کاربری در صف نیست.';
    }
    if (sub === 'خالی' || sub === 'clear') {
      engagement.clearQueue(channelId);
      realtime.publish(channelId, 'engagement', {});
      return 'صف خالی شد.';
    }
    const v = engagement.queueView(channelId);
    const list = v.entries.slice(0, 10).map((e) => `${faN(e.position)}. @${e.username}`).join('، ');
    return v.total
      ? `صف (${v.is_open ? 'باز' : 'بسته'}) — ${faN(v.total)} نفر: ${list}`
      : `صف ${v.is_open ? 'باز' : 'بسته'} و خالی است.`;
  } catch (e) { return e.message; }
}

function handleCustomComCommand(channelId, sender, settings, command, args) {
  const trigger = String(args[0] || '').trim().toLowerCase();
  try {
    if (command === 'delcom') {
      if (!trigger) return `روش استفاده: ${settings.prefix}delcom نام‌دستور`;
      const removed = customCommands.remove(channelId, trigger)
        || db.prepare('DELETE FROM commands WHERE channel_id = ? AND name = ?').run(channelId, trigger).changes > 0;
      return removed ? `دستور ${settings.prefix}${trigger} حذف شد.` : 'چنین دستوری پیدا نشد.';
    }
    const response = args.slice(1).join(' ').trim();
    if (!trigger || !response) {
      return `روش استفاده: ${settings.prefix}${command} نام‌دستور متن پاسخ — متغیرها: $(sender) $(variable) $(points) $(random 1 100)`;
    }
    if (BUILTIN_COMMANDS.has(trigger)) return 'این نام با یک دستور داخلی تداخل دارد؛ نام دیگری انتخاب کن.';
    if (command === 'editcom'
      && !customCommands.list(channelId).some((c) => c.trigger === trigger)
      && !db.prepare('SELECT 1 FROM commands WHERE channel_id = ? AND name = ?').get(channelId, trigger)) {
      return 'چنین دستوری نیست؛ با addcom بسازش.';
    }
    customCommands.add(channelId, trigger, response, sender.username);
    return `دستور ${settings.prefix}${trigger} ${command === 'editcom' ? 'به‌روز' : 'ساخته'} شد.`;
  } catch (e) { return e.message; }
}

async function builtinReply(channelId, sender, command, settings, args, invoked = '') {
  const channel = getChannel(channelId);
  const user = db.prepare('SELECT points, experience, streak_days, watch_tickets, watch_progress_ms FROM users WHERE channel_id = ? AND kick_user_id = ?').get(channelId, sender.id);
  const state = db.prepare('SELECT is_live, title, category_name, viewers, started_at FROM live_state WHERE channel_id = ?').get(channelId) || {};
  const live = !!state.is_live;

  const scope = {timer:'commands',addcom:'commands',editcom:'commands',delcom:'commands',
    shoutout:'chat',pdrops:'draws',queuecmd:'draws',rafflecmd:'draws',pollcmd:'draws',guess:'draws',bet:'draws',
    songpause:'music',songresume:'music',songstop:'music',songvol:'music',songrequest:'music',songskip:'music'}[command];
  const access = scope && canUseCommand(channelId,sender,'moderator') && !canUseCommand(channelId,sender,'broadcaster')
    ? require('./moderator-access').read(channelId,sender.id) : null;
  if (access && !access[scope]) {
    if (['bet','guess','pollcmd','rafflecmd','songrequest','songskip'].includes(command)) sender={...sender,badges:[]};
    else return 'صاحب کانال این دسترسی را نداده است.';
  }
  if (command === 'shoutout') {
    return shoutoutReply(channelId, sender, settings, args);
  }
  if (command === 'followage') {
    const fa = engagement.followageOf(channelId, sender);
    if (!fa) return `@${sender.username} هنوز سابقه فالو یا حضوری از تو در این کانال ثبت نشده است.`;
    const dur = engagement.durationFa(Date.now() - fa.since);
    return fa.source === 'follow_event'
      ? `@${sender.username} ${dur} است که ${channel?.username || 'کانال'} را فالو کرده‌ای.`
      : `@${sender.username} تاریخ دقیق فالو در دسترس نیست؛ از اولین حضورت در چت ${dur} می‌گذرد.`;
  }
  if (command === 'followers') {
    const chan = db.prepare('SELECT followers_count, followers_updated_at FROM channels WHERE id = ?').get(channelId);
    return chan?.followers_updated_at
      ? `${channel?.username || 'کانال'} ${faN(chan.followers_count)} فالوور دارد.`
      : 'تعداد فالوورها هنوز از سرویس پخش گرفته نشده است.';
  }
  if (command === 'pdrops') return handleDropCommand(channelId, sender, settings, args);
  if (command === 'bet') return handleBetCommand(channelId, sender, settings, args);
  if (QUEUE_COMMANDS.has(command)) return handleQueueCommand(channelId, sender, settings, command, args, invoked);
  if (['addcom', 'editcom', 'delcom'].includes(command)) {
    return handleCustomComCommand(channelId, sender, settings, command, args);
  }
  if (['usd', 'eur', 'coin', 'usdt', 'btc', 'eth'].includes(command)) {
    return rates.replyRate(command);
  }
  if (command === 'weather') {
    return weather.replyWeather(args.join(' '));
  }
  if (command === 'date') {
    return `تاریخ امروز (تهران): ${liveData.tehranDateText()}`;
  }
  if (command === 'enter') {
    return rafflesPolls.enterRaffle(channelId, sender.id, sender.username).message;
  }
  if (command === 'vote') {
    return rafflesPolls.votePoll(channelId, sender.id, sender.username, args[0]).message;
  }
  if (command === 'rafflecmd') {
    return handleRaffleCommand(channelId, sender, settings, args);
  }
  if (command === 'pollcmd') {
    return handlePollCommand(channelId, sender, settings, args);
  }
  if (command === 'guess') {
    return handleGuessCommand(channelId, sender, settings, args);
  }
  if (command === 'poem') {
    return POEMS[crypto.randomInt(POEMS.length)];
  }
  if (command === 'fortune') {
    return `@${sender.username} فال امروز: ${FORTUNES[crypto.randomInt(FORTUNES.length)]}`;
  }
  if (command === 'luck') {
    const pct = crypto.randomInt(1, 101);
    return `@${sender.username} شانس امروز تو: ${pct}٪`;
  }
  if (command === 'quote') {
    return QUOTES[crypto.randomInt(QUOTES.length)];
  }
  if (command === 'level') {
    const experience = user?.experience || 0;
    const level = points.levelOf(experience);
    return `@${sender.username} سطح ${level} | تجربه ${experience} XP | تا سطح بعد ${level * 100 - experience} XP`;
  }
  if (command === 'points') {
    const target = String(args[0] || '').replace(/^@/, '').replace(/[^a-z0-9_]/gi, '').slice(0, 30);
    if (target) {
      const other = db.prepare('SELECT username, points FROM users WHERE channel_id = ? AND username = ? COLLATE NOCASE').get(channelId, target);
      return other ? `@${other.username} سکه: ${other.points}` : 'برای این کاربر هنوز سکه‌ای ثبت نشده است';
    }
    return `@${sender.username} سکه: ${user?.points || 0} | استریک: ${user?.streak_days || 0} روز`;
  }
  if (command === 'rank') {
    if (!user) return `@${sender.username} هنوز سکه‌ای در این کانال ثبت نشده است`;
    const botId = botExclusionId();
    const above = db.prepare(`SELECT COUNT(*) AS n FROM users
      WHERE channel_id = ? AND kick_user_id != ? AND points > ? AND ${knownBots.knownBotExclusionSql().sql}`).get(channelId, botId, user.points, ...knownBots.knownBotExclusionSql().params).n;
    const total = db.prepare(`SELECT COUNT(*) AS n FROM users
      WHERE channel_id = ? AND kick_user_id != ? AND ${knownBots.knownBotExclusionSql().sql}`).get(channelId, botId, ...knownBots.knownBotExclusionSql().params).n;
    const rank = above + 1;
    const level = points.levelOf(user.experience || 0);
    return `@${sender.username} رتبه #${rank} از ${total} نفر | سکه: ${user.points} | سطح ${level}`;
  }
  if (command === 'streak') return `@${sender.username} استریک فعلی: ${user?.streak_days || 0} روز`;
  if (command === 'tickets') return `@${sender.username} بلیت تماشا: ${user?.watch_tickets || 0}`;
  if (command === 'watchtime') {
    const activeMinutes = Math.floor(((user?.watch_tickets || 0) * 10 * 60e3 + (user?.watch_progress_ms || 0)) / 60e3);
    const progressMinutes = Math.floor((user?.watch_progress_ms || 0) / 60e3);
    return `@${sender.username} حضور فعال تخمینی: ${activeMinutes} دقیقه | پیشرفت بلیت بعدی: ${progressMinutes}/10 دقیقه`;
  }
  if (command === 'status') {
    if (!live) return `کانال ${channel?.username || ''} فعلاً آفلاین است.`;
    const mins = Math.max(0, Math.floor((Date.now() - (Number(state.started_at) || Date.now())) / 60000));
    return `استریم آنلاین است | عنوان: ${state.title || '—'} | کتگوری: ${state.category_name || '—'} | بیننده: ${state.viewers || 0} | مدت: ${Math.floor(mins / 60)}س ${mins % 60}د`;
  }
  if (command === 'messages') {
    const {n} = db.prepare('SELECT COUNT(*) AS n FROM chat_messages WHERE channel_id = ? AND sender_id = ? AND deleted = 0').get(channelId, sender.id);
    return `@${sender.username} تاکنون ${n.toLocaleString('fa-IR')} پیام در این کانال داری.`;
  }
  if (command === 'goal') {
    const donofa = require('./donofa');
    const reymit = require('./reymit');
    const platform = reymit.platformOf(channelId);
    const reymitGoal = platform !== 'donofa' ? reymit.statusOf(channelId).goal : null;
    const g = (platform === 'reymit' && reymitGoal) ? { ...reymitGoal, custom: false } : donofa.goalFor(channelId);
    const hasDonofa = donofa.hasKey(channelId) || reymit.hasToken(channelId);
    if (!hasDonofa && g.source !== 'public' && !g.custom) {
      // Honest no-key state — never «۰ تومان جمع شده» for an unconnected
      // channel. Warm the public-page cache for the next ask.
      donofa.publicDonations(channelId).catch(() => {});
      return 'کلید دونوفا برای این کانال ثبت نشده، پس پیشرفت هدف دونیت در دسترس نیست.';
    }
    const sourceNote = g.source === 'public' ? ' (از صفحه عمومی دونوفا)'
      : (!hasDonofa && g.custom ? ' (هدف دستی، بدون اتصال دونوفا)' : '');
    if (!g.target) return `${g.title}: تا الان ${formatToman(g.current)} تومان جمع شده است (سقف هدف تنظیم نشده).${sourceNote}`;
    const pct = Math.min(100, Math.round((g.current / g.target) * 100));
    return `${g.title}: ${formatToman(g.current)} از ${formatToman(g.target)} تومان (${pct}٪)${sourceNote}`;
  }
  if(command==='promise')return require('./assistant/store').proposal(channelId,sender.id,args);
  if (command === 'clip') {
    // Kick's official API has no clip-creation endpoint, so !کلیپ records
    // the exact moment (offset from stream start) for cutting the clip
    // from the VOD / Kick clips page afterwards. Never claim a clip file
    // was created.
    const clipsUrl = channel?.slug ? `https://kick.com/${channel.slug}/clips` : '';
    if (!live) {
      return clipsUrl
        ? `استریم آفلاین است؛ کلیپ‌های قبلی کانال: ${clipsUrl}`
        : 'استریم آفلاین است و لحظه‌ای برای کلیپ ثبت نشد.';
    }
    const label = args.join(' ').trim().slice(0, 120) || null;
    const offsetSec = state.started_at
      ? Math.max(0, Math.floor((Date.now() - Number(state.started_at)) / 1000))
      : null;
    db.prepare('INSERT INTO clip_moments (channel_id, requested_by, label, stream_title, offset_sec, created_at) VALUES (?, ?, ?, ?, ?, ?)')
      .run(channelId, sender?.username || null, label, state.title || null, offsetSec, Date.now());
    const stamp = offsetSec == null ? '' : ` در ${Math.floor(offsetSec / 3600)}:${String(Math.floor(offsetSec % 3600 / 60)).padStart(2, '0')}:${String(offsetSec % 60).padStart(2, '0')} استریم`;
    return `@${sender.username} لحظه کلیپ${stamp} ثبت شد${label ? ` («${label}»)` : ''} 🎬 کلیپ‌های کانال: ${clipsUrl}`;
  }
  if (command === 'timer') {
    const mins = Number(args[0]);
    const msg = args.slice(1).join(' ').trim().slice(0, 300);
    if (!Number.isInteger(mins) || mins < 1 || mins > 180 || !msg) {
      return `@${sender.username} روش استفاده: ${settings.prefix}تایمر <دقیقه ۱ تا ۱۸۰> <متن یادآور>`;
    }
    const now = Date.now();
    db.prepare('INSERT INTO chat_reminders (channel_id, message, fire_at, created_by, fired, created_at) VALUES (?, ?, ?, ?, 0, ?)')
      .run(channelId, msg, now + mins * 60000, sender.username, now);
    return `یادآور برای ${mins} دقیقه دیگر ثبت شد: «${msg}»`;
  }
  if (command === 'title') return live ? `عنوان استریم: ${state.title || '—'}` : 'استریم آفلاین است';
  if (command === 'category') return live ? `کتگوری استریم: ${state.category_name || '—'}` : 'استریم آفلاین است';
  if (command === 'viewers') return live ? `بینندگان فعلی: ${state.viewers || 0}` : 'استریم آفلاین است';
  if (command === 'uptime') {
    if (!live) return 'استریم آفلاین است';
    const minutes = Math.max(0, Math.floor((Date.now() - (Number(state.started_at) || Date.now())) / 60000));
    return `مدت استریم: ${Math.floor(minutes / 60)} ساعت و ${minutes % 60} دقیقه`;
  }
  if (command === 'top') {
    return points.leaderboard(channelId, 'points', 3);
  }
  if (['topxp', 'topstreak', 'topwatchtime'].includes(command)) {
    const kinds = { topxp: 'experience', topstreak: 'streak', topwatchtime: 'watchtime' };
    return points.leaderboard(channelId, kinds[command], 3);
  }
  if (command === '8ball') {
    if (!args.length) return `@${sender.username} اول سؤال بپرسید؛ مثلاً ${settings.prefix}8ball آیا امشب خوش می‌گذرد؟`;
    const answer = funFor(channelId).eightBallAnswer();
    return `@${sender.username} ${answer || 'شاید...'}`;
  }
  if (command === 'joke') {
    return funFor(channelId).joke() || 'جوک ندارم فعلاً';
  }
  if (command === 'riddle') {
    const fun = funFor(channelId);
    const first = String(args[0] || '').trim();
    if (first === 'جواب' || first.toLowerCase() === 'answer') {
      const a = fun.riddleAnswer();
      if (!a) return 'هنوز معمایی نپرسیدی! اول !معما بزن';
      fun.clearRiddle();
      return `پاسخ معما: ${a}`;
    }
    if (first) {
      if (!fun.currentRiddle) return 'هنوز معمایی نپرسیدی! اول !معما بزن';
      if (fun.checkRiddleAnswer(args.join(' '))) {
        const a = fun.currentRiddle.a;
        fun.clearRiddle();
        const won = awardGamePoints(channelId, sender, settings, 5, 'برنده معما');
        return won
          ? `آفرین @${sender.username}! جواب درست «${a}» بود و ۵ سکه گرفتی!`
          : `آفرین @${sender.username}! جواب درست «${a}» بود.`;
      }
      return `@${sender.username} جواب درست نیست — دوباره حدس بزن!`;
    }
    const r = fun.riddle();
    if (!r) return 'معما ندارم فعلاً';
    return `معما: ${r.q} — جواب را با ${settings.prefix}معما جواب ببین`;
  }
  if (command === 'riddleAnswer') {
    const fun = funFor(channelId);
    const a = fun.riddleAnswer();
    if (!a) return 'هنوز معمایی نپرسیدی! اول !معما بزن';
    fun.clearRiddle();
    return `پاسخ معما: ${a}`;
  }
  if (command === 'trivia') {
    const fun = funFor(channelId);
    const guess = args.join(' ').trim();
    if (guess) {
      if (!fun.currentTrivia) return 'هنوز سؤال تریویایی نپرسیدی! اول !تریویا بزن';
      if (fun.checkTriviaAnswer(guess)) {
        const a = fun.currentTrivia.a;
        fun.clearTrivia();
        const won = awardGamePoints(channelId, sender, settings, 10, 'برنده تریویا');
        return won
          ? `آفرین @${sender.username}! جواب درست «${a}» بود و ۱۰ سکه گرفتی!`
          : `آفرین @${sender.username}! جواب درست «${a}» بود.`;
      }
      return `@${sender.username} جواب درست نیست — دوباره حدس بزن!`;
    }
    if (fun.currentTrivia) {
      return `تریویا: ${fun.currentTrivia.q} — هرکی اول جواب درست بده ۱۰ سکه می‌گیره!`;
    }
    const q = fun.triviaQuestion();
    if (!q) return 'سؤال تریویا ندارم فعلاً';
    return `تریویا: ${q.q} — هرکی اول جواب درست بده ۱۰ سکه می‌گیره!`;
  }
  if (command === 'duel') {
    const target = String(args[0] || '').trim().replace(/^@/, '') || 'پاتوق‌بات';
    const challenger = sender.username;
    const winner = Math.random() < 0.5 ? challenger : target;
    const loser = winner === challenger ? target : challenger;
    return `دوئل: ${challenger} در برابر ${target} — برنده: ${winner}! ${loser} شکست خورد`;
  }
  if (command === 'rps') {
    const pick = String(args[0] || '').trim();
    const fa = { 'سنگ': 'rock', 'کاغذ': 'paper', 'قیچی': 'scissors', rock: 'rock', paper: 'paper', scissors: 'scissors' };
    const userPick = fa[pick.toLowerCase()];
    if (!userPick) return `@${sender.username} بگو سنگ، کاغذ یا قیچی! مثلاً: ${settings.prefix}سنگ سنگ`;
    const botPick = ['rock', 'paper', 'scissors'][Math.floor(Math.random() * 3)];
    const names = { rock: 'سنگ', paper: 'کاغذ', scissors: 'قیچی' };
    const wins = (userPick === 'rock' && botPick === 'scissors')
      || (userPick === 'paper' && botPick === 'rock')
      || (userPick === 'scissors' && botPick === 'paper');
    if (userPick === botPick) return `مساوی! منم ${names[botPick]} آوردم`;
    return wins
      ? `بردی! من ${names[botPick]} آوردم، تو ${names[userPick]}`
      : `باختی! من ${names[botPick]} آوردم، تو ${names[userPick]}`;
  }
  if (command === 'roll') {
    const n = Math.max(2, Math.min(1000, parseInt(args[0], 10) || 100));
    const roll = Math.floor(Math.random() * n) + 1;
    return `${sender.username}: ${roll} (از ${n})`;
  }
  if (command === 'gamble') {
    const bet = Number(args[0]);
    if (!Number.isInteger(bet) || bet < 1) {
      return `@${sender.username} چقدر شرط می‌بندی؟ مثلاً: ${settings.prefix}شرط 10`;
    }
    if (bet > 1000) return `@${sender.username} حداکثر شرط ۱۰۰۰ سکه است`;
    const balance = user?.points || 0;
    if (balance < bet) return `@${sender.username} سکه‌ات کمه! داری: ${balance} — با ${settings.prefix}سکه ببین`;
    const roll = Math.floor(Math.random() * 100) + 1;
    if (roll >= 50) {
      db.prepare('UPDATE users SET points = points + ?, experience = experience + ? WHERE channel_id = ? AND kick_user_id = ?')
        .run(bet, bet, channelId, sender.id);
      db.prepare('INSERT INTO point_transactions (channel_id, kick_user_id, delta, type, note, created_at) VALUES (?, ?, ?, ?, ?, ?)')
        .run(channelId, sender.id, bet, 'earn', 'برنده شرط', Date.now());
      return `${roll}! بردی! +${bet * 2} سکه (الان: ${balance + bet})`;
    }
    db.prepare('UPDATE users SET points = points - ? WHERE channel_id = ? AND kick_user_id = ?')
      .run(bet, channelId, sender.id);
    db.prepare('INSERT INTO point_transactions (channel_id, kick_user_id, delta, type, note, created_at) VALUES (?, ?, ?, ?, ?, ?)')
      .run(channelId, sender.id, -bet, 'spend', 'باخت شرط', Date.now());
    return `${roll}! باختی! -${bet} سکه (الان: ${balance - bet})`;
  }
  if (command === 'user') {
    const target = String(args[0] || '').replace(/^@/, '').replace(/[^a-z0-9_]/gi, '').slice(0, 30);
    const row = target
      ? db.prepare('SELECT username, points, experience, streak_days FROM users WHERE channel_id = ? AND username = ? COLLATE NOCASE').get(channelId, target)
      : (user ? { username: sender.username, points: user.points || 0, experience: user.experience || 0, streak_days: user.streak_days || 0 } : null);
    if (!row) return 'برای این کاربر هنوز سکه‌ای ثبت نشده است';
    const botId = botExclusionId();
    const above = db.prepare(`SELECT COUNT(*) AS n FROM users
      WHERE channel_id = ? AND kick_user_id != ? AND points > ? AND ${knownBots.knownBotExclusionSql().sql}`).get(channelId, botId, row.points, ...knownBots.knownBotExclusionSql().params).n;
    const total = db.prepare(`SELECT COUNT(*) AS n FROM users
      WHERE channel_id = ? AND kick_user_id != ? AND ${knownBots.knownBotExclusionSql().sql}`).get(channelId, botId, ...knownBots.knownBotExclusionSql().params).n;
    const level = points.levelOf(row.experience || 0);
    return `@${row.username} | سکه: ${row.points} (رتبه #${above + 1} از ${total}) | سطح ${level} | استریک: ${row.streak_days || 0} روز`;
  }
  if (command === 'shop') {
    const items = db.prepare('SELECT id, name, cost_points FROM reward_items WHERE channel_id = ? AND enabled = 1 ORDER BY id LIMIT 12').all(channelId);
    return items.length
      ? `فروشگاه سکه‌ای: ${items.map((item) => `${item.id}. ${item.name} — ${item.cost_points} سکه`).join(' | ')}`.slice(0, 500)
      : 'فروشگاه سکه‌ای فعلاً خالی است';
  }
  if (command === 'bug') {
    const r = bugReports.createReport(channelId, sender, args.join(' '));
    if (!r.ok) return `@${sender.username} گزارش قبلی‌ات ثبت شده؛ برای گزارش بعدی ${r.retryAfterSec} ثانیه صبر کن 🙏`;
    require('./telegram').notifyBugReport(channelId, sender.username, args.join(' ')).catch(() => {});
    return `@${sender.username} ثبت شد، ممنون 🙏 گزارش باگت با زمینه‌ی چت برای تیم پاتوق‌بات فرستاده شد.`;
  }
  if (SONG_COMMANDS.has(command)) {
    const isMod = canUseCommand(channelId, sender, 'moderator');
    if (command === 'songrequest') {
      const r = await songs.requestSong(channelId, args.join(' '), sender.username, { bypassLimits: isMod });
      if (!r.ok) return r.message;
      realtime.publish(channelId, 'songs', songs.view(channelId));
      const dur = r.song.duration_sec ? ` (${youtube.fmtDuration(r.song.duration_sec)})` : '';
      return r.now_playing
        ? `🎵 انتخاب اول صف: «${r.song.title}»${dur} — درخواست @${sender.username}`
        : `🎵 «${r.song.title}»${dur} به صف اضافه شد؛ جایگاه ${r.position} — درخواست @${sender.username}`;
    }
    const v = songs.view(channelId);
    if (command === 'currentsong') {
      if (!v.current) return 'الان آهنگی در حال پخش نیست. با !آهنگ درخواست بده!';
      const dur = v.current.duration_sec ? ` (${youtube.fmtDuration(v.current.duration_sec)})` : '';
      return `🎵 ${v.player.active&&!v.paused?'در حال پخش':'اول صف'}: «${v.current.title}»${dur}${v.current.requested_by ? ` — درخواست @${v.current.requested_by}` : ''}${v.paused ? ' (متوقف)' : ''}`;
    }
    if (command === 'songqueue') {
      const items = [v.current, ...v.queue].filter(Boolean);
      if (!items.length) return 'صف آهنگ خالی است. با !آهنگ درخواست بده!';
      return `صف آهنگ: ${items.slice(0, 6).map((s, i) => `${i + 1}. ${s.title}`).join(' | ')}${items.length > 6 ? ` و ${items.length - 6} آهنگ دیگر` : ''}`.slice(0, 500);
    }
    if (command === 'songskip') {
      const r = songs.voteSkip(channelId, sender.username, { isMod });
      realtime.publish(channelId, 'songs', songs.view(channelId));
      return r.message;
    }
    if (command === 'wrongsong') {
      const r = songs.wrongSong(channelId, sender.username);
      realtime.publish(channelId, 'songs', songs.view(channelId));
      return r.message;
    }
    if (command === 'songpause') { songs.control(channelId, 'pause'); realtime.publish(channelId, 'songs', songs.view(channelId)); return 'پخش آهنگ متوقف شد.'; }
    if (command === 'songresume') { songs.control(channelId, 'resume'); realtime.publish(channelId, 'songs', songs.view(channelId)); return 'پخش آهنگ ادامه پیدا کرد.'; }
    if (command === 'songstop') { songs.control(channelId, 'stop'); realtime.publish(channelId, 'songs', songs.view(channelId)); return 'پخش آهنگ قطع و صف خالی شد.'; }
    if (command === 'songvol') {
      const vol = Number(args[0]);
      if (!Number.isFinite(vol) || vol < 0 || vol > 100) return 'صدا را بین ۰ تا ۱۰۰ بنویس؛ مثلاً: !صدای‌آهنگ 60';
      songs.control(channelId, 'volume', vol);
      realtime.publish(channelId, 'songs', songs.view(channelId));
      return `صدای آهنگ روی ${Math.round(vol)} تنظیم شد.`;
    }
  }
  if (command === 'commands') {
    const catalog = builtinCatalogFor(channelId).filter((b) => {
      if (!b.enabled || !canUseCommand(channelId, sender, b.required_role)) return false;
      if (SONG_COMMANDS.has(b.key) && !isFeatureEnabled(settings, 'song_queue')) return false;
      if (LOYALTY_COMMANDS.has(b.key) && !isFeatureEnabled(settings, 'loyalty')) return false;
      if (RAFFLE_POLL_COMMANDS.has(b.key) && !isFeatureEnabled(settings, 'raffles_polls')) return false;
      if (LIVE_RATE_COMMANDS.has(b.key) && !isFeatureEnabled(settings, 'live_rates')) return false;
      return true;
    });
    const builtins = catalog.flatMap((b) => b.key === 'joke' ? [b.name, 'جوک'] : [b.name]);
    const custom = db.prepare('SELECT * FROM commands WHERE channel_id = ? AND enabled = 1').all(channelId)
      .filter((row) => canUseCommand(channelId, sender, row.required_role || 'all'))
      .map((row) => row.name);
    const globals = adminStore.activeGlobalCommandNames();
    // Keep custom commands and core builtins ahead of the full catalog so both fit cleanly in Kick's 500-char limit.
    const combined = [...new Set([...custom, ...globals, ...builtins])];
    return `دستورات: ${combined.map((name) => `${settings.prefix}${name}`).join('، ')}`.slice(0, 500);
  }
  return null;
}

// Returns true when the caller should stop: the bot explained instead of answering.
// 'unknown' never blocks a command (fail open): the status is re-checked on server
// start, every 30 minutes, on login and from the connections page — never per command,
// so a heavy re-check can neither slow down nor leak into command handling.
async function maybeExplainNotMod(channelId, settings) {
  const status = settings?.bot_mod_status || 'unknown';
  if (status !== 'not_mod') return false;
  const now = Date.now();
  if (now - (notModExplainedAt.get(channelId) || 0) < NOT_MOD_EXPLAIN_MS) return true;
  notModExplainedAt.set(channelId, now);
  try {
    await say(channelId, NOT_MOD_EXPLAIN_TEXT);
  } catch (e) {
    log('warn', 'bot', `توضیح مادریتور نشدن فرستاده نشد: ${e.message}`, channelId);
  }
  return true;
}

// Command replies go out ONLY via say() with the default as:'bot'
// (the PATOGHbot token — see assertBotIdentity). A failed send used to
// bubble up to webhooks.onChat, which logged one warn line; now the
// failure is logged HERE at error level with the command name and the
// Kick status, so a dead send path (401/403, no bot token, wrong bot
// account) is visible in the logs instead of looking like silence.
// Returns false when the reply could not be sent.
async function sendReply(channelId, text, commandName) {
  try {
    await say(channelId, text);
    return true;
  } catch (e) {
    const status = e.upstreamStatus ? ` (Kick ${e.upstreamStatus})` : e.httpStatus ? ` (${e.httpStatus})` : '';
    logLoudOnce(channelId, `send_fail:${commandName || 'command'}`, 'error', 'bot',
      `دستور ${commandName || '؟'}: ارسال جواب ناموفق شد${status}: ${e.message}`);
    return false;
  }
}

const COMMAND_UNAVAILABLE_TEXT = 'این دستور فعلاً در دسترس نیست؛ کمی بعد دوباره تلاش کن.';
// Repo-3 §7: an internal failure answers honestly instead of silence.
async function runCommand(channelId, sender, content) {
  try {
    return await runCommandInner(channelId, sender, content);
  } catch (e) {
    log('error', 'bot', `خطای داخلی دستور: ${e.message}`, channelId);
    try { await say(channelId, COMMAND_UNAVAILABLE_TEXT); } catch { /* send path down; logged above */ }
  }
}
async function runCommandInner(channelId, sender, content) {
  const text = content;
  if (knownBots.isKnownBot(sender?.username, sender?.id, null, sender?.badges)) return;
  const settings = getSettings(channelId);
  if (!isBotEnabled(settings)) {
    logLoudOnce(channelId, 'gate:disabled', 'warn', 'bot', 'دستور رسید اما ربات خاموش است (bot_enabled=false یا پرچم سراسری kick_chat_bot خاموش)', 10 * 60e3);
    return;
  }
  if (!content.startsWith(settings.prefix)) return;
  const parts = content.slice(settings.prefix.length).trim().split(/\s+/);
  const rawName = (parts.shift() || '').toLowerCase();
  const translated=require('./assistant/store').command(channelId,rawName);
  const name=BUILTIN_COMMANDS.has(rawName)||!BUILTIN_COMMANDS.has(translated)?rawName:translated;
  for (let i=0;i<parts.length;i++) {
    if (/^[۰-۹٠-٩]+$/.test(parts[i])) parts[i]=parts[i].replace(/[۰-۹٠-٩]/g,d=>String(d.charCodeAt(0)%16));
  }
  if (!name) return;

  const raffleKeyword = settings.features?.raffles_polls !== false && !BUILTIN_COMMANDS.has(name)
    ? db.prepare("SELECT keyword FROM raffles WHERE channel_id = ? AND status = 'open' ORDER BY id DESC LIMIT 1").get(channelId)?.keyword
    : null;
  const builtin = BUILTIN_COMMANDS.get(name === '\u0627\u0645\u062a\u06cc\u0627\u0632' ? 'points' : name) || (raffleKeyword?.toLowerCase() === name ? 'enter' : null);
  if (builtin) {
    if (LOYALTY_COMMANDS.has(builtin) && !isFeatureEnabled(settings, 'loyalty')) {
      logLoudOnce(channelId, 'gate:loyalty', 'warn', 'bot', `دستور ${name} رسید اما ویژگی وفاداری خاموش است`, 10 * 60e3);
      return;
    }
    if (RAFFLE_POLL_COMMANDS.has(builtin) && !isFeatureEnabled(settings, 'raffles_polls')) {
      logLoudOnce(channelId, 'gate:raffles_polls', 'warn', 'bot', `دستور ${name} رسید اما ویژگی قرعه‌کشی/نظرسنجی خاموش است`, 10 * 60e3);
      return;
    }
    if (LIVE_RATE_COMMANDS.has(builtin) && !isFeatureEnabled(settings, 'live_rates')) {
      logLoudOnce(channelId, 'gate:live_rates', 'warn', 'bot', `دستور ${name} رسید اما ویژگی نرخ زنده خاموش است`, 10 * 60e3);
      return;
    }
    if (SONG_COMMANDS.has(builtin) && !isFeatureEnabled(settings, 'song_queue')) {
      logLoudOnce(channelId, 'gate:song_queue', 'warn', 'bot', `دستور ${name} رسید اما صف آهنگ خاموش است`, 10 * 60e3);
      return;
    }
    if (DROP_COMMANDS.has(builtin) && !isFeatureEnabled(settings, 'point_drops')) return;
    if (PREDICTION_COMMANDS.has(builtin) && !isFeatureEnabled(settings, 'predictions')) return;
    if (QUEUE_COMMANDS.has(builtin) && !isFeatureEnabled(settings, 'viewer_queue')) return;
    const links = builtin === 'donate' ? channelLinks.supportReply(channelId, settings)
      : builtin === 'socials' ? channelLinks.networkReply(settings) : null;
    if (links === '') return;
    const entryMeta = BUILTIN_CATALOG.find((b) => b.key === builtin);
    const ov = (settings.builtin_overrides && settings.builtin_overrides[builtin]) || {};
    if (ov.enabled === false) {
      logLoudOnce(channelId, `gate:builtin_off:${builtin}`, 'warn', 'bot', `دستور ${name} رسید اما در تنظیمات کانال خاموش شده است`, 10 * 60e3);
      return;
    }
    const reqRole = ov.required_role || entryMeta?.role || 'all';
    if (!canUseCommand(channelId, sender, reqRole)) return;
    const cdSec = Number.isInteger(ov.cooldown_sec) ? ov.cooldown_sec : 0;
    if (cdSec > 0) {
      const cdKey = `${channelId}:builtin:${builtin}`;
      const now = Date.now();
      if (now - (builtinCooldowns.get(cdKey) || 0) < cdSec * 1000) return;
      builtinCooldowns.set(cdKey, now);
    }

    if (await maybeExplainNotMod(channelId, settings)) return;

    if (builtin === 'give') {
      if (!canUseCommand(channelId, sender, 'broadcaster')) {
        await sendReply(channelId, 'انتقال سکه فقط توسط استریمر انجام می‌شود.', name);
        return;
      }
      const targetName = String(parts[0] || '').replace(/^@/, '').replace(/[^a-z0-9_]/gi, '').slice(0, 30);
      const amount = Number(parts[1]);
      if (!targetName || !Number.isSafeInteger(amount) || amount < 1 || amount > points.MAX_GIFT) {
        await sendReply(channelId, `روش استفاده: ${settings.prefix}give @کاربر مقدار (حداکثر ${points.MAX_GIFT} سکه)`, name);
        return;
      }
      const cooldownKey = `${channelId}:${sender.id}`;
      const now = Date.now();
      if (now - (giveCooldowns.get(cooldownKey) || 0) < 60e3) {
        await sendReply(channelId, `برای انتقال بعدی ${Math.ceil((60e3 - (now - giveCooldowns.get(cooldownKey))) / 1000)} ثانیه صبر کنید`, name);
        return;
      }
      let transfer;
      try {
        transfer = points.transfer(channelId, sender.id, targetName, amount);
      } catch (error) {
        if (!error.httpStatus) throw error;
        await sendReply(channelId, error.message, name);
        return;
      }
      giveCooldowns.set(cooldownKey, now);
      await sendReply(channelId, `@${transfer.sender}، ${transfer.amount} سکه به @${transfer.recipient} منتقل شد`, name);
      return;
    }
    if (builtin === 'buy') {
      const itemId = Number(parts[0]);
      if (!Number.isSafeInteger(itemId) || itemId < 1) {
        await sendReply(channelId, `برای خرید، شماره‌ی جایزه را وارد کنید؛ مثال: ${settings.prefix}buy 1`, name);
        return;
      }
      let redemption;
      try {
        redemption = rewards.purchase(channelId, sender.id, sender.username, itemId, parts.slice(1).join(' '));
      } catch (error) {
        if (!error.httpStatus) throw error;
        await sendReply(channelId, error.message, name);
        return;
      }
      await sendReply(channelId, `@${sender.username} درخواست «${redemption.name}» ثبت شد؛ هزینه ${redemption.cost_points} سکه. برای تحویل، استریمر باید درخواست را بررسی کند.`, name);
      return;
    }

    const text = links ?? await builtinReply(channelId, sender, builtin, settings, parts, name);
    if (text) await sendReply(channelId, text, name);
    return;
  }

  // Point-drop claim: the claim word is streamer-chosen, so it is matched
  // here (after builtins, which always win a name clash).
  if (isFeatureEnabled(settings, 'point_drops')) {
    const drop = engagement.activeDrop(channelId);
    if (drop && name === drop.claim_command) {
      if (await maybeExplainNotMod(channelId, settings)) return;
      const r = engagement.claimDrop(channelId, sender);
      if (r.claimed) {
        realtime.publish(channelId, 'engagement', {});
        await sendReply(channelId, `@${sender.username} ${faN(r.amount)} سکه دراپ را گرفتی! (${faN(r.claims)} نفر تا الان)`, name);
      } else if (r.reason === 'already') {
        await sendReply(channelId, `@${sender.username} این دراپ را قبلاً گرفته‌ای.`, name);
      } else if (r.reason === 'full') {
        await sendReply(channelId, 'ظرفیت این دراپ تمام شده است.', name);
      }
      return;
    }
  }

  // Chat-created custom commands (!addcom, server/custom-commands.js):
  // channel-scoped, variables expanded, tried after builtins and before
  // the dashboard DB commands.
  const ccResponse = customCommands.match(parts.length ? `${name} ${parts.join(' ')}` : name, channelId);
  if (ccResponse) {
    if (await maybeExplainNotMod(channelId, settings)) return;
    await sendReply(channelId, await variables.expand(ccResponse, {
      channelId, sender, args: parts, count: 0,
    }), name);
    return;
  }

  // Social commands (!اینستا/!insta, !ایکس/!x, !تلگرام, !یوتیوب,
  // !دیسکورد/discord): built from the saved accounts; silent when unset.
  const socialReplies = social.socialCommandReplies(settings);
  if (socialReplies.has(name)) {
    const network = social.NETWORKS.find(n => n.commands.includes(name));
    const key = 'social_' + network.key;
    const ov = settings.builtin_overrides?.[key] || {};
    if (ov.enabled === false || !canUseCommand(channelId, sender, ov.required_role || 'all')) return;
    const stamp = channelId + ':builtin:' + key;
    if (ov.cooldown_sec && Date.now() - (builtinCooldowns.get(stamp) || 0) < ov.cooldown_sec * 1000) return;
    builtinCooldowns.set(stamp, Date.now());
    if (await maybeExplainNotMod(channelId, settings)) return;
    await sendReply(channelId, socialReplies.get(name), name);
    return;
  }

  const candidates = db.prepare('SELECT * FROM commands WHERE channel_id = ? AND enabled = 1').all(channelId);
  const cmd = candidates.find((row) => row.name === name || aliasesOf(row).includes(name));  if (cmd) {
    if (!canUseCommand(channelId, sender, cmd.required_role || 'all')) return;
    if (cmd.live_only && !db.prepare('SELECT 1 FROM live_state WHERE channel_id = ? AND is_live = 1').get(channelId)) return;
    if (await maybeExplainNotMod(channelId, settings)) return;

    const now = Date.now();
    const key = `${channelId}:${cmd.id}`;
    const userKey = `${key}:${sender.id}`;
    if (cmd.cooldown_sec > 0 && now - (cooldowns.get(key) || 0) < cmd.cooldown_sec * 1000) return;
    if (cmd.min_messages > 0 && cooldowns.has(key)) {
      const since = db.prepare('SELECT COUNT(*) AS n FROM chat_messages WHERE channel_id = ? AND created_at > ?').get(channelId, cooldowns.get(key))?.n || 0;
      if (since < cmd.min_messages) return;
    }
    if (cmd.user_cooldown_sec > 0 && now - (userCooldowns.get(userKey) || 0) < cmd.user_cooldown_sec * 1000) return;
    cooldowns.set(key, now);
    userCooldowns.set(userKey, now);
    db.prepare('UPDATE commands SET uses = uses + 1 WHERE id = ? AND channel_id = ?').run(cmd.id, channelId);
    const count = db.prepare('SELECT uses FROM commands WHERE id = ? AND channel_id = ?').get(cmd.id, channelId)?.uses || 0;
    await sendReply(channelId, await expandCommand(cmd.response, channelId, sender, cmd, count, parts), name);
    return;
  }

  const globalCmd = adminStore.findActiveGlobalCommand(name);
  if (globalCmd && canUseCommand(channelId, sender, globalCmd.required_role || 'all')) {
    if (await maybeExplainNotMod(channelId, settings)) return;
    const now = Date.now();
    const key = `${channelId}:global:${globalCmd.id}`;
    if (globalCmd.cooldown_sec > 0 && now - (cooldowns.get(key) || 0) < globalCmd.cooldown_sec * 1000) return;
    cooldowns.set(key, now);
    db.prepare('UPDATE global_commands SET uses = uses + 1 WHERE id = ?').run(globalCmd.id);
    const count = Number(globalCmd.uses || 0) + 1;
    await sendReply(channelId, await expandCommand(globalCmd.response, channelId, sender, globalCmd, count, parts), name);
  }
}

module.exports = { canUseCommand, say, remove, runCommand, COMMAND_UNAVAILABLE_TEXT, toChatView, topChatterOf, BUILTIN_CATALOG, builtinCatalogFor, funFor, NOT_MOD_EXPLAIN_MS, NOT_MOD_EXPLAIN_TEXT, SHOUTOUT_COOLDOWN_MS };
