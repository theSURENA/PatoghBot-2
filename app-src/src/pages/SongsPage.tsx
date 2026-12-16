import React,{useEffect,useRef,useState} from 'react';
import {Music2,ArrowUp,ArrowDown,Trash2,Radio} from 'lucide-react';
import {usePatogh} from '../context/PatoghContext';
import {requestApi} from '../api/client';
import {AmberButton,GlassButton,GlassCard} from '../components/ui/GlassPrimitives';
import {SurfaceState} from '../components/ui/SurfaceState';
import {PrivateInput} from '../components/PrivateInput';

type Track={id:number;title:string;requested_by:string;duration_sec:number;status:string};
type Board={enabled:boolean;settings:{mode:string;video_visible:boolean;show_card:boolean;max_duration_sec:number;skip_votes_needed:number};
  current:Track|null;queue:Track[];history:Track[];volume:number;paused:boolean;skip_votes:number;player:{active:boolean;kind:string}};
const modes={site:'سایت',browser:'OBS',both:'اولین خروجی متصل',off:'فقط صف'};
const fa=(n:number)=>n.toLocaleString('fa-IR');
function TrackInfo({track}:{track:Track}){
  return <div className="min-w-0 flex-1 break-words"><strong dir="auto">{track.title}</strong>
    <p className="text-xs text-[var(--text-secondary)]">درخواست <bdi>{track.requested_by}</bdi>
    {track.duration_sec>0 && ' · '+fa(Math.floor(track.duration_sec/60))+' دقیقه و '+fa(track.duration_sec%60)+' ثانیه'}</p></div>
}

