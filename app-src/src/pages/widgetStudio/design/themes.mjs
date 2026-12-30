// Existing identifiers are retained for saved sources. Curated choices are resolved by collectionFor.

import { hexToRgba } from '../../../../../public/widget-engine/format.mjs';
import { getFontDef, fontWeight } from '../../../../../public/widget-engine/fonts.mjs';

function makePalette(bg, text, muted, accent, secondary, tertiary, border, glow, onAccent = '#0B0D10', shadow = '#000000') {
  return {
    bg,
    background: bg,
    text,
    muted,
    accent,
    secondary,
    tertiary,
    border,
    progress: accent,
    glow,
    onAccent,
    shadow,
  };
}

function makeLightPalette(accent, secondary, tertiary, bg = '#F7F4EE', text = '#17151C') {
  return makePalette(bg, text, '#5C5566', accent, secondary, tertiary, hexToRgba(text, 0.16), accent, '#FFFFFF', '#18141E');
}

/** تم پیش‌فرض پاتوق (کهربایی روی آلویی) — همیشه به شکل شیء صادر می‌شود تا سازگاری WidgetStudioPage حفظ شود */
export const theme = {
  id: 'amber',
  slug: 'amber',
  name: 'کهربایی پاتوق',
  nameFa: 'کهربایی پاتوق',
  descriptionFa: 'هویت اصلی اتاق کنترل پاتوق‌بات با کهربایی گرم روی آلویی تیره',
  family: 'glass',
  skin: 'glass-amber',
  soundPack: 'patogh',
  tags: ['پاتوق', 'کهربایی', 'شیشه‌ای', 'اصلی'],
  dark: makePalette('#14101C', '#F4F1EA', '#B6AEC4', '#F5B544', '#C084FC', '#FFE099', '#3D314F', '#F5B544', '#1F1304'),
  light: makeLightPalette('#C88412', '#7C3AED', '#F5B544', '#FBF7F0', '#1B1424'),
  accent: '#F5B544',
  bgColor: '#14101C',
  textColor: '#F4F1EA',
  preview: { bg: '#14101C', surface: '#1E172A', accent: '#F5B544', text: '#F4F1EA', secondary: '#C084FC' },
  decor: { pattern: 'grain', edge: 'none', rail: 'gradient', railEdge: 'start', glow: 'soft', backdropBlur: 14, frame: 'none', texture: 'grain', textureOpacity: 0.1 },
  design: {
    style: 'glass',
    font: 'Vazirmatn',
    radius: 18,
    padding: 16,
    bgOpacity: 0.88,
    frame: { style: 'none', color: null, thickness: 1, inset: 0, corners: false, animated: false },
    texture: { style: 'grain', opacity: 0.1, scale: 1, color: null, animated: false, speed: 1, amount: 0 },
    shape: { borderStyle: 'solid', borderWidth: 1, corners: null, clip: 0, hardShadow: null },
    animation: { enter: 'slide-up', exit: 'fade', idle: 'none', speed: 1 },
  },
  models: { W01: 'banner', W05: 'bar', W06: 'list', W38: 'bubbles', W42: 'card' },
};

/** ۱۲ تم مرجع (§۵.۲ مگاپرامپت) + ۹ تم تکمیلی = ۲۱ تم متمایز و مدرن */
// New opt-in editions. Existing sources keep their previous theme and dimensions.
export const EDITIONS = [
  ['moon','مهتاب','ماه و کوهستان با ستاره‌های چشمک‌زن','#181737','#faf6ff','#c6b5ff','#74dff9','slide-up',24],
  ['tide','دریا','موج‌های لایه‌لایه و آفتاب مرجانی','#f6ecd1','#132d3d','#096381','#ffb35b','unfold',12],
  ['rpm','شتاب','سرعت‌سنج مسابقه با عقربهٔ متحرک','#111421','#ffffff','#ff7349','#ffcf4c','slide-left',2],
  ['tape','کاست','نوار آنالوگ و قرقرهٔ متحرک','#301d42','#fff2da','#ff9aa1','#ffcb6b','tilt',18],
  ['ruby','انار','دانه‌های درخشان و ترنج ایرانی','#350f24','#fff5dc','#ffdc8a','#ff6883','zoom',30],
  ['camp','کمپ','چادر و آتش در دل جنگل','#102e30','#fffae7','#ffcf88','#6aebbb','fade',20],
  ['orbit', 'مدار', 'حلقهٔ شناور', '#0C1F22', '#ECFFFA', '#78F9D7', '#42B9FF', 'zoom', 46],
  ['pixel', 'آرکید', 'بلوک‌های پیکسلی', '#231547', '#FFF6E6', '#FFE561', '#FF7798', 'pop', 0],
  ['paper', 'کاغذ', 'یادداشت دست‌نویس', '#FFF1D5', '#342324', '#CA492F', '#E9AD39', 'tilt', 3],
  ['vector', 'رادار', 'قاب زاویه‌دار', '#101C29', '#EDFAFF', '#48D5FF', '#87A4FF', 'slide-left', 0],
  ['bloom', 'شکوفه', 'گلبرگ‌های دولایه', '#471C40', '#FFF3FC', '#FF95C8', '#FFC88C', 'drop', 24],
  ['line', 'خط', 'تایپ بدون قاب', '#14171A', '#FFFFFF', '#F6F8FA', '#D8FFF2', 'fade', 0],
  ['ticket', 'بلیط', 'ته‌بلیت با خط پرفراژ', '#FFDB77', '#271C18', '#912D15', '#773D19', 'slide-up', 8],
  ['tile', 'کاشی', 'قاب هندسی و شمسه', '#0B3746', '#FCF5DF', '#F6CB76', '#5DDECA', 'unfold', 12],
  ['broadcast', 'گزارش', 'تیتر خبری و نوار زیرنویس', '#111929', '#F6F8FF', '#FF604C', '#FFE8B6', 'slide-right', 2],
  ['spectrum', 'طیف', 'موج نور و خط رنگی', '#170F32', '#FFF9FE', '#EC8BFF', '#55F4FF', 'scale', 20],
  ['console', 'ترمینال', 'متن خط فرمان و شبکه', '#061B17', '#B4FFCA', '#62F89C', '#E6FF8B', 'slide-down', 3],
  ['folio', 'گالری', 'قاب روشن و نشان مُهر', '#F9F8F3', '#252238', '#4940AB', '#D2C5F8', 'flip', 4],
].map(([id,nameFa,descriptionFa,bg,text,accent,secondary,enter,radius]) => ({
  id:'studio-'+id, nameFa, descriptionFa, family:'studio', tags:['استودیو'],
  dark: makePalette(bg,text,text,accent,secondary,secondary,accent,accent,bg),
  preview:{bg,text,accent,secondary,surface:bg},
  design: {
    style:id==='line'?'bare':'clean', font:['vector','console','folio'].includes(id)?'Vazirmatn':'inherit',
    radius,padding:12,bgOpacity:id==='orbit'?.86:.97,
    frame:{...theme.design.frame}, texture:{...theme.design.texture,style:'none',opacity:0},
    shape:{...theme.design.shape,borderWidth:id==='pixel'?3:1},
    animation:{enter,exit:'fade',idle:'none',speed:1},
    progressGradient:{enabled:['moon','tide','rpm','ruby','camp','tape','bloom','vector','spectrum'].includes(id),from:accent,to:secondary,angle:100},
  }
}));

