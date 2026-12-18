# مگاپرامپت — بازطراحی کامل بخش ویجت‌های استریم پاتوق‌بات

> این متن را کامل و بدون خلاصه‌سازی به ایجنت کدنویس (Vibe Coding) بده. مخاطب: یک مهندس ارشد فرانت‌اند و معمار دیزاین‌سیستم که روی مخزن `PatoghBot Widgets` کار می‌کند.

---

## ۰) نقش، مأموریت و قواعد بازی

تو مهندس ارشد فرانت‌اند و طراح دیزاین‌سیستم این پروژه‌ای. مأموریتت این است که **بخش ویجت‌های استریم** را از یک «سیستم اسکین ساده» به یک **موتور ظاهر کامل و حرفه‌ای برای اورلی‌های استریم** تبدیل کنی که:

- همه سبک‌ها و سلیقه‌های رایج اورلی (تاکتیکال FPS، ووکسل/ماینکرفت، جوهر ژاپنی، رویای ستاره‌ای، سینت‌ویو، سایبری، کاوایی/رترو، باغ ایرانی، استریم بنفش و…) را داشته باشد؛
- برای هر ۲۹ نوع ویجت **چند مدل چیدمان (Layout Model)** مستقل داشته باشد؛
- **کاملاً قابل کاستومایز** باشد: رنگ، گرادیان، تایپوگرافی، قاب، بافت، هاله، انیمیشن، صدا، اندازه، چیدمان، CSS سفارشی؛
- در **گالری** به شکل «پک صحنه / تم» قابل انتخاب باشد تا کاربر با یک کلیک یک ست کامل اورلی هماهنگ بگیرد؛
- هیچ وابستگی خارجی جدیدی لازم نداشته باشد و ARCHITECTURE و PORTING.md را نشکند.

قواعد بازی (مهم — تخلف نکن):
1. قبل از هر تغییر، فایل‌های مربوطه را کامل بخوان: `PORTING.md`، `src/contract/types.ts`، `src/contract/defaults.ts`، `src/contract/store.ts`، `src/contract/validation.ts`، `src/design-system/*`، `src/widgets/registry.tsx` و ویجتی که دست می‌زنی، `src/editor/*`، `src/gallery/GalleryPage.tsx`، `src/i18n/fa.ts`.
2. **هیچ کتابخانه جدیدی نصب نکن** (نه UI، نه انیمیشن، نه آیکون، نه فونت‌پکیج). فقط `react` و `react-dom` و ابزارهای موجود `package.json`. آیکون‌ها SVG خطی داخلی در `src/ui/icons.tsx`؛ آثار گرافیکی SVG داخلی در `src/design-system/media.tsx`؛ صدا با WebAudio سنتز در `src/design-system/sounds.ts`. تنها استثنای شبکه: Google Fonts که از قبل در `src/design-system/fonts.ts` با `ensureFont()` مدیریت می‌شود.
3. **قرارداد را نشکن**: `Design` و `WidgetSettingsMap` مشترک بین داشبورد و رندرر است. هر تغییر در `src/contract/types.ts` باید با بالا بردن `SCHEMA_VERSION` به `2` و **تابع مهاجرت v1 → v2** در `store.ts` و `validation.ts` همراه باشد. کانفیگ‌های ذخیره‌شده قدیمی (`patogh-widgets-v1`) و JSONهای واردشده v1 باید بدون خطا و با ظاهر درست بارگذاری شوند.
4. **فقط فرانت‌اند است؛ هیچ اتصال واقعی به Kick/دونوفا/ریمیت/سرور اضافه نکن** (به `PORTING.md` پایبند بمان). داده نمونه‌ها ساختگی بماند.
5. **فارسی و RTL اول** است. همه رشته‌های جدید رابط کاربری به `src/i18n/fa.ts` بروند. متن‌ها راست‌به‌چپ می‌چینند و گرافیک قاب‌ها/تزئین‌ها نباید چیدمان RTL را بشکند.
6. فقط `transform` و `opacity` را انیمیت کن (به‌جز موارد سبک مثل `background-position` در بافت‌های کم‌هزینه). به `prefers-reduced-motion` احترام بگذار — `useReducedMotion()` و `buildShell()` از قبل وصل‌اند.
7. کد را در حد لازم تمیز نگه دار: TypeScript سخت‌گیر (`strict`)، بدون `any` اضافه (الگوهای `settings as any` موجود در رندررها قابل قبول‌اند ولی `any` جدید کم اضافه کن)، بدون کد مرده، بدون TODO. توضیح‌های کوتاه فارسی مثل سبک موجود بنویس.
8. **سؤال نپرس و منتظر تأیید نمان.** هر جا ابهام بود، تصمیم متعارف را بگیر و در کد/کامنت ثبت کن.
9. کار را در **فازهای مشخص‌شده در بخش ۱۴** جلو ببر؛ هر فاز باید خودش کامل، قابل ساخت و قابل استفاده باشد. بعد از هر فاز `npx tsc --noEmit` و `npm run build` را اجرا کن و خطاها را برطرف کن. بی‌ساخت‌شدن (بچرخد یا صفحه خالی کند) قبول نیست.
10. در پایان هر فاز، خلاصه کوتاه فارسی بده: چه فایل‌هایی تغییر کرد، چه چیزی حالا کار می‌کند، و اگر کاری نیمه ماند صریح بگو.

---

## ۱) وضعیت فعلی پروژه (نقشه دقیق، برای اینکه از صفر نسازی)

- استک: **React 18 + Vite + TypeScript**، بدون روتینگ‌لایبرری (مسیرها با هش دستی: `#/widget/<type>?token=…`).
- ۲۹ نوع ویجت در `src/contract/types.ts` (نوع `WidgetType`)، رندرر هرکدام در `src/widgets/<group>/*Renderer.tsx`، نقشه `registry.tsx` با `WidgetRenderer` + `RendererBoundary` و آرایه `RENDERER_TYPES`، و کاتالوگ فارسی/انگلیسی `CATALOG` در `src/design-system/defaults.ts`.
- **مدل طراحی فعلی** در `Design`:
  - `skin: string`، `colors` (۷ نقش: `background`, `text`, `muted`, `accent`, `border`, `progress`, `shadow`)، `backgroundGradient`, `progressGradient`، `typography` (fontFamily, fontSize, fontWeight, letterSpacing, lineHeight, align, textTransform, outline, shadow, textBackground)، `shape` (radius: number | 'pill', borderWidth, opacity, padding)، `animation` (enter/exit/enterMs/exitMs/delayMs/holdMs/easing/customEasing/idle/queueMode/queueMax)، `sound` (enabled, source, url, volume)، `widthMode`, `widthValue`, `direction`, `customCss`, `customClass`, `backgroundAlpha`, `customized`.
- **اسکین‌ها** در `src/design-system/skins.ts`:
  - `interface Skin { id; nameFa; descriptionFa; decor: { pattern?: 'dots' | 'stripes' | 'grid' | 'hazard' | 'perforation'; edge?: 'cut' | 'pill' | 'notch' | 'corner-ornament'; rail?: string; glow?: 'soft' | 'ring' | 'conic'; backdropBlur?: number; rotateDecor?: boolean; labelCase?: 'upper' | 'none' }; design: Partial<Design>; }`
  - `SKINS` (۳۲ اسکین) + `EXTRA_SKINS` (۷ اسکین) → `ALL_SKINS` (۳۹)، `getSkin()` با fallback به `patogh-lime`.
  - اسکین‌های فعلی: clean, clean-radius, minimal, minimal-square, glass, glass-panel, neon-rail, orbit, pulse-grid, ticket, ticket-rush, slate, sharp, radius, cute, candy, rainbow, holo, mech, boss-aegis, broadcast-deck, badge-pop, combo-spark, halo-core, moonwell, prism, stamina, thermo, xp-surge, patogh-lime, midnight, paper, neon-pulse, stamp, tide, ember, frost, terminal, sunset.
- **موتور رندر ظاهر** در `src/design-system/shell.tsx` + `widget.css`:
  - `buildShell(design, reducedMotion)` متغیرهای CSS می‌سازد: `--w-font, --w-text, --w-muted, --w-accent, --w-border, --w-bg-final, --w-radius, --w-border-width, --w-padding, --w-title-size, --w-weight, --w-letter-spacing, --w-line-height, --w-align, --w-transform, --w-text-shadow, --w-bar-h, --w-bar-fill, --w-bar-track, --w-bar-radius, --w-media-size, --w-blur, --w-enter-ms, --w-ease`، و کلاس‌های `w-surface--blur / --ring / --conic / --cut / --notch / --ornament / --pill / --shine` و گره‌های `w-decor--<pattern>`، `w-decor__rail` (و `--rainbow`).
  - همه‌چیز داخل `.w-root` قرنطینه است؛ `customCss` کاربر فقط داخل `.w-root` اعمال می‌شود.
  - `alerts`/`chat`/… همه رندررها `design` و `settings` می‌گیرند؛ برای ویجت‌های خاص `WidgetFrame`/`shared.tsx` یا `scene` قاب مشترک می‌سازند. هر ویجت `design` را به عنوان prop دارد، پس می‌تواند `design.layout.model` را بخواند.
