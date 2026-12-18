// کاتالوگ تزئینات، قاب‌ها، بافت‌ها، پترن‌ها، لبه‌ها، هاله‌ها، خانواده‌های سبک و انیمیشن‌ها

export const STYLE_FAMILIES = [
  { id: 'minimal', nameFa: 'مینیمال' },
  { id: 'glass', nameFa: 'شیشه‌ای' },
  { id: 'neon', nameFa: 'نئون' },
  { id: 'cyber', nameFa: 'سایبری' },
  { id: 'retro', nameFa: 'رترو' },
  { id: 'pixel-voxel', nameFa: 'پیکسل / ووکسل' },
  { id: 'hand-drawn', nameFa: 'طراحی دستی' },
  { id: 'ink', nameFa: 'جوهر و باد' },
  { id: 'kawaii', nameFa: 'کاوایی' },
  { id: 'pastel', nameFa: 'پاستل' },
  { id: 'gothic', nameFa: 'گوتیک' },
  { id: 'arcane', nameFa: 'جادویی' },
  { id: 'scifi-hud', nameFa: 'HUD علمی' },
  { id: 'ornate', nameFa: 'مزین و کلاسیک' },
  { id: 'paper', nameFa: 'کاغذی' },
  { id: 'brutal', nameFa: 'نئوبروتال' },
  { id: 'synthwave', nameFa: 'سینت‌ویو' },
  { id: 'tactical', nameFa: 'تاکتیکال' },
  { id: 'garden', nameFa: 'باغ ایرانی' },
  { id: 'crimson', nameFa: 'سرخ آیینی' },
];

export const PATTERNS = [
  { id: 'none', nameFa: 'بدون الگو', hint: 'سطح ساده و یکدست' },
  { id: 'dots', nameFa: 'نقطه‌ای', hint: 'نقطه‌های منظم کلاسیک' },
  { id: 'stripes', nameFa: 'راه‌راه مورب', hint: 'خطوط اریب سبک ورزشی' },
  { id: 'grid', nameFa: 'شبکه', hint: 'توری مهندسی و مدرن' },
  { id: 'hazard', nameFa: 'هشدار صنعتی', hint: 'نوارهای هشدار تاکتیکال' },
  { id: 'perforation', nameFa: 'پرفراژ بلیط', hint: 'حاشیه بلیطی و نقطه‌چین' },
  { id: 'checker', nameFa: 'شطرنجی', hint: 'مناسب ووکسل و کاوایی' },
  { id: 'scanlines', nameFa: 'خطوط اسکن CRT', hint: 'مناسب سینت‌ویو و ترمینال' },
  { id: 'halftone', nameFa: 'هافتون چاپی', hint: 'نقطه‌های کمیکی و تاکتیکال' },
  { id: 'grain', nameFa: 'دانه‌ریزه فیلم', hint: 'بافت نرم آنالوگ' },
  { id: 'speckle', nameFa: 'لکه‌های جوهر', hint: 'حس کاغذ و ضربه دست' },
  { id: 'clouds', nameFa: 'ابرهای نرم', hint: 'مناسب پاستل و رویایی' },
  { id: 'petals', nameFa: 'گلبرگ پراکنده', hint: 'الگوی لطیف آسیایی و باغی' },
  { id: 'stars', nameFa: 'ستاره‌های ریز', hint: 'آسمان شب و جادویی' },
  { id: 'bricks', nameFa: 'آجر ووکسل', hint: 'الگوی بلوکی ماینکرفتی' },
  { id: 'tile', nameFa: 'گره کاشی ایرانی', hint: 'هندسه اصیل اسلامی و فیروزه‌ای' },
  { id: 'hex', nameFa: 'شش‌ضلعی فنی', hint: 'کندوی سایبری و HUD' },
  { id: 'circuit', nameFa: 'مدار چاپی', hint: 'خطوط الکترونیکی آینده‌نگر' },
  { id: 'topo', nameFa: 'خطوط ارتفاعی', hint: 'نقشه توپوگرافی نظامی' },
  { id: 'wood', nameFa: 'رگه چوب', hint: 'گرمای طبیعی استیم‌پانک' },
  { id: 'waves', nameFa: 'موج ملایم', hint: 'الگوی روان دریایی' },
  { id: 'vignette', nameFa: 'تیرگی گوشه‌ها', hint: 'عمق سینمایی و فوکوس مرکز' },
  { id: 'sunburst', nameFa: 'پرتوی خورشید', hint: 'انفجار شعاعی کمیک و جشن' },
  { id: 'manga-lines', nameFa: 'خطوط سرعت مانگا', hint: 'هیجان اکشن و آلرت' },
];

