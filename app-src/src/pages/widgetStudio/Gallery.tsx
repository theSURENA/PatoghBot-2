import React, { useEffect, useRef, useState } from 'react';
import { Columns2, Square, ArrowRight, Heart, Play, Pause, Search, SlidersHorizontal, Sparkles, Bell, Target, MessageCircle, ChartNoAxesCombined, Clock3, Music, Monitor, Gamepad2, Wrench, ChevronLeft, Filter, LayoutGrid } from 'lucide-react';
import { usePatogh } from '../../context/PatoghContext';
import { requestApi } from '../../api/client';
import { digits, registry, settings, applySkinToConfig, getTheme } from './registry';
import { collectionFor, chooseDesign } from './design/themes.mjs';
import { finishesFor, finishes, finishFor, liquidCompatible } from '../../../../public/widget-engine/collection.mjs';
import { loadCustomThemes, readDemoStore, type useStudio } from './useStudio';
import {usePreviewRecovery} from './usePreviewRecovery';

import { themeCollections,collectionThemes,type ThemeCollection } from './libraryGroups';
import { flowFor } from '../../../../public/widget-flow/presets.mjs';
import { flows, themeFlows } from './chatFlowCatalog.mjs';
import { hubThemeDeck, hubInterval, hubPreviewKindsWithoutTheme } from './hubPreview';

type Studio = ReturnType<typeof useStudio>;
export type SampleLook={theme:any;keep:boolean};
export const applyLook=(kind:string,c:any,look:SampleLook)=>chooseDesign(kind,c,look.theme,look.keep);
const priority=['W09','W01','W05','W00','W17a','W06','W19','W23','W11','W12','W26','scene'];
export const hiddenWidgets = new Set(['scene','W24']);
export const soonWidgets = new Set(['W26']);
const widgets=[...registry.values()].sort((a,b)=>(priority.indexOf(a.id)+1||99)-(priority.indexOf(b.id)+1||99));
const words=[
  'welcome','alert donation follow raid gift sub','conditional alert','alert queue','tts','goal donation donofa remit reymit دونوفا ریمیت','labels leaderboard top حامیان برترین‌ها','events list','counter','chat live','pinned chat',
  'screen starting brb ending','camera webcam frame','transition','panel','empty','emote rain','timer clock','ticker','poll vote','wheel raffle','jar tip','boss train','music song now playing آهنگ','credits','activity','scoreboard match banner','bingo game queue','action card','canvas','captions subtitle','drawing','custom css js','timeline','chat game','shop charity','assets qr','season','chat hub','test','prompt','templates','sounds','install obs','health','transfer',
];
const aliases={scene:'scene obs',W17a:'countdown timer',W17b:'donationthon subathon',W17c:'stopwatch',W17d:'clock',W17f:'pomodoro',W17g:'tasks',W46:'social media شبکه اجتماعی لینک'};
const categories={
  'پیام و آلرت':'00 01 02 03 04','حمایت و هدف':'05 05b 05c 05d 05e 21 22 35','چت':'09 10 30 38',
  'آمار':'06 07 25','زمان و شمارنده':'08 17 17a 17b 17c 17d 17f 17g','موسیقی':'23',
  'صحنه و قاب':'11 12 13 14 15 18 24 26 33 37 32 46 scene','تعامل و بازی':'16 19 20 27 28 29 31 34',
  'ابزارهای استودیو':'36 39 40 41 42 43 44 45','قدیمی':'17e',
};
const category=(id:string)=>Object.keys(categories).find(k=>categories[k].split(' ').includes(id.replace(/^W/,'')));
const norm=(s:string)=>s.toLowerCase().replace(/دخترانه/g,'دخترونه').replace(/ي/g,'ی').replace(/ك/g,'ک').replace(/[آأ]/g,'ا').replace(/[\s‌ـ]/g,'');
const names={W01:'هشدار زنده',W05:'نوار هدف حمایت',W06:'برترین‌ها و برچسب‌ها',W09:'چت زنده',W23:'آهنگ فعلی'};
function read(key:string):string[]{
  try{const a=JSON.parse(localStorage.getItem(key)||'[]');return Array.isArray(a)?a.filter(id=>registry.has(id)):[];}catch{return [];}
}
function store(key:string,value:string[]){try{localStorage.setItem(key,JSON.stringify(value));}catch{}}
const lead={W00:'art-luna',W01:'art-cherry',W05:'art-capsule',W09:'art-post',W18:'art-crawl',W21:'art-goblet',W23:'art-deckmix',W25:'art-trail',W34:'art-board',W02:'art-slip',W04:'art-desktop',W06:'art-stand',W07:'art-deck',W10:'art-patch',W11:'art-curtain',W17d:'art-clockwork',W17a:'art-countface',W17b:'art-marathon',W17c:'art-splits',W17f:'art-countface',W38:'art-ribbon'};
function preferred(kind:string){
  const themes=collectionFor(kind);
  return themes.find(t=>t.id===lead[kind]) || themes.find(t=>t.family==='art') || themes[Number(kind.slice(1))%6] || themes[0];
}