export const ALL_THEMES = [
  ...EDITIONS,
  {
    id: 'tactical-sand', slug: 'tactical-sand', name: 'تاکتیکال میدان', nameFa: 'تاکتیکال میدان',
    descriptionFa: 'اورلی نظامی و FPS با براکت‌های HUD، بافت گرین و هافتون خاکی',
    family: 'tactical', skin: 'tac-field', soundPack: 'tactical',
    tags: ['تاکتیکال', 'FPS', 'نظامی', 'نارنجی', 'HUD'],
    dark: makePalette('#1C1812', '#F2E7D5', '#B9AC96', '#F08A2E', '#6E7A52', '#3A3127', '#55483A', '#F08A2E', '#140F08'),
    light: makeLightPalette('#D26912', '#525E3B', '#B09D82', '#EFE8DC', '#1E1912'),
    accent: '#F08A2E', bgColor: '#1C1812', textColor: '#F2E7D5',
    preview: { bg: '#1C1812', surface: '#282219', accent: '#F08A2E', text: '#F2E7D5', secondary: '#6E7A52' },
    decor: { pattern: 'halftone', edge: 'cut', rail: 'solid', railEdge: 'start', glow: 'soft', backdropBlur: 6, frame: 'hud', texture: 'grain', textureOpacity: 0.14 },
    design: {
      style: 'block', font: 'Vazirmatn', radius: 4, padding: 14, bgOpacity: 0.92,
      frame: { style: 'hud', color: '#F08A2E', thickness: 2, inset: 4, corners: true, animated: false },
      texture: { style: 'grain', opacity: 0.14, scale: 1.1, color: '#D8C7AB', animated: false, speed: 1, amount: 0 },
      shape: { borderStyle: 'solid', borderWidth: 1, corners: null, clip: 12, hardShadow: { color: '#00000099', x: 3, y: 3, blur: 0 } },
      animation: { enter: 'slide-right', exit: 'wipe', idle: 'scan', speed: 1.1 },
    },
    models: { W01: 'hud-side', W02: 'hud-side', W05: 'segmented', W06: 'timeline', W38: 'hud-lines', W42: 'mini' },
  },
  {
    id: 'voxel-block', slug: 'voxel-block', name: 'ووکسل', nameFa: 'ووکسل',
    descriptionFa: 'جهان بلوکی و پیکسلی با سایه سخت، لبه پله‌ای و آجر سبز',
    family: 'pixel-voxel', skin: 'voxel-grass', soundPack: 'voxel',
    tags: ['ووکسل', 'ماینکرفت', 'پیکسل', 'سبز', 'گیمینگ'],
    dark: makePalette('#1E2A22', '#FFFFFF', '#B7DEC2', '#6CC24A', '#62B4FF', '#FFD24A', '#2B2B2B', '#6CC24A', '#101B12'),
    light: makeLightPalette('#429427', '#257FD6', '#D49E11', '#EBF3E8', '#1A241D'),
    accent: '#6CC24A', bgColor: '#1E2A22', textColor: '#FFFFFF',
    preview: { bg: '#1E2A22', surface: '#2B3A2E', accent: '#6CC24A', text: '#FFFFFF', secondary: '#62B4FF' },
    decor: { pattern: 'bricks', edge: 'pixel', rail: 'solid', railEdge: 'top', glow: 'drop', backdropBlur: 0, frame: 'pixel', texture: 'bricks', textureOpacity: 0.14 },
    design: {
      style: 'block', font: 'Vazirmatn', radius: 0, padding: 14, bgOpacity: 0.96,
      frame: { style: 'pixel', color: '#6CC24A', thickness: 3, inset: 0, corners: true, animated: false },
      texture: { style: 'bricks', opacity: 0.14, scale: 1, color: '#6CC24A', animated: false, speed: 1, amount: 0 },
      shape: { borderStyle: 'solid', borderWidth: 3, corners: null, clip: 0, hardShadow: { color: '#000000BB', x: 0, y: 5, blur: 0 } },
      animation: { enter: 'pixel-in', exit: 'shrink', idle: 'pulse', speed: 1 },
    },
    models: { W01: 'card', W05: 'blocks', W06: 'cards', W38: 'cards', W42: 'cassette', W17: 'flip' },
  },
  {
    id: 'sumi-ink', slug: 'sumi-ink', name: 'جوهر و باد', nameFa: 'جوهر و باد',
    descriptionFa: 'کاغذ کرم و جوهر قرمز ژاپنی با ضربه قلم‌مو و گلبرگ‌های شناور',
    family: 'ink', skin: 'ink-scroll', soundPack: 'ink',
    tags: ['جوهر', 'ژاپنی', 'روشن', 'هنری', 'گلبرگ'],
    dark: makePalette('#231F1C', '#F2EADE', '#BDB2A1', '#D94B38', '#8F968A', '#4A433B', '#544B41', '#D94B38', '#FFFFFF'),
    light: makeLightPalette('#C93D2C', '#7C8179', '#B9BDB5', '#EFE7D6', '#1B1A17'),
    accent: '#C93D2C', bgColor: '#EFE7D6', textColor: '#1B1A17',
    preview: { bg: '#EFE7D6', surface: '#F6F0E3', accent: '#C93D2C', text: '#1B1A17', secondary: '#7C8179' },
    decor: { pattern: 'speckle', edge: 'brush', rail: 'solid', railEdge: 'start', glow: 'none', backdropBlur: 0, frame: 'brush', texture: 'petals', textureOpacity: 0.2 },
    design: {
      style: 'clean', mode: 'light', font: 'Vazirmatn', radius: 6, padding: 18, bgOpacity: 0.96,
      frame: { style: 'brush', color: '#C93D2C', thickness: 2, inset: 4, corners: false, animated: false },
      texture: { style: 'petals', opacity: 0.22, scale: 1, color: '#C93D2C', animated: true, speed: 0.7, amount: 4 },
      shape: { borderStyle: 'solid', borderWidth: 1, corners: null, clip: 0, hardShadow: { color: '#1B1A1728', x: 4, y: 4, blur: 0 } },
      animation: { enter: 'ink-reveal', exit: 'fade', idle: 'drift', speed: 0.9 },
    },
    models: { W01: 'card', W05: 'bar', W06: 'timeline', W38: 'list', W42: 'vinyl' },
  },
  {
    id: 'star-dream', slug: 'star-dream', name: 'رویای ستاره', nameFa: 'رویای ستاره',
    descriptionFa: 'آسمان شب سرمه‌ای با ستاره‌های چشمک‌زن، ابر نرم و هاله آبی‌یاسی',
    family: 'pastel', skin: 'dream-night', soundPack: 'dream',
    tags: ['ستاره', 'آسمان', 'پاستل', 'رویایی', 'آرام'],
    dark: makePalette('#171B3D', '#F6F1FF', '#B7B2DA', '#8FB1FF', '#E7B7E8', '#4B3A8A', '#3B3466', '#8FB1FF', '#12152F'),
    light: makeLightPalette('#4B6FE0', '#A855C7', '#8FB1FF', '#F3F2FF', '#1D1D3B'),
    accent: '#8FB1FF', bgColor: '#171B3D', textColor: '#F6F1FF',
    preview: { bg: '#171B3D', surface: '#222752', accent: '#8FB1FF', text: '#F6F1FF', secondary: '#E7B7E8' },
    decor: { pattern: 'clouds', edge: 'pill', rail: 'gradient', railEdge: 'top', glow: 'aura', backdropBlur: 16, frame: 'ornament', texture: 'stars', textureOpacity: 0.3 },
    design: {
      style: 'glass', font: 'Vazirmatn', radius: 22, padding: 18, bgOpacity: 0.84,
      frame: { style: 'ornament', color: '#E7B7E8', thickness: 1, inset: 4, corners: true, animated: true },
      texture: { style: 'stars', opacity: 0.3, scale: 1, color: '#F6F1FF', animated: true, speed: 0.8, amount: 5 },
      shape: { borderStyle: 'solid', borderWidth: 1, corners: null, clip: 0, hardShadow: null },
      animation: { enter: 'blur-in', exit: 'blur-out', idle: 'twinkle', speed: 0.85 },
    },
    models: { W01: 'badge', W05: 'ring', W06: 'list', W38: 'cloud', W42: 'vinyl' },
  },
  {
    id: 'synthwave-sunset', slug: 'synthwave-sunset', name: 'سینت‌ویو غروب', nameFa: 'سینت‌ویو غروب',
    descriptionFa: 'دهه ۸۰ با نئون سرخابی و فیروزه‌ای، اسکن‌لاین و گرادیان غروب',
    family: 'synthwave', skin: 'synth-sunset', soundPack: 'synthwave',
    tags: ['سینت‌ویو', 'نئون', 'رترو', 'سرخابی', '۸۰'],
    dark: makePalette('#120A24', '#FFF5FB', '#D7B7E8', '#FF2FD0', '#1EE3FF', '#FF9A3C', '#7A2CFF', '#FF2FD0', '#160417'),
    light: makeLightPalette('#D116AA', '#008BA3', '#E87312', '#FFF2FA', '#1B0D2D'),
    accent: '#FF2FD0', bgColor: '#120A24', textColor: '#FFF5FB',
    preview: { bg: '#120A24', surface: '#22103D', accent: '#FF2FD0', text: '#FFF5FB', secondary: '#1EE3FF' },
    decor: { pattern: 'scanlines', edge: 'cut', rail: 'gradient', railEdge: 'bottom', glow: 'neon', backdropBlur: 8, frame: 'neon', texture: 'scanlines', textureOpacity: 0.2 },
    design: {
      style: 'glass', font: 'Vazirmatn', radius: 10, padding: 16, bgOpacity: 0.9,
      backgroundGradient: { enabled: true, angle: 165, from: '#190A30', to: '#431454' },
      progressGradient: { enabled: true, angle: 90, from: '#FF2FD0', to: '#1EE3FF' },
      frame: { style: 'neon', color: '#FF2FD0', thickness: 2, inset: 2, corners: true, animated: true },
      texture: { style: 'scanlines', opacity: 0.22, scale: 1, color: '#1EE3FF', animated: true, speed: 1.2, amount: 0 },
      shape: { borderStyle: 'solid', borderWidth: 2, corners: null, clip: 8, hardShadow: null },
      animation: { enter: 'glitch', exit: 'wipe', idle: 'scan', speed: 1.15 },
    },
    models: { W01: 'center-big', W05: 'top-banner', W06: 'cards', W38: 'terminal', W42: 'neon' },
  },
  {
    id: 'cyber-owl', slug: 'cyber-owl', name: 'جغد سایبری', nameFa: 'جغد سایبری',
    descriptionFa: 'مشکی عمیق با سرخ نئونی تیز، اسکیس خشن و درخشش حلقه‌ای',
    family: 'crimson', skin: 'owl-red', soundPack: 'tactical',
    tags: ['سایبری', 'سرخ', 'تاریک', 'گیمینگ', 'جغد'],
    dark: makePalette('#08080B', '#F2EDE3', '#B0A99F', '#E11D2E', '#8A0F1E', '#3B0B12', '#E11D2E', '#E11D2E', '#FFFFFF'),
    light: makeLightPalette('#C01122', '#700C17', '#D66973', '#FAF3F3', '#151014'),
    accent: '#E11D2E', bgColor: '#08080B', textColor: '#F2EDE3',
    preview: { bg: '#08080B', surface: '#141118', accent: '#E11D2E', text: '#F2EDE3', secondary: '#8A0F1E' },
    decor: { pattern: 'speckle', edge: 'cut', rail: 'solid', railEdge: 'start', glow: 'ring', backdropBlur: 4, frame: 'sketch', texture: 'sparks', textureOpacity: 0.24 },
    design: {
      style: 'block', font: 'Vazirmatn', radius: 4, padding: 15, bgOpacity: 0.95,
      frame: { style: 'sketch', color: '#E11D2E', thickness: 2, inset: 2, corners: true, animated: false },
      texture: { style: 'sparks', opacity: 0.26, scale: 1, color: '#E11D2E', animated: true, speed: 1.3, amount: 4 },
      shape: { borderStyle: 'solid', borderWidth: 2, corners: null, clip: 10, hardShadow: { color: '#E11D2E44', x: 0, y: 0, blur: 18 } },
      animation: { enter: 'pop', exit: 'flip', idle: 'flicker', speed: 1.2 },
    },
    models: { W01: 'comic', W05: 'segmented', W06: 'podium', W38: 'hud-lines', W42: 'neon' },
  },
  {
    id: 'kawaii-pastel', slug: 'kawaii-pastel', name: 'رترو کاوایی', nameFa: 'رترو کاوایی',
    descriptionFa: 'صورتی پاستلی و نعنایی با الگوی شطرنجی، گوشه گرد و سایه سخت',
    family: 'kawaii', skin: 'kawaii-berry', soundPack: 'kawaii',
    tags: ['کاوایی', 'پاستل', 'صورتی', 'روشن', 'شاد'],
    dark: makePalette('#2E224A', '#FFF5FA', '#DBC9EE', '#FF6FB1', '#8DE8C7', '#FFE45E', '#FF8CC4', '#FFE45E', '#281A3E'),
    light: makeLightPalette('#E03B84', '#1F9E78', '#C9B6FF', '#FFD6EA', '#3B2D63'),
    accent: '#FF5FA2', bgColor: '#FFD6EA', textColor: '#3B2D63',
    preview: { bg: '#FFD6EA', surface: '#FFF0F7', accent: '#FF5FA2', text: '#3B2D63', secondary: '#BFF2DE' },
    decor: { pattern: 'checker', edge: 'pixel', rail: 'rainbow', railEdge: 'top', glow: 'soft', backdropBlur: 0, frame: 'pixel', texture: 'stars', textureOpacity: 0.2 },
    design: {
      style: 'pill', mode: 'light', font: 'Vazirmatn', radius: 18, padding: 16, bgOpacity: 0.96,
      frame: { style: 'pixel', color: '#3B2D63', thickness: 3, inset: 0, corners: false, animated: false },
      texture: { style: 'stars', opacity: 0.24, scale: 1.1, color: '#FF5FA2', animated: true, speed: 0.9, amount: 4 },
      shape: { borderStyle: 'solid', borderWidth: 3, corners: null, clip: 0, hardShadow: { color: '#FFFFFFEE', x: 5, y: 5, blur: 0 } },
      animation: { enter: 'bounce', exit: 'pop', idle: 'wobble', speed: 1 },
    },
    models: { W01: 'badge', W05: 'pill', W06: 'cards', W38: 'bubbles', W42: 'cassette' },
  },
  {
    id: 'persian-garden', slug: 'persian-garden', name: 'باغ ایرانی', nameFa: 'باغ ایرانی',
    descriptionFa: 'فیروزه و لاجورد با طلای اصیل، طاق هلالی و گره کاشی ایرانی',
    family: 'garden', skin: 'garden-turquoise', soundPack: 'persian',
    tags: ['ایرانی', 'باغ', 'کاشی', 'طلایی', 'فیروزه‌ای'],
    dark: makePalette('#0F3A36', '#F8F4E8', '#C6DBD5', '#DFB55C', '#1C9E9A', '#C0392B', '#1B6F73', '#DFB55C', '#152A26'),
    light: makeLightPalette('#9E731A', '#137A76', '#B33528', '#F6F2E7', '#13312E'),
    accent: '#DFB55C', bgColor: '#0F3A36', textColor: '#F8F4E8',
    preview: { bg: '#0F3A36', surface: '#154D47', accent: '#DFB55C', text: '#F8F4E8', secondary: '#1C9E9A' },
    decor: { pattern: 'tile', edge: 'arch', rail: 'gradient', railEdge: 'top', glow: 'soft', backdropBlur: 6, frame: 'tile', texture: 'tile', textureOpacity: 0.16 },
    design: {
      style: 'clean', font: 'Vazirmatn', radius: 14, padding: 18, bgOpacity: 0.94,
      backgroundGradient: { enabled: true, angle: 160, from: '#0F3A36', to: '#122938' },
      frame: { style: 'tile', color: '#DFB55C', thickness: 2, inset: 4, corners: true, animated: false },
      texture: { style: 'tile', opacity: 0.16, scale: 1.15, color: '#DFB55C', animated: false, speed: 1, amount: 0 },
      shape: { borderStyle: 'double', borderWidth: 2, corners: [26, 26, 8, 8], clip: 0, hardShadow: null },
      animation: { enter: 'unfold', exit: 'fade', idle: 'sway', speed: 0.85 },
    },
    models: { W01: 'card', W05: 'ring', W06: 'podium', W37: 'arch', W38: 'bubbles', W42: 'vinyl' },
  },
  {
    id: 'neon-purple', slug: 'neon-purple', name: 'استریم بنفش', nameFa: 'استریم بنفش',
    descriptionFa: 'بنفش پرانرژی استریمری با نئون مگنتا و قاب مزین HUD',
    family: 'neon', skin: 'neon-magenta', soundPack: 'synthwave',
    tags: ['بنفش', 'نئون', 'استریم', 'مدرن', 'درخشان'],
    dark: makePalette('#1B102E', '#FFFFFF', '#D1BCEB', '#E13CE1', '#7A3CE8', '#2A1844', '#7A3CE8', '#B78CFF', '#18081C'),
    light: makeLightPalette('#9E1B9E', '#5722B5', '#D6B8FF', '#F8F2FF', '#1F1133'),
    accent: '#E13CE1', bgColor: '#1B102E', textColor: '#FFFFFF',
    preview: { bg: '#1B102E', surface: '#281845', accent: '#E13CE1', text: '#FFFFFF', secondary: '#7A3CE8' },
    decor: { pattern: 'grain', edge: 'corner-ornament', rail: 'gradient', railEdge: 'start', glow: 'neon', backdropBlur: 12, frame: 'ornament', texture: 'grain', textureOpacity: 0.1 },
    design: {
      style: 'glass', font: 'Vazirmatn', radius: 14, padding: 16, bgOpacity: 0.9,
      frame: { style: 'ornament', color: '#E13CE1', thickness: 2, inset: 3, corners: true, animated: true },
      texture: { style: 'grain', opacity: 0.1, scale: 1, color: '#B78CFF', animated: false, speed: 1, amount: 0 },
      shape: { borderStyle: 'solid', borderWidth: 1, corners: null, clip: 0, hardShadow: null },
      animation: { enter: 'slide-up', exit: 'slide-down', idle: 'pulse', speed: 1 },
    },
    models: { W01: 'banner', W05: 'bar', W06: 'list', W38: 'bubbles', W42: 'neon' },
  },
  {
    id: 'cult-crimson', slug: 'cult-crimson', name: 'قرمز آیینی', nameFa: 'قرمز آیینی',
    descriptionFa: 'تیره و مرموز با سرخ خونی، لبه پاره و اخگرهای آهسته آتش',
    family: 'gothic', skin: 'cult-blood', soundPack: 'gothic',
    tags: ['قرمز', 'گوتیک', 'آیینی', 'تاریک', 'آتش'],
    dark: makePalette('#0A0909', '#F4EFE6', '#C2B7AA', '#C32026', '#6B1014', '#2A080A', '#C32026', '#C32026', '#FFFFFF'),
    light: makeLightPalette('#9E151A', '#5E0E11', '#D97B7E', '#FAF2F2', '#170E0E'),
    accent: '#C32026', bgColor: '#0A0909', textColor: '#F4EFE6',
    preview: { bg: '#0A0909', surface: '#181112', accent: '#C32026', text: '#F4EFE6', secondary: '#6B1014' },
    decor: { pattern: 'vignette', edge: 'torn', rail: 'solid', railEdge: 'bottom', glow: 'inner', backdropBlur: 0, frame: 'sketch', texture: 'embers', textureOpacity: 0.28 },
    design: {
      style: 'block', font: 'Vazirmatn', radius: 2, padding: 16, bgOpacity: 0.96,
      frame: { style: 'sketch', color: '#C32026', thickness: 2, inset: 2, corners: false, animated: false },
      texture: { style: 'embers', opacity: 0.3, scale: 1, color: '#E04430', animated: true, speed: 0.85, amount: 5 },
      shape: { borderStyle: 'solid', borderWidth: 2, corners: null, clip: 6, hardShadow: null },
      animation: { enter: 'bounce', exit: 'blur-out', idle: 'flicker', speed: 0.95 },
    },
    models: { W01: 'center-big', W05: 'thermo', W06: 'timeline', W38: 'cards', W42: 'card' },
  },
  {
    id: 'autumn-ronin', slug: 'autumn-ronin', name: 'رونین پاییز', nameFa: 'رونین پاییز',
    descriptionFa: 'آسمان سرد مه‌آلود با برگ‌های پاییزی سرخ و قاب قلم‌موی شیک',
    family: 'ink', skin: 'ronin-maple', soundPack: 'ink',
    tags: ['پاییز', 'سامورایی', 'روشن', 'برگ', 'آرام'],
    dark: makePalette('#1B242B', '#EEF3F5', '#AEBEC6', '#E55A42', '#8FA7AE', '#3A2A24', '#506470', '#E55A42', '#FFFFFF'),
    light: makeLightPalette('#C83B24', '#3A2A24', '#708E96', '#CDE1E6', '#17202A'),
    accent: '#D6452E', bgColor: '#CDE1E6', textColor: '#17202A',
    preview: { bg: '#CDE1E6', surface: '#E4EFF2', accent: '#D6452E', text: '#17202A', secondary: '#3A2A24' },
    decor: { pattern: 'petals', edge: 'notch', rail: 'solid', railEdge: 'start', glow: 'none', backdropBlur: 2, frame: 'brush', texture: 'leaves', textureOpacity: 0.28 },
    design: {
      style: 'clean', mode: 'light', font: 'Vazirmatn', radius: 10, padding: 16, bgOpacity: 0.94,
      frame: { style: 'brush', color: '#3A2A24', thickness: 2, inset: 3, corners: false, animated: false },
      texture: { style: 'leaves', opacity: 0.3, scale: 1, color: '#D6452E', animated: true, speed: 0.75, amount: 5 },
      shape: { borderStyle: 'solid', borderWidth: 1, corners: null, clip: 0, hardShadow: null },
      animation: { enter: 'fade', exit: 'fade', idle: 'none', speed: 0.8 },
    },
    models: { W01: 'card', W05: 'bar', W06: 'list', W38: 'list', W42: 'vinyl' },
  },
  {
    id: 'arcade-terminal', slug: 'arcade-terminal', name: 'ترمینال آرکید', nameFa: 'ترمینال آرکید',
    descriptionFa: 'سبز فسفری روی مشکی CRT با خطوط اسکن و فونت ماشین‌تحریر هکری',
    family: 'scifi-hud', skin: 'term-phosphor', soundPack: 'terminal',
    tags: ['ترمینال', 'هکر', 'آرکید', 'سبز', 'CRT'],
    dark: makePalette('#08110C', '#CFFFE2', '#82C7A0', '#3DFFAB', '#6FA88A', '#1D3328', '#3DFFAB', '#3DFFAB', '#05140C'),
    light: makeLightPalette('#0F8C58', '#34694F', '#86C9A8', '#ECFFF4', '#0B1F15'),
    accent: '#3DFFAB', bgColor: '#08110C', textColor: '#CFFFE2',
    preview: { bg: '#08110C', surface: '#0E1E15', accent: '#3DFFAB', text: '#CFFFE2', secondary: '#6FA88A' },
    decor: { pattern: 'scanlines', edge: 'hud', rail: 'solid', railEdge: 'start', glow: 'neon', backdropBlur: 0, frame: 'hud', texture: 'scanlines', textureOpacity: 0.25 },
    design: {
      style: 'block', font: 'Vazirmatn', radius: 2, padding: 14, bgOpacity: 0.94,
      frame: { style: 'hud', color: '#3DFFAB', thickness: 1, inset: 4, corners: true, animated: true },
      texture: { style: 'scanlines', opacity: 0.24, scale: 1, color: '#3DFFAB', animated: true, speed: 1, amount: 0 },
      shape: { borderStyle: 'solid', borderWidth: 1, corners: null, clip: 0, hardShadow: null },
      animation: { enter: 'typewriter', exit: 'wipe', idle: 'scan', speed: 1 },
    },
    models: { W01: 'hud-side', W05: 'blocks', W06: 'dock', W38: 'terminal', W42: 'ticker' },
  },

  // ۹ تم تکمیلی
  {
    id: 'gothic-rose', slug: 'gothic-rose', name: 'رز گوتیک', nameFa: 'رز گوتیک',
    descriptionFa: 'شرابی عمیق و طلای کهنه با قاب تزئینی سلطنتی',
    family: 'gothic', skin: 'gothic-velvet', soundPack: 'gothic',
    tags: ['گوتیک', 'شرابی', 'طلایی', 'مزین'],
    dark: makePalette('#160C14', '#F8ECEF', '#CAAFB9', '#E0B262', '#B5385A', '#471929', '#7D324A', '#E0B262', '#1B0E04'),
    light: makeLightPalette('#9E2B4A', '#A17522', '#D9A7B3', '#FBF3F5', '#21101B'),
    accent: '#E0B262', bgColor: '#160C14', textColor: '#F8ECEF',
    preview: { bg: '#160C14', surface: '#241320', accent: '#E0B262', text: '#F8ECEF', secondary: '#B5385A' },
    decor: { pattern: 'vignette', edge: 'corner-ornament', rail: 'gradient', railEdge: 'top', glow: 'soft', backdropBlur: 8, frame: 'ornament', texture: 'grain', textureOpacity: 0.14 },
    design: {
      style: 'clean', font: 'Vazirmatn', radius: 12, padding: 18, bgOpacity: 0.94,
      frame: { style: 'ornament', color: '#E0B262', thickness: 2, inset: 4, corners: true, animated: false },
      texture: { style: 'grain', opacity: 0.14, scale: 1, color: '#E0B262', animated: false, speed: 1, amount: 0 },
      shape: { borderStyle: 'double', borderWidth: 2, corners: null, clip: 0, hardShadow: null },
      animation: { enter: 'unfold', exit: 'fade', idle: 'breathe', speed: 0.85 },
    },
    models: { W01: 'card', W05: 'ring', W06: 'podium', W38: 'cards', W42: 'vinyl' },
  },
  {
    id: 'pastel-cloud', slug: 'pastel-cloud', name: 'ابر پاستلی', nameFa: 'ابر پاستلی',
    descriptionFa: 'آبی آسمانی نرم و سفید ابری با احساس سبک و دوستانه',
    family: 'pastel', skin: 'cloud-sky', soundPack: 'dream',
    tags: ['پاستل', 'آبی', 'روشن', 'نرم', 'ابر'],
    dark: makePalette('#1B2434', '#F4F8FF', '#B7C7E3', '#7CC6FF', '#F9A8D4', '#A7F3D0', '#4A5F85', '#7CC6FF', '#0F1B2C'),
    light: makeLightPalette('#2078C8', '#C94B8B', '#189E75', '#EEF6FF', '#1B2A42'),
    accent: '#7CC6FF', bgColor: '#EEF6FF', textColor: '#1B2A42',
    preview: { bg: '#EEF6FF', surface: '#FFFFFF', accent: '#7CC6FF', text: '#1B2A42', secondary: '#F9A8D4' },
    decor: { pattern: 'clouds', edge: 'pill', rail: 'gradient', railEdge: 'start', glow: 'aura', backdropBlur: 10, frame: 'none', texture: 'clouds', textureOpacity: 0.25 },
    design: {
      style: 'glass', mode: 'light', font: 'Vazirmatn', radius: 24, padding: 16, bgOpacity: 0.9,
      frame: { style: 'none', color: null, thickness: 1, inset: 0, corners: false, animated: false },
      texture: { style: 'clouds', opacity: 0.22, scale: 1.2, color: '#7CC6FF', animated: false, speed: 0.6, amount: 0 },
      shape: { borderStyle: 'solid', borderWidth: 1, corners: null, clip: 0, hardShadow: null },
      animation: { enter: 'drop', exit: 'fade', idle: 'float', speed: 0.85 },
    },
    models: { W01: 'badge', W05: 'pill', W06: 'list', W38: 'bubbles', W42: 'mini' },
  },
  {
    id: 'neobrutal', slug: 'neobrutal', name: 'نئوبروتال', nameFa: 'نئوبروتال',
    descriptionFa: 'زرد تند و مشکی ضخیم با سایه سخت افست و فونت بولد Bungee',
    family: 'brutal', skin: 'brutal-yellow', soundPack: 'voxel',
    tags: ['نئوبروتال', 'زرد', 'مشکی', 'جسور', 'بولد'],
    dark: makePalette('#111111', '#FFF8D6', '#D4CCB0', '#FFD803', '#FF5C8D', '#00D9A3', '#FFD803', '#FFD803', '#111111'),
    light: makeLightPalette('#FFD803', '#FF3B7F', '#00B88A', '#FFFDF5', '#111111'),
    accent: '#FFD803', bgColor: '#FFFDF5', textColor: '#111111',
    preview: { bg: '#FFFDF5', surface: '#FFD803', accent: '#111111', text: '#111111', secondary: '#FF3B7F' },
    decor: { pattern: 'dots', edge: 'brutal-offset', rail: 'solid', railEdge: 'top', glow: 'none', backdropBlur: 0, frame: 'none', texture: 'halftone', textureOpacity: 0.14 },
    design: {
      style: 'block', mode: 'light', font: 'Vazirmatn', radius: 6, padding: 15, bgOpacity: 1,
      frame: { style: 'none', color: null, thickness: 1, inset: 0, corners: false, animated: false },
      texture: { style: 'halftone', opacity: 0.12, scale: 1, color: '#111111', animated: false, speed: 1, amount: 0 },
      shape: { borderStyle: 'solid', borderWidth: 4, corners: null, clip: 0, hardShadow: { color: '#111111', x: 6, y: 6, blur: 0 } },
      animation: { enter: 'tilt', exit: 'pop', idle: 'none', speed: 1.1 },
    },
    models: { W01: 'comic', W05: 'segmented', W06: 'cards', W38: 'cards', W42: 'card' },
  },
  {
    id: 'vaporwave', slug: 'vaporwave', name: 'ویپروِیو', nameFa: 'ویپروِیو',
    descriptionFa: 'گرادیان صورتی و آبی فیروزه‌ای با شبکه سه‌بعدی و فونت مونوسپیس',
    family: 'retro', skin: 'vapor-grid', soundPack: 'synthwave',
    tags: ['ویپرویو', 'رترو', 'صورتی', 'آبی', 'مونوسپیس'],
    dark: makePalette('#1B1033', '#FFF0FA', '#D3B8EA', '#FF71CE', '#01CDFE', '#B967FF', '#05FFA1', '#01CDFE', '#1B0726'),
    light: makeLightPalette('#C92A92', '#0089AD', '#7B3CC4', '#FDF0FA', '#23123A'),
    accent: '#FF71CE', bgColor: '#1B1033', textColor: '#FFF0FA',
    preview: { bg: '#1B1033', surface: '#2D1A52', accent: '#01CDFE', text: '#FFF0FA', secondary: '#FF71CE' },
    decor: { pattern: 'grid', edge: 'double', rail: 'rainbow', railEdge: 'bottom', glow: 'dual', backdropBlur: 10, frame: 'double', texture: 'waves', textureOpacity: 0.18 },
    design: {
      style: 'glass', font: 'Vazirmatn', radius: 8, padding: 16, bgOpacity: 0.88,
      backgroundGradient: { enabled: true, angle: 135, from: '#1D1038', to: '#12314F' },
      progressGradient: { enabled: true, angle: 90, from: '#FF71CE', to: '#01CDFE' },
      frame: { style: 'double', color: '#01CDFE', thickness: 2, inset: 3, corners: false, animated: true },
      texture: { style: 'waves', opacity: 0.18, scale: 1, color: '#FF71CE', animated: false, speed: 1, amount: 0 },
      shape: { borderStyle: 'solid', borderWidth: 2, corners: null, clip: 0, hardShadow: null },
      animation: { enter: 'wipe-left', exit: 'wipe', idle: 'drift', speed: 0.9 },
    },
    models: { W01: 'card', W05: 'pill', W06: 'dock', W38: 'terminal', W42: 'cassette' },
  },
  {
    id: 'steampunk', slug: 'steampunk', name: 'استیم‌پانک', nameFa: 'استیم‌پانک',
    descriptionFa: 'برنز کهنه و چرم قهوه‌ای با قاب پیچک‌دار و رگه‌های چوب',
    family: 'ornate', skin: 'steam-brass', soundPack: 'persian',
    tags: ['استیم‌پانک', 'برنز', 'قهوه‌ای', 'کلاسیک', 'چوب'],
    dark: makePalette('#1F1610', '#F5E7CE', '#C8B08F', '#D49A47', '#8C583A', '#4A3121', '#996D34', '#D49A47', '#1C1104'),
    light: makeLightPalette('#966318', '#6B3B22', '#C79F65', '#F6EDE0', '#24180F'),
    accent: '#D49A47', bgColor: '#1F1610', textColor: '#F5E7CE',
    preview: { bg: '#1F1610', surface: '#2D2016', accent: '#D49A47', text: '#F5E7CE', secondary: '#8C583A' },
    decor: { pattern: 'wood', edge: 'vine', rail: 'solid', railEdge: 'start', glow: 'soft', backdropBlur: 0, frame: 'vine', texture: 'wood', textureOpacity: 0.16 },
    design: {
      style: 'clean', font: 'Vazirmatn', radius: 10, padding: 17, bgOpacity: 0.95,
      frame: { style: 'vine', color: '#D49A47', thickness: 2, inset: 4, corners: true, animated: false },
      texture: { style: 'wood', opacity: 0.16, scale: 1, color: '#D49A47', animated: false, speed: 1, amount: 0 },
      shape: { borderStyle: 'double', borderWidth: 2, corners: null, clip: 0, hardShadow: null },
      animation: { enter: 'swing', exit: 'fade', idle: 'none', speed: 0.9 },
    },
    models: { W01: 'card', W05: 'thermo', W06: 'timeline', W38: 'list', W42: 'vinyl' },
  },
  {
    id: 'halloween', slug: 'halloween', name: 'هالووین', nameFa: 'هالووین',
    descriptionFa: 'بنفش تاریک و نارنجی کدو تنبل با جرقه‌های شناور و لبه پاره',
    family: 'arcane', skin: 'spooky-pumpkin', soundPack: 'gothic',
    tags: ['هالووین', 'نارنجی', 'بنفش', 'جشن', 'جرقه'],
    dark: makePalette('#140B1C', '#FFF3E4', '#CBB8D4', '#FF7518', '#9D4EDD', '#F72585', '#FF7518', '#FF7518', '#1C0900'),
    light: makeLightPalette('#C85100', '#6E28A8', '#D13B7B', '#FFF5EC', '#1D0F28'),
    accent: '#FF7518', bgColor: '#140B1C', textColor: '#FFF3E4',
    preview: { bg: '#140B1C', surface: '#231331', accent: '#FF7518', text: '#FFF3E4', secondary: '#9D4EDD' },
    decor: { pattern: 'vignette', edge: 'torn', rail: 'gradient', railEdge: 'top', glow: 'dual', backdropBlur: 6, frame: 'crystal', texture: 'sparks', textureOpacity: 0.28 },
    design: {
      style: 'block', font: 'Vazirmatn', radius: 10, padding: 16, bgOpacity: 0.94,
      frame: { style: 'crystal', color: '#FF7518', thickness: 2, inset: 2, corners: true, animated: true },
      texture: { style: 'sparks', opacity: 0.3, scale: 1, color: '#FF7518', animated: true, speed: 1, amount: 5 },
      shape: { borderStyle: 'solid', borderWidth: 2, corners: null, clip: 8, hardShadow: null },
      animation: { enter: 'lightning', exit: 'blur-out', idle: 'flicker', speed: 1.05 },
    },
    models: { W01: 'center-big', W05: 'bar', W06: 'cards', W38: 'cards', W42: 'card' },
  },
  {
    id: 'iran-minimal', slug: 'iran-minimal', name: 'ایران مینیمال', nameFa: 'ایران مینیمال',
    descriptionFa: 'کرم استخوانی و لاجورد اصیل — تمیز، آرام و فوق‌العاده خوانا',
    family: 'minimal', skin: 'iran-azure', soundPack: 'persian',
    tags: ['ایرانی', 'مینیمال', 'روشن', 'لاجوردی', 'تمیز'],
    dark: makePalette('#111D2E', '#F4F1EA', '#AEBCCF', '#5E92DE', '#DFB55C', '#1C9E9A', '#2B4263', '#5E92DE', '#0B1626'),
    light: makeLightPalette('#1B3F73', '#9E731A', '#137A76', '#F8F5EE', '#132033'),
    accent: '#1B3F73', bgColor: '#F8F5EE', textColor: '#132033',
    preview: { bg: '#F8F5EE', surface: '#FFFFFF', accent: '#1B3F73', text: '#132033', secondary: '#DFB55C' },
    decor: { pattern: 'none', edge: 'arch', rail: 'solid', railEdge: 'start', glow: 'none', backdropBlur: 0, frame: 'arch', texture: 'paper', textureOpacity: 0.08 },
    design: {
      style: 'clean', mode: 'light', font: 'Vazirmatn', radius: 12, padding: 18, bgOpacity: 0.96,
      frame: { style: 'arch', color: '#1B3F73', thickness: 1, inset: 4, corners: false, animated: false },
      texture: { style: 'paper', opacity: 0.08, scale: 1, color: '#1B3F73', animated: false, speed: 1, amount: 0 },
      shape: { borderStyle: 'solid', borderWidth: 1, corners: null, clip: 0, hardShadow: null },
      animation: { enter: 'fade', exit: 'fade', idle: 'none', speed: 0.9 },
    },
    models: { W01: 'banner', W05: 'pill', W06: 'list', W38: 'list', W42: 'mini' },
  },
  {
    id: 'winter-frost', slug: 'winter-frost', name: 'یخبندان زمستانی', nameFa: 'یخبندان زمستانی',
    descriptionFa: 'سفید و آبی یخی کریستالی با بارش نرم برف و افکت شیشه‌ای',
    family: 'glass', skin: 'frost-snow', soundPack: 'dream',
    tags: ['زمستان', 'برف', 'آبی', 'شیشه‌ای', 'یخی'],
    dark: makePalette('#0E1B2B', '#F0F9FF', '#B6D3E8', '#7DD3FC', '#E0F2FE', '#38BDF8', '#2E5278', '#7DD3FC', '#081826'),
    light: makeLightPalette('#0269A1', '#0369A1', '#7DD3FC', '#F0F8FF', '#0C2438'),
    accent: '#7DD3FC', bgColor: '#0E1B2B', textColor: '#F0F9FF',
    preview: { bg: '#0E1B2B', surface: '#152A42', accent: '#7DD3FC', text: '#F0F9FF', secondary: '#E0F2FE' },
    decor: { pattern: 'vignette', edge: 'crystal', rail: 'gradient', railEdge: 'top', glow: 'aura', backdropBlur: 18, frame: 'crystal', texture: 'snow', textureOpacity: 0.34 },
    design: {
      style: 'glass', font: 'Vazirmatn', radius: 16, padding: 16, bgOpacity: 0.82,
      frame: { style: 'crystal', color: '#7DD3FC', thickness: 1, inset: 2, corners: true, animated: true },
      texture: { style: 'snow', opacity: 0.36, scale: 1, color: '#FFFFFF', animated: true, speed: 0.65, amount: 6 },
      shape: { borderStyle: 'solid', borderWidth: 1, corners: null, clip: 6, hardShadow: null },
      animation: { enter: 'blur-in', exit: 'blur-out', idle: 'float', speed: 0.85 },
    },
    models: { W01: 'card', W05: 'ring', W06: 'list', W38: 'cloud', W42: 'vinyl' },
  },
  {
    id: 'retro-90s', slug: 'retro-90s', name: 'رترو دهه ۹۰', nameFa: 'رترو دهه ۹۰',
    descriptionFa: 'ترکیب پرانرژی فیروزه‌ای، صورتی و زرد با الگوی هافتون و پرفراژ',
    family: 'retro', skin: 'retro-memphis', soundPack: 'kawaii',
    tags: ['رترو', '۹۰', 'رنگارنگ', 'شاد', 'پرفراژ'],
    dark: makePalette('#1B1636', '#FFFDF5', '#CEC7E8', '#00E5D1', '#FF5EA8', '#FFE14D', '#00E5D1', '#FF5EA8', '#140F29'),
    light: makeLightPalette('#008A7E', '#C92C78', '#E0B400', '#FFF9EE', '#1C1638'),
    accent: '#00E5D1', bgColor: '#1B1636', textColor: '#FFFDF5',
    preview: { bg: '#1B1636', surface: '#2A2252', accent: '#00E5D1', text: '#FFFDF5', secondary: '#FF5EA8' },
    decor: { pattern: 'perforation', edge: 'ribbon', rail: 'rainbow', railEdge: 'start', glow: 'dual', backdropBlur: 0, frame: 'ribbon', texture: 'halftone', textureOpacity: 0.16 },
    design: {
      style: 'block', font: 'Vazirmatn', radius: 12, padding: 15, bgOpacity: 0.96,
      frame: { style: 'ribbon', color: '#FF5EA8', thickness: 2, inset: 0, corners: false, animated: false },
      texture: { style: 'halftone', opacity: 0.16, scale: 1, color: '#FFE14D', animated: false, speed: 1, amount: 0 },
      shape: { borderStyle: 'dashed', borderWidth: 2, corners: null, clip: 0, hardShadow: { color: '#FF5EA8', x: 4, y: 4, blur: 0 } },
      animation: { enter: 'elastic', exit: 'pop', idle: 'wobble', speed: 1.05 },
    },
    models: { W01: 'comic', W05: 'segmented', W06: 'cards', W38: 'bubbles', W42: 'cassette' },
  },
];

