import {canvasViewportBox} from './geometry.mjs';
import {outputFit} from './output-fit.mjs';
import {gradientCss,gradientStops,gradientStopCss,gradientHasAlpha} from './registry.mjs';
import {beginFlow} from '../widget-flow/motion.mjs';
import {hasEmotes} from '../widget-gaming/instruments.mjs';
import {configure} from '../widget-gaming/stage.mjs';
import {emblem} from '../widget-gaming/graphics.mjs';
import {setup} from '../widget-gaming/effects.mjs';
import { artFor, finishFor, liquidCompatible } from './collection.mjs';
import {illustrate} from './landscapes.mjs';
import { cssFontStack, ensureFont, fontWeight } from './fonts.mjs';
import { digits, isHexColor, alignText } from './format.mjs';
import { inSeason } from './timers.mjs';
import { playbackRule } from './catalog.mjs';
import { createDisplay } from './display.mjs';
import { families } from './themes.mjs';
import { registry, theme, settings } from './registry.mjs';
import { mountSandbox } from './sandbox.js';

const $ = (selector) => document.querySelector(selector);
const stage = $('main'),
  card = $('#card'),
  sub = $('#sub'),
  custom = $('#custom');
const demo = location.search === '?sandbox=demo';
// Existing source URLs retain their scaling and offsets. The opt-in query
// carries no credentials; the existing private token stays in the fragment.
const canvasOutput = !demo && new URLSearchParams(location.search).get('canvas')==='1';
const fixture = {};
const display = createDisplay(stage, card, $('#copy'), fixture);
let family,
  inherited = 'inherit';
let sampleVisible=false;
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

let pulse;
function updatePulse() {
  clearInterval(pulse);
  const highlight = $('#highlight');
  highlight.style.opacity = '';
  if (document.hidden || stage.dataset.tool || stage.hidden || reduced || stage.dataset.edition || stage.dataset.design || config?.style === 'bare') return;
  let step = 0;
  pulse = setInterval(() => {
    step = (step + 1) % 4;
    highlight.style.opacity = String(0.96 + Math.abs(2 - step) / 50);
  }, theme.motion.hold / 4);
}
document.addEventListener('visibilitychange', () => { if(config) updatePulse(); });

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
  const viewport={width:innerWidth,height:innerHeight};
  let output;
  if(canvasOutput){
    output=canvasViewportBox(config.canvasPlacement,{width,height},viewport);
    stage.dataset.output='canvas';
    stage.style.setProperty('--source-width',width+'px');
    // The editor iframe clips at its own viewport. Match that same clipping
    // on the positioned live source so shadows/animated children cannot leak.
    stage.style.overflow='hidden';
  }else{
    const scale=Math.min(innerWidth/width,innerHeight/height);
    const offset=(v,n,extent)=>Math.sign(v)*Math.min(Math.abs(v),Math.max(0,(extent/scale-n)/2));
    output={width:width*scale,height:height*scale,zoom:scale,
      x:(innerWidth-width*scale)/2+offset(offsetX,width,innerWidth)*scale,
      y:(innerHeight-height*scale)/2+offset(offsetY,height,innerHeight)*scale};
  }
  const aligned=outputFit(output,viewport,window.devicePixelRatio);
  Object.assign(stage.style,{left:aligned.left+'px',top:aligned.top+'px',
    transformOrigin:'top left',transform:aligned.transform});
  if(canvasOutput){
    const badge=$('#test-label');
    badge.style.left=(aligned.left+8*output.zoom)+'px';
    badge.style.top=(aligned.top+5*output.zoom)+'px';
    badge.style.transformOrigin='top left';
    badge.style.transform='scale('+output.zoom+')';
  }
  const chat=isChat();
  const measuring=chat||kind==='W01' && stage.dataset.game;
  if (measuring) stage.dataset.measuring='true';
  const overHeight=()=>card.scrollHeight>card.clientHeight+1;
  const overWidth=()=>card.scrollWidth>card.clientWidth+1;
  stage.style.fontSize=textSize+'px';
  // Keep the requested type size in every chat theme, not just stack/tiles.
  // A flood of lines must retire older rows before it can reduce legibility.
  // Rows are still in display's retained event map and can reappear after resize.
  if(chat){
    const list=card.querySelector('.visual');
    while(list?.childElementCount>1&&overHeight()){
      const rows=[...list.children];
      const leaving=rows.find(row=>row.classList.contains('leaving'));
      (leaving||(config.layout.newestFirst?list.lastElementChild:list.firstElementChild)).remove();
    }
    // Horizontal strip intentionally clips its off-screen history; do not
    // treat scroll width as a reason to shrink its text.
    const widthOverflow=()=>stage.dataset.chatFlow!=='strip'&&overWidth();
    for(let size=textSize;size>10&&(overHeight()||widthOverflow());size--){
      stage.style.fontSize=(size-1)+'px';
    }
  }else{
    for(let size=textSize;size>=10;size-=2){
      stage.style.fontSize=size+'px';
      if(!overHeight()&&!overWidth())break;
    }
  }
  stage.dataset.renderedTextSize=stage.style.fontSize;
  if(measuring)delete stage.dataset.measuring;
}
function animate(enter) {
  const effect = enter ? config.animIn : config.animOut;
  if (reduced || kind.startsWith('W05') || effect === 'none' || isChat() || kind==='W16') return;
  if (stage.dataset.game && kind==='W01') {
    const duration=enter?Math.min(600,Math.max(250,420/config.animSpeed)):Math.min(450,Math.max(200,265/config.animSpeed));
    return card.animate(enter?[{opacity:0},{opacity:1}]:[{opacity:1},{opacity:0}],{duration});
  }
  const from = {
    opacity: 0,
    transform: ({
      scale:'scale(.94)',slide:'translateY(-12px)','slide-up':'translateY(25px)','slide-down':'translateY(-25px)',
      'slide-left':'translateX(44px)','slide-right':'translateX(-44px)',pop:'scale(.78)', zoom:'scale(1.14)',
      shrink:'scale(.64)',tilt:'rotate(5deg)',flip:'perspective(600px) rotateX(55deg)',drop:'translateY(-55px)',bounce:'translateY(34px)',
      elastic:'scale(.82)',swing:'rotate(-12deg)',unfold:'scaleY(.4)'
    })[effect] || 'none',
    filter:effect.startsWith('blur')?'blur(12px)':'none',
  };
  const to = { opacity: 1, transform: 'none' };
  if(effect.startsWith('wipe')||effect==='typewriter'||effect==='ink-reveal'){
    from.clipPath=effect==='wipe-left'?'inset(0 100% 0 0)':'inset(0 0 0 100%)';
    to.clipPath='inset(0)';
  }
  return card.animate(enter ? [from, to] : [to, from], {
    duration: (enter ? family?.enter || theme.motion.enter : theme.motion.exit) / config.animSpeed,
    easing: theme.motion.easing,
  });
}