// Only mount visible sources. No copied settings, link, actor, custom code or media.
type PreviewVariant={id:string;label:string;flow?:string;enter?:string;event?:string;scenario?:'start'|'mid'|'end';percent?:number;options?:Record<string,unknown>};
const chatKind=(id:string)=>id==='W09'||id==='W38';
const safeEntries:PreviewVariant[]=[
  {id:'fade',enter:'fade',label:'محو نرم'},
  {id:'slide-up',enter:'slide-up',label:'ورود از پایین'},
  {id:'scale',enter:'scale',label:'بزرگ شدن آرام'},
  {id:'wipe-left',enter:'wipe-left',label:'باز شدن از کنار'},
];
function previewVariants(kind:string,t:any,carousel:boolean):PreviewVariant[]{
  const base:PreviewVariant={id:'theme',label:'چیدمان خود تم'};
  if(!carousel)return [base];
  if(chatKind(kind)){
    const original=flowFor(t.baseTheme||t.id);
    base.label=original&&flows[original]?'خود تم · '+flows[original][0]:base.label;
    // Start with the new horizontal/vertical pair and other clearly
    // different geometries, then demonstrate the remaining supported flows.
    const order=['stack','strip','tiles','splitcard','reply','rail','focus','label','code','ticket','clear','comic'];
    return [base,...order.filter(id=>id!==original).map(id=>({id,label:flows[id][0],flow:id}))];
  }
  const progress:PreviewVariant[]=[
    {id:'start',label:'شروع هدف',scenario:'start',percent:0},
    {id:'mid',label:'میانهٔ هدف',scenario:'mid',percent:52},
    {id:'end',label:'تکمیل هدف',scenario:'end',percent:100},
  ];
  // Alter sample events or progress, not the theme's silhouette or assets.
  if(kind.startsWith('W05'))return [{...base,label:'هدف · ۶۵٪'},...progress];
  if(['W21','W22','W35'].includes(kind))return [{...base,label:'وضعیت عادی'},...progress.filter(v=>v.id!=='mid')];
  if(kind==='W00'){
    const original=t.design?.animation?.enter;
    return [{...base,label:'ورود خود تم'},...safeEntries.filter(v=>v.id!==original)];
  }
  if(['W01','W02'].includes(kind)){
    const events:PreviewVariant[]=[{...base,label:'حمایت',event:'donation'},
      {id:'follow',label:'فالو',event:'follow'},{id:'sub',label:'ساب',event:'sub'},
      {id:'raid',label:'رید',event:'raid'},{id:'gift',label:'هدیهٔ گروهی',event:'giftsub_bulk'}];
    const original=t.design?.animation?.enter;
    if(kind==='W01'&&!t.gaming&&!String(t.baseTheme||t.id).startsWith('art-game-'))
      events.push(...safeEntries.filter(v=>v.id!==original));
    return events;
  }
  if(kind==='W04')return [{...base,label:'خواندن حمایت'},{id:'support-more',label:'حمایت بزرگ‌تر',options:{minimum:520000}}];
  if(kind==='W03'||kind==='W08')return [{...base,label:'در حال فعالیت'},{id:'start',label:'شروع خالی',scenario:'start'}];
  if(kind==='W06')return [{...base,label:'خود تم'},{id:'leaders',label:'برترین حامیان',options:{label:'برترین حامیان',period:'هفته'}},{id:'latest',label:'آخرین حمایت',options:{label:'آخرین حمایت'}}];
  if(['W07','W25'].includes(kind))return [{...base,label:'همهٔ رویدادها'},{id:'donors',label:'فقط حمایت‌ها',options:{event:'حمایت'}},{id:'followers',label:'فقط فالوها',options:{event:'فالو'}}];
  if(kind==='W19')return [{...base,label:'رأی‌گیری فعال'},{id:'start',label:'آغاز رأی‌گیری',scenario:'start'},{id:'end',label:'نتیجهٔ رأی‌گیری',scenario:'end'}];
  if(kind==='W20')return [{...base,label:'شرکت‌کنندگان'},{id:'winner',label:'انتخاب برنده',scenario:'end',options:{draw:2}}];
  if(kind==='W10')return [{...base,label:'پیام ثابت'},{id:'chat-rules',label:'قوانین چت',options:{pin:'لطفاً احترام همدیگر را حفظ کنیم 💚'}},{id:'notice',label:'اطلاعیهٔ نمونه',options:{pin:'تا چند دقیقهٔ دیگر بازی جدید شروع می‌شود'}}];
  if(kind==='W11')return [{...base,label:'صفحهٔ خود تم'},{id:'break',label:'استراحت',options:{screen:'چند لحظه استراحت'}},{id:'end-stream',label:'پایان پخش',options:{screen:'تا دیدار بعد'}}];
  if(kind==='W12')return [{...base,label:'قاب خود تم'},{id:'no-label',label:'بدون عنوان',options:{label:false}},{id:'thick',label:'حاشیهٔ ضخیم‌تر',options:{stroke:10}}];
  if(kind==='W13')return [{...base,label:'گذار خود تم'},{id:'left',label:'گذار از چپ',options:{direction:'چپ'}},{id:'up',label:'گذار از بالا',options:{direction:'بالا'}}];
  if(kind==='W27')return [{...base,label:'چیدمان خود تم'},{id:'tasks',label:'فهرست کارها',options:{format:'وظایف',list:''}},{id:'bingo',label:'بینگو',options:{format:'بینگو',list:''}}];
  if(kind==='W28')return [{...base,label:'انتخاب نمونه'},{id:'draw-2',label:'انتخاب دوم',options:{draw:1}},{id:'draw-3',label:'انتخاب سوم',options:{draw:2}}];
  if(kind==='W46')return [{...base,label:'حساب تکی',options:{socialMode:'تکی'}},{id:'social-group',label:'حساب‌های هم‌زمان',options:{socialMode:'هم‌زمان',socialLayout:'افقی'}},{id:'social-column',label:'حساب‌های عمودی',options:{socialMode:'هم‌زمان',socialLayout:'عمودی'}},{id:'social-rotate',label:'حساب‌های چرخشی',options:{socialMode:'چرخشی',socialInterval:2}}];
  if(kind==='W16')return [{...base,label:'رگبار شکلک'},{id:'small-rain',label:'شکلک‌های کمتر',options:{particles:7}},{id:'full-rain',label:'رگبار پرتر',options:{particles:28}}];
  if(kind==='W23')return [{...base,label:'آهنگ نمونه'},{id:'track-2',label:'آهنگ بعدی',options:{list:'مدار کاغذی · پروژهٔ فرضیِ ماه'}},{id:'track-3',label:'آهنگ سوم',options:{list:'Sky in a Bottle · Imaginary Lantern'}}];
  if(['W17a','W17b','W17c','W17f'].includes(kind))return [{...base,label:'زمان عادی'},{id:'start',label:'شروع زمان',scenario:'start',options:{elapsed:0}},{id:'end',label:'پایان زمان',scenario:'end'}];
  return [base];
}

