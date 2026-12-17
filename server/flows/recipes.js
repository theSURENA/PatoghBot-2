const mod = { op: 'role', role: 'moderator' };
const chat = (text) => ({ type: 'chat', text });
const sound = (url) => ({ type: 'sound', url });
const cmd = (text) => ({ type: 'command', text });
const recipe = (key, name, description, trigger, actions, options = {}) => ({
  key,
  description,
  flow: { name, enabled: true, trigger, actions, ...options },
});
module.exports = [
  recipe(
    'welcome',
    'خوشامد به تازه‌وارد',
    'فقط با اولین پیام هر بیننده، در چت خوشامد بگو.',
    { type: 'first' },
    [chat('درود {name}، به پاتوق خوش آمدی!')],
  ),
  recipe(
    'hype',
    'صدای هایپ',
    'با فرمان !هایپ روی اورلی صدا پخش کن. فاصلهٔ پخش ۳۰ ثانیه است.',
    cmd('!هایپ'),
    [sound('fanfare')],
    { cooldown: 30 },
  ),
  recipe(
    'third',
    'جشن هر سومین دونیت',
    'بعد از سه حمایت، صدا و متن روی اورلی نمایش بده و از نو بشمار.',
    { type: 'donation' },
    [sound('coin'), { type: 'text', text: 'حمایت شمارهٔ {count}، سپاس از {name}!' }],
    { target: 3 },
  ),
  recipe(
    'voice',
    'تشکر صوتی',
    'حمایت از ۱۰۰ هزار تومان را با صدای فارسی روی اورلی بخوان.',
    { type: 'donation', minimum: 100000 },
    [{ type: 'tts', minimum: 0, text: '{name} عزیز، از حمایت شما سپاسگزاریم.' }],
    { cooldown: 15 },
  ),
  recipe(
    'raid',
    'خوشامد رید',
    'برای ۵ بیننده یا بیشتر پیام بفرست. نیاز به اتصال وب‌هوک رید دارد.',
    { type: 'raid', minimum: 5 },
    [chat('درود {name}، به تو و {viewers} همراهت خوشامد می‌گوییم!')],
  ),
  recipe(
    'raffle',
    'قرعه‌کشی از چت',
    'با دکمهٔ اجرا قرعه را باز کن. بیننده با نوشتن شرکت وارد می‌شود.',
    { type: 'manual' },
    [
      { type: 'raffle', text: 'قرعه‌کشی پاتوق', keyword: 'شرکت' },
      chat('برای ورود به قرعه‌کشی، «شرکت» بنویسید.'),
    ],
  ),
  recipe(
    'break',
    'استراحت با فرمان ماد',
    'با !استراحت به صحنهٔ «استراحت» در OBS متصل برو.',
    cmd('!استراحت'),
    [{ type: 'scene', scene: 'استراحت' }],
    { condition: mod, cooldown: 10 },
  ),
  recipe(
    'telegram',
    'خبر شروع در تلگرام',
    'شروع پخش را به گفت‌وگوی متصل به کانال بفرست.',
    { type: 'live' },
    [{ type: 'telegram', text: 'پخش زنده شروع شد! {message}' }],
    { cooldown: 120 },
  ),
  recipe(
    'social',
    'یادآوری شبکه‌های اجتماعی',
    'هر ۲۰ دقیقه هنگام پخش پیام بده، مگر اینکه چت ۵ دقیقه ساکت باشد.',
    { type: 'timer', interval: 1200, quiet: 300 },
    [chat('برای دنبال کردن پاتوق در شبکه‌های اجتماعی، فرمان !تلگرام را بنویسید.')],
    { live: true },
  ),
  ...['مرگ', 'برد'].map((word) =>
    recipe(
      word === 'مرگ' ? 'deaths' : 'wins',
      'شمارندهٔ ' + word,
      'ماد با فرمان !' + word + ' یک مورد ثبت می‌کند. با پخش تازه از صفر شروع می‌شود.',
      cmd('!' + word),
      [chat('تعداد ' + word + ' این پخش · {count}')],
      { condition: mod, reset: 'session' },
    ),
  ),
];
