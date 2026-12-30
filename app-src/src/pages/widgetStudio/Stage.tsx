import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { placement, centerFor, resizePlacement, maxPlacementScale, sizeInRange } from './previewGeometry.mjs';
import './preview-canvas.css';
import {
  Columns2,
  Expand,
  Image,
  Play,
  Square,
  Repeat,
  VolumeX,
  Volume2,
  Ratio,
  Scan,
  Move,
  Maximize2,
  RotateCcw,
  X,
} from 'lucide-react';

import { alerts, digits, type Config } from './registry';
import type { useStudio } from './useStudio';
type Studio = ReturnType<typeof useStudio>;
export const supportsQuickSetup = (kind: string) =>
  ['W00', 'W01', 'W05', 'W05b', 'W05c', 'W05d', 'W05e', 'W09', 'W17a', 'W38'].includes(kind);
const backgrounds = ['بازی', 'شفاف', 'روشن', 'تیره', 'غروب'];
const events = {
  follow: 'دنبال‌کننده',
  donation: 'دونیت',
  sub: 'اشتراک',
  giftsub: 'اشتراک هدیه',
  raid: 'رید',
};

type Size = {width:number;height:number};
type Position = {x:number;y:number};
const FRAMES = [
  {id:'1920x1080',label:'1920 × 1080 · Full HD',width:1920,height:1080},
  {id:'1280x720',label:'1280 × 720 · HD',width:1280,height:720},
  {id:'2560x1440',label:'2560 × 1440 · 2K',width:2560,height:1440},
  {id:'3840x2160',label:'3840 × 2160 · 4K',width:3840,height:2160},
  {id:'1080x1920',label:'1080 × 1920 · عمودی',width:1080,height:1920},
  {id:'1080x1080',label:'1080 × 1080 · مربع',width:1080,height:1080},
];
const center:Position={x:.5,y:.5};
function Dimension({label,value,min,max,disabled,onCommit}:{label:string;value:number;min:number;max:number;disabled?:boolean;onCommit:(n:number)=>void}) {
  const [input,setInput]=useState(String(value));
  useEffect(()=>setInput(String(value)),[value]);
  const commit=()=>{const n=sizeInRange(digits(input,'en'),min,max,value);setInput(String(n));if(n!==value)onCommit(n);};
  return <label className="ws-dimension">{label}<input dir="ltr" inputMode="numeric" aria-label={label} disabled={disabled} value={input}
    onChange={e=>setInput(e.target.value)} onBlur={commit} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();e.currentTarget.blur();}}}/></label>;
}
type Gesture = { pointer:number; axis:'move'|'width'|'height'|'both'; x:number;y:number; source:Size;
  box:ReturnType<typeof placement>; zoom:number; initialPosition:Position; staged?:Size };
