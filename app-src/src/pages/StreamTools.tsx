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
type Destination = {slug:string;category:string|null;title:string|null;thumbnail:string|null;avatar:string|null;viewers:number;pro:boolean};
type Review = {id:number;slug:string;target:string;created_at:number;state:string;credit:number;viewers:number};
type Board = {items:Destination[];history:Review[];days:number;stale:boolean;checked_at:number|null};
const fa = (n:number)=>n.toLocaleString('fa-IR');
const date = (n:number)=>new Date(n).toLocaleString('fa-IR',{timeZone:'Asia/Tehran'});
const field = 'glass-input p-3 rounded-xl w-full';
function useData<T>(url:string,admin=false) {
  const {session,adminSessionToken,showToast}=usePatogh();
  const [data,set]=useState<T>();
  const [error,fail]=useState('');
  const [busy,wait]=useState(false);
  const [refreshing,setRefreshing]=useState(false);
  const seq=React.useRef(0);
  const read=React.useCallback(async()=>{
    setRefreshing(true);
    const count=++seq.current;
    const res=await (admin?requestAdmin<T>(url,{},adminSessionToken):requestApi<T>(url,{cache:'no-store'}));
    if(count!==seq.current) return;
    setRefreshing(false);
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
  return {data,busy,write,state,read,refreshing};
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

function RaidPreview({stream}:{stream:Destination}){
  const [failed,setFailed]=useState('');
  return <div className="relative aspect-video overflow-hidden bg-[var(--bg-elevated)] rounded-2xl grid place-items-center">
    {stream.thumbnail && failed!==stream.thumbnail ?
      <img loading="lazy" decoding="async" referrerPolicy="no-referrer" className="w-full h-full object-cover absolute inset-0"
        alt={'پیش‌نمایش '+stream.slug} src={stream.thumbnail} onError={()=>setFailed(stream.thumbnail!)}/> :
      <span className="text-xs text-[var(--text-muted)]">تصویر پخش در دسترس نیست</span>}
    <span className="absolute bottom-2 right-2 rounded-lg px-2 bg-black/80 text-white text-xs">{fa(stream.viewers)} بیننده</span>
    {stream.pro && <span className="absolute top-2 left-2 rounded-full bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-bold px-3 py-1">پیشنهاد پاتوق · Pro</span>}
  </div>
}

export function Raids(){
  const {session,showToast}=usePatogh();
  const {data,busy,write,state,read,refreshing}=useData<Board>('/api/raids');
  const [category,setCategory]=useState('');
  const [sort,setSort]=useState<'viewers'|'category'>('viewers');
  const [selected,choose]=useState('');
  const [search,filter]=useState('');
  const [copied,copy]=useState(false);
  if(session.isDemo) return <GlassCard>فهرست زنده و کیف پول برای صاحب کانال فعال است.</GlassCard>;
  if(state || !data) return state;
  const categories=[...new Set(data.items.map(d=>d.category).filter(Boolean) as string[])].sort();
  const visible=data.items
    .filter(d=>(!category || d.category===category) && [d.slug,d.title,d.category].join(' ').toLowerCase().includes(search.trim().toLowerCase()))
    .slice().sort((a,b)=>sort==='category'
      ? String(a.category||'').localeCompare(String(b.category||''),'fa') || (b.viewers||0)-(a.viewers||0)
      : (b.viewers||0)-(a.viewers||0));
  const chat='https://kick.com/popout/'+encodeURIComponent(session.channel)+'/chat';
  const current=data.items.find(d=>d.slug===selected);
  const command='/raid '+selected;
  return <div className="space-y-5 text-sm leading-8">
    <GlassCard className="space-y-3">
      <div className="flex flex-wrap items-center gap-3 justify-between">
        <h2>کیف پول رید · {fa(data.days)} روز پرو</h2>
        {!!data.days && <AmberButton disabled={busy} onClick={async()=>{if(confirm('همهٔ اعتبار برای پلن پرو مصرف شود؟')&&await write('/spend',{}))showToast('درخواست اعمال اعتبار تأیید شد.','success')}}>فعال‌سازی یا تمدید با کل اعتبار</AmberButton>}
      </div>
      <p className="text-[var(--text-secondary)]">رید را در چت رسمی همین صفحه انجام دهید. برای بیش از ۵ بیننده، بعد از بررسی رید اعتبار پرو دریافت می‌کنید.</p>
    </GlassCard>
    {selected && <GlassCard className="grid md:grid-cols-2 gap-4">
      <div className="space-y-3">
        <h2>رید به <bdi>{selected}</bdi></h2>
        {current && <RaidPreview stream={current}/>}
        {(!current || data.stale) && <SurfaceState compact kind="error" title="زنده بودن این مقصد دیگر تأیید نمی‌شود."/>}
        <p>فرمان را در چت کیک با حساب صاحب کانال بفرستید و رید را تأیید کنید. کیک حداقل ۵ بیننده می‌خواهد.</p>
        <code dir="ltr" className="block glass-panel p-3 text-left select-all">{command}</code>
        <div className="flex gap-2 flex-wrap">
          <AmberButton disabled={!current || data.stale} onClick={async()=>{
            try{await navigator.clipboard.writeText(command);copy(true)}
            catch{showToast('کپی خودکار انجام نشد. فرمان را دستی کپی کنید.','error')}
          }}>{copied?'کپی شد، در چت بفرستید':'کپی فرمان رید'}</AmberButton>
          <GlassButton onClick={()=>choose('')}>بازگشت به فهرست</GlassButton>
        </div>
        <p className="text-xs text-[var(--text-secondary)]">اگر چت باز نشد یا به حساب متصل نیست، <a className="underline text-[var(--accent-ink)]" target="_blank" rel="noreferrer" href={chat}>چت کیک را در پنجرهٔ جدا باز کنید</a>.</p>
      </div>
      <div className="space-y-3">
        <iframe title="چت رسمی کانال برای رید" className="w-full rounded-2xl h-[48dvh] min-h-72 bg-black"
          referrerPolicy="no-referrer" src={chat}/>
        <GlassButton disabled={busy || !current || data.stale} onClick={async()=>{
          if(confirm('رید در کیک تأیید شد و درخواست بررسی اعتبار ثبت شود؟') && await write('',{target:selected}))choose('')
        }}>رید را انجام دادم، ثبت برای بررسی</GlassButton>
      </div>
    </GlassCard>}
    <div className="flex gap-3 flex-wrap items-center">
      <h2 className="font-bold">پخش‌های فارسی · {fa(visible.length)}</h2>
      <input className="glass-input basis-full order-last sm:order-none sm:flex-1 rounded-xl p-3" value={search} onChange={e=>filter(e.target.value)} placeholder="جست‌وجوی کانال، عنوان یا بازی"/>
      <select aria-label="مرتب‌سازی فهرست زنده" className="glass-input rounded-xl p-3" value={sort} onChange={e=>setSort(e.target.value as 'viewers'|'category')}>
        <option value="viewers">بیشترین بیننده</option>
        <option value="category">دسته‌بندی</option>
      </select>
      <GlassButton disabled={busy || refreshing} onClick={read}>{refreshing?'در حال به‌روزرسانی…':'به‌روزرسانی فهرست زنده'}</GlassButton>
    </div>
    {data.checked_at && <p className="text-xs text-[var(--text-secondary)]">آخرین دریافت · {date(data.checked_at)}</p>}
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
        <GlassButton className="w-full" disabled={data.stale} onClick={()=>{choose(d.slug);copy(false);window.scrollTo({top:0})}}>انتخاب مقصد</GlassButton>
      </GlassCard>)}
    </div>
    <GlassCard><h2>درخواست‌های من</h2>
      {!data.history.length && <p>هنوز درخواستی ثبت نشده است.</p>}
      {data.history.map(r=><p key={r.created_at}>{date(r.created_at)} · <bdi>{r.target}</bdi> · {r.state==='pending'?'در انتظار بررسی':r.state==='verified'?fa(r.credit)+' روز':'تأیید نشد'}</p>)}
    </GlassCard>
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
