import React, {useEffect, useState} from 'react';
import {requestApi} from '../api/client';
import {requestAdmin} from '../api/admin';
import {usePatogh} from '../context/PatoghContext';
import {AmberButton, GlassButton, GlassCard} from '../components/ui/GlassPrimitives';
import {SurfaceState} from '../components/ui/SurfaceState';

const actions = {chat:'پیام در چت',text:'متن روی استریم',tts:'خواندن متن و نمایش آن',both:'چت و متن روی استریم'};
const outcomes:Record<string,string> = {
  sent:'پیام ارسال شد', queued:'در صف پخش', failed:'اجرا نشد', queued_sent:'پیام ارسال شد و متن در صف پخش است',
  queued_failed:'متن در صف پخش است، ارسال پیام ناموفق بود',failed_sent:'پیام ارسال شد، پخش ثبت نشد',failed_failed:'هر دو کار ناموفق بود'
};
const triggers = {follow:'فالو',sub:'اشتراک',renew:'تمدید',gift:'اشتراک هدیه',kicks:'هدیهٔ پلتفرم',donation:'دونیت',live:'شروع پخش',offline:'پایان پخش',redeem:'ریدیم'};
type Rule = {id?:number;action:keyof typeof actions;trigger:keyof typeof triggers;minimum:number;cooldown:number;live_only:boolean;message:string;enabled:boolean;outcome?:string;last_run?:number};
const blank: Rule = {action:'chat',trigger:'follow',minimum:0,cooldown:60,live_only:false,message:'درود {user}، به پاتوق خوش اومدی!',enabled:true};
type Destination = {slug:string;category:string;viewers:number;pro:boolean};
type Review = {id:number;slug:string;target:string;created_at:number;state:string;credit:number;viewers:number};
type Board = {items:Destination[];history:Review[];days:number};
const fa = (n:number)=>n.toLocaleString('fa-IR');
const date = (n:number)=>new Date(n).toLocaleString('fa-IR',{timeZone:'Asia/Tehran'});
const field = 'glass-input p-3 rounded-xl w-full';
function useData<T>(url:string,admin=false) {
  const {session,adminSessionToken,showToast}=usePatogh();
  const [data,set]=useState<T>();
  const [error,fail]=useState('');
  const [busy,wait]=useState(false);
  const seq=React.useRef(0);
  const read=React.useCallback(async()=>{
    const count=++seq.current;
    const res=await (admin?requestAdmin<T>(url,{},adminSessionToken):requestApi<T>(url,{cache:'no-store'}));
    if(count!==seq.current) return;
    if(res.ok && res.data){set(res.data);fail('')}
    else fail(res.error || 'دریافت اطلاعات انجام نشد.');
  },[url,admin,adminSessionToken]);
  useEffect(()=>{
    if(!admin && session.isDemo) return;
    void read();
    const timer=setInterval(()=>{if(!document.hidden) void read()},30000);
    return ()=>{clearInterval(timer);seq.current++};
  },[read,admin,session.isDemo]);
  async function write(path:string,body:unknown,method='POST') {
    if(busy || (!admin && session.isDemo)) return false;
    wait(true);
    const options={method,body:JSON.stringify(body)};
    const res=await (admin?requestAdmin(url+path,options,adminSessionToken):requestApi(url+path,options));
    if(res.ok) await read();
    else showToast(res.error || 'ثبت انجام نشد.','error');
    wait(false);
    return res.ok;
  }
  const state = error ? <SurfaceState kind="error" title={error} onAction={read}/> : !data ? <SurfaceState kind="loading" title="در حال دریافت…"/> : null;
  return {data,busy,write,state};
}

