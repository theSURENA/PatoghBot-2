import { SurfaceState } from '../components/ui/SurfaceState';
import React from 'react';
import { requestApi } from '../api/client';
import { usePatogh } from '../context/PatoghContext';
import { GlassButton, GlassCard } from './ui/GlassPrimitives';
import { PrivateInput } from './PrivateInput';

type Summary = {username:string;title:string;total:number;rejected:number};
export function RedeemSource({reward, tier}:{reward?:string;tier?:string}) {
  const {session,showToast} = usePatogh();
  const [link,setLink] = React.useState('');
  const [rows,setRows] = React.useState<Summary[]>();
  const [error,setError] = React.useState('');
  const [query,filter] = React.useState('');
  const gif = tier !== undefined;
  React.useEffect(()=>{
    if (session.isDemo || gif) return;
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
  },[gif,session.isDemo,session.channel]);
  if(session.isDemo) return null;
  async function copy(rotate=false) {
    if(rotate && !confirm('لینک قبلی مخصوص ریدیم و گیف دونیت قطع می‌شود. ادامه می‌دهید؟')) return;
    const res = await requestApi<{url:string}>('/api/channel-points/source',{method:'POST',body:JSON.stringify({rotate})});
    if(!res.ok || !res.data?.url) return showToast(res.error || 'ساخت لینک انجام نشد.','error');
    const url = location.origin+res.data.url;
    try {await navigator.clipboard.writeText(url);setLink('');showToast('لینک خصوصی کپی شد.','success')}
    catch {setLink(url);showToast('کپی خودکار انجام نشد. لینک را دستی کپی کنید.','error')}
  }
  async function test() {
    const path = gif ? '/api/donation-gif/rules/'+tier+'/test' : '/api/channel-points/rewards/'+encodeURIComponent(reward! )+'/actions/test';
    const res = await requestApi<{ok:boolean;run?:{status:string}}>(path,{method:'POST',body:'{}'});
    if(res.data?.run?.status==='skipped_paused') return showToast('ربات متوقف است. آزمون پخش نشد.','error');
    if(res.ok && res.data?.run?.status==='queued') showToast('آزمون به صف پخش فرستاده شد. خروجی را در OBS ببینید.','info');
    else showToast(res.error || 'آزمون ارسال نشد.','error');
  }
  return <GlassCard className="space-y-3 leading-7 text-sm">
    <h2>پخش ریدیم و گیف دونیت روی استریم</h2>
    <p>این لینک خصوصی را یک بار در OBS در Sources ← Browser بگذارید. منبع را روشن نگه دارید و صدای آن را در میکسر باز کنید. برای تصویر، گیف، ویدیو و صدا، فایل را از دستگاه انتخاب کنید یا لینک مستقیم HTTPS بدهید. متن و فایل‌ها به ترتیب زنجیره پخش می‌شوند.</p>
    <div className="flex flex-wrap gap-2">
      {session.role==='streamer' && <><GlassButton onClick={()=>copy()}>کپی لینک OBS</GlassButton><GlassButton onClick={()=>copy(true)}>تعویض لینک خصوصی</GlassButton></>}
      {(reward || tier) && <GlassButton onClick={test}>پخش آزمایشی نسخهٔ ذخیره‌شده</GlassButton>}
    </div>
    {link && <PrivateInput dir="ltr" readOnly className="glass-input w-full" value={link}/>}
    {!gif && <details><summary className="cursor-pointer">ریز ریدیم‌ها به تفکیک بیننده و جایزه</summary>
      <input className="glass-input rounded-xl p-2 my-3" placeholder="جست‌وجوی بیننده یا جایزه" value={query} onChange={e=>filter(e.target.value)}/>
      {error ? <p role="alert">{error}</p> : !rows ? <SurfaceState compact kind="loading" title="در حال دریافت…"/> : !rows.length ? 'هنوز ریدیمی ثبت نشده' :
      <div className="max-h-64 overflow-auto">{rows.filter(r=>(r.username+' '+r.title).toLowerCase().includes(query.toLowerCase())).map((r,i)=><div key={i} className="flex flex-wrap justify-between gap-2 border-b border-white/10 py-2"><bdi>{r.username}</bdi><span>{r.title}</span><strong>{r.total.toLocaleString('fa')} بار · {r.rejected.toLocaleString('fa')} رد شده</strong></div>)}</div>}
    </details>}
  </GlassCard>
}
