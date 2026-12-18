// رجیستری و قرارداد داده نسخه ۲ (SCHEMA_VERSION = 2) با مهاجرت خودکار v1 → v2 و اعتبارسنجی فارسی

import { theme as defaultTheme, getTheme, ALL_THEMES } from './themes.mjs';
import {
  DEFAULT_DECOR,
  normalizeEdge,
  normalizeEnterAnim,
  normalizeExitAnim,
  normalizeFrame,
  normalizeGlow,
  normalizeIdleAnim,
  normalizePattern,
  normalizeTexture,
} from './decor.mjs';
import { defaultModelFor, normalizeModel } from './models.mjs';
import { clamp, isHexColor } from './format.mjs';

export const SCHEMA_VERSION = 2;

const ITEMS = [
  ['scene', 'صحنه ترکیبی', 'صحنه', 1920, 1080],
  ['W00', 'بنر متن ساده', 'عمومی', 640, 140],
  ['W01', 'آلرت‌های زنده', 'آلرت', 640, 360],
  ['W02', 'آلرت بازه‌ای دونیت', 'آلرت', 640, 360],
  ['W04', 'اعلان صوتی چت', 'چت', 520, 180],
  ['W05', 'نوار هدف دونیت', 'حمایت', 720, 140],
  ['W06', 'آخرین رویدادها', 'آلرت', 520, 360],
  ['W11', 'صفحه استراحت', 'صحنه', 1280, 720],
  ['W17', 'زمان‌سنج پخش', 'ابزار', 420, 160],
  ['W17c', 'زمان‌سنج کوچک', 'ابزار', 320, 120],
  ['W30', 'زیرنویس زنده', 'چت', 900, 160],
  ['W31', 'بوم نقاشی زنده', 'سرگرمی', 800, 600],
  ['W32', 'ویجت سفارشی', 'ابزار', 640, 360],
  ['W33', 'قاب متحرک', 'صحنه', 640, 360],
  ['W37', 'بسته مناسبتی', 'صحنه', 640, 260],
  ['W38', 'جعبه چت روی استریم', 'چت', 460, 620],
  ['W40', 'الگوساز محلی', 'ابزار', 560, 260],
  ['W41', 'قالب صفحه', 'صحنه', 1280, 720],
  ['W42', 'پخش‌کننده و کتابخانه صدا', 'سرگرمی', 460, 220],
  ['W44', 'سلامت اتصال', 'ابزار', 420, 160],
  ['W45', 'پروفایل تم', 'ابزار', 460, 200],
];

export const registry = new Map(
  ITEMS.map(([id, title, category, width, height]) => [
    id,
    { id, title, category, width, height, portrait: [Math.min(width, 420), Math.min(height, 640)] },
  ])
);

/** شیء تم پیش‌فرض (سازگار با WidgetStudioPage: theme.dark / theme.light / theme.slug / theme.name) */
export const theme = defaultTheme;
export const themes = ALL_THEMES;
export { getTheme };

export function defaultColors() {
  const d = defaultTheme.dark;
  return {
    background: d.bg,
    text: d.text,
    muted: d.muted,
    accent: d.accent,
    border: d.border,
    progress: d.progress,
    shadow: d.shadow,
    secondary: d.secondary,
    tertiary: d.tertiary,
    onAccent: d.onAccent,
    glow: d.glow,
  };
}