// A single pair of observers for the complete library (including archive).
// Each tile owns only a small callback; no per-card polling or offscreen iframe.
const tileObservers=new Map<Element,{near:(entry:IntersectionObserverEntry)=>void;view:(entry:IntersectionObserverEntry)=>void}>();
let nearObserver:IntersectionObserver|undefined,viewObserver:IntersectionObserver|undefined;
function observeTile(el:Element,near:(entry:IntersectionObserverEntry)=>void,view:(entry:IntersectionObserverEntry)=>void){
  nearObserver??=new IntersectionObserver(entries=>entries.forEach(e=>tileObservers.get(e.target)?.near(e)),{rootMargin:'60px'});
  viewObserver??=new IntersectionObserver(entries=>entries.forEach(e=>tileObservers.get(e.target)?.view(e)),{threshold:[0,.08]});
  tileObservers.set(el,{near,view});nearObserver.observe(el);viewObserver.observe(el);
  return ()=>{
    nearObserver?.unobserve(el);viewObserver?.unobserve(el);tileObservers.delete(el);
    if(!tileObservers.size){nearObserver?.disconnect();viewObserver?.disconnect();nearObserver=viewObserver=undefined}
  };
}
const Tile=React.memo(function Tile({kind,t,active=false,autoActive=false,compact=true,carousel=false,previewing=false,variantStep=0,onStop,onAvailability,hub=false}:{
  kind:string;t:any;active?:boolean;autoActive?:boolean;compact?:boolean;carousel?:boolean;previewing?:boolean;variantStep?:number;onStop?:()=>void;onAvailability?:(ready:boolean)=>void;hub?:boolean
}){
  const host=useRef<HTMLSpanElement>(null),frame=useRef<HTMLIFrameElement>(null);
  const [visible,show]=useState(false),[inView,setInView]=useState(false);
  useEffect(()=>{
    if(!host.current)return;
    // Idle samples are loaded only near the viewport. A running sample must
    // actually be in the viewport (not merely within the preload margin).
    let mountTimer=0;
    const remove=observeTile(host.current,entry=>{
      window.clearTimeout(mountTimer);
      if(!entry.isIntersecting)show(false);
      else mountTimer=window.setTimeout(()=>show(true),60+Math.random()*340);
    },entry=>setInView(entry.isIntersecting&&entry.intersectionRatio>.08));
    return ()=>{window.clearTimeout(mountTimer);remove()};
  },[]);
  const health=usePreviewRecovery(frame,kind,visible);
  const {loaded,failed}=health;
  useEffect(()=>{onAvailability?.(inView&&loaded&&!failed)},[inView,loaded,failed,onAvailability]);
  const [shown,showVariant]=useState(0);
  const previousManual=useRef(false);
  const chat=chatKind(kind),goal=kind.startsWith('W05');
  const variants=previewVariants(kind,t,carousel);
  const manualRunning=active&&inView,autoRunning=autoActive&&inView;
  const running=manualRunning||autoRunning;
  const playedInView=useRef(false);
  useEffect(()=>{
    if(!previewing){playedInView.current=false;return}
    if(inView){playedInView.current=true;return}
    // A visible mobile play button can sit below its near-mounted canvas.
    // Wait for the deliberate scroll/observer update before cancelling, but
    // never animate offscreen (manualRunning still requires inView).
    const timer=window.setTimeout(()=>onStop?.(),playedInView.current?180:1000);
    return ()=>window.clearTimeout(timer);
  },[previewing,inView]);
  useEffect(()=>{
    if(manualRunning&&!previousManual.current&&failed)health.retry();
    else if(manualRunning&&failed)onStop?.();
    previousManual.current=manualRunning;
  },[manualRunning,failed,health.retry]);
  useEffect(()=>{
    if(!visible||!loaded||failed)return;
    let alive=true;
    const timers:number[]=[];
    const later=(fn:()=>void,ms:number)=>timers.push(window.setTimeout(()=>{if(alive)fn()},ms));
    function send(variant:PreviewVariant,sequence:number,test:boolean,goalPercent=variant.percent??65){
      if(!alive||!frame.current)return;
      const c=chooseDesign(kind,settings(kind),t);
      c.reducedMotion=running?'auto':'on';
      // No continuous decorative motion in a catalog thumbnail, including
      // while the one interactive sample is showing an entrance.
      c.animation={...c.animation,idle:'none'};
      c.frame={...c.frame,animated:false};
      c.texture={...c.texture,animated:false};
      if(variant.flow){
        c.layout.chatFlow=variant.flow;
        if(c.animIn==='none')c.animIn='fade';
      }
      if(variant.enter){
        c.animIn=variant.enter;c.animation.enter=variant.enter;
      }
      if(chat&&compact){
        const layout=variant.flow||flowFor(c.theme);
        c.width=layout==='strip'?760:layout==='tiles'?600:layout==='splitcard'?560:420;
        c.height=layout==='strip'?180:layout==='tiles'?380:layout==='splitcard'?400:460;
        c.options.limit=4;
      }
      if(kind==='W26'&&t?.key==='derby')Object.assign(c.options,{modeLabel:'نتیجه',left:2,right:1});
      if(kind==='W06'&&t?.key==='stand')c.options.label='برترین حامیان';
      if(kind==='W03')c.options.badge=true;
      if(hub&&kind==='W46'){c.showEmptyState=true;c.autoHideWhenEmpty=false;}
      if(hub&&kind==='W31')c.options.fadeAfter=0;
      if(kind.startsWith('W17')&&running&&!variant.scenario)c.options.trigger='باز شدن منبع';
      if(kind==='W17c'&&!running&&!variant.scenario)c.options.elapsed=83;
      if(kind==='W17b')c.options.seconds=5990;
      if(kind==='W17a'&&!running&&!variant.scenario)c.options.elapsed=18;
      if(variant.options)Object.assign(c.options,variant.options);
      if(kind==='W46'&&!running&&c.options.socialMode==='چرخشی')c.options.socialMode='تکی';
      if(kind==='scene')c.layers=['W00','W05','W17a'].map((id,i)=>({
        kind:id,name:id,config:chooseDesign(id,settings(id),preferred(id)),x:90+i*550,y:120+i*320,w:680,h:245,locked:false,hidden:false,group:0,
      }));
      // Same isolated renderer and synthetic fixture contract as before.
      frame.current.contentWindow?.postMessage({kind,config:c,muted:true,eventType:variant.event||(chat?'chat':'donation'),test,sequence,goalPercent,scenario:variant.scenario},location.origin);
    }
    const chosen=variantStep%variants.length;
    if(manualRunning&&carousel&&variants.length>1){
      const phase=(index:number)=>{
        const v=variants[index];
        showVariant(index);
        // Reset the frame before the first new fixture for every layout:
        // renderer intentionally retains text/geometry on seq>1.
        send(v,0,false);
        if(chat||['W00','W01','W02','W04','W16'].includes(kind))later(()=>send(v,1,true),100);
        if(chat)later(()=>send(v,2,true),770);
        later(()=>{if(index+1<variants.length)phase(index+1);else onStop?.()},chat?2800:3000);
      };
      phase(0);
    }else if(autoRunning){
      const v=variants[chosen];showVariant(chosen);
      send(v,0,false);
      if(chat||['W00','W01','W02','W04','W16'].includes(kind))later(()=>send(v,1,true),100);
      if(chat)later(()=>send(v,2,true),760);
    }else{
      const v=variants[chosen];showVariant(chosen);
      send(v,0,running&&!chat&&!goal,running&&goal?8:v.percent??65);
      if(running&&(chat||goal))for(const n of [1,2,3,4])later(()=>send(v,n,chat,goal?[8,26,48,72,100][n]:65),120+(n-1)*850);
      if(running&&onStop)later(onStop,4500);
    }
    if(hub&&kind==='W31')later(()=>{
      // A local simulated pen stroke, never the active studio drawing or API.
      const target=frame.current?.contentWindow;
      target?.postMessage({kind,ink:{clear:true}},location.origin);
      target?.postMessage({kind,ink:{tool:'قلم',points:[1800,5200,3100,3800,4500,5700,6000,3400,7800,5300],color:'#95e9bd',thickness:22,opacity:1}},location.origin);
    },240);
    return ()=>{alive=false;timers.forEach(id=>window.clearTimeout(id))};
  },[kind,t?.id,running,manualRunning,autoRunning,visible,loaded,compact,carousel,variantStep,health.epoch,failed,hub]);
  const variant=variants[shown]||variants[0];
  return <span className="wh-canvas" ref={host} data-goal={goal&&t?.group==='ساده'} data-tall={['W09','W38','W06','W07'].includes(kind)}
    data-carousel={carousel&&variants.length>1} data-variant={variant.id} data-variant-count={variants.length} data-in-view={inView} data-ready={loaded&&!failed}>
    {visible&&<iframe key={health.version} ref={frame} data-running={manualRunning&&!failed} data-auto-running={autoRunning&&!failed} title={'نمونهٔ '+(t?.nameFa||kind)} tabIndex={-1} aria-hidden="true" src="/widget-engine/?sandbox=demo" onLoad={health.onLoad}/>}
    {failed&&<span className="wh-preview-unavailable" role="status">{hub?'نمونه بارگذاری نشد؛ برای دیدن تم‌ها کارت را باز کنید.':'نمونه بارگذاری نشد. برای تلاش دوباره دکمهٔ پخش نمونه را بزن.'}</span>}
    {carousel&&variants.length>1&&<span className="wh-variant-label"><span>{variant.label}</span><bdi dir="ltr">{digits(shown+1)} / {digits(variants.length)}</bdi></span>}
  </span>;
});