export function Automations(){
  const {session}=usePatogh();
  const {data,busy,write,state}=useData<{items:Rule[]}>('/api/automations');
  const [draft,set]=useState<Rule>(blank);
  const patch=(p:Partial<Rule>)=>set(old=>({...old,...p}));
  if(session.isDemo) return <GlassCard>برای اجرای خودکار روی رویداد واقعی وارد کانال شوید.</GlassCard>;
  return <div className="grid lg:grid-cols-2 gap-5 items-start">
    <GlassCard><form className="space-y-4 text-sm leading-8" onSubmit={async e=>{e.preventDefault();if(await write('',draft))set(blank)}}>
      <h2>{draft.id?'ویرایش قانون':'قانون خودکار تازه'}</h2>
      <label className="block">وقتی این اتفاق افتاد<select className={field} value={draft.trigger} onChange={e=>patch({trigger:e.target.value as Rule['trigger'],minimum:0,live_only:false})}>
        {Object.entries(triggers).map(([key,name])=><option key={key} value={key}>{name}</option>)}
      </select></label>
      {['donation','gift','kicks'].includes(draft.trigger) && <label className="block">حداقل {draft.trigger==='donation'?'مبلغ به تومان':'تعداد'}<input type="number" required min={0} className={field} value={draft.minimum} onChange={e=>patch({minimum:+e.target.value})}/></label>}
      <label className="block">چه اتفاقی بیفتد؟<select className={field} value={draft.action} onChange={e=>patch({action:e.target.value as Rule['action']})}>
        {Object.entries(actions).map(([key,name])=><option key={key} value={key}>{name}</option>)}
      </select></label>
      {draft.action!=='chat' && <p>لینک پخش ریدیم را از چنل‌پوینت یک بار به OBS اضافه کنید و منبع را روشن نگه دارید. خواندن متن به صدای نصب‌شده در مرورگر وابسته است.</p>}
      <label className="block">متن پیام<textarea className={field} required maxLength={400} value={draft.message} onChange={e=>patch({message:e.target.value})}/></label>
      <p>نام بیننده <bdi>{'{user}'}</bdi> و مبلغ یا تعداد <bdi>{'{amount}'}</bdi> جایگزین می‌شوند. برای جلوگیری از تکرار، پیام تشکر مشابه را خاموش کنید.</p>
      <div className="rounded-xl p-3 bg-[var(--accent-soft)] break-words">نمونهٔ خروجی · {draft.message.replaceAll('{user}','بیننده').replaceAll('{amount}',fa(draft.minimum || 1))}</div>
      <label className="block">کمترین فاصلهٔ اجرا به ثانیه<input className={field} required type="number" min={10} max={86400} value={draft.cooldown} onChange={e=>patch({cooldown:+e.target.value})}/></label>
      {draft.trigger!=='offline' && <label><input type="checkbox" checked={!!draft.live_only} onChange={e=>patch({live_only:e.target.checked})}/> فقط هنگام پخش زنده</label>}
      <div className="flex gap-2"><AmberButton disabled={busy} type="submit">ذخیره قانون</AmberButton><GlassButton type="button" onClick={()=>set(blank)}>از نو</GlassButton></div>
    </form></GlassCard>
    <div className="space-y-3">{state || (!data?.items.length?'هنوز قانونی نساخته‌اید.':data.items.map(r=><GlassCard key={r.id} className="space-y-3 text-sm">
      <h2>{triggers[r.trigger]} ← {actions[r.action]} · {r.enabled?'فعال':'متوقف'} · هر {fa(r.cooldown)} ثانیه</h2>
      <p className="break-words">{r.message}</p>
      <p>{r.last_run ? date(r.last_run)+' · '+(outcomes[r.outcome || ''] || 'در انتظار تأیید'):'هنوز اجرا نشده'}</p>
      <div className="flex flex-wrap gap-2">
        <GlassButton onClick={()=>set({...r,enabled:!!r.enabled,live_only:!!r.live_only})}>ویرایش</GlassButton>
        <GlassButton disabled={busy} onClick={()=>write('',{...r,enabled:!r.enabled,live_only:!!r.live_only})}>{r.enabled?'توقف':'فعال‌سازی'}</GlassButton>
        <GlassButton disabled={busy} onClick={async()=>{if(confirm('قانون حذف شود؟') && await write('/'+r.id,{},'DELETE'))set(blank)}}>حذف</GlassButton>
      </div>
    </GlassCard>))}</div>
  </div>
}