// ===== ۸۴ اسکین در ۲۰ خانواده سبک (حداقل ۴ اسکین در هر خانواده) =====
const SKIN_SPECS = [
  // 1. minimal (5)
  ['clean', 'ساده تمیز', 'minimal', '#141519', '#F4F4F5', '#E4E4E7', '#71717A', 'none', 'none', 'none', 'none'],
  ['minimal-slate', 'اسلیت خاکستری', 'minimal', '#161A22', '#F1F5F9', '#94A3B8', '#475569', 'none', 'none', 'none', 'none'],
  ['iran-azure', 'لاجوردی مینیمال', 'minimal', '#F8F5EE', '#132033', '#1B3F73', '#DFB55C', 'none', 'arch', 'paper', 'arch'],
  ['minimal-mono', 'تک‌رنگ مات', 'minimal', '#0D0D0D', '#FAFAFA', '#FFFFFF', '#52525B', 'none', 'none', 'grain', 'none'],
  ['minimal-sand', 'شنی روشن', 'minimal', '#F5EFE6', '#211C17', '#8F6A42', '#C6B094', 'none', 'none', 'paper', 'none'],

  // 2. glass (5)
  ['glass-amber', 'شیشه کهربایی', 'glass', '#14101C', '#F4F1EA', '#F5B544', '#C084FC', 'grain', 'none', 'grain', 'none'],
  ['glass-panel', 'پنل بلوری', 'glass', '#121826', '#F8FAFC', '#60A5FA', '#A78BFA', 'none', 'none', 'none', 'none'],
  ['frost-snow', 'شیشه یخی', 'glass', '#0E1B2B', '#F0F9FF', '#7DD3FC', '#E0F2FE', 'vignette', 'crystal', 'snow', 'crystal'],
  ['glass-emerald', 'شیشه زمردی', 'glass', '#0B1A17', '#ECFDF5', '#34D399', '#6EE7B7', 'dots', 'none', 'none', 'none'],
  ['glass-rose', 'شیشه رزگلد', 'glass', '#1D1219', '#FFF1F2', '#FB7185', '#FBBF24', 'grain', 'none', 'grain', 'none'],

  // 3. neon (5)
  ['neon-magenta', 'نئون مگنتا', 'neon', '#1B102E', '#FFFFFF', '#E13CE1', '#7A3CE8', 'grain', 'corner-ornament', 'grain', 'ornament'],
  ['neon-rail', 'ریل نئونی', 'neon', '#0E0B1A', '#F5F3FF', '#22D3EE', '#E879F9', 'scanlines', 'none', 'scanlines', 'neon'],
  ['neon-lime', 'نئون لیمویی', 'neon', '#0E1410', '#F4FCE3', '#B5F23D', '#34D399', 'dots', 'cut', 'none', 'neon'],
  ['neon-blue', 'نئون الکتریک', 'neon', '#091326', '#EFF6FF', '#38BDF8', '#818CF8', 'grid', 'none', 'none', 'neon'],
  ['neon-pulse', 'پالس آمبر', 'neon', '#18100A', '#FFF7ED', '#FB923C', '#FACC15', 'scanlines', 'cut', 'scanlines', 'neon'],

  // 4. cyber (4)
  ['cyber-ice', 'سایبر یخی', 'cyber', '#08121E', '#E0F2FE', '#00F0FF', '#FF00AA', 'hex', 'cut', 'hex', 'hud'],
  ['cyber-acid', 'سایبر اسیدی', 'cyber', '#0C0F0A', '#F0FDF4', '#D9FF00', '#00FFA3', 'circuit', 'cut', 'none', 'hud'],
  ['cyber-tokyo', 'توکیو شب', 'cyber', '#120821', '#FDF4FF', '#FF2E97', '#00E1FF', 'grid', 'notch', 'rain', 'neon'],
  ['cyber-chrome', 'کروم تاریک', 'cyber', '#111418', '#F3F4F6', '#38BDF8', '#9CA3AF', 'stripes', 'cut', 'none', 'hud'],

  // 5. retro (4)
  ['vapor-grid', 'شبکه ویپرویو', 'retro', '#1B1033', '#FFF0FA', '#FF71CE', '#01CDFE', 'grid', 'double', 'waves', 'double'],
  ['retro-memphis', 'ممفیس دهه ۹۰', 'retro', '#1B1636', '#FFFDF5', '#00E5D1', '#FF5EA8', 'perforation', 'ribbon', 'halftone', 'ribbon'],
  ['retro-vhs', 'نوار VHS', 'retro', '#18131F', '#FEF3C7', '#F59E0B', '#EC4899', 'scanlines', 'double', 'grain', 'double'],
  ['retro-ticket', 'بلیط سینما', 'retro', '#F6ECDC', '#261C15', '#B91C1C', '#D97706', 'perforation', 'notch', 'paper', 'ribbon'],

  // 6. pixel-voxel (4)
  ['voxel-grass', 'بلوک چمنی', 'pixel-voxel', '#1E2A22', '#FFFFFF', '#6CC24A', '#62B4FF', 'bricks', 'pixel', 'bricks', 'pixel'],
  ['voxel-diamond', 'الماس معدنی', 'pixel-voxel', '#16242A', '#ECFEFF', '#22D3EE', '#A78BFA', 'checker', 'pixel', 'none', 'pixel'],
  ['voxel-nether', 'گدازه نِدر', 'pixel-voxel', '#241112', '#FEF2F2', '#F97316', '#EF4444', 'bricks', 'pixel', 'embers', 'pixel'],
  ['pixel-gameboy', 'گیم‌بوی کلاسیک', 'pixel-voxel', '#1E2A1A', '#D9F2C2', '#8BAC0F', '#9BBC0F', 'checker', 'pixel', 'scanlines', 'pixel'],

  // 7. hand-drawn (4)
  ['sketch-ink', 'اسکیس خودکار', 'hand-drawn', '#F9F6F0', '#1F1B18', '#2563EB', '#F59E0B', 'speckle', 'brush', 'paper', 'sketch'],
  ['sketch-chalk', 'تخته گچی', 'hand-drawn', '#1D2B24', '#F8FAFC', '#FDE047', '#F472B6', 'grain', 'torn', 'grain', 'sketch'],
  ['sketch-marker', 'ماژیک رنگی', 'hand-drawn', '#FFFBEB', '#1C1917', '#EA580C', '#14B8A6', 'dots', 'brush', 'speckle', 'sketch'],
  ['sketch-comic', 'دفتر کمیک', 'hand-drawn', '#14141F', '#FFFFFF', '#FACC15', '#F43F5E', 'manga-lines', 'cut', 'halftone', 'sketch'],

  // 8. ink (4)
  ['ink-scroll', 'طومار جوهر', 'ink', '#EFE7D6', '#1B1A17', '#C93D2C', '#7C8179', 'speckle', 'brush', 'petals', 'brush'],
  ['ronin-maple', 'برگ افرا', 'ink', '#CDE1E6', '#17202A', '#D6452E', '#3A2A24', 'petals', 'notch', 'leaves', 'brush'],
  ['ink-bamboo', 'بامبو شب', 'ink', '#131D1A', '#ECF2EE', '#6FB394', '#D8B46C', 'speckle', 'brush', 'fireflies', 'brush'],
  ['ink-indigo', 'نیلی ژاپنی', 'ink', '#121B2B', '#EEF2F7', '#E05A47', '#8BAAD9', 'waves', 'brush', 'waves', 'brush'],

  // 9. kawaii (4)
  ['kawaii-berry', 'توت‌فرنگی کاوایی', 'kawaii', '#FFD6EA', '#3B2D63', '#FF5FA2', '#BFF2DE', 'checker', 'pixel', 'stars', 'pixel'],
  ['kawaii-matcha', 'ماچای شیرین', 'kawaii', '#E6F5E8', '#22402A', '#5BB576', '#FF9EC7', 'dots', 'pill', 'stars', 'none'],
  ['kawaii-peach', 'هلو پاستلی', 'kawaii', '#FFE8DA', '#4A2525', '#FF7E5F', '#FFD166', 'clouds', 'pill', 'petals', 'none'],
  ['kawaii-lavender', 'اسطوخودوس ناز', 'kawaii', '#EFE7FF', '#2F2152', '#9D6BFF', '#FF8AD4', 'checker', 'pill', 'stars', 'ornament'],

  // 10. pastel (4)
  ['dream-night', 'شب ستاره‌ای', 'pastel', '#171B3D', '#F6F1FF', '#8FB1FF', '#E7B7E8', 'clouds', 'pill', 'stars', 'ornament'],
  ['cloud-sky', 'آسمان ابری', 'pastel', '#EEF6FF', '#1B2A42', '#7CC6FF', '#F9A8D4', 'clouds', 'pill', 'clouds', 'none'],
  ['pastel-mint', 'نعنای لطیف', 'pastel', '#E9FBF5', '#133A30', '#1EA886', '#99D5FF', 'dots', 'pill', 'none', 'none'],
  ['pastel-sunset', 'غروب نرم', 'pastel', '#FFF0EC', '#3A2128', '#EB6D7A', '#BFA8F5', 'waves', 'pill', 'clouds', 'none'],

  // 11. gothic (4)
  ['cult-blood', 'خون آیینی', 'gothic', '#0A0909', '#F4EFE6', '#C32026', '#6B1014', 'vignette', 'torn', 'embers', 'sketch'],
  ['gothic-velvet', 'مخمل رز', 'gothic', '#160C14', '#F8ECEF', '#E0B262', '#B5385A', 'vignette', 'corner-ornament', 'grain', 'ornament'],
  ['gothic-obsidian', 'ابسیدین نقره‌ای', 'gothic', '#0C0C10', '#E5E7EB', '#C084FC', '#94A3B8', 'speckle', 'double', 'grain', 'ornament'],
  ['gothic-raven', 'کلاغ نیمه‌شب', 'gothic', '#101218', '#F1F5F9', '#F43F5E', '#64748B', 'vignette', 'crystal', 'rain', 'crystal'],

  // 12. arcane (4)
  ['spooky-pumpkin', 'کدوتنبل جادویی', 'arcane', '#140B1C', '#FFF3E4', '#FF7518', '#9D4EDD', 'vignette', 'torn', 'sparks', 'crystal'],
  ['arcane-moon', 'ماه اسرارآمیز', 'arcane', '#12102B', '#F5F3FF', '#A78BFA', '#38BDF8', 'stars', 'arch', 'fireflies', 'ornament'],
  ['arcane-rune', 'طلسم زمرد', 'arcane', '#0B1A19', '#ECFDF5', '#2DD4BF', '#C084FC', 'hex', 'crystal', 'sparks', 'crystal'],
  ['arcane-ember', 'جادوی آتش', 'arcane', '#1E0E0A', '#FFF7ED', '#FB923C', '#FACC15', 'sunburst', 'cut', 'embers', 'crystal'],

  // 13. scifi-hud (4)
  ['term-phosphor', 'فسفر سبز', 'scifi-hud', '#08110C', '#CFFFE2', '#3DFFAB', '#6FA88A', 'scanlines', 'hud', 'scanlines', 'hud'],
  ['hud-cobalt', 'رادار آبی', 'scifi-hud', '#091522', '#E0F2FE', '#38BDF8', '#22D3EE', 'hex', 'hud', 'scanlines', 'hud'],
  ['hud-amber', 'کابین خلبان', 'scifi-hud', '#14110A', '#FEF3C7', '#F59E0B', '#EF4444', 'topo', 'hud', 'grain', 'hud'],
  ['hud-mech', 'زره مِکا', 'scifi-hud', '#14171D', '#F1F5F9', '#F43F5E', '#38BDF8', 'hazard', 'cut', 'hex', 'hud'],

  // 14. ornate (4)
  ['steam-brass', 'برنز استیم‌پانک', 'ornate', '#1F1610', '#F5E7CE', '#D49A47', '#8C583A', 'wood', 'vine', 'wood', 'vine'],
  ['ornate-royal', 'سلطنتی لاجورد', 'ornate', '#0E1930', '#FEF9EE', '#E5B95C', '#3B82F6', 'tile', 'corner-ornament', 'none', 'ornament'],
  ['ornate-ivory', 'عاج و طلا', 'ornate', '#F8F2E4', '#261C12', '#B58325', '#7C5A2C', 'tile', 'double', 'paper', 'double'],
  ['ornate-jade', 'یشم امپراطوری', 'ornate', '#0D211B', '#F0FDF4', '#EAB308', '#10B981', 'petals', 'corner-ornament', 'fireflies', 'ornament'],

  // 15. paper (4)
  ['paper-kraft', 'کاغذ کرافت', 'paper', '#EFE3CE', '#2C1F14', '#9A3412', '#65A30D', 'speckle', 'torn', 'paper', 'none'],
  ['paper-news', 'روزنامه کلاسیک', 'paper', '#F4F1EA', '#1C1917', '#DC2626', '#57534E', 'halftone', 'double', 'paper', 'double'],
  ['paper-note', 'یادداشت چسبی', 'paper', '#FEF3C7', '#292524', '#D97706', '#2563EB', 'dots', 'torn', 'paper', 'sketch'],
  ['paper-blueprint', 'نقشه مهندسی', 'paper', '#0F2A4D', '#EFF6FF', '#93C5FD', '#FFFFFF', 'grid', 'double', 'grid', 'double'],

  // 16. brutal (4)
  ['brutal-yellow', 'زرد نئوبروتال', 'brutal', '#FFFDF5', '#111111', '#FFD803', '#FF3B7F', 'dots', 'brutal-offset', 'halftone', 'none'],
  ['brutal-coral', 'مرجانی ضخیم', 'brutal', '#FFF1EE', '#111111', '#FF6B4A', '#00B8A9', 'stripes', 'brutal-offset', 'none', 'none'],
  ['brutal-electric', 'آبی تند', 'brutal', '#0A0A0A', '#FFFFFF', '#00E0FF', '#FFD803', 'checker', 'brutal-offset', 'none', 'none'],
  ['brutal-lime', 'لیمویی جسور', 'brutal', '#F4FFE0', '#111111', '#A3E635', '#7C3AED', 'grid', 'brutal-offset', 'none', 'none'],

  // 17. synthwave (4)
  ['synth-sunset', 'غروب سینت‌ویو', 'synthwave', '#120A24', '#FFF5FB', '#FF2FD0', '#1EE3FF', 'scanlines', 'cut', 'scanlines', 'neon'],
  ['synth-miami', 'میامی نایت', 'synthwave', '#120D2B', '#FFFFFF', '#00F5D4', '#FF4D9D', 'sunburst', 'cut', 'scanlines', 'neon'],
  ['synth-drive', 'آوت‌ران', 'synthwave', '#180B24', '#FFF1F2', '#FF9A3C', '#FF2E93', 'grid', 'cut', 'scanlines', 'neon'],
  ['synth-chrome', 'آینه کروم', 'synthwave', '#150F2B', '#F8FAFC', '#C084FC', '#38BDF8', 'scanlines', 'double', 'stars', 'neon'],

  // 18. tactical (4)
  ['tac-field', 'میدان خاکی', 'tactical', '#1C1812', '#F2E7D5', '#F08A2E', '#6E7A52', 'halftone', 'cut', 'grain', 'hud'],
  ['tac-arctic', 'عملیات قطبی', 'tactical', '#E8EEF2', '#17212B', '#D9532F', '#4A6B82', 'topo', 'cut', 'snow', 'hud'],
  ['tac-night', 'دید در شب', 'tactical', '#0A140D', '#E8F5E9', '#84CC16', '#3F6212', 'hazard', 'hud', 'grain', 'hud'],
  ['tac-carbon', 'کربن تاکتیکال', 'tactical', '#121316', '#F4F4F5', '#EF4444', '#F59E0B', 'hex', 'cut', 'grain', 'hud'],

  // 19. garden (4)
  ['garden-turquoise', 'کاشی فیروزه', 'garden', '#0F3A36', '#F8F4E8', '#DFB55C', '#1C9E9A', 'tile', 'arch', 'tile', 'tile'],
  ['garden-pomegranate', 'انار یلدا', 'garden', '#260C14', '#FFF5F5', '#E11D48', '#DFB55C', 'tile', 'arch', 'petals', 'tile'],
  ['garden-saffron', 'زعفران و لاجورد', 'garden', '#12243A', '#FFFBEB', '#F5B544', '#38BDF8', 'tile', 'arch', 'tile', 'arch'],
  ['garden-nowruz', 'بهار نوروز', 'garden', '#F2F9F4', '#163628', '#1C9E6C', '#E89B1E', 'petals', 'arch', 'petals', 'vine'],

  // 20. crimson (4)
  ['owl-red', 'جغد سایبری', 'crimson', '#08080B', '#F2EDE3', '#E11D2E', '#8A0F1E', 'speckle', 'cut', 'sparks', 'sketch'],
  ['crimson-katana', 'کاتانای سرخ', 'crimson', '#120A0C', '#FAF7F5', '#DC2626', '#9CA3AF', 'manga-lines', 'cut', 'embers', 'brush'],
  ['crimson-ruby', 'یاقوت تیره', 'crimson', '#1C0910', '#FFF1F2', '#F43F5E', '#FB7185', 'vignette', 'crystal', 'sparks', 'crystal'],
  ['crimson-pulse', 'هشدار قرمز', 'crimson', '#14080A', '#FEE2E2', '#FF3B30', '#FF9F0A', 'hazard', 'cut', 'scanlines', 'hud'],
];