// One small timer per *visible, ready* card. No timer for unmounted,
// offscreen or paused sources. A bounded pulse shows entry motion briefly.
const HubPreview=React.memo(function HubPreview({kind,allowed}:{kind:string;allowed:boolean}){
  const [deck]=useState(()=>hubThemeDeck(kind,collectionFor(kind),lead[kind]));
  const [step,setStep]=useState(0),[pulse,setPulse]=useState(false),[available,setAvailable]=useState(false);
  const [hover,setHover]=useState(false),[focused,setFocused]=useState(false);
  const host=useRef<HTMLSpanElement>(null);
  useEffect(()=>{
    const button=host.current?.closest('button');if(!button)return;
    const focus=()=>setFocused(true),blur=()=>setFocused(false);
    const enter=()=>setHover(true),leave=()=>setHover(false);
    button.addEventListener('focus',focus);button.addEventListener('blur',blur);
    button.addEventListener('mouseenter',enter);button.addEventListener('mouseleave',leave);
    return ()=>{button.removeEventListener('focus',focus);button.removeEventListener('blur',blur);
      button.removeEventListener('mouseenter',enter);button.removeEventListener('mouseleave',leave)};
  },[]);
  const current=deck[step%Math.max(1,deck.length)];
  const canRotate=available&&allowed&&!hover&&!focused&&(deck.length>1||previewVariants(kind,current,true).length>1);
  useEffect(()=>{
    // Focus and pointer keep the current design still while the viewer reads it.
    if(!canRotate){setPulse(false);return}
    const timer=window.setTimeout(()=>{setStep(i=>i+1);setPulse(true)},hubInterval(kind));
    return ()=>window.clearTimeout(timer);
  },[canRotate,kind,step]);
  useEffect(()=>{
    if(!pulse)return;
    const timer=window.setTimeout(()=>setPulse(false),2100);
    return ()=>window.clearTimeout(timer);
  },[pulse,step]);
  return <span className="wh-hub-preview" ref={host} data-preview-kind={kind} data-preview-theme={current?.id||'default'}
      data-preview-step={step}>
    <Tile kind={kind} t={current} hub carousel={true} autoActive={pulse&&canRotate}
      variantStep={step} onAvailability={setAvailable}/>
    <span className="wh-hub-look"><span>{current?.nameFa||'نمونهٔ ابزار'}</span><small>{deck.length>1?'نمونهٔ چرخشی':'نمونهٔ نمایشی'}</small></span>
  </span>;
});

