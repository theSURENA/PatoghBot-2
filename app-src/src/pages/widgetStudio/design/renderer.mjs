// رندرر زنده ویجت‌ها داخل sandbox iframe با پشتیبانی کامل از تم، اسکین، قاب، بافت، ذرات و مدل‌های چیدمان

import { digits, hexToRgba, isHexColor, seededRandom } from '../../../../../public/widget-engine/format.mjs';
import { cssFontStack, ensureFont, fontWeight } from '../../../../../public/widget-engine/fonts.mjs';
import { PARTICLE_TEXTURES } from './decor.mjs';
import { normalizeModel } from './models.mjs';
import { theme as defaultTheme, getTheme } from './themes.mjs';
import { settings } from '../../../../../public/widget-engine/registry.mjs';
import { playSound } from '../../../../../public/widget-engine/audio.mjs';

const EVENT_LABELS = {
  follow: ['فالو جدید', 'ممنون از همراهی شما در پاتوق!'],
  sub: ['سابسکرایب جدید', 'خوش اومدی به جمع ویژه استریم'],
  gift: ['ساب هدیه', 'یک اشتراک هدیه برای جامعه کانال'],
  donation: ['حمایت مالی', 'سپاس از حمایت گرمت · ۵۰٬۰۰۰ تومان'],
  raid: ['رید تازه', 'بچه‌های مهمون خوش اومدید!'],
  reward: ['جایزه چنل‌پوینت', 'پخش جلوه ویژه روی استریم'],
};

const ICON_MAP = {
  W00: '✦', W01: '★', W02: '◆', W04: '♫', W05: '◎', W06: '≡',
  W11: '◷', W17: '⏱', W17c: '◷', W30: '“', W31: '✎', W32: '⟨⟩',
  W33: '▣', W37: '❋', W38: '◉', W40: '⊞', W41: '▤', W42: '♪',
  W44: '●', W45: '◈', scene: '▦',
};

const densityScale = (d) => (d === 'compact' ? 0.78 : d === 'roomy' ? 1.28 : 1);

function clearNode(el) {
  while (el.firstChild) el.removeChild(el.firstChild);
}

function h(tag, cls, text) {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text != null) el.textContent = text;
  return el;
}

function resolvePalette(config) {
  const t = getTheme(config.theme) || defaultTheme;
  const base = config.mode === 'light' && t.light ? t.light : t.dark || defaultTheme.dark;
  const c = config.colors || {};
  const pick = (v, fallback) => (v && v !== 'inherit' && isHexColor(v) ? v : fallback);
  return {
    bg: pick(c.background, pick(config.bgColor, base.bg)),
    text: pick(c.text, pick(config.textColor, base.text)),
    muted: pick(c.muted, base.muted || hexToRgba(base.text, 0.7)),
    accent: pick(c.accent, pick(config.accent, base.accent)),
    secondary: pick(c.secondary, base.secondary || base.accent),
    tertiary: pick(c.tertiary, base.tertiary || base.secondary || base.accent),
    border: pick(c.border, base.border || hexToRgba(base.accent, 0.4)),
    progress: pick(c.progress, pick(c.accent, pick(config.accent, base.accent))),
    glow: pick(c.glow, pick(c.accent, base.glow || base.accent)),
    onAccent: pick(c.onAccent, base.onAccent || '#111111'),
    shadow: pick(c.shadow, base.shadow || '#000000'),
  };
}

function applyCustomCss(rawCss) {
  let tag = document.getElementById('ws-user-css');
  if (!tag) {
    tag = document.createElement('style');
    tag.id = 'ws-user-css';
    document.head.appendChild(tag);
  }
  const clean = String(rawCss || '').trim().slice(0, 4000);
  if (!clean) {
    tag.textContent = '';
    return;
  }
  // قرنطینه ساده CSS داخل .w-root
  tag.textContent = clean.replace(/(^|\})\s*([^{}]+)\{/g, (_, brace, sel) => {
    const scoped = sel
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .map((s) => (s.startsWith('.w-root') || s.startsWith('#output') ? s : `.w-root ${s}`))
      .join(', ');
    return `${brace} ${scoped} {`;
  });
}

