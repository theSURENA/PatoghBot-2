import type { SkinId, WidgetDesign } from '../contract/types';

export interface SkinDefinition {
  id: SkinId;
  nameFa: string;
  descriptionFa: string;
  design: Partial<WidgetDesign>;
  frameClass?: string;
}

export const BASE_DESIGN: WidgetDesign = {
  skin: 'patogh-lime',
  customized: false,
  colors: {
    background: '#12161C',
    backgroundOpacity: 0.92,
    text: '#F2F5F7',
    muted: '#9AA7B4',
    accent: '#B5F23D',
    border: '#B5F23D',
    progress: '#B5F23D',
    shadow: '#000000',
  },
  gradient: null,
  progressGradient: null,
  typography: {
    fontFamily: 'Vazirmatn',
    fontSize: 22,
    fontWeight: 800,
    letterSpacing: 0,
    lineHeight: 1.45,
    align: 'center',
    textTransform: 'none',
    outline: null,
    shadow: null,
    textBackground: null,
  },
  shape: {
    radius: 18,
    pill: false,
    borderWidth: 1,
    opacity: 1,
    padding: 20,
    widthMode: 'auto',
    widthValue: 420,
    layoutDirection: 'horizontal',
    boxShadow: {
      enabled: true,
      color: '#000000',
      blur: 28,
      spread: 0,
      x: 0,
      y: 12,
    },
  },
  animation: {
    enter: 'pop',
    exit: 'fade',
    enterMs: 450,
    exitMs: 300,
    delayMs: 0,
    holdMs: 5000,
    easing: 'spring',
    customBezier: [0.22, 1, 0.36, 1],
    queueMode: 'sequential',
    maxParallel: 3,
    idle: 'none',
  },
  sound: {
    enabled: true,
    source: 'builtin:coin',
    url: null,
    volume: 0.8,
  },
  customCss: '',
  customClass: '',
};

