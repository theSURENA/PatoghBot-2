import { registry, theme, settings } from './registry.mjs';
import { digits } from './format.mjs';
import { mountSandbox } from './sandbox.js';

const $ = (selector) => document.querySelector(selector);
const stage = $('main'),
  card = $('#card'),
  sub = $('#sub'),
  custom = $('#custom');
const demo = location.search === '?sandbox=demo';
let config,
  kind,
  revision,
  box,
  event,
  timer,
  revoked = false,
  offline = false,
  error = '';
let reduced = false;
const invalid = 'لینک این ویجت باطل شده است. از داشبورد لینک جدید را کپی کنید.';

// A four-percent highlight needs only two opacity steps each way.
// Avoid keeping Chromium compositing at the monitor refresh rate while idle.
let pulse;
function updatePulse() {
  clearInterval(pulse);
  const highlight = $('#highlight');
  highlight.style.opacity = '';
  if (document.hidden || stage.hidden || reduced || config?.style === 'bare') return;
  let step = 0;
  pulse = setInterval(() => {
    step = (step + 1) % 4;
    highlight.style.opacity = String(0.96 + Math.abs(2 - step) / 50);
  }, theme.motion.hold / 4);
}
document.addEventListener('visibilitychange', updatePulse);

function notice(text = '') {
  $('aside').textContent = text;
  $('aside').hidden = !text;
}
function showStatus() {
  if (revoked) return notice(invalid);
  if (config && !config.enabled) return notice();
  notice(error || (offline && !event ? 'آفلاین' : ''));
}
function fit() {
  if (!config || stage.hidden) return;
  const { width, height, offsetX, offsetY, textSize } = config;
  const scale = Math.min(innerWidth / width, innerHeight / height);
  stage.style.transform =
    'translate(-50%,-50%) scale(' + scale + ') translate(' + offsetX + 'px,' + offsetY + 'px)';
  for (let size = textSize; size >= 10; size -= 2) {
    stage.style.fontSize = size + 'px';
    if (card.scrollHeight <= card.clientHeight + 1) break;
  }
}
function animate(enter) {
  const effect = enter ? config.animIn : config.animOut;
  if (reduced || effect === 'none') return;
  const from = {
    opacity: 0,
    transform: effect === 'scale' ? 'scale(.96)' : effect === 'slide' ? 'translateY(-12px)' : 'none',
  };
  const to = { opacity: 1, transform: 'none' };
  return card.animate(enter ? [from, to] : [to, from], {
    duration: (enter ? theme.motion.enter : theme.motion.exit) / config.animSpeed,
    easing: theme.motion.easing,
  });
}

function paint() {
  const model = registry.get(kind).render(config, event, (text) => digits(text, config.numerals));
  stage.hidden = !config.enabled || (model.empty && (config.autoHideWhenEmpty || !config.showEmptyState));
  $('strong').textContent = model.empty ? model.emptyLabel : model.title;
  $('b').hidden = event?.source !== 'test';
  sub.textContent = model.subtitle;
  if (box) box.setText(model.subtitle);
  fit();
  updatePulse();
  showStatus();
}
function apply(input, enter) {
  config = settings(kind, input);
  const c = config,
    palette = theme[c.mode];
  const resolve = (value, fallback) => (value === 'inherit' ? fallback : value);
  const accent = resolve(c.accent, palette.accent);
  reduced =
    c.lightMode ||
    c.reducedMotion === 'on' ||
    (c.reducedMotion === 'auto' && matchMedia('(prefers-reduced-motion: reduce)').matches);
  stage.className = [c.style, c.shadow, reduced ? 'static' : ''].join(' ');
  stage.style.width = c.width + 'px';
  stage.style.height = c.height + 'px';
  stage.style.fontFamily = c.font === 'inherit' ? '' : 'Vazirmatn,sans-serif';
  stage.style.color = resolve(c.textColor, palette.text);
  stage.style.justifyContent = { left: 'flex-end', right: 'flex-start' }[c.anchor] || 'center';
  stage.style.alignItems = { top: 'flex-start', bottom: 'flex-end' }[c.anchor] || 'center';
  const glass = c.style === 'glass';
  const bg = resolve(
    c.bgColor,
    c.mode === 'light' ? '#FFFFFF' : c.style === 'block' ? '#0E0E12' : palette.bg,
  );
  const alpha =
    (reduced && glass) || c.style === 'block' || c.mode === 'light'
      ? 1
      : glass
        ? 0.52
        : c.style === 'pill'
          ? 0.8
          : c.bgOpacity;
  for (const [key, value] of Object.entries({
    accent,
    tint: accent + '35',
    surface:
      bg +
      Math.round(255 * alpha)
        .toString(16)
        .padStart(2, '0'),
    radius: ({ glass: 18, pill: 999, block: 4, bare: 0 }[c.style] ?? c.radius) + 'px',
    pad: c.padding + 'px',
  }))
    stage.style.setProperty('--' + key, value);
  box?.destroy();
  box = null;
  custom.hidden = !(c.enabled && (c.customCss || c.customJs));
  sub.hidden = !custom.hidden;
  paint();
  if (!custom.hidden) {
    box = mountSandbox(custom, {
      customCss: c.customCss,
      customJs: c.customJs,
      initialText: sub.textContent,
      settings: { title: c.title, subtitle: c.subtitle, accent },
      onError(message) {
        error = message;
        sub.hidden = false;
        custom.hidden = true;
        showStatus();
      },
      onAlert({ payload }) {
        if (!event && payload?.message) play({ message: payload.message, source: 'manual' });
      },
    });
  }
  if (enter) animate(true);
}
function stop() {
  clearTimeout(timer);
  event = null;
  card.getAnimations().forEach((a) => a.cancel());
  paint();
}
function play(next) {
  stop();
  event = next;
  paint();
  box?.emit(event, sub.textContent);
  animate(true);
  timer = setTimeout(() => {
    const exit = animate(false);
    if (exit) exit.onfinish = stop;
    else stop();
  }, 2760);
}
window.addEventListener('resize', fit);
document.fonts.ready.then(fit);

