import {DEFAULT_CANVAS_PLACEMENT, validCanvasPlacement} from './geometry.mjs';
import {FONT_IDS} from './fonts.mjs';
import {isHexColor} from './format.mjs';
export const SCHEMA_VERSION = 2;
// Only known properties and hex colors can reach CSS/SVG. Old two-stop
// documents remain valid; an optional third stop is strictly validated.
const gradientKeys = ['enabled','angle','from','middle','to','fromOpacity','middleOpacity','toOpacity'];
const opacityKeys=['fromOpacity','middleOpacity','toOpacity'];
export function validGradient(v) {
  return !!v && typeof v==='object' && !Array.isArray(v) &&
    Object.keys(v).every(k=>gradientKeys.includes(k)) && typeof v.enabled==='boolean' &&
    Number.isInteger(v.angle) && v.angle>=-360 && v.angle<=360 &&
    isHexColor(v.from) && isHexColor(v.to) && (v.middle==null || isHexColor(v.middle)) &&
    opacityKeys.every(k=>!(k in v)||(Number.isInteger(v[k])&&v[k]>=0&&v[k]<=100));
}
export function gradientStops(v) {
  return ['from','middle','to'].filter(k=>v[k]).map(k=>({color:v[k],opacity:v[k+'Opacity']??100}));
}
export const gradientStopCss=({color,opacity})=>opacity===100?color:color+Math.round(opacity*255/100).toString(16).padStart(2,'0');
export const gradientHasAlpha=v=>!!v?.enabled&&validGradient(v)&&gradientStops(v).some(s=>s.opacity<100);
export function gradientCss(v) {
  return v?.enabled && validGradient(v) ? 'linear-gradient('+v.angle+'deg,'+
    gradientStops(v).map(gradientStopCss).join(',')+')' : '';
}
export const defaultColors = () => ({
  background:'#14101C', text:'#F4F1EA', muted:'#B6AEC4', accent:'#F5B544', border:'#3D314F',
  progress:'#F5B544', shadow:'#000000', secondary:'#C084FC', tertiary:'#FFE099', onAccent:'#1F1304', glow:'#F5B544'
});
const liquidDefault=()=>({enabled:false,opacity:90,edge:55,blur:6,sheen:false});
const validLiquid=v=>!!v&&typeof v.enabled==='boolean'&&typeof v.sheen==='boolean'&&
  [v.opacity,v.edge,v.blur].every(Number.isInteger)&&v.opacity>=84&&v.opacity<=100&&v.edge>=0&&v.edge<=100&&v.blur>=0&&v.blur<=8;