- **انیمیشن‌ها**: `ENTER_OPTIONS` (۱۳ + `none`: fade, slide-left/right/up/down, pop, bounce, flip, zoom, elastic, swing, typewriter, letter-wave)، `EXIT_OPTIONS` (fade, slide-up/down, zoom, pop, none)، `EASING_OPTIONS` (ease-out, spring, bounce, linear, custom)، `IDLE_OPTIONS` (none, float, pulse, shine).
- **فونت‌ها**: `FONTS` ۳۰ مورد (فارسی: Vazirmatn, IRANSans, YekanBakh, Shabnam, Sahel, Gandom, Lalezar(گوگل), Farhad؛ لاتین: Roboto, Open Sans, Lato, Montserrat, Oswald, Raleway, Poppins, Inter, Nunito, Bebas Neue, Anton, Rubik, Work Sans, DM Sans, Barlow, Manrope, Cabin, Heebo, Kanit, Karla, Fira Sans, Playfair Display, Merriweather). بارگذاری تنبل با `ensureFont`.
- **صداها**: ۱۴ صدای سنتزشده WebAudio در `SOUNDS`: bell, chime, coin, cheer, drum, victory, pop, spark, air, trumpet, click, levelup, buzz, swoosh.
- **ویرایشگر**: `editor/EditorPage.tsx`، `editor/WidgetPanel.tsx` (تب‌های content/design/font/animation/sound/advanced + جستجوی تنظیمات در `schema.ts`)، `editor/DesignTabs.tsx` (Accordionهای `design-skin`, `design-colors`, `design-gradient`, `design-shape`, `design-layout`, `design-position` و `SkinGallery` در `ui/controls.tsx`)، `editor/Stage.tsx` (بوم ۱۹۲۰×۱۰۸۰ با درگ)، `editor/presets.ts` (۴ قالب پایه + ۱ قالب ویژه هر نوع)، `editor/ChannelPointsBuilder.tsx`.
- **گالری**: `gallery/GalleryPage.tsx` با فیلتر دسته‌بندی، جستجو، مرتب‌سازی، ساخت از قالب، واردکردن/صادرکردن JSON (`contract/validation.ts`) و شبیه‌ساز رویداد (`simulator/` + `contract/event-factory.ts`).

---

## ۲) شکاف‌ها — چرا سیستم فعلی کافی نیست (این‌ها را هدف بگیر)

1. **اسکین‌ها فقط «یک جعبه با ۷ رنگ» هستند.** تفاوت واقعی اسکین‌ها در ۵ الگو، ۳ لبه، ۱ ریل و ۳ هاله خلاصه شده. خبری از قاب، بافت، بک‌گراند صحنه، حاشیه‌های پیکسلی/ووکسل، قلم‌موی جوهر، کاشی ایرانی، براکت HUD، پنجره رترو، اسکن‌لاین سینت‌ویو، ستاره‌های چشمک‌زن و… نیست.
2. **مدل داده فقط رنگ‌های اصلی را می‌شناسد.** `secondary`, `tertiary`, `glow` و رنگ متن روی تأکید وجود ندارد. گرادیان متن، هاله متن، قاب، بافت، مدل چیدمان و تم وجود ندارند. `ShapeConfig` فقط گردی/شفافیت/پدینگ دارد، بدون خط‌چین، گوشه‌های نامتقارن، برش گوشه یا پیکسل‌بودن.
3. **«تم» و «سبک» قاطی شده‌اند.** اسکین = ظاهر یک ویجت تکی است، اما کاربر می‌خواهد «ست کامل استریم با تم تاکتیکال/ماینکرفت/باغ ایرانی» که همه ویجت‌ها را هماهنگ کند. الان نه `Theme` داریم، نه اعمال تم به چند ویجت، نه پک صحنه در گالری.
4. **هیچ ثِمبنیل پیش‌نمایشی نیست.** `SkinGallery` فقط نام و رنگ تأکید نشان می‌دهد؛ کاربر باید پیش از دیدن، اسکین را اعمال کند. باید پیش‌نمایش واقعی کوچک (mini-render) از اسکین/تم با توکن‌های همان اسکین ساخته شود.
5. **مدل چیدمان (Layout Model) وجود ندارد.** هر نوع ویجت فقط یک ظاهر دارد؛ مثلاً چت همیشه یک شکل است، در حالی که باید حباب، لیست فشرده، صندوق HUD، ترمینال، کارت‌های انباشته و… داشته باشد. اعلان‌ها باید بنر/کارت/نشان/مرکز بزرگ/HUD کنار داشته باشند. هدف‌ها باید نوار/پیل/بخش‌بخش/حلقه/بلوک‌های XP/دماسنج داشته باشند.
6. **ویرایشگر قدرت کیوسک ندارد**: جستجوی اسکین، دسته‌بندی خانواده سبک، علاقه‌مندی‌ها، تصادفی، کپی استایل از ویجت دیگر، «اعمال این استایل به همه ویجت‌ها»، ذخیره تم شخصی، بازنشانی امن.
7. **انیمیشن‌ها محدودند**: ورود ۱۳ حالت، خروج ۶ حالت، idle ۴ حالت. باید حالت‌های `glitch`, `pixel-in`, `ink-reveal`, `wipe`, `blur-in`, `unfold` و idleهای `breathe`, `sway`, `flicker`, `glitch`, `drift`, `twinkle`, `scan`, `spin-slow`, `heartbeat`, `wobble` را اضافه کرد، و بافت/ذرات متحرک (برگ، گلبرگ، برف، ستاره، شراره، آتش‌مگس، ابر، خطوط اسکن) بساز.
8. **صداها یک لیست ثابت‌اند** و به تم/رویداد وصل نیستند؛ باید پک صدای هر تم و صدای هر نوع رویداد قابل انتخاب شود.
9. **فونت‌ها**: فونت‌های نمایشی/پیکسلی/رتروی کافی نیست. باید فونت‌های گوگل مثل `Press Start 2P`, `Silkscreen`, `VT323`, `Fredoka`, `Baloo Bhaijaan 2`, `Bungee`, `Orbitron`, `Audiowide`, `Chakra Petch`, `Rubik Glitch` به `FONTS` اضافه شوند (فقط با همان مکانیزم `ensureFont`، با fallback به Vazirmatn برای فارسی).
10. **CSS سفارشی** هست اما راهنمای متغیرها، پیش‌نمایش امن و اعتبارسنجی ندارد؛ کاربر باید بتواند با `--w-*` ویجت را بدون شکستن اسکین تغییر دهد.

---

## ۳) مدل داده نسخه ۲ (دقیق، همین را پیاده کن)

در `src/contract/types.ts`:

