import React,{useEffect,useRef,useState} from 'react';
import {Music2,ArrowUp,ArrowDown,Trash2,Radio} from 'lucide-react';
import {usePatogh} from '../context/PatoghContext';
import {requestApi} from '../api/client';
import {AmberButton,GlassButton,GlassCard} from '../components/ui/GlassPrimitives';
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
  return <div className="min-w-0 flex-1 break-words"><strong dir="auto">{track.title}</strong>{track.channel_title && <> <bdi>{track.channel_title}</bdi></>}
    <p className="text-xs text-[var(--text-secondary)]">اضافه‌شده توسط {track.requested_by ? <bdi>{track.requested_by}</bdi> : 'نامشخص'}
    {!!track.duration_sec && track.duration_sec>0 && ' · '+fa(Math.floor(track.duration_sec/60))+' دقیقه و '+fa(track.duration_sec%60)+' ثانیه'}</p></div>
}

export function SongsPage(){
  const {session,showToast}=usePatogh();
  const [board,set]=useState<Board|undefined>(()=>session.isDemo?{enabled:true,settings:{mode:'site',queue_cap:50,per_user_limit:3,user_cooldown_sec:0,max_duration_sec:600,skip_votes_needed:3},current:{id:1,audio_id:null,channel_title:'خوانندهٔ نمایشی',title:'آهنگ نمایشی پاتوق',requested_by:'pb_demo_01',duration_sec:214,status:'playing'},queue:[{id:2,audio_id:null,channel_title:'خوانندهٔ نمایشی',title:'قطعهٔ دوم نمایشی',requested_by:'pb_demo_02',duration_sec:187,status:'queued'},{id:3,audio_id:null,channel_title:'خوانندهٔ نمایشی',title:'قطعهٔ سوم نمایشی',requested_by:'pb_demo_03',duration_sec:201,status:'queued'}],history:[{id:4,audio_id:null,channel_title:'خوانندهٔ نمایشی',title:'قطعهٔ پخش‌شدهٔ نمایشی',requested_by:'pb_demo_04',duration_sec:176,status:'played'}],volume:80,paused:false,skip_votes:1,player:{active:true,kind:'demo'}}:undefined);
  const [query,search]=useState('');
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
  async function write(path:string,body:any){
    if(session.isDemo){ // preview: full page, local fictional queue only
      set((b)=>{ if(!b)return b; const next={...b,settings:{...b.settings},queue:[...b.queue],history:[...b.history]};
        if(path===''&&body?.query)next.queue.push({id:Date.now(),audio_id:null,channel_title:'درخواست نمایشی',title:String(body.query),requested_by:'pb_demo_01',duration_sec:180,status:'queued'});
        else if(path==='/settings')next.settings={...next.settings,...Object.fromEntries(Object.entries(body).map(([k,v])=>[k,k==='mode'?v:Number(v)]))};
        else if(path==='/reorder')next.queue=body.ids.map((id:number)=>next.queue.find(t=>t.id===id)).filter(Boolean);
        else if(path.endsWith('/remove'))next.queue=next.queue.filter(t=>t.id!==Number(path.split('/')[1]));
        else if(path==='/control'&&body.action==='pause')next.paused=true;
        else if(path==='/control'&&body.action==='resume')next.paused=false;
        else if(path==='/control'&&body.action==='volume')next.volume=Number(body.value);
        else if(path==='/control'&&body.action==='skip'){if(next.current)next.history=[next.current,...next.history];next.current=next.queue.shift()||null;next.paused=false;}
        return next; });
      return true;
    }
    if(busy)return false;
    wait(true);
    const r=await requestApi<{url?:string;view?:Board}>('/api/songs'+path,{method:path==='/settings'?'PUT':'POST',body:JSON.stringify(body)});
    wait(false);
    if(!r.ok || !r.data){showToast(r.error||'درخواست ثبت نشد.','error');return false}
    const view=normalizeBoard(r.data.view); if(view){seq.current++;set(view);}
    return true;
  }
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
  return <div className="studio-music space-y-4 text-sm leading-7">{session.isDemo&&<p className="glass-panel rounded-xl p-3">حالت پیش‌نمایش: صف و کنترل‌ها با دادهٔ نمایشی بازند و چیزی پخش یا ثبت نمی‌شود.</p>}
    {error && <SurfaceState kind="error" title={error} onAction={()=>reload(n=>n+1)}/>}
    <GlassCard className="music-search space-y-4">
      <h2 className="flex items-center gap-2 font-bold"><span className="music-icon"><Music2 size={20}/></span> درخواست آهنگ</h2>
      <details><summary>درخواست از چت و محدودیت زمان</summary><p>در چت بنویسید <bdi>!آهنگ نام آهنگ</bdi> یا نام خواننده را پس از فرمان بگذارید. اولین نسخهٔ قابل پخش در Audius تا {fa(settings.max_duration_sec/60)} دقیقه وارد صف می‌شود. برای دیدن نوبت‌ها <bdi>!صف‌آهنگ</bdi> را بفرستید.</p></details>
      <form className="flex flex-wrap gap-2" onSubmit={async e=>{e.preventDefault();if(await write('',{query}))search('')}}>
        <input className="glass-input min-w-0 flex-1 rounded-xl p-3" aria-label="نام آهنگ یا نام خواننده" placeholder="نام آهنگ یا نام خواننده" dir="auto" maxLength={150} required value={query} onChange={e=>search(e.target.value)}/>
        <AmberButton disabled={busy||!query.trim()} type="submit">{busy?'در حال بررسی…':'افزودن به صف'}</AmberButton>
      </form>
    </GlassCard>
    <div className="grid xl:grid-cols-2 gap-4 items-start">
      <GlassCard className="space-y-4 min-w-0">
        <div className="flex items-center gap-2 text-[var(--accent-ink)]"><Radio size={18}/>
          {error?'وضعیت پخش نامشخص است':!current?'آمادهٔ درخواست':paused?'مکث':settings.mode==='off'?'پخش خاموش است':!claimed?'پخش در تب دیگری فعال است':!audioId?'درخواست قدیمی':message || 'پخش صوتی در سایت'}</div>
        {current && <TrackInfo track={current}/>}
        <div className="flex flex-wrap gap-2">{Object.entries(modes).map(([key,label])=>
          <button key={key} disabled={busy} aria-pressed={site?key==='site':key==='off'} className="glass-btn rounded-xl px-3 py-2 aria-pressed:bg-[var(--accent-soft)] aria-pressed:text-[var(--accent-ink)]" onClick={()=>write('/settings',{mode:key})}>{label}</button>)}</div>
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
        {site && current && !audioId && <GlassButton disabled={busy} onClick={()=>write('/'+current.id+'/audio',{})}>یافتن نسخهٔ صوتی با همین نام در Audius</GlassButton>}
        {source && <div className="space-y-3">
          <div dir="ltr" className="flex gap-3 items-center tabular-nums">
            <span>{stamp(time)}</span>
            <input className="min-w-0 flex-1 accent-[#f5b544]" aria-label="زمان پخش" type="range" min={0} max={duration||1} step={0.1} value={Math.min(time,duration)} disabled={!duration} onChange={e=>{if(audio.current)audio.current.currentTime=+e.target.value}}/>
            <span>{stamp(duration)}</span>
          </div>
          {!paused && <div className="flex flex-wrap gap-2">
            <GlassButton onClick={()=>{if(audio.current?.error)audio.current.load(); play()}}>شروع پخش</GlassButton>
            <GlassButton onClick={()=>{if(audio.current)audio.current.currentTime=0}}>از ابتدا</GlassButton>
          </div>}
          <p className="text-xs">برای ادامهٔ پخش، این صفحه را باز نگه دارید. منبع صدا Audius است.</p>
        </div>}
        {current && <div className="flex flex-wrap items-center gap-3">
          <AmberButton disabled={busy} onClick={()=>write('/control',{action:paused?'resume':'pause'})}>{paused?'ادامه':'مکث'}</AmberButton>
          <GlassButton disabled={busy} onClick={()=>write('/control',{action:'skip'})}>آهنگ بعدی</GlassButton>
          <span>رأی رد {fa(board.skip_votes)} از {fa(settings.skip_votes_needed)}</span>
        </div>}
        <label className="flex gap-3">صدا {fa(board.volume)}٪
          <input aria-label="بلندی صدا" type="range" min="0" max="100" key={board.volume} defaultValue={board.volume} disabled={busy} onPointerUp={e=>write('/control',{action:'volume',value:+e.currentTarget.value})} onKeyUp={e=>write('/control',{action:'volume',value:+e.currentTarget.value})}/></label>
        <details><summary>تنظیمات درخواست</summary>
          <form className="space-y-3 py-3" key={JSON.stringify(settings)} onSubmit={e=>{e.preventDefault();void write('/settings',{...Object.fromEntries(new FormData(e.currentTarget)),mode:site?'site':'off'})}}>
            {([['max_duration_sec','حداکثر زمان به ثانیه',60,3600],['queue_cap','ظرفیت صف',1,200],['per_user_limit','سهم هر بیننده',1,20],['user_cooldown_sec','فاصلهٔ درخواست‌ها به ثانیه',0,600],['skip_votes_needed','رأی لازم برای رد',1,50]] as const).map(([name,label,min,max])=>
              <label key={name} className="flex justify-between gap-2">{label}<input className="glass-input rounded-xl px-2 w-24" type="number" required name={name} min={min} max={max} defaultValue={settings[name]}/></label>)}
            <GlassButton type="submit" disabled={busy}>ذخیره تنظیمات صف</GlassButton>
          </form>
        </details>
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