export const ALL_SKINS = SKIN_SPECS.map(([id, nameFa, family, bg, text, accent, secondary, pattern, edge, texture, frame]) => {
  const isLight = /^#[def]/i.test(bg);
  const dark = isLight ? makePalette('#18161F', '#F4F1EA', '#B6AEC4', accent, secondary, accent, hexToRgba(accent, 0.45), accent) : makePalette(bg, text, hexToRgba(text, 0.68), accent, secondary, secondary, hexToRgba(accent, 0.4), accent, isLight ? '#FFFFFF' : '#0B0D10');
  const light = isLight ? makePalette(bg, text, hexToRgba(text, 0.72), accent, secondary, secondary, hexToRgba(text, 0.2), accent, '#FFFFFF') : makeLightPalette(accent, secondary, accent);
  return {
    id,
    slug: id,
    name: nameFa,
    nameFa,
    descriptionFa: `استایل ${nameFa}`,
    family,
    bgColor: bg,
    textColor: text,
    accent,
    secondary,
    mode: isLight ? 'light' : 'dark',
    dark,
    light,
    decor: {
      pattern,
      edge,
      rail: family === 'kawaii' || family === 'retro' ? 'rainbow' : 'solid',
      railEdge: 'start',
      glow: ['neon', 'cyber', 'synthwave', 'scifi-hud'].includes(family) ? 'neon' : ['minimal', 'ink', 'paper', 'brutal'].includes(family) ? 'none' : 'soft',
      frame,
      texture,
      textureOpacity: texture === 'none' ? 0 : 0.18,
    },
    design: {
      mode: isLight ? 'light' : 'dark',
      bgColor: bg,
      textColor: text,
      accent,
      colors: {
        background: bg,
        text,
        muted: hexToRgba(text, 0.72),
        accent,
        border: isLight ? hexToRgba(text, 0.28) : hexToRgba(accent, 0.45),
        progress: accent,
        shadow: '#000000',
        secondary,
        tertiary: secondary,
        onAccent: isLight ? '#FFFFFF' : '#0B0D10',
        glow: accent,
      },
      frame: {
        style: frame,
        color: frame === 'none' ? null : accent,
        thickness: frame === 'pixel' ? 3 : 2,
        inset: frame === 'hud' || frame === 'ornament' ? 4 : 0,
        corners: ['hud', 'ornament', 'pixel', 'crystal', 'tile', 'vine'].includes(frame),
        animated: ['neon', 'synthwave'].includes(family),
      },
      texture: {
        style: texture,
        opacity: texture === 'none' ? 0 : 0.2,
        scale: 1,
        color: null,
        animated: ['petals', 'leaves', 'snow', 'stars', 'rain', 'sparks', 'embers', 'fireflies'].includes(texture),
        speed: 1,
        amount: ['petals', 'leaves', 'snow', 'stars', 'rain', 'sparks', 'embers', 'fireflies'].includes(texture) ? 4 : 0,
      },
      shape: {
        borderStyle: frame === 'double' || frame === 'tile' ? 'double' : 'solid',
        borderWidth: family === 'brutal' || family === 'pixel-voxel' ? 3 : 1,
        corners: frame === 'arch' ? [22, 22, 8, 8] : null,
        clip: edge === 'cut' ? 10 : edge === 'crystal' ? 8 : 0,
        hardShadow: family === 'brutal' ? { color: '#111111', x: 5, y: 5, blur: 0 } : family === 'pixel-voxel' ? { color: '#000000AA', x: 0, y: 4, blur: 0 } : null,
      },
      radius: family === 'pixel-voxel' ? 0 : ['pill', 'kawaii', 'pastel'].includes(family) ? 18 : family === 'tactical' || family === 'scifi-hud' ? 4 : 14,
    },
  };
});