```ts
export const SCHEMA_VERSION = 2 as const;

/** نقش‌های رنگ — ۳ نقش جدید به ۷ نقش فعلی اضافه می‌شود */
export interface DesignColors {
  background: string;
  text: string;
  muted: string;
  accent: string;
  border: string;
  progress: string;
  shadow: string;
  /** رنگ دوم پالت؛ گرادیان‌ها، نوارها و تزئین‌ها */
  secondary: string;
  /** رنگ سوم پالت؛ هایلایت و نقش‌های تزئینی */
  tertiary: string;
  /** متن/آیکون روی سطح تأکید (دکمه، نشان، برنده) */
  onAccent: string;
  /** رنگ هاله/نئون/درخشش */
  glow: string;
}

export type FrameStyle =
  | 'none' | 'double' | 'ornament' | 'pixel' | 'brush' | 'hud'
  | 'vine' | 'neon' | 'arch' | 'ribbon' | 'sketch' | 'tile' | 'crystal';

export type TextureStyle =
  | 'none' | 'grain' | 'paper' | 'scanlines' | 'halftone' | 'speckle'
  | 'clouds' | 'petals' | 'leaves' | 'snow' | 'stars' | 'rain'
  | 'sparks' | 'embers' | 'fireflies' | 'bricks' | 'tile' | 'wood'
  | 'hex' | 'waves' | 'topo';

export interface FrameConfig {
  style: FrameStyle;
  /** null یعنی از colors.accent / colors.glow استفاده شود */
  color: string | null;
  thickness: number;   // ۱ تا ۸
  inset: number;        // ۰ تا ۲۴ پیکسل فاصله قاب از لبه
  corners: boolean;     // تزئین/گوشواره در چهار گوشه
  animated: boolean;    // نئون/هولوگراف بودن رنگ قاب
}

export interface TextureConfig {
  style: TextureStyle;
  opacity: number;      // ۰ تا ۱
  scale: number;        // ۰٫۵ تا ۳
  color: string | null; // null یعنی colors.tertiary
  animated: boolean;
  speed: number;        // ۰٫۲ تا ۳
  /** تعداد ذرات برای بافت‌های ذره‌ای؛ ۰ تا ۶ (۰ یعنی خاموش) */
  amount: number;
}

export interface LayoutConfig {
  /** شناسه مدل چیدمان همان نوع ویجت؛ '' یعنی مدل پیش‌فرض رندرر */
  model: string;
  density: 'compact' | 'normal' | 'roomy';
  flip: boolean;
  /** جای رسانه نسبت به متن */
  mediaPosition: 'start' | 'end' | 'top' | 'background';
  mediaSize: number;     // ۰٫۶ تا ۲ برابر اندازه پیش‌فرض
}

/** به Typography اضافه شود */
export interface Typography {
  /* … فیلدهای فعلی … */
  /** گرادیان روی متن؛ اگر null نباشد جای colors.text بنشیند */
  fill: GradientConfig | null;
  /** هاله دور متن */
  glow: { color: string; blur: number } | null;
}

/** به ShapeConfig اضافه شود */
export interface ShapeConfig {
  /* … فیلدهای فعلی … */
  borderStyle: 'solid' | 'dashed' | 'dotted' | 'double';
  /** گوشه‌ها را جدا می‌شود: [بالا-چپ, بالا-راست, پایین-راست, پایین-چپ]؛ null یعنی همه یکسان */
  corners: [number, number, number, number] | null;
  /** برش گوشه‌ها به شکل هندسی بر حسب پیکسل؛ ۰ یعنی بدون برش */
  clip: number;
  /** سایه بیرونی/پشت کارت؛ null یعنی پیش‌فرض هارد-شدو برند */
  hardShadow: { color: string; x: number; y: number; blur: number } | null;
}

/** به Design اضافه شود */
export interface Design {
  /* … فیلدهای فعلی … */
  /** شناسه تم انتخابی؛ '' یعنی بدون تم */
  theme: string;
  frame: FrameConfig;
  texture: TextureConfig;
  layout: LayoutConfig;
}

/** انیمیشن‌ها را گسترش بده */
export type EnterAnim =
  | 'fade' | 'slide-left' | 'slide-right' | 'slide-up' | 'slide-down'
  | 'pop' | 'bounce' | 'flip' | 'zoom' | 'elastic' | 'swing'
  | 'typewriter' | 'letter-wave'
  | 'glitch' | 'pixel-in' | 'ink-reveal' | 'wipe-left' | 'wipe-right'
  | 'blur-in' | 'drop' | 'tilt' | 'unfold' | 'lightning' | 'none';

export type ExitAnim =
  | 'fade' | 'slide-up' | 'slide-down' | 'slide-left' | 'slide-right'
  | 'zoom' | 'pop' | 'shrink' | 'blur-out' | 'flip' | 'wipe' | 'none';

export type IdleAnim =
  | 'none' | 'float' | 'pulse' | 'shine' | 'breathe' | 'sway'
  | 'flicker' | 'glitch' | 'drift' | 'twinkle' | 'scan' | 'spin-slow'
  | 'heartbeat' | 'wobble';
```

قواعد تکمیلی مدل داده:
- در `defaultDesign()` در `src/design-system/defaults.ts` مقدار پیش‌فرض همه فیلدهای جدید را بگذار: `theme: ''`، `colors` با `secondary`/`tertiary`/`onAccent`/`glow` هماهنگ با برند (`#B5F23D` برای accent و glow، `#8A9A5B` یا هم‌ارز تیره/روشن مناسب برای secondary و tertiary، `onAccent: '#0B0D10'`)، `frame: { style: 'none', color: null, thickness: 1, inset: 0, corners: false, animated: false }`، `texture: { style: 'none', opacity: 0.12, scale: 1, color: null, animated: false, speed: 1, amount: 0 }`، `layout: { model: '', density: 'normal', flip: false, mediaPosition: 'start', mediaSize: 1 }`، `shape` با `borderStyle: 'solid'`, `corners: null`, `clip: 0`, `hardShadow: null`، `typography` با `fill: null`, `glow: null`.
- `baseColors` در `skins.ts` و هر جایی که `DesignColors` ساخته می‌شود باید نقش‌های جدید را داشته باشد. هر اسکین موجود بدون تغییر ظاهر پس از مهاجرت، همه فیلدهای جدید را از طراحی پایه به ارث ببرد.
- در `store.ts`: تابع `migrateInstance` را طوری به‌روز کن که اگر `raw.schemaVersion` ۱ (یا ناموجود) بود، فیلدهای جدید را با `defaultDesign()` پر کند و `schemaVersion` را ۲ بگذارد؛ سپس `applyDesignDefaults`/`migrateDesign` را به‌صورت تابع مشترک صادر کن و در `validation.ts` هم استفاده کن تا کد تکراری نباشد. خواندن کلید `patogh-widgets-v1` از localStorage را حفظ کن (یا اگر کلید نسخه ۲ را عوض کردی، اول کلید قدیمی را بخوان و بعد بنویس).
- در `validation.ts`: رنگ‌های جدید باید hex معتبر باشند (خطای فارسی با نمونه رنگ)، فیلدهای عددی جدید در بازه باشند (`thickness` ۱..۸، `opacity` ۰..۱، `frame.inset` ۰..۲۴، `texture.scale` ۰٫۵..۳، `texture.amount` ۰..۶، `mediaSize` ۰٫۶..۲، `clip` ۰..۴۸، `idle`/`enter`/`exit` از enum جدید)، و JSON ورودی نسخه ۱ هم پذیرفته شود. فیلدهای ناشناخته را رد نکن فقط نادیده بگیر.

---

## ۴) موتور ظاهر و کاتالوگ تزئینات (Décor Engine)

### ۴.۱ ساختار فایل‌ها
- `src/design-system/decor.ts` (جدید): همه کاتالوگ‌های تزئین با برچسب فارسی و توضیح کوتاه، به‌علاوه تابع‌های اعتبارسنجی/دریافت:
  - `PATTERNS: { id: PatternId; nameFa: string; hint: string }[]`
  - `EDGES: { id: EdgeId; nameFa: string; hint: string }[]`
  - `GLOWS: { id: GlowId; nameFa: string }[]`
  - `FRAMES`, `TEXTURES`, `RAILS`
  - `DEFAULT_DECOR` و `getFrame`, `getTexture`, …
- `Skin.decor` در `skins.ts` را باز کن تا از همین انواع استفاده کند:
  ```ts
  export interface SkinDecor {
    pattern?: PatternId;
    edge?: EdgeId;
    rail?: string;                 // رنگ hex یا 'rainbow' یا 'gradient'
    glow?: GlowId;
    backdropBlur?: number;
    rotateDecor?: boolean;
    labelCase?: 'upper' | 'none';
    frame?: FrameStyle;            // قاب پیش‌فرض اسکین
    texture?: TextureStyle;        // بافت پیش‌فرض اسکین
    textureOpacity?: number;
    textStroke?: boolean;          // پشت متن دورخط تیره برای خوانایی روی گیم
    clip?: number;                 // برش گوشه پیش‌فرض
  }
  ```
- `shell.tsx` باید حالت‌های جدید را به کلاس/CSS variable تبدیل کند و یک لایه `w-decor` با ترتیب امن بچیند:
  1. بک‌گراند (رنگ/گرادیان/آلفا)
  2. بافت (`w-texture w-texture--<style>` با variableهای رنگ/شفافیت/مقیاس/سرعت و گره‌های ذرات به تعداد `amount`، تصادفی‌سازی با seed ثابت از `instance.id` تا هر رندر متفاوت نباشد — در `buildShell` یا پراپ `seed` قابل مهار باشد)
  3. قاب (`w-frame w-frame--<style>` با `--w-frame-color`, `--w-frame-thickness`, `--w-frame-inset`)
  4. محتوا (`w-inner`، z-index بالاتر)
  5. هاله/گلو (`w-glow w-glow--<id>`)
  6. ریل/پترن/وینیت قبلی
  همه لایه‌های تزئینی `aria-hidden` و `pointer-events: none` باشند و هیچ‌کدام متن را نپوشانند (z-index کمتر از `w-inner`).
