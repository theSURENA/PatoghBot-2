// ماژول مشترک قرارداد داده v2 بین Widget Studio و Sandbox Browser Source
import {
  SCHEMA_VERSION,
  registry,
  settings,
  theme,
  migrateConfig,
  validateConfig,
} from '../../../../public/widget-engine/registry.mjs';

export { digits, formatDateTime, contrastRatio, isHexColor } from '../../../../public/widget-engine/format.mjs';
export { FONTS, FONT_GROUPS, cssFontStack, ensureFont, getFontDef, fontWeight } from '../../../../public/widget-engine/fonts.mjs';
export {
  STYLE_FAMILIES,
  PATTERNS,
  EDGES,
  GLOWS,
  FRAMES,
  TEXTURES,
  RAILS,
  RAIL_EDGES,
  ENTER_ANIMS,
  EXIT_ANIMS,
  IDLE_ANIMS,
  PARTICLE_TEXTURES,
} from './design/decor.mjs';
export { modelsFor, defaultModelFor, normalizeModel } from './design/models.mjs';
export {
  ALL_THEMES,
  ALL_SKINS,
  getTheme,
  getSkin,
  applyThemeToConfig,
  applySkinToConfig,
} from './design/themes.mjs';
export { families } from '../../../../public/widget-engine/themes.mjs';
export { options, alerts, ruleFields } from '../../../../public/widget-engine/catalog.mjs';
export { chime, playSound, SOUND_DEFS, SOUND_PACKS } from '../../../../public/widget-engine/audio.mjs';

export type DesignColors = {
  background: string;
  text: string;
  muted: string;
  accent: string;
  border: string;
  progress: string;
  shadow: string;
  secondary: string;
  tertiary: string;
  onAccent: string;
  glow: string;
};

export { gradientCss, validGradient, gradientHasAlpha } from '../../../../public/widget-engine/registry.mjs';

export type GradientConfig = {
  enabled: boolean;
  angle: number;
  from: string;
  middle?: string | null;
  to: string;
  fromOpacity?: number;
  middleOpacity?: number;
  toOpacity?: number;
};

export type TypographyConfig = {
  weight: number;
  lineHeight: number;
  letterSpacing: number;
  align: 'start' | 'center' | 'end' | 'left' | 'right';
  faAlign?: 'default' | 'left' | 'right' | 'center';
  enAlign?: 'default' | 'left' | 'right' | 'center';
  transform: 'none' | 'uppercase' | 'lowercase';
  outline: boolean;
  shadow: boolean;
  textBg: boolean;
  fill: GradientConfig | null;
  glow: { color: string; blur: number } | null;
};

export type ShapeConfig = {
  borderStyle: 'solid' | 'dashed' | 'dotted' | 'double';
  borderWidth: number;
  corners: [number, number, number, number] | null;
  clip: number;
  hardShadow: { color: string; x: number; y: number; blur: number } | null;
};

export type FrameConfig = {
  style: string;
  color: string | null;
  thickness: number;
  inset: number;
  corners: boolean;
  animated: boolean;
};

export type TextureConfig = {
  style: string;
  opacity: number;
  scale: number;
  color: string | null;
  animated: boolean;
  speed: number;
  amount: number;
};

export type LayoutConfig = {
  chatFlow?: string;
  intensity?: 'standard'|'clean'|'cinematic'|'low'|'static';
  highlightRole?: boolean;
  hideSystem?: boolean;
  noBubble?: boolean;
  showTips?: boolean;
  bigTip?: number;
  nameColor?: string;
  badgeColor?: string;
  chatGap?: number;
  instrument?: string;
  artwork?: string;
  lifetime?: number;
  hideLinks?: boolean;
  hideBot?: boolean;
  roles?: boolean;
  showTopChatter?: boolean;
  showGuestStreamer?: boolean;
  badgeMode?: 'text'|'icon'|'both';
  timestamps?: boolean;
  direction?:'rtl'|'ltr'|'auto';
  showTitle?:boolean;
  hideAuthor?: boolean;
  newestFirst?: boolean;
  separateLine?: boolean;
  model: string;
  density: 'compact' | 'normal' | 'roomy';
  flip: boolean;
  mediaPosition: 'start' | 'end' | 'top' | 'background';
  mediaSize: number;
};