function Backdrop({value,set}){
  return <select aria-label="زمینهٔ نمونه‌ها" value={value} onChange={e=>set(e.target.value)}>
    <option value="neutral">استودیو</option><option value="game">بازی</option><option value="night">شب</option><option value="light">روشن</option><option value="grid">شفاف</option>
  </select>;
}
function ThemeGrid({kind,themes,onChoose,back,current='',remove,edit}:any){
  const chat=kind==='W09'||kind==='W38',goal=kind.startsWith('W05');
  const [flow,layout]=useState(''),[pins,pin]=useState<any[]>([]),[view,compare]=useState(false);
  const [replay,again]=useState(0);
  type Preview={id:string;mode:'manual'|'static'|'';step:number};
  const emptyPreview:Preview={id:'',mode:'',step:0};
  const [preview,setPreview]=useState<Preview>(emptyPreview);
  const activeRef=useRef<Preview>(emptyPreview);
  const [reduced,setReduced]=useState(()=>matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [auto,setAuto]=useState<{pulse:string;steps:Record<string,number>}>({pulse:'',steps:{}});
  const shownAt=useRef(new Map<string,number>());
  const grid=useRef<HTMLDivElement>(null);
  const sheet=useRef<HTMLDialogElement>(null);
  const activate=(next:Preview)=>{activeRef.current=next;setPreview(next)};
  const stop=(id='')=>{if(activeRef.current.id&&(!id||activeRef.current.id===id))activate(emptyPreview)};
  const manual=(id:string,steps:number,trigger:HTMLButtonElement)=>{
    const previous=activeRef.current;
    const staticMode=matchMedia('(prefers-reduced-motion: reduce)').matches&&steps>1;
    stop();
    if(!staticMode&&previous.id===id&&previous.mode==='manual')return;
    // Bring the preview itself into view, not only its play control.
    const canvas=trigger.closest('article')?.querySelector<HTMLElement>('.wh-canvas');
    const rect=canvas?.getBoundingClientRect();
    if(canvas&&rect&&(canvas.dataset.inView!=='true'||rect.top<0||rect.bottom>innerHeight))
      canvas.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});
    if(staticMode)activate({id,mode:'static',step:((previous.id===id&&previous.mode==='static'?previous.step:0)+1)%steps});
    else activate({id,mode:'manual',step:0});
  };
  useEffect(()=>{
    const media=matchMedia('(prefers-reduced-motion: reduce)');
    const change=()=>{setReduced(media.matches);stop();setAuto({pulse:'',steps:{}});shownAt.current.clear()};
    const hide=()=>{if(document.hidden){stop();setAuto(v=>v.pulse?{...v,pulse:''}:v)}};
    const blur=()=>{stop();setAuto(v=>v.pulse?{...v,pulse:''}:v)};
    media.addEventListener('change',change);document.addEventListener('visibilitychange',hide);window.addEventListener('blur',blur);
    return ()=>{media.removeEventListener('change',change);document.removeEventListener('visibilitychange',hide);window.removeEventListener('blur',blur)};
  },[]);
  // All cards have a real lazy-mounted sample; one gently staggered motion
  // burst at a time is enough to keep every visible card cycling. Oldest
  // visible cards win first, with random order and non-repeating variants.
  // One explicit play may run independently, never on its own auto card.
  useEffect(()=>{
    if(reduced||view)return;
    let cancelled=false,timer=0;
    const tick=()=>{
      if(cancelled||document.hidden||!document.hasFocus())return;
      {
        const at=Date.now();
        const candidates=Array.from(grid.current?.querySelectorAll<HTMLElement>('.wh-canvas[data-in-view=true][data-ready=true]')||[])
          .map(el=>({id:el.closest('article')?.getAttribute('data-preview-theme')||'',count:Number(el.dataset.variantCount),last:0,tie:Math.random()}))
          .filter(v=>v.id&&v.count>1&&v.id!==activeRef.current.id)
          .map(v=>({...v,last:shownAt.current.get(v.id)||0}))
          .filter(v=>at-v.last>=4200)
          .sort((a,b)=>a.last-b.last||a.tie-b.tie);
        const next=candidates[0];
        if(next){
          shownAt.current.set(next.id,at);
          const offset=1+Math.floor(Math.random()*(next.count-1));
          setAuto(v=>({pulse:next.id,steps:{...v.steps,[next.id]:((v.steps[next.id]||0)+offset)%next.count}}));
        }else setAuto(v=>v.pulse?{...v,pulse:''}:v);
      }
      timer=window.setTimeout(tick,1450+Math.random()*500);
    };
    const sync=()=>{
      window.clearTimeout(timer);
      if(!document.hidden&&document.hasFocus())timer=window.setTimeout(tick,450+Math.random()*500);
      else setAuto(v=>v.pulse?{...v,pulse:''}:v);
    };
    sync();
    document.addEventListener('visibilitychange',sync);window.addEventListener('focus',sync);window.addEventListener('blur',sync);
    return ()=>{cancelled=true;window.clearTimeout(timer);document.removeEventListener('visibilitychange',sync);window.removeEventListener('focus',sync);window.removeEventListener('blur',sync)};
  },[reduced,view,kind]);
  const groupOf=(t:any)=>chat?flows[flowFor(t.id)]:null;
  const togglePin=(t:any)=>pin(list=>list.some(v=>v.id===t.id)?list.filter(v=>v.id!==t.id):[...list.slice(-1),t]);

  const [collection,setCollection]=useState<ThemeCollection>('all'),[style,setStyle]=useState(''),[motion,setMotion]=useState(''),[query,search]=useState('');
  const [bg,setBg]=useState('neutral'),[keep,preserve]=useState(false);
  const base=collectionThemes(themes,collection);
  const styles=Array.from(new Set<string>(base.map(t=>t.group).filter(Boolean)));
  const list=base.filter(t=>(!flow||flowFor(t.id)===flow)&&(!style||t.group===style)&&(!motion||t.motion===motion)&&
    norm([t.nameFa,t.id,t.descriptionFa,t.group,...(groupOf(t)||[]),...(t.tags||[])].join(' ')).includes(norm(query)));
  const clear=()=>{search('');setMotion('');layout('');setStyle('')};
  useEffect(()=>{stop();setAuto({pulse:'',steps:{}});shownAt.current.clear()},[kind,collection,style,motion,query,flow]);
  return <section className="wh-browser wh-library" data-bg={bg}>
    <header className="wh-library-heading">
      <div className="wh-library-title"><button className="pb-icon-btn" title="بازگشت" aria-label="بازگشت" onClick={back}><ArrowRight/></button>
      <div><small>کتابخانهٔ ویجت‌ها / {category(kind)}</small><h2>{names[kind]||registry.get(kind).title}</h2><p>تمی انتخاب کن و تمام جزئیاتش را در استودیو شخصی‌سازی کن.</p><p className="wh-preview-hint">{reduced?'نمونه‌ها ثابت هستند؛ با دکمهٔ نمونه حالت بعدی را ببین.':'نمونه‌های قابل مشاهده خودکار و آرام تغییر می‌کنند؛ برای دیدن حالت‌ها دکمهٔ پخش را بزن.'} انتخاب تم، ظاهر اصلی آن را باز می‌کند.</p></div></div>
      {edit&&<button className="ws-button" onClick={edit}><SlidersHorizontal/>باز کردن تنظیمات فعلی</button>}
    </header>
    <div className="wh-library-toolbar">
      <label className="wh-search"><Search/><input placeholder={chat?'نام تم، سبک یا حرکت پیام':'جست‌وجوی تم'} value={query} onChange={e=>search(e.target.value)}/></label>
      <Backdrop value={bg} set={setBg}/>
      <details className="wh-filter"><summary><Filter size={16}/> فیلترهای بیشتر{(style||flow||motion)&&<span> • </span>}</summary>
        <div className="wh-filter-panel">
          <label>زیرسبک<select aria-label="زیرسبک" value={style} onChange={e=>setStyle(e.target.value)}><option value="">همه</option>{styles.map(g=><option key={g}>{g}</option>)}</select></label>
          {chat&&<label>مدل ورود پیام<select aria-label="مدل ورود پیام" value={flow} onChange={e=>layout(e.target.value)}>
            <option value="">همهٔ مدل‌ها</option>{Object.entries(themeFlows).map(([k,v])=><option key={k} value={k}>{String(v[0])}</option>)}</select></label>}
          <label>میزان حرکت<select aria-label="میزان حرکت" value={motion} onChange={e=>setMotion(e.target.value)}>
            <option value="">همهٔ حرکت‌ها</option><option value="quiet">کم‌حرکت</option><option value="soft">نرم</option><option value="bold">پرانرژی</option></select></label>
          <button type="button" className="ws-link" onClick={clear}>پاک کردن فیلترها</button>
        </div>
      </details>
    </div>
    <nav className="wh-collection-tabs" aria-label="دسته‌بندی تم‌ها">
      {themeCollections.map(([key,title])=>{
        const length=collectionThemes(themes,key).length;
        if(!length&&key!=='personal')return null;
        return <button type="button" key={key} aria-label={title} aria-pressed={collection===key} onClick={()=>{setCollection(key);clear()}}>{title}<span>{digits(length)}</span></button>
      })}
    </nav>
    <div className="wh-library-meta"><span>{digits(list.length)} تم</span>
      <label className="wh-keep"><input type="checkbox" checked={keep} onChange={e=>preserve(e.target.checked)}/>رنگ‌های خودم بمانند</label>
    </div>
    {pins.length>0&&<div className="wh-pins" role="group" aria-label="مقایسهٔ طرح‌ها">
      {pins.map(t=><button key={t.id} onClick={()=>togglePin(t)}>{t.nameFa} ×</button>)}
      {pins.length===1?<small>یک طرح دیگر برای مقایسه انتخاب کن</small>:
      <button className="ws-button" onClick={()=>{stop();setAuto(v=>v.pulse?{...v,pulse:''}:v);compare(true);sheet.current?.showModal()}}><Columns2/>دیدن کنار هم</button>}
    </div>}
    <dialog className="wh-modal wh-duo" aria-label="مقایسهٔ دو تم" ref={sheet} onClose={()=>compare(false)}>
      {view&&<>
        <div className="wh-head"><button className="ws-link" onClick={()=>sheet.current?.close()}><ArrowRight/>بازگشت به طرح‌ها</button>
          <button className="ws-button" onClick={()=>again(i=>i+1)}><Play/>پخش هم‌زمان</button></div>
        <div className="wh-pair" key={replay}>{pins.map(t=><section key={t.id}>
          <Tile kind={kind} t={t} active compact={false}/>
          <strong>{t.nameFa}</strong><small>{groupOf(t)?.[1]||t.descriptionFa}</small>
          <button className="ws-button" onClick={()=>{sheet.current?.close();onChoose({theme:t,keep})}}>انتخاب و ویرایش {t.nameFa}</button>
        </section>)}</div>
      </>}
    </dialog>
    <div className="wh-grid wh-theme-grid" ref={grid}>
      {list.map(t=>{
        const variants=previewVariants(kind,t,true);
        const selected=!view&&preview.id===t.id,active=selected&&preview.mode!=='static';
        const cycling=!view&&!selected&&!reduced&&auto.pulse===t.id;
        return <article key={t.id} data-preview-theme={t.id} data-selected={current===t.id} data-previewing={selected}
          onBlur={e=>{if(e.relatedTarget instanceof Node&&!e.currentTarget.contains(e.relatedTarget))stop(t.id)}}>
          <button className="wh-card" data-theme={t.id} aria-pressed={current===t.id} onClick={()=>{stop();onChoose({theme:t,keep})}}>
            <Tile kind={kind} t={t} carousel active={active} autoActive={cycling} previewing={selected} variantStep={selected?preview.step:reduced?0:auto.steps[t.id]||0} onStop={selected?()=>stop(t.id):undefined}/>
            <span className="wh-caption"><span className="wh-theme-title"><strong>{t.nameFa}</strong><span>{t.group}</span></span><small>{groupOf(t)?.join(' · ')||t.descriptionFa||t.group}</small><span className="wh-choose">{current===t.id?'تم فعلی':'انتخاب تم'} <ChevronLeft size={14}/></span></span>
          </button>
          <div className="wh-theme-actions">
            <small>{variants.length>1?'حالت‌های نمونه · '+digits(variants.length):'پیش‌نمایش و مقایسه'}</small>
            <button className="wh-tool-icon" aria-label={'مقایسهٔ '+t.nameFa} title="افزودن به مقایسه" aria-pressed={pins.some(v=>v.id===t.id)} onClick={()=>togglePin(t)}><Columns2/></button>
            <button className="wh-tool-icon" aria-label={'پخش نمونهٔ '+t.nameFa} title={reduced&&variants.length>1?'نمونهٔ ثابت بعدی':selected&&preview.mode==='manual'?'توقف نمونه':'پخش حالت‌های نمونه'} aria-pressed={selected&&preview.mode==='manual'} onClick={e=>manual(t.id,variants.length,e.currentTarget)}>{selected&&preview.mode==='manual'?<Square/>:<Play/>}</button>
          </div>
          {t.isCustom&&remove&&<button className="ws-link" onClick={()=>{stop(t.id);remove(t.id)}}>حذف تم شخصی</button>}
        </article>
      })}
    </div>
    {!list.length&&<p className="wh-empty" role="status">تمی با این مشخصات پیدا نشد. <button className="ws-link" onClick={()=>{clear();setCollection('all')}}>نمایش همهٔ تم‌ها</button></p>}
  </section>;
}