- **ویژگی‌های CSS جدید** که `buildShell` باید ست کند (علاوه بر موجودی‌ها):
  `--w-secondary`, `--w-tertiary`, `--w-on-accent`, `--w-glow`, `--w-frame-color`, `--w-frame-thickness`, `--w-frame-inset`, `--w-texture-color`, `--w-texture-opacity`, `--w-texture-scale`, `--w-texture-speed`, `--w-clip`, `--w-border-style`, `--w-media-scale`, `--w-density`.
  متغیرهای رنگ باید از `design.colors` بیایند و اگر `frame.color` یا `texture.color` تنظیم شده بود همان اولویت داشته باشد.
- `widget.css` را با همین کلاس‌ها گسترش بده. همه سلکتورها زیر `.w-root` / `.w-surface` محدود بمانند. برای الگوها و بافت‌ها از `repeating-linear-gradient`, `radial-gradient`, `conic-gradient`, `mask`, `box-shadow` و PNGهای SVG درون‌خطی (`data:image/svg+xml`) استفاده کن — هیچ فایل خارجی. برای ذرات، عناصر `div` کوچک با انیمیشن CSS یا SVG درون‌خطی بساز؛ تعدادشان را محدود نگه دار (بخش ۱۱).

### ۴.۲ کاتالوگ تزئینات (حداقل‌ها را پیاده کن)
- **Patternها** (روی سطح، پشت متن): فعلی‌ها `dots`, `stripes`, `grid`, `hazard`, `perforation` + جدیدها: `checker` (شطرنجی کاوایی/رترو)، `scanlines` (خطوط اسکن CRT)، `halftone` (نقطه‌های چاپی)، `grain` (دانه‌ریزه)، `speckle` (لکه‌های دستی/کثیف)، `clouds` (ابرهای نرم)، `petals` (گلبرگ/برگ پراکنده)، `stars` (ستاره‌های ریز)، `bricks` (آجر ووکسل)، `tile` (کاشی/گره اسلامی)، `hex` (شش‌ضلعی فنی)، `circuit` (خطوط مدار چاپی)، `topo` (خطوط ارتفاعی)، `wood` (رگه چوب)، `waves` (موج ملایم)، `vignette` (تیرگی گوشه‌ها)، `sunburst` (پرتوی خورشید)، `manga-lines` (خطوط سرعت مانگا).
  برای هر کدام: کلاس `w-decor--<id>` و در صورت نیاز `--w-pattern-color` (پیش‌فرض `--w-tertiary` با شفافیت کم) و `--w-pattern-opacity`.
- **Edgeها** (شکل قاب بیرونی/گوشه‌ها): فعلی‌ها `cut`, `pill`, `notch`, `corner-ornament` + `double` (دو خط)، `brush` (ضربه قلم‌مو)، `torn` (لبه پاره/کاغذی)، `pixel` (گوشه‌های پله‌ای ووکسل)، `hud` (براکت گوشه‌های HUD)، `vine` (پیچک/برگ)، `arch` (طاق ایرانی/اسلیمی)، `crystal` (زاویه‌های کریستالی)، `brutal-offset` (سایه هارد افست نئوبروتال)، `ribbon` (روبان/بنر)، `tile` (قاب کاشی).
- **Glowها**: فعلی‌ها `soft`, `ring`, `conic` + `neon` (خط نئون دوغذایی)، `inner` (درخشش داخلی)، `dual` (دو رنگ متضاد)، `drop` (درخشش قطره‌ای)، `aura` (هاله بزرگ ابری).
- **Frame.style** (لایه قاب مستقل روی خود ویجت): `none`, `double`, `ornament`, `pixel`, `brush`, `hud`, `vine`, `neon`, `arch`, `ribbon`, `sketch`, `tile`, `crystal` — هر کدام با CSS/SVG داخلی در `media.tsx` یا CSS (`clip-path`, `mask`, `border-image`؟ بدون فایل خارجی) ساخته شود. `frame.corners` چهار گوشواره/براکت در گوشه‌ها اضافه می‌کند.
- **Texture.style**: `none`, `grain`, `paper`, `scanlines`, `halftone`, `speckle`, `clouds`, `petals`, `leaves`, `snow`, `stars`, `rain`, `sparks`, `embers`, `fireflies`, `bricks`, `tile`, `wood`, `hex`, `waves`, `topo` — به‌صورت لایه پشت محتوا و رنگی از `texture.color ?? colors.tertiary`. بافت‌های ذره‌ای (`petals`, `leaves`, `snow`, `stars`, `rain`, `sparks`, `embers`, `fireflies`) در حالت `animated` حرکت می‌کنند؛ در `prefers-reduced-motion` ثابت و کم‌تعداد می‌شوند.
- **Rail**: فعلی (رنگ) + `'rainbow'` + جدید `'gradient'` (از accent به secondary) و امکان `'left'|'right'|'top'|'bottom'`؛ `Skin.decor.rail` رنگ باشد، جای ریل با `design.direction` و کلاس `w-decor__rail--<edge>` تعیین شود.
- سازگاری: مقدارهای ناشناخته در `decor` یا CSS variable از دست نروند — به `none` برگردند.

---

## ۵) کتابخانه سبک‌ها و تم‌ها (باید همه سلیقه‌های مرجع را پوشش دهد)

### ۵.۱ مفهوم‌ها
- **Skin** = ظاهر یک ویجت (مثل حالا، ولی کامل‌تر). می‌تواند برای همه ۲۹ ویجت اعمال شود چون از طریق توکن‌های مشترک کار می‌کند.
- **Theme (تم/پک استایل)** = مجموعه‌ای کامل از توکن‌های طراحی + اسکین پایه + قاب/بافت/حرکت/فونت + مدل‌های پیشنهادی هر ویجت + پک صدا. فایل جدید `src/design-system/themes.ts`:
  ```ts
  export interface Theme {
    id: string;
    nameFa: string;
    descriptionFa: string;
    family: StyleFamily;
    skin: string;                       // اسکین شاخص تم
    design: Partial<Design>;            // لایه بالای اسکین (colors, backgroundGradient, frame, texture, shape, typography, animation, sound)
    models?: Partial<Record<WidgetType, string>>; // مدل چیدمان پیشنهادی هر ویجت در این تم
    preview: { bg: string; accent: string; text: string; surface: string }; // برای کارت انتخاب
    soundPack?: string;
    tags: string[];
  }
  export function getTheme(id: string): Theme | undefined
  export function applyThemeToDesign(design: Design, themeId: string): Design
  export const ALL_THEMES: Theme[]
  ```
  `applyThemeToDesign` باید مثل `applySkinToDesign` لایه‌ها را عمیق merge کند (colors, frame, texture, layout, shape, typography, animation, sound, gradients) و `skin` و `theme` را ست کند؛ `customized: false`.
- **StyleFamily** = گروه سلیقه‌ها با اسکین‌های هم‌خانواده: در `skins.ts` یا فایل جدید `decor.ts`، مثلاً:
  `minimal`, `glass`, `neon`, `cyber`, `retro`, `pixel-voxel`, `hand-drawn`, `ink`, `kawaii`, `pastel`, `gothic`, `arcane`, `scifi-hud`, `ornate`, `paper`, `brutal`, `synthwave`, `tactical`, `garden`, `crimson`.
  هر `Skin` یک `family` بگیرد (اختیاری برای سازگاری؛ پیش‌فرض از id استنتاج یا `'minimal'`).

### ۵.۲ تم‌های الزامی (این ۱۲ مرجع را دقیق پیاده کن؛ بعد ۸+ تم دیگر اضافه کن)
برای هر تم، پالت پیشنهادی زیر نقطه شروع است؛ باید در `Theme.design` و اسکین شاخص آن پیاده شود و در تست بصری خوانا (کنتراست متن ≥ ۴٫۵) باشد:

| id | نام فارسی | خانواده | پالت اصلی (bg / text / accent / secondary / tertiary / border / glow) | قاب و بافت | فونت پیشنهادی | حرکت |
|---|---|---|---|---|---|---|
| `tactical-sand` | تاکتیکال میدان | tactical | `#1C1812` / `#F2E7D5` / `#F08A2E` / `#6E7A52` / `#3A3127` / `#55483A` / `#F08A2E` | frame `hud`, texture `grain`, pattern `halftone` | Bebas Neue (لاتین) + Vazirmatn ۸۰۰ (فارسی) | enter `slide-right`, idle `scan`، صدا `drum/click` |
| `voxel-block` | ووکسل | pixel-voxel | `#2B3A2E` یا `#1E2A22` / `#FFFFFF` / `#6CC24A` / `#62B4FF` / `#FFD24A` / `#2B2B2B` / `#6CC24A` | shape radius ۰، border ۳px، hardShadow `(0,4,0,#000000AA)`, frame `pixel`, pattern `checker`/`bricks` | Silkscreen (لاتین) + Vazirmatn ۸۰۰ | enter `pixel-in`/`pop`, idle `pulse`، صدا `coin/levelup` |
| `sumi-ink` | جوهر و باد | ink | `#EFE7D6` / `#1B1A17` / `#C93D2C` / `#7C8179` / `#B9BDB5` / `#D8CFBB` / `#C93D2C` | frame `brush`, texture `paper` + petals، edge `cut` | Vazirmatn ۶۰۰ + Playfair Display (لاتین) | enter `ink-reveal`, idle `drift`، صدا `bell/air` |
| `star-dream` | رویای ستاره | pastel | `#171B3D` / `#F6F1FF` / `#8FB1FF` / `#E7B7E8` / `#4B3A8A` / `#3B3466` / `#8FB1FF` | frame `none`/`ornament`, texture `stars` + `clouds`, glow `soft` | Vazirmatn ۶۰۰ | enter `fade`, idle `twinkle`/`float`، صدا `chime/spark` |
| `synthwave-sunset` | سینت‌ویو غروب | synthwave | `#120A24` / `#FFF5FB` / `#FF2FD0` / `#1EE3FF` / `#FF9A3C` / `#7A2CFF` / `#FF2FD0` | backgroundGradient linear 180deg `#FF4D9D → #FFB347` گوشه پایین، frame `neon`, texture `scanlines`, glow `neon` | Orbitron/Bebas Neue (لاتین) + Vazirmatn ۸۰۰ | enter `glitch`, idle `scan`، صدا `swoosh/cheer` |
| `cyber-owl` | جغد سایبری | crimson | `#08080B` / `#F2EDE3` / `#E11D2E` / `#8A0F1E` / `#3B0B12` / `#E11D2E` / `#E11D2E` | frame `sketch`, texture `speckle`/`stars`, glow `ring` | Oswald/Anton (لاتین) + Vazirmatn ۸۰۰ | enter `pop`, idle `flicker`، صدا `click/drum` |
| `kawaii-pastel` | رترو کاوایی | kawaii | `#FFD6EA` / `#3B2D63` / `#FF5FA2` / `#BFF2DE` / `#C9B6FF` / `#3B2D63` / `#FFE45E` | pattern `checker`, frame `pixel`, border ۳px `#3B2D63`, radius ۱۶، hardShadow سفید | Fredoka (لاتین) + Vazirmatn ۷۰۰ | enter `bounce`, idle `wobble`، صدا `pop/coin` |
| `persian-garden` | باغ ایرانی | garden | `#123B34` (یا `#0F3A36`) / `#F8F4E8` / `#DFB55C` / `#1C9E9A` / `#C0392B` / `#1B3F73` / `#DFB55C` | frame `tile`/`arch`, pattern `tile`, texture `tile`, glow `soft` طلایی | Vazirmatn + Lalezar برای عنوان‌ها | enter `fade`, idle `float`/`sway`، صدا `chime/air` |
| `neon-purple` | استریم بنفش | neon | `#1B102E` / `#FFFFFF` / `#E13CE1` / `#7A3CE8` / `#2A1844` / `#7A3CE8` / `#B78CFF` | frame `ornament`/`hud`, pattern `grain`, texture `grain`, glow `neon` | Anton/Bebas Neue (لاتین) + Vazirmatn ۸۰۰ | enter `slide-up`, idle `pulse`، صدا `swoosh/cheer` |
| `cult-crimson` | قرمز آیینی | gothic | `#0A0909` / `#F4EFE6` / `#C32026` / `#6B1014` / `#2A080A` / `#C32026` / `#C32026` | frame `torn`/`sketch`, texture `speckle`/`grain`, edge `cut` | Bebas Neue (لاتین) + Vazirmatn ۸۰۰ | enter `bounce`, idle `flicker`، صدا `drum/victory` |
| `autumn-ronin` | رونین پاییز | ink | `#CDE1E6` روشن / `#17202A` / `#D6452E` / `#3A2A24` / `#8FA7AE` / `#3A2A24` / `#D6452E` | frame `brush`, texture `petals` (برگ‌های ریز هنگام بارش)، edge `notch`/`brush`, glow `none` | Vazirmatn ۶۰۰ | enter `fade`, idle `none` + گلبرگ‌های شناور، صدا `air/bell` |
| `arcade-terminal` | ترمینال آرکید | scifi-hud | `#08110C` / `#CFFFE2` / `#3DFFAB` / `#6FA88A` / `#1D3328` / `#3DFFAB` / `#3DFFAB` | frame `hud`, pattern `scanlines`, texture `scanlines`, glow `neon`, radius ۲ | VT323/Press Start 2P (لاتین) + Vazirmatn ۷۰۰ | enter `typewriter`, idle `scan`، صدا `click/levelup` |

تم‌های تکمیلی لازم (حداقل ۸ مورد دیگر برای پوشش سلیقه‌های بیشتر): `gothic-rose` (گوتیک تیره با طلایی/شرابی)، `pastel-cloud` (پاستل نرم آسمانی)، `neobrutal` (زرد/مشکی هاردشدو ضخیم، Bungee)، `vaporwave` (گرادیان صورتی/آبی، grid، مونوسپیس)، `steampunk` (برنز/چرم، frame double/vine)، `halloween` (نارنجی/بنفش، frame torn، texture sparks)، `iran-minimal` (کرم/لاجوردی مینیمال برای صحنه‌های تمیز)، `winter-frost` (یخی/سفید، texture snow)، `retro-90s` (کاشی‌شکسته، رنگ‌های اشباع). می‌توانی بیشتر هم اضافه کنی.

### ۵.۳ اسکین‌ها
- همه ۳۹ اسکین فعلی با همان id و همان ظاهر حفظ شوند (به‌علاوه می‌توانی چند توکن جدید به آن‌ها اضافه کنی اما ظاهرشان خراب نشود).
- حداقل **۸۰ اسکین** در کل، دسته‌بندی‌شده در خانواده‌ها، شامل حداقل ۳ اسکین برای هر خانواده. اسکین‌های تازه را با همان `Skin` تعریف کن (بدون منطق رندرر).
- هر اسکین باید در `SkinPreview` روی هر ویجتی که انتخاب شود سالم دیده شود؛ اگر اسکینی رنگ تیره/روشن خاص دارد باید `secondary/tertiary/glow` هماهنگ داشته باشد.
- هر اسکین می‌تواند فیلدهای `frame`, `texture`, `shape.clip`, `shape.hardShadow`, `typography.fill/glow`, `layout.model` پیش‌فرض برای خود داشته باشد.

---

## ۶) مدل‌های چیدمان (Layout Models) برای همه ۲۹ ویجت

