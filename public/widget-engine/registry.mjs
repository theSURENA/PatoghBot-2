import { welcome } from './welcome.mjs';

export const registry = new Map([welcome].map((widget) => [widget.id, widget]));
export const theme = {
  slug: 'patogh-amber',
  name: 'شیشهٔ کهربایی',
  wave: 1,
  dark: {
    bg: '#1E1424',
    surface: '#2A1E33',
    text: '#F6EFF7',
    muted: '#B9A7C2',
    accent: '#E0A040',
    secondary: '#7A5CFF',
  },
  light: {
    bg: '#F7F2F9',
    surface: '#FFFFFF',
    text: '#221825',
    muted: '#5D4B63',
    accent: '#B87E1F',
    secondary: '#7A5CFF',
  },
  fonts: { display: 'Dastkhat', body: 'Dastkhat' },
  motion: { enter: 320, hold: 2400, exit: 240, easing: 'cubic-bezier(.2,.8,.2,1)' },
  assets: [],
  screens: [],
};

const oneOf = (...choices) => [choices[0], (value) => choices.includes(value)];
const toggle = (initial) => [initial, (value) => typeof value === 'boolean'];
const color = [
  'inherit',
  (value) => value === 'inherit' || (/^#[a-f0-9]{6}$/i.test(value) && typeof value === 'string'),
];
const range = (initial, min, max, whole = true) => [
  initial,
  (value) => Number.isFinite(value) && value >= min && value <= max && (!whole || Number.isInteger(value)),
];

const base = {
  enabled: toggle(true),
  style: oneOf('clean', 'glass', 'bare', 'block', 'pill'),
  theme: oneOf('inherit', theme.slug),
  mode: oneOf('dark', 'light'),
  accent: color,
  font: oneOf('inherit', 'Vazirmatn'),
  textSize: range(28, 12, 72),
  textColor: color,
  bgColor: color,
  bgOpacity: range(0.72, 0, 1, false),
  radius: range(14, 0, 48),
  padding: range(16, 0, 48),
  shadow: oneOf('soft', 'strong', 'none'),
  numerals: oneOf('fa', 'en'),
  timeZone: [
    'Asia/Tehran',
    (value) => {
      if (typeof value !== 'string' || value.length > 60) return false;
      try {
        new Intl.DateTimeFormat('fa', { timeZone: value });
        return true;
      } catch {
        return false;
      }
    },
  ],
  anchor: oneOf('center', 'top', 'bottom', 'right', 'left'),
  offsetX: range(0, -1920, 1920),
  offsetY: range(0, -1920, 1920),
  showEmptyState: toggle(true),
  autoHideWhenEmpty: toggle(false),
  lightMode: toggle(false),
  reducedMotion: oneOf('auto', 'on', 'off'),
  animIn: oneOf('scale', 'fade', 'none'),
  animOut: oneOf('slide', 'fade', 'none'),
  animSpeed: range(1, 0.5, 2, false),
  customCss: ['', (v) => typeof v === 'string' && v.length <= 4000],
  customJs: ['', (v) => typeof v === 'string' && v.length <= 8000],
};

// Use lenient defaults when reading older settings. Reject malformed writes atomically.
export function settings(id, input = {}, strict = false) {
  const widget = registry.get(id);
  if (!widget || !input || typeof input !== 'object' || Array.isArray(input))
    throw new TypeError('تنظیمات نامعتبر است.');
  const fields = { ...base, width: range(widget.width, 150, 3840), height: range(widget.height, 100, 3840) };
  for (const [key, [initial, max]] of Object.entries(widget.fields)) {
    fields[key] = [initial, (value) => typeof value === 'string' && value.length <= max];
  }
  if (strict && Object.keys(input).some((key) => !Object.hasOwn(fields, key)))
    throw new TypeError('گزینهٔ ناشناخته در تنظیمات.');
  return Object.fromEntries(
    Object.entries(fields).map(([key, [fallback, accepts]]) => {
      if (!Object.hasOwn(input, key)) return [key, fallback];
      if (accepts(input[key])) return [key, input[key]];
      if (strict) throw new TypeError('مقدار یکی از تنظیمات معتبر نیست.');
      return [key, fallback];
    }),
  );
}
