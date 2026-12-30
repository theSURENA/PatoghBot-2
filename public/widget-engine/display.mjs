import {alignText} from './format.mjs';
import {rotateText,timeFace,rain,vessel,feedRows,chatContent} from '../widget-gaming/stage.mjs';
import { gameMeter,moveGoal,clearGoal,goalLabel } from '../widget-goals/meters.mjs';
import { userRole, chatBadges, suppress, leave, insignia } from '../widget-gaming/effects.mjs';
import { goalArt, flipTime } from './illustrations.mjs';
import { goal, thresholds } from './goals.mjs';
import { inkSurface } from './ink.mjs';
import { familyOf, playbackRule, keyframes } from './catalog.mjs';
import { timerText } from './timers.mjs';
import { chatMove, wordResult, winner } from './interactions.mjs';
import { digits, formatNumber, formatAmount, formatDateTime } from './format.mjs';
import { alerts, accepts } from './catalog.mjs';
import { chime } from './audio.mjs';
import { socialView } from './social.mjs';


const list = (s) =>
  String(s || '')
    .split('\n')
    .map((v) => v.trim())
    .filter(Boolean);
export function lines(evt, c) {
  const { kind, actor, message, months, count, reward, amount } = evt;
  const vars = {
    name: actor.displayName,
    message,
    months,
    count,
    viewers: count,
    reward,
    amount: amount ? formatAmount(amount, c.numerals) : count,
  };
  const rule = c.rules?.[kind];
  const [, first, second] = alerts[kind] || ['', '{name}', '{message}'];
  const fill = (str) =>
    digits(
      str.replace(/\{(\w+)\}/g, (_, k) => (Object.hasOwn(vars, k) ? (vars[k] ?? '') : '')),
      c.numerals,
    );
  return [fill(c.options?.headline ?? rule?.line1 ?? first), fill(rule?.line2 ?? second)];
}
function node(tag, cls, text = '') {
  const el = document.createElement(tag);
  el.className = cls;
  el.textContent = text;
  return el;
}
export function createDisplay(stage, card, copy, fixture) {
  const extra = node('div', 'visual'),
    mark = node('span', 'mark');
  copy.append(extra);
  card.prepend(mark);
  const glyph = card.querySelector('svg');
  let track,
    state = null,
    round = '',
    lastBoard = '',
    guess = '',
    screen = '';
  function silence() {
    track?.pause();
    track = null;
    window.speechSynthesis?.cancel();
  }
  let canvas, applyInk;
  function ink(line) {
    if (applyInk) applyInk(line, Number(canvas.dataset.fade));
    for (const f of frames) if (f.layer.kind === 'W31') post(f, { kind: 'W31', ink: line });
  }
  function disposeCanvas() {
    applyInk?.({ clear: true });
    canvas?.remove();
    canvas = applyInk = null;
  }
  const scene = node('div', 'composition');
  stage.append(scene);
  let total = 0,
    recent = [],
    tick,
    frames = [],
    lastScene,
    totals = {},
    delay,
    muted = false,
    preview = false;
  let scenario='', expiry, chatConfig;
  let chatNodes = new Map();
  let previewLines=[];
  const chatIds=new Set();
  let lastGoal = '',
    highest = 0;
  const row = (text, cls = 'entry') => extra.append(node('div', cls, text));
  const meter = (pct, shape = '') => {
    const el = node('div', 'meter');
    el.style.setProperty('--pct', Math.min(100, Math.max(0, pct)) + '%');
    if (['حلقه', 'قلب', 'ستاره'].includes(shape)) el.classList.add('ring');
    if (shape === 'دماسنج') el.classList.add('vertical');
    if (shape === 'ساعت شنی') el.classList.add('vertical', 'hourglass');
    if (shape === 'جان') el.classList.add('hp');
    el.append(node('div', 'fill', { قلب: '♥', ستاره: '★' }[shape] || ''));
    extra.append(el);
  };
  function post(frame, msg) {
    if (frame.ready) frame.el.contentWindow?.postMessage(msg, location.origin);
    else if (frame.pending.length < 50) frame.pending.push(msg);
  }
  function compose(c) {
    if (lastScene === JSON.stringify(c)) return;
    lastScene = JSON.stringify(c);
    const available = frames.slice();
    frames = [];
    for (const layer of c.layers) {
      if (layer.hidden) continue;
      const i = available.findIndex((frame) => frame.layer.kind === layer.kind);
      const frame =
        i >= 0 ? available.splice(i, 1)[0] : { el: node('iframe', 'layer'), ready: false, pending: [] };
      frame.layer = layer;
      const { el } = frame;
      const { x, y, w, h } = layer;
      Object.assign(el.style, {
        left: x + 'px',
        top: y + 'px',
        width: w + 'px',
        height: h + 'px',
        zIndex: String(frames.length),
        transform: 'rotate(' + (layer.angle ?? 0) + 'deg)',
        opacity: String((layer.opacity ?? 100) / 100),
      });
      const config = {
        ...layer.config,
        lightMode: c.lightMode || layer.config.lightMode,
        theme: layer.config.theme === 'inherit' ? c.theme : layer.config.theme,
      };
      const packet = {
        kind: layer.kind,
        config,
        preview,
        layer: true,
        total: totals[layer.kind] || 0,
        interaction: state?.[layer.kind],
      };
      if (i < 0) {
        el.onload = () => {
          frame.ready = true;
          for (const msg of frame.pending) post(frame, msg);
          frame.pending = [];
        };
        el.src = './?sandbox=demo';
        scene.append(el);
      }
      if (frame.signature !== JSON.stringify(packet)) {
        frame.signature = JSON.stringify(packet);
        post(frame, packet);
      }
      frames.push(frame);
    }
    for (const frame of available) frame.el.remove();
  }
  function setTotals(values) {
    totals = values;
    for (const frame of frames) {
      const kind = frame.layer.kind;
      if (Object.hasOwn(values, kind)) post(frame, { kind, liveTotal: values[kind] });
    }
  }
  function forward(event) {
    for (const frame of frames) {
      const { layer } = frame;
      if (event?.kind==='donation' && ['W09','W38'].includes(layer.kind))continue;
      if (event && !accepts(layer.kind, layer.config, event)) continue;
      let safe = event;
      if (event) {
        safe = { ...event };
        for (const term of [layer.config.options?.filter, layer.config.rules?.[event.kind]?.wordFilter]
          .join('،')
          .split(/[,،]/)
          .map((s) => s.trim())
          .filter(Boolean))
          safe.message = (safe.message || '').replaceAll(term, '***');
        if (layer.config.rules?.[event.kind]?.hideMessage) safe.message = '';
      }
      post(frame, { kind: layer.kind, relay: true, event: safe, muted });
    }
  }
  function feed(kind, c, e) {
    if (kind === 'scene') {
      forward(e);
      return;
    }
    if(e.source==='test' && preview && familyOf(kind)==='W17')opened=Date.now();
    if (e.source !== 'test') {
      if (kind === 'W34') {
        round = chatMove(round || c.options.board, e.message);
        if (/^!guess [آ-ی]{5}$/.test(e.message)) guess = e.message.slice(7);
      }
      if (kind === 'W11' && e.operator)
        screen =
          { '!brb': 'چند لحظه استراحت', '!starting': 'به‌زودی شروع می‌کنیم', '!ending': 'تا دیدار بعد' }[
            e.message.trim()
          ] || '';

      recent.unshift(e);
      recent.length = Math.min(recent.length, Math.max(c.options?.limit || 30, 1));
    }
    if (muted) return;
    const rule = playbackRule(kind, c, e);
    const sound = rule?.sound;
    if (rule?.audio) {
      silence();
      track = new Audio('/api/redeem-media/' + rule.audio);
      track.volume = c.options.volume;
      track.play().catch(() => {});
    } else if (c.options) chime(sound && sound !== 'خاموش' ? sound : c.options.sound, c.options.volume);
    if (kind === 'W04' && e.message && window.speechSynthesis) {
      const voice = speechSynthesis.getVoices().find((v) => v.localService && v.lang.startsWith('fa'));
      if (voice) {
        const say = new SpeechSynthesisUtterance(e.message.slice(0, c.options.maxChars));
        Object.assign(say, {
          lang: 'fa-IR',
          voice,
          rate: c.options.rate,
          pitch: c.options.pitch,
          volume: c.options.volume,
        });
        speechSynthesis.speak(say);
      }
    }
  }
  function drawQR(qr) {
    if (!qr) return;
    const n = Math.sqrt(qr.length);
    const canvas = node('canvas', 'matrix');
    canvas.width = canvas.height = n + 8;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, n + 8, n + 8);
    ctx.fillStyle = '#000';
    for (let i = 0; i < qr.length; i++)
      if (qr[i] === '1') ctx.fillRect((i % n) + 4, Math.floor(i / n) + 4, 1, 1);
    extra.append(canvas);
  }
  let opened = Date.now(),
    ended = false;
  let exampleType, examplePercent, chatText='';
  function paint(kind, c, event, model, reduced) {
    const o = c.options || {},
      num = (n) => formatNumber(n, c.numerals),
      fmt = (t) => digits(String(t), c.numerals);
    clearInterval(tick);
    clearTimeout(delay);
    clearTimeout(expiry);
    const game=stage.dataset.game, tool=stage.dataset.tool;
    const design=stage.dataset.design;
    delete stage.dataset.score;
    delete stage.dataset.completed;
    delete stage.dataset.playing;
    copy.getAnimations().forEach((a) => a.cancel());
    card.querySelector('.gold-dust')?.remove();
    delete card.dataset.gold;
    if (kind!=='W09' && kind!=='W38') {
      extra.replaceChildren();
      chatNodes.clear();
    } else if (chatConfig!==c) {
      chatConfig=c;
      chatNodes.clear();
      extra.replaceChildren();
    }
    extra.className = 'visual';
    glyph.style.display = kind === 'W00' ? '' : 'none';
    mark.hidden = true;
    card.hidden = kind === 'scene';
    scene.hidden = !card.hidden;
    if (kind !== 'W31') disposeCanvas();
    if (familyOf(kind)!=='W05' && stage.dataset.plot) {
      clearGoal(extra);
      delete stage.dataset.plot;
      delete stage.dataset.fund;
      delete extra.dataset.percent;
    }
    stage.dataset.kind = kind;
    kind = familyOf(kind);
    if (!c.theme.startsWith('studio-') && !design && !c.skin.startsWith('finish-')) card.style.borderWidth = '';
    card.dataset.layout = '';
    if (kind === 'scene') {
      compose(c);
      return;
    }
    if (kind === 'W00') return;
    const icon = (s) => {
      mark.hidden = false;
      mark.textContent = s;
    };
    const rows = list(o.list);
    const demo = preview || event?.source === 'test';
    const chat = ['W09','W38'].includes(kind);
    if (preview && chat && !previewLines.length) previewLines=fixture.sampleChat(Date.now(),chatText,6);
    const events = preview && !recent.length ? fixture.sampleEvents(kind,event,previewLines,exampleType,o)
      : event?.source==='test'&&!chat ? [event,...recent] : [...recent];
    const first = events[0];
    const value=Math.max(0,preview?fixture.sampleValue(kind,o,total,scenario):(o.count||0)+(demo&&!total?Math.round((o.target||10)*.43):total));
    const loop = (callback, ms = 1000) => {
      callback();
      tick = setInterval(callback, ms);
    };
    const dynamic = (text) => {
      const el=copy.querySelector('#sub');
      if(design==='station')flipTime(el,fmt(text),reduced);
      else el.textContent = fmt(text);
    };
    const empty = (label = 'هنوز رویدادی ثبت نشده') => {
      model.empty = true;
      model.emptyLabel = label;
      model.subtitle = '';
    };
    model.subtitle = c.subtitle;
    const linesOf = (items) => items.slice(0, 30).forEach((s) => row(fmt(s)));
    const moving = () => {
      if (!reduced) extra.classList.add('ticker');
    };
    switch (kind) {
      case 'W01':
      case 'W02':
      case 'W04': {
        const e = event || (preview && fixture.sampleForWidget(kind,exampleType,0,Date.now(),o));
        if (!e) {
          stage.hidden = true;
          break;
        }
        const rule = playbackRule(kind, c, e);
        [model.title, model.subtitle] = lines(e, c);
        if (kind === 'W01' && rule && !rule.hideMessage && e.message && e.kind !== 'custom')
          model.subtitle += ' · ' + e.message;
        if (kind === 'W04') model.subtitle = e.message || model.subtitle;
        if (rule && kind === 'W01') {
          const first = copy.querySelector('strong'),
            second = copy.querySelector('#sub');
          first.style.color = rule.line1Color;
          second.style.color = rule.line2Color;
          first.style.fontSize = rule.nameSize / 28 + 'em';
          second.style.fontSize = rule.messageSize / 28 + 'em';
          card.dataset.position = rule.position;
        }
        icon(rule?.icon || '✦');
        if (rule?.media) {
          const [type, id] = rule.media.split(':');
          const file = node(type === 'image' ? 'img' : 'video', 'alert-file');
          if (type === 'video') {
            file.muted = true;
            file.autoplay = true;
            file.playsInline = true;
          }
          file.onerror = () => {
            file.remove();
            mark.textContent = rule.icon;
          };
          file.src = '/api/redeem-media/' + id;
          mark.replaceChildren(file);
          file.style.width = (rule.mediaScale || 1) * 1.6 + 'em';
        }
        if(game)insignia(stage,mark,e,rule,c);
        card.dataset.layout = rule?.layout || 'کارت';
        if (kind === 'W02') {
          [model.title, model.subtitle] = lines(e, {
            ...c,
            options: { headline: rule?.headline || undefined },
          });
          if (rule && rule.effect !== 'ساده') {
            card.dataset.gold = 'true';
            if (!rule.media) icon(rule.layout === 'تمام‌صفحه' ? '♛' : '★');
            if (!reduced) {
              const dust = node('div', 'gold-dust');
              card.append(dust);
              for (let i = 0; i < (rule.effect === 'طلایی' ? 12 : 30); i++) {
                const particle = node('i', '');
                dust.append(particle);
                particle.style.left = ((i * 37) % 100) + '%';
                particle.animate(
                  [
                    { transform: 'translateY(0)', opacity: 0 },
                    { opacity: 1 },
                    { transform: 'translateY(-5em)', opacity: 0 },
                  ],
                  { duration: 2000, iterations: Infinity, delay: -i * 173 },
                );
              }
            }
          }
        }
        if (rule && !reduced && !game) {
          const frames = {
            محو: { opacity: 0 },
            جهش: { transform: 'scale(.7)' },
            لغزش: { transform: 'translateX(20%)' },
          }[rule.effect];
          if (frames) copy.animate([frames, {}], 400);
        }
        if (rule?.delay && event?.source !== 'test' && !preview) {
          stage.hidden = true;
          delay = setTimeout(() => {
            stage.hidden = !c.enabled;
          }, rule.delay * 1000);
        }
        break;
      }
      case 'W03':
        stage.hidden = !o.badge || !c.enabled;
        icon('☷');
        model.subtitle = num(preview && !total ? (scenario==='start'?0:2) : total);
        break;
      case 'W05': {
        const { amount, target, pct } = preview && examplePercent != null
          ? goal({ ...o, count: Math.round(o.target * examplePercent / 100), baseline: 0 }, 0)
          : goal(o, preview && !o.count ? Math.round(o.target * fixture.sampleProgress(kind,scenario)) : demo&&!preview ? Math.round(o.target*.43) : total);
        const modelShape = { ring: 'حلقه', thermo: 'دماسنج', blocks: 'جان', segmented: 'نوار', bar: 'نوار', 'top-banner': 'نوار' };
        const ring = c.theme === 'studio-orbit' && !c.layout.model && o.shape === 'نوار';
        const marks=thresholds(o);
        const key=tool||game||'';
        const picture=key?gameMeter(extra,key,pct,marks,c.progressGradient):goalArt(extra,design,pct);
        if (!picture) meter(pct, modelShape[c.layout.model] || (ring ? 'حلقه' : o.shape));
        stage.dataset.completed=String(pct>=100);
        const bar=extra.lastElementChild;
        const dial=!picture && bar.classList.contains('ring') && !bar.firstElementChild.textContent && o.percent;
        if(dial)bar.firstElementChild.textContent=num(pct)+'٪';
        model.subtitle=goalLabel(o,amount,target,pct,num,key||dial);
        moveGoal(stage,extra,bar,key,c,{amount,target,pct},marks,reduced,num,event?.source==='test');
        for (const n of picture ? [] : marks) {
          const mark = node('i', 'milestone');
          mark.style.right = n + '%';
          mark.style.background = o.markColor || 'var(--accent)';
          bar.append(mark);
        }
        if (demo) break;
        const id = [o.source, o.baseline, o.resetAt, target].join('/');
        if (lastGoal !== id) {
          highest = pct;
          lastGoal = id;
        }
        if (marks.some((n) => highest < n && n <= pct)) {
          if (!reduced)
            bar.animate(
              [{ transform: 'scale(1)' }, { transform: 'scale(1.06)' }, { transform: 'scale(1)' }],
              600,
            );
          if (!muted) chime(o.markSound, o.volume);
        }
        highest = Math.max(highest, pct);
        break;
      }
      case 'W22':
      case 'W35': {
        const amount = o.shape === 'باس' ? Math.max(0, o.target - value) : value;
        const pct = Math.floor((amount * 100) / o.target);
        model.subtitle =
          num(amount) +
          ' / ' +
          num(o.target) +
          (o.percent ? ' · ' + num(pct) + '٪' : '') +
          (o.remaining ? ' · ' + num(Math.max(0, o.target - amount)) + ' تا هدف' : '');
        meter(pct, o.shape);
        if (kind === 'W22') icon(o.shape === 'باس' ? '♛' : o.shape === 'قطار' ? '🚂' : '⚡');
        if (kind === 'W35') linesOf(rows);
        break;
      }
      case 'W06':
      case 'W07':
      case 'W25':
      case 'W24': {
        if (kind === 'W06' && o.label !== 'رویدادهای اخیر') {
          const entries = preview
            ? fixture.sampleReport(o)
            : event?.source==='test' ? [{name:event.actor.displayName,count:1,amount:event.amount?.value}]
            : Array.isArray(state)
              ? state
              : [];
          const text = entries
            .filter((r) => !o.hideZero || (r.amount ?? r.count) > 0)
            .map((r, i) => {
              const medal = o.medal && o.label === 'برترین حامیان' ? ['🥇 ', '🥈 ', '🥉 '][i] || '' : '';
              const values = {
                name: r.name,
                count: num(r.count),
                amount: r.amount == null ? num(r.count) : num(r.amount) + ' تومان',
              };
              return medal + o.template.replace(/\{(name|count|amount)\}/g, (_, k) => values[k]);
            });
          if (!text.length) empty('هنوز موردی در این بازه نیست');
          if (o.display === 'چرخش' && text.length && !reduced) {
            let i = 0;
            loop(() => {
              extra.replaceChildren();
              row(fmt(text[i++ % text.length]));
            }, o.speed * 1000);
          } else linesOf(text);
          if (o.display === 'نوار روان') moving();
          break;
        }
        if (o.order === 'بیشترین') events.sort((a, b) => (b.amount?.value || 0) - (a.amount?.value || 0));
        if(tool && events.length && o.display!=='نوار روان'){
          feedRows(extra,events,c,lines,alerts);break;
        }
        const text = events.map((v) => lines(v, c).join(' · '));
        if (!text.length && !rows.length) empty();
        linesOf([...rows, ...text].slice(0, o.limit || 30));
        if (o.display === 'نوار روان') moving();
        if (kind === 'W24' && !reduced) {
          extra.classList.add('credits');
          extra.style.animationDuration = o.speed + 's';
        }
        break;
      }
      case 'W08':
        icon('✦');
        model.subtitle=num(o.count+(preview?fixture.sampleCounter(o,total,scenario):total)*o.step)+' '+o.unit;
        break;
      case 'W09':
      case 'W38': {
        const ttl=Math.max(0,Math.min(600,Number(c.layout.lifetime)||0))*1000;
        const now=Date.now();
        let wake=Infinity;
        const messages=events.filter(v=>{
          const message=String(v.message);
          if(o.hideCommands&&message.trimStart().startsWith('!'))return false;
          if(c.layout.hideLinks&&/(?:https?:\/\/|www\.)/i.test(message))return false;
          if(suppress(v,c.layout))return false;
          if(!preview && ttl && v.at && Number.isFinite(+new Date(v.at))){
            const left=+new Date(v.at)+ttl-now;
            if(left<=0)return false;
            wake=Math.min(wake,left);
          }
          return true;
        }).slice(0,o.limit);
        if(wake<Infinity)expiry=setTimeout(()=>stage.dispatchEvent(new Event('chat-expire')),wake+1);
        if (!messages.length) empty('منتظر نخستین پیام');
        if(!c.layout.newestFirst) messages.reverse();
        // Replace a full viewport immediately.
        if (game && chatNodes.size && messages.length>1 && !messages.some(v=>chatNodes.has(v))) {
          extra.replaceChildren();
          chatNodes.clear();
        }
        const visible=new Set(messages);
        for(const [item,line] of chatNodes) {
          if(!visible.has(item)) {if(!leave(line,stage,reduced,c))line.remove();chatNodes.delete(item)}
        }
        let previous=null;
        for(const v of messages){
          if (chatNodes.has(v)) {
            const kept=chatNodes.get(v);
            if(!kept.parentNode) extra.insertBefore(kept,previous?previous.nextSibling:extra.firstChild);
            previous=kept;
            continue;
          }
          const line=node('div','entry chat-line');
          if(!reduced && c.animIn!=='none' && (event===v || v.arrived))line.dataset.arrived='true';
          chatNodes.set(v,line);
          const role=userRole(v);
          if ((role || (c.layout.showTopChatter&&v.actor?.badges?.includes('top_chatter'))) && c.layout.highlightRole)line.dataset.special='true';
          const split=stage.dataset.chatFlow==='splitcard';
          const meta=split?node('div','chat-meta'):line;
          for(const badge of chatBadges(v,c.layout)){
            const mode=c.layout.badgeMode||'text';
            const tag=node('span','chat-role');
            tag.dataset.badge=badge.key;tag.title=badge.label;tag.setAttribute('aria-label',badge.label);
            if(mode!=='text'){const glyph=node('span','chat-badge-icon',badge.icon);glyph.setAttribute('aria-hidden','true');tag.append(glyph)}
            if(mode!=='icon')tag.append(node('span','chat-badge-label',badge.label));
            meta.append(tag,' ');
          }
          if(c.layout.timestamps){
            const time=formatDateTime(v.at,c.numerals,c.timeZone,true);
            if(time!=='—'){
              const stamp=node('time','chat-time',time);
              stamp.dir='ltr';
              meta.append(stamp,' ');
            }
          }
          if(o.prefix) meta.append(node('span','chat-prefix',fmt(o.prefix)+' · '));
          if(!c.layout.hideAuthor){
            meta.append(node('bdi','chat-author',fmt(v.actor?.displayName || 'بیننده')));
            if(!split)line.append(c.layout.separateLine?document.createElement('br'):'  ');
          }
          if(split){
            line.dataset.meta=String(meta.childElementCount>0);
            if(meta.childElementCount)line.append(meta);
          }
          const text=v.kind==='donation' && v.amount && v.source!=='test'
            ? formatAmount(v.amount,c.numerals)+' حمایت کرد' : fmt(v.message);
          const body=node('bdi','chat-message',text);
          if(v.kind==='chat')chatContent(body,String(v.message),fmt);
          alignText(line,c,text,true);
          alignText(body,c,text);
          line.append(body);
          if (extra.insertBefore) extra.insertBefore(line,previous?previous.nextSibling:extra.firstChild);
          else extra.append(line);
          previous=line;
        }
        break;
      }
      case 'W10':
        icon('❝');
        model.subtitle = o.pin || (o.keyword?.trim() || event?.source === 'test' ? event?.message : state?.message) || (preview ? fixture.sampleForWidget('W10','chat').message : 'پیامی سنجاق نشده');
        break;
      case 'W11':
      case 'W41':
      case 'W37':
        model.title =
          kind === 'W37'
            ? { برف: 'شب برفی', 'جام جهانی': 'جام جهانی' }[o.season] || o.season + ' مبارک'
            : screen || o.screen;
        if (kind === 'W37') {
          const glyph = {
            برف: '❄',
            'عید پاک': '🥚',
            'جام جهانی': '⚽',
            یلدا: '🍉',
            نوروز: '✿',
            رمضان: '☾',
            هالووین: '🎃',
            کریسمس: '❄',
            ولنتاین: '♥',
          }[o.season];
          card.style.borderWidth = o.border ? '10px' : '0';
          if (!reduced)
            for (let i = 0; i < o.particles; i++) {
              const particle = node('span', 'spark', glyph);
              particle.style.left = ((i * 37) % 97) + '%';
              particle.style.top = ((i * 11) % 100) + '%';
              particle.style.animationDelay = -i * 0.35 + 's';
              particle.style.animationDuration = 5 / o.intensity + 's';
              extra.append(particle);
            }
        }
        if (kind === 'W11' && o.start) loop(() => dynamic(timerText(c, Date.now(), 0)));
        break;
      case 'W12':
        model.title = o.label ? c.title : '';
        card.style.borderWidth = o.stroke + 'px';
        card.dataset.layout = o.frame;
        break;
      case 'W13':
        if (!event && !preview) stage.hidden = true;
        else if (!reduced) {
          const x = { راست: '100%,0', چپ: '-100%,0', بالا: '0,-100%', پایین: '0,100%' }[o.direction];
          card.animate(
            [
              { transform: 'translate(' + x + ')' },
              { transform: 'none', offset: 0.4 },
              { transform: 'none', offset: 0.6 },
              { transform: 'translate(' + x + ')' },
            ],
            { duration: o.transition * 1000, iterations: preview ? Infinity : 1, fill: 'forwards' },
          );
        }
        break;
      case 'W14':
        drawQR(o.qr);
        linesOf(rows);
        break;
      case 'W15':
        icon(o.symbol);
        break;
      case 'W16': {
        if (!first || (!event && !preview)) {
          stage.hidden = true;
          break;
        }
        rain(extra,String(first.message||''),c,tool,reduced,demo);
        if(!extra.childElementCount)stage.hidden=true;
        break;
      }
      case 'W17':
        if (o.timer === 'کارها') linesOf(rows.length || !preview ? rows : fixture.sampleList('W17'));
        else
          loop(() => {
            const run=preview && event?.source==='test' && !o.start && o.trigger==='دستی';
            const next=preview?fixture.sampleTimerText(c,scenario,run,opened,total,timerText):timerText(c,Date.now(),total,opened);
            if(tool)timeFace(extra,copy.querySelector('#sub'),fmt(next),tool,c,total,reduced);
            else dynamic(next);
            if (next === o.finish && o.start && !ended && !muted && !preview) chime(o.zeroSound, o.volume);
            ended = next === o.finish;
          });
        break;
      case 'W18':
      case 'W23': {
        const image=stage.dataset.replace==='custom';
        if(kind==='W18'&&image&&!rows.length&&tool==='crawl'&&!reduced)rows.push('');
        if(kind==='W18' && (tool==='poster'||!rows.length) && image) {
          model.title='';dynamic('');stage.dataset.playing='true';break;
        }
        const items = kind === 'W23' && first?.message && (first.source!=='test'||!rows.length) ? [first.message] : rows;
        if(kind==='W18' && tool==='poster' && !image){
          empty('تصویر انتخاب نشده');dynamic('');break;
        }
        if(kind==='W23' && tool && items.length) {
          const meter=node('div','equalizer');
          for(let i=0;i<22;i++){
            const bar=node('i','');
            bar.style.setProperty('--beat',400+i*127%490+'ms');
            bar.style.height=20+(i*43)%80+'%';
            meter.append(bar);
          }
          extra.append(meter);
        }
        stage.dataset.playing=String(!!items.length);
        if (!items.length) empty('فهرست خالی است');
        else
          {
            let i=0;
            loop(()=>{
              const sub=copy.querySelector('#sub');
              dynamic(items[i++%items.length]);
              if(kind==='W18'&&tool)rotateText(sub,card.querySelector('.own-art'),tool,o.speed,reduced);
            },o.speed*1000);
          }
        break;
      }
      case 'W19': {
        if (preview && rows.length) {
          fixture.samplePoll(rows.slice(0,o.limit),scenario).forEach(({label,votes,percent})=>{
            row(fmt(label+' · '+num(votes)+' رأی · '+num(percent)+'٪'));meter(percent);
          });
          model.subtitle=scenario==='end'?'پایان رأی‌گیری':'رأی‌گیری آزمایشی';
          break;
        }
        if (state && !demo) {
          model.title = state.question;
          model.subtitle = state.status === 'closed' ? 'پایان رأی‌گیری' : 'رأی‌گیری باز است';
          for (const choice of state.choices) {
            row(choice.label + ' · ' + num(choice.votes) + ' · ' + num(choice.percent) + '٪');
            meter(choice.percent);
          }
          break;
        }
        const labels = rows.slice(0, o.limit);
        const votes = new Map();
        for (const e of [...events].reverse()) {
          const n = Number(digits(e.message, 'en')) - 1;
          if (labels[n]) votes.set(e.actor.displayName, n);
        }
        labels.forEach((s, i) => {
          const count = [...votes.values()].filter((n) => n === i).length;
          row(num(i + 1) + ' · ' + s + '  ' + num(count));
          meter((100 * count) / (votes.size || 1));
        });
        break;
      }
      case 'W20':
      case 'W28': {
        if (kind === 'W20' && state && !rows.length && !demo) {
          model.title = state.title;
          model.subtitle = state.winner ? 'برنده · ' + state.winner : num(state.count) + ' شرکت‌کننده';
          icon(state.winner ? '♛' : '✦');
          break;
        }
        const choices = rows.length ? rows : preview ? fixture.sampleList(kind) : [...new Set(events.map((e) => e.actor.displayName))];
        if (!choices.length) empty('منتظر شرکت‌کننده');
        else model.subtitle=preview?fixture.sampleDraw(kind,choices,o.draw,scenario,num):choices[o.draw%choices.length];
        if (kind === 'W20') {
          const wheel = node('div', 'wheel');
          extra.append(wheel);
          if (!reduced && o.draw)
            wheel.animate(
              [
                { transform: 'rotate(0deg)' },
                {
                  transform: 'rotate(' + (1080 + (360 * (o.draw % choices.length)) / choices.length) + 'deg)',
                },
              ],
              { duration: 2000, easing: 'ease-out', fill: 'forwards' },
            );
        } else icon('♠');
        break;
      }
      case 'W21':
        if(tool)vessel(extra,o,value);
        else if(!goalArt(extra,design,100*value/o.target)) row(o.symbol.repeat(Math.min(60, Math.ceil((60 * value) / o.target))), 'jar');
        model.subtitle = num(value)+(tool?' / '+num(o.target):'');
        break;
      case 'W26':
        if (design==='derby' && o.modeLabel==='نتیجه') {
          stage.dataset.score='true';
          extra.append(node('bdi','team',o.home),node('bdi','result',num(o.left)+' : '+num(o.right)),node('bdi','team',o.away));
          model.subtitle='';
        } else if (o.modeLabel === 'نتیجه')
          model.subtitle = o.home + ' ' + num(o.left) + ' — ' + num(o.right) + ' ' + o.away;
        if (o.modeLabel === 'نوار خبر') {
          row(c.subtitle);
          model.subtitle = '';
          moving();
        }
        break;
      case 'W27':
        if (o.format === 'بینگو') extra.classList.add('grid');
        linesOf(
          (rows.length ? rows : preview ? fixture.sampleList(kind,o.format) : [...new Set(events.map((e) => e.actor.displayName))]).map((s, i) =>
            o.format === 'صف' ? num(i + 1) + ' · ' + s : s,
          ),
        );
        break;
      case 'W31': {
        if (!canvas || canvas.width !== c.width || canvas.height !== c.height) {
          disposeCanvas();
          canvas = node('canvas', 'ink-layer');
          canvas.width = c.width;
          canvas.height = c.height;
          stage.append(canvas);
          applyInk = inkSurface(canvas);
        }
        canvas.dataset.fade = String(o.fadeAfter);
        canvas.dataset.side = String(o.space === 'نیمهٔ راست');
        if (!o.pixels.includes('1')) {
          card.hidden = !demo;
          model.title = 'برای نقاشی روی بوم بکشید';
          model.subtitle = '';
          break;
        }
      }
      // Retain saved grid drawings.
      case 'W29':
        extra.classList.add('pixels');
        for (let i = 0; i < 256; i++) extra.append(node('i', o.pixels[i] === '1' ? 'lit' : ''));
        break;
      case 'W30':
        model.title = o.caption || c.subtitle || (preview ? 'زیرنویس آزمایشی' : '');
        model.subtitle = '';
        break;
      case 'W33':
        if (!reduced)
          copy.animate(keyframes(o), {
            duration: o.seconds * 1000,
            iterations: o.loop ? Infinity : 1,
            direction: 'alternate',
            fill: 'forwards',
            easing: { خطی: 'linear', نرم: 'ease-in-out', منحنی: 'cubic-bezier(.2,.85,.35,1.2)' }[o.easing],
          });
        break;
      case 'W34':
        if (o.game === 'دوز') {
          if (o.board !== lastBoard) {
            round = lastBoard = o.board;
          }
          extra.classList.add('grid');
          const board=preview && round==='---------'?'XO--X-O--':round;
          for (const cell of board) row(cell === '-' ? '·' : cell,cell==='X'?'cross':cell==='O'?'nought':'free');
          const won = winner(board);
          model.subtitle = won ? (won === 'مساوی' ? won : 'برنده ' + won) : 'حرکت با فرمان ‎!move a1';
        } else {
          model.title = o.game;
          const letters = guess || o.guess;
          extra.classList.add('guess-row');
          const result = wordResult(o.word, letters);
          Array.from(letters).forEach((v, i) => row(v, result[i]));
          model.subtitle = letters === o.word ? 'برنده شدی' : 'فرمان ‎!guess و کلمهٔ پنج‌حرفی';
        }
        break;
      case 'W36':
        if (o.qr) drawQR(o.qr);
        else {
          icon(o.symbol);
          mark.style.fontSize = o.size + 'px';
        }
        break;
      case 'W39':
        icon('✓');
        break;
      case 'W40':
        if (/سکه|شمار/.test(o.prompt)) {
          icon('🪙');
          model.subtitle = num(o.count);
        } else model.subtitle = o.prompt;
        break;
      case 'W42':
        icon('♫');
        model.subtitle = o.sound;
        break;
      case 'W43':
        model.subtitle =
          o.platform === 'OBS'
            ? 'منابع ← افزودن ← مرورگر ← لینک خصوصی و اندازه را وارد کنید'
            : 'منبع جدید ← مرورگر ← لینک خصوصی را جای‌گذاری کنید';
        break;
      case 'W44':
        model.subtitle =
          (navigator.onLine ? 'شبکه در دسترس' : 'آفلاین') +
          ' · ' +
          (document.fonts.check('18px Dastkhat') ? 'قلم آماده' : 'در انتظار قلم');
        break;
      case 'W45':
        icon('⇄');
        break;
      case 'W46':
        if(!socialView(extra,o,preview,reduced,loop))empty('حساب اجتماعی تنظیم نشده');
        break;
    }
  }
  return {
    paint,
    ink,
    feed,
    silence,
    forward,
    setState: (v) => {
      state = v;
      for (const frame of frames)
        post(frame, { kind: frame.layer.kind, liveState: state?.[frame.layer.kind] ?? null });
    },
    setTotals,
    updateTotal: (k, v) => setTotals({ ...totals, [k]: v }),
    setRecent: (items) => (recent = items),
    syncChat(items) {
      // Preserve arrived rows, apply authoritative deletions.
      const current=new Map(recent.map(item=>[item.id,item])),seen=new Set();
      const restored=[];
      for(const item of items) {
        if(item?.kind!=='chat'||!item.id||seen.has(item.id))continue;
        seen.add(item.id);chatIds.add(item.id);
        const old=current.get(item.id);
        restored.push(old?.kind==='chat'&&old.message===item.message&&
          old.at===item.at&&JSON.stringify(old.actor)===JSON.stringify(item.actor)?old:item);
      }
      while(chatIds.size>160)chatIds.delete(chatIds.values().next().value);
      recent=[...restored,...recent.filter(item=>item.kind!=='chat'&&item.source!=='test')]
        .sort((a,b)=>Date.parse(b.at)-Date.parse(a.at)).slice(0,30);
    },
    removeChat(id) {recent=recent.filter(item=>item.id!==id)},
    setTotal: (n) => (total = n),
    clearChatTest() { recent=recent.filter(item=>item.source!=='test') },
    chat(next,sequence=0) {
      if (preview && next.source==='test') {
        if(!previewLines.length)previewLines=fixture.sampleChat(Date.now(),chatText,6);
        const sampleLine={...next,kind:'chat',arrived:true,message:chatText || next.message};
        previewLines.unshift(sampleLine);
        previewLines.length=Math.min(30,previewLines.length);
        return true;
      }
      if(next.source==='test') {
        recent=recent.filter(item=>item.source!=='test');
        recent.unshift({...next, source:'test', arrived:true});
        return true;
      }
      if(next.id && chatIds.has(next.id))return false;
      if(next.id) {
        chatIds.add(next.id);
        if(chatIds.size>160)chatIds.delete(chatIds.values().next().value);
      }
      recent.unshift({...next,arrived:true});
      recent.length=Math.min(30,recent.length);
      return true;
    },
    setSample(type, percent, text, phase, keep=false) {
      if(!keep)previewLines=[];
      scenario=phase;
      chatText=typeof text==='string'?text.trim().slice(0,180):'';
      exampleType=type;
      examplePercent = Number.isFinite(percent) ? Math.max(0, Math.min(percent, 150)) : null;
    },
    setPreview: (v) => (preview = v),
    setMute: (v) => {
      muted = v;
      if (v) silence();
    },
    clear: () => {
      clearGoal(extra);
      disposeCanvas();
      silence();
      clearInterval(tick);
      clearTimeout(delay);
      clearTimeout(expiry);
      scene.replaceChildren();
      lastScene = null;
      frames = [];
      recent = [];
      previewLines=[];
      chatNodes.clear();
      chatIds.clear();
      chatConfig=null;
      total = 0;
    },
  };
}
