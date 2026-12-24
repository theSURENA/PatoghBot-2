import React, {useEffect, useState} from 'react';
import {requestApi} from '../api/client';
import {usePatogh} from '../context/PatoghContext';
import {AmberButton, GlassButton, GlassCard} from '../components/ui/GlassPrimitives';
import {SurfaceState} from '../components/ui/SurfaceState';

type Destination = {slug:string;category:string|null;title:string|null;thumbnail:string|null;avatar:string|null;viewers:number;pro:boolean};
type Board = {items:Destination[];stale:boolean;checked_at:number|null};
const fa = (n:number)=>n.toLocaleString('fa-IR');
const date = (n:number)=>new Date(n).toLocaleString('fa-IR',{timeZone:'Asia/Tehran'});

function useBoard() {
  const {session}=usePatogh();
  const [data,set]=useState<Board>();
  const [error,fail]=useState('');
  const [refreshing,setRefreshing]=useState(false);
  const seq=React.useRef(0);
  const read=React.useCallback(async()=>{
    if (session.isDemo) {
      set({stale:false,checked_at:null,items:[
        {slug:'demo_streamer_1',title:'پخش آزمایشی اول',category:'گفت‌وگو',viewers:96,pro:false,avatar:null,thumbnail:null},
        {slug:'demo_streamer_2',title:'پخش آزمایشی دوم',category:'بازی',viewers:48,pro:false,avatar:null,thumbnail:null},
      ]});
      return;
    }
    setRefreshing(true);
    const count=++seq.current;
    const res=await requestApi<Board>('/api/raids',{cache:'no-store'});
    if(count!==seq.current) return;
    setRefreshing(false);
    if(res.ok && res.data){set(res.data);fail('')}
    else fail(res.error || 'دریافت اطلاعات انجام نشد.');
  },[session.isDemo]);
  useEffect(()=>{
    void read();
    if(session.isDemo) return;
    const timer=setInterval(()=>{if(!document.hidden) void read()},15000);
    const onFocus=()=>{if(!document.hidden) void read()};
    window.addEventListener('focus',onFocus);
    document.addEventListener('visibilitychange',onFocus);
    return ()=>{clearInterval(timer);window.removeEventListener('focus',onFocus);
      document.removeEventListener('visibilitychange',onFocus);seq.current++};
  },[read,session.isDemo]);
  const state = error ? <SurfaceState kind="error" title={error} onAction={read}/> : !data ? <SurfaceState kind="loading" title="در حال دریافت…"/> : null;
  return {data,state,read,refreshing};
}

function RaidPreview({stream}:{stream:Destination}){
  const [failed,setFailed]=useState('');
  return <div className="relative aspect-video overflow-hidden bg-[var(--bg-elevated)] rounded-2xl grid place-items-center">
    {stream.thumbnail && failed!==stream.thumbnail ?
      <img loading="lazy" decoding="async" referrerPolicy="no-referrer" className="w-full h-full object-cover absolute inset-0"
        alt={'پیش‌نمایش '+stream.slug} src={stream.thumbnail} onError={()=>setFailed(stream.thumbnail!)}/> :
      <span className="text-xs text-[var(--text-muted)]">تصویر پخش در دسترس نیست</span>}
    <span className="absolute bottom-2 right-2 rounded-lg px-2 bg-black/80 text-white text-xs">{fa(stream.viewers)} بیننده</span>
    {stream.pro && <span className="absolute top-2 left-2 rounded-full bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-bold px-3 py-1">Pro</span>}
  </div>
}