if (demo) {
  // A demo never opens a source connection or accepts messages from another tab.
  addEventListener('message', ({ origin, source, data }) => {
    if (origin !== location.origin || source !== parent || !registry.has(data?.kind)) return;
    kind = data.kind;
    error = '';
    offline = data.offline;
    apply(data.config, !config);
    if (data.test) play({ source: 'test', kind: 'custom', message: 'این یک پیام آزمایشی است' });
  });
} else {
  // OBS can replace only the fragment without navigating away. Discard all
  // previous stream state before authenticating a different source.
  addEventListener('hashchange', () => location.reload());
  const token = location.hash.slice(1);
  const headers = { Authorization: 'Bearer ' + token };
  const played = new Set();
  let controller,
    retry,
    watchdog,
    attempt = 0,
    lastSeq = 0;
  function revoke() {
    revoked = true;
    clearTimeout(timer);
    box?.destroy();
    stage.hidden = true;
    updatePulse();
    showStatus();
    controller?.abort();
  }
  async function receive(data, signal) {
    if (data.type === 'revoked') return revoke();
    if (data.stream) offline = data.stream.live === false;
    if (data.type === 'snapshot') {
      kind = data.kind;
      revision = data.revision;
      error = '';
      apply(data.config, true);
      attempt = 0;
    } else if (data.type === 'patch' && data.revision === revision + 1) {
      revision = data.revision;
      apply({ ...config, ...data.patch }, false);
    } else if (data.revision !== undefined && data.revision !== revision) {
      throw Error('revision');
    } else if (data.type === 'skip') stop();
    else if (data.type === 'event') {
      if (!played.has(data.seq)) {
        play(data.event);
        lastSeq = data.seq;
        played.add(lastSeq);
        if (played.size > 100) played.delete(played.values().next().value);
      }
      const ack = await fetch('/api/widget-source/ack', {
        method: 'POST',
        credentials: 'omit',
        signal,
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ seq: data.seq }),
      });
      if (ack.status === 401) return revoke();
      if (!ack.ok) throw Error('ack');
    }
    showStatus();
  }
  function pause() {
    clearTimeout(retry);
    clearTimeout(watchdog);
    controller?.abort();
    controller = null;
  }
  async function connect() {
    pause();
    if (revoked || document.hidden) return;
    if (!/^[a-zA-Z0-9_-]{43}$/.test(token)) return revoke();
    const current = (controller = new AbortController());
    const signal = current.signal;
    const arm = () => {
      clearTimeout(watchdog);
      watchdog = setTimeout(() => current.abort(), 35000);
    };
    try {
      arm();
      const response = await fetch('/api/widget-source/events', {
        signal,
        credentials: 'omit',
        headers: { ...headers, 'Last-Event-ID': String(lastSeq) },
        cache: 'no-store',
      });
      if (response.status === 401) return revoke();
      if (!response.ok) throw Error('network');
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      while (!signal.aborted) {
        const { value, done } = await reader.read();
        if (done || signal.aborted) break;
        arm();
        buffer += decoder.decode(value, { stream: true });
        const frames = buffer.split('\n\n');
        buffer = frames.pop();
        for (const frame of frames) {
          if (signal.aborted) break;
          if (frame.startsWith('data:')) await receive(JSON.parse(frame.slice(5)), signal);
        }
      }
    } catch {
      /* retry below, retaining the last good frame */
    }
    if (controller !== current || revoked) return;
    pause();
    error = 'اتصال قطع است. در حال اتصال دوباره…';
    showStatus();
    retry = setTimeout(connect, Math.min(30000, 1000 * 2 ** attempt++));
  }
  addEventListener('online', connect);
  document.addEventListener('visibilitychange', connect);
  connect();
}
