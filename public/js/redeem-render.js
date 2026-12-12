// Shared redeem-action renderer (batch 11): plays one rendered chain
// (server payload shape, see server/redeem-actions.js) inside a stage
// element. Used by the OBS redeem overlay AND the dashboard preview, so
// what the streamer previews is exactly what plays on stream.
// Queue: playQueued() serializes redeems with gap_ms — no overlap.
(function () {
  const POS = {
    center: { justifyContent: 'center', alignItems: 'center' },
    top: { justifyContent: 'center', alignItems: 'flex-start' },
    bottom: { justifyContent: 'center', alignItems: 'flex-end' },
    'top-start': { justifyContent: 'flex-start', alignItems: 'flex-start' },
    'top-end': { justifyContent: 'flex-end', alignItems: 'flex-start' },
    'bottom-start': { justifyContent: 'flex-start', alignItems: 'flex-end' },
    'bottom-end': { justifyContent: 'flex-end', alignItems: 'flex-end' },
  };
  const SIZE = { sm: '34%', md: '52%', lg: '74%', full: '96%' };
  let audioCtx = null;

  // Built-in sounds are synthesized — no audio files to host or break.
  function builtinSound(key, volume) {
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      const t = audioCtx.currentTime;
      const notes = {
        ding: [[1318, 0, .35]], pop: [[520, 0, .12], [780, .07, .12]],
        coin: [[988, 0, .12], [1319, .1, .3]],
        fanfare: [[523, 0, .18], [659, .16, .18], [784, .32, .18], [1047, .48, .45]],
        alert: [[880, 0, .16], [880, .22, .16], [880, .44, .24]],
        chime: [[1047, 0, .3], [1319, .14, .3], [1568, .28, .45]],
      }[key] || [[1318, 0, .35]];
      for (const [freq, at, dur] of notes) {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = key === 'pop' ? 'sine' : 'triangle';
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(Math.max(0.001, volume * 0.5), t + at);
        gain.gain.exponentialRampToValueAtTime(0.001, t + at + dur);
        osc.connect(gain).connect(audioCtx.destination);
        osc.start(t + at); osc.stop(t + at + dur + 0.02);
      }
    } catch { /* audio blocked until user gesture in preview; overlay is fine */ }
  }

  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const renderText = (tpl, ctx) => String(tpl || '')
    .replaceAll('{user}', ctx.user || 'ناشناس')
    .replaceAll('{reward}', ctx.reward || 'جایزه')
    .replaceAll('{input}', ctx.input || '')
    .replaceAll('{cost}', ctx.cost != null ? String(ctx.cost) : '')
    .replace(/\s+/g, ' ').trim();

  function mediaUrl(step) {
    if (step.media_url) return step.media_url;
    if (step.source?.kind === 'upload') return `/api/redeem-media/${step.source.value}`;
    if (step.source?.kind === 'url') return step.source.value;
    return null;
  }

  function layerFor(stage, step) {
    const layer = document.createElement('div');
    layer.className = 'redeem-layer';
    Object.assign(layer.style, POS[step.position] || POS.center);
    stage.append(layer);
    return layer;
  }
  function animateIn(node, anim) {
    node.classList.add(`redeem-anim-${anim || 'pop'}`);
  }
  async function animateOut(node, anim) {
    node.classList.add(`redeem-anim-out-${anim || 'fade'}`);
    await wait(anim === 'none' ? 0 : 320);
    node.remove();
  }

  async function playStep(stage, step, ctx) {
    await wait(step.delay_ms || 0);
    const dur = step.duration_ms || 5000;
    if (step.type === 'sound') {
      if (step.source?.kind === 'builtin') builtinSound(step.source.value, step.volume ?? 0.9);
      else {
        const url = mediaUrl(step);
        if (url) { const a = new Audio(url); a.volume = step.volume ?? 0.9; a.play().catch(() => {}); }
      }
      await wait(Math.min(dur, 15000));
      return;
    }
    if (step.type === 'tts') {
      const text = step.text || renderText(step.template, ctx);
      try {
        const u = new SpeechSynthesisUtterance(text);
        u.lang = /[\u0600-\u06FF]/.test(text) ? 'fa-IR' : 'en-US';
        u.volume = step.volume ?? 0.9;
        speechSynthesis.speak(u);
      } catch { /* no TTS voice in this browser */ }
      const layer = layerFor(stage, step);
      const card = document.createElement('div');
      card.className = 'redeem-text';
      card.textContent = text;
      styleText(card, step);
      layer.append(card); animateIn(card, step.animation_in);
      await wait(dur);
      await animateOut(card, step.animation_out); layer.remove();
      return;
    }
    if (step.type === 'text') {
      const layer = layerFor(stage, step);
      const card = document.createElement('div');
      card.className = 'redeem-text';
      card.textContent = step.text || renderText(step.template, ctx);
      styleText(card, step);
      layer.append(card); animateIn(card, step.animation_in);
      await wait(dur);
      await animateOut(card, step.animation_out); layer.remove();
      return;
    }
    if (step.type === 'image' || step.type === 'video') {
      const url = mediaUrl(step);
      if (!url) return;
      const layer = layerFor(stage, step);
      const node = document.createElement(step.type === 'video' ? 'video' : 'img');
      node.className = 'redeem-media';
      node.style.maxWidth = SIZE[step.size] || SIZE.md;
      node.style.maxHeight = step.size === 'full' ? '96%' : '80%';
      if (step.type === 'video') {
        node.src = url; node.autoplay = true; node.playsInline = true;
        node.volume = step.volume ?? 0.9;
        node.play?.().catch(() => { node.muted = true; node.play?.().catch(() => {}); });
      } else { node.src = url; node.alt = ''; }
      layer.append(node); animateIn(node, step.animation_in);
      await wait(dur);
      await animateOut(node, step.animation_out); layer.remove();
    }
    // chat/webhook steps are server-side; nothing to render.
  }

  function styleText(card, step) {
    const st = step.style || {};
    card.style.fontSize = `${st.font_size || 40}px`;
    card.style.color = st.color || '#FFFFFF';
    const w = st.outline_width ?? 3;
    card.style.textShadow = w > 0
      ? `${w}px 0 0 ${st.outline_color || '#0B0D10'}, -${w}px 0 0 ${st.outline_color || '#0B0D10'}, 0 ${w}px 0 ${st.outline_color || '#0B0D10'}, 0 -${w}px 0 ${st.outline_color || '#0B0D10'}, 0 10px 34px rgba(0,0,0,.55)`
      : '0 10px 34px rgba(0,0,0,.55)';
    if (st.bg) card.style.background = `${st.bg}E6`;
  }

  // Steps with delay run as a timeline: each starts after previous delay;
  // visual steps hold for their duration before the next begins (chain).
  async function playChain(stage, payload) {
    const ctx = {
      user: payload.username, reward: payload.reward_title,
      input: payload.input, cost: payload.cost,
    };
    for (const step of payload.steps || []) {
      if (step.enabled === false) continue;
      await playStep(stage, step, ctx);
    }
  }

  const queues = new WeakMap();
  function playQueued(stage, payload) {
    const prev = queues.get(stage) || Promise.resolve();
    const next = prev.then(async () => {
      await playChain(stage, payload);
      await wait(payload.gap_ms ?? 800);
    }).catch(() => {});
    queues.set(stage, next);
    return next;
  }

  window.PBRedeem = { playChain, playQueued, renderText, builtinSound };
})();