فایل جدید `src/design-system/models.ts`:
```ts
export interface LayoutModelDef {
  id: string;              // پایدار، انگلیسی کوچک با خط تیره
  nameFa: string;
  hint: string;             // یک خط توضیح برای پاپ‌اوور راهنما
  /** برای فهرست‌کردن در ویرایشگر فقط؛ پیش‌فرض رندرر است */
  defaultValue?: boolean;
}
export const MODELS: Record<WidgetType, { defaultModel: string; models: LayoutModelDef[] }>;
export function modelsFor(type: WidgetType): LayoutModelDef[];
export function normalizeModel(type: WidgetType, model: string): string; // ناشناخته → defaultModel
```
- `design.layout.model` در `DesignTab` به‌صورت `SegmentedField` (اگر ≤۴ مدل) یا `SelectField` با پیش‌نمایش توضیحی و دکمه «بازگشت به پیش‌فرض» نمایش داده شود.
- رندرر هر ویجت باید `design.layout.model` را بخواند و برای هر مدل واقعاً چیدمان/ساختار متفاوتی رندر کند (نه فقط تغییر رنگ). مدل‌ها باید با `density`, `flip`, `mediaPosition`, `mediaSize` (از `layout`) ترکیب پذیر باشند. وسط راه، مدل ناشناخته → مدل پیش‌فرض بدون خطا.
- الزام حداقلی: **برای همه ۲۹ نوع حداقل ۳ مدل واقعی** (پیش‌فرض + ۲ مدل دیگر) و برای ویجت‌های پرکاربرد زیر **حداقل ۵ مدل**: `alerts`, `chat`, `donation-goal`, `follower-goal`, `sub-goal`, `kicks-goal`, `event-labels`, `now-playing`, `viewer-counter`, `countdown`, `top-donators`. برای بقیه حداقل ۳.
- پیشنهاد مدل‌ها برای شروع (می‌توانی نام‌ها را بهتر کنی ولی همین جهت را نگه دار):
  - **alerts**: `banner` (پیش‌فرض، بنر افقی)، `card` (کارت رسانه + متن)، `badge` (نشان فشرده گرد)، `center-big` (نمایش بزرگ مرکزی مثل صحنه‌های استریم)، `hud-side` (HUD گوشه‌ای با براکت‌های نظامی)، `comic` (انفجار کمیکی/برش زاویه‌دار).
  - **chat**: `list` (پیش‌فرض)، `bubbles` (حباب چت)، `terminal` (خطوط ترمینال تک‌رنگ)، `hud-lines` (خطوط HUD با شماره)، `cloud` (ابر پیام گروهی)، `cards` (کارت‌های انباشته).
  - **اهداف (donation/follower/sub/kicks)**: `bar` (پیش‌فرض)، `pill` (نوار کپسولی باریک)، `segmented` (بخش‌بخش)، `ring` (حلقه پیشرفت مرکزی)، `blocks` (بلوک‌های XP/ماینکرفت)، `thermo` (دماسنج عمودی)، `top-banner` (نوار بالای صحنه).
  - **event-labels**: `chips` (پیش‌فرض)، `stack` (لیست عمودی)، `ticker-line` (خط روان)، `tray` (سینی گوشه‌ای)، `ribbon` (روبان).
  - **activity-feed**: `list` (پیش‌فرض)، `timeline` (خط زمانی)، `marquee` (نوار روان)، `dock` (داک فشرده کنار).
  - **emote-wall**: `rain` (پیش‌فرض، بارش)، `burst` (انفجار از مرکز)، `grid` (شنا در شبکه)، `orbit` (چرخش مدار).
  - **emote-combo**: `counter` (پیش‌فرض)، `fire` (شمارنده آتشین)، `badge` (نشان)، `arc-meter` (نیم‌دایره).
  - **now-playing**: `card` (پیش‌فرض)، `vinyl` (صفحه گرام)، `cassette` (کاست رترو)، `mini` (مینی‌پلیر)، `ticker` (نوار متن)، `neon` (پنل نئونی).
  - **poll**: `card` (پیش‌فرض)، `bars` (فقط نوارها)، `split` (دو ستونی)، `compact` (فشرده تک‌خطی).
  - **shoutout**: `card` (پیش‌فرض)، `banner` (بنر)، `polaroid` (عکس فوری)، `callout` (حرف‌زنان کنار صحنه).
  - **viewer-counter**: `pill` (پیش‌فرض)، `eye` (نشان چشم)، `odometer` (شمارنده مکانیکی)، `big` (عدد بزرگ).
  - **end-credits**: `roll` (پیش‌فرض)، `cards` (کارت‌های متوالی)، `grid` (فهرست چندستونی).
  - **cup**: `jar` (پیش‌فرض)، `heart` (قلبی)، `mug` (لیوان دسته‌دار)، `pixel` (پیکسلی)، `bowl` (کاسه).
  - **wheel**: `circle` (پیش‌فرض)، `slice-card` (کارت بخش‌ها)، `minimal` (حلقه باریک).
  - **hype-train**: `bar` (پیش‌فرض)، `deck` (عرشه سطح/زمان)، `capsule` (کپسول).
  - **subathon**: `digital` (پیش‌فرض)، `clock` (ساعت بزرگ)، `ribbon` (روبان زمان)، `scroll` (طومار).
  - **pinned-message**: `card` (پیش‌فرض)، `ribbon` (روبان)، `note` (یادداشت)، `speech` (حباب گفتار).
  - **top-donators / top-chatters / leaderboard**: `list` (پیش‌فرض)، `podium` (سکوی سه‌نفره)، `cards` (کارت‌های مدال‌دار)، `dock` (داک فشرده).
  - **countdown**: `digital` (پیش‌فرض)، `flip` (ساعت برگه‌ای)، `big` (عدد غول)، `minimal` (فقط عدد و متن).
  - **clock**: `digital` (پیش‌فرض)، `analog` (عقربه‌ای)، `flip` (برگه‌ای)، `minimal`.
  - **ticker**: `marquee` (پیش‌فرض)، `list` (لیست)، `chip` (چیپ فشرده).
  - **recent-donations**: `marquee` (پیش‌فرض)، `cards` (کارت‌های چرخان)، `ticker` (نوار بالا).
  - **redeem-alert**: `card` (پیش‌فرض)، `coin-pop` (سکه پرنده)، `banner` (بنر).
  - **giveaway-winner**: `card` (پیش‌فرض)، `slot` (چرخش اسلات)، `burst` (انفجار کنفتی).
- رندررها باید هر مدل را با انیمیشن/ساختار واقعی خودش پیاده کنند و از `WidgetFrame`/`shared.tsx` مشترک برای پوسته استفاده کنند. اگر مدلی از نظر گرافیکی سنگین است، از SVG درون‌خطی سبک استفاده کن.

---

## ۷) ویرایشگر: تجربه کاستومایز کامل

در تب «ظاهر» (`DesignTab` در `editor/DesignTabs.tsx`) و `ui/controls.tsx`:
1. **بخش «تم‌ها»** در بالای تب (Accordion با id `design-theme`): کارت‌های `Theme` با پیش‌نمایش زنده `ThemePreview` (mini widget با همان توکن‌ها)، فیلتر خانواده سبک (`StyleFamily` چسب‌های افقی)، جستجو، نشان «تم فعلی»، دکمه اعمال تم. با اعمال تم، `theme` ست می‌شود و `customized: false`.
2. **بخش «اسکین»** بازطراحی شود:
   - `SkinGallery` جدید یا گسترش‌یافته: هر کارت `SkinPreview` واقعی (یک مینی‌ویجت ۱۲۰×۷۶ با عنوان و نوار پیشرفت نمونه که از همان `buildShell` توکن می‌گیرد) + نام + خانواده + نشان «فعال» + دکمه علاقه‌مندی (قلب/ستاره ذخیره در localStorage جداگانه).
   - فیلتر خانواده، جستجو، تب «همه/علاقه‌مندی‌ها»، برچسب تعداد اسکین‌ها.
   - دکمه «تصادفی» (اسکین تصادفی با رعایت خانواده فعلی یا همه) و «بازگرداندن ظاهر اسکین».
3. **الگوهای چیدمان**: بخش `design-layout` فعلی بازشود: انتخاب مدل (بخش ۶) + `density` (فشرده/معمولی/جادار) + `flip` + `mediaPosition` + `mediaSize` (اسلایدر ۰٫۶..۲). `direction` فعلی بماند.
4. **قاب و بافت** (Accordionهای `design-frame`, `design-texture`):
   - Frame: انتخاب `FrameStyle` با آیکون پیش‌نمایش، رنگ (`ColorField` با reset به null)، ضخامت اسلایدر، `inset` اسلایدر، `corners` سوییچ، `animated` سوییچ.
   - Texture: انتخاب `TextureStyle`، شفافیت، مقیاس، رنگ، `animated`، سرعت، `amount` (برای ذرات).
5. **شکل و شفافیت**: اضافه شدن `borderStyle` (خط‌چین/نقطه‌چین/دوبل)، `corners` (چهار عدد؛ دکمه «همه یکسان»)، `clip` (برش گوشه)، `hardShadow` (سوییچ + رنگ/افست/بلور).
6. **رنگ‌ها**: `ROLES` ۴ نقش جدید `secondary`, `tertiary`, `onAccent`, `glow` را اضافه کند با برچسب فارسی و tooltip؛ دکمه «هماهنگ با برند» و «هماهنگ با تم» رنگ‌ها را از برند/تم پر کنند. هشدار کنتراست فعلی برای متن روی پس‌زمینه و متن روی تأکید هم نشان داده شود.
7. **فونت**: `fill` (گرادیان متن) و `glow` متن (سوییچ + رنگ/بلور) اضافه شود. فونت‌های جدید از `fonts.ts`.
8. **انیمیشن**: گزینه‌های جدید `ENTER_OPTIONS`/`EXIT_OPTIONS`/`IDLE_OPTIONS` با پیش‌نمایش در ویرایشگر (Stage) و هشدار احترام به reduced-motion. برای idleهای جدید نمونه CSS/motion در `animations.ts` و `widget.css` پیاده شود (`enterFrames` برای حالت‌های جدید: `glitch`, `pixel-in`, `ink-reveal`, `wipe-left/right`, `blur-in`, `drop`, `tilt`, `unfold`, `lightning`؛ `letter-wave`/`typewriter` فعلی حفظ و درست شوند).
9. **عملیات پیشرفته**: در تب ظاهر یا `WidgetPanel` دکمه‌های:
   - «کپی استایل از ویجت دیگر» (انتخاب ویجت هم‌نوع/همه، کپی `design` بدون `skin`/`theme` و سپس اعمال).
   - «اعمال این استایل به همه ویجت‌ها» (با تأیید دو مرحله‌ای یا toast با undo؛ `design` کپی شود ولی `widthMode/widthValue/position` دست نخورد و فقط ویجت‌های هم‌نوع یا همه طبق انتخاب).
   - «ذخیره به‌عنوان تم من» (نام بگیرد و در localStorage ذخیره شود؛ در بخش تم‌ها زیر «تم‌های من» با امکان حذف نمایش داده شود) + «خروجی تم JSON» و «واردکردن تم» (اعتبارسنجی مثل `parseSingle`).
   - «تصادفی‌سازی کامل» فقط با احترام به کنتراست و خوانایی.
