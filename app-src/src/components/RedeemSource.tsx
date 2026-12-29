import { SurfaceState } from '../components/ui/SurfaceState';
import React from 'react';
import { Copy,MonitorPlay,RefreshCw,ShieldCheck,FlaskConical } from 'lucide-react';
import { requestApi } from '../api/client';
import { usePatogh } from '../context/PatoghContext';
import { AmberButton,GlassButton,GlassCard,StatusBadge } from './ui/GlassPrimitives';
import { PrivateInput } from './PrivateInput';

type Summary = {username:string;title:string;total:number;rejected:number};
type PrivateLink = {channel:string;url:string};
export function RedeemSource({reward, tier}:{reward?:string;tier?:string}) {
  const {session,showToast} = usePatogh();
  const [link,setLink] = React.useState<PrivateLink|null>(null);
  const [rows,setRows] = React.useState<Summary[]>();
  const [error,setError] = React.useState('');
  const [sourceError,setSourceError] = React.useState('');
  const [busy,setBusy] = React.useState(false);
  const [testing,setTesting] = React.useState(false);
  const [query,filter] = React.useState('');
  const requestId=React.useRef(0);
  const sourceLock=React.useRef(false);
  const gif = tier !== undefined;
  const owner=session.authenticated&&!session.isDemo&&session.role==='streamer';
  // Never retain a private token across an account/role or channel switch.
  React.useEffect(()=>{
    requestId.current++;
    sourceLock.current=false;
    setLink(null);setBusy(false);setTesting(false);setSourceError('');
    return ()=>{requestId.current++};
  },[session.channel,session.role,session.isDemo,session.authenticated]);
  React.useEffect(()=>{
    setRows(undefined);setError('');filter('');
    if (session.isDemo || gif || !session.authenticated) return;
    let stopped = false;
    async function load() {
      const res = await requestApi<{items:Summary[]}>('/api/channel-points/summary',{cache:'no-store'});
      if(stopped) return;
      if(res.ok && res.data) {setRows(res.data.items);setError('')}
      else setError(res.error || 'دریافت ریدیم‌ها انجام نشد.');
    }
    void load();
    const tick = setInterval(()=>{if(!document.hidden) void load()},15000);
    return ()=>{stopped=true;clearInterval(tick)};
  },[gif,session.isDemo,session.authenticated,session.channel]);
  async function copy(rotate=false) {
    if(!owner||busy||sourceLock.current)return;
    if(rotate && !confirm('لینک قبلی مخصوص ریدیم و گیف دونیت قطع می‌شود. ادامه می‌دهید؟')) return;
    const id=requestId.current;
    sourceLock.current=true;
    const channel=session.channel;
    setBusy(true);setSourceError('');
    const res = await requestApi<{url:string}>('/api/channel-points/source',{method:'POST',body:JSON.stringify({rotate})});
    if(id!==requestId.current)return;
    if(!res.ok || !res.data?.url || !/^\/redeem-overlay\.html#r\.[A-Za-z0-9_-]{43}$/.test(res.data.url)){
      const message=res.error||'دریافت لینک انجام نشد. دوباره تلاش کنید.';
      setSourceError(message);setBusy(false);sourceLock.current=false;showToast(message,'error');return;
    }
    const url = location.origin+res.data.url;
    // Keep the masked copy visible even when clipboard succeeds. The existing token is reused.
    setLink({channel,url});
    try {
      await navigator.clipboard.writeText(url);
      if(id===requestId.current)showToast('لینک خصوصی OBS کپی شد.','success');
    }catch{
      if(id===requestId.current)showToast('کپی خودکار انجام نشد؛ لینک را از کادر امن زیر کپی کنید.','error');
    }finally{
      if(id===requestId.current){setBusy(false);sourceLock.current=false;}
    }
  }
  async function test() {
    if(session.isDemo||!session.authenticated||testing||!(reward||tier))return;
    const id=requestId.current;
    setTesting(true);
    const path = gif ? '/api/donation-gif/rules/'+encodeURIComponent(tier!)+'/test' : '/api/channel-points/rewards/'+encodeURIComponent(reward! )+'/actions/test';
    const res = await requestApi<{ok:boolean;run?:{status:string}}>(path,{method:'POST',body:'{}'});
    if(id!==requestId.current)return;
    setTesting(false);
    if(res.data?.run?.status==='skipped_paused') return showToast('ربات متوقف است. آزمون پخش نشد.','error');
    if(res.ok && res.data?.run?.status==='queued') showToast('آزمون به صف پخش فرستاده شد. خروجی را در OBS ببینید.','info');
    else showToast(res.error || 'آزمون ارسال نشد.','error');
  }
  const visibleLink=owner&&link?.channel===session.channel?link.url:'';
  return <GlassCard className="redeem-source-card" padding="px-3 py-2.5 sm:px-4">
    <div className="redeem-source-head">
      <span className="redeem-source-icon" aria-hidden="true"><MonitorPlay size={19}/></span>
      <div className="redeem-source-title">
        <div className="redeem-source-heading"><h2>لینک پخش در OBS</h2><StatusBadge tone={owner?'success':'muted'}>{owner?'خصوصی':session.isDemo?'نمایشی':'فقط صاحب کانال'}</StatusBadge></div>
        {session.isDemo?<p>در حالت نمایشی هیچ لینکی ساخته نمی‌شود.</p>:
          !owner?<p>دریافت لینک خصوصی OBS فقط برای صاحب کانال است.</p>:
          <p>منبع مشترک چنل‌پوینت و گیف دونیت</p>}
      </div>
      <div className="redeem-source-actions">
        <AmberButton disabled={!owner||busy} aria-busy={busy} onClick={()=>copy()}><Copy size={15}/>کپی لینک OBS</AmberButton>
        {(reward||tier)&&<GlassButton disabled={session.isDemo||!session.authenticated||testing} aria-busy={testing} onClick={test}><FlaskConical size={15}/>پخش آزمایشی نسخهٔ ذخیره‌شده</GlassButton>}
      </div>
    </div>
    {sourceError&&<p role="alert" className="redeem-source-error">{sourceError}</p>}
    {visibleLink&&<div className="redeem-source-link"><label htmlFor="redeem-private-link">لینک خصوصی آماده است</label><PrivateInput id="redeem-private-link" dir="ltr" readOnly className="glass-input w-full" value={visibleLink}/></div>}
    {(owner||(!gif&&!session.isDemo&&session.authenticated))&&<div className="redeem-source-tools">
      {owner&&<details className="redeem-source-advanced"><summary>راهنما و مدیریت لینک</summary>
        <p className="redeem-source-help"><ShieldCheck size={15}/>در OBS به Sources ← Browser برو و لینک کپی‌شده را در URL قرار بده. این لینک محرمانه است و برای همهٔ ریدیم‌ها و گیف دونیت‌ها مشترک است.</p>
        <p className="redeem-source-help">تعویض لینک منبع قبلی را قطع می‌کند.</p>
        <GlassButton disabled={busy} onClick={()=>copy(true)}><RefreshCw size={15}/>تعویض لینک خصوصی</GlassButton>
      </details>}
      {!gif&&!session.isDemo&&session.authenticated&&<details className="redeem-source-summary"><summary>ریز ریدیم‌ها به تفکیک بیننده و جایزه</summary>
      <input className="glass-input rounded-xl p-2 my-3" placeholder="جست‌وجوی بیننده یا جایزه" value={query} onChange={e=>filter(e.target.value)}/>
      {error ? <p role="alert">{error}</p> : !rows ? <SurfaceState compact kind="loading" title="در حال دریافت…"/> : !rows.length ? 'هنوز ریدیمی ثبت نشده' :
      <div className="max-h-64 overflow-auto">{rows.filter(r=>(r.username+' '+r.title).toLowerCase().includes(query.toLowerCase())).map((r,i)=><div key={i} className="flex flex-wrap justify-between gap-2 border-b border-white/10 py-2"><bdi>{r.username}</bdi><span>{r.title}</span><strong>{r.total.toLocaleString('fa')} بار · {r.rejected.toLocaleString('fa')} رد شده</strong></div>)}</div>}
      </details>}
    </div>}
  </GlassCard>
}