function buildModelBody(kind, model, config, pal, state) {
  const num = (v) => digits(v, config.numerals || 'fa');
  const mediaPos = config.layout?.mediaPosition || 'start';
  const rowCls =
    mediaPos === 'top' ? 'w-row w-row--top' : mediaPos === 'end' ? 'w-row w-row--end' : 'w-row';
  const frag = document.createDocumentFragment();
  const titleText = config.title || 'ویجت پاتوق';
  const subText = config.subtitle || '';

  const makeTitle = (text, cls = 'w-title') => {
    const t = h('h2', cls, text);
    if (config.typography?.outline) t.classList.add('w-text-outline');
    if (config.typography?.textBg) t.classList.add('w-text-bg');
    if (config.typography?.fill?.enabled) {
      t.classList.add('w-text-fill');
      const g = config.typography.fill;
      t.style.setProperty('--w-text-fill-bg', `linear-gradient(${g.angle ?? 90}deg, ${g.from || pal.accent}, ${g.to || pal.secondary})`);
    }
    return t;
  };

  if (kind === 'scene') {
    const box = h('div', 'w-scene');
    const layers = Array.isArray(config.layers) && config.layers.length
      ? config.layers
      : [
          { kind: 'W05', name: 'هدف دونیت', x: 520, y: 80, w: 880, h: 160 },
          { kind: 'W01', name: 'آلرت زنده', x: 640, y: 380, w: 640, h: 240 },
          { kind: 'W38', name: 'جعبه چت', x: 60, y: 260, w: 360, h: 680 },
          { kind: 'W17c', name: 'زمان‌سنج', x: 1480, y: 80, w: 340, h: 150 },
        ];
    for (const l of layers.slice(0, 12)) {
      if (l.hidden) continue;
      const el = h('div', 'w-scene-layer', l.name || l.kind);
      el.style.left = `${(l.x / (config.width || 1920)) * 100}%`;
      el.style.top = `${(l.y / (config.height || 1080)) * 100}%`;
      el.style.width = `${Math.max(8, (l.w / (config.width || 1920)) * 100)}%`;
      el.style.height = `${Math.max(10, (l.h / (config.height || 1080)) * 100)}%`;
      box.appendChild(el);
    }
    frag.appendChild(box);
    return frag;
  }

  // آلرت‌ها (W01 / W02)
  if (kind === 'W01' || kind === 'W02') {
    const [evTitle, evSub] = EVENT_LABELS[state.eventType] || EVENT_LABELS.donation;
    if (model === 'center-big') {
      const wrap = h('div', 'w-row w-row--top');
      wrap.appendChild(h('span', 'w-badge', kind === 'W02' ? 'حمایت ویژه' : evTitle));
      wrap.appendChild(makeTitle(titleText));
      wrap.appendChild(h('p', 'w-subtitle', subText || evSub));
      frag.appendChild(wrap);
      return frag;
    }
    if (model === 'badge') {
      const row = h('div', 'w-row');
      row.appendChild(h('div', 'w-icon-box', ICON_MAP[kind]));
      const g = h('div', 'w-grow');
      g.appendChild(h('span', 'w-badge', evTitle));
      g.appendChild(makeTitle(titleText));
      row.appendChild(g);
      frag.appendChild(row);
      return frag;
    }
    if (model === 'hud-side') {
      frag.appendChild(h('span', 'w-badge', `SYS // ${evTitle}`));
      const row = h('div', rowCls);
      row.appendChild(h('div', 'w-icon-box', '◈'));
      const g = h('div', 'w-grow');
      g.appendChild(makeTitle(titleText));
      g.appendChild(h('p', 'w-subtitle', subText || evSub));
      row.appendChild(g);
      frag.appendChild(row);
      return frag;
    }
    const row = h('div', model === 'card' ? 'w-row w-row--top' : rowCls);
    row.appendChild(h('div', 'w-icon-box', model === 'comic' ? '⚡' : ICON_MAP[kind]));
    const g = h('div', 'w-grow');
    g.appendChild(h('span', 'w-badge', evTitle));
    g.appendChild(makeTitle(titleText));
    g.appendChild(h('p', 'w-subtitle', subText || evSub));
    row.appendChild(g);
    frag.appendChild(row);
    return frag;
  }

  // هدف دونیت (W05) با ۷ مدل واقعی
  if (kind === 'W05') {
    const target = Math.max(1, Number(config.options?.target) || 1000000);
    const total = state.actualGoal ? Number(state.total) || 0 : Math.round(target * 0.64);
    const pct = Math.min(100, Math.round((total / target) * 100));
    const unit = config.options?.unit || 'تومان';
    const metaText = `${num(total.toLocaleString('en-US'))} / ${num(target.toLocaleString('en-US'))} ${unit} (${num(pct)}٪)`;

    if (model === 'ring') {
      const wrap = h('div', 'w-ring-wrap');
      const ring = h('div', 'w-ring');
      ring.style.setProperty('--pct', String(pct));
      ring.appendChild(h('span', '', `${num(pct)}٪`));
      wrap.appendChild(ring);
      const g = h('div', 'w-grow');
      g.appendChild(makeTitle(titleText));
      g.appendChild(h('p', 'w-subtitle', metaText));
      wrap.appendChild(g);
      frag.appendChild(wrap);
      return frag;
    }
    if (model === 'thermo') {
      const wrap = h('div', 'w-thermo');
      const tube = h('div', 'w-thermo-tube');
      const fill = h('div', 'w-thermo-fill');
      fill.style.height = `${Math.max(8, pct)}%`;
      tube.appendChild(fill);
      wrap.appendChild(tube);
      const g = h('div', 'w-grow');
      g.appendChild(h('span', 'w-badge', `${num(pct)}٪`));
      g.appendChild(makeTitle(titleText));
      g.appendChild(h('p', 'w-subtitle', metaText));
      wrap.appendChild(g);
      frag.appendChild(wrap);
      return frag;
    }

    const head = h('div', 'w-row');
    head.appendChild(makeTitle(titleText, 'w-title w-grow'));
    head.appendChild(h('span', 'w-badge', `${num(pct)}٪`));
    frag.appendChild(head);

    if (model === 'segmented') {
      const segs = h('div', 'w-segments');
      for (let i = 0; i < 10; i++) segs.appendChild(h('i', 'w-seg' + (i < Math.round(pct / 10) ? ' is-on' : '')));
      frag.appendChild(segs);
    } else if (model === 'blocks') {
      const blks = h('div', 'w-blocks');
      for (let i = 0; i < 12; i++) blks.appendChild(h('i', 'w-block-unit' + (i < Math.round((pct / 100) * 12) ? ' is-on' : '')));
      frag.appendChild(blks);
    } else {
      const track = h('div', 'w-bar-track');
      if (model === 'pill') track.style.height = '18px';
      const fill = h('div', 'w-bar-fill');
      fill.style.width = `${pct}%`;
      track.appendChild(fill);
      frag.appendChild(track);
    }
    frag.appendChild(h('p', 'w-subtitle', metaText));
    return frag;
  }

  // آخرین رویدادها / برترین‌ها (W06)
  if (kind === 'W06') {
    frag.appendChild(makeTitle(titleText));
    const sample = [
      ['حامی یکم', '۲۵۰٬۰۰۰ تومان'],
      ['همراه دوم', '۱۲۰٬۰۰۰ تومان'],
      ['بیننده سوم', '۵۰٬۰۰۰ تومان'],
    ];
    if (model === 'podium') {
      const pod = h('div', 'w-podium');
      [sample[1], sample[0], sample[2]].forEach((row, idx) => {
        const rank = idx === 1 ? '1' : idx === 0 ? '2' : '3';
        const card = h('div', 'w-pod' + (rank === '1' ? ' w-pod--1' : ''));
        card.appendChild(h('b', '', rank === '1' ? '🥇' : rank === '2' ? '🥈' : '🥉'));
        card.appendChild(h('div', '', row[0]));
        card.appendChild(h('small', 'w-subtitle', num(row[1])));
        pod.appendChild(card);
      });
      frag.appendChild(pod);
      return frag;
    }
    if (model === 'dock') {
      const dock = h('div', 'w-dock');
      sample.forEach((r) => dock.appendChild(h('span', 'w-dock-chip', `${r[0]} · ${num(r[1])}`)));
      frag.appendChild(dock);
      return frag;
    }
    const list = h('div', 'w-chat-list');
    sample.forEach((r, i) => {
      const item = h('div', 'w-msg');
      item.style.background = model === 'cards' ? 'rgba(255,255,255,0.06)' : 'transparent';
      item.style.borderInlineStart = model === 'timeline' ? `3px solid ${pal.accent}` : 'none';
      item.appendChild(h('b', '', `${num(i + 1)}. ${r[0]}`));
      item.appendChild(document.createTextNode(num(r[1])));
      list.appendChild(item);
    });
    frag.appendChild(list);
    return frag;
  }

  // جعبه چت (W38) با ۶ مدل واقعی
  if (kind === 'W38') {
    frag.appendChild(makeTitle(titleText));
    const list = h('div', `w-chat-list w-chat--${model}`);
    const msgs = [
      ['بیننده', 'این تم جدید خیلی خفنه!'],
      ['همراه', 'فونت و قابش عالی در اومده'],
      ['مهمان', 'سلام به همه بچه‌های پاتوق'],
    ];
    msgs.forEach(([u, m], i) => {
      const item = h('div', 'w-msg');
      const prefix = model === 'terminal' ? '> ' : model === 'hud-lines' ? `0${i + 1} · ` : '';
      item.appendChild(h('b', '', `${prefix}${u}:`));
      item.appendChild(document.createTextNode(m));
      list.appendChild(item);
    });
    frag.appendChild(list);
    return frag;
  }

  // زمان‌سنج (W17 / W17c)
  if (kind === 'W17' || kind === 'W17c') {
    if (model === 'flip') {
      frag.appendChild(h('p', 'w-subtitle', titleText));
      const row = h('div', 'w-flip-row');
      ['01', '24', '38'].forEach((v) => row.appendChild(h('span', 'w-flip-card', num(v))));
      frag.appendChild(row);
      return frag;
    }
    if (model === 'eye') {
      const row = h('div', 'w-row');
      row.appendChild(h('span', 'w-badge', '● زنده'));
      row.appendChild(makeTitle(num('01:24:38')));
      frag.appendChild(row);
      return frag;
    }
    frag.appendChild(h('p', 'w-subtitle', titleText));
    frag.appendChild(h('div', 'w-timer-num', num('01:24:38')));
    return frag;
  }

  // پخش‌کننده صدا / موزیک (W42)
  if (kind === 'W42') {
    const row = h('div', 'w-row');
    if (model === 'vinyl') {
      row.appendChild(h('div', 'w-vinyl'));
    } else if (model === 'neon') {
      const eq = h('div', 'w-eq');
      for (let i = 0; i < 4; i++) eq.appendChild(h('i'));
      row.appendChild(eq);
    } else {
      row.appendChild(h('div', 'w-icon-box', model === 'cassette' ? '▭' : '♪'));
    }
    const g = h('div', 'w-grow');
    g.appendChild(makeTitle(titleText));
    g.appendChild(h('p', 'w-subtitle', subText || 'آماده پخش در صحنه استریم'));
    row.appendChild(g);
    frag.appendChild(row);
    return frag;
  }

  // سایر ویجت‌ها (W00, W04, W11, W30, W31, W32, W33, W37, W40, W41, W44, W45)
  const row = h('div', rowCls);
  if (model !== 'minimal' && model !== 'raw') {
    row.appendChild(h('div', 'w-icon-box', ICON_MAP[kind] || '✦'));
  }
  const g = h('div', 'w-grow');
  if (kind === 'W45') {
    g.appendChild(h('span', 'w-badge', getTheme(config.theme)?.nameFa || config.theme));
  }
  g.appendChild(makeTitle(titleText));
  if (subText || kind !== 'W00') {
    g.appendChild(
      h(
        'p',
        'w-subtitle',
        subText ||
          (kind === 'W44'
            ? 'اتصال پایدار · صف آماده پخش'
            : kind === 'W37'
              ? 'بسته مناسبتی هماهنگ با تم'
              : 'پیش‌نمایش زنده اتاق کنترل')
      )
    );
  }
  row.appendChild(g);
  frag.appendChild(row);
  return frag;
}

