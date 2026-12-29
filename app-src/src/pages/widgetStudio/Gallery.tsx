import React, { useEffect, useRef, useState } from 'react';
import { Columns2, Square, ArrowRight, Heart, Play, Search, SlidersHorizontal, Sparkles } from 'lucide-react';
import { usePatogh } from '../../context/PatoghContext';
import { requestApi } from '../../api/client';
import { digits, registry, settings, applySkinToConfig, getTheme } from './registry';
import { collectionFor, chooseDesign } from './design/themes.mjs';
import { finishesFor, finishes, finishFor } from '../../../../public/widget-engine/collection.mjs';
import { loadCustomThemes, readDemoStore, type useStudio } from './useStudio';

import { flowFor, flows } from '../../../../public/widget-flow/presets.mjs';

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
const aliases={scene:'scene obs',W17a:'countdown timer',W17b:'donationthon subathon',W17c:'stopwatch',W17d:'clock',W17f:'pomodoro',W17g:'tasks'};
const categories={
  'پیام و آلرت':'00 01 02 03 04','حمایت و هدف':'05 05b 05c 05d 05e 21 22 35','چت':'09 10 30 38',
  'آمار':'06 07 25','زمان و شمارنده':'08 17 17a 17b 17c 17d 17f 17g','موسیقی':'23 42',
  'صحنه و قاب':'11 12 13 14 15 18 24 26 33 37 41 scene','تعامل و بازی':'16 19 20 27 28 29 31 34',
  'ابزار':'32 36 39 40 43 44 45','قدیمی':'17e',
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
function Tile({kind,t,active=false}:{kind:string;t:any;active?:boolean}){
  const host=useRef<HTMLSpanElement>(null),frame=useRef<HTMLIFrameElement>(null);
  const [visible,show]=useState(false);
  useEffect(()=>{
    const observer=new IntersectionObserver(([entry])=>show(entry.isIntersecting),{rootMargin:'60px'});
    observer.observe(host.current!);
    return ()=>observer.disconnect();
  },[]);
  const [loaded,ready]=useState(false);
  const chat=kind==='W09'||kind==='W38';
  const goal=kind.startsWith('W05');
  const send=(sequence=0)=>{
    if(!frame.current)return;
    const c=chooseDesign(kind,settings(kind),t);
    c.reducedMotion=active?'auto':'on';
    if(kind==='W26'&&t?.key==='derby')Object.assign(c.options,{modeLabel:'نتیجه',left:2,right:1});
    if(kind==='W06'&&t?.key==='stand')c.options.label='برترین حامیان';
    if(kind==='W03')c.options.badge=true;
    if(kind.startsWith('W17')&&active)c.options.trigger='باز شدن منبع';
    if(kind==='W17c'&&!active)c.options.elapsed=83;
    if(kind==='W17b')c.options.seconds=5990;
    if(kind==='W17a'&&!active)c.options.elapsed=18;
    if(kind==='scene')c.layers=['W00','W05','W17a'].map((id,i)=>({
      kind:id,name:id,config:chooseDesign(id,settings(id),preferred(id)),x:90+i*550,y:120+i*320,w:680,h:245,locked:false,hidden:false,group:0,
    }));
    const test=active&&!goal&&(!chat||sequence>0);
    const goalPercent=goal&&active?[8,26,48,72,100][sequence]:65;
    frame.current.contentWindow?.postMessage({kind,config:c,muted:true,eventType:chat?'chat':'donation',test,sequence,goalPercent},location.origin);
  };
  useEffect(()=>{
    if(!visible){ready(false);return}
    if(!loaded)return;
    send();
    if(!active||(!chat&&!goal))return;
    const timers=[1,2,3,4].map(n=>window.setTimeout(()=>send(n),120+(n-1)*850));
    return ()=>timers.forEach(id=>window.clearTimeout(id));
  },[kind,t?.id,active,visible,loaded]);
  return <span className="wh-canvas" ref={host} data-goal={goal&&t?.group==='ساده'} data-tall={['W09','W38','W06','W07'].includes(kind)}>
    {visible&&<iframe ref={frame} data-running={active} title={'نمونهٔ '+(t?.nameFa||kind)} tabIndex={-1} aria-hidden="true" src="/widget-engine/?sandbox=demo" onLoad={()=>ready(true)}/>}
  </span>;
}

function Backdrop({value,set}){
  return <select aria-label="زمینهٔ نمونه‌ها" value={value} onChange={e=>set(e.target.value)}>
    <option value="game">بازی</option><option value="night">شب</option><option value="light">روشن</option><option value="grid">شفاف</option>
  </select>;
}
function ThemeGrid({kind,themes,onChoose,back,current='',remove,edit}:any){
  const chat=kind==='W09'||kind==='W38',goal=kind.startsWith('W05');
  const [flow,layout]=useState(''),[pins,pin]=useState<any[]>([]),[view,compare]=useState(false);
  const [hover,point]=useState(''),[replay,again]=useState(0);
  const sheet=useRef<HTMLDialogElement>(null);
  const hoverTime=useRef<number>(0);
  const over=(id:string)=>{
    window.clearTimeout(hoverTime.current);
    if(!id){point('');return}
    if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    hoverTime.current=window.setTimeout(()=>point(id),230);
  };
  useEffect(()=>()=>window.clearTimeout(hoverTime.current),[]);
  const groupOf=(t:any)=>chat?flows[flowFor(t.id)]:null;
  const togglePin=(t:any)=>pin(list=>list.some(v=>v.id===t.id)?list.filter(v=>v.id!==t.id):[...list.slice(-1),t]);

  const [filter,setFilter]=useState(''),[motion,setMotion]=useState(''),[query,search]=useState('');
  const [bg,setBg]=useState('grid'),[count,limit]=useState(9),[keep,preserve]=useState(false);
  const [playing,play]=useState('');
  const [palettes,expand]=useState(false);
  const gaming=themes.some(t=>t.gaming);
  const byForm=['W17','W18','W23','W25','W34','W21'].includes(kind.slice(0,3)) && !['W17g','W17e'].includes(kind);
  const styles=Array.from(new Set<string>(themes.map(t=>t.group)));
  const filters=gaming?['گیمینگ','ورزش الکترونیک','دارک','اکشن','انیمه','فانتزی','عناصر','رترو','هنری','تکنولوژیک','مینیمال','ایرانی','موسیقی']:[];
  const featured=themes.some(t=>t.companion);
  const list=themes.filter(t=>(!flow||flowFor(t.id)===flow)&&(palettes||filter||query||flow||
    (byForm ? (t.isCustom || ['station','countface','clockwork','splits','marathon','flipdigits','digits','trail','deck','slip','record','deckmix','vinyl','tapeplayer','crawl','flipper','goblet','flask','elixir','stack','board','chalk','ledger','podium'].includes(t.key)) : t.group!=='پالت‌های قدیمی'))&&(!filter || t.group===filter || t.tags?.includes(filter) ||
    (filter==='girls' && t.tags?.includes('دخترونه')) || (filter==='companions' && t.companion) || (filter==='studio'&&['studio','art'].includes(t.family)))&&
    (!motion || t.motion===motion)&&norm([t.nameFa,t.id,t.descriptionFa,t.group,...(groupOf(t)||[]),...(t.tags||[])].join(' ')).includes(norm(query)));
  useEffect(()=>{limit(9);play('')},[filter,motion,query,flow]);
  useEffect(()=>{if(playing){const timer=setTimeout(()=>play(''),4500);return ()=>clearTimeout(timer)}},[playing]);
  return <section className="wh-browser" data-bg={bg}>
    <div className="wh-head wh-top"><button className="ws-link" onClick={back}><ArrowRight/>بازگشت</button>
      <h2>{names[kind]||registry.get(kind).title} ‌ / ‌ {digits(list.length)} تم</h2>
      {edit&&<button className="ws-button" onClick={edit}><SlidersHorizontal/>باز کردن تنظیمات فعلی</button>}
      <Backdrop value={bg} set={setBg}/></div>
    <div className="wh-tools">
      <label className="wh-search"><Search/><input placeholder={chat?'نام تم، سبک یا حرکت پیام':'جست‌وجوی تم'} value={query} onChange={e=>search(e.target.value)}/></label>
      <select aria-label="سبک طراحی" value={filter} onChange={e=>setFilter(e.target.value)}>
        <option value="">همهٔ سبک‌ها</option><option value="studio">استودیو</option>
        {featured&&<><option value="girls">دخترونه</option><option value="companions">تصویری جدید</option></>}
        {Array.from(new Set([...filters,...styles])).map(g=><option key={g}>{g}</option>)}
      </select>
      {chat&&<select aria-label="مدل ورود پیام" value={flow} onChange={e=>layout(e.target.value)}>
        <option value="">همهٔ مدل‌های چت</option>
        {Object.entries(flows).map(([k,v])=><option key={k} value={k}>{String(v[0])}</option>)}
      </select>}
      <select aria-label="میزان حرکت" value={motion} onChange={e=>setMotion(e.target.value)}>
        <option value="">همهٔ حرکت‌ها</option><option value="quiet">کم‌حرکت</option><option value="soft">نرم</option><option value="bold">پرانرژی</option>
      </select>
    </div>
    {(featured||gaming)&&<div className="wh-switch" aria-label="سبک‌های تازه">
      {[['','همه'],...(goal?[['ساده','نوارهای ساده']]:[]),...(gaming?[['گیمینگ','گیمینگ'],['مینیمال','مینیمال'],['انیمه','انیمه'],['ایرانی','ایرانی']]:[]),...(featured?[['companions','تصویری جدید'],['girls','دخترونه']]:[])].map(([key,title])=>
        <button type="button" key={key} aria-pressed={filter===key} onClick={()=>{setFilter(filter===key?'':key);search('');setMotion('');layout('')}}>{title}</button>)}
    </div>}
    <div className="wh-head wh-hint"><small>برای دیدن حرکت، پخش را بزن. برای مقایسه، کنار دو طرح دکمهٔ دو ستون را بزن.</small>
      <label className="wh-keep"><input type="checkbox" checked={keep} onChange={e=>preserve(e.target.checked)}/>رنگ‌های خودم بمانند</label>
    </div>
    {pins.length>0&&<div className="wh-pins" role="group" aria-label="مقایسهٔ طرح‌ها">
      {pins.map(t=><button key={t.id} onClick={()=>togglePin(t)}>{t.nameFa} ×</button>)}
      {pins.length===1?<small>یک طرح دیگر برای مقایسه انتخاب کن</small>:
      <button className="ws-button" onClick={()=>{compare(true);sheet.current?.showModal()}}><Columns2/>دیدن کنار هم</button>}
    </div>}
    <dialog className="wh-modal wh-duo" aria-label="مقایسهٔ دو تم" ref={sheet} onClose={()=>compare(false)}>
      {view&&<>
        <div className="wh-head"><button className="ws-link" onClick={()=>sheet.current?.close()}><ArrowRight/>بازگشت به طرح‌ها</button>
          <button className="ws-button" onClick={()=>again(i=>i+1)}><Play/>پخش هم‌زمان</button></div>
        <div className="wh-pair" key={replay}>{pins.map(t=><section key={t.id}>
          <Tile kind={kind} t={t} active/>
          <strong>{t.nameFa}</strong><small>{groupOf(t)?.[1]||t.descriptionFa}</small>
          <button className="ws-button" onClick={()=>{sheet.current?.close();onChoose({theme:t,keep})}}>انتخاب و ویرایش {t.nameFa}</button>
        </section>)}</div>
      </>}
    </dialog>
    <div className="wh-grid">
      {list.slice(0,count).map(t=><article key={t.id} data-selected={current===t.id}
        onMouseEnter={()=>over(t.id)} onMouseLeave={()=>over('')}>

        <button className="wh-card" data-theme={t.id} onFocus={e=>{if(e.target.matches(':focus-visible'))over(t.id)}} onBlur={()=>over('')} aria-pressed={current===t.id} onClick={()=>onChoose({theme:t,keep})}>
          <Tile kind={kind} t={t} active={!view&&(playing||hover)===t.id}/>
          <span className="wh-caption"><strong>{t.nameFa}</strong><small>{groupOf(t)?.join(' · ')||t.descriptionFa||t.group}</small></span>
          {['studio','art'].includes(t.family)&&<span className="wh-label">{t.group}</span>}
        </button>
        <button className="wh-side wh-pin" aria-label={'مقایسهٔ '+t.nameFa} title="افزودن به مقایسه" aria-pressed={pins.some(v=>v.id===t.id)} onClick={()=>togglePin(t)}><Columns2/></button>
        <button className="wh-side" aria-label={'پخش نمونهٔ '+t.nameFa} aria-pressed={playing===t.id} onClick={()=>{over('');play(playing===t.id?'':t.id)}}>{playing===t.id?<Square/>:<Play/>}</button>
        {t.isCustom&&remove&&<button className="ws-link" onClick={()=>remove(t.id)}>حذف تم شخصی</button>}
      </article>)}
    </div>
    {!list.length&&<p role="status">تمی با این مشخصات پیدا نشد. <button className="ws-link" onClick={()=>{search('');setMotion('');layout('');setFilter('')}}>پاک کردن فیلترها</button></p>}
    {count<list.length&&<button className="ws-button wh-more" onClick={()=>limit(list.length)}>نمایش همه ({digits(list.length)})</button>}
    {!filter&&!query&&<button className="ws-link" onClick={()=>expand(!palettes)}>{byForm?(palettes?'فقط طرح‌های اختصاصی':'همهٔ تم‌ها و رنگ‌بندی‌ها'):(palettes?'پنهان کردن پالت‌های قدیمی':'افزودن پالت‌های قدیمی به فهرست')}</button>}
  </section>;
}

export function Hub({select}:{select:(id:string,look?:SampleLook)=>void}){
  const {session}=usePatogh();
  const key='studio-hub:'+(session.isDemo?'demo':session.channel);
  const [stars,star]=useState(()=>read(key+':stars')),[recent]=useState(()=>read(key+':recent'));
  const [mine,owned]=useState<string[]>([]),[error,note]=useState('');
  const [kind,pick]=useState(''),[q,search]=useState(''),[group,filter]=useState(''),[view,setView]=useState('');
  const [bg,setBg]=useState('grid');
  useEffect(()=>{
    if(session.isDemo){owned(Object.keys(readDemoStore()));return}
    let active=true;
    requestApi<any>('/api/widget-studio/diagnostics/health',{cache:'no-store'}).then(r=>{
      if(!active)return;
      if(r.data?.items)owned(r.data.items.map(w=>w.kind));
      else note('فهرست ویجت‌های من دریافت نشد.');
    });
    return ()=>{active=false};
  },[key]);
  const open=(id:string,look?:SampleLook)=>{
    store(key+':recent',[id,...recent.filter(k=>k!==id)].slice(0,12));
    select(id,look);
  };
  const subset=({mine,stars,recent})[view];
  const shown=widgets.filter(w=>!hiddenWidgets.has(w.id)&&(!subset||subset.includes(w.id))&&(!group||category(w.id)===group)&&
    norm([w.id,names[w.id],w.title,category(w.id),aliases[w.id]||words[parseInt(w.id.slice(1))],w.fields.title[0]].join(' ')).includes(norm(q)));
  if(view==='recent')shown.sort((a,b)=>recent.indexOf(a.id)-recent.indexOf(b.id));
  const top=useRef<HTMLDivElement>(null);
  const move=(id:string)=>{pick(id);top.current?.scrollIntoView({block:'start'})};
  return <div dir="rtl" className="widget-studio wh-hub" ref={top} data-bg={kind?undefined:bg}>
    {kind?<><ThemeGrid edit={()=>open(kind)} kind={kind} themes={collectionFor(kind,loadCustomThemes())} onChoose={look=>open(kind,look)} back={()=>move('')}/></>:
    <>
      <div className="wh-head"><div><h2>انتخاب ویجت</h2><p>برای شروع، طرح‌ها را ببین یا مستقیم سراغ تنظیمات فعلی برو.</p></div>
        <Backdrop value={bg} set={setBg}/></div>
      <div className="wh-tools">
        <label className="wh-search"><Search/><input placeholder="جست‌وجوی ویجت، مثلاً چت یا Goal" value={q} onChange={e=>search(e.target.value)}/></label>
        <select aria-label="دستهٔ ویجت" value={group} onChange={e=>filter(e.target.value)}>
          <option value="">همهٔ دسته‌ها</option>{Object.keys(categories).map(g=><option key={g}>{g}</option>)}
        </select>
      </div>
      <div className="wh-switch">{Object.entries({'':'همه',mine:'ویجت‌های من',stars:'علاقه‌مندی‌ها',recent:'اخیر'}).map(([v,label])=>
        <button key={v} aria-pressed={view===v} onClick={()=>setView(v)}>{label}</button>)}<small>{digits(shown.length)} مورد</small></div>
      <div className="wh-grid">{shown.map(w=>{
        const soon=soonWidgets.has(w.id),retired=w.id==='W17e'||soon,fav=stars.includes(w.id);
        return <article key={w.id}>
          <button className="wh-card" data-widget={w.id} disabled={retired} onClick={()=>!collectionFor(w.id).length?open(w.id):move(w.id)}>
            {retired?<span className="wh-canvas">{soon?'به زودی':'بازنشسته · لینک‌های قبلی محفوظ‌اند'}</span>:<Tile kind={w.id} t={preferred(w.id)}/>}
            <span className="wh-caption"><strong>{names[w.id]||w.title}</strong><small>{category(w.id)} · {w.fields.title[0]}</small></span>
          </button>
          {!retired&&collectionFor(w.id).length>0&&<div className="wh-shortcuts">
            <button type="button" onClick={()=>move(w.id)}>دیدن طرح‌ها</button>
            <button type="button" onClick={()=>open(w.id)}><SlidersHorizontal/>ویرایش و تست</button>
          </div>}
          {!retired&&<button className="wh-side" aria-pressed={fav} aria-label={'علاقه‌مندی '+w.title} onClick={()=>{
            const next=fav?stars.filter(v=>v!==w.id):[...stars,w.id];star(next);store(key+':stars',next);
          }}><Heart fill={fav?'currentColor':'none'}/></button>}
        </article>;
      })}</div>
      {view==='mine'&&error?<p role="alert">{error}</p>:!shown.length&&<p role="status">موردی پیدا نشد.</p>}
    </>}
  </div>;
}

export function Gallery({studio:s,select}:any){
  const modal=useRef<HTMLDialogElement>(null),kind=s.widget.id;
  const [browsing,browse]=useState(false);
  const t=getTheme(s.draft.theme);
  return <div className="wh-head">
    <button className="ws-button" disabled={s.busy} onClick={()=>{if(!s.dirty||confirm('از پیش‌نویس ذخیره‌نشده خارج می‌شوی؟'))select('')}}><ArrowRight/>همهٔ ویجت‌ها</button>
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
  if(!collectionFor(s.widget.id).length)return null;
  return <div className="wh-material">
    <div className="wh-head"><strong>جنس سطح</strong>{t&&<button className="ws-link" onClick={()=>s.edit(chooseDesign(s.widget.id,c,t))}>بازنشانی تم</button>}</div>
    <div className="wh-switch">{finishesFor(c.theme).map(key=>
      <button key={key} aria-pressed={finishFor(c)===key} onClick={()=>s.edit(applySkinToConfig(c,key))}>{finishes[key]}</button>)}</div>
    {c.theme==='art-derby'&&c.options.modeLabel!=='نتیجه'&&<button className="ws-link" onClick={()=>s.edit({options:{...c.options,modeLabel:'نتیجه'}})}>فعال کردن حالت نتیجهٔ مسابقه</button>}
    {c.theme==='art-stand'&&c.options.label!=='برترین حامیان'&&<button className="ws-link" onClick={()=>s.edit({options:{...c.options,label:'برترین حامیان'}})}>نمایش رتبهٔ برترین حامیان</button>}
    {c.skin&&!c.skin.startsWith('finish-')&&<small>ظاهر قبلی حفظ شده. انتخاب جنس، رنگ و چیدمان را تغییر نمی‌دهد.</small>}
  </div>;
}
