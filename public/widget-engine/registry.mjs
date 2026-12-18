// Preview-safe widget engine registry (original public/widget-engine/ was absent in the imported repo).
export const theme = {
  id: 'amber',
  slug: 'amber',
  label: 'کهربایی پاتوق',
  name: 'کهربایی پاتوق',
  accent: '#f5b544',
  text: '#f5f2fa',
  bg: '#161224',
  dark: {
    accent: '#f5b544',
    text: '#f5f2fa',
    bg: '#161224',
  },
  light: {
    accent: '#c97e0a',
    text: '#171222',
    bg: '#ffffff',
  },
};

const DEFAULT_WIDGETS = [
  {
    id: 'W00',
    title: 'هشدار رویدادها',
    category: 'اعلان',
    width: 640,
    height: 360,
    portrait: [420, 640],
  },
  {
    id: 'W05',
    title: 'نوار هدف حمایت',
    category: 'حمایت مالی',
    width: 680,
    height: 160,
    portrait: [420, 220],
  },
  {
    id: 'W17c',
    title: 'ساعت و تاریخ شمسی',
    category: 'اطلاعات',
    width: 360,
    height: 120,
    portrait: [320, 140],
  },
  {
    id: 'W45',
    title: 'تم سراسری حساب',
    category: 'تنظیمات',
    width: 640,
    height: 360,
    portrait: [420, 640],
  },
  {
    id: 'scene',
    title: 'صحنه‌ی ترکیبی',
    category: 'صحنه',
    width: 1920,
    height: 1080,
    portrait: [1080, 1920],
  },
];

export const registry = new Map(DEFAULT_WIDGETS.map((w) => [w.id, w]));

export function settings(kind, patch = {}) {
  const widget = registry.get(kind) || registry.get('W00');
  return {
    theme: 'inherit',
    options: {},
    rules: {},
    layers: [],
    title: widget?.title || '',
    subtitle: '',
    enabled: false,
    style: 'glass',
    mode: 'dark',
    font: 'inherit',
    accent: 'inherit',
    textColor: 'inherit',
    bgColor: 'inherit',
    textSize: 16,
    radius: 16,
    padding: 16,
    bgOpacity: 0.72,
    shadow: 'soft',
    numerals: 'fa',
    timeZone: 'Asia/Tehran',
    width: widget?.width || 640,
    height: widget?.height || 360,
    anchor: 'center',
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
    ...(patch && typeof patch === 'object' ? patch : {}),
  };
}
