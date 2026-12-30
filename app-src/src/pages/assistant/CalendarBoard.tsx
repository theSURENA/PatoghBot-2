import React, { useEffect, useMemo, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, Clock3, Radio, Search, Users } from 'lucide-react';
import { requestApi } from '../../api/client';
import { monthModel, monthStart, persianDayKey, shiftMonth, tehranNoon } from '../../utils/persianCalendar';
import { SurfaceState } from '../../components/ui/SurfaceState';
import { Panel, Row, fa } from './shared';

type EventType='stream'|'competition'|'shared'|'special'|'collaboration';
interface Meeting {id:number; title:string; kind:'calendar'|'collab'; slug:string; due:number; eventType?:EventType; game?:string; language?:string; style?:string}
interface Profile {slug:string; mood?:string; language?:string; availability?:string}
interface Board {items:Meeting[]; profiles:Profile[]}

const clean=(s:string)=>s.normalize('NFKC').replace(/[يى]/g,'ی').replace(/ك/g,'ک').replace(/[\u064B-\u065F\u0670]/g,'').replace(/\u200c/g,' ').toLowerCase().trim();
const clock = (n:number)=>new Date(n).toLocaleTimeString('fa-IR',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Tehran'});
const date = (n:number)=>new Date(n).toLocaleDateString('fa-IR-u-ca-persian',{weekday:'long',month:'long',day:'numeric',timeZone:'Asia/Tehran'});
const weekday=['ش','ی','د','س','چ','پ','ج'];
const eventNames:Record<EventType,string>={stream:'پخش عادی', competition:'مسابقه',shared:'رویداد مشترک',special:'پخش مناسبتی',collaboration:'درخواست همکاری'};
const eventType=(x:Meeting):EventType=>x.kind==='collab'?'collaboration':x.eventType&&eventNames[x.eventType]?x.eventType:'stream';
const fullWeekday=['شنبه','یکشنبه','دوشنبه','سه‌شنبه','چهارشنبه','پنجشنبه','جمعه'];

export function Calendar({d,send}: {d?:any;send?:(body:any)=>Promise<any>}) {
  const [board,setBoard]=useState<Board>();
  const [error,setError]=useState('');
  const [retry,setRetry]=useState(0);
  const [search,setSearch]=useState('');
  const [kind,setKind]=useState<''|EventType>('');
  const [scope,setScope]=useState<'month'|'today'|'week'>('month');
  const [channel,setChannel]=useState('');
  const [month,setMonth]=useState(()=>monthStart(Date.now()));
  const [selected,setSelected]=useState('');
  const [working,setWorking]=useState<number>();
  useEffect(()=>{
    if(d)return;
    let disposed=false;setError('');
    requestApi<Board>('/api/calendar',{cache:'no-store'}).then(r=>{
      if(disposed)return;
      if(r.ok&&Array.isArray(r.data?.profiles)&&Array.isArray(r.data?.items))setBoard(r.data);
      else setError(r.error || 'تقویم در دسترس نیست.');
    });
    return()=>{disposed=true};
  },[!!d,retry]);
  const data:Board|undefined=d?.board||board;
  const events=useMemo(()=>Array.isArray(data?.items)?data.items.filter(x=>Number.isFinite(x.due)&&x.due>0&&typeof x.title==='string'&&typeof x.slug==='string'&&['calendar','collab'].includes(x.kind)).sort((a,b)=>a.due-b.due):[],[data]);
  const channels=Array.from(new Set(events.map(x=>x.slug))).sort();
  const filtered=events.filter(x=>(!kind||kind===eventType(x))&&(!channel||channel===x.slug)&&clean([x.title,x.slug,eventNames[eventType(x)],x.game,x.language,x.style].join(' ')).includes(clean(search)));
  const days=useMemo(()=>monthModel(month),[month]);
  const today=persianDayKey(Date.now());
  const nowNoon=tehranNoon(Date.now());
  const upcomingDays=new Set(Array.from({length:7},(_,i)=>persianDayKey(nowNoon+i*86400000)));
  const matches=selected?filtered.filter(x=>persianDayKey(x.due)===selected)
    :scope==='today'?filtered.filter(x=>persianDayKey(x.due)===today)
    :scope==='week'?filtered.filter(x=>upcomingDays.has(persianDayKey(x.due)))
    :filtered.filter(x=>days.days.some(y=>y.key===persianDayKey(x.due)));
  const profiles=(Array.isArray(data?.profiles)?data.profiles:[]).filter(p=>typeof p.slug==='string'&&clean([p.slug,p.availability,p.language,p.mood].filter(Boolean).join(' ')).includes(clean(search)));
  const monthEvents=filtered.filter(x=>days.days.some(y=>y.key===persianDayKey(x.due)));
  if(!data?.items||!data?.profiles)return <SurfaceState kind={error?'error':'loading'} title={error||'در حال دریافت تقویم…'} onAction={error?()=>setRetry(n=>n+1):undefined}/>;
  return <div dir="rtl" className="assistant calendar-board">
    <Panel title="تقویم پخش‌های فارسی" side={<span className="calendar-zone"><Clock3 size={15}/> وقت تهران</span>}>
      <p>پخش‌ها و درخواست‌های همکاری را خود استریمرها با رضایتشان منتشر می‌کنند.</p>
      <div className="calendar-toolbar">
        <label className="calendar-search"><Search size={17}/><input placeholder="عنوان، بازی، زبان یا سبک" aria-label="جست‌وجوی تقویم" value={search} onChange={e=>setSearch(e.target.value)}/></label>
        <div className="calendar-filters" aria-label="نوع برنامه">
          {(['',...Object.keys(eventNames)] as (''|EventType)[]).map(id=><button type="button" key={id} aria-pressed={kind===id} onClick={()=>setKind(id)}>{id?eventNames[id]:'همه'}</button>)}
        </div>
      </div>
      <div className="calendar-toolbar">
        <div className="calendar-filters" aria-label="بازهٔ برنامه">
          {([['month','این ماه'],['today','امروز'],['week','هفتهٔ پیش رو']] as const).map(([id,label])=><button key={id} type="button" aria-pressed={scope===id&&!selected} onClick={()=>{setScope(id);setSelected('');if(id!=='month')setMonth(monthStart(Date.now()))}}>{label}</button>)}
        </div>
        <select aria-label="فیلتر کانال" value={channel} onChange={e=>setChannel(e.target.value)}><option value="">همهٔ کانال‌ها</option>{channels.map(x=><option key={x} value={x}>{x}</option>)}</select>
      </div>
      <div className="calendar-month">
        <div className="calendar-month-nav">
          <div><button type="button" aria-label="ماه قبل" onClick={()=>{setMonth(m=>shiftMonth(m,-1));setScope('month');setSelected('')}}><ChevronRight size={19}/></button><button type="button" aria-label="ماه بعد" onClick={()=>{setMonth(m=>shiftMonth(m,1));setScope('month');setSelected('')}}><ChevronLeft size={19}/></button></div>
          <h3 aria-live="polite">{days.label}</h3>
          <button type="button" onClick={()=>{setMonth(monthStart(Date.now()));setScope('today');setSelected('')}}>امروز</button>
        </div>
        <div className="calendar-grid" aria-label={'روزهای '+days.label}>
          {weekday.map((x,i)=><span className="calendar-weekday" key={x} aria-label={fullWeekday[i]}>{x}</span>)}
          {Array.from({length:days.offset},(_,i)=><span key={'empty-'+i} aria-hidden="true"/>)}
          {days.days.map(day=>{
            const count=monthEvents.filter(x=>persianDayKey(x.due)===day.key).length;
            return <button key={day.key} type="button" aria-label={date(day.ms)+(count?'، '+fa(count)+' برنامه':'، بدون برنامه')} aria-pressed={selected===day.key} aria-current={today===day.key?'date':undefined} onClick={()=>{setScope('month');setSelected(s=>s===day.key?'':day.key)}}>
              <span>{fa(day.day)}</span>{count>0&&<small>{fa(count)}</small>}
            </button>
          })}
        </div>
        <div className="calendar-summary"><span><span className="calendar-dot"/> {fa(monthEvents.length)} برنامه در این ماه</span>{selected&&<button type="button" onClick={()=>setSelected('')}>نمایش کل ماه</button>}</div>
      </div>
      <div className="calendar-agenda" aria-live="polite">
        <h3>{selected?date(days.days.find(x=>x.key===selected)?.ms??Date.now()):scope==='today'?'برنامه‌های امروز':scope==='week'?'برنامه‌های هفتهٔ پیش رو':'برنامه‌های این ماه'}</h3>
        {!matches.length&&<SurfaceState compact title={selected?'برای این روز برنامه‌ای با فیلتر انتخابی پیدا نشد.':scope==='month'?'برای این ماه برنامه‌ای با فیلتر انتخابی پیدا نشد.':'برای این بازه برنامه‌ای با فیلتر انتخابی پیدا نشد.'}/>}
        {matches.map(x=>{
          const on=d?.reminders?.includes(x.id);
          return <article className="calendar-event" key={x.id}>
            <div className="calendar-event-icon" aria-hidden="true">{x.kind==='calendar'?<Radio size={21}/>:<Users size={21}/>}</div>
            <div className="calendar-event-main"><span>{eventNames[eventType(x)]}</span><strong>{x.title}</strong><small>{date(x.due)} · {clock(x.due)}</small>{[x.game,x.language,x.style].some(Boolean)&&<small>{[x.game,x.language,x.style].filter(Boolean).join(' · ')}</small>}</div>
            <div className="calendar-event-tools">
              <a className="as-link" target="_blank" rel="noreferrer" href={'https://kick.com/'+encodeURIComponent(x.slug)}><bdi>{x.slug}</bdi></a>
              {send&&<button type="button" disabled={working!==undefined||(!on&&x.due<=Date.now())} onClick={async()=>{setWorking(x.id);try{await send({op:'remind',id:x.id,on:!on})}finally{setWorking(undefined)}}}>{working===x.id?'در حال ثبت…':on?'لغو یادآوری':'یادآوری تلگرام'}</button>}
            </div>
          </article>
        })}
      </div>
    </Panel>
    <Panel title="پیدا کردن هم‌تیمی" side={<span className="calendar-zone"><CalendarDays size={15}/> همکاری</span>}>
      <p>نمایه‌های با آمادگی ثبت‌شده در همین بخش دیده می‌شوند.</p>
      {!profiles.length&&<SurfaceState compact title="نمایه‌ای با فیلتر انتخابی پیدا نشد."/>}
      {profiles.map(p=><Row key={p.slug} title={<bdi>{p.slug}</bdi>} detail={[p.availability,p.mood,p.language].filter(Boolean).join(' · ')}><a className="as-link" target="_blank" rel="noreferrer" href={'https://kick.com/'+encodeURIComponent(p.slug)}>دیدن کانال</a></Row>)}
    </Panel>
  </div>;
}