export function Hub({select,initialView=''}:{select:(id:string,look?:SampleLook)=>void;initialView?:string}){
  const {session}=usePatogh();
  const key='studio-hub:'+(session.isDemo?'demo':session.channel);
  const [stars,star]=useState(()=>read(key+':stars')),[recent]=useState(()=>read(key+':recent'));
  const [mine,owned]=useState<string[]>([]),[entries,setEntries]=useState<Record<string,any>>({}),[error,note]=useState(''),[loading,setLoading]=useState(true);
  const [kind,pick]=useState(''),[q,search]=useState(''),[group,filter]=useState(''),[view,setView]=useState(initialView);
  const [paused,pausePreviews]=useState(false),[canAnimate,setCanAnimate]=useState(false);
  useEffect(()=>{
    const media=matchMedia('(prefers-reduced-motion: reduce)');
    const sync=()=>setCanAnimate(!media.matches&&!document.hidden&&document.hasFocus());
    sync();
    media.addEventListener('change',sync);document.addEventListener('visibilitychange',sync);
    window.addEventListener('focus',sync);window.addEventListener('blur',sync);
    return ()=>{media.removeEventListener('change',sync);document.removeEventListener('visibilitychange',sync);
      window.removeEventListener('focus',sync);window.removeEventListener('blur',sync)};
  },[]);

  useEffect(()=>{
    if(session.isDemo){const store=readDemoStore();owned(Object.keys(store));setEntries(Object.fromEntries(Object.entries(store).map(([id,c])=>[id,{theme:c.theme,enabled:c.enabled,saved:true}])));setLoading(false);return}
    let active=true;
    requestApi<any>('/api/widget-studio/library',{cache:'no-store'}).then(r=>{
      if(!active)return;
      if(r.data?.items){const items=r.data.items.map(w=>{let draft=false;try{draft=!!localStorage.getItem('widget-draft:'+w.id)}catch{}return {...w,draft}}).filter(w=>w.saved||w.deletedAt||w.draft);owned(items.map(w=>w.kind));setEntries(Object.fromEntries(items.map(w=>[w.kind,w])));}
      else note('فهرست ویجت‌های من دریافت نشد. صفحه را دوباره بارگذاری کنید.');
      setLoading(false);
    });
    return ()=>{active=false};
  },[key]);
  const open=(id:string,look?:SampleLook)=>{
    store(key+':recent',[id,...recent.filter(k=>k!==id)].slice(0,12));
    select(id,look);
  };
  const subset=({mine,stars,recent})[view];
  const shown=widgets.filter(w=>!hiddenWidgets.has(w.id)&&(!subset||subset.includes(w.id))&&(group?category(w.id)===group:view==='mine'||category(w.id)!=='ابزارهای استودیو')&&
    norm([w.id,names[w.id],w.title,category(w.id),aliases[w.id]||words[parseInt(w.id.slice(1))],w.fields.title[0]].join(' ')).includes(norm(q)));
  if(view==='recent')shown.sort((a,b)=>recent.indexOf(a.id)-recent.indexOf(b.id));
  const top=useRef<HTMLDivElement>(null);
  const move=(id:string)=>{pick(id);top.current?.scrollIntoView({block:'start'})};
  const groupIcons={'پیام و آلرت':Bell,'حمایت و هدف':Target,'چت':MessageCircle,'آمار':ChartNoAxesCombined,
    'زمان و شمارنده':Clock3,'موسیقی':Music,'صحنه و قاب':Monitor,'تعامل و بازی':Gamepad2,'ابزارهای استودیو':Wrench,'قدیمی':LayoutGrid};
  const order=['چت','پیام و آلرت','حمایت و هدف','زمان و شمارنده','صحنه و قاب','آمار','موسیقی','تعامل و بازی','ابزارهای استودیو'];
  const groups=group?[group]:view==='mine'?order:order.slice(0,-1);
  const renderWidget=(w:any)=>{
    const soon=soonWidgets.has(w.id),retired=w.id==='W17e'||soon,fav=stars.includes(w.id);
    const Icon=groupIcons[category(w.id)]||LayoutGrid;
    const themes=category(w.id)==='ابزارهای استودیو'?0:collectionThemes(collectionFor(w.id),'all').length;
    const showPreview=!retired&&view!=='mine'&&category(w.id)!=='ابزارهای استودیو'&&(themes>0||hubPreviewKindsWithoutTheme.includes(w.id));
    return <article className="wh-widget-row" key={w.id} data-unavailable={retired} data-showroom={showPreview}>
      <button className="wh-widget-main" data-widget={w.id} disabled={retired} onClick={()=>view==='mine'||!themes?open(w.id):move(w.id)}>
        {showPreview&&<HubPreview kind={w.id} allowed={canAnimate&&!paused}/>}
        <span className="wh-hub-card-copy"><span className="wh-widget-icon"><Icon size={20}/></span><span className="wh-widget-copy"><strong>{names[w.id]||w.title}</strong>
          <small>{view==='mine'&&entries[w.id] ? (entries[w.id].deletedAt?'حذف شده · بازیابی':!entries[w.id].saved?'پیش‌نویس این مرورگر · ادامهٔ ویرایش':(getTheme(entries[w.id].theme)?.nameFa||entries[w.id].theme)+' · '+(entries[w.id].enabled?'فعال':'غیرفعال')+(entries[w.id].draft?' · پیش‌نویس ذخیره‌نشده':'')+(entries[w.id].updatedAt?' · '+new Date(entries[w.id].updatedAt).toLocaleDateString('fa-IR'):'')) : retired?'به زودی':themes?digits(themes)+' تم قابل انتخاب':'تنظیم و تست مستقیم'}</small></span>
        {!retired&&<ChevronLeft className="wh-widget-arrow" size={17}/>}</span>
      </button>
      {!retired&&<div className="wh-widget-actions">
        {showPreview&&<span className="wh-hub-action-hint">{themes?'دیدن همهٔ تم‌ها':'باز کردن ابزار'}</span>}
        {themes>0&&<button className="wh-tool-icon" type="button" title="ویرایش تنظیمات فعلی" aria-label={'تنظیمات فعلی '+w.title} onClick={()=>open(w.id)}><SlidersHorizontal/></button>}
        <button className="wh-tool-icon" type="button" title="علاقه‌مندی" aria-label={'علاقه‌مندی '+w.title} aria-pressed={fav} onClick={()=>{const next=fav?stars.filter(v=>v!==w.id):[...stars,w.id];star(next);store(key+':stars',next)}}><Heart fill={fav?'currentColor':'none'}/></button>
      </div>}
    </article>
  };
  return <div dir="rtl" className="widget-studio wh-hub wh-library-hub" ref={top}>
    {kind?<ThemeGrid edit={()=>open(kind)} kind={kind} themes={collectionFor(kind,loadCustomThemes())} onChoose={look=>open(kind,look)} back={()=>move('')}/>:
    <>
      <header className="wh-library-heading"><div><small>ابزار استریم</small><h2>کتابخانهٔ ویجت‌ها</h2><p>برای هر ویجت، نمونهٔ واقعیِ نمایشی را ببین و با انتخاب آن تمام تم‌ها را باز کن.</p></div>
        {view!=='mine'&&<button className="ws-button wh-showroom-toggle" type="button" aria-pressed={paused} disabled={!canAnimate} onClick={()=>pausePreviews(v=>!v)}>{paused?<Play size={16}/>:<Pause size={16}/>} {paused?'ادامهٔ نمونه‌ها':'توقف تغییر خودکار'}</button>}</header>
      <div className="wh-library-toolbar">
        <label className="wh-search"><Search/><input placeholder="جست‌وجوی ویجت، مثلاً چت یا Goal" value={q} onChange={e=>search(e.target.value)}/></label>
        <nav className="wh-view-tabs" aria-label="نمای کتابخانه">{Object.entries({'':'همه',mine:'ویجت‌های من',stars:'علاقه‌مندی‌ها',recent:'اخیر'}).map(([v,label])=><button type="button" key={v} aria-pressed={view===v} onClick={()=>{setView(v);filter('');search('')}}>{label}</button>)}</nav>
      </div>
      <div className="wh-library-layout">
        <nav className="wh-category-nav" aria-label="دستهٔ ویجت">
          <button type="button" aria-pressed={!group} onClick={()=>filter('')}><LayoutGrid/>خروجی‌های پخش<span>{digits(widgets.filter(w=>!hiddenWidgets.has(w.id)&&category(w.id)!=='ابزارهای استودیو'&&w.id!=='W17e').length)}</span></button>
          {order.map(k=>{const Icon=groupIcons[k];return <button key={k} type="button" aria-pressed={group===k} onClick={()=>filter(k)}><Icon/>{k}<span>{digits(widgets.filter(w=>!hiddenWidgets.has(w.id)&&category(w.id)===k).length)}</span></button>})}
        </nav>
        <div className="wh-widget-sections">
          <div className="wh-library-meta"><span>{digits(shown.filter(w=>w.id!=='W17e').length)} {group==='ابزارهای استودیو'?'ابزار':'ویجت'}</span>{(group||q)&&<button className="ws-link" onClick={()=>{filter('');search('')}}>پاک کردن فیلتر</button>}</div>
          {groups.map(key=>{
            const entries=shown.filter(w=>category(w.id)===key);
            if(!entries.length)return null;
            const extra=key==='حمایت و هدف'&&!q&&!view?entries.filter(w=>/^W05[b-e]$/.test(w.id)):[];
            const primary=entries.filter(w=>!extra.includes(w));
            return <section key={key} className="wh-widget-section"><h3>{key}<span>{digits(entries.length)}</span></h3>
              <div className="wh-widget-grid">{primary.map(renderWidget)}</div>
              {extra.length>0&&<details className="wh-variants"><summary>هدف‌های دیگر <span>{digits(extra.length)} منبع مستقل</span></summary><div className="wh-widget-grid">{extra.map(renderWidget)}</div></details>}
            </section>
          })}
          {view==='mine'&&loading?<p role="status">در حال دریافت ویجت‌های ذخیره‌شده…</p>:view==='mine'&&error?<p role="alert">{error}</p>:!shown.filter(w=>w.id!=='W17e').length&&<p role="status" className="wh-empty">{view==='mine'?'هنوز ویجتی ذخیره نشده است. از بخش همه، یک ویجت را انتخاب و ذخیره کنید.':'موردی پیدا نشد.'}</p>}
        </div>
      </div>
    </>}
  </div>;
}