10. **CSS سفارشی**: زیر `adv-css` راهنمای متغیرها (`--w-text`, `--w-accent`, `--w-secondary`, `--w-glow`, `--w-frame-*`, `--w-texture-*`, …) بنویس و پیش‌نمایش آنلاین بگذار؛ همه در `.w-root` قرنطینه بماند. `customClass` هم نمایش داده شود.
11. **JSON**: `AdvancedTab` همه فیلدها را بدون از دست دادن فیلدهای ناشناخته نگه دارد؛ خروجی/ورودی v2 و v1.

همه کنترل‌های جدید باید از `ui/controls.tsx` موجود/گسترش‌یافته شوند (Lit هیچ کتابخانه‌ای ندارد) و از نظر RTL و صفحه کوچک موبایل هم درست بچینند.

---

## ۸) گالری: پک‌های صحنه (تم‌های آماده)

- در `gallery/GalleryPage.tsx` یک فیلتر/دسته «پک صحنه» اضافه کن (یا دکمه «تم‌های آماده» کنار دسته‌بندی‌ها). فایل `src/design-system/scene-packs.ts`:
  ```ts
  export interface ScenePackItem {
    type: WidgetType;
    nameFa: string;
    position: Partial<PositionConfig>;
    design?: Partial<Design> & { theme?: string };
    settings?: Record<string, unknown>;
    enabled?: boolean;
  }
  export interface ScenePack {
    id: string;
    nameFa: string;
    descriptionFa: string;
    theme: string;
    preview: { bg: string; accent: string; text: string };
    items: ScenePackItem[];
  }
  export const SCENE_PACKS: ScenePack[];
  ```
- حداقل یک پک برای هر ۱۲ تم مرجع با ۵–۷ ویجت هماهنگ (مثلاً: alerts + chat + donation-goal + event-labels + viewer-counter + recent-donations + now-playing) با موقعیت‌های منطقی روی صحنه ۱۹۲۰×۱۰۸۰ و `xPercent/yPercent/anchor` درست (مثلاً بالای صحنه/ گوشه‌ها / پایین). هر پک در گالری به‌صورت «ساخت پک» عمل کند: همه ویجت‌ها ساخته و ثبت شوند (هرکدام توکن جدا)، سپس به ویرایشگر برود یا toast بدهد. پک‌های اضافی از تم‌های تکمیلی هم اضافه کن.
- پیش‌نمایش پک در گالری با `ThemePreview` + راهنمای «۷ ویجت هماهنگ».
- جستجو و دسته‌بندی گالری باید پک‌ها را هم پوشش دهد (متن فارسی و `tags`).

---

## ۹) تایپوگرافی، فونت‌ها و استایل متن

- `FONTS` را با فونت‌های زیر (Google Fonts، فقط از طریق `ensureFont`) گسترش بده و fallback فارسی (`Vazirmatn`) همیشه آخر stack باشد:
  `Press Start 2P`, `Silkscreen`, `VT323`, `Fredoka`, `Baloo Bhaijaan 2`, `Bungee`, `Orbitron`, `Audiowide`, `Chakra Petch`, `Rubik Glitch`, `Righteous`, `Space Mono`.
  `display: true` را برای فونت‌های نمایشی ست کن. برچسب فارسی و گروه‌بندی (نمایشی/پیکسلی/فنی/رترو) در `FontField` یا انتخاب‌گر فونت اضافه کن — حداقل یک `optgroup` یا فیلتر ساده.
- ویجت‌های فارسی با فونت نمایشی لاتین باید به `Vazirmatn` (یا فونت فارسی مشابه) fallback بدهند؛ در `cssFontStack` همین را حفظ کن.
- `typography.fill` (گرادیان متن) و `typography.glow` در `shell.tsx`/`widget.css` پیاده شود: `background-clip: text; -webkit-text-fill-color: transparent` با fallback رنگ متن وقتی مرورگر پشتیبانی نکرد؛ هاله با `text-shadow` رنگی/بلور. خوانایی روی پس‌زمینه‌های روشن و تیره در کنتراست‌چک بررسی شود.
- `typography.stroke`/`outline` و `textBackground` فعلی را نگه دار و با تم‌های جدید (کاوایی outline تیره، تاکتیکال outline مشکی، نئون) نمونه بگذار.

---

## ۱۰) صدا و پک‌های صدا

- `sounds.ts` را گسترش بده: حداقل ۱۰ صدای سنتزشده جدید با WebAudio (مثلاً `gong`, `koto`, `taiko`, `sword`, `bitcoin`, `insert-coin`, `synth-up`, `glitch`, `sparkle`, `heartbeat`, `bell-high`, `whoosh-long`) هر کدام با `SoundDef { id, nameFa, feeling }` و فانکشن سنتز در همان فایل. صداها باید کوتاه، بدون کلیک و با envelope درست باشند.
- `Theme.soundPack` را با نگاشت رویداد→صدا در `themes.ts` پیاده کن؛ `SoundTab` بتواند «پک صدای تم» را پیشنهاد دهد یا اعمال کند، و صدای هر رویداد همچنان قابل تغییر باشد. `event-factory`/`defaults.ts` برای هر نوع ویجت صدای پیش‌فرض را با تم سازگار کند (بدون شکستن صدای فعلی).
- اجرای صدا باید فقط بعد از تعامل کاربر (autoplay policy) و با `volume` و `enabled` فعلی کار کند؛ در ویرایشگر دکمه پخش هر صدا بماند.

---

## ۱۱) قواعد رندر، کارایی و دسترس‌پذیری

- **پرفورمنس OBS**: حداکثر یک لایه بافت + یک لایه قاب + یک لایه هاله per widget؛ تعداد ذرات `amount` را در حالت عادی حداکثر ۱۸ و در reduced-motion ۰/۶ نگه دار؛ انیمیشن‌ها فقط `transform/opacity`؛ از `will-change` بیش از حد استفاده نکن؛ `backdrop-filter` فقط برای اسکین‌های شیشه‌ای (موجود) و با احتیاط.
- **بدون پرش چیدمان**: `w-surface` باید همیشه اندازه پایدار داشته باشد؛ متن بلند بشکند (`overflow-wrap: anywhere` فعلی)، رسانه از overflow بیرون نزند؛ مدل‌ها روی `widthMode`/`widthValue`/`position.scale` کار کنند.
- `clip-path`/`mask`/`border-image` برای قاب‌ها و برش‌ها فقط با محتوای درون‌خطی؛ لبه‌ها باید در RTL قرینه درست داشته باشند (استفاده از logical properties یا `[dir="rtl"]` در صورت نیاز).
- **کنتراست**: در کارت‌های انتخاب تم/اسکین و در `DesignTab`، اگر کنتراست متن/پس‌زمینه یا متن/تأکید کمتر از ۴٫۵ بود هشدار بده (از `contrastRatio` موجود). تم‌ها و اسکین‌های جدید خودشان باید خوانا باشند.
- **Reduced motion**: `useReducedMotion` از قبل هست؛ هر انیمیشن idle، ذرات، بافت متحرک و `frame.animated` باید در این حالت خاموش/ساکن شوند. `transition` را در `buildShell` با `--w-enter-ms: 1ms` فعلی نگه دار.
- **Boundary**: `RendererBoundary` باید همچنان هر خطای رندرر را به پیام فارسی تبدیل کند؛ ورودی‌های ناشناخته (مدل/تم/اسکین/بافت) نباید خطا بدهند. `normalize*` را در مسیر خواندن اعمال کن.
- **تست ذهن‌سنجی**: برای هر ویجت `WidgetRenderer` با `preview: true` در گالری و `#/widget/<type>?token=…` در حالت خالص باید رندر شود؛ در «شبیه‌ساز» رویدادها با تم‌های جدید هم باید درست کار کنند (مثلاً `alerts`، `donation-goal`، `chat`).

