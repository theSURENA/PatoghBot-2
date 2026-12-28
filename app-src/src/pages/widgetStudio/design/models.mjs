// مدل‌های چیدمان (Layout Models) واقعی برای تمام ویجت‌های پاتوق‌بات و معادل‌های مگاپرامپت

export const MODELS = {
  W00: {
    defaultModel: 'banner',
    models: [
      { id: 'banner', nameFa: 'بنر افقی', hint: 'نوار متن اصلی با تیتر و زیرنویس متوازن' },
      { id: 'pill', nameFa: 'کپسول فشرده', hint: 'برچسب باریک و شیک برای بالای صحنه' },
      { id: 'ribbon', nameFa: 'روبان جشن', hint: 'بنر با نوار کناری و تأکید رنگی' },
      { id: 'minimal', nameFa: 'مینیمال شفاف', hint: 'فقط تایپوگرافی تمیز با هاله خوانا' },
    ],
  },
  W01: {
    defaultModel: 'banner',
    models: [
      { id: 'banner', nameFa: 'بنر افقی', hint: 'نوار کلاسیک اعلان با آیکون و پیام در یک ردیف' },
      { id: 'card', nameFa: 'کارت رسانه', hint: 'کارت کامل با کادر تصویر و پیام برجسته' },
      { id: 'badge', nameFa: 'نشان گرد', hint: 'مدال فشرده و چشم‌نواز در گوشه صحنه' },
      { id: 'center-big', nameFa: 'نمایش بزرگ مرکزی', hint: 'اعلان سینمایی بزرگ برای لحظه‌های ویژه' },
      { id: 'hud-side', nameFa: 'HUD کنار صفحه', hint: 'پنجره تاکتیکال با براکت و برچسب ردیف' },
      { id: 'comic', nameFa: 'انفجار کمیکی', hint: 'برش زاویه‌دار پرانرژی با تیتر ضخیم' },
    ],
  },
  W02: {
    defaultModel: 'card',
    models: [
      { id: 'card', nameFa: 'کارت دونیت', hint: 'نمایش مبلغ، نام حامی و پیام در کارت متوازن' },
      { id: 'banner', nameFa: 'بنر افقی', hint: 'نوار افقی سریع برای دونیت‌های متوالی' },
      { id: 'center-big', nameFa: 'جشن مرکزی', hint: 'تأکید بزرگ روی مبلغ و پیام حامی' },
      { id: 'hud-side', nameFa: 'پنل تاکتیکال', hint: 'سبک نظامی با شاخص سطح حمایت' },
      { id: 'comic', nameFa: 'کمیک اکشن', hint: 'افکت زاویه‌دار برای حمایت‌های ویژه' },
      { id: 'badge', nameFa: 'نشان فشرده', hint: 'مدال کوچک کنار وب‌کم' },
    ],
  },
  W04: {
    defaultModel: 'speech',
    models: [
      { id: 'speech', nameFa: 'حباب گفتار', hint: 'پیام صوتی داخل حباب همراه موج صدا' },
      { id: 'card', nameFa: 'کارت گوینده', hint: 'کارت مرتب با نام فرستنده و نوار موج' },
      { id: 'ribbon', nameFa: 'روبان صوتی', hint: 'نوار باریک پایین تصویر' },
    ],
  },
  W05: {
    defaultModel: 'bar',
    models: [
      { id: 'bar', nameFa: 'نوار استاندارد', hint: 'نوار پیشرفت کلاسیک با درصد و مبلغ' },
      { id: 'pill', nameFa: 'کپسول باریک', hint: 'هدف مینیمال و کم‌جا برای بالای صفحه' },
      { id: 'segmented', nameFa: 'بخش‌بخش', hint: 'تقسیم شده به ۱۰ خانه مجزا' },
      { id: 'ring', nameFa: 'حلقه مرکزی', hint: 'نمودار دایره‌ای پیشرفت با عدد وسط' },
      { id: 'blocks', nameFa: 'بلوک‌های XP', hint: 'پله‌های مربعی سبک ووکسل و ماینکرفت' },
      { id: 'thermo', nameFa: 'دماسنج عمودی', hint: 'لوله عمودی پرشونده مناسب کنار صحنه' },
      { id: 'top-banner', nameFa: 'نوار بالای صحنه', hint: 'پهنای کامل مناسب نوار بالای استریم' },
    ],
  },
  W06: {
    defaultModel: 'list',
    models: [
      { id: 'list', nameFa: 'لیست رویداد', hint: 'ردیف‌های منظم آخرین فعالیت‌ها' },
      { id: 'podium', nameFa: 'سکوی سه‌نفره', hint: 'نمایش طلا/نقره/برنز برای برترین‌ها' },
      { id: 'cards', nameFa: 'کارت‌های مدال‌دار', hint: 'کارت‌های جداگانه با برچسب رتبه' },
      { id: 'dock', nameFa: 'داک فشرده', hint: 'چینش افقی کم‌ارتفاع برای پایین تصویر' },
      { id: 'timeline', nameFa: 'خط زمانی', hint: 'نقطه و خط عمودی کنار هر رویداد' },
    ],
  },
  W11: {
    defaultModel: 'poster',
    models: [
      { id: 'poster', nameFa: 'پوستر تمام‌قاب', hint: 'عنوان بزرگ مرکزی با زمان‌سنج و افکت پس‌زمینه' },
      { id: 'split', nameFa: 'دو ستونی', hint: 'تیتر و ساعت در یک سمت، برنامه در سمت دیگر' },
      { id: 'minimal', nameFa: 'مینیمال آرام', hint: 'فضای خالی بیشتر و تمرکز بر پیام' },
    ],
  },
  W17: {
    defaultModel: 'digital',
    models: [
      { id: 'digital', nameFa: 'دیجیتال کلاسیک', hint: 'عددهای خوانای تک‌عرض با برچسب بالا' },
      { id: 'flip', nameFa: 'ساعت برگه‌ای', hint: 'کارت‌های مجزا برای ساعت، دقیقه و ثانیه' },
      { id: 'big', nameFa: 'عدد غول‌پیکر', hint: 'تأکید حداکثری روی زمان باقی‌مانده' },
      { id: 'minimal', nameFa: 'فشرده ساده', hint: 'فقط عدد و عنوان در یک خط' },
      { id: 'ribbon', nameFa: 'روبان زمان', hint: 'نوار افقی با آیکون ساعت و progress' },
    ],
  },
  W17c: {
    defaultModel: 'pill',
    models: [
      { id: 'pill', nameFa: 'کپسول کوچک', hint: 'زمان‌سنج جمع‌وجور گوشه تصویر' },
      { id: 'flip', nameFa: 'برگه‌ای', hint: 'دو کارت کوچک دقیقه و ثانیه' },
      { id: 'big', nameFa: 'عدد برجسته', hint: 'تمرکز کامل روی عدد با کادر شفاف' },
      { id: 'eye', nameFa: 'نشان زنده', hint: 'نشانگر چشم/نقطه قرمز کنار زمان' },
    ],
  },
  W30: {
    defaultModel: 'subtitle',
    models: [
      { id: 'subtitle', nameFa: 'زیرنویس سینمایی', hint: 'متن مرکزی با پس‌زمینه نیمه‌شفاف خوانا' },
      { id: 'speech', nameFa: 'حباب گوینده', hint: 'کادر حبابی کنار تصویر استریمر' },
      { id: 'ticker', nameFa: 'نوار خبری', hint: 'متن روان افقی پایین صفحه' },
    ],
  },
  W31: {
    defaultModel: 'canvas',
    models: [
      { id: 'canvas', nameFa: 'قاب نقاشی', hint: 'بوم با حاشیه تمیز و برچسب بالا' },
      { id: 'polaroid', nameFa: 'عکس فوری', hint: 'کادر سفید ضخیم با یادداشت پایین' },
      { id: 'pixel-grid', nameFa: 'شبکه پیکسلی', hint: 'نمایش خطوط شبکه برای هنر پیکسلی' },
    ],
  },
  W32: {
    defaultModel: 'card',
    models: [
      { id: 'card', nameFa: 'کارت آزاد', hint: 'قاب آماده برای CSS و JS سفارشی' },
      { id: 'raw', nameFa: 'خام بدون قاب', hint: 'حداقل استایل برای کنترل کامل' },
      { id: 'hud', nameFa: 'پنل HUD', hint: 'کادر فنی آماده برای آمارهای شخصی' },
    ],
  },
  W33: {
    defaultModel: 'frame',
    models: [
      { id: 'frame', nameFa: 'قاب استاندارد', hint: 'حاشیه متحرک دور وب‌کم یا گیم' },
      { id: 'webcam-pro', nameFa: 'قاب وب‌کم حرفه‌ای', hint: 'همراه نوار نام و وضعیت زنده' },
      { id: 'hud-cam', nameFa: 'اسکوپ تاکتیکال', hint: 'براکت‌های گوشه و نشانگر Corner' },
    ],
  },
  W37: {
    defaultModel: 'card',
    models: [
      { id: 'card', nameFa: 'کارت مناسبتی', hint: 'چیدمان جشن با تیتر و پیام تبریک' },
      { id: 'banner', nameFa: 'بنر جشن', hint: 'نوار افقی مناسب بالای صحنه' },
      { id: 'arch', nameFa: 'طاق ایرانی', hint: 'کادر هلالی اصیل برای نوروز و یلدا' },
    ],
  },
  W38: {
    defaultModel: 'list',
    models: [
      { id: 'list', nameFa: 'لیست ساده', hint: 'پیام‌های خوانای پشت‌سرهم' },
      { id: 'bubbles', nameFa: 'حباب چت', hint: 'هر پیام در حباب گرد مجزا' },
      { id: 'terminal', nameFa: 'ترمینال', hint: 'خطوط تک‌رنگ هکری با > ابتدای خط' },
      { id: 'hud-lines', nameFa: 'خطوط HUD', hint: 'پیام‌ها با شماره ردیف و خط کناری' },
      { id: 'dialogue', nameFa: 'گفت‌وگو', hint: 'پیام‌های متناوب در دو سوی قاب' },
      { id: 'spotlight', nameFa: 'آخرین پیام', hint: 'تأکید روی پیام تازه و محو کردن پیام‌های قبل' },
      { id: 'cloud', nameFa: 'ابر پیام', hint: 'چیدمان نرم و شناور پیام‌ها' },
      { id: 'cards', nameFa: 'کارت‌های انباشته', hint: 'کارت‌های با سایه و فاصله مستقل' },
    ],
  },
  W40: {
    defaultModel: 'card',
    models: [
      { id: 'card', nameFa: 'کارت الگو', hint: 'نمایش خروجی شمارنده یا متن' },
      { id: 'counter', nameFa: 'شمارنده بزرگ', hint: 'عدد مرکزی برجسته و خوانا' },
      { id: 'chip', nameFa: 'چیپ فشرده', hint: 'برچسب یک‌خطی برای گوشه تصویر' },
    ],
  },
  W41: {
    defaultModel: 'poster',
    models: [
      { id: 'poster', nameFa: 'کاور تمام‌صفحه', hint: 'عنوان مرکزی با اطلاعات برنامه' },
      { id: 'split', nameFa: 'دو پنلی', hint: 'تقسیم صحنه به اطلاعات و فضای چت' },
      { id: 'grid', nameFa: 'شبکه برنامه', hint: 'کارت‌های برنامه هفتگی کنار هم' },
    ],
  },
  W42: {
    defaultModel: 'card',
    models: [
      { id: 'card', nameFa: 'کارت پلیر', hint: 'کاور، عنوان و نوار موج صوتی' },
      { id: 'vinyl', nameFa: 'صفحه گرام', hint: 'دیسک چرخان کنار اطلاعات قطعه' },
      { id: 'cassette', nameFa: 'کاست رترو', hint: 'قاب نوار کاست نوستالژیک' },
      { id: 'mini', nameFa: 'مینی‌پلیر', hint: 'نوار باریک جمع‌وجور' },
      { id: 'ticker', nameFa: 'نوار متن', hint: 'فقط عنوان روان در یک سطر' },
      { id: 'neon', nameFa: 'پنل نئونی', hint: 'اکولایزر درخشان نئونی' },
    ],
  },
  W44: {
    defaultModel: 'pill',
    models: [
      { id: 'pill', nameFa: 'نشان وضعیت', hint: 'چراغ سبز/قرمز و خلاصه اتصال' },
      { id: 'odometer', nameFa: 'شمارنده دیجیتال', hint: 'نمایش دقیق آمار و پینگ' },
      { id: 'eye', nameFa: 'آیکون زنده', hint: 'نشانگر جمع‌وجور کنار تصویر' },
    ],
  },
  W45: {
    defaultModel: 'card',
    models: [
      { id: 'card', nameFa: 'کارت پروفایل تم', hint: 'نمایش پالت رنگی، فونت و قاب فعال' },
      { id: 'swatches', nameFa: 'پالت افقی', hint: 'نوار نمونه‌رنگ‌های تم فعلی' },
      { id: 'badge', nameFa: 'برچسب کوچک', hint: 'نام تم و فونت در یک خط' },
    ],
  },
  scene: {
    defaultModel: 'stage',
    models: [
      { id: 'stage', nameFa: 'صحنه استاندارد', hint: 'چیدمان آزاد ۱۶:۹ همه لایه‌ها' },
      { id: 'framed', nameFa: 'صحنه قاب‌دار', hint: 'افزودن حاشیه تم روی کل صحنه' },
      { id: 'cinematic', nameFa: 'سینمایی عریض', hint: 'نوارهای مشکی نازک بالا و پایین' },
    ],
  },
};

function modelSet(kind) {
  if (kind === 'W09') return MODELS.W38;
  if (/^W05[b-e]$/.test(kind)) return MODELS.W05;
  if (/^W17[a-g]$/.test(kind) && !MODELS[kind]) return MODELS.W17;
  return MODELS[kind] || MODELS.W00;
}

export function modelsFor(kind) {
  const supported=['pill','ribbon','minimal','card','badge','center-big','hud-side','comic','speech','bar','segmented','ring','blocks','thermo','top-banner','podium','cards','dock','timeline','split','flip','big','eye','subtitle','raw','hud','hud-cam','arch','bubbles','terminal','hud-lines','dialogue','spotlight','cloud','counter','chip','odometer','framed','cinematic'];
  const hasModels=MODELS[kind]||kind==='W09'||/^W05[b-e]$|^W17[a-f]$/.test(kind);
  if(!hasModels)return [];
  return modelSet(kind).models.filter(m=>supported.includes(m.id));
}

export function defaultModelFor(kind) {
  return modelSet(kind).defaultModel;
}

export function normalizeModel(kind, model) {
  const entry = modelSet(kind);
  if (model && entry.models.some((m) => m.id === model)) return model;
  return entry.defaultModel;
}
