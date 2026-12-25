import React,{useEffect,useRef,useState} from 'react';
import {Music2,ArrowUp,ArrowDown,Plus,Search,Trash2,Radio,ListMusic,History,SlidersHorizontal,ChevronDown,Pause,Play,SkipForward,Volume2,RotateCcw,MessageSquareText} from 'lucide-react';
import {usePatogh} from '../context/PatoghContext';
import {requestApi} from '../api/client';
import {AmberButton,GlassButton,GlassCard,SegmentedTabs,StatusBadge} from '../components/ui/GlassPrimitives';
import {SurfaceState} from '../components/ui/SurfaceState';
import {playerId as sharedPlayerId} from '../components/MiniPlayer';


type Track={id:number;audio_id:string|null;channel_title:string|null;title:string;requested_by:string|null;duration_sec:number|null;status:string};
type Board={enabled:boolean;settings:{mode:string;queue_cap:number;per_user_limit:number;user_cooldown_sec:number;max_duration_sec:number;skip_votes_needed:number};
  current:Track|null;queue:Track[];history:Track[];volume:number;paused:boolean;skip_votes:number;player:{active:boolean;kind:string}};
const modes={site:'پخش در سایت',off:'فقط صف'};
const fa=(n:number)=>n.toLocaleString('fa-IR');
// دادهٔ ناقص/قدیمی سرور نباید صفحه را کرش کند: هر فیلد گمشده مقدار امن می‌گیرد.
function normalizeBoard(raw:any):Board|null{
  if(!raw || typeof raw!=='object' || !raw.settings || typeof raw.settings!=='object')return null;
  const track=(t:any):Track|null=>t && typeof t==='object' && Number.isFinite(Number(t.id)) ? {
    id:Number(t.id), audio_id:typeof t.audio_id==='string'?t.audio_id:null,
    channel_title:typeof t.channel_title==='string'?t.channel_title:null,
    title:String(t.title||'بدون عنوان'), requested_by:typeof t.requested_by==='string'&&t.requested_by?t.requested_by:null,
    duration_sec:Number.isFinite(Number(t.duration_sec))?Number(t.duration_sec):null, status:String(t.status||''),
  } : null;
  const list=(v:any)=>Array.isArray(v)?v.map(track).filter(Boolean) as Track[]:[];
  return {
    enabled:raw.enabled!==false,
    settings:{mode:String(raw.settings.mode||'site'),queue_cap:Number(raw.settings.queue_cap)||50,
      per_user_limit:Number(raw.settings.per_user_limit)||3,user_cooldown_sec:Number(raw.settings.user_cooldown_sec)||0,
      max_duration_sec:Number(raw.settings.max_duration_sec)||600,skip_votes_needed:Number(raw.settings.skip_votes_needed)||3},
    current:track(raw.current), queue:list(raw.queue), history:list(raw.history),
    volume:Number.isFinite(Number(raw.volume))?Number(raw.volume):80, paused:!!raw.paused,
    skip_votes:Number(raw.skip_votes)||0, player:raw.player&&typeof raw.player==='object'?raw.player:{active:false,kind:''},
  };
}
function TrackInfo({track}:{track:Track}){
  return <div className="min-w-0 flex-1 break-words">
    <strong dir="auto" className="text-[13.5px] font-bold text-[var(--text-primary)]">{track.title}</strong>
    {track.channel_title && <> <bdi className="text-[13px] text-[var(--text-secondary)]">{track.channel_title}</bdi></>}
    <p className="text-xs leading-6 text-[var(--text-muted)]">اضافه‌شده توسط {track.requested_by ? <bdi>{track.requested_by}</bdi> : 'نامشخص'}
    {!!track.duration_sec && track.duration_sec>0 && ' · '+fa(Math.floor(track.duration_sec/60))+' دقیقه و '+fa(track.duration_sec%60)+' ثانیه'}</p></div>
}
const rankChip="w-6 h-6 shrink-0 rounded-lg bg-[var(--accent-soft)] text-[var(--accent-ink)] text-xs font-extrabold flex items-center justify-center";
function Fold({title,icon:Icon,children}:{title:string;icon:React.ComponentType<{size?:number;className?:string}>;children:React.ReactNode}){
  return <details className="glass-panel group px-3.5 py-3">
    <summary className="flex cursor-pointer list-none items-center gap-2 text-[13px] font-bold text-[var(--text-primary)] [&::-webkit-details-marker]:hidden">
      <Icon size={16} className="text-[var(--accent-ink)]"/>{title}
      <ChevronDown size={16} className="ms-auto text-[var(--text-muted)] transition-transform group-open:rotate-180"/>
    </summary>
    <div className="space-y-3 pt-3 text-[13px] leading-7 text-[var(--text-secondary)]">{children}</div>
  </details>;
}