function renderParticles(container, textureCfg, pal, reduced, seed) {
  if (!textureCfg || !PARTICLE_TEXTURES.has(textureCfg.style)) return;
  if (reduced || !textureCfg.amount) return;
  const count = Math.min(18, Math.max(0, Math.round(textureCfg.amount * 3)));
  const rand = seededRandom(seed + ':' + textureCfg.style);
  for (let i = 0; i < count; i++) {
    const p = h('span', `w-particle w-particle--${textureCfg.style}`);
    p.style.left = `${Math.round(rand() * 96)}%`;
    p.style.top = `${Math.round(rand() * 88)}%`;
    p.style.animationDelay = `${(-rand() * 5).toFixed(2)}s`;
    if (textureCfg.color) p.style.background = textureCfg.color;
    container.appendChild(p);
  }
}

export function renderWidget(target, payload = {}) {
  const kind = payload.kind || 'W00';
  const cfg = settings(kind, payload.config || {});
  const pal = resolvePalette(cfg);
  const model = normalizeModel(kind, cfg.layout?.model);
  const reduced =
    cfg.reducedMotion === 'on' ||
    (cfg.reducedMotion !== 'off' && matchMedia('(prefers-reduced-motion: reduce)').matches);

  ensureFont(cfg.font, document, cfg.typography?.weight);
  applyCustomCss(cfg.customCss);

  clearNode(target);

  const root = h('div', 'w-root');
  if (cfg.customClass) root.className += ' ' + String(cfg.customClass).replace(/[^\w\- ]/g, '');
  root.classList.add(`w-style--${cfg.style || 'glass'}`);
  if (cfg.decor?.edge && cfg.decor.edge !== 'none') root.classList.add(`w-edge--${cfg.decor.edge}`);
  if (cfg.layout?.flip) root.classList.add('w-flip');
  if (reduced) root.classList.add('w-reduced');

  const enterAnim = cfg.animation?.enter || cfg.animIn || 'fade';
  const idleAnim = cfg.animation?.idle || 'none';
  if (!reduced && enterAnim !== 'none') root.classList.add(`w-enter--${enterAnim}`);
  if (!reduced && idleAnim !== 'none') root.classList.add(`w-idle--${idleAnim}`);

  // متغیرهای CSS نسخه ۲
  const bgFinal = cfg.backgroundGradient?.enabled
    ? `linear-gradient(${cfg.backgroundGradient.angle ?? 135}deg, ${hexToRgba(cfg.backgroundGradient.from || pal.bg, cfg.bgOpacity ?? 0.9)}, ${hexToRgba(cfg.backgroundGradient.to || pal.secondary, cfg.bgOpacity ?? 0.9)})`
    : hexToRgba(pal.bg, cfg.bgOpacity ?? 0.88);
  const barFill = cfg.progressGradient?.enabled
    ? `linear-gradient(${cfg.progressGradient.angle ?? 90}deg, ${cfg.progressGradient.from || pal.accent}, ${cfg.progressGradient.to || pal.secondary})`
    : pal.progress;

  const setVar = (k, v) => root.style.setProperty(k, String(v));
  setVar('--w-font', cssFontStack(cfg.font));
  setVar('--w-bg', pal.bg);
  setVar('--w-bg-final', bgFinal);
  setVar('--w-text', pal.text);
  setVar('--w-muted', pal.muted);
  setVar('--w-accent', pal.accent);
  setVar('--w-secondary', pal.secondary);
  setVar('--w-tertiary', pal.tertiary);
  setVar('--w-on-accent', pal.onAccent);
  setVar('--w-border', pal.border);
  setVar('--w-progress', pal.progress);
  setVar('--w-bar-fill', barFill);
  setVar('--w-glow', pal.glow);
  setVar('--w-shadow', pal.shadow);
  setVar('--w-title-size', `${cfg.textSize || 18}px`);
  setVar('--w-weight', fontWeight(cfg.font,cfg.typography?.weight));
  setVar('--w-line-height', cfg.typography?.lineHeight || 1.5);
  setVar('--w-align', cfg.typography?.align || 'start');
  setVar('--w-transform', cfg.typography?.transform || 'none');
  setVar('--w-padding', `${cfg.padding ?? 16}px`);
  setVar('--w-density', densityScale(cfg.layout?.density));
  setVar('--w-media-scale', cfg.layout?.mediaSize ?? 1);
  setVar('--w-border-width', `${cfg.shape?.borderWidth ?? 1}px`);
  setVar('--w-border-style', cfg.shape?.borderStyle || 'solid');
  setVar('--w-clip', `${cfg.shape?.clip ?? 0}px`);
  setVar('--w-blur', cfg.style === 'glass' ? `${cfg.decor?.backdropBlur ?? 12}px` : '0px');
  setVar('--w-enter-ms', reduced ? '1ms' : `${Math.round(480 / (cfg.animation?.speed || 1))}ms`);
  setVar('--w-frame-color', cfg.frame?.color || pal.accent);
  setVar('--w-frame-thickness', `${cfg.frame?.thickness ?? 2}px`);
  setVar('--w-frame-inset', `${cfg.frame?.inset ?? 0}px`);
  setVar('--w-texture-color', cfg.texture?.color || pal.tertiary);
  setVar('--w-texture-opacity', cfg.texture?.opacity ?? 0.14);
  setVar('--w-texture-scale', cfg.texture?.scale ?? 1);
  setVar('--w-texture-speed', cfg.texture?.speed ?? 1);
  setVar('--w-pattern-color', pal.tertiary);
  setVar('--w-pattern-opacity', cfg.decor?.pattern && cfg.decor.pattern !== 'none' ? 0.14 : 0);

  if (cfg.typography?.glow?.color) {
    setVar('--w-text-shadow', `0 0 ${cfg.typography.glow.blur ?? 12}px ${cfg.typography.glow.color}`);
  } else if (cfg.typography?.shadow) {
    setVar('--w-text-shadow', '0 2px 8px rgba(0, 0, 0, 0.45)');
  }

  const surface = h('div', 'w-surface');
  if (Array.isArray(cfg.shape?.corners)) {
    surface.style.borderRadius = cfg.shape.corners.map((n) => `${n}px`).join(' ');
  } else {
    surface.style.borderRadius = `${cfg.radius ?? 16}px`;
  }
  if (cfg.shape?.hardShadow) {
    const hs = cfg.shape.hardShadow;
    surface.style.boxShadow = `${hs.x ?? 4}px ${hs.y ?? 4}px ${hs.blur ?? 0}px ${hs.color || '#000000aa'}`;
  } else if (cfg.shadow === 'none') {
    surface.style.boxShadow = 'none';
  } else if (cfg.shadow === 'strong') {
    surface.style.boxShadow = `0 18px 46px rgba(0, 0, 0, 0.65)`;
  }

  // ۱. هاله
  if (cfg.decor?.glow && cfg.decor.glow !== 'none') {
    const glow = h('div', `w-glow-layer w-glow--${cfg.decor.glow}`);
    glow.setAttribute('aria-hidden', 'true');
    root.appendChild(glow);
  }

  // ۲. الگو
  if (cfg.decor?.pattern && cfg.decor.pattern !== 'none') {
    const pat = h('div', `w-pattern w-pattern--${cfg.decor.pattern}`);
    pat.setAttribute('aria-hidden', 'true');
    surface.appendChild(pat);
  }

  // ۳. بافت و ذرات
  if (cfg.texture?.style && cfg.texture.style !== 'none') {
    const tex = h('div', `w-texture w-texture--${cfg.texture.style}`);
    if (cfg.texture.animated && !reduced) tex.classList.add('w-texture--animated');
    tex.setAttribute('aria-hidden', 'true');
    surface.appendChild(tex);

    if (PARTICLE_TEXTURES.has(cfg.texture.style)) {
      const pLayer = h('div', 'w-particles');
      pLayer.setAttribute('aria-hidden', 'true');
      renderParticles(pLayer, cfg.texture, pal, reduced, kind + ':' + (cfg.theme || 'amber'));
      surface.appendChild(pLayer);
    }
  }

  // ۴. قاب
  if (cfg.frame?.style && cfg.frame.style !== 'none') {
    const fr = h('div', `w-frame w-frame--${cfg.frame.style}`);
    if (cfg.frame.animated && !reduced) fr.classList.add('w-frame--animated');
    fr.setAttribute('aria-hidden', 'true');
    if (cfg.frame.corners) {
      ['tl', 'tr', 'bl', 'br'].forEach((c) => fr.appendChild(h('i', `w-frame__corner w-frame__corner--${c}`)));
    }
    surface.appendChild(fr);
  }

  // ۵. ریل کناری
  if (cfg.decor?.rail && cfg.decor.rail !== 'none') {
    const edge = cfg.decor.railEdge || 'start';
    const rail = h('div', `w-decor__rail w-decor__rail--${edge} w-decor__rail--${cfg.decor.rail}`);
    rail.setAttribute('aria-hidden', 'true');
    surface.appendChild(rail);
  }

  // ۶. محتوای اصلی
  const inner = h('div', 'w-inner');
  inner.appendChild(buildModelBody(kind, model, cfg, pal, payload));
  surface.appendChild(inner);

  if (payload.test) {
    root.appendChild(h('span', 'w-test-pill', 'TEST'));
    if (!payload.muted && cfg.options?.sound && cfg.options.sound !== 'خاموش') {
      playSound(cfg.options.sound, cfg.options.volume ?? 0.45);
    }
  }

  root.appendChild(surface);
  target.appendChild(root);
}