export type AnimationConfig = {
  enter: string;
  exit: string;
  idle: string;
  speed: number;
};

export type SoundConfig = {
  pack: string;
  enabled: boolean;
  volume: number;
};

export type DecorConfig = {
  pattern: string;
  edge: string;
  rail: string;
  railEdge: string;
  glow: string;
  backdropBlur: number;
  liquidGlass?: {enabled:boolean;opacity:number;edge:number;blur:number;sheen:boolean};
  rotateDecor?: boolean;
  labelCase?: string;
  frame?: string;
  texture?: string;
  textureOpacity?: number;
  textStroke?: boolean;
  clip?: number;
};

export type CanvasPlacement = {version:1;width:number;height:number;x:number;y:number;zoom:number};

export type Config = {
  schemaVersion?: number;
  theme: string;
  skin?: string;
  options?: Record<string, any>;
  rules?: Record<string, any>;
  layers?: Layer[];
  title: string;
  subtitle: string;
  enabled: boolean;
  style: string;
  mode: string;
  font: string;
  accent: string;
  textColor: string;
  bgColor: string;
  textSize: number;
  radius: number;
  padding: number;
  bgOpacity: number;
  shadow: string;
  numerals: string;
  timeZone: string;
  width: number;
  height: number;
  canvasPlacement?: CanvasPlacement;
  anchor: string;
  offsetX: number;
  offsetY: number;
  lightMode: boolean;
  reducedMotion: string;
  animIn: string;
  animOut: string;
  animSpeed: number;
  showEmptyState: boolean;
  autoHideWhenEmpty: boolean;
  customCss: string;
  customJs: string;
  customClass?: string;
  // v2 fields
  colors?: DesignColors;
  backgroundGradient?: GradientConfig;
  progressGradient?: GradientConfig;
  typography?: TypographyConfig;
  shape?: ShapeConfig;
  frame?: FrameConfig;
  texture?: TextureConfig;
  layout?: LayoutConfig;
  animation?: AnimationConfig;
  sound?: SoundConfig;
  decor?: DecorConfig;
};

export type CustomTheme = {
  kind?:string;
  baseTheme?:string;
  id: string;
  slug: string;
  name: string;
  nameFa: string;
  descriptionFa: string;
  family: string;
  isCustom?: boolean;
  skin?: string;
  soundPack?: string;
  tags: string[];
  dark: Record<string, string>;
  light: Record<string, string>;
  accent: string;
  bgColor: string;
  textColor: string;
  preview: { bg: string; surface: string; accent: string; text: string; secondary?: string };
  decor?: Partial<DecorConfig>;
  design?: Record<string, any>;
  models?: Record<string, string>;
};

export type Version = { revision: number; config: Config; at: number };
export type Status = {
  total?: number;
  waiting?: { seq: number; name: string; kind: string; message: string }[];
  connected: boolean;
  lastSeen: number;
  stream: { live: boolean | null; at?: number };
  queue: {
    playing: boolean;
    paused: boolean;
    muted: boolean;
    pending: number;
    sending: number;
    stale: number;
    overflow: number;
  };
};
export type Snapshot = Status & {
  id: string;
  inherited?: string;
  kind: string;
  revision: number;
  updatedAt: number;
  config: Config;
  deletedAt: number | null;
  hasLink: boolean;
  copyable: boolean;
};
type Geometry = { x: number; y: number; w: number; h: number; angle: number; opacity: number };
export type Layer = {
  preset?: boolean;
  angle?: number;
  opacity?: number;
  other?: Geometry;
  kind: string;
  name: string;
  config: Config;
  locked: boolean;
  hidden: boolean;
  group: number;
  x: number;
  y: number;
  w: number;
  h: number;
};

export { SCHEMA_VERSION, registry, settings, theme, migrateConfig, validateConfig };
