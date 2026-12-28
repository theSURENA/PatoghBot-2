const { str, check, digits, clean } = require('./store');
const { validate } = require('../flows/model');
const allowed = [
  'chat',
  'telegram',
  'pause',
  'resume',
  'skip',
  'delay',
  'text',
  'scene',
  'saveReplay',
  'title',
  'tts',
];
function safeDraft(v) {
  check(
    ['manual', 'follow', 'gift', 'sub', 'donation', 'live', 'offline', 'command', 'raid', 'scene'].includes(
      v?.trigger?.type,
    ),
    'رویداد پشتیبانی نمی‌شود.',
  );
  const trigger = { type: v.trigger.type };
  if (['command', 'scene'].includes(trigger.type)) trigger.text = str(v.trigger.text, 120, true);
  check(Array.isArray(v.actions) && v.actions.length <= 12, 'مراحل قابل تشخیص نیستند.');
  const actions = v.actions.map((a) => {
    check(allowed.includes(a?.type), 'این مرحله را دستی در ویرایشگر اضافه کنید.');
    const x = { type: a.type };
    if (a.type === 'delay') x.seconds = a.seconds;
    if (a.type === 'scene') x.scene = str(a.scene, 160, true);
    if (['chat', 'telegram', 'text', 'title', 'tts'].includes(a.type)) x.text = str(a.text, 240, true);
    return x;
  });
  const f = { name: str(v.name || 'برنامهٔ تازه', 80, true), trigger, enabled: false, actions, cooldown: 15 };
  if (v.amount != null) {
    check(trigger.type === 'donation' && Number.isSafeInteger(v.amount) && v.amount >= 0 && v.amount <= 1e12);
    f.condition = { op: 'number', field: 'amount', compare: v.strict ? '>' : '>=', value: v.amount };
  }
  return validate(f);
}
function local(raw) {
  const t = digits(raw).replace(/(\d)[,٬](?=\d)/g, '$1');
  const type = [
    ['donation', /دونیت|حمایت/],
    ['gift', /گیفت/],
    ['follow', /فالو/],
    ['sub', /ساب/],
    ['live', /شروع پخش|شروع استریم/],
    ['offline', /پایان پخش/],
    ['manual', /دکمه|دستی/],
  ].find((x) => x[1].test(t))?.[0];
  check(type, 'رویداد را مشخص کن، مثلاً «با هر فالو».');
  const amount = t.match(/(\d+)\s*(هزار|میلیون)?\s*(?:تومان|تومن)/);
  const actions = [];
  const rules = [
    [/مکث|توقف|متوقف|قطع کن/g, () => ({ type: 'pause' })],
    [/(\d+)\s*ثانیه/g, (m) => ({ type: 'delay', seconds: +m[1] })],
    [/ادامه|از سر بگیر/g, () => ({ type: 'resume' })],
    [/کلیپ|بازپخش/g, () => ({ type: 'saveReplay' })],
    [/آهنگ بعدی/g, () => ({ type: 'skip' })],
    [/صحنه\s*«([^»]+)»/g, (m) => ({ type: 'scene', scene: m[1] })],
    [
      /(چت|تلگرام|اعلان|نمایش|بخوان|عنوان)\s*«([^»]+)»/g,
      (m) => ({
        type: { چت: 'chat', تلگرام: 'telegram', اعلان: 'text', نمایش: 'text', بخوان: 'tts', عنوان: 'title' }[
          m[1]
        ],
        text: m[2],
      }),
    ],
  ];
  for (const [re, build] of rules)
    for (const m of t.matchAll(re))
      if (!t.slice(0, m.index).match(/«[^»]*$/)) actions.push({ i: m.index, ...build(m) });
  if (t.includes('تلگرام') && !actions.some((a) => a.type === 'telegram'))
    actions.push({ i: t.indexOf('تلگرام'), type: 'telegram', text: 'رویداد تازه در پخش ثبت شد.' });
  check(actions.length, 'عملیات تشخیص داده نشد. متن پیام یا نام صحنه را داخل «» بگذارید.');
  return safeDraft({
    trigger: { type },
    name: raw.slice(0, 55),
    actions: actions.sort((a, b) => a.i - b.i),
    amount: amount ? +amount[1] * ({ هزار: 1000, میلیون: 1000000 }[amount[2]] || 1) : undefined,
    strict: t.includes('بیشتر'),
  });
}
async function draft(raw, ai) {
  const text = str(raw, 600, true);
  if (!ai)
    return {
      draft: local(text),
      warning:
        'پردازش محلی فقط مراحل شناخته‌شده را می‌سازد. شرط‌ها، ترتیب و متن را پیش از فعال‌سازی بررسی کن.',
    };
  check(process.env.GEMINI_API_KEY, 'سرویس هوش مصنوعی روی سرور تنظیم نشده. از تبدیل محلی استفاده کن.');
  const model = require('../support').GEMINI_MODELS[0];
  const prompt =
    'Convert Persian to a disabled automation. JSON {name,trigger:{type,text?},amount?:number in toman,strict?:boolean,actions:[{type,text?,seconds?,scene?}]}. Trigger manual/follow/gift/sub/donation/live/offline/command/raid/scene. Actions ' +
    allowed.join('/') +
    '. Use delay seconds, scene scene, text for overlay, chat for bot. Never invent details. If unsupported return {"unsupported":true}. Input: ' +
    clean(text);
  const res = await fetch(
    'https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: 'application/json', maxOutputTokens: 1800 },
      }),
      signal: AbortSignal.timeout(14000),
    },
  );
  check(res.ok, 'مدل پاسخ نداد. دوباره تلاش کن.');
  let v;
  try {
    v = JSON.parse((await res.json()).candidates[0].content.parts[0].text);
  } catch {}
  check(v && !v.unsupported, 'درخواست را به مراحل ساده‌تر تقسیم کن.');
  return { draft: safeDraft(v), warning: 'پیش‌نویس هوش مصنوعی را قبل از فعال‌سازی بررسی کن.' };
}
module.exports = { draft, local, safeDraft };
