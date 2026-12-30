import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { placement, centerFor, resizePlacement, maxPlacementScale, sizeInRange, canvasPlacement, alignPlacement } from './previewGeometry.mjs';
import './preview-canvas.css';
import { inspectScale, inspectRasterQuality } from './pixelQuality.mjs';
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
  X,
} from 'lucide-react';

import { alerts, digits, type Config, type CanvasPlacement } from './registry';
import type { useStudio } from './useStudio';
import {usePreviewRecovery} from './usePreviewRecovery';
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
  box:ReturnType<typeof placement>; staged?:Size; stagedPosition?:Position };
const ALIGNMENTS = [
  ['left','top','بالا چپ'],['center','top','بالا وسط'],['right','top','بالا راست'],
  ['left','center','وسط چپ'],['center','center','وسط صحنه'],['right','center','وسط راست'],
  ['left','bottom','پایین چپ'],['center','bottom','پایین وسط'],['right','bottom','پایین راست'],
] as const;
export function Preview({ studio: s }: { studio: Studio }) {
  const [loop, repeat] = useState(false);
  const [audible, sound] = useState(false);
  const [playing, play] = useState(false);
  const [chatText, setChatText] = useState('');
  const end = useRef<number>(0);
  const serial=useRef(0);
  const [background, setBackground] = useState(3);
  const [full, setFull] = useState(false);
  const [inspect,setInspect]=useState(false);
  const [inspectionZoom,setInspectionZoom]=useState<1|2>(1);
  const [inspectionSource,setInspectionSource]=useState<'canvas'|'direct'>('canvas');
  const [deviceScale,setDeviceScale]=useState(()=>typeof window==='undefined'?1:window.devicePixelRatio||1);
  const [rasterWarnings,setRasterWarnings]=useState<ReturnType<typeof inspectRasterQuality>>([]);
  const closeFull=()=>{setInspect(false);setFull(false);};
  const [customFrame,setCustomFrame]=useState(false);
  const [compare, setCompare] = useState(false);
  const [samplePercent,setPercent]=useState<number|null>(null);
  const [scenario,phase]=useState('mid');
  const [pendingPosition,setPendingPosition]=useState<Position|null>(null);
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
  const health=usePreviewRecovery(frame,kind,true,String(full)+':'+String(inspect));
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
  }, [config, s.eventType, scenario, percent, full, inspect, loop, audible]);

  useEffect(() => {
    if (full) dialog.current?.showModal();
    else dialog.current?.close();
  }, [full]);
  useEffect(() => {
    setCompare(false);
  }, [s.draft]);
  const currentLayout=canvasPlacement(config.canvasPlacement) as CanvasPlacement;
  const sceneSize={width:currentLayout.width,height:currentLayout.height};
  const framePreset=customFrame?'custom':FRAMES.find(p=>p.width===sceneSize.width&&p.height===sceneSize.height)?.id||'custom';
  const zoom=currentLayout.zoom;
  const pos=pendingPosition||{x:currentLayout.x,y:currentLayout.y};
  const locked=compare||s.busy||inspect;
  const editPlacement=(patch:Partial<CanvasPlacement>)=>{
    if(!locked)s.edit({canvasPlacement:{...currentLayout,...patch}});
  };
  const sourceSize:Size=pendingSize||{width:config.width,height:config.height};
  const box=placement(sceneSize,sourceSize,zoom,pos);
  const maxZoom=maxPlacementScale(sceneSize,sourceSize);
  const minZoom=Math.min(.025,maxZoom);
  const fitted=box.zoom===maxZoom;
  const qualityScale=inspectionSource==='canvas'?box.zoom:1;
  const qualityWidth=sourceSize.width*qualityScale,qualityHeight=sourceSize.height*qualityScale;
  const pixelScale=inspectScale(qualityScale,deviceScale,inspectionZoom);
  useEffect(()=>{
    const refresh=()=>setDeviceScale(window.devicePixelRatio||1);
    window.addEventListener('resize',refresh);
    return()=>window.removeEventListener('resize',refresh);
  },[]);
  useEffect(()=>{
    if(!inspect){setRasterWarnings([]);return;}
    const measure=()=>{
      const doc=frame.current?.contentDocument;
      if(!doc)return;
      const warnings=inspectRasterQuality(doc,qualityScale);
      setRasterWarnings(previous=>JSON.stringify(previous)===JSON.stringify(warnings)?previous:warnings);
    };
    measure();const id=window.setInterval(measure,650);return()=>window.clearInterval(id);
  },[inspect,config,qualityScale]);
  useLayoutEffect(()=>{
    const el=canvas.current;
    if(!el)return;
    const measure=()=>{const r=el.getBoundingClientRect();setDisplayScale(Math.min(r.width/sceneSize.width,r.height/sceneSize.height));};
    measure();
    const observer=new ResizeObserver(measure);observer.observe(el);
    return()=>observer.disconnect();
  },[sceneSize.width,sceneSize.height,full,inspect]);
  const chooseFrame=(id:string)=>{
    setCustomFrame(id==='custom');
    const preset=FRAMES.find(p=>p.id===id);
    if(preset)editPlacement({width:preset.width,height:preset.height});
  };
  const logicalDelta=(e:React.PointerEvent,g:Gesture)=>{
    const r=canvas.current?.getBoundingClientRect();
    const fit=r?Math.min(r.width/sceneSize.width,r.height/sceneSize.height):0;
    return fit>0?{x:(e.clientX-g.x)/fit,y:(e.clientY-g.y)/fit}:{x:0,y:0};
  };
  function begin(e:React.PointerEvent<HTMLElement>,axis:Gesture['axis']) {
    if(e.button!==0||gesture.current||locked)return;
    e.preventDefault();e.stopPropagation();
    e.currentTarget.focus({preventScroll:true});
    e.currentTarget.setPointerCapture(e.pointerId);
    gesture.current={pointer:e.pointerId,axis,x:e.clientX,y:e.clientY,source:sourceSize,box};
  }
  function move(e:React.PointerEvent<HTMLElement>){
    const g=gesture.current;if(!g||g.pointer!==e.pointerId)return;
    const delta=logicalDelta(e,g);
    if(g.axis==='move'){
      g.stagedPosition=centerFor(sceneSize,g.box,g.box.x+delta.x,g.box.y+delta.y);
      setPendingPosition(g.stagedPosition);return;
    }
    const next=resizePlacement(sceneSize,g.source,g.box,delta.x,delta.y,g.axis);
    g.staged={width:next.width,height:next.height};
    g.stagedPosition=next.position;setPendingSize(g.staged);setPendingPosition(next.position);
  }
  function finish(e:React.PointerEvent<HTMLElement>,cancel=false){
    const g=gesture.current;if(!g||g.pointer!==e.pointerId)return;
    gesture.current=null;
    if(!cancel&&!locked&&g.stagedPosition){
      s.edit({...g.staged,canvasPlacement:{...currentLayout,...g.stagedPosition,zoom:g.box.zoom}});
    }
    setPendingSize(null);setPendingPosition(null);
  }
  function keyMove(e:React.KeyboardEvent<HTMLElement>,axis:Gesture['axis']){
    if(e.target!==e.currentTarget)return;
    const delta=e.shiftKey?48:12;
    const dx=e.key==='ArrowLeft'?-delta:e.key==='ArrowRight'?delta:0;
    const dy=e.key==='ArrowUp'?-delta:e.key==='ArrowDown'?delta:0;
    if(!dx&&!dy)return;
    e.preventDefault();e.stopPropagation();
    if(locked)return;
    if(axis==='move'){editPlacement({...centerFor(sceneSize,box,box.x+dx,box.y+dy),zoom:box.zoom});return;}
    const next=resizePlacement(sceneSize,sourceSize,box,dx,dy,axis);
    s.edit({width:next.width,height:next.height,canvasPlacement:{...currentLayout,...next.position,zoom:box.zoom}});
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
          <button type="button" className="ws-link" aria-pressed={inspect}
            onClick={()=>{if(inspect)setInspect(false);else{setInspectionZoom(1);setInspectionSource('canvas');setInspect(true);setFull(true)}}}>
            <Scan size={15}/>{inspect?'بازگشت به بوم':'بررسی کیفیت ۱۰۰٪'}
          </button>
          <button
            className="pb-icon-btn"
            aria-label={full ? 'خروج از تمام‌صفحه' : 'تمام‌صفحه'}
            onClick={() => full?closeFull():setFull(true)}
          >
            {full ? <X /> : <Expand />}
          </button>
        </div>
      </div>
      {inspect ? <div className="ws-pixel-inspector">
        <div className="ws-pixel-head">
          <div><strong>بازبینی وضوح خروجی</strong>
            <small>بدون کوچک‌سازی کل بوم؛ فقط خود ویجت در اندازهٔ پیکسلی خروجی دیده می‌شود.</small></div>
          <div className="ws-pixel-zoom" role="group" aria-label="بزرگ‌نمایی بررسی کیفیت">
            {([1,2] as const).map(value=><button type="button" key={value} aria-pressed={inspectionZoom===value}
              onClick={()=>setInspectionZoom(value)}>{digits(value*100)}٪</button>)}
          </div>
        </div>
        <div className="ws-pixel-zoom" role="group" aria-label="حالت خروجی برای بررسی">
          <button type="button" aria-pressed={inspectionSource==='canvas'} onClick={()=>setInspectionSource('canvas')}>تمام‌بوم</button>
          <button type="button" aria-pressed={inspectionSource==='direct'} onClick={()=>setInspectionSource('direct')}>ویجت مستقیم</button>
        </div>
        <div className="ws-pixel-details">
          <span>رزولوشن رندر <bdi dir="ltr">{digits(sourceSize.width+' × '+sourceSize.height)}</bdi></span>
          <span>ابعاد خروجی انتخاب‌شده <bdi dir="ltr">{digits(Math.round(qualityWidth)+' × '+Math.round(qualityHeight))}</bdi></span>
        </div>
        <div className="ws-pixel-scroll" tabIndex={0} aria-label="تصویر واقعی برای بررسی کیفیت">
          <div className={'ws-pixel-output ws-view-'+background}
            data-device-pixel-ratio={deviceScale} data-magnification={inspectionZoom}
            data-output-width={qualityWidth} data-output-height={qualityHeight}
            style={{width:sourceSize.width*pixelScale,height:sourceSize.height*pixelScale}}>
            <iframe key={health.version} title="پیش‌نمایش ویجت" src="/widget-engine/?sandbox=demo" ref={frame}
              style={{width:sourceSize.width,height:sourceSize.height,transform:'scale('+pixelScale+')'}}
              onLoad={()=>{health.onLoad();send()}}/>
            {!config.enabled&&<span>ویجت خاموش است</span>}
          </div>
        </div>
        <p>در ۱۰۰٪ هر پیکسل خروجی برابر یک پیکسل فیزیکی صفحه است؛ برای دیدن جزئیات بیشتر ۲۰۰٪ را بزنید و تصویر را اسکرول کنید. این ابزار تنظیمات و مقیاس ذخیره‌شدهٔ OBS را تغییر نمی‌دهد.</p>
        {rasterWarnings.length>0&&<div className="ws-pixel-warning" role="status">
          {rasterWarnings.map((warning,i)=><span key={i}>
            {warning.kind==='companion'?'تصویر تزئینی این تم':'تصویر/رسانهٔ ویجت'} از <bdi dir="ltr">{digits(warning.native.width+' × '+warning.native.height)}</bdi> به <bdi dir="ltr">{digits(warning.output.width+' × '+warning.output.height)}</bdi> پیکسل بزرگ شده و ممکن است نرم دیده شود.
            {warning.kind==='companion'?' برای وضوح بیشتر، اندازهٔ تزئین را کمتر یا از تم برداری استفاده کنید.':' فایل با رزولوشن بالاتر استفاده کنید.'}
          </span>)}
        </div>}
      </div>:<>
      <div className="ws-canvas-toolbar">
        <label>اندازهٔ بوم پیش‌نمایش<select dir="ltr" aria-label="اندازهٔ بوم پیش‌نمایش" value={framePreset} disabled={locked} onChange={e=>chooseFrame(e.target.value)}>
          {FRAMES.map(p=><option key={p.id} value={p.id}>{p.label}</option>)}<option value="custom">اندازهٔ سفارشی</option>
        </select></label>
        <div className="ws-canvas-tag"><Ratio size={15}/><bdi dir="ltr">{digits(sceneSize.width+' × '+sceneSize.height)}</bdi></div>
      </div>
      {framePreset==='custom'&&<div className="ws-canvas-custom">
        <Dimension label="عرض بوم پیش‌نمایش" value={sceneSize.width} min={320} max={3840} disabled={locked} onCommit={width=>editPlacement({width})}/>
        <Dimension label="ارتفاع بوم پیش‌نمایش" value={sceneSize.height} min={180} max={3840} disabled={locked} onCommit={height=>editPlacement({height})}/>
      </div>}
      <div className="ws-canvas-surround">
        <div ref={canvas} data-chat={chat} className={'ws-stage ws-screen ws-logical-stage ws-view-' + background}
          data-frame-width={sceneSize.width} data-frame-height={sceneSize.height}
          style={{aspectRatio:sceneSize.width+'/'+sceneSize.height,width:'min(100%, calc(var(--ws-preview-height) * '+(sceneSize.width/sceneSize.height)+'))'}}>
          <div className="ws-source-box" data-x={box.x} data-y={box.y} data-width={box.width} data-height={box.height} data-zoom={box.zoom}
            style={{left:box.x/sceneSize.width*100+'%',top:box.y/sceneSize.height*100+'%',width:box.width/sceneSize.width*100+'%',height:box.height/sceneSize.height*100+'%'}}>
            <iframe key={health.version} title="پیش‌نمایش ویجت" src="/widget-engine/?sandbox=demo" ref={frame}
              style={{width:sourceSize.width,height:sourceSize.height,left:0,top:0,transform:'scale('+(displayScale*box.zoom)+')',transformOrigin:'top left',pointerEvents:'none'}}
              onLoad={()=>{health.onLoad();send()}}/>
            <div className="ws-placement-target" tabIndex={locked?-1:0} role="group" aria-disabled={locked} aria-label="جابجایی ویجت در بوم" aria-describedby="ws-placement-hint"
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
      <p className="ws-preview-fit-note">
        کل بوم در اندازهٔ {digits(Math.round(displayScale*100))}٪ روی این نمایشگر جا شده؛
        برای دیدن کیفیت واقعی متن و تصویر، «بررسی کیفیت ۱۰۰٪» را بزنید.
      </p>
      <div className="ws-preview-geometry">
        <div className="ws-geometry-header"><span><Maximize2 size={15}/> ابعاد رندر خود ویجت (پیکسل)</span><bdi dir="ltr">{digits(sourceSize.width+' × '+sourceSize.height)}</bdi></div>
        <div className="ws-geometry-controls">
          <Dimension label="عرض منبع OBS" value={sourceSize.width} min={150} max={3840} disabled={compare||s.busy} onCommit={n=>changeSource('width',n)}/>
          <Dimension label="ارتفاع منبع OBS" value={sourceSize.height} min={100} max={3840} disabled={compare||s.busy} onCommit={n=>changeSource('height',n)}/>
          <label className="ws-zoom-control">مقیاس جای‌گذاری روی بوم <output>{digits(Math.round(box.zoom*100))}٪</output><input aria-label="بزرگ‌نمایی روی بوم" type="range" min={minZoom} max={maxZoom} step="any" value={box.zoom} disabled={locked} onChange={e=>editPlacement({zoom:+e.target.value})}/></label>
          <button type="button" className="ws-link ws-center-button" disabled={locked} onClick={()=>editPlacement({zoom:Math.min(1,maxZoom)})}>مقیاس ۱۰۰٪ (تا حد جا شدن)</button>
        </div>
        <div className="ws-layout-position">
          <span>جانمایی سریع <bdi dir="ltr">X: {Math.round(box.x)} / Y: {Math.round(box.y)}</bdi></span>
          <div className="ws-align-grid" role="group" aria-label="جانمایی سریع">
            {ALIGNMENTS.map(([h,v,label])=>{
              const aligned=alignPlacement(sceneSize,box,h,v);
              const point=placement(sceneSize,sourceSize,box.zoom,aligned);
              return <button type="button" key={h+v} dir="rtl" disabled={locked}
                aria-pressed={Math.abs(point.x-box.x)<.5&&Math.abs(point.y-box.y)<.5}
                onClick={()=>editPlacement({...aligned,zoom:box.zoom})}>{label}</button>;
            })}
          </div>
        </div>
        <p id="ws-placement-hint">ویجت را بکشید یا با کلیدهای جهت‌دار جابه‌جا کنید؛ دستگیره‌ها ابعاد واقعی خود ویجت را تغییر می‌دهند و مقیاس، اندازهٔ قرارگیری را بدون تغییر ابعاد رندر تنظیم می‌کند. اندازه و جایگاه با «ذخیرهٔ ویجت» ثبت می‌شوند و فقط لینک جدیدِ تمام‌بوم از آن‌ها استفاده می‌کند. لینک قدیمی همان رفتار قبلی را دارد.</p>
      </div>
      </>}
      {health.failed&&<div className="ws-preview-unavailable" role="alert"><span>پیش‌نمایش بارگذاری نشد؛ تنظیمات ویجت دست‌نخورده است.</span><button type="button" className="ws-button" onClick={health.retry}>تلاش دوباره برای پیش‌نمایش</button></div>}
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
          {!inspect&&<button className="ws-link" aria-pressed={fitted} disabled={locked} onClick={() => editPlacement({zoom:fitted?Math.min(1,maxZoom):maxZoom,...center})}>
            {fitted ? <Ratio /> : <Scan />}
            {fitted ? 'مقیاس واقعی' : 'پرکردن بوم'}
          </button>}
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
        onCancel={closeFull}
        aria-label="پیش‌نمایش بزرگ"
      >
        {full && content}
      </dialog>
    </section>
  );
}
