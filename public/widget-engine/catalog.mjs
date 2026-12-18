// Restored minimal ES module stub (original file truncated during GitHub import)
export const sounds = [
  'خاموش',
  'فالو کوتاه', 'فالو گرم', 'فالو روشن', 'فالو نرم',
  'ساب کلاسیک', 'ساب طلایی', 'ساب آرام', 'ساب جشن',
  'حمایت سکه', 'حمایت زنگ', 'حمایت اوج', 'حمایت ویژه',
  'امتیاز ریز', 'امتیاز بپر', 'امتیاز شفاف', 'امتیاز گرم',
  'مرحله تازه', 'مرحله صعود', 'مرحله زنگ', 'مرحله نور',
  'جشن یلدا', 'جشن نوروز', 'جشن پایان', 'جشن کلید',
];

export const templates = [
  'شروع پخش', 'استراحت کوتاه', 'پایان پخش', 'صحنه اصلی',
  'برنامه هفتگی', 'توضیحات کانال', 'لینک‌های اجتماعی', 'قوانین چت',
  'نوروز', 'شب یلدا', 'ویژه آخر هفته', 'رویداد مشترک',
];

export const alerts = {
  follow: ['فالو'],
  sub: ['ساب'],
  gift: ['ساب هدیه'],
  donation: ['حمایت مالی'],
  raid: ['رید'],
  reward: ['جایزه چنل‌پوینت'],
};

export const frameFields = {
  at: ['زمان', 50, 1, 99],
  scale: ['مقیاس', 1, 0.2, 3],
  opacity: ['شفافیت', 1, 0, 1],
  offsetX: ['جابه‌جایی افقی', 0, -500, 500],
  offsetY: ['جابه‌جایی عمودی', 0, -500, 500],
};

export const variantFields = {
  from: ['از مبلغ', 0, 0, 1000000000],
  to: ['تا مبلغ', -1, -1, 1000000000],
  effect: ['جلوه', ['ساده', 'درخشش', 'جشن'], 0, 0],
  headline: ['تیتر', '', 80, 0],
};

export function initialFields(schema) {
  const out = {};
  for (const [k, spec] of Object.entries(schema || {})) {
    const val = spec[1];
    out[k] = Array.isArray(val) ? val[0] : val;
  }
  return out;
}

export function suggestedVariants() {
  return [
    { from: 0, to: 50000, effect: 'ساده', headline: 'حمایت تازه' },
    { from: 50000, to: 200000, effect: 'درخشش', headline: 'حمایت عالی' },
    { from: 200000, to: -1, effect: 'جشن', headline: 'حمایت ویژه' },
  ];
}

export function ruleFields() {
  return {
    enabled: ['فعال', true, 0, 0],
    duration: ['مدت نمایش (ثانیه)', 6, 1, 60],
    template: ['متن پیام', '{user}', 160, 0],
    media: ['تصویر یا ویدئو', '', 0, 0],
    audio: ['صدای شخصی', '', 0, 0],
  };
}

export function options(kind = 'W00') {
  const base = {
    sound: ['صدا', sounds, 0, 0],
    volume: ['بلندی صدا', 0.6, 0, 1],
    filter: ['پالایش پیام', ['همه', 'بدون لینک'], 0, 0],
  };
  if (kind.startsWith('W05')) {
    return {
      ...base,
      target: ['هدف', 1000000, 1, 100000000000],
      unit: ['واحد', 'تومان', 32, 0],
      baseline: ['مبنا', 0, 0, 100000000000],
      priorBaseline: ['مبنای قبلی', 0, 0, 100000000000],
      priorCount: ['تعداد قبلی', 0, 0, 100000000000],
      resetAt: ['زمان بازنشانی', 0, 0, 9999999999999],
    };
  }
  return {
    ...base,
    label: ['عنوان فرعی', '', 80, 0],
  };
}