export function Gallery({studio:s,select}:any){
  const modal=useRef<HTMLDialogElement>(null),kind=s.widget.id;
  const [browsing,browse]=useState(false);
  const t=getTheme(s.draft.theme);
  return <div className="wh-head">
    {s.document?.deletedAt&&<button className="ws-button" disabled={s.busy} onClick={()=>{if(!s.dirty||confirm('تغییرات هنوز روی OBS ذخیره نشده‌اند. از ویرایش خارج می‌شوید؟'))select('')}}><ArrowRight/>بازگشت به کتابخانه</button>}
    <h2>{s.widget.title}</h2>
    {!s.document?.deletedAt && collectionFor(kind).length>0&&<>
      <button className="ws-button" disabled={s.busy} onClick={()=>{browse(true);modal.current?.showModal()}}><Sparkles/>{t?.nameFa||'ظاهر فعلی'} · تغییر تم</button>
      <dialog className="wh-modal" ref={modal} onClose={()=>browse(false)} aria-label="انتخاب تم">
        {browsing&&<ThemeGrid kind={kind} themes={collectionFor(kind,s.customThemes)} current={s.draft.theme}
          back={()=>modal.current?.close()} remove={s.deleteCustomTheme}
          onChoose={look=>{s.edit(applyLook(kind,s.draft,look));modal.current?.close()}}/>}
      </dialog></>}
  </div>;
}