function designDefaults() {
  return {
    skin:'glass-amber', customClass:'',
    colors: defaultColors(),
    backgroundGradient: { enabled: false, angle: 135, from: '#14101C', to: '#2B1B40' },
    progressGradient: { enabled: false, angle: 90, from: '#F5B544', to: '#C084FC' },
    typography: {
      weight: 700,
      lineHeight: 1.5,
      letterSpacing: 0,
      align: 'start',
      faAlign: 'default',
      enAlign: 'default',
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
      model: '',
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

    decor:{pattern:'none', edge:'none', glow:'none', rail:'none', railEdge:'start', backdropBlur:0,liquidGlass:liquidDefault()}
  };
}
function simple(value,depth=0,limit=24) {
  if(value===null || typeof value==='boolean') return true;
  if(typeof value==='number') return Number.isFinite(value) && Math.abs(value)<=10000;
  if(typeof value==='string') return value.length<=100 && !/[<>{};\\]|url\s*\(/i.test(value);
  return depth<3 && typeof value==='object' && Object.keys(value).length<=limit &&
    Object.entries(value).every(([k,v])=>/^[a-zA-Z0-9_-]{1,40}$/.test(k) && !['__proto__','constructor','prototype'].includes(k) && simple(v,depth+1));
}
const styleId = v=>typeof v==='string' && /^[a-zA-Z0-9_-]{1,70}$/.test(v);
export function migrateConfig(input,kind='W00'){return settings(kind,input)}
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
  theme: ['inherit', styleId],
  mode: oneOf('dark', 'light'),
  accent: color,
  font: oneOf(...FONT_IDS),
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
  animIn: ['scale', styleId],
  animOut: ['slide', styleId],
  animSpeed: range(1, 0.5, 2.5, false),
  customCss: ['', (v) => typeof v === 'string' && v.length <= 4000],
  customJs: ['', (v) => typeof v === 'string' && v.length <= 8000],
};

export function resolveLayer(layer, source) {
  if (!source) return layer;
  const config = settings(layer.kind, source);
  if (layer.preset) {
    for (const key of ['theme','skin','mode','style','font','textColor','textSize','bgColor','bgOpacity',
      'radius','padding','shadow','accent','colors','frame','texture','decor','layout',
      'backgroundGradient','progressGradient','typography','shape']) config[key]=layer.config[key];
  }
  return {...layer, config};
}

export function settings(id, input = {}, strict = false) {
  const widget = registry.get(id);
  if (!widget || !input || typeof input !== 'object' || Array.isArray(input))
    throw new TypeError('تنظیمات نامعتبر است.');
  const fields = { ...base, width: range(widget.width, 150, 3840), height: range(widget.height, 100, 3840) };
  if(id==='W46'){fields.showEmptyState=toggle(false);fields.autoHideWhenEmpty=toggle(true);}
  fields.schemaVersion = [2,v=>v===2];
  // Versioned, additive placement. Old source links ignore this setting;
  // older config versions can omit it and receive the centered FHD default.
  fields.canvasPlacement = [{...DEFAULT_CANVAS_PLACEMENT}, validCanvasPlacement];
  for (const [key, initial] of Object.entries(designDefaults())) {
    if (key==='animation') Object.assign(initial,{enter:input.animIn||'scale',exit:input.animOut||'slide', speed:input.animSpeed||1});
    fields[key]=[initial, v=> typeof initial==='string'
      ? typeof v==='string' && v.length<=100 && /^[a-zA-Z0-9_ -]*$/.test(v)
      : !!v && typeof v==='object' && !Array.isArray(v) && simple(v,0,key==='layout'?36:24) && JSON.stringify(v).length<3200];
    if(!strict && input[key] && typeof initial==='object' && typeof input[key]==='object') {
      input={...input,[key]:{...initial,...input[key]}};
    }
    if(key.endsWith('Gradient'))fields[key]=[initial,validGradient];
    if(key==='typography'){
      const accepts=fields[key][1];fields[key][1]=v=>accepts(v)&&(v.fill==null||validGradient(v.fill));
      if(!strict&&input.typography) {
        const clean={...input.typography};
        if(!['start','end','left','right','center'].includes(clean.align))clean.align='start';
        for(const name of ['faAlign','enAlign'])if(!['default','left','right','center'].includes(clean[name]))clean[name]='default';
        input={...input,typography:clean};
      }
      if(!strict&&input.typography?.fill!=null&&!validGradient(input.typography.fill))
        input={...input,typography:{...input.typography,fill:null}};
    }
  }
  if(!strict&&input.decor&&!validLiquid(input.decor.liquidGlass))
    input={...input,decor:{...input.decor,liquidGlass:liquidDefault()}};
  if(!strict&&input.layout){
    const clean={...input.layout};
    if(clean.showTitle!==undefined&&typeof clean.showTitle!=='boolean')delete clean.showTitle;
    if(clean.direction!==undefined&&!['auto','ltr','rtl'].includes(clean.direction))delete clean.direction;
    if(clean.badgeMode!==undefined&&!['text','icon','both'].includes(clean.badgeMode))delete clean.badgeMode;
    if(clean.showGuestStreamer!==undefined&&typeof clean.showGuestStreamer!=='boolean')delete clean.showGuestStreamer;
    if(clean.showTopChatter!==undefined&&typeof clean.showTopChatter!=='boolean')delete clean.showTopChatter;
    input={...input,layout:clean};
  }
  if(strict && !validateConfig(input).ok) throw new TypeError('تنظیمات ظاهر معتبر نیست.');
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
          const { kind, config, other, preset = false, angle = 0, opacity = 100, ...rest } = layer;
          if (typeof preset !== 'boolean') return false;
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

export function validateConfig(raw) {
  const errors = [];
  if (!raw || typeof raw !== 'object') {
    return { ok: false, errors: ['ساختار فایل معتبر نیست.'] };
  }
  if (['backgroundGradient','progressGradient'].some(k=>raw[k]!==undefined&&!validGradient(raw[k])) ||
      (raw.typography?.fill!=null&&!validGradient(raw.typography.fill))) errors.push('گرادیان باید دو یا سه رنگ HEX، زاویه و شفافیت معتبر داشته باشد.');
  const colorKeys = ['background', 'text', 'muted', 'accent', 'border', 'progress', 'shadow', 'secondary', 'tertiary', 'onAccent', 'glow'];
  if (raw.colors && typeof raw.colors === 'object') {
    for (const k of colorKeys) {
      const val = raw.colors[k];
      if (val != null && val !== '' && val !== 'inherit' && !isHexColor(val) && !(k==='border' && /^rgba?\([0-9., ]+\)$/.test(val))) {
        errors.push(`رنگ ${k} نامعتبر است (نمونه معتبر: #F5B544).`);
      }
    }
  }
  const glass=raw.decor?.liquidGlass;
  if(glass!==undefined&&!validLiquid(glass))
    errors.push('تنظیمات شیشهٔ مایع معتبر نیست.');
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
  if (raw.layout?.artwork !== undefined && (typeof raw.layout.artwork !== 'string' ||
      !/^(?:none|image:[a-f0-9]{32})?$/.test(raw.layout.artwork)))
    errors.push('شناسهٔ تصویر نادرست است.');
  if(raw.typography?.align!==undefined&&!['start','end','left','right','center'].includes(raw.typography.align))errors.push('چینش متن معتبر نیست.');
  for(const key of ['faAlign','enAlign'])if(raw.typography?.[key]!==undefined&&!['default','left','right','center'].includes(raw.typography[key]))errors.push('چینش زبان معتبر نیست.');
  if(raw.layout?.showTitle!==undefined&&typeof raw.layout.showTitle!=='boolean')errors.push('نمایش عنوان معتبر نیست.');
  if(raw.layout?.direction!==undefined&&!['auto','ltr','rtl'].includes(raw.layout.direction))errors.push('جهت متن معتبر نیست.');
  if(raw.layout?.badgeMode!==undefined&&!['text','icon','both'].includes(raw.layout.badgeMode))errors.push('شیوهٔ نمایش نشان معتبر نیست.');
  if(raw.layout?.showGuestStreamer!==undefined&&typeof raw.layout.showGuestStreamer!=='boolean')errors.push('تنظیم نشان استریمر مهمان معتبر نیست.');
  if(raw.layout?.showTopChatter!==undefined&&typeof raw.layout.showTopChatter!=='boolean')errors.push('تنظیم نشان تاپ چتر معتبر نیست.');
  if (raw.layout?.mediaSize != null && (raw.layout.mediaSize < 0.6 || raw.layout.mediaSize > 2)) {
    errors.push('اندازه رسانه باید بین ۰٫۶ تا ۲ باشد.');
  }
  return { ok: errors.length === 0, errors };
}