let schedule;
function paint() {
  clearTimeout(schedule);
  if (kind === 'W37' && (config.options.firstDay || config.options.lastDay)) {
    const now = Date.now(),
      day = 86400000;
    schedule = setTimeout(paint, day - ((now + 12600000) % day) + 50);
    if (!event && !sampleVisible && !inSeason(config.options, now)) {
      stage.dataset.kind=kind;
      stage.hidden = true;
      updatePulse();
      showStatus();
      return;
    }
  }
  const model = registry.get(kind).render(config, event, (text) => digits(text, config.numerals));
  stage.hidden = !config.enabled || (model.empty && (config.autoHideWhenEmpty || !config.showEmptyState));
  const finish=isChat()&&beginFlow(stage,event,reduced);
  display.paint(
    kind,
    kind === 'scene' && config.theme === 'inherit' ? { ...config, theme: inherited } : config,
    event,
    model,
    reduced,
  );
  if (model.empty && (config.autoHideWhenEmpty || !config.showEmptyState)) stage.hidden = true;
  const title=card.querySelector('#copy > strong');
  title.textContent = model.empty ? model.emptyLabel : model.title;
  title.hidden = isChat() && (config.layout.showTitle===false || !config.title.trim());
  if(stage.dataset.game && isChat() && !title.hidden && title.textContent)title.prepend(emblem(stage.dataset.game));
  alignText(title,config,title.textContent);
  $('b').hidden = event?.source !== 'test' || stage.hidden;
  $('#demo-label').hidden = !demo || !sampleVisible || event?.source === 'test';
  if (!(
    (kind.startsWith('W17') && config.options.timer !== 'کارها') ||
    (kind === 'W11' && config.options.start) ||
    (['W18', 'W23'].includes(kind) && !model.empty)
  ))
    sub.textContent = model.subtitle;
  if (kind === 'W23' && model.empty) sub.textContent = '';
  alignText(sub,config,sub.textContent);
  if (box) box.setText(model.subtitle);
  fit();
  if(finish)finish();
  updatePulse();
  showStatus();
}
function apply(input, enter) {
  config = settings(kind, input);
  family = families.find((f) => f.slug === (config.theme === 'inherit' ? inherited : config.theme));
  const c = config,
    palette = (family || theme)[c.mode];
  stage.dataset.pattern = family?.pattern || '';
  stage.style.setProperty('--second', palette.secondary);
  $('#copy')
    .getAnimations()
    .forEach((a) => a.cancel());
  const resolve = (value, fallback) => (value === 'inherit' ? fallback : value);
  const accent = resolve(c.accent, palette.accent);
  const design = artFor(kind,c.theme);
  reduced =
    c.lightMode || ((design?.gaming || isChat()) && c.layout.intensity==='static') ||
    c.reducedMotion === 'on' ||
    (c.reducedMotion === 'auto' && matchMedia('(prefers-reduced-motion: reduce)').matches);
  stage.className = [c.style, c.shadow, reduced ? 'static' : ''].join(' ');
  stage.style.width = c.width + 'px';
  stage.style.height = c.height + 'px';
  stage.style.fontFamily = cssFontStack(c.font);
  const actualWeight=fontWeight(c.font,c.typography?.weight);
  stage.style.setProperty('--font-weight',actualWeight);
  ensureFont(c.font,document,actualWeight).then(()=>{if(config===c){if(isChat())paint();else fit();}});
  stage.style.color = resolve(c.textColor, palette.text);
  stage.style.justifyContent = { left: 'flex-end', right: 'flex-start' }[c.anchor] || 'center';
  stage.style.alignItems = { top: 'flex-start', bottom: 'flex-end' }[c.anchor] || 'center';
  const glass = c.style === 'glass';
  const lg=c.decor.liquidGlass, liquid=lg?.enabled&&liquidCompatible(kind,c);
  stage.dataset.liquid=String(!!liquid);
  stage.dataset.sheen=String(!!liquid&&!!lg.sheen&&!reduced);
  if(liquid)for(const [key,value] of Object.entries({edge:lg.edge/100,blur:lg.blur+'px'}))
    stage.style.setProperty('--liquid-'+key,value);
  const bg = resolve(
    c.bgColor,
    c.mode === 'light' ? '#FFFFFF' : c.style === 'block' ? '#0E0E12' : palette.bg,
  );
  const alpha = liquid ? lg.opacity/100 :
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
  const grad = gradientCss;
  const progressImage=grad(c.progressGradient), bgImage=grad(c.backgroundGradient);
  stage.style.setProperty('--bg-gradient',c.style==='bare'?'':bgImage);
  const g=c.progressGradient;
  if(progressImage){
    const stops=gradientStops(g).map(gradientStopCss),from=stops[0],to=stops.at(-1);
    for(const [key,value] of Object.entries({from,to,mid:stops.length===3?stops[1]:'color-mix(in srgb,'+from+','+to+')',angle:g.angle+'deg'}))stage.style.setProperty('--ring-'+key,value);
  }
  stage.dataset.bgGradientAlpha=String(c.style!=='bare'&&gradientHasAlpha(c.backgroundGradient));
  stage.dataset.progressGradientAlpha=String(gradientHasAlpha(c.progressGradient));
  stage.dataset.progressGradient=String(!!progressImage);
  stage.dataset.bgGradient=String(!!bgImage&&c.style!=='bare');
  const f = c.frame, t=c.typography, layout=c.layout;
  const outline = f.style !== 'none' && c.style!=='bare';
  stage.dataset.frame = f.style;
  stage.dataset.texture = ['desktop','curtain','record','slip'].includes(artFor(kind,c.theme)?.key) ? 'none' : c.texture.style;
  setup(stage,c,design);
  configure(stage,kind,c,design?.key,card);
  stage.dataset.design = design?.key || '';
  stage.dataset.companion = design?.companion ? design.key : '';
  stage.dataset.finish = finishFor(c);
  stage.dataset.model = stage.dataset.design || (isChat()&&stage.dataset.chatFlow) ? '' : layout.model;
  stage.dataset.spacing = layout.density;
  stage.style.setProperty('--media-size', String(Math.min(2,Math.max(.6,+layout.mediaSize||1))));
  stage.dataset.placement = ['end','top','background'].includes(layout.mediaPosition) ? layout.mediaPosition : '';
  stage.style.setProperty('--duration', (380/c.animSpeed)+'ms');
  stage.dataset.newestFirst = String(!!layout.newestFirst);
  stage.dataset.edition = c.theme.startsWith('studio-') ? c.theme.slice(7) : '';
  illustrate(stage,card,stage.dataset.tool?'':stage.dataset.edition,kind);
  if ((stage.dataset.edition || stage.dataset.design) && isHexColor(c.colors.secondary))
    stage.style.setProperty('--second', c.colors.secondary);
  stage.dataset.idle = reduced ? 'none' : c.animation.idle;
  stage.style.setProperty('--progress',progressImage||(isHexColor(c.colors.progress)&&!(c.colors.progress===c.colors.accent&&c.colors.accent!==c.accent)?c.colors.progress:accent));
  stage.style.setProperty('--texture-opacity',String(c.texture.opacity));
  stage.style.setProperty('--texture-scale',Math.max(3,Number(c.texture.scale)*9||9)+'px');
  // The alpha must reveal the OBS scene, not the old opaque color underneath.
  const alphaGradient=stage.dataset.bgGradientAlpha==='true';
  const rowGradient=alphaGradient&&isChat()&&!!stage.dataset.chatFlow&&!stage.dataset.art;
  stage.dataset.rowGradient=String(rowGradient);
  card.style.backgroundImage = c.style==='bare'||rowGradient?'':bgImage;
  card.style.backgroundColor = alphaGradient?'transparent':'';
  card.style.borderWidth = c.style==='bare'?'':(outline ? f.thickness : c.shape.borderWidth)+'px';
  card.style.borderColor = outline && isHexColor(f.color) ? f.color : '';
  card.style.borderStyle = c.style==='bare'?'':(['solid','dashed','dotted','double','none'].includes(c.shape.borderStyle)?c.shape.borderStyle:'solid');
  card.style.flexDirection = layout.flip ? 'row-reverse' : '';
  card.style.gap = layout.density==='compact'?'.25em':layout.density==='roomy'?'1em':'';
  const copy=$('#copy');
  const bounded=(n,max)=>Math.min(max,Math.max(0,Number(n)||0));
  const title=copy.querySelector('strong');
  title.style.backgroundImage=grad(t.fill);
  title.style.backgroundClip=grad(t.fill)?'text':'';
  title.style.webkitTextFillColor=grad(t.fill)?'transparent':'';
  title.style.textShadow=t.glow && isHexColor(t.glow.color)?'0 0 '+bounded(t.glow.blur,24)+'px '+t.glow.color:'';
  copy.style.backgroundColor=t.textBg?'#0007':'';
  copy.dir=['ltr','rtl','auto'].includes(layout.direction)?layout.direction:'rtl';
  const cut=bounded(c.shape.clip,48)+'px';
  card.style.clipPath=!stage.dataset.design && +c.shape.clip>0 ?
    'polygon('+cut+' 0,100% 0,100% calc(100% - '+cut+'),calc(100% - '+cut+') 100%,0 100%,0 '+cut+')':'';
  card.style.borderRadius=!stage.dataset.design && Array.isArray(c.shape.corners)?
    c.shape.corners.slice(0,4).map(n=>bounded(n,48)+'px').join(' '):'';
  card.style.boxShadow=c.shape.hardShadow?'5px 5px 0 #0009':'';
  card.style.outlineOffset=outline?(-bounded(f.inset,24))+'px':'';
  stage.dataset.corners=String(outline && !!f.corners);
  stage.dataset.lit=String(outline && !reduced && !!f.animated);
  stage.dataset.flow=String(!reduced && !!c.texture.animated);
  stage.style.setProperty('--flow-time',(5/Math.max(.2,bounded(c.texture.speed,3)))+'s');
  stage.style.setProperty('--grain',(24-3*bounded(c.texture.amount,6))+'px');
  copy.style.textAlign = ['center','end','start','left','right'].includes(t.align)?t.align:'';
  copy.style.lineHeight = String(Math.max(1, Math.min(2.5,Number(t.lineHeight)||1.5)));
  copy.style.letterSpacing = (Number(t.letterSpacing)||0)+'px';
  copy.style.webkitTextStroke = t.outline?'1px currentColor':'';
  $('strong').style.fontWeight=String(actualWeight);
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
  if (enter && !stage.dataset.tool) animate(true);
}
function stop() {
  if (event) display.silence();
  if(isChat())display.clearChatTest();
  clearTimeout(timer);
  event = null;
  card.getAnimations().forEach((a) => a.cancel());
  paint();
}
const isChat=()=>kind==='W09'||kind==='W38';
let chatFrame=0;
function play(next,sequence=0) {
  if(kind==='W16' && next.source!=='test' && !hasEmotes(next.message))return;
  if(isChat()) {
    if(!display.chat(next,sequence))return;
    if(next.source==='test'){
      clearTimeout(timer);
      timer=setTimeout(()=>{if(isChat()&&!revoked){display.clearChatTest();stop()}},2900);
    }
    box?.emit(next,next.message);
    event=next;
    if(!chatFrame) chatFrame=requestAnimationFrame(()=>{
      chatFrame=0;
      if(!isChat() || revoked || !event)return;
      paint();
      event=null;
    });
    return;
  }
  stop();
  event = next;
  const rule = playbackRule(kind, config, next);
  display.feed(kind, config, next);
  paint();
  box?.emit(event, sub.textContent);
  animate(true);
  timer = setTimeout(
    () => {
      const exit = animate(false);
      if (exit) exit.onfinish = stop;
      else stop();
    },
    next.source === 'test' ? 2760 : Math.max(500, ((rule?.duration || 3) + (rule?.delay || 0)) * 1000 - 240),
  );
}
stage.addEventListener('chat-expire',paint);
let resizeFrame=0;
window.addEventListener('resize',()=>{
  if(resizeFrame)return;
  resizeFrame=requestAnimationFrame(()=>{resizeFrame=0;if(config&&!stage.hidden&&isChat())paint();else fit();});
});
document.fonts.ready.then(fit);