export function Materials({studio:s}:{studio:Studio}){
  const c=s.draft, t=getTheme(c.theme);
  const lg=c.decor?.liquidGlass ?? {enabled:false,opacity:90,edge:55,blur:6,sheen:false};
  const glass=(patch: Partial<typeof lg>)=>s.edit({decor:{pattern:'none',edge:'none',rail:'none',railEdge:'start',glow:'none',backdropBlur:0,...c.decor,liquidGlass:{...lg,...patch}}});
  const compatible=liquidCompatible(s.widget.id,c);
  const rowGlass=['W09','W38'].includes(s.widget.id)&&!!flowFor(c.theme,c.layout.chatFlow||(c.layout.model&&!c.theme.startsWith('art-')?'original':''));
  if(!collectionFor(s.widget.id).length)return null;
  return <div className="wh-material">
    <div className="wh-head"><strong>جنس سطح</strong>{t&&<button className="ws-link" onClick={()=>s.edit(chooseDesign(s.widget.id,c,t))}>بازنشانی تم</button>}</div>
    <div className="wh-switch">{finishesFor(c.theme).map(key=>
      <button key={key} aria-pressed={finishFor(c)===key} onClick={()=>s.edit(applySkinToConfig(c,key))}>{finishes[key]}</button>)}</div>
    <div className="ws-liquid-material">
      <button className="ws-liquid-swatch" type="button" aria-pressed={!!lg.enabled} disabled={!compatible}
        onClick={()=>glass({enabled:!lg.enabled})}><span aria-hidden="true" className="ws-liquid-sample"/><span><strong>لیکویید گلس</strong><small>شیشهٔ مایع · بدون تغییر فرم تم</small></span><span>{lg.enabled?'فعال':'خاموش'}</span></button>
      {!compatible&&<small>این تم عمداً بدون سطح است؛ ظاهر شفاف آن را حفظ می‌کنیم.</small>}
      {lg.enabled&&compatible&&<>
        <div className="ws-pair">
          <label>غلظت شیشه ({lg.opacity}٪)<input aria-label="غلظت شیشه" type="range" min={84} max={100} value={lg.opacity} onChange={e=>glass({opacity:+e.target.value})}/></label>
          <label>درخشش لبه ({lg.edge}٪)<input aria-label="درخشش لبهٔ شیشه" type="range" min={0} max={100} value={lg.edge} onChange={e=>glass({edge:+e.target.value})}/></label>
          <label>محوشدگی داخل منبع ({lg.blur}px)<input aria-label="محوشدگی شیشه" disabled={rowGlass} type="range" min={0} max={8} value={lg.blur} onChange={e=>glass({blur:+e.target.value})}/></label>
        </div>
        <button className="ws-chip" type="button" aria-pressed={!!lg.sheen} disabled={rowGlass} onClick={()=>glass({sheen:!lg.sheen})}>انعکاس کوتاه هنگام ورود</button>
        <small>برای حفظ خوانایی، سطح کم‌وبیش مات می‌ماند. OBS تصویر بازی در لایه‌های دیگر را محو نمی‌کند؛ شفافیت و انعکاس در خروجی واقعی باقی می‌مانند. چت ردیفی از محوشدگی و حرکت انعکاس صرف‌نظر می‌کند.</small>
      </>}
    </div>
    {c.theme==='art-derby'&&c.options.modeLabel!=='نتیجه'&&<button className="ws-link" onClick={()=>s.edit({options:{...c.options,modeLabel:'نتیجه'}})}>فعال کردن حالت نتیجهٔ مسابقه</button>}
    {c.theme==='art-stand'&&c.options.label!=='برترین حامیان'&&<button className="ws-link" onClick={()=>s.edit({options:{...c.options,label:'برترین حامیان'}})}>نمایش رتبهٔ برترین حامیان</button>}
    {c.skin&&!c.skin.startsWith('finish-')&&<small>ظاهر قبلی حفظ شده. انتخاب جنس، رنگ و چیدمان را تغییر نمی‌دهد.</small>}
  </div>;
}