export const SKINS: SkinDefinition[] = [
  {
    id: 'patogh-lime',
    nameFa: 'لایم پاتوق',
    descriptionFa: 'اسکین امضایی پاتوق‌بات؛ تیره با قاب لایم و ورود فنری',
    design: {
      skin: 'patogh-lime',
      colors: { background: '#12161C', backgroundOpacity: 0.92, text: '#F2F5F7', muted: '#9AA7B4', accent: '#B5F23D', border: '#B5F23D', progress: '#B5F23D', shadow: '#000000' },
      shape: { ...BASE_DESIGN.shape, radius: 18, borderWidth: 1, padding: 20 },
      typography: { ...BASE_DESIGN.typography, fontFamily: 'Vazirmatn', fontWeight: 800 },
      animation: { ...BASE_DESIGN.animation, enter: 'pop', easing: 'spring' },
    },
  },
  {
    id: 'clean',
    nameFa: 'تمیز',
    descriptionFa: 'سفید مات، ساده و بسیار خوانا روی صحنه‌های تیره',
    design: {
      skin: 'clean',
      colors: { background: '#FFFFFF', backgroundOpacity: 0.96, text: '#14181D', muted: '#52606D', accent: '#B5F23D', border: '#E4E7EB', progress: '#14181D', shadow: '#000000' },
      shape: { ...BASE_DESIGN.shape, radius: 12, borderWidth: 0, padding: 18 },
      typography: { ...BASE_DESIGN.typography, fontWeight: 700 },
      animation: { ...BASE_DESIGN.animation, enter: 'fade', easing: 'ease-out' },
    },
  },
  {
    id: 'clean-radius',
    nameFa: 'تمیز گرد',
    descriptionFa: 'تم روشن مات با گوشه‌های نرم و حس دوستانه',
    design: {
      skin: 'clean-radius',
      colors: { background: '#F4F7FA', backgroundOpacity: 0.95, text: '#12161C', muted: '#5A6775', accent: '#B5F23D', border: '#DCE3EB', progress: '#12161C' },
      shape: { ...BASE_DESIGN.shape, radius: 26, borderWidth: 1, padding: 20 },
      animation: { ...BASE_DESIGN.animation, enter: 'slide-up', easing: 'spring' },
    },
  },
  {
    id: 'minimal',
    nameFa: 'مینیمال',
    descriptionFa: 'بدون کادر مزاحم، فقط تایپوگرافی دقیق و سایه متنی',
    design: {
      skin: 'minimal',
      colors: { background: '#0B0D10', backgroundOpacity: 0.35, text: '#F2F5F7', muted: '#B8C4D0', accent: '#B5F23D', border: '#232B36', progress: '#B5F23D' },
      shape: { ...BASE_DESIGN.shape, radius: 10, borderWidth: 0, padding: 14, boxShadow: { enabled: false, color: '#000000', blur: 0, spread: 0, x: 0, y: 0 } },
      typography: { ...BASE_DESIGN.typography, shadow: { color: '#000000', blur: 8, x: 0, y: 2 } },
      animation: { ...BASE_DESIGN.animation, enter: 'fade', easing: 'ease-out' },
    },
  },
  {
    id: 'minimal-square',
    nameFa: 'مینیمال مربع',
    descriptionFa: 'لبه‌های کاملاً صاف و چیدمان منظم کاکپیتی',
    design: {
      skin: 'minimal-square',
      colors: { background: '#10141A', backgroundOpacity: 0.88, text: '#F2F5F7', muted: '#9AA7B4', accent: '#B5F23D', border: '#2B3544', progress: '#B5F23D' },
      shape: { ...BASE_DESIGN.shape, radius: 2, borderWidth: 1, padding: 16 },
      animation: { ...BASE_DESIGN.animation, enter: 'slide-right', easing: 'ease-out' },
    },
  },
  {
    id: 'glass',
    nameFa: 'شیشه‌ای',
    descriptionFa: 'شیشه شفاف و مات‌شده مناسب روی بازی و وب‌کم',
    design: {
      skin: 'glass',
      colors: { background: '#FFFFFF', backgroundOpacity: 0.12, text: '#FFFFFF', muted: '#DCE4EC', accent: '#B5F23D', border: '#FFFFFF', progress: '#B5F23D' },
      shape: { ...BASE_DESIGN.shape, radius: 20, borderWidth: 1, padding: 20 },
      typography: { ...BASE_DESIGN.typography, shadow: { color: '#000000', blur: 6, x: 0, y: 1 } },
      animation: { ...BASE_DESIGN.animation, enter: 'zoom', easing: 'ease-out' },
    },
    frameClass: 'skin-glass',
  },
  {
    id: 'glass-panel',
    nameFa: 'پنل شیشه‌ای',
    descriptionFa: 'شیشه دودی تیره با انعکاس ظریف در لبه بالا',
    design: {
      skin: 'glass-panel',
      colors: { background: '#0E1319', backgroundOpacity: 0.58, text: '#F2F5F7', muted: '#B0BCC8', accent: '#B5F23D', border: '#384658', progress: '#B5F23D' },
      shape: { ...BASE_DESIGN.shape, radius: 16, borderWidth: 1, padding: 18 },
    },
    frameClass: 'skin-glass-panel',
  },
  {
    id: 'neon-rail',
    nameFa: 'ریل نئون',
    descriptionFa: 'نوار تأکید عمودی در لبه شروع با ریتم ورود سریع',
    design: {
      skin: 'neon-rail',
      colors: { background: '#0D1017', backgroundOpacity: 0.94, text: '#F2F5F7', muted: '#9AA7B4', accent: '#B5F23D', border: '#2A3442', progress: '#B5F23D' },
      shape: { ...BASE_DESIGN.shape, radius: 6, borderWidth: 1, padding: 18 },
      animation: { ...BASE_DESIGN.animation, enter: 'slide-right', easing: 'ease-out' },
    },
    frameClass: 'skin-neon-rail',
  },
  {
    id: 'orbit',
    nameFa: 'مدار',
    descriptionFa: 'کادر کپسولی با حلقه چرخان دور آواتار یا آیکون',
    design: {
      skin: 'orbit',
      colors: { background: '#11161E', backgroundOpacity: 0.9, text: '#F2F5F7', muted: '#9AA7B4', accent: '#B5F23D', border: '#2C3746', progress: '#B5F23D' },
      shape: { ...BASE_DESIGN.shape, radius: 48, pill: true, borderWidth: 1, padding: 18 },
      animation: { ...BASE_DESIGN.animation, enter: 'pop', easing: 'spring' },
    },
    frameClass: 'skin-orbit',
  },
  {
    id: 'pulse-grid',
    nameFa: 'شبکه تپش',
    descriptionFa: 'پس‌زمینه نقطه‌ای فنی با موج تپش هنگام رویداد',
    design: {
      skin: 'pulse-grid',
      colors: { background: '#0D1117', backgroundOpacity: 0.94, text: '#F2F5F7', muted: '#8E9CA9', accent: '#B5F23D', border: '#27313E', progress: '#B5F23D' },
      shape: { ...BASE_DESIGN.shape, radius: 14, borderWidth: 1, padding: 20 },
    },
    frameClass: 'skin-pulse-grid',
  },
  {
    id: 'ticket',
    nameFa: 'بلیت',
    descriptionFa: 'کرم گرم با لبه‌های برش بلیت و خط نقطه‌چین',
    design: {
      skin: 'ticket',
      colors: { background: '#F6F1E7', backgroundOpacity: 0.98, text: '#1C1A15', muted: '#645D4E', accent: '#B5F23D', border: '#D4CBB8', progress: '#1C1A15' },
      shape: { ...BASE_DESIGN.shape, radius: 14, borderWidth: 1, padding: 20 },
      animation: { ...BASE_DESIGN.animation, enter: 'slide-up', easing: 'spring' },
    },
    frameClass: 'skin-ticket',
  },
  {
    id: 'ticket-rush',
    nameFa: 'بلیت شتاب',
    descriptionFa: 'بلیت تیره گرافیتی با شماره سریال و خط برش لایم',
    design: {
      skin: 'ticket-rush',
      colors: { background: '#161A20', backgroundOpacity: 0.96, text: '#F5F7FA', muted: '#99A4B0', accent: '#B5F23D', border: '#353F4E', progress: '#B5F23D' },
      shape: { ...BASE_DESIGN.shape, radius: 12, borderWidth: 1, padding: 18 },
    },
    frameClass: 'skin-ticket-rush',
  },
  {
    id: 'slate',
    nameFa: 'تخته‌سنگی',
    descriptionFa: 'خاکستری سنگی مات با کنتراست ملایم و حرفه‌ای',
    design: {
      skin: 'slate',
      colors: { background: '#1E242E', backgroundOpacity: 0.94, text: '#EEF2F6', muted: '#A3B0BE', accent: '#B5F23D', border: '#343E4D', progress: '#B5F23D' },
      shape: { ...BASE_DESIGN.shape, radius: 14, borderWidth: 1, padding: 18 },
    },
  },
  {
    id: 'sharp',
    nameFa: 'تیز',
    descriptionFa: 'زاویه‌های صفر و حاشیه دوپیکسلی قاطع',
    design: {
      skin: 'sharp',
      colors: { background: '#0E1116', backgroundOpacity: 0.95, text: '#F2F5F7', muted: '#9AA7B4', accent: '#B5F23D', border: '#B5F23D', progress: '#B5F23D' },
      shape: { ...BASE_DESIGN.shape, radius: 0, borderWidth: 2, padding: 18 },
    },
  },
  {
    id: 'radius',
    nameFa: 'گرد',
    descriptionFa: 'کادر نرم و گرد با حاشیه ظریف و فضای تنفس بالا',
    design: {
      skin: 'radius',
      colors: { background: '#151A22', backgroundOpacity: 0.92, text: '#F2F5F7', muted: '#9AA7B4', accent: '#B5F23D', border: '#2D3746', progress: '#B5F23D' },
      shape: { ...BASE_DESIGN.shape, radius: 30, borderWidth: 1, padding: 22 },
    },
  },
  {
    id: 'cute',
    nameFa: 'بامزه',
    descriptionFa: 'گردی زیاد، حاشیه کرم لطیف و ورود جهشی شاد',
    design: {
      skin: 'cute',
      colors: { background: '#FFF5F7', backgroundOpacity: 0.96, text: '#2A1D24', muted: '#7A5B69', accent: '#FF6B8B', border: '#FFD1DC', progress: '#FF6B8B' },
      shape: { ...BASE_DESIGN.shape, radius: 28, borderWidth: 2, padding: 20 },
      animation: { ...BASE_DESIGN.animation, enter: 'bounce', easing: 'bounce' },
    },
  },
  {
    id: 'candy',
    nameFa: 'آب‌نباتی',
    descriptionFa: 'گرادیان صورتی به هلویی ملایم با حاشیه سفید درخشان',
    design: {
      skin: 'candy',
      colors: { background: '#FFE2EC', backgroundOpacity: 0.98, text: '#25131B', muted: '#693D50', accent: '#FF785A', border: '#FFFFFF', progress: '#FF785A' },
      gradient: {
        type: 'linear',
        angle: 135,
        stops: [
          { color: '#FFD6E7', position: 0 },
          { color: '#FFE4C7', position: 100 },
        ],
      },
      shape: { ...BASE_DESIGN.shape, radius: 24, borderWidth: 2, padding: 20 },
      animation: { ...BASE_DESIGN.animation, enter: 'bounce', easing: 'bounce' },
    },
  },
  {
    id: 'rainbow',
    nameFa: 'رنگین‌کمان',
    descriptionFa: 'پس‌زمینه تیره با نوار طیف رنگی زنده در حاشیه',
    design: {
      skin: 'rainbow',
      colors: { background: '#12151C', backgroundOpacity: 0.94, text: '#F5F7FA', muted: '#AAB5C2', accent: '#B5F23D', border: '#3E4858', progress: '#B5F23D' },
      shape: { ...BASE_DESIGN.shape, radius: 18, borderWidth: 2, padding: 20 },
    },
    frameClass: 'skin-rainbow',
  },
  {
    id: 'holo',
    nameFa: 'هولوگرام',
    descriptionFa: 'طیف رنگین‌کمانی ملایم متحرک روی لبه کادر تیره',
    design: {
      skin: 'holo',
      colors: { background: '#11161F', backgroundOpacity: 0.86, text: '#FFFFFF', muted: '#C4D0DD', accent: '#4CC3FF', border: '#4CC3FF', progress: '#4CC3FF' },
      shape: { ...BASE_DESIGN.shape, radius: 18, borderWidth: 1, padding: 20 },
    },
    frameClass: 'skin-holo',
  },
  {
    id: 'mech',
    nameFa: 'مکانیکی',
    descriptionFa: 'گوشه‌های بریده صنعتی با خط راه‌راه هشدار در لبه پایین',
    design: {
      skin: 'mech',
      colors: { background: '#16191F', backgroundOpacity: 0.95, text: '#EDF2F7', muted: '#93A0AE', accent: '#FFC24B', border: '#5A6573', progress: '#FFC24B' },
      shape: { ...BASE_DESIGN.shape, radius: 4, borderWidth: 2, padding: 20 },
    },
    frameClass: 'skin-mech',
  },
  {
    id: 'boss-aegis',
    nameFa: 'سپر باس',
    descriptionFa: 'قاب طلایی تیره و حس حماسی برای باس‌فایت و دونیت بزرگ',
    design: {
      skin: 'boss-aegis',
      colors: { background: '#171208', backgroundOpacity: 0.96, text: '#FAF2DC', muted: '#CBB786', accent: '#D8A94B', border: '#8A6D2F', progress: '#D8A94B' },
      shape: { ...BASE_DESIGN.shape, radius: 10, borderWidth: 2, padding: 22 },
      animation: { ...BASE_DESIGN.animation, enter: 'zoom', enterMs: 550, easing: 'spring' },
    },
    frameClass: 'skin-boss-aegis',
  },
  {
    id: 'broadcast-deck',
    nameFa: 'عرشه پخش',
    descriptionFa: 'الهام‌گرفته از مانیتورهای استودیو و برد پخش زنده',
    design: {
      skin: 'broadcast-deck',
      colors: { background: '#10141A', backgroundOpacity: 0.95, text: '#F2F5F7', muted: '#8F9CAA', accent: '#FF5C5C', border: '#293340', progress: '#FF5C5C' },
      shape: { ...BASE_DESIGN.shape, radius: 8, borderWidth: 1, padding: 18 },
    },
    frameClass: 'skin-broadcast-deck',
  },
  {
    id: 'badge-pop',
    nameFa: 'نشان جهنده',
    descriptionFa: 'کادر فشرده نشان‌مانند با پرش کشسانی سریع',
    design: {
      skin: 'badge-pop',
      colors: { background: '#171D26', backgroundOpacity: 0.95, text: '#F2F5F7', muted: '#9AA7B4', accent: '#B5F23D', border: '#334052', progress: '#B5F23D' },
      shape: { ...BASE_DESIGN.shape, radius: 36, pill: true, borderWidth: 2, padding: 16 },
      animation: { ...BASE_DESIGN.animation, enter: 'elastic', easing: 'spring' },
    },
  },
  {
    id: 'combo-spark',
    nameFa: 'جرقه کمبو',
    descriptionFa: 'پرشتاب با کنتراست زغالی و کهربایی برای لحظه‌های داغ چت',
    design: {
      skin: 'combo-spark',
      colors: { background: '#191410', backgroundOpacity: 0.94, text: '#FFF6EB', muted: '#C9B29B', accent: '#FFC24B', border: '#FF914D', progress: '#FFC24B' },
      shape: { ...BASE_DESIGN.shape, radius: 16, borderWidth: 2, padding: 18 },
      animation: { ...BASE_DESIGN.animation, enter: 'pop', enterMs: 320, easing: 'bounce' },
    },
  },
  {
    id: 'halo-core',
    nameFa: 'هسته هاله',
    descriptionFa: 'هاله درونی ظریف و متمرکز با لبه‌های ملایم',
    design: {
      skin: 'halo-core',
      colors: { background: '#121820', backgroundOpacity: 0.9, text: '#F2F5F7', muted: '#9FB0C2', accent: '#4CC3FF', border: '#2D4054', progress: '#4CC3FF' },
      gradient: {
        type: 'radial',
        angle: 0,
        stops: [
          { color: '#1E2A3A', position: 0 },
          { color: '#0F131A', position: 100 },
        ],
      },
      shape: { ...BASE_DESIGN.shape, radius: 24, borderWidth: 1, padding: 20 },
    },
  },
  {
    id: 'moonwell',
    nameFa: 'چاه ماه',
    descriptionFa: 'نقره‌ای مهتابی و آرام روی پس‌زمینه سنگی تیره',
    design: {
      skin: 'moonwell',
      colors: { background: '#12161E', backgroundOpacity: 0.92, text: '#EAEFF7', muted: '#99A6BA', accent: '#C6D4E8', border: '#364152', progress: '#C6D4E8' },
      shape: { ...BASE_DESIGN.shape, radius: 22, borderWidth: 1, padding: 20 },
    },
  },
  {
    id: 'prism',
    nameFa: 'منشور',
    descriptionFa: 'شکست خطی نور در حاشیه با پس‌زمینه گرافیتی شفاف',
    design: {
      skin: 'prism',
      colors: { background: '#141820', backgroundOpacity: 0.88, text: '#F2F5F7', muted: '#A3B0BE', accent: '#3DDC84', border: '#3A4659', progress: '#3DDC84' },
      shape: { ...BASE_DESIGN.shape, radius: 14, borderWidth: 1, padding: 20 },
    },
    frameClass: 'skin-prism',
  },
  {
    id: 'stamina',
    nameFa: 'استقامت',
    descriptionFa: 'حس نوار استقامت بازی‌های اکشن با رنگ سبز زنده',
    design: {
      skin: 'stamina',
      colors: { background: '#0F1512', backgroundOpacity: 0.94, text: '#EFF7F1', muted: '#94B09D', accent: '#3DDC84', border: '#244232', progress: '#3DDC84' },
      shape: { ...BASE_DESIGN.shape, radius: 10, borderWidth: 2, padding: 16 },
    },
  },
  {
    id: 'thermo',
    nameFa: 'دماسنج',
    descriptionFa: 'شکل کپسولی حرارتی با شاخص پیشرفت واضح',
    design: {
      skin: 'thermo',
      colors: { background: '#171314', backgroundOpacity: 0.94, text: '#FAF2F2', muted: '#BA9B9D', accent: '#FF5C5C', border: '#4A2B2E', progress: '#FF5C5C' },
      shape: { ...BASE_DESIGN.shape, radius: 32, pill: true, borderWidth: 2, padding: 18 },
    },
  },
  {
    id: 'xp-surge',
    nameFa: 'موج تجربه',
    descriptionFa: 'مخصوص هدف و پیشرفت؛ عدد بزرگ غلتان با موج لایم',
    design: {
      skin: 'xp-surge',
      colors: { background: '#0D1014', backgroundOpacity: 0.95, text: '#F2F5F7', muted: '#9AA7B4', accent: '#B5F23D', border: '#2D3A24', progress: '#B5F23D' },
      shape: { ...BASE_DESIGN.shape, radius: 16, borderWidth: 1, padding: 20 },
      typography: { ...BASE_DESIGN.typography, fontWeight: 900 },
    },
    frameClass: 'skin-xp-surge',
  },
  {
    id: 'midnight',
    nameFa: 'نیمه‌شب',
    descriptionFa: 'آبی-مشکی عمیق و آرام برای استریم‌های شبانه',
    design: {
      skin: 'midnight',
      colors: { background: '#0A0F1E', backgroundOpacity: 0.94, text: '#DCE6FF', muted: '#8FA4D4', accent: '#7AA2FF', border: '#1F2B4D', progress: '#7AA2FF' },
      shape: { ...BASE_DESIGN.shape, radius: 16, borderWidth: 1, padding: 20 },
    },
  },
  {
    id: 'paper',
    nameFa: 'کاغذی روشن',
    descriptionFa: 'کاغذ روشن گرم با سایه نرم؛ عالی روی پس‌زمینه‌های روشن',
    design: {
      skin: 'paper',
      colors: { background: '#FAFAF7', backgroundOpacity: 0.98, text: '#191919', muted: '#5D5D5A', accent: '#2E6F40', border: '#E0DFD8', progress: '#2E6F40' },
      shape: { ...BASE_DESIGN.shape, radius: 10, borderWidth: 1, padding: 20 },
      animation: { ...BASE_DESIGN.animation, enter: 'fade', easing: 'ease-out' },
    },
  },
];

export function getSkinById(id: SkinId): SkinDefinition {
  return SKINS.find((s) => s.id === id) ?? SKINS[0];
}

export function applySkinToDesign(current: WidgetDesign, skinId: SkinId): WidgetDesign {
  const skin = getSkinById(skinId);
  return {
    ...BASE_DESIGN,
    ...current,
    skin: skinId,
    customized: false,
    colors: {
      ...BASE_DESIGN.colors,
      ...(skin.design.colors ?? {}),
    },
    gradient: skin.design.gradient ?? null,
    typography: {
      ...BASE_DESIGN.typography,
      ...current.typography,
      ...(skin.design.typography ?? {}),
    },
    shape: {
      ...BASE_DESIGN.shape,
      ...(skin.design.shape ?? {}),
    },
    animation: {
      ...current.animation,
      ...(skin.design.animation ?? {}),
    },
  };
}