export const EDGES = [
  { id: 'none', nameFa: 'معمولی', hint: 'لبه صاف استاندارد' },
  { id: 'cut', nameFa: 'گوشه بریده', hint: 'پخ ۴۵ درجه سایبری و تاکتیکال' },
  { id: 'pill', nameFa: 'کپسولی', hint: 'کاملاً گرد در دو سمت' },
  { id: 'notch', nameFa: 'شکاف‌دار', hint: 'تورفتگی‌های هندسی گوشه' },
  { id: 'corner-ornament', nameFa: 'گوشواره کلاسیک', hint: 'تزئین ظریف چهار گوشه' },
  { id: 'double', nameFa: 'دوبل خط', hint: 'لبه دوخطه رسمی' },
  { id: 'brush', nameFa: 'قلم‌مو', hint: 'لبه ارگانیک جوهر ژاپنی' },
  { id: 'torn', nameFa: 'کاغذ پاره', hint: 'لبه دالبر/پاره دست‌ساز' },
  { id: 'pixel', nameFa: 'پله‌ای ووکسل', hint: 'پله‌های پیکسلی رترو' },
  { id: 'hud', nameFa: 'براکت HUD', hint: 'کادرهای هدف‌گیری نظامی' },
  { id: 'vine', nameFa: 'پیچک و برگ', hint: 'حاشیه گیاهی استیم‌پانک' },
  { id: 'arch', nameFa: 'طاق ایرانی', hint: 'برش هلالی بالا مانند محراب' },
  { id: 'crystal', nameFa: 'کریستالی', hint: 'زاویه‌های الماسی تیز' },
  { id: 'brutal-offset', nameFa: 'سایه سخت افست', hint: 'سبک نئوبروتال بدون محوی' },
  { id: 'ribbon', nameFa: 'روبان / بنر', hint: 'حس پرچم و برچسب جشن' },
  { id: 'tile', nameFa: 'قاب کاشی', hint: 'لبه هندسی فیروزه و طلا' },
];

export const GLOWS = [
  { id: 'none', nameFa: 'بدون هاله' },
  { id: 'soft', nameFa: 'ملایم' },
  { id: 'ring', nameFa: 'حلقه‌ای' },
  { id: 'conic', nameFa: 'چرخشی مخروطی' },
  { id: 'neon', nameFa: 'نئون دوغذایی' },
  { id: 'inner', nameFa: 'درخشش داخلی' },
  { id: 'dual', nameFa: 'دو رنگ متضاد' },
  { id: 'drop', nameFa: 'قطره‌ای متمرکز' },
  { id: 'aura', nameFa: 'هاله بزرگ ابری' },
];

export const FRAMES = [
  { id: 'none', nameFa: 'بدون قاب', hint: 'بدون حاشیه تزئینی' },
  { id: 'double', nameFa: 'دوخطه کلاسیک', hint: 'دو خط هم‌مرکز شیک' },
  { id: 'ornament', nameFa: 'تزئینی سلطنتی', hint: 'قاب مزین با گوشواره‌های ظریف' },
  { id: 'pixel', nameFa: 'پیکسلی ووکسل', hint: 'پله‌ای مربعی ماینکرفتی' },
  { id: 'brush', nameFa: 'ضربه قلم‌مو', hint: 'لبه جوهر و خوشنویسی' },
  { id: 'hud', nameFa: 'براکت HUD', hint: 'گوشه‌های رادار و اسکوپ' },
  { id: 'vine', nameFa: 'پیچک و برگ', hint: 'حاشیه گیاهی استیم‌پانک و باغی' },
  { id: 'neon', nameFa: 'نئون متحرک', hint: 'نور درخشان دور قاب' },
  { id: 'arch', nameFa: 'طاق ایرانی', hint: 'قاب هلالی بالا با خط طلایی' },
  { id: 'ribbon', nameFa: 'روبان', hint: 'خط کناری شبیه بنر و روبان' },
  { id: 'sketch', nameFa: 'طراحی دستی', hint: 'خطوط نامتقارن اسکیسی' },
  { id: 'tile', nameFa: 'کاشی‌کاری', hint: 'حاشیه هندسی شمسه و کاشی' },
  { id: 'crystal', nameFa: 'کریستالی', hint: 'گوشه‌های الماسی و درخشان' },
];