if (demo) {
  // Only local preview packets load samples.
  let pending;
  addEventListener('message', async ({ origin, source, data }) => {
    if (origin !== location.origin || source !== parent || !registry.has(data?.kind)) return;
    if (data.config && (data.layer ? data.preview : data.scenario !== 'empty') && !fixture.sampleForWidget)
      pending ||= import('../widget-samples/fixtures.mjs').then(m=>Object.assign(fixture,m));
    if(pending)try{await pending;pending=null}catch{pending=null;notice('نمونه در دسترس نیست');return;}
    if (
      kind === 'W33' &&
      data.kind === kind &&
      Number.isInteger(data.seek) &&
      data.seek >= 0 &&
      data.seek <= 100
    ) {
      for (const a of $('#copy').getAnimations()) {
        a.currentTime = config.options.seconds * 10 * data.seek;
        if (data.seek) a.pause();
        else a.play();
      }
      return;
    }
    if (data.ink && kind === 'W31' && data.kind === kind) return display.ink(data.ink);
    if (data.liveState !== undefined) {
      if (config) {
        display.setState(data.liveState);
        paint();
      }
      return;
    }
    if (data.liveTotal !== undefined) {
      if (config && kind === data.kind) {
        display.setTotal(data.liveTotal);
        paint();
      }
      return;
    }
    if (data.relay) {
      if (!config || kind !== data.kind) return;
      display.setMute(data.muted);
      if (!data.event) stop();
      else play(data.event);
      return;
    }
    if (data.layer && data.kind === 'scene') return;
    display.setMute(!!data.muted);
    display.setSample(data.eventType, data.goalPercent, data.chatText, data.scenario, !!data.test);
    sampleVisible=!!(data.layer ? data.preview : data.scenario !== 'empty');
    display.setPreview(sampleVisible);

    if (kind && kind !== data.kind) {
      clearTimeout(timer);
      event = null;
      display.clear();
    }
    inherited = data.inherited || 'inherit';
    kind = data.kind;
    display.setTotal(data.layer ? data.total || 0 : 0);
    display.setState(data.layer ? data.interaction : null);
    error = '';
    offline = data.offline;
    if (!data.test && event?.source === 'test') stop();
    if(!(data.test && isChat() && config && data.sequence>1))apply(data.config, !config);
    if (data.test) {
      const sample=fixture.sampleForWidget(kind,data.eventType,data.sequence,Date.now(),config.options);
      if ((kind==='W09'||kind==='W38') && typeof data.chatText==='string' && data.chatText.trim()) sample.message=data.chatText.slice(0,180);
      play(sample,Number.isInteger(data.sequence)?data.sequence:0);
    }
  });
} else {
  // Fragment changes discard the previous source state.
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
    clearTimeout(schedule);
    clearTimeout(timer);
    box?.destroy();
    display.clear();
    stage.hidden = true;
    updatePulse();
    showStatus();
    controller?.abort();
  }
  async function receive(data, signal) {
    if (data.type === 'revoked') return revoke();
    if (data.type === 'ink') return display.ink(data.line);
    if (data.stream) offline = data.stream.live === false;
    if (data.type === 'snapshot') {
      inherited = data.inherited || inherited;
      const resumed = kind===data.kind && revision===data.revision;
      kind = data.kind;
      revision = data.revision;
      error = '';
      display.setTotal(data.total || 0);
      display.setState(data.interaction);
      display.setTotals(data.totals || {});
      if (Array.isArray(data.chatRecent) && isChat()) display.syncChat(data.chatRecent);
      else if (Array.isArray(data.recent) && !(resumed && isChat())) display.setRecent(data.recent);
      apply(data.config, !resumed);
    } else if (data.type === 'patch' && data.revision === revision + 1) {
      revision = data.revision;
      apply({ ...config, ...data.patch }, false);
    } else if (data.revision !== undefined && data.revision !== revision) {
      throw Error('revision');
    } else if (data.type === 'profile') {
      inherited = data.theme;
      apply(config, false);
    } else if (data.type === 'interaction') {
      display.setState(data.value);
      paint();
    } else if (data.type === 'layers') {
      display.setState(data.interaction);
      display.setTotals(data.totals);
      apply(data.config, false);
    } else if (data.type === 'layerTotal') {
      display.updateTotal(data.kind, data.value);
    } else if (data.type === 'activity') {
      play(data.event);
    } else if(data.type==='chatRemove' && isChat()) {
      display.removeChat(data.id);
      paint();
    } else if (data.type === 'total') {
      display.setTotal(data.value);
      paint();
    } else if (data.type === 'mute') {
      display.setMute(data.muted);
    } else if (data.type === 'skip') {
      display.forward(null);
      stop();
    } else if (data.type === 'event') {
      if (!played.has(data.seq)) {
        display.setMute(data.muted);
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
      if(signal.aborted)return;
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
    const started=Date.now();
    const arm = (ms=23000) => {
      clearTimeout(watchdog);
      watchdog = setTimeout(() => current.abort(), ms);
    };
    try {
      arm(9000);
      const response = await fetch('/api/widget-source/events', {
        signal,
        credentials: 'omit',
        headers: { ...headers, 'Last-Event-ID': String(lastSeq) },
        cache: 'no-store',
      });
      if (signal.aborted) throw Error('aborted');
      if (response.status === 401) return revoke();
      if (!response.ok) throw Error('network');
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      while (!signal.aborted) {
        const { value, done } = await reader.read();
        if (done || signal.aborted) break;
        buffer += decoder.decode(value, { stream: true });
        const frames = buffer.split(/\r?\n\r?\n/);
        buffer = frames.pop();
        if (buffer.length>2_000_000) throw Error('frame too large');
        for (const frame of frames) {
          if (signal.aborted) break;
          if (frame.startsWith('data:')) {
            arm();
            const packet=JSON.parse(frame.slice(5));
            if(packet.type==='heartbeat')attempt=0;
            await receive(packet,signal);
          }
        }
      }
    } catch {
      /* retry below, retaining the last good frame */
    }
    if (controller !== current || revoked) return;
    pause();
    error = 'اتصال قطع است. در حال اتصال دوباره…';
    showStatus();
    if(Date.now()-started>30000)attempt=0;
    const wait=Math.min(12000,500*2**Math.min(5,attempt++));
    retry=setTimeout(connect,wait*(.85+.3*Math.random()));
  }
  addEventListener('offline',()=>{
    if(revoked)return;
    pause();
    error='شبکه قطع است. منتظر اتصال…';
    showStatus();
    // Embedded online fallback.
    retry=setTimeout(connect,3000);
  });
  addEventListener('online',()=>{attempt=0;connect()});
  addEventListener('pagehide', pause);
  addEventListener('pageshow',e=>{if(e.persisted)connect()});
  document.addEventListener('visibilitychange', connect);
  connect();
}
