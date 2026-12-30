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
    const oscillators = [];
    if (volume === 0) return () => {};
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
        osc.start(t + at); osc.stop(t + at + dur + 0.02); oscillators.push(osc);
      }
    } catch { /* audio blocked until user gesture in preview; overlay is fine */ }
    return () => { for (const osc of oscillators) { try { osc.stop(); } catch {} } };
  }

  const wait = (ms, signal) => new Promise((resolve) => {
    if (signal?.aborted) return resolve();
    const done = () => { clearTimeout(timer); signal?.removeEventListener('abort', done); resolve(); };
    const timer = setTimeout(done, ms);
    signal?.addEventListener('abort', done, { once: true });
  });
  const renderText = (tpl, ctx) => String(tpl || '')
    .replaceAll('{user}', ctx.user || 'ناشناس')
    .replaceAll('{name}', ctx.name || ctx.user || 'ناشناس')
    .replaceAll('{amount}', ctx.amount != null ? String(ctx.amount) : (ctx.cost != null ? String(ctx.cost) : ''))
    .replaceAll('{message}', ctx.message ?? ctx.input ?? '')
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
    layer.style.direction = 'ltr';
    Object.assign(layer.style, POS[step.position] || POS.center);
    stage.append(layer);
    return layer;
  }
  function animateIn(node, anim) {
    node.classList.add(`redeem-anim-${anim || 'pop'}`);
  }
  async function animateOut(node, anim, signal) {
    if (signal?.aborted) return;
    node.classList.add(`redeem-anim-out-${anim || 'fade'}`);
    await wait(anim === 'none' ? 0 : 320, signal);
  }
  async function playStep(stage, step, ctx, options) {
    const { signal, onError } = options;
    await wait(step.delay_ms || 0, signal);
    if (signal?.aborted) return;
    const dur = step.duration_ms || 5000;
    let layer, media, stopSound, utterance;
    const error = (msg) => { if (!signal?.aborted) onError?.(msg); };
    try {
      if (step.type === 'sound') {
        if (step.source?.kind === 'builtin') stopSound = builtinSound(step.source.value, step.volume ?? 0.9);
        else {
          const url = mediaUrl(step);
          if (!url) { error('فایل صدا انتخاب نشده است.'); return; }
          media = new Audio(url);
          media.volume = step.volume ?? 0.9;
          media.addEventListener('error', () => error('فایل صدا قابل پخش نیست.'), {once:true});
          media.play().catch(() => error('پخش صدا انجام نشد؛ فایل و تنظیمات مرورگر را بررسی کنید.'));
        }
        await wait(dur, signal);
        return;
      }
      if (step.type === 'text' && step.style?.alert && Number.isFinite(ctx.amount)) {
        // This is the existing W01 visual renderer in its local relay mode.
        // No real widget source token, stream subscription or network event.
        const started=Date.now();
        const module=await import(/* @vite-ignore */ '/js/donation-alert.mjs').catch(()=>null);
        const config=module?.donationAlertConfig(step.style.alert,dur);
        if(config && !signal?.aborted) {
          layer=layerFor(stage,step);
          const frame=document.createElement('iframe');
          frame.title='آلرت حمایت';frame.referrerPolicy='no-referrer';
          frame.allow='autoplay';
          const width={sm:'32%',md:'58%',lg:'80%',full:'100%'}[step.size]||'58%';
          Object.assign(frame.style,{width,height:step.size==='full'?'100%':'48%',border:'0',background:'transparent',colorScheme:'normal'});
          const ready=new Promise(resolve=>{
            frame.addEventListener('load',()=>resolve(true),{once:true});
            frame.addEventListener('error',()=>resolve(false),{once:true});
          });
          frame.src='/widget-engine/?sandbox=demo';
          layer.append(frame);
          const loaded=await Promise.race([ready,wait(2500,signal).then(()=>false)]);
          if(signal?.aborted)return;
          if(loaded && frame.contentWindow && frame.contentDocument?.querySelector('#card')){
            const post=data=>frame.contentWindow?.postMessage(data,location.origin);
            post({kind:'W01',config,scenario:'empty',muted:true,eventType:'donation'});
            post({kind:'W01',relay:true,muted:false,event:{
              kind:'donation',source:'donation-gif',at:Date.now(),actor:{displayName:String(ctx.name||ctx.user||'ناشناس').slice(0,120)},
              amount:{value:ctx.amount,currency:'IRT'},message:String(ctx.message||'').slice(0,300),
            }});
            await wait(Math.max(0,dur-(Date.now()-started)),signal);
            await animateOut(frame,step.animation_out,signal);
            return;
          }
          layer.remove();layer=null;
          error('تم حمایت بارگیری نشد؛ متن جایگزین نمایش داده می‌شود.');
        }
      }
      if (step.type === 'tts' || step.type === 'text') {
        const text = step.text || renderText(step.template, ctx);
        if (step.type === 'tts') {
          try {
            utterance = new SpeechSynthesisUtterance(text);
            utterance.lang = /[\u0600-\u06FF]/.test(text) ? 'fa-IR' : 'en-US';
            utterance.volume = step.volume ?? 0.9;
            utterance.onerror = () => error('خوانش صوتی در این مرورگر در دسترس نیست یا پخش نشد.');
            speechSynthesis.speak(utterance);
          } catch { error('خوانش صوتی در این مرورگر در دسترس نیست.'); }
        }
        layer = layerFor(stage, step);
        const card = document.createElement('div');
        card.className = 'redeem-text'; card.dir = 'auto'; card.textContent = text;
        styleText(card, step);
        layer.append(card); animateIn(card, step.animation_in);
        await wait(dur, signal);
        await animateOut(card, step.animation_out, signal);
        return;
      }
      if (step.type === 'image' || step.type === 'video') {
        const url = mediaUrl(step);
        if (!url) { error('فایل تصویر یا ویدیو انتخاب نشده است.'); return; }
        layer = layerFor(stage, step);
        const node = document.createElement(step.type === 'video' ? 'video' : 'img');
        node.className = 'redeem-media';
        node.style.width = SIZE[step.size] || SIZE.md;
        node.style.maxWidth = '100%';
        node.style.maxHeight = step.size === 'full' ? '96%' : '80%';
        if (step.media_layout) {
          const {x,y,width,height,fit} = step.media_layout;
          // Same percent box as the editor, independent of canvas resolution.
          Object.assign(layer.style,{inset:'auto',left:x+'%',top:y+'%',width:width+'%',height:height+'%',padding:'0',overflow:'hidden'});
          Object.assign(node.style,{width:'100%',height:'100%',maxWidth:'100%',maxHeight:'100%',objectFit:fit==='cover'?'cover':'contain',borderRadius:'0',boxShadow:'none'});
        }
        node.addEventListener('error', () => error('رسانه بارگیری یا پخش نشد.'), {once:true});
        if (step.type === 'video') {
          media = node;
          node.src = url; node.playsInline = true; node.volume = step.volume ?? 0.9;
          node.play().catch(() => { if (signal?.aborted) return; node.muted = true; node.play().catch(() => error('ویدیو قابل پخش نیست.')); });
        } else { node.src = url; node.alt = ''; }
        layer.append(node); animateIn(node, step.animation_in);
        await wait(dur, signal);
        await animateOut(node, step.animation_out, signal);
      }
    } finally {
      if (media) { media.pause(); media.removeAttribute('src'); media.load(); }
      if (utterance) { try { speechSynthesis.cancel(); } catch {} }
      stopSound?.();
      layer?.remove();
    }
  }

  function styleText(card, step) {
    const st = step.style || {};
    card.style.fontSize = `${st.font_size || 40}px`;
    card.style.color = st.color || '#FFFFFF';
    const w = st.outline_width ?? 3;
    card.style.textShadow = w > 0
      ? `${w}px 0 0 ${st.outline_color || '#0B0D10'}, -${w}px 0 0 ${st.outline_color || '#0B0D10'}, 0 ${w}px 0 ${st.outline_color || '#0B0D10'}, 0 -${w}px 0 ${st.outline_color || '#0B0D10'}, 0 10px 34px rgba(0,0,0,.55)`
      : '0 10px 34px rgba(0,0,0,.55)';
    if(st.font) card.style.fontFamily={Vazirmatn:'Vazirmatn',Dastkhat:'Dastkhat',Anton:'Anton',Tahoma:'Tahoma'}[st.font]+',Vazirmatn,Tahoma,sans-serif';
    if(st.weight)card.style.fontWeight=String(st.weight);
    if(st.line_height)card.style.lineHeight=String(st.line_height);
    if(['start','center','end'].includes(st.align))card.style.textAlign=st.align;
    if(st.transparent)card.style.background='transparent';
    else if (st.bg) card.style.background = `${st.bg}E6`;
  }

  // Steps with delay run as a timeline: each starts after previous delay;
  // visual steps hold for their duration before the next begins (chain).
  async function playChain(stage, payload, options = {}) {
    const ctx = {
      user: payload.username, reward: payload.reward_title,
      input: payload.input, cost: payload.cost, name: payload.donor, amount: payload.amount, message: payload.message,
    };
    for (const [index, step] of (payload.steps || []).entries()) {
      if (options.signal?.aborted) break;
      if (step.enabled === false) continue;
      options.onStep?.(index);
      await playStep(stage, step, ctx, options);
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
