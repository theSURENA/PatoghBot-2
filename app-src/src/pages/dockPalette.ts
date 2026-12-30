import type { ObsDockConfig } from '../types/patogh';

type Theme = ObsDockConfig['theme'];
type Palette = {
  shell: string;
  card: string;
  raised: string;
  input: string;
  border: string;
  primary: string;
  muted: string;
  accent: string;
  message?: string;
  action?: string;
  light: boolean;
};

// Opaque, deliberately separated surfaces: OBS hosts the dock in its own
// window and the chosen dock theme must not depend on the dashboard theme.
export const DOCK_PALETTES: Record<Theme, Palette> = {
  'amber-glass':  { shell:'#100d16', card:'#211925', raised:'#34283a', input:'#0c0910', border:'#8e788c', primary:'#fff8eb', muted:'#e0d1db', accent:'#F5B544', light:false },
  'purple-glass': { shell:'#100d20', card:'#211a35', raised:'#30264c', input:'#0c0918', border:'#9888bb', primary:'#faf7ff', muted:'#ddd5f5', accent:'#B3A3FF', light:false },
  'minimal-dark': { shell:'#0a0b0f', card:'#191b22', raised:'#282d36', input:'#0a0b0f', border:'#868f9e', primary:'#f8fafc', muted:'#d4dce6', accent:'#E2E8F0', light:false },
  'warm-light':   { shell:'#f5eee2', card:'#fffdf8', raised:'#eee4d4', input:'#ffffff', border:'#85745b', primary:'#21180f', muted:'#51422e', accent:'#934512', light:true },
  ocean:          { shell:'#071a29', card:'#102a40', raised:'#1c3548', input:'#06121e', border:'#749eb4', primary:'#effaff', muted:'#d1e8f4', accent:'#63D7FF', light:false },
  forest:         { shell:'#0a211c', card:'#14352b', raised:'#214438', input:'#071813', border:'#80a99b', primary:'#f1fff8', muted:'#d1e9de', accent:'#80EBB4', light:false },
  sakura:         { shell:'#251321', card:'#392337', raised:'#4a2d43', input:'#1c101b', border:'#b791ae', primary:'#fff5fb', muted:'#f3d9e8', accent:'#FFA2CC', light:false },
  contrast:       { shell:'#000000', card:'#101010', raised:'#242424', input:'#000000', border:'#b5b5b5', primary:'#ffffff', muted:'#eeeeee', accent:'#FFEA36', light:false },
  paper:          { shell:'#eaf1fa', card:'#ffffff', raised:'#dfe9f5', input:'#ffffff', border:'#6f829b', primary:'#142841', muted:'#3e5069', accent:'#084B8C', light:true },
  terminal:       { shell:'#0b140b', card:'#142415', raised:'#243824', input:'#060d06', border:'#91b587', primary:'#f2ffea', muted:'#d3e9c9', accent:'#A9FF76', light:false },
  // Original matte palettes: quieter surfaces and a separate, less intense
  // solid action color. Text and focus keep the existing high contrast.
  'telegram-night': { shell:'#151e27', card:'#1c2834', raised:'#293947', input:'#111b24', message:'#202d39', border:'#7b8fa2', primary:'#e1e9f1', muted:'#a5b8c6', accent:'#68a9da', action:'#2889da', light:false },
  'graphite-warm': { shell:'#20201e', card:'#292927', raised:'#333430', input:'#1c1c1a', message:'#2e2f2c', border:'#888c81', primary:'#e8e5de', muted:'#b9b9af', accent:'#c4bb9e', action:'#998a68', light:false },
  'sage-matte':    { shell:'#18221f', card:'#222e29', raised:'#2d3b34', input:'#141d19', message:'#26332d', border:'#879d8e', primary:'#e3ebe5', muted:'#b2c5b7', accent:'#8fbea7', action:'#6aab8f', light:false },
};
const hexPattern = /^#[0-9a-f]{6}$/i;
function rgb(hex: string) {
  return [1,3,5].map(i => Number.parseInt(hex.slice(i,i+2),16));
}
function luminance(hex: string) {
  const values = rgb(hex).map(v => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126*values[0] + 0.7152*values[1] + 0.0722*values[2];
}
export function contrastRatio(a:string, b:string) {
  const l = [luminance(a),luminance(b)].sort((x,y)=>y-x);
  return (l[0]+0.05)/(l[1]+0.05);
}
const blend = (from:string,to:string,p:number) => {
  const end = rgb(to);
  return '#'+rgb(from).map((value,i)=>Math.round(value+(end[i]-value)*p).toString(16).padStart(2,'0')).join('');
};

// A fixed color mix can render arbitrary user colors almost invisible.
// Keep hue when possible; move only as far toward the readable endpoint as
// necessary, checking every real background (including notices/hover).
export function readableDockColor(color:string, palette:Palette, min=7):string {
  const valid = hexPattern.test(color) ? color : palette.accent;
  const surfaces = [palette.shell,palette.card,palette.raised,palette.input,palette.message ?? palette.card, ...semanticSurfaces(palette)];
  const end = palette.light ? '#000000' : '#ffffff';
  for(let i=0;i<=100;i++) {
    const candidate=blend(valid,end,i/100);
    if(surfaces.every(bg=>contrastRatio(candidate,bg)>=min)) return candidate;
  }
  return end;
}

function semanticSurfaces(p:Palette){
  return p.light ? ['#dceee4','#f9dfe1'] : ['#203b2e','#49282e'];
}

export function dockTheme(theme:Theme, selectedAccent:string) {
  const p = DOCK_PALETTES[theme] ?? DOCK_PALETTES['amber-glass'];
  const ink = readableDockColor(selectedAccent,p);
  const foreground = (bg:string) => contrastRatio(bg,'#000000') >= contrastRatio(bg,'#ffffff') ? '#000000' : '#ffffff';
  const fg = foreground(ink);
  const action = p.action && typeof selectedAccent === 'string' && selectedAccent.toLowerCase() === p.accent.toLowerCase() ? p.action : ink;
  const actionFg = foreground(action);
  const message = p.message ?? p.card;
  // Dividers between messages are decorative (not control outlines). Keep
  // them quiet during long streams; preserve the high-contrast mode.
  const divider = theme === 'contrast' ? p.border : blend(p.border,message,0.72);
  const panelBorder = theme === 'contrast' ? p.border : blend(p.border,p.card,0.55);
  const [successBg,dangerBg]=semanticSurfaces(p);
  const success = readableDockColor(p.light?'#15643b':'#75dda8',p);
  const danger = readableDockColor(p.light?'#942139':'#ffafbc',p);
  return { p, ink, fg, action, actionFg, message, divider, panelBorder, success, danger, successBg, dangerBg, variables: {
    '--dock-shell':p.shell,'--dock-card':p.card,'--dock-raised':p.raised,'--dock-input':p.input,
    '--dock-border':p.border,'--dock-fg':p.primary,'--dock-muted':p.muted,
    '--dock-message-bg':message,'--dock-divider':divider,'--dock-panel-border':panelBorder,'--dock-button-bg':action,
    '--dock-button-fg':actionFg,'--dock-success-bg':successBg,'--dock-danger-bg':dangerBg,
    // Shared controls/dialogs/empty states inside the dock inherit these
    // local colors instead of the unrelated app-wide theme.
    '--bg-canvas':p.shell,'--bg-surface':p.card,'--bg-surface-solid':p.card,
    '--bg-elevated':p.raised,'--bg-elevated-solid':p.raised,
    '--glass-bg':p.card,'--glass-bg-strong':p.raised,
    '--glass-border':p.border,'--glass-border-strong':p.border,
    '--ob-input':p.input,'--ob-card':p.card,'--ob-inner':p.raised,'--ob-selected':p.raised,
    '--surface-card':p.card,'--surface-panel':p.raised,'--surface-panel-border':p.border,'--surface-chrome':p.shell,
    '--border-subtle':p.border,'--border-strong':p.border,
    '--text-primary':p.primary,'--text-secondary':p.muted,'--text-muted':p.muted,
    '--accent':ink,'--accent-ink':ink,'--accent-bright':ink,'--accent-fg':fg,
    '--accent-soft':p.raised,'--accent-border':ink,
    '--success':success,'--success-soft':successBg,'--success-border':success,
    '--danger':danger,'--danger-soft':dangerBg,'--danger-border':danger,
    '--error-red':danger,'--live-green':success,'--warning':ink,
    '--warning-soft':p.raised,'--warning-border':ink,
  } };
}