export function settings(kind = 'W00', overrides = {}, preserveUnknown = false) {
  const meta = registry.get(kind) || registry.get('W00');
  const defaults = {
    schemaVersion: SCHEMA_VERSION,
    theme: 'amber',
    skin: 'glass-amber',
    options: { sound: 'خاموش', volume: 0.6, filter: 'همه', label: '', target: 1000000, unit: 'تومان' },
    rules: {},
    layers: [],
    title: meta.title,
    subtitle: '',
    enabled: true,
    style: 'glass',
    mode: 'dark',
    font: 'Vazirmatn',
    accent: '#F5B544',
    textColor: '#F4F1EA',
    bgColor: '#14101C',
    textSize: 18,
    radius: 16,
    padding: 16,
    bgOpacity: 0.88,
    shadow: 'soft',
    numerals: 'fa',
    timeZone: 'Asia/Tehran',
    width: meta.width,
    height: meta.height,
    anchor: 'top-right',
    offsetX: 0,
    offsetY: 0,
    lightMode: false,
    reducedMotion: 'auto',
    animIn: 'fade',
    animOut: 'fade',
    animSpeed: 1,
    showEmptyState: true,
    autoHideWhenEmpty: false,
    customCss: '',
    customJs: '',
    customClass: '',
    // === فیلدهای نسخه ۲ ===
    colors: defaultColors(),
    backgroundGradient: { enabled: false, angle: 135, from: '#14101C', to: '#2B1B40' },
    progressGradient: { enabled: false, angle: 90, from: '#F5B544', to: '#C084FC' },
    typography: {
      weight: 700,
      lineHeight: 1.5,
      letterSpacing: 0,
      align: 'start',
      transform: 'none',
      outline: false,
      shadow: true,
      textBg: false,
      fill: null,
      glow: null,
    },
    shape: {
      borderStyle: 'solid',
      borderWidth: 1,
      corners: null,
      clip: 0,
      hardShadow: null,
    },
    frame: {
      style: 'none',
      color: null,
      thickness: 2,
      inset: 0,
      corners: false,
      animated: false,
    },
    texture: {
      style: 'none',
      opacity: 0.14,
      scale: 1,
      color: null,
      animated: false,
      speed: 1,
      amount: 0,
    },
    layout: {
      model: defaultModelFor(meta.id),
      density: 'normal',
      flip: false,
      mediaPosition: 'start',
      mediaSize: 1,
    },
    animation: {
      enter: 'fade',
      exit: 'fade',
      idle: 'none',
      speed: 1,
    },
    sound: {
      pack: 'patogh',
      enabled: true,
      volume: 0.6,
    },
    decor: { ...DEFAULT_DECOR },
  };

  if (!overrides || typeof overrides !== 'object') return defaults;
  return migrateConfig({ ...defaults, ...overrides, ...(preserveUnknown ? overrides : {}) }, meta.id, defaults);
}

/** مهاجرت امن نسخه ۱ → نسخه ۲ با حفظ فیلدهای ناشناخته */
export function migrateConfig(raw = {}, kind = 'W00', base = null) {
  const defaults = base || settings(kind);
  const src = raw && typeof raw === 'object' ? raw : {};
  const colors = {
    ...defaults.colors,
    ...(src.colors || {}),
  };
  if (src.bgColor && src.bgColor !== 'inherit' && isHexColor(src.bgColor) && !src.colors?.background) {
    colors.background = src.bgColor;
  }
  if (src.textColor && src.textColor !== 'inherit' && isHexColor(src.textColor) && !src.colors?.text) {
    colors.text = src.textColor;
  }
  if (src.accent && src.accent !== 'inherit' && isHexColor(src.accent) && !src.colors?.accent) {
    colors.accent = src.accent;
    colors.progress = src.colors?.progress || src.accent;
    colors.glow = src.colors?.glow || src.accent;
  }

  const animIn = normalizeEnterAnim(src.animation?.enter ?? src.animIn ?? defaults.animIn);
  const animOut = normalizeExitAnim(src.animation?.exit ?? src.animOut ?? defaults.animOut);
  const idle = normalizeIdleAnim(src.animation?.idle ?? defaults.animation.idle);
  const animSpeed = clamp(src.animation?.speed ?? src.animSpeed ?? 1, 0.25, 3);

  const frame = {
    ...defaults.frame,
    ...(src.frame || {}),
    style: normalizeFrame(src.frame?.style ?? src.decor?.frame ?? 'none'),
    thickness: clamp(src.frame?.thickness ?? 2, 1, 8),
    inset: clamp(src.frame?.inset ?? 0, 0, 24),
  };

  const texture = {
    ...defaults.texture,
    ...(src.texture || {}),
    style: normalizeTexture(src.texture?.style ?? src.decor?.texture ?? 'none'),
    opacity: clamp(src.texture?.opacity ?? 0.14, 0, 1),
    scale: clamp(src.texture?.scale ?? 1, 0.5, 3),
    speed: clamp(src.texture?.speed ?? 1, 0.2, 3),
    amount: Math.round(clamp(src.texture?.amount ?? 0, 0, 6)),
  };

  const layout = {
    ...defaults.layout,
    ...(src.layout || {}),
    model: normalizeModel(kind, src.layout?.model),
    mediaSize: clamp(src.layout?.mediaSize ?? 1, 0.6, 2),
  };

  const shape = {
    ...defaults.shape,
    ...(src.shape || {}),
    borderWidth: clamp(src.shape?.borderWidth ?? 1, 0, 8),
    clip: clamp(src.shape?.clip ?? 0, 0, 48),
  };

  const decor = {
    ...defaults.decor,
    ...(src.decor || {}),
    pattern: normalizePattern(src.decor?.pattern ?? 'none'),
    edge: normalizeEdge(src.decor?.edge ?? 'none'),
    glow: normalizeGlow(src.decor?.glow ?? 'soft'),
  };

  return {
    ...defaults,
    ...src,
    schemaVersion: SCHEMA_VERSION,
    options: { ...defaults.options, ...(src.options || {}) },
    rules: { ...defaults.rules, ...(src.rules || {}) },
    colors,
    backgroundGradient: { ...defaults.backgroundGradient, ...(src.backgroundGradient || {}) },
    progressGradient: { ...defaults.progressGradient, ...(src.progressGradient || {}) },
    typography: { ...defaults.typography, ...(src.typography || {}) },
    shape,
    frame,
    texture,
    layout,
    animation: { enter: animIn, exit: animOut, idle, speed: animSpeed },
    animIn,
    animOut,
    animSpeed,
    sound: { ...defaults.sound, ...(src.sound || {}) },
    decor,
  };
}