export function Raids(){
  const {session,showToast}=usePatogh();
  const {data,busy,write,state}=useData<Board>('/api/raids');
  const [selected,choose]=useState('');
  const [search,filter]=useState('');
  if(session.isDemo) return <GlassCard>فهرست زنده و کیف پول برای صاحب کانال فعال است.</GlassCard>;
  if(state || !data) return state;
  return <div className="space-y-5 text-sm leading-8">
    <GlassCard className="space-y-3"><h2>کیف پول رید · {fa(data.days)} روز پرو</h2>
      <p>مقصد را انتخاب کنید و فرمان را در چت کانال خودتان بفرستید. پلتفرم اجرای مستقیم را در اختیار سایت نگذاشته است. پس از انجام رید، درخواست بررسی بدهید. برای بیش از ۵ بیننده، پشتیبانی پس از تأیید به کیف پول شما اعتبار خرید پرو می‌دهد.</p>
      {!!data.days && <AmberButton disabled={busy} onClick={async()=>{if(confirm('همهٔ اعتبار برای پلن پرو مصرف شود؟')&&await write('/spend',{}))showToast('اعتبار به پلن اضافه شد.','success')}}>فعال‌سازی یا تمدید با کل اعتبار</AmberButton>}
    </GlassCard>
    {selected && <GlassCard className="space-y-3"><bdi dir="ltr">/host {selected}</bdi>
      <div className="flex gap-2 flex-wrap">
        <GlassButton onClick={async()=>{try{await navigator.clipboard.writeText('/host '+selected);showToast('فرمان کپی شد.','info')}catch{showToast('کپی نشد. فرمان را دستی کپی کنید.','error')}}}>کپی فرمان</GlassButton>
        <a target="_blank" rel="noreferrer" href={'https://kick.com/'+encodeURIComponent(session.channel)}>باز کردن چت کانال ↗</a>
        <AmberButton disabled={busy} onClick={async()=>{if(await write('',{target:selected})) choose('')}}>رید را انجام دادم، ثبت برای بررسی</AmberButton>
        <GlassButton onClick={()=>choose('')}>انصراف</GlassButton>
      </div></GlassCard>}
    <input className={field} value={search} onChange={e=>filter(e.target.value)} placeholder="جست‌وجوی کانال زنده یا بازی"/>
    {!data.items.length && <p>کانال زنده‌ای با وضعیت تازه پیدا نشد.</p>}
    <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3">{data.items.filter(d=>(d.slug+' '+d.category).toLowerCase().includes(search.toLowerCase())).map(d=>
      <GlassCard key={d.slug} className={d.pro?'bg-gradient-to-l from-amber-400/15 to-transparent':''}>
        {d.pro && <strong className="text-[var(--accent-ink)]">✦ پیشنهاد پاتوق · پرو</strong>}
        <h2 dir="ltr" className="text-right">{d.slug}</h2><p>{d.category || 'دسته نامشخص'} · {d.viewers==null?'تعداد نامشخص':fa(d.viewers)+' بیننده'}</p>
        <GlassButton onClick={()=>{choose(d.slug);window.scrollTo({top:0})}}>انتخاب مقصد</GlassButton>
      </GlassCard>)}</div>
    <GlassCard><h2>درخواست‌های من</h2>{data.history.map(r=><p key={r.created_at}>{date(r.created_at)} · <bdi>{r.target}</bdi> · {r.state==='pending'?'در انتظار بررسی':r.state==='verified'?fa(r.credit)+' روز':'تأیید نشد'}</p>)}</GlassCard>
  </div>
}

export function RaidReviews(){
  const {data,busy,write,state}=useData<{items:Review[]}>('/admin/api/raids',true);
  return <GlassCard className="space-y-3"><h2>بررسی ریدهای در انتظار</h2>
    <p>فقط پس از بررسی مستقل رید، تعداد واقعی را ثبت کنید. صفر یعنی رد درخواست. برای بیش از ۵ نفر اعتبار روزانهٔ پرو تعیین کنید.</p>
    {state || (!data?.items.length?'درخواستی در انتظار نیست.':data.items.map(r=>
      <form key={r.id} className="space-y-2 border-t border-white/10 py-3" onSubmit={e=>{
        e.preventDefault();const f=new FormData(e.currentTarget);
        if(confirm('نتیجه قطعی ثبت شود؟')) void write('/'+r.id,{viewers:Number(f.get('count')),days:Number(f.get('days'))});
      }}>
        <p>{date(r.created_at)} · <bdi>{r.slug}</bdi> به <bdi>{r.target}</bdi></p>
        <input required name="count" type="number" min={0} className={field} placeholder="بیننده"/>
        <input required name="days" type="number" min={0} max={30} className={field} placeholder="اعتبار (روز)"/>
        <GlassButton disabled={busy} type="submit">ثبت نتیجه</GlassButton>
      </form>))}
  </GlassCard>
}