---

## ۱۲) سازگاری و مهاجرت (دوباره تأکید)

- `SCHEMA_VERSION = 2`. `migrateInstance` + `validateWidget` فیلدهای جدید را از `defaultDesign()` پر کنند. فایل‌های ذخیره‌شده قبلی نباید از دست بروند.
- همه اسکین‌های قدیمی با id فعلی و ظاهر نزدیک به قبل کار کنند. `applySkinToDesign`/`applyThemeToDesign` باید `frame`, `texture`, `layout`, `shape`, `typography`, `animation`, `sound`, gradients را عمیق merge کنند.
- `examples`/sample data در `contract/sample-data.ts` و `event-factory.ts` اگر لازم شد با فیلدهای جدید به‌روز شوند اما داده ساختگی جدید اضافه نکن.
- هیچ فیلد موجودی حذف یا تغییر نام داده نشود (فقط اضافه). `defaults.ts` برای تنظیمات ۲۹ ویجت دست نخورد مگر جایی که مدل چیدمان یا تنظیمات جدید لازم است (در پوشه `defaults.ts` قرار دارد، نه در `design-system/defaults.ts`).
- خروجی `JSON` باید همان ساختار قابل ورود به `validation.ts` باشد؛ خطاها فارسی و فیلدبه‌فیلد.

---

## ۱۳) معیار پذیرش (Definition of Done)

قبل از پایان، همه این‌ها باید درست باشند:
1. `npx tsc --noEmit` بدون خطا و `npm run build` موفق.
2. ۲۹ نوع ویجت با تم/اسکین/مدل‌های جدید بدون کرش رندر می‌شوند؛ صفحه سفید، خطای کنسول واضح یا overflow خارج از کادر دیده نمی‌شود.
3. هر ۱۲ تم مرجع بخش ۵.۲ + ۸ تم تکمیلی در کد وجود دارند، در ویرایشگر قابل انتخاب‌اند و هر کدام حداقل در ۵ ویجت متفاوت دیده شده‌اند.
4. کل اسکین‌ها ≥ ۸۰ و هر خانواده ≥ ۳ اسکین؛ هر اسکین در `SkinPreview` و در ویجت واقعی درست است.
5. هر ۲۹ نوع حداقل ۳ مدل چیدمان واقعی دارند و ۱۱ ویجت پرکاربرد حداقل ۵ مدل.
6. قاب‌ها، بافت‌ها، ذرات متحرک، هاله‌ها و حالت‌های جدید انیمیشن در `widget.css`/`shell.tsx`/`media.tsx` پیاده شده‌اند و در `prefers-reduced-motion` آرام‌اند.
7. فونت‌های جدید در `FONTS` با `ensureFont` بارگذاری می‌شوند و برای متن فارسی fallback دارند.
8. پک‌های صحنه در گالری ساخته می‌شوند و همه ویجت‌های پک با هم هماهنگ ظاهر می‌شوند.
9. ویرایشگر: تم‌ها، پیش‌نمایش اسکین، فیلتر خانواده، علاقه‌مندی‌ها، تصادفی، کپی/اعمال استایل، ذخیره تم شخصی، واردکردن/خروجی JSON و CSS سفارشی کار می‌کنند.
10. مهاجرت v1→v2 و اعتبارسنجی JSON نسخه ۱ و ۲ درست است؛ ذخیره‌های قدیمی از بین نمی‌روند.
11. هیچ وابستگی جدیدی به `package.json` اضافه نشده و کد جدید از کتابخانه خارجی استفاده نمی‌کند (فونت گوگل تنها استثناست).
12. متن‌های فارسی جدید در `i18n/fa.ts` جمع شده‌اند و در RTL درست‌اند.

---

## ۱۴) نقشه فازها (به همین ترتیب کار کن؛ هر فاز مستقل قابل ساخت و استفاده باشد)

**فاز ۱ — پی و موتور تزئینات.**
مدل داده v2 در `types.ts`، `defaultDesign` جدید، `migrateInstance`/`validateWidget`، گسترش `Decor`/`Shell`/`widget.css` برای فیلدهای جدید (رنگ‌های ثانویه/هاله، قاب، بافت، shape مدرن، کلاس‌های تزئینی جدید)، برچسب‌های فارسی در `fa.ts`. همه ۲۹ ویجت باید با فیلدهای جدید بدون کرش کار کنند و اسکین‌های فعلی ظاهرشان حفظ شود. `npx tsc --noEmit` + `npm run build` سبز.

**فاز ۲ — کتابخانه اسکین و تم.**
`themes.ts` + `decor.ts`، ۲۰ تم (۱۲ مرجع + ۸ تکمیلی) با پالت کامل و قاب/بافت/حرکت/صدا، اسکین‌ها تا ≥۸۰ در خانواده‌ها، `applyThemeToDesign`، `ThemePreview`/`SkinPreview` پنجره/کامپوننت مشترک در `ui/` یا `design-system/`، افزودن فونت‌های جدید. ویرایشگر بخش تم + اسکین جدید را با پیش‌نمایش نشان دهد. گالری کارت‌های تم را نشان دهد. build سبز.

**فاز ۳ — مدل‌های چیدمان همه ویجت‌ها.**
`models.ts`، حداقل ۳ مدل برای همه ۲۹ نوع و ۵ مدل برای ۱۱ ویجت پرکاربرد؛ هر رندرر بر اساس `design.layout.model` مدل خودش را رندر کند؛ `DesignTab` انتخاب مدل + density/flip/mediaPosition/mediaSize؛ تست شبیه‌ساز و گالری برای هر مدل. build سبز.

**فاز ۴ — انیمیشن، بافت متحرک، ذرات و صدا.**
انواع جدید `EnterAnim`/`ExitAnim`/`IdleAnim` با پیاده‌سازی CSS و `enterFrames`/`exitFrames`؛ بافت‌های متحرک و ذرات با CSS/SVG و محدودیت تعداد؛ پک‌های صدا و صداهای سنتزشده جدید؛ گزینه‌ها در تب‌های ویرایشگر با پیش‌نمایش. build سبز.

**فاز ۵ — قابلیت‌های حرفه‌ای ویرایشگر و گالری.**
کپی استایل، اعمال به همه/هم‌نوع، ذخیره تم شخصی + خروجی/ورود، علاقه‌مندی‌ها، تصادفی‌سازی امن، جستجو/فیلتر خانواده اسکین، پک‌های صحنه گالری. build سبز.

**فاز ۶ — صیقل نهایی و QA.**
بازبینی همه تم‌ها/اسکین‌ها/مدل‌ها روی ۲۹ ویجت و صحنه‌های شلوغ (گالری + رندرر خالص + شبیه‌ساز)، اصلاح کنتراست و RTL و overflow، بروزرسانی `PORTING.md` (اگر بخش تازه‌ای اضافه شده) و خلاصه نهایی. build سبز.

---

## ۱۵) یادآوری نهایی برای ایجنت

- خروجی نهایی تو باید «سیستم ویجت کامل برای استریمر» باشد: تم‌های متنوع و چشم‌نواز، هر ویجت در چند مدل چیدمان واقعی، کاستومایز کامل و قابل ذخیره/اشتراک، نه فقط چند اسکین بیشتر.
- به تصاویر مرجع Pinterest (اورلی‌های تاکتیکال، ووکسل، جوهر ژاپنی، آسمان ستاره‌ای، سینت‌ویو، جغد سایبری، کاوایی رترو، باغ ایرانی، بنفش استریمر، قرمز آیینی، پاییز سامورایی) به‌عنوان «جهت هنری» نگاه کن؛ ایده بگیر و بهتر کن، نه کپی عین تصویر. هیچ تصویر یا فایل تصویری خارجی وارد پروژه نکن؛ همه‌چیز با CSS/SVG درون‌خطی و طراحی برداری است.
- زیبایی و خوانایی مهم‌اند: ظاهر باید در OBS روی گیم شلوغ هم خوانا و حرفه‌ای باشد؛ انیمیشن‌ها باید روان و کم‌هزینه باشند.
- اگر جایی تصمیم گرفتی فیلدی اضافه کنی، همان الگوی بخش ۳ را رعایت کن (نوع → پیش‌فرض → مهاجرت → اعتبارسنجی → رندرر → ادیتور) و در همان فاز همه لایه‌ها را همگام کن.
- کار را تا پایان فازهایی که خواسته شده ادامه بده، خطا را با `npx tsc --noEmit`/`npm run build` ببین و رفع کن؛ اگر فازی کامل نشد، صریح بگو چه ماند.