export const TEXTURES = [
  { id: 'none', nameFa: 'بدون بافت', particle: false },
  { id: 'grain', nameFa: 'دانه‌ریزه فیلم', particle: false },
  { id: 'paper', nameFa: 'کاغذ دست‌ساز', particle: false },
  { id: 'scanlines', nameFa: 'خطوط اسکن', particle: false },
  { id: 'halftone', nameFa: 'هافتون', particle: false },
  { id: 'speckle', nameFa: 'لکه جوهر', particle: false },
  { id: 'clouds', nameFa: 'ابرهای نرم', particle: false },
  { id: 'petals', nameFa: 'گلبرگ شناور', particle: true },
  { id: 'leaves', nameFa: 'برگ پاییزی', particle: true },
  { id: 'snow', nameFa: 'دانه برف', particle: true },
  { id: 'stars', nameFa: 'ستاره چشمک‌زن', particle: true },
  { id: 'rain', nameFa: 'باران', particle: true },
  { id: 'sparks', nameFa: 'جرقه', particle: true },
  { id: 'embers', nameFa: 'اخگر آتش', particle: true },
  { id: 'fireflies', nameFa: 'کرم شب‌تاب', particle: true },
  { id: 'bricks', nameFa: 'آجر', particle: false },
  { id: 'tile', nameFa: 'کاشی ایرانی', particle: false },
  { id: 'wood', nameFa: 'چوب', particle: false },
  { id: 'hex', nameFa: 'شش‌ضلعی', particle: false },
  { id: 'waves', nameFa: 'موج', particle: false },
  { id: 'topo', nameFa: 'توپوگرافی', particle: false },
];

export const PARTICLE_TEXTURES = new Set(TEXTURES.filter((t) => t.particle).map((t) => t.id));

export const RAILS = [
  { id: 'none', nameFa: 'بدون ریل' },
  { id: 'solid', nameFa: 'تک‌رنگ تأکید' },
  { id: 'gradient', nameFa: 'گرادیان تم' },
  { id: 'rainbow', nameFa: 'رنگین‌کمانی' },
];

export const RAIL_EDGES = [
  { id: 'start', nameFa: 'شروع (راست در فارسی)' },
  { id: 'end', nameFa: 'پایان (چپ در فارسی)' },
  { id: 'top', nameFa: 'بالا' },
  { id: 'bottom', nameFa: 'پایین' },
];

export const ENTER_ANIMS = [
  { id: 'fade', nameFa: 'محو' },
  { id: 'slide-up', nameFa: 'سر خوردن از پایین' },
  { id: 'slide-down', nameFa: 'سر خوردن از بالا' },
  { id: 'slide-right', nameFa: 'سر خوردن از راست' },
  { id: 'slide-left', nameFa: 'سر خوردن از چپ' },
  { id: 'pop', nameFa: 'پاپ شاد' },
  { id: 'scale', nameFa: 'بزرگ‌نمایی' },
  { id: 'bounce', nameFa: 'جهش فنری' },
  { id: 'flip', nameFa: 'چرخش سه‌بعدی' },
  { id: 'zoom', nameFa: 'زوم سریع' },
  { id: 'elastic', nameFa: 'کشسان' },
  { id: 'swing', nameFa: 'تاب خوردن' },
  { id: 'typewriter', nameFa: 'تایپ‌رایتر' },
  { id: 'letter-wave', nameFa: 'موج حروف' },
  { id: 'glitch', nameFa: 'گلیچ سایبری' },
  { id: 'pixel-in', nameFa: 'پیکسلی ووکسل' },
  { id: 'ink-reveal', nameFa: 'پخش جوهر' },
  { id: 'wipe-left', nameFa: 'پرده به چپ' },
  { id: 'wipe-right', nameFa: 'پرده به راست' },
  { id: 'blur-in', nameFa: 'واضح شدن' },
  { id: 'drop', nameFa: 'سقوط نرم' },
  { id: 'tilt', nameFa: 'ورود مورب' },
  { id: 'unfold', nameFa: 'باز شدن کارت' },
  { id: 'lightning', nameFa: 'برق و رعد' },
  { id: 'none', nameFa: 'بدون انیمیشن' },
];