export function SongsPage(){
  const {session,showToast}=usePatogh();
  const [board,set]=useState<Board>();
  const [query,search]=useState('');
  const [error,fail]=useState('');
  const [busy,wait]=useState(false);
  const [link,reveal]=useState('');
  const [revision,reload]=useState(0);
  const seq=useRef(0);
  useEffect(()=>{
    if(session.isDemo || busy)return;
    let pending=false;
    async function read(){
      if(pending)return;
      pending=true;
      const id=++seq.current;
      const r=await requestApi<Board>('/api/songs',{cache:'no-store'});
      pending=false;
      if(id!==seq.current)return;
      if(!r.ok || !r.data?.settings || !Array.isArray(r.data.queue))return fail(r.error||'دریافت صف انجام نشد.');
      set(r.data);fail('');
    }
    void read();
    const timer=setInterval(()=>{if(!document.hidden)void read()},3500);
    return ()=>{clearInterval(timer);seq.current++};
  },[busy,session.channel,revision,session.isDemo]);
  async function write(path:string,body:unknown){
    if(busy)return false;
    wait(true);
    const r=await requestApi<{url?:string;view?:Board}>('/api/songs'+path,{method:path==='/settings'?'PUT':'POST',body:JSON.stringify(body)});
    wait(false);
    if(!r.ok || !r.data){showToast(r.error||'درخواست ثبت نشد.','error');return false}
    if(r.data.view)set(r.data.view);
    if(r.data.url){
      const url=location.origin+r.data.url;
      try{await navigator.clipboard.writeText(url);reveal('');showToast('لینک خصوصی آهنگ کپی شد.','success')}
      catch{reveal(url);showToast('کپی خودکار انجام نشد. لینک را دستی کپی کنید.','error')}
    }
    return true;
  }
  if(session.isDemo)return <GlassCard>برای جست‌وجو و پخش یوتیوب وارد حساب کانال شوید. بیننده‌ها با «!آهنگ نام آهنگ» درخواست می‌دهند.</GlassCard>;
  if(!board)return <SurfaceState kind={error?'error':'loading'} title={error||'در حال دریافت صف آهنگ…'} onAction={error?()=>reload(n=>n+1):undefined}/>;
  if(!board.enabled)return <SurfaceState title="صف آهنگ برای این کانال غیرفعال است."/>;
  const {settings,current,queue,player,paused}=board;
  const site=['site','both'].includes(settings.mode);
  const move=(index:number,d:number)=>{
    const ids=queue.map(s=>s.id);
    [ids[index],ids[index+d]]=[ids[index+d],ids[index]];
    void write('/reorder',{ids});
  };
  return <div className="studio-music space-y-4 text-sm leading-7">
    {error && <SurfaceState kind="error" title={error} onAction={()=>reload(n=>n+1)}/>}
    <GlassCard className="music-search space-y-4">
      <h2 className="flex items-center gap-2 font-bold"><span className="music-icon"><Music2 size={20}/></span> درخواست آهنگ</h2>
      <details><summary>درخواست از چت و محدودیت زمان</summary><p>در چت بنویسید <bdi>!آهنگ نام آهنگ</bdi> یا لینک یوتیوب را پس از فرمان بگذارید. اولین نتیجهٔ غیرزنده تا {fa(settings.max_duration_sec/60)} دقیقه وارد صف می‌شود. برای دیدن نوبت‌ها <bdi>!صف‌آهنگ</bdi> را بفرستید.</p></details>
      <form className="flex flex-wrap gap-2" onSubmit={async e=>{e.preventDefault();if(await write('',{query}))search('')}}>
        <input className="glass-input min-w-0 flex-1 rounded-xl p-3" aria-label="نام آهنگ یا لینک یوتیوب" placeholder="نام آهنگ یا لینک یوتیوب" dir="auto" maxLength={150} required value={query} onChange={e=>search(e.target.value)}/>
        <AmberButton disabled={busy||!query.trim()} type="submit">{busy?'در حال بررسی…':'افزودن به صف'}</AmberButton>
      </form>
    </GlassCard>
    <div className="grid xl:grid-cols-2 gap-4 items-start">
      <GlassCard className="space-y-4 min-w-0">
        <div className="flex items-center gap-2 text-[var(--accent-ink)]"><Radio size={18}/>
          {error?'وضعیت پخش نامشخص است':!current?'آمادهٔ درخواست':paused?'مکث':settings.mode==='off'?'پخش خاموش است':!player.active?'در انتظار پخش‌کننده':player.kind==='site'?'پخش در سایت':'پخش در OBS'}</div>
        {current && <TrackInfo track={current}/>}
        <div className="flex flex-wrap gap-2">{Object.entries(modes).map(([key,label])=>
          <button key={key} disabled={busy} aria-pressed={settings.mode===key} className="glass-btn rounded-xl px-3 py-2 aria-pressed:bg-[var(--accent-soft)] aria-pressed:text-[var(--accent-ink)]" onClick={()=>write('/settings',{mode:key})}>{label}</button>)}</div>
        {site && <>
          <iframe title="پخش یوتیوب" className="w-full aspect-video min-h-52 rounded-xl bg-black" allow="autoplay; encrypted-media" src={'/song-player.html?site='+encodeURIComponent(session.channel)}/>
          <p>برای ادامهٔ پخش، این صفحه را باز نگه دارید. اگر مرورگر صدا را مسدود کرد، شروع پخش را بزنید.</p></>}
        {current && <div className="flex flex-wrap items-center gap-3">
          <AmberButton disabled={busy} onClick={()=>write('/control',{action:paused?'resume':'pause'})}>{paused?'ادامه':'مکث'}</AmberButton>
          <GlassButton disabled={busy} onClick={()=>write('/control',{action:'skip'})}>آهنگ بعدی</GlassButton>
          <span>رأی رد {fa(board.skip_votes)} از {fa(settings.skip_votes_needed)}</span>
        </div>}
        <label className="flex gap-3">صدا {fa(board.volume)}٪
          <input aria-label="بلندی صدا" type="range" min="0" max="100" key={board.volume} defaultValue={board.volume} disabled={busy} onPointerUp={e=>write('/control',{action:'volume',value:+e.currentTarget.value})} onKeyUp={e=>write('/control',{action:'volume',value:+e.currentTarget.value})}/></label>
        {['browser','both'].includes(settings.mode) && <>
          <p>لینک خصوصی را در Browser Source قرار دهید و صدا را در میکسر باز کنید. در حالت اولین خروجی متصل، فقط یک پخش‌کننده صدا دارد.</p>
          {session.role==='streamer' && <div className="flex gap-2 flex-wrap"><GlassButton disabled={busy} onClick={()=>write('/player-link',{})}>کپی لینک آهنگ OBS</GlassButton>
          <GlassButton disabled={busy} onClick={()=>{if(confirm('فقط لینک اختصاصی قبلی آهنگ غیرفعال شود؟'))void write('/player-link',{rotate:true})}}>تعویض لینک آهنگ</GlassButton></div>}
          {link && <PrivateInput className="glass-input w-full" value={link} readOnly dir="ltr"/>}
          <div className="flex gap-4">{(['video_visible','show_card'] as const).map(k=><label key={k}><input type="checkbox" checked={settings[k]} disabled={busy} onChange={e=>write('/settings',{[k]:e.target.checked})}/> {k==='show_card'?'کارت آهنگ':'تصویر ویدیو'}</label>)}</div>
        </>}
      </GlassCard>
      <GlassCard className="space-y-4 min-w-0">
        <h2 className="flex items-center justify-between font-bold">نوبت‌های بعدی <span className="music-count">{fa(queue.length)}</span></h2>
        <p>{queue.length?'پس از پایان آهنگ، نفر اول این فهرست خودکار پخش می‌شود.':'درخواست دیگری در صف نیست.'}</p>
        {queue.map((track,i)=><div key={track.id} className="music-track">
          <span>{fa(i+1)}</span><TrackInfo track={track}/><div className="flex">
          <button className="p-2 disabled:opacity-30" aria-label="جلو بردن" disabled={busy||i===0} onClick={()=>move(i,-1)}><ArrowUp size={17}/></button>
          <button className="p-2 disabled:opacity-30" aria-label="عقب بردن" disabled={busy||i===queue.length-1} onClick={()=>move(i,1)}><ArrowDown size={17}/></button>
          <button className="p-2" aria-label="حذف از صف" disabled={busy} onClick={()=>write('/'+track.id+'/remove',{})}><Trash2 size={17}/></button></div></div>)}
        <details><summary className="cursor-pointer">تاریخچهٔ پخش</summary>{board.history.map(s=><div key={s.id} className="py-2"><TrackInfo track={s}/>{s.status==='skipped'?'رد شده':'پایان یافته'}</div>)}</details>
      </GlassCard>
    </div>
  </div>
}

export default SongsPage;