export function Preview({ studio: s }: { studio: Studio }) {
  const [loop, repeat] = useState(false);
  const [audible, sound] = useState(false);
  const [playing, play] = useState(false);
  const [chatText, setChatText] = useState('');
  const end = useRef<number>(0);
  const serial=useRef(0);
  const [background, setBackground] = useState(3);
  const [full, setFull] = useState(false);
  const [framePreset,setFramePreset]=useState('1920x1080');
  const [sceneSize,setSceneSize]=useState<Size>({width:1920,height:1080});
  const [compare, setCompare] = useState(false);
  const [samplePercent,setPercent]=useState<number|null>(null);
  const [scenario,phase]=useState('mid');
  const [zoom,scale]=useState(1);
  const [pos,position]=useState<Position>(center);
  const [pendingSize,setPendingSize]=useState<Size|null>(null);
  const [displayScale,setDisplayScale]=useState(0);
  const canvas=useRef<HTMLDivElement>(null);
  const gesture=useRef<Gesture|null>(null);
  const queue=useRef<number>(0);
  const [remaining,left]=useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const original: Config = s.document?.config || s.defaults;
  const config = compare ? original : s.draft;
  const kind = s.widget.id;
  const goal = kind.startsWith('W05');
  const chat = kind === 'W09' || kind === 'W38';
  const percent=samplePercent??(goal && +config.options.count>0
    ? Math.min(150,Math.floor(+config.options.count*100/Math.max(1,+config.options.target))) : 65);
  const send = (test = false,sequence=0) =>
    frame.current?.contentWindow?.postMessage(
      {
        kind,
        config,
        scenario:test?'mid':scenario, sequence,
        goalPercent: percent,
        test,

        eventType: chat?'chat':s.eventType,
        muted: !test || !audible,
        chatText,
      },
      location.origin,
    );
  function burst(delay=360){
    stop();
    let n=0;
    const next=()=>{
      send(true,++n);left(10-n);play(true);
      if(n<10) queue.current=window.setTimeout(next,chat?delay:3300);
      else end.current=window.setTimeout(()=>play(false),3100);
    };
    next();
  }
  const start = () => {
    window.clearTimeout(queue.current);left(0);
    if (!config.enabled) return;
    send(true,chat?++serial.current:0);
    play(true);
    window.clearTimeout(end.current);
    end.current = window.setTimeout(() => play(false), 3100);
  };
  const stop = () => {
    window.clearTimeout(queue.current);left(0);
    window.clearTimeout(end.current);
    play(false);
    repeat(false);
    frame.current?.contentWindow?.postMessage({ kind, relay: true, muted: true }, location.origin);
    if(chat){serial.current=0;send()}
  };
  useEffect(
    () => () => {
      window.clearTimeout(queue.current);window.clearTimeout(end.current);
    },
    [],
  );
  useEffect(() => {
    serial.current=0;
    window.clearTimeout(queue.current);left(0);send();
    play(false);
    window.clearTimeout(end.current);
    if (!config.enabled) repeat(false);
    if (loop && config.enabled) {
      const id = window.setInterval(() => {
        if (!document.hidden) start();
      }, 3600);
      return () => window.clearInterval(id);
    }
  }, [config, s.eventType, scenario, percent, full, loop, audible]);

  useEffect(() => {
    if (full) dialog.current?.showModal();
    else dialog.current?.close();
  }, [full]);
  useEffect(() => {
    setCompare(false);
  }, [s.draft]);
  const sourceSize:Size=pendingSize||{width:config.width,height:config.height};
  const box=placement(sceneSize,sourceSize,zoom,pos);
  const maxZoom=maxPlacementScale(sceneSize,sourceSize);
  const minZoom=Math.min(.025,maxZoom);
  const fitted=box.zoom===maxZoom;
  useLayoutEffect(()=>{
    const el=canvas.current;
    if(!el)return;
    const measure=()=>{const r=el.getBoundingClientRect();setDisplayScale(Math.min(r.width/sceneSize.width,r.height/sceneSize.height));};
    measure();
    const observer=new ResizeObserver(measure);observer.observe(el);
    return()=>observer.disconnect();
  },[sceneSize.width,sceneSize.height,full]);
  const chooseFrame=(id:string)=>{
    setFramePreset(id);
    const preset=FRAMES.find(p=>p.id===id);
    if(preset)setSceneSize({width:preset.width,height:preset.height});
  };
  const logicalDelta=(e:React.PointerEvent,g:Gesture)=>{
    const r=canvas.current?.getBoundingClientRect();
    const fit=r?Math.min(r.width/sceneSize.width,r.height/sceneSize.height):0;
    return fit>0?{x:(e.clientX-g.x)/fit,y:(e.clientY-g.y)/fit}:{x:0,y:0};
  };
  function begin(e:React.PointerEvent<HTMLElement>,axis:Gesture['axis']) {
    if(e.button!==0||gesture.current||(axis!=='move'&&(compare||s.busy)))return;
    e.preventDefault();e.stopPropagation();
    e.currentTarget.focus({preventScroll:true});
    e.currentTarget.setPointerCapture(e.pointerId);
    gesture.current={pointer:e.pointerId,axis,x:e.clientX,y:e.clientY,source:sourceSize,box,zoom:box.zoom,initialPosition:pos};
  }
  function move(e:React.PointerEvent<HTMLElement>){
    const g=gesture.current;if(!g||g.pointer!==e.pointerId)return;
    const delta=logicalDelta(e,g);
    if(g.axis==='move'){position(centerFor(sceneSize,g.box,g.box.x+delta.x,g.box.y+delta.y));return;}
    const next=resizePlacement(sceneSize,g.source,g.box,delta.x,delta.y,g.axis);
    g.staged={width:next.width,height:next.height};
    setPendingSize(g.staged);position(next.position);
  }
  function finish(e:React.PointerEvent<HTMLElement>,cancel=false){
    const g=gesture.current;if(!g||g.pointer!==e.pointerId)return;
    gesture.current=null;
    if(cancel){position(g.initialPosition);setPendingSize(null);return;}
    if(g.staged&&!compare&&!s.busy&&(g.staged.width!==config.width||g.staged.height!==config.height))s.edit(g.staged);
    setPendingSize(null);
  }
  function keyMove(e:React.KeyboardEvent<HTMLElement>,axis:Gesture['axis']){
    if(e.target!==e.currentTarget)return;
    const delta=e.shiftKey?48:12;
    const dx=e.key==='ArrowLeft'?-delta:e.key==='ArrowRight'?delta:0;
    const dy=e.key==='ArrowUp'?-delta:e.key==='ArrowDown'?delta:0;
    if(!dx&&!dy)return;
    e.preventDefault();e.stopPropagation();
    if(axis==='move'){position(centerFor(sceneSize,box,box.x+dx,box.y+dy));return;}
    if(compare||s.busy)return;
    const next=resizePlacement(sceneSize,sourceSize,box,dx,dy,axis);
    s.edit({width:next.width,height:next.height});position(next.position);
  }
  const changeSource=(key:keyof Size,value:number)=>{ if(!compare&&!s.busy)s.edit({[key]:value}); };
  const content = (
    <>
      <div className="ws-line ws-stage-title">
        <h3>
          <span className="ws-lamp" />
          {compare ? (s.demo ? 'پیش‌فرض' : 'نسخهٔ ذخیره‌شده') : 'آزمایش محلی'}{' '}
          <bdi dir="ltr">{digits(config.width + ' × ' + config.height)}</bdi>
        </h3>
        <div className="ws-actions">
          <button
            className="ws-link"
            aria-pressed={compare}
            disabled={!compare && !s.demo && !s.dirty}
            onClick={() => setCompare(!compare)}
          >
            <Columns2 />
            {compare ? 'بازگشت به ویرایش' : 'مقایسه'}
          </button>
          <button
            className="pb-icon-btn"
            aria-label={full ? 'خروج از تمام‌صفحه' : 'تمام‌صفحه'}
            onClick={() => setFull(!full)}
          >
            {full ? <X /> : <Expand />}
          </button>
        </div>
      </div>
      <div className="ws-canvas-toolbar">
        <label>اندازهٔ بوم پیش‌نمایش<select dir="ltr" aria-label="اندازهٔ بوم پیش‌نمایش" value={framePreset} onChange={e=>chooseFrame(e.target.value)}>
          {FRAMES.map(p=><option key={p.id} value={p.id}>{p.label}</option>)}<option value="custom">اندازهٔ سفارشی</option>
        </select></label>
        <div className="ws-canvas-tag"><Ratio size={15}/><bdi dir="ltr">{digits(sceneSize.width+' × '+sceneSize.height)}</bdi></div>
      </div>
      {framePreset==='custom'&&<div className="ws-canvas-custom">
        <Dimension label="عرض بوم پیش‌نمایش" value={sceneSize.width} min={320} max={3840} onCommit={width=>setSceneSize(v=>({...v,width}))}/>
        <Dimension label="ارتفاع بوم پیش‌نمایش" value={sceneSize.height} min={180} max={3840} onCommit={height=>setSceneSize(v=>({...v,height}))}/>
      </div>}
      <div className="ws-canvas-surround">
        <div ref={canvas} data-chat={chat} className={'ws-stage ws-screen ws-logical-stage ws-view-' + background}
          data-frame-width={sceneSize.width} data-frame-height={sceneSize.height}
          style={{aspectRatio:sceneSize.width+'/'+sceneSize.height,width:'min(100%, calc(var(--ws-preview-height) * '+(sceneSize.width/sceneSize.height)+'))'}}>
          <div className="ws-source-box" data-x={box.x} data-y={box.y} data-width={box.width} data-height={box.height} data-zoom={box.zoom}
            style={{left:box.x/sceneSize.width*100+'%',top:box.y/sceneSize.height*100+'%',width:box.width/sceneSize.width*100+'%',height:box.height/sceneSize.height*100+'%'}}>
            <iframe title="پیش‌نمایش ویجت" src="/widget-engine/?sandbox=demo" ref={frame}
              style={{width:sourceSize.width,height:sourceSize.height,left:0,top:0,transform:'scale('+(displayScale*box.zoom)+')',transformOrigin:'top left',pointerEvents:'none'}}
              onLoad={() => send()}/>
            <div className="ws-placement-target" tabIndex={0} role="group" aria-label="جابجایی ویجت در بوم" aria-describedby="ws-placement-hint"
              onPointerDown={e=>begin(e,'move')} onPointerMove={move} onPointerUp={e=>finish(e)} onPointerCancel={e=>finish(e,true)} onLostPointerCapture={e=>finish(e,true)} onKeyDown={e=>keyMove(e,'move')}>
              <span className="ws-placement-badge" aria-hidden="true"><Move size={12}/></span>
              {!compare&&!s.busy&&(['width','height','both'] as const).map(axis=><button type="button" key={axis} className={'ws-resize-handle ws-resize-'+axis}
                aria-label={axis==='width'?'دستگیرهٔ تغییر عرض':axis==='height'?'دستگیرهٔ تغییر ارتفاع':'دستگیرهٔ تغییر عرض و ارتفاع'}
                title={axis==='width'?'عرض منبع':axis==='height'?'ارتفاع منبع':'عرض و ارتفاع منبع'}
                onPointerDown={e=>begin(e,axis)} onKeyDown={e=>keyMove(e,axis)} />)}
            </div>
          </div>
          {!config.enabled && <span>ویجت خاموش است</span>}
        </div>
      </div>
      <div className="ws-preview-geometry">
        <div className="ws-geometry-header"><span><Maximize2 size={15}/> اندازهٔ واقعی منبع مرورگر (پیکسل)</span><bdi dir="ltr">{digits(sourceSize.width+' × '+sourceSize.height)}</bdi></div>
        <div className="ws-geometry-controls">
          <Dimension label="عرض منبع OBS" value={sourceSize.width} min={150} max={3840} disabled={compare||s.busy} onCommit={n=>changeSource('width',n)}/>
          <Dimension label="ارتفاع منبع OBS" value={sourceSize.height} min={100} max={3840} disabled={compare||s.busy} onCommit={n=>changeSource('height',n)}/>
          <label className="ws-zoom-control">بزرگ‌نمایی روی بوم <output>{digits(Math.round(box.zoom*100))}٪</output><input aria-label="بزرگ‌نمایی روی بوم" type="range" min={minZoom} max={maxZoom} step="any" value={box.zoom} onChange={e=>scale(+e.target.value)}/></label>
          <button type="button" className="ws-link ws-center-button" onClick={()=>{scale(1);position(center)}}><RotateCcw size={14}/> وسط صحنه</button>
        </div>
        <p id="ws-placement-hint">برای جابه‌جایی ویجت آن را بکشید یا با کلیدهای جهت‌دار حرکت دهید؛ دستگیره‌ها ابعاد منبع را تغییر می‌دهند. ابعاد منبع ذخیره می‌شوند، اما اندازهٔ بوم، جابه‌جایی و مقیاس روی بوم فقط شبیه‌سازی جایگاه در OBS هستند.</p>
      </div>
      <div className="ws-line ws-stage-bar">
        <button
          className="ws-button"
          aria-label="تست در پیش‌نمایش"
          disabled={!config.enabled}
          onClick={start}
        >
          <Play />
          {chat?'فرستادن پیام':playing?'پخش دوباره':'پخش نمونه'}
        </button>
        <div className="ws-transport">
          <button
            title="توقف نمونه"
            aria-label="توقف نمونه"
            className="pb-icon-btn"
            onClick={stop}
            disabled={!playing && !loop}
          >
            <Square />
          </button>
          <button
            className="pb-icon-btn"
            aria-label="تکرار نمونه"
            title="تکرار نمونه"
            aria-pressed={loop}
            disabled={!config.enabled}
            onClick={() => repeat(!loop)}
          >
            <Repeat />
          </button>
          {!chat&&!goal&&<button
            className="pb-icon-btn"
            aria-label="صدای نمونه"
            title="صدای نمونه"
            aria-pressed={audible}
            onClick={() => sound(!audible)}
          >
            {audible ? <Volume2 /> : <VolumeX />}
          </button>}
        </div>
        <div className="ws-actions">
          <label>
            <Image />
            <select
              aria-label="پس‌زمینهٔ پیش‌نمایش"
              value={background}
              onChange={(e) => setBackground(+e.target.value)}
            >
              {backgrounds.map((b, i) => (
                <option key={b} value={i}>
                  {b}
                </option>
              ))}
            </select>
          </label>
          <button className="ws-link" aria-pressed={fitted} onClick={() => {scale(fitted?1:maxZoom);position(center)}}>
            {fitted ? <Ratio /> : <Scan />}
            {fitted ? 'اندازهٔ واقعی' : 'نمای نزدیک'}
          </button>
        </div>
      </div>
      {chat&&<div className="wh-compose">
        <input aria-label="پیام آزمایشی" maxLength={180} value={chatText} placeholder="پیام دلخواه را بنویس و Enter بزن"
          onKeyDown={e=>{if(e.key==='Enter'&&!e.nativeEvent.isComposing){e.preventDefault();start()}}}
          onChange={e=>setChatText(e.target.value)}/>
        <button className="ws-button" disabled={!config.enabled||loop} onClick={()=>burst(1150)}>چت عادی</button>
        <button className="ws-button" disabled={!config.enabled||loop} onClick={()=>burst()}>{remaining?digits(remaining)+' در صف':'۱۰ پیام سریع'}</button>
      </div>}
      {!goal&&<div className="ws-line ws-scenario">
        <select value={scenario} aria-label="وضعیت آزمایشی" onChange={e=>phase(e.target.value)}>
          <option value="mid">دادهٔ نمونه</option><option value="empty">بدون رویداد</option>
          {kind==='W19'&&<option value="start">آغاز رأی‌گیری</option>}
          {(kind==='W19'||(kind.startsWith('W17')&&kind!=='W17g'))&&<option value="end">پایان</option>}
        </select>
        {(['W01','W02','W04'].includes(kind))&&<button disabled={!config.enabled||loop} className="ws-link" onClick={()=>burst()}>{remaining?digits(remaining)+' در صف':chat?'۱۰ پیام سریع':'۱۰ رویداد پیاپی'}</button>}
      </div>}
      {config.theme==='art-derby'&&config.options?.modeLabel!=='نتیجه'&&<button className="ws-button" disabled={compare} onClick={()=>s.edit({options:{...config.options,modeLabel:'نتیجه'}})}>استفاده از دادهٔ نتیجهٔ مسابقه</button>}
      {config.theme==='art-stand'&&config.options?.label!=='برترین حامیان'&&<button className="ws-button" disabled={compare} onClick={()=>s.edit({options:{...config.options,label:'برترین حامیان'}})}>استفاده از رتبهٔ حامیان</button>}
      {goal && (
        <div className="ws-line ws-scenario">
          <label>
            پیشرفت نمونه
            <input
              type="range"
              aria-label="درصد آزمایشی"
              min="0"
              max="150"
              value={percent ?? 0}
              onChange={(e) => setPercent(+e.target.value)}
            />
            <output>{digits(percent) + '٪'}</output>
          </label>
          <button className="ws-button" onClick={()=>setPercent(percent>=150?10:Math.min(150,percent+10))}>حمایت ۱۰٪+</button>
          {[0,65,100,125].map(n=><button key={n} className="ws-link" aria-pressed={percent===n} onClick={()=>setPercent(n)}>{digits(n)}٪</button>)}
        </div>
      )}
      {kind === 'W01' && (
        <div role="group" aria-label="رویداد آزمایشی" className="ws-scenario ws-events">
          {Object.entries(events).map(([k, v]) => (
            <button key={k} aria-pressed={s.eventType === k} onClick={() => s.setEventType(k)}>
              {v}
            </button>
          ))}
          <select
            aria-label="همهٔ رویدادها"
            value={s.eventType}
            onChange={(e) => s.setEventType(e.target.value)}
          >
            {Object.keys(alerts).map((key) => (
              <option key={key} value={key}>
                {alerts[key][0]}
              </option>
            ))}
          </select>
        </div>
      )}
    </>
  );
  return (
    <section className="ws-preview ws-panel glass-card">
      {!full && content}
      <dialog
        className="ws-theatre ws-panel"
        ref={dialog}
        onCancel={() => setFull(false)}
        aria-label="پیش‌نمایش بزرگ"
      >
        {full && content}
      </dialog>
    </section>
  );
}