export const EXIT_ANIMS = [
  { id: 'fade', nameFa: 'محو' },
  { id: 'slide-up', nameFa: 'خروج به بالا' },
  { id: 'slide-down', nameFa: 'خروج به پایین' },
  { id: 'slide-left', nameFa: 'خروج به چپ' },
  { id: 'slide-right', nameFa: 'خروج به راست' },
  { id: 'zoom', nameFa: 'زوم خروج' },
  { id: 'pop', nameFa: 'جمع شدن پاپ' },
  { id: 'shrink', nameFa: 'کوچک شدن' },
  { id: 'blur-out', nameFa: 'محو تار' },
  { id: 'flip', nameFa: 'چرخش خروج' },
  { id: 'wipe', nameFa: 'پرده بستن' },
  { id: 'none', nameFa: 'بدون انیمیشن' },
];

export const IDLE_ANIMS = [
  { id: 'none', nameFa: 'ثابت' },
  { id: 'float', nameFa: 'شناور نرم' },
  { id: 'pulse', nameFa: 'تپش ملایم' },
  { id: 'shine', nameFa: 'برق گذرا' },
  { id: 'breathe', nameFa: 'نفس کشیدن' },
  { id: 'sway', nameFa: 'تاب آرام' },
  { id: 'flicker', nameFa: 'سوسو نئون' },
  { id: 'glitch', nameFa: 'گلیچ لحظه‌ای' },
  { id: 'drift', nameFa: 'لغزش باد' },
  { id: 'twinkle', nameFa: 'چشمک ستاره' },
  { id: 'scan', nameFa: 'اسکن رادار' },
  { id: 'spin-slow', nameFa: 'چرخش آرام' },
  { id: 'heartbeat', nameFa: 'ضربان قلب' },
  { id: 'wobble', nameFa: 'لرزش کاوایی' },
];

export const DEFAULT_DECOR = {
  pattern: 'none',
  edge: 'none',
  rail: 'none',
  railEdge: 'start',
  glow: 'soft',
  backdropBlur: 12,
  rotateDecor: false,
  labelCase: 'none',
  frame: 'none',
  texture: 'none',
  textureOpacity: 0.14,
  textStroke: false,
  clip: 0,
};

const pickId = (list, id, fallback = 'none') =>
  list.some((item) => item.id === id) ? id : fallback;

export const normalizePattern = (id) => pickId(PATTERNS, id, 'none');
export const normalizeEdge = (id) => pickId(EDGES, id, 'none');
export const normalizeGlow = (id) => pickId(GLOWS, id, 'none');
export const normalizeFrame = (id) => pickId(FRAMES, id, 'none');
export const normalizeTexture = (id) => pickId(TEXTURES, id, 'none');
export const normalizeEnterAnim = (id) => (id === 'scale' ? 'scale' : pickId(ENTER_ANIMS, id, 'fade'));
export const normalizeExitAnim = (id) => (id === 'slide' ? 'slide-up' : pickId(EXIT_ANIMS, id, 'fade'));
export const normalizeIdleAnim = (id) => pickId(IDLE_ANIMS, id, 'none');
export const normalizeFamily = (id) => pickId(STYLE_FAMILIES, id, 'minimal');

export const getFrame = (id) => FRAMES.find((f) => f.id === id) || FRAMES[0];
export const getTexture = (id) => TEXTURES.find((t) => t.id === id) || TEXTURES[0];
export const getPattern = (id) => PATTERNS.find((p) => p.id === id) || PATTERNS[0];
export const getEdge = (id) => EDGES.find((e) => e.id === id) || EDGES[0];
export const getGlow = (id) => GLOWS.find((g) => g.id === id) || GLOWS[0];