export function Raids(){
  const {session,showToast}=usePatogh();
  const {data,state,read,refreshing}=useBoard();
  const [category,setCategory]=useState('');
  const [sort,setSort]=useState<'most'|'least'|'category'>('most');
  const [selected,choose]=useState('');
  const [search,filter]=useState('');
  const [copied,copy]=useState(false);
  if(state || !data) return state;
  const categories=[...new Set(data.items.map(d=>d.category).filter(Boolean) as string[])].sort();
  const visible=data.items
    .filter(d=>(!category || d.category===category) && [d.slug,d.title,d.category].join(' ').toLowerCase().includes(search.trim().toLowerCase()))
    .slice().sort((a,b)=>sort==='category'
      ? String(a.category||'').localeCompare(String(b.category||''),'fa') || (b.viewers||0)-(a.viewers||0)
      : sort==='least' ? (a.viewers||0)-(b.viewers||0) : (b.viewers||0)-(a.viewers||0));
  const chat='https://kick.com/popout/'+encodeURIComponent(session.channel)+'/chat';
  const current=data.items.find(d=>d.slug===selected);
  const command='/raid '+selected;
  const copyCommand=async()=>{
    try{await navigator.clipboard.writeText(command);copy(true);return true}
    catch{showToast('کپی خودکار انجام نشد. فرمان را دستی کپی کنید.','error');return false}
  };
  return <div className="space-y-5 text-sm leading-8">
    <GlassCard className="space-y-2">
      <h2 className="font-bold">رید و استریمرها</h2>
      {session.isDemo && <p role="status">کانال‌های این پیش‌نمایش ساختگی هستند و فرمان رید اجرا نمی‌شود.</p>}
      <p className="text-[var(--text-secondary)]">مقصد را از پخش‌های فارسی زنده انتخاب کنید؛ فهرست هر ۱۵ ثانیه خودش به‌روز می‌شود. اجرای رید فقط با فرمان چتِ صاحب کانال ممکن است و API رسمی برای آن نیست، پس دکمهٔ زیر فرمان را کپی و چت را باز می‌کند تا فقط پیست و Enter بزنید. حداقل ۵ بیننده لازم است.</p>
    </GlassCard>
    {selected && <GlassCard className="grid md:grid-cols-2 gap-4">
      <div className="space-y-3">
        <h2>رید به <bdi>{selected}</bdi></h2>
        {current && <RaidPreview stream={current}/>}
        {(!current || data.stale) && <SurfaceState compact kind="error" title="زنده بودن این مقصد دیگر تأیید نمی‌شود."/>}
        <code dir="ltr" className="block glass-panel p-3 text-left select-all">{command}</code>
        <div className="flex gap-2 flex-wrap">
          <AmberButton disabled={session.isDemo || !current || data.stale} onClick={async()=>{
            if(await copyCommand()) window.open(chat,'_blank','noopener,noreferrer');
          }}>{copied?'کپی شد؛ در چت پیست کنید':'کپی فرمان و باز کردن چت'}</AmberButton>
          <GlassButton disabled={session.isDemo || !current || data.stale} onClick={copyCommand}>فقط کپی فرمان</GlassButton>
          <GlassButton onClick={()=>choose('')}>بازگشت به فهرست</GlassButton>
        </div>
        <p className="text-xs text-[var(--text-secondary)]">یا همین‌جا در چت رسمی کانال پیست کنید و تأیید رید را بزنید.</p>
      </div>
      {!session.isDemo && <iframe title="چت رسمی کانال برای رید" className="w-full rounded-2xl h-[48dvh] min-h-72 bg-black"
        referrerPolicy="no-referrer" src={chat}/>}
    </GlassCard>}
    <div className="flex gap-3 flex-wrap items-center">
      <h2 className="font-bold">پخش‌های فارسی زنده · {fa(visible.length)}</h2>
      <input className="glass-input basis-full order-last sm:order-none sm:flex-1 rounded-xl p-3" value={search} onChange={e=>filter(e.target.value)} placeholder="جست‌وجوی کانال، عنوان یا بازی"/>
      <select aria-label="مرتب‌سازی فهرست زنده" className="glass-input rounded-xl p-3" value={sort} onChange={e=>setSort(e.target.value as 'most'|'least'|'category')}>
        <option value="most">بیشترین بیننده</option>
        <option value="least">کمترین بیننده</option>
        <option value="category">دسته‌بندی</option>
      </select>
      <GlassButton disabled={refreshing} onClick={read}>{refreshing?'در حال به‌روزرسانی…':'به‌روزرسانی فهرست زنده'}</GlassButton>
    </div>
    {data.checked_at && <p className="text-xs text-[var(--text-secondary)]">آخرین دریافت · {date(data.checked_at)} · به‌روزرسانی خودکار هر ۱۵ ثانیه</p>}
    {data.stale && <SurfaceState compact kind="error" title="فهرست زنده به‌روز نشد. تا دریافت اطلاعات تازه، انتخاب مقصد متوقف است." onAction={read}/>}
    {!!categories.length && <div className="flex gap-2 overflow-x-auto pb-1" aria-label="فیلتر دسته‌بندی">
      <button type="button" aria-pressed={!category} onClick={()=>setCategory('')}
        className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-bold ${!category?'amber-cta':'glass-btn'}`}>همهٔ دسته‌ها</button>
      {categories.map(c=><button key={c} type="button" aria-pressed={category===c} onClick={()=>setCategory(category===c?'':c)}
        className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-bold ${category===c?'amber-cta':'glass-btn'}`}><bdi>{c}</bdi></button>)}
    </div>}
    {!visible.length && !data.stale && <SurfaceState title={search || category?'مقصدی با این جست‌وجو پیدا نشد.':'پخش زندهٔ فارسی پیدا نشد.'}/>}
    <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4 max-h-[70dvh] overflow-y-auto overscroll-contain pe-1" aria-label="فهرست پخش‌های زنده">
      {visible.map(d=><GlassCard key={d.slug} padding="p-3" className="space-y-3">
        <RaidPreview stream={d}/>
        <div className="flex gap-3 items-center px-1">
          {d.avatar && <img loading="lazy" className="size-10 rounded-full" referrerPolicy="no-referrer" src={d.avatar} alt="" onError={e=>{e.currentTarget.hidden=true}}/>}
          <div className="min-w-0"><h3 className="font-bold truncate"><bdi>{d.slug}</bdi></h3>
            <p className="text-xs text-[var(--text-secondary)]"><bdi>{d.category||'دسته نامشخص'}</bdi> · {fa(d.viewers||0)} بینندهٔ زنده</p></div>
        </div>
        <p className="px-1 line-clamp-2 min-h-12 leading-6" title={d.title||''}><bdi>{d.title||'بدون عنوان'}</bdi></p>
        <GlassButton className="w-full" disabled={data.stale} onClick={()=>{choose(d.slug);copy(false);window.scrollTo({top:0})}}>انتخاب مقصد رید</GlassButton>
      </GlassCard>)}
    </div>
  </div>
}