/** آرایه سازگار با کد قدیمی WidgetStudioPage (شامل ۲۱ تم کامل) */
export const families = ALL_THEMES;

export function getTheme(id) {
  if (!id || id === 'inherit' || id === 'amber') return theme;
  return [...ALL_THEMES,...SPECIALS].find((t) => t.id === id || t.slug === id);
}

export function getSkin(id) {
  return ALL_SKINS.find((s) => s.id === id || s.slug === id) || ALL_SKINS[0];
}

export function applyThemeToConfig(current, themeObjOrId) {
  const t = typeof themeObjOrId === 'string' ? getTheme(themeObjOrId) : themeObjOrId;
  if (!t) return current;
  const pal = t.design?.mode === 'light' && t.light ? t.light : t.dark || t.light || theme.dark;
  const td = t.design || {};
  const selectedFont=getFontDef(td.font || current.font || 'Vazirmatn').id;
  const merged = {
    ...current,
    theme: t.id || t.slug,
    skin: t.skin || current.skin || 'glass-amber',
    mode: td.mode || 'dark',
    style: td.style || 'glass',
    font: selectedFont,
    typography: {...current.typography,weight:fontWeight(selectedFont,current.typography?.weight)},
    accent: pal.accent,
    textColor: pal.text,
    bgColor: pal.bg,
    radius: td.radius ?? current.radius ?? 14,
    padding: td.padding ?? current.padding ?? 16,
    bgOpacity: td.bgOpacity ?? current.bgOpacity ?? 0.9,
    colors: {
      ...(current.colors || {}),
      background: pal.bg,
      text: pal.text,
      muted: pal.muted,
      accent: pal.accent,
      border: pal.border,
      progress: pal.progress || pal.accent,
      shadow: pal.shadow || '#000000',
      secondary: pal.secondary || pal.accent,
      tertiary: pal.tertiary || pal.secondary || pal.accent,
      onAccent: pal.onAccent || '#0B0D10',
      glow: pal.glow || pal.accent,
    },
    backgroundGradient: td.backgroundGradient || { enabled: false, angle: 135, from: pal.bg, to: pal.secondary },
    progressGradient: td.progressGradient || { enabled: false, angle: 90, from: pal.accent, to: pal.secondary },
    frame: { ...(current.frame || {}), ...(td.frame || {}) },
    texture: { ...(current.texture || {}), ...(td.texture || {}) },
    shape: { ...(current.shape || {}), ...(td.shape || {}) },
    decor: { ...(current.decor || {}), ...(t.decor || {}) },
    animation: { ...(current.animation || {}), ...(td.animation || {}) },
    animIn: td.animation?.enter || current.animIn || 'fade',
    animOut: td.animation?.exit || current.animOut || 'fade',
    animSpeed: td.animation?.speed ?? current.animSpeed ?? 1,
    sound: t.soundPack ? { ...current.sound, pack: t.soundPack } : current.sound,
  };
  return merged;
}