/** اعتبارسنجی JSON واردشده (پشتیبانی از v1 و v2 با خطاهای فارسی) */
export function validateConfig(raw) {
  const errors = [];
  if (!raw || typeof raw !== 'object') {
    return { ok: false, errors: ['ساختار فایل معتبر نیست.'] };
  }
  const colorKeys = ['background', 'text', 'muted', 'accent', 'border', 'progress', 'shadow', 'secondary', 'tertiary', 'onAccent', 'glow'];
  if (raw.colors && typeof raw.colors === 'object') {
    for (const k of colorKeys) {
      const val = raw.colors[k];
      if (val != null && val !== '' && val !== 'inherit' && !isHexColor(val)) {
        errors.push(`رنگ ${k} نامعتبر است (نمونه معتبر: #F5B544).`);
      }
    }
  }
  if (raw.frame?.thickness != null && (raw.frame.thickness < 1 || raw.frame.thickness > 8)) {
    errors.push('ضخامت قاب باید بین ۱ تا ۸ باشد.');
  }
  if (raw.frame?.inset != null && (raw.frame.inset < 0 || raw.frame.inset > 24)) {
    errors.push('فاصله قاب از لبه باید بین ۰ تا ۲۴ پیکسل باشد.');
  }
  if (raw.texture?.opacity != null && (raw.texture.opacity < 0 || raw.texture.opacity > 1)) {
    errors.push('شفافیت بافت باید بین ۰ تا ۱ باشد.');
  }
  if (raw.texture?.amount != null && (raw.texture.amount < 0 || raw.texture.amount > 6)) {
    errors.push('تعداد ذرات باید بین ۰ تا ۶ باشد.');
  }
  if (raw.shape?.clip != null && (raw.shape.clip < 0 || raw.shape.clip > 48)) {
    errors.push('برش گوشه باید بین ۰ تا ۴۸ پیکسل باشد.');
  }
  if (raw.layout?.mediaSize != null && (raw.layout.mediaSize < 0.6 || raw.layout.mediaSize > 2)) {
    errors.push('اندازه رسانه باید بین ۰٫۶ تا ۲ باشد.');
  }
  return { ok: errors.length === 0, errors };
}