// A silent, local queue to explore ordering without claiming a live player.
// Same anatomy as the real page: toolbar, add card, now-playing, queue.
function DemoQueue(){
  const [items,update]=useState(['آهنگ نمایشی پاتوق','درخواست دوم','درخواست سوم']);
  const [title,change]=useState('');
  const [mode,setMode]=useState<'site'|'off'>('site');
  const [paused,setPaused]=useState(false);
  const current=items[0];
  const queue=items.slice(1);
  const move=(index:number,d:number)=>update(q=>{const next=q.slice();const i=index+1;[next[i],next[i+d]]=[next[i+d],next[i]];return next});
  const remove=(index:number)=>update(q=>q.filter((_,j)=>j!==index));
  return <div className="space-y-5">
    <div className="pb-toolbar">
      <p className="pb-intro">صف آزمایشی است؛ ترتیب درخواست‌ها را تغییر بده یا عنوانی به صف اضافه کن. صدایی پخش نمی‌شود.</p>
      <div className="pb-segmented" role="group" aria-label="حالت پخش">
        {(Object.entries(modes) as Array<['site'|'off',string]>).map(([key,label])=>
          <button key={key} type="button" aria-pressed={mode===key} onClick={()=>setMode(key)}>{label}</button>)}
      </div>
    </div>
    <GlassCard className="space-y-4">
      <div className="pb-card-head">
        <h2><Music2 size={18}/>افزودن درخواست</h2>
        <StatusBadge tone="accent">حالت نمایشی</StatusBadge>
      </div>
      <form className="flex flex-wrap gap-2" onSubmit={e=>{e.preventDefault();if(title.trim()){update(q=>[...q,title.trim()]);change('')}}}>
        <input className="glass-input min-w-0 flex-1 rounded-[14px] px-3.5 py-2.5 text-sm" maxLength={90} aria-label="عنوان درخواست" placeholder="عنوان درخواست" value={title} onChange={e=>change(e.target.value)}/>
        <AmberButton type="submit" disabled={!title.trim()}><Plus size={16}/>افزودن</AmberButton>
      </form>
      <Fold title="درخواست از چت" icon={MessageSquareText}>
        <p>در کانال واقعی، بیننده‌ها با <bdi>!آهنگ نام آهنگ</bdi> درخواست می‌دهند و با <bdi>!صف‌آهنگ</bdi> نوبت‌ها را می‌بینند.</p>
      </Fold>
    </GlassCard>
    <div className="grid items-start gap-5 xl:grid-cols-2">
      <GlassCard className="min-w-0 space-y-4">
        <div className="pb-card-head">
          <h2><Radio size={18}/>در حال پخش</h2>
          <StatusBadge tone={current&&!paused&&mode!=='off'?'success':'muted'}>{!current?'آمادهٔ درخواست':paused?'مکث':mode==='off'?'فقط صف':'صف آزمایشی'}</StatusBadge>
        </div>
        {current
          ? <div className="glass-panel pb-player-hero p-5"><strong dir="auto" className="block break-words text-2xl font-extrabold text-[var(--text-primary)]">{current}</strong>
              <p className="text-xs leading-6 text-[var(--text-muted)]">نفر اول صف؛ در حالت نمایشی صدایی پخش نمی‌شود.</p></div>
          : <div className="glass-panel p-3.5 text-[13px] text-[var(--text-secondary)]">درخواستی در صف نیست؛ از کارت بالا یکی اضافه کن.</div>}
        <div dir="ltr" className="flex items-center gap-3 text-xs tabular-nums text-[var(--text-muted)]">
          <span>00:00</span>
          <div className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-[var(--bg-elevated)]" aria-hidden="true">
            <div className="h-full w-0 rounded-full bg-[var(--accent)]"/>
          </div>
          <span>00:00</span>
        </div>
        <div className="pb-player-controls flex flex-wrap items-center gap-2">
          <AmberButton disabled={!current} onClick={()=>setPaused(p=>!p)}>{paused?<Play size={16}/>:<Pause size={16}/>}{paused?'ادامه':'مکث'}</AmberButton>
          <GlassButton disabled={!current} onClick={()=>remove(0)}><SkipForward size={16}/>آهنگ بعدی</GlassButton>
        </div>
      </GlassCard>
      <GlassCard className="min-w-0 space-y-4">
        <div className="pb-card-head">
          <h2><ListMusic size={18}/>نوبت‌های بعدی</h2>
          <StatusBadge tone="accent">{fa(queue.length)}</StatusBadge>
        </div>
        <p className="pb-card-sub">{queue.length?'پس از پایان آهنگ، نفر اول این فهرست خودکار پخش می‌شود.':'درخواست دیگری در صف نیست.'}</p>
        {!!queue.length && <ol className="space-y-2.5">{queue.map((item,i)=><li key={i} className="glass-panel flex items-center gap-3 p-3.5">
          <span className={rankChip}>{fa(i+1)}</span>
          <span className="min-w-0 flex-1 break-words text-[13.5px] font-bold text-[var(--text-primary)]">{item}</span>
          <div className="flex gap-1">
            <button type="button" className="pb-icon-btn disabled:opacity-30" aria-label={'جلو بردن '+item} disabled={!i} onClick={()=>move(i,-1)}><ArrowUp size={17}/></button>
            <button type="button" className="pb-icon-btn disabled:opacity-30" aria-label={'عقب بردن '+item} disabled={i===queue.length-1} onClick={()=>move(i,1)}><ArrowDown size={17}/></button>
            <button type="button" className="pb-icon-btn" data-tone="danger" aria-label={'حذف '+item} onClick={()=>remove(i+1)}><Trash2 size={17}/></button>
          </div>
        </li>)}</ol>}
        <Fold title="تاریخچهٔ پخش" icon={History}>
          <p>در حالت نمایشی تاریخچه‌ای ثبت نمی‌شود؛ در کانال واقعی آهنگ‌های پخش‌شده و ردشده اینجا می‌آیند.</p>
        </Fold>
      </GlassCard>
    </div>
  </div>;
}

