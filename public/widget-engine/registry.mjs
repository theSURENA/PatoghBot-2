import {
  catalog,
  options,
  initialFields,
  validFields,
  initialRules,
  alerts,
  ruleFields,
} from './catalog.mjs';
import { families } from './themes.mjs';
import { welcome } from './welcome.mjs';

export const registry = new Map([welcome, ...catalog].map((widget) => [widget.id, widget]));
const countdown = registry.get('W17a');
registry.set('W17e', { ...countdown, id: 'W17e', width: 900, legacy: true });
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
  theme: oneOf('inherit', theme.slug, ...families.map((f) => f.slug)),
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
  if (id !== 'W00') {
    const schema = options(id);
    fields.options = [initialFields(schema), (value) => validFields(value, schema)];
    if (!strict && input.options) {
      const merged = initialFields(schema);
      for (const [k, spec] of Object.entries(schema)) {
        const v = input.options[k];
        if (validFields({ [k]: v }, { [k]: spec })) merged[k] = v;
      }
      input = { ...input, options: merged };
    }
  }
  if (id === 'W01' && !strict && input.rules) {
    const merged = structuredClone(initialRules);
    for (const type of Object.keys(alerts)) {
      for (const [k, spec] of Object.entries(ruleFields(type))) {
        const v = input.rules[type]?.[k];
        if (validFields({ [k]: v }, { [k]: spec })) merged[type][k] = v;
      }
    }
    input = { ...input, rules: merged };
  }
  if (id === 'W01')
    fields.rules = [
      structuredClone(initialRules),
      (value) =>
        value &&
        Object.keys(value).length === 15 &&
        Object.keys(alerts).every((k) => validFields(value[k], ruleFields(k))),
    ];
  if (id === 'scene' && !strict && Array.isArray(input.layers)) {
    // Older snapshots may predate fields added to a layer's own schema.
    input = {
      ...input,
      layers: input.layers.map((l) =>
        l &&
        registry.has(l.kind) &&
        l.kind !== 'scene' &&
        l.config &&
        typeof l.config === 'object' &&
        !Array.isArray(l.config)
          ? { ...l, config: settings(l.kind, l.config) }
          : l,
      ),
    };
  }
  if (id === 'scene')
    fields.layers = [
      [],
      (layers) =>
        Array.isArray(layers) &&
        layers.length <= 12 &&
        JSON.stringify(layers).length < 80000 &&
        layers.every((layer) => {
          if (!layer || !registry.has(layer.kind) || layer.kind === 'scene' || !layer.config) return false;
          const { kind, config, other, angle = 0, opacity = 100, ...rest } = layer;
          const geometry = {
            x: ['', 0, -3840, 3840],
            y: ['', 0, -3840, 3840],
            w: ['', 100, 20, 3840],
            h: ['', 100, 20, 3840],
            angle: ['', 0, -180, 180],
            opacity: ['', 100, 0, 100],
          };
          if (other !== undefined && !validFields(other, geometry)) return false;
          if (!validFields({ angle, opacity }, { angle: geometry.angle, opacity: geometry.opacity }))
            return false;
          if (
            !validFields(rest, {
              name: ['', '', 50],
              locked: ['', false],
              hidden: ['', false],
              x: ['', 0, -3840, 3840],
              y: ['', 0, -3840, 3840],
              w: ['', 100, 20, 3840],
              h: ['', 100, 20, 3840],
              group: ['', 0, 0, 1e13],
            })
          )
            return false;
          try {
            settings(kind, config, true);
            return true;
          } catch {
            return false;
          }
        }),
    ];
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