export function applySkinToConfig(current, skinId) {
  // The legacy config already contains its resolved palette and geometry.
  const key=String(skinId).replace(/^finish-/, '');
  if (!finishesFor(current.theme).includes(key)) return current;
  return { ...current, skin:'finish-'+key };
}

import { artworks, artFor, finishesFor } from '../../../../../public/widget-engine/collection.mjs';
import { gaming } from './gaming.mjs';
export const SPECIALS = [...gaming,...artworks].map(t=>({...t,family:'art',tags:[t.group,...t.tags],skin:'finish-original',
  design:{style:t.key==='voice'?'bare':'clean',font:'inherit',padding:12,radius:14,bgOpacity:.95,
    frame:{...theme.design.frame}, texture:{...theme.design.texture,style:'none',opacity:0},
    shape:{...theme.design.shape,borderWidth:0}, animation:{enter:t.enter,exit:'fade',speed:1,idle:'none'}}}));
const groups = {
  آرام:'moon camp tide bloom',رقابتی:'vector rpm broadcast',رترو:'pixel tape console',
  ایرانی:'ruby tile',هنری:'folio paper ticket',مینیمال:'line',موسیقی:'spectrum',فانتزی:'orbit',
};
export function collectionFor(kind, personal=[]) {
  if(kind==='W17e'||kind==='scene')return [];
  // The drawing surface and emote rain are transparent canvases, not cards.
  if(['W16','W31'].includes(kind))return [];
  const studio = EDITIONS.map(t=>({...t,
    group:Object.keys(groups).find(k=>groups[k].split(' ').includes(t.id.slice(7))),
    motion:t.design.animation.enter==='fade'?'quiet':/pop|tilt|flip/.test(t.design.animation.enter)?'bold':'soft'}));
  const classic = [theme,...ALL_THEMES.filter(t=>t.family!=='studio')].map(t=>({...t,group:'پالت‌های قدیمی',
    motion:['fade','none'].includes(t.design?.animation?.enter)?'quiet':'soft'}));
  const picks=SPECIALS.filter(t=>artFor(kind,t.id));
  const first=kind.startsWith('W05')?['slim','capsule','flat','ribbonbar','splitbar','arcgoal','wavegoal','game-ember','game-solar']:
    ['W09','W38'].includes(kind)?['post','game-beacon','game-ops','game-impact','game-clutch','game-pit','game-vault','voice','game-ronin']:[];
  const rank=t=>first.indexOf(t.id.slice(4))+1||100;
  const preferred=['arcgoal','thread','wavegoal','countface','splits','clockwork','marathon','deckmix','vinyl','crawl','flipper','goblet','trail','board'];
  picks.sort((a,b)=>rank(a)-rank(b)||Number(preferred.includes(b.key))-Number(preferred.includes(a.key)));
  return [...picks,...studio,
    ...personal.filter(t=>(!t.kind||t.kind===kind)&&(!t.baseTheme?.startsWith('art-')||artFor(kind,t.baseTheme))).map(t=>({...t,group:'شخصی',motion:'soft'})),...classic];
}
export function chooseDesign(kind,current,t,keep=false) {
  if (!t || !collectionFor(kind,t.isCustom?[t]:[]).some(v=>v.id===t.id)) return current;
  const next=applyThemeToConfig(current,t);
  next.theme=t.isCustom && t.baseTheme && getTheme(t.baseTheme) ? t.baseTheme : t.id;
  next.layout={...current.layout,model:t.isCustom ? t.design?.model || '' : ''};
  delete next.layout.instrument;
  if(['W09','W38'].includes(kind))delete next.layout.chatFlow;
  if (t.gaming && ['W09','W38'].includes(kind)) {
    next.layout.roles ??= true;
    next.layout.highlightRole ??= true;
    if (['pit','clutch','ops'].includes(t.key)) next.layout.timestamps ??= true;
  }
  next.skin=t.isCustom ? t.skin || 'finish-original' : 'finish-original';
  // Never bring sound, events, sources, dimensions, or private scripts from a theme.
  next.sound=current.sound;
  if (t.isCustom && t.design?.typography)next.typography=t.design.typography;
  if (t.isCustom && t.design?.textSize)next.textSize=t.design.textSize;
  if (keep) for (const k of ['colors','accent','textColor','bgColor','backgroundGradient','progressGradient','bgOpacity'])
    next[k]=current[k];
  return next;
}