export function SongsPage(){
  const {session,showToast}=usePatogh();
  const [board,set]=useState<Board>();
  const [query,search]=useState('');
  const [results,setResults]=useState<Array<{audio_id:string;title:string;channel_title:string;duration_sec:number}>>([]);
  const [searching,setSearching]=useState(false);
  const [error,fail]=useState('');
  const [busy,wait]=useState(false);
  const [playerId]=useState(sharedPlayerId);
  const [claimed,claim]=useState(false);
  const [message,status]=useState('');
  const [time,clock]=useState(0);
  const [duration,length]=useState(0);
  const audio=useRef<HTMLAudioElement>(null);
  const channel=session.channel;
  const currentId=board?.current?.id;
  const audioId=board?.current?.audio_id;
  const source=claimed && audioId && board?.settings.mode!=='off' ? 'https://api.audius.co/v1/tracks/'+encodeURIComponent(audioId)+'/stream?app_name=Patogh' : undefined;
  const play=()=>{
    const el=audio.current;
    if(!el?.getAttribute('src'))return;
    void el.play().catch(e=>{
      if(e.name!=='AbortError')status(e.name==='NotAllowedError'?'برای اجازهٔ مرورگر، شروع پخش را بزنید.':'بارگیری صدا انجام نشد. اتصال یا دسترسی به قطعه را بررسی کنید.');
    });
  };
  useEffect(()=>{clock(0);length(0);status('')},[currentId,source]);
  useEffect(()=>{
    if(!source || board?.paused)audio.current?.pause();
    else play();
  },[source,board?.paused,currentId]);
  useEffect(()=>{if(audio.current)audio.current.volume=(board?.volume??80)/100},[board?.volume,source,currentId]);
  useEffect(()=>{
    if(session.isDemo)return;
    const release=()=>fetch('/api/songs/player/release',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({channel,player_id:playerId}),keepalive:true}).catch(()=>{});
    window.addEventListener('pagehide',release);
    return ()=>{window.removeEventListener('pagehide',release);void release()};
  },[channel,playerId,session.isDemo]);
  const [revision,reload]=useState(0);
  const seq=useRef(0);
  const expiry=useRef(0);
  useEffect(()=>()=>window.clearTimeout(expiry.current),[]);
  useEffect(()=>{
    if(session.isDemo)return;
    let pending=false;
    async function read(){
      if(pending)return;
      pending=true;
      const id=++seq.current;
      const r=await requestApi<{view:Board;claimed:boolean}>('/api/songs/player/claim',{method:'POST',body:JSON.stringify({channel,player_id:playerId})});
      pending=false;
      if(id!==seq.current)return;
      const view=normalizeBoard(r.data?.view); if(!r.ok || !view){claim(false);return fail(r.error||'دریافت صف انجام نشد.')}
      window.clearTimeout(expiry.current);
      if(r.data.claimed)expiry.current=window.setTimeout(()=>{audio.current?.pause();claim(false);fail('ارتباط پخش‌کننده قطع شد.')},13500);
      claim(r.data.claimed);set(view);fail('');
    }
    void read();
    const timer=setInterval(()=>{void read()},3500);
    return ()=>{clearInterval(timer);seq.current++};
  },[channel,playerId,revision,session.isDemo]);
  async function write(path:string,body:unknown){
    if(busy)return false;
    wait(true);
    const r=await requestApi<{url?:string;view?:Board}>('/api/songs'+path,{method:path==='/settings'?'PUT':'POST',body:JSON.stringify(body)});
    wait(false);
    if(!r.ok || !r.data){showToast(r.error||'درخواست ثبت نشد.','error');return false}
    const view=normalizeBoard(r.data.view); if(view){seq.current++;set(view);}
    return true;
  }
  async function find(){
    if(searching||!query.trim())return;
    setSearching(true);setResults([]);
    const r=await requestApi<{items:typeof results}>('/api/songs/search',{method:'POST',body:JSON.stringify({query})});
    setSearching(false);
    if(!r.ok||!r.data?.items?.length){showToast(r.error||'نتیجهٔ مطمئنی پیدا نشد؛ نام خواننده را هم بنویسید.','error');return}
    setResults(r.data.items.slice(0,8));
  }
  if(session.isDemo){ return <DemoQueue/>; }
  if(!board)return <SurfaceState kind={error?'error':'loading'} title={error||'در حال دریافت صف آهنگ…'} onAction={error?()=>reload(n=>n+1):undefined}/>;
  if(!board.enabled)return <SurfaceState title="صف آهنگ برای این کانال غیرفعال است."/>;
  const {settings,current,queue,paused}=board;
  const site=settings.mode!=='off';
  const stamp=(n:number)=>[Math.floor(n/60),Math.floor(n%60)].map(x=>String(x).padStart(2,'0')).join(':');
  const move=(index:number,d:number)=>{
    const ids=queue.map(s=>s.id);
    [ids[index],ids[index+d]]=[ids[index+d],ids[index]];
    void write('/reorder',{ids});
  };
  const statusText=error?'وضعیت پخش نامشخص است':!current?'آمادهٔ درخواست':paused?'مکث':settings.mode==='off'?'پخش خاموش است':!claimed?'پخش در تب دیگری فعال است':!audioId?'درخواست قدیمی':message || 'پخش صوتی در سایت';
  return <div className="space-y-5">
    {error && <SurfaceState kind="error" title={error} onAction={()=>reload(n=>n+1)}/>}
    <div className="pb-toolbar">
      <p className="pb-intro">درخواست‌های چت اینجا صف می‌شوند؛ ترتیب، مکث و بلندی صدا از همین صفحه است.</p>
      <SegmentedTabs layoutId="songs-mode" ariaLabel="حالت پخش" value={site?'site':'off'}
        onChange={key=>{if(!busy)void write('/settings',{mode:key})}}
        items={Object.entries(modes).map(([id,label])=>({id,label}))}/>
    </div>
    <GlassCard className="space-y-4">
      <div className="pb-card-head">
        <h2><Music2 size={18}/>درخواست آهنگ</h2>
        <StatusBadge tone="accent">{fa(queue.length)} در صف</StatusBadge>
      </div>
      <form className="flex flex-wrap gap-2" onSubmit={e=>{e.preventDefault();void find()}}>
        <input className="glass-input min-w-0 flex-1 rounded-[14px] px-3.5 py-2.5 text-sm" aria-label="نام آهنگ یا نام خواننده" placeholder="نام آهنگ یا نام خواننده" dir="auto" maxLength={150} required value={query} onChange={e=>{search(e.target.value);setResults([])}}/>
        <AmberButton disabled={searching||!query.trim()} type="submit"><Search size={16}/>{searching?'در حال جست‌وجو…':'جست‌وجو'}</AmberButton>
        <GlassButton disabled={busy||!query.trim()} onClick={async()=>{if(await write('',{query})){search('');setResults([])}}}>افزودن اولین نتیجهٔ درست</GlassButton>
      </form>
      {!!results.length && <div className="space-y-2.5" aria-label="نتیجه‌های جست‌وجو">
        <p className="pb-card-sub">نتیجه‌ها از مرتبط‌ترین چیده شده‌اند؛ همان نسخه‌ای را که می‌خواهید به صف اضافه کنید تا آهنگ اشتباه نیاید.</p>
        {results.map(item=><div key={item.audio_id} className="glass-panel flex flex-wrap items-center gap-3 p-3.5">
          <div className="min-w-0 flex-1 basis-48">
            <strong dir="auto" className="block truncate text-[13.5px] font-bold text-[var(--text-primary)]">{item.title}</strong>
            <span className="text-xs leading-6 text-[var(--text-muted)]"><bdi>{item.channel_title}</bdi>
              {!!item.duration_sec && ' · '+fa(Math.floor(item.duration_sec/60))+':'+String(item.duration_sec%60).padStart(2,'0')}</span>
          </div>
          <AmberButton disabled={busy} className="min-h-[34px] px-3 py-1 text-xs"
            onClick={async()=>{if(await write('',{audio_id:item.audio_id})){setResults([]);search('')}}}>
            <Plus size={15}/> افزودن همین نسخه</AmberButton>
        </div>)}
      </div>}
      <Fold title="درخواست از چت و محدودیت زمان" icon={MessageSquareText}>
        <p>در چت بنویسید <bdi>!آهنگ نام آهنگ</bdi> یا نام خواننده را پس از فرمان بگذارید. اولین نسخهٔ مرتبط و قابل پخش تا {fa(settings.max_duration_sec/60)} دقیقه وارد صف می‌شود. برای دیدن نوبت‌ها <bdi>!صف‌آهنگ</bdi> را بفرستید.</p>
      </Fold>
    </GlassCard>
    <div className="grid items-start gap-5 xl:grid-cols-2">
      <GlassCard className="min-w-0 space-y-4">
        <div className="pb-card-head">
          <h2><Radio size={18}/>در حال پخش</h2>
          <StatusBadge tone={error?'danger':current&&!paused&&site&&claimed?'success':'muted'}>{statusText}</StatusBadge>
        </div>
        {current
          ? <div className="glass-panel pb-player-hero p-5">
              <strong dir="auto" className="block break-words text-2xl font-extrabold leading-8 text-[var(--text-primary)]">{current.title}</strong>
              {current.channel_title && <bdi className="text-[13px] text-[var(--text-secondary)]">{current.channel_title}</bdi>}
              <p className="text-xs leading-6 text-[var(--text-muted)]">اضافه‌شده توسط {current.requested_by ? <bdi>{current.requested_by}</bdi> : 'نامشخص'}
              {!!current.duration_sec && current.duration_sec>0 && ' · '+fa(Math.floor(current.duration_sec/60))+' دقیقه و '+fa(current.duration_sec%60)+' ثانیه'}</p>
            </div>
          : <div className="glass-panel p-3.5 text-[13px] text-[var(--text-secondary)]">آهنگی در حال پخش نیست؛ اولین درخواست صف خودکار شروع می‌شود.</div>}
        <audio ref={audio} key={currentId} src={source} preload="metadata"
          onPlaying={()=>status('در حال پخش')} onWaiting={()=>status('در حال دریافت صدا…')}
          onTimeUpdate={e=>clock(e.currentTarget.currentTime)}
          onLoadedMetadata={e=>length(Number.isFinite(e.currentTarget.duration)?e.currentTarget.duration:0)}
          onError={()=>{if(source)status('صدا دریافت نشد. دوباره تلاش کنید یا آهنگ بعدی را بزنید.')}}
          onEnded={async()=>{
            const r=await requestApi<{view:Board}>('/api/songs/player/ended',{method:'POST',body:JSON.stringify({channel,player_id:playerId,song_id:currentId})});
            const view=normalizeBoard(r.data?.view); if(r.ok && view)set(view);
            else fail(r.error||'پایان آهنگ ثبت نشد.');
          }}/>
        {site && current && !audioId && <GlassButton disabled={busy} onClick={()=>write('/'+current.id+'/audio',{})}>یافتن نسخهٔ صوتی با همین نام</GlassButton>}
        {source && <div className="space-y-3">
          <div dir="ltr" className="flex items-center gap-3 text-xs tabular-nums text-[var(--text-muted)]">
            <span>{stamp(time)}</span>
            <input className="min-w-0 flex-1 accent-[var(--accent)]" aria-label="زمان پخش" type="range" min={0} max={duration||1} step={0.1} value={Math.min(time,duration)} disabled={!duration} onChange={e=>{if(audio.current)audio.current.currentTime=+e.target.value}}/>
            <span>{stamp(duration)}</span>
          </div>
          {!paused && <div className="flex flex-wrap gap-2">
            <GlassButton onClick={()=>{if(audio.current?.error)audio.current.load(); play()}}><Play size={16}/>شروع پخش</GlassButton>
            <GlassButton onClick={()=>{if(audio.current)audio.current.currentTime=0}}><RotateCcw size={16}/>از ابتدا</GlassButton>
          </div>}
          <p className="pb-card-sub">برای ادامهٔ پخش، این صفحه را باز نگه دارید. پخش صوتی در همین سایت انجام می‌شود.</p>
        </div>}
        {current && <div className="pb-player-controls flex flex-wrap items-center gap-2">
          <AmberButton disabled={busy} onClick={()=>write('/control',{action:paused?'resume':'pause'})}>{paused?<Play size={16}/>:<Pause size={16}/>}{paused?'ادامه':'مکث'}</AmberButton>
          <GlassButton disabled={busy} onClick={()=>write('/control',{action:'skip'})}><SkipForward size={16}/>آهنگ بعدی</GlassButton>
          <StatusBadge>رأی رد {fa(board.skip_votes)} از {fa(settings.skip_votes_needed)}</StatusBadge>
        </div>}
        <label className="glass-panel flex items-center gap-3 p-3.5 text-[13px] font-semibold text-[var(--text-secondary)]">
          <Volume2 size={17} className="shrink-0 text-[var(--accent-ink)]"/>صدا
          <input aria-label="بلندی صدا" className="min-w-0 flex-1 accent-[var(--accent)]" type="range" min="0" max="100" key={board.volume} defaultValue={board.volume} disabled={busy} onPointerUp={e=>write('/control',{action:'volume',value:+e.currentTarget.value})} onKeyUp={e=>write('/control',{action:'volume',value:+e.currentTarget.value})}/>
          <span className="tabular-nums">{fa(board.volume)}٪</span>
        </label>
        <Fold title="تنظیمات درخواست" icon={SlidersHorizontal}>
          <form className="space-y-3" key={JSON.stringify(settings)} onSubmit={e=>{e.preventDefault();void write('/settings',{...Object.fromEntries(new FormData(e.currentTarget)),mode:site?'site':'off'})}}>
            <div className="grid gap-3 sm:grid-cols-2">
            {([['max_duration_sec','حداکثر زمان به ثانیه',60,3600],['queue_cap','ظرفیت صف',1,200],['per_user_limit','سهم هر بیننده',1,20],['user_cooldown_sec','فاصلهٔ درخواست‌ها به ثانیه',0,600],['skip_votes_needed','رأی لازم برای رد',1,50]] as const).map(([name,label,min,max])=>
              <label key={name} className="space-y-1.5 text-xs font-semibold text-[var(--text-secondary)]">{label}
                <input className="glass-input w-full rounded-[14px] px-3 py-2.5 text-sm" type="number" required name={name} min={min} max={max} defaultValue={settings[name]}/></label>)}
            </div>
            <GlassButton type="submit" disabled={busy}>ذخیره تنظیمات صف</GlassButton>
          </form>
        </Fold>
      </GlassCard>
      <GlassCard className="min-w-0 space-y-4">
        <div className="pb-card-head">
          <h2><ListMusic size={18}/>نوبت‌های بعدی</h2>
          <StatusBadge tone="accent">{fa(queue.length)}</StatusBadge>
        </div>
        <p className="pb-card-sub">{queue.length?'پس از پایان آهنگ، نفر اول این فهرست خودکار پخش می‌شود.':'درخواست دیگری در صف نیست.'}</p>
        {!!queue.length && <div className="space-y-2.5">
          {queue.map((track,i)=><div key={track.id} className="glass-panel flex items-center gap-3 p-3.5">
            <span className={rankChip}>{fa(i+1)}</span><TrackInfo track={track}/>
            <div className="flex gap-1">
              <button type="button" className="pb-icon-btn disabled:opacity-30" aria-label="جلو بردن" disabled={busy||i===0} onClick={()=>move(i,-1)}><ArrowUp size={17}/></button>
              <button type="button" className="pb-icon-btn disabled:opacity-30" aria-label="عقب بردن" disabled={busy||i===queue.length-1} onClick={()=>move(i,1)}><ArrowDown size={17}/></button>
              <button type="button" className="pb-icon-btn" data-tone="danger" aria-label="حذف از صف" disabled={busy} onClick={()=>write('/'+track.id+'/remove',{})}><Trash2 size={17}/></button>
            </div></div>)}
        </div>}
        <Fold title="تاریخچهٔ پخش" icon={History}>
          {board.history.length
            ? <div className="space-y-2.5">{board.history.map(s=><div key={s.id} className="glass-panel flex flex-wrap items-center gap-3 p-3.5">
                <TrackInfo track={s}/>
                <StatusBadge tone={s.status==='skipped'?'muted':'success'}>{s.status==='skipped'?'رد شده':'پایان یافته'}</StatusBadge>
              </div>)}</div>
            : <p>هنوز آهنگی پخش نشده است.</p>}
        </Fold>
      </GlassCard>
    </div>
  </div>
}

export default SongsPage;
