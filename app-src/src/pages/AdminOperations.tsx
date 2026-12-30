import { Activity, Server, Radio, HeartHandshake, FileText, SlidersHorizontal, ListChecks, Users, DatabaseBackup } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type ReactNode, type ComponentType } from 'react';
import { requestAdmin } from '../api/admin';
import { usePatogh } from '../context/PatoghContext';
import { GlassCard, AmberButton, GlassButton, StatusBadge } from '../components/ui/GlassPrimitives';
import { SurfaceState } from '../components/ui/SurfaceState';
import { formatFaNumber as n, formatToman } from '../utils/formatters';

const field = 'glass-input px-3 py-2 w-full';
const time = (at?:number) => at ? new Date(at).toLocaleString('fa-IR',{timeZone:'Asia/Tehran'}) : 'نامشخص';
type Page<T> = {items:T[]; page:number; pages:number; total:number};
type Endpoint = 'logs'|'audit'|'streamers'|'commands'|'donations'|'flags'|'overview'|'health';
function usePanel<T>(endpoint:Endpoint, params:Record<string,string>={}) {
  const {adminSessionToken:token} = usePatogh();
  const url = '/admin/api/'+endpoint+'?'+new URLSearchParams(params);
  const [data,setData] = useState<T>();
  const [error,fail] = useState('');
  const [busy,wait] = useState(false);
  const serial=useRef(0);
  const read = useCallback(async () => {
    const id=++serial.current;
    const r=await requestAdmin<T>(url,{cache:'no-store'},token);
    if (id!==serial.current) return;
    if (!r.ok || !r.data) {fail(r.error || 'دریافت اطلاعات انجام نشد.');return}
    setData(r.data);
    fail('');
    return r.data;
  },[url,token]);
  useEffect(()=>{
    setData(undefined);fail('');
    const timer=setTimeout(()=>void read(),120);
    return ()=>{clearTimeout(timer);serial.current++};
  },[read]);
  async function save(path:string, method:'POST'|'PATCH', body:unknown, verify:(fresh:T)=>boolean) {
    if (busy) return false;
    wait(true);
    try {
      const r=await requestAdmin<{ok:boolean}>('/admin/api/'+path,{method,body:JSON.stringify(body)},token);
      if(!r.ok || !r.data?.ok) {fail(r.error || 'سرور تغییر را تأیید نکرد.');return false}
      const fresh=await read();
      if(!fresh || !verify(fresh)) {fail('بازخوانی تغییر تأیید نشد. پیش از تکرار، فهرست را تازه کنید.');return false}
      return true;
    } finally {wait(false)}
  }
  const state=error?<SurfaceState kind="error" title={error} onAction={read}/>:
    !data?<SurfaceState kind="loading" compact title="در حال دریافت اطلاعات…"/>:null;
  return {data,state,save,busy,read};
}
function OfficeHeading({icon:Icon,title,subtitle,children}:{icon:ComponentType<{size?:number}>;title:string;subtitle:string;children?:ReactNode}) {
  return <div className="admin-block-heading"><span className="admin-card-icon"><Icon size={19}/></span><div><h2>{title}</h2><p>{subtitle}</p></div>{children}</div>;
}
function Pages({data,select}:{data?:Page<unknown>;select:(p:number)=>void}){
  if(!data)return null;
  if(data.total===0)return null;
  return <div className="flex flex-wrap gap-3 justify-between items-center">
    <GlassButton disabled={data.page<=1} onClick={()=>select(data.page-1)}>قبلی</GlassButton>
    <span>{n(data.page)} از {n(data.pages)} · {n(data.total)} مورد</span>
    <GlassButton disabled={data.page>=data.pages} onClick={()=>select(data.page+1)}>بعدی</GlassButton>
  </div>
}
type Overview={errors_24h:number;api_usage:{today:{total_requests:number;error_requests:number}};
  streamers:{actual_streamers:number;live_viewers:number;telegram_linked:number;directory_total:number}};
type Health={server:{uptime_sec:number;memory_mb:number;node:string};database:{ok:boolean;size_kb:number};
  resources?:{backup?:{verified?:boolean;verified_at?:number|null;state?:string;local_only?:boolean;modified_at?:number}|null};
  kick:{chat_ws:{connected:boolean}};telegram:{configured:boolean};donofa:{connected_channels:number;configured_channels:number}};
export function AdminHealth({openLogs}:{openLogs:()=>void}){
  const overview=usePanel<Overview>('overview');
  const health=usePanel<Health>('health');
  const h=health.data,o=overview.data;
  const groups=h&&o?[
    {title:'زیرساخت',Icon:Server,rows:[
      ['زمان کار سرور',n(Math.floor(h.server.uptime_sec/3600))+' ساعت و '+n(Math.floor(h.server.uptime_sec/60)%60)+' دقیقه'],
      ['حافظهٔ مصرفی',n(h.server.memory_mb)+' مگابایت'],
      ['پایگاه داده',h.database.ok?n(h.database.size_kb)+' کیلوبایت':'اختلال',!h.database.ok],
      ['نسخهٔ Node',h.server.node]
    ]},
    {title:'اتصال‌ها',Icon:Radio,rows:[
      ['چت زنده',h.kick.chat_ws.connected?'متصل':'قطع',!h.kick.chat_ws.connected],
      ['تلگرام',h.telegram.configured?n(o.streamers.telegram_linked)+' اتصال':'تنظیم نشده'],
      ['دونوفا',n(h.donofa.connected_channels)+' از '+n(h.donofa.configured_channels)],
      ['بینندهٔ هم‌زمان',n(o.streamers.live_viewers)]
    ]},
    {title:'فعالیت و خطا',Icon:Activity,rows:[
      ['کانال‌های دارای پخش',n(o.streamers.actual_streamers)],
      ['درخواست‌های امروز',n(o.api_usage.today.total_requests)],
      ['خطای سرور امروز',n(o.api_usage.today.error_requests),o.api_usage.today.error_requests>0],
      ['خطا در ۲۴ ساعت',n(o.errors_24h),o.errors_24h>0]
    ]}
  ]:[];
  return <GlassCard className="admin-health">
    <OfficeHeading icon={Activity} title="وضعیت سرویس‌ها و سرور" subtitle="شاخص‌های واقعی زیرساخت و اتصال‌ها"><button className="pb-admin-jump" onClick={openLogs}>مشاهدهٔ لاگ‌ها ←</button></OfficeHeading>
    {health.state}{overview.state}
    <div className="admin-breakdown">
     {groups.map(({title,Icon,rows})=><section key={title}>
       <h3><Icon size={17}/>{title}</h3>
       <dl>{rows.map(([key,value,alert])=><div key={String(key)}><dt>{key}</dt><dd data-alert={!!alert}><bdi>{value}</bdi></dd></div>)}</dl>
     </section>)}
    </div>
    {h && <div className="admin-backup-status"><span className="admin-card-icon"><DatabaseBackup size={19}/></span><div><strong>پشتیبان دیتابیس</strong><p>{h.resources?.backup?.modified_at ? 'آخرین نسخهٔ محلی: '+time(h.resources.backup.modified_at) : 'نسخهٔ محلی قابل گزارش نیست.'} {h.resources?.backup?.verified_at ? '· آخرین بررسی: '+time(h.resources.backup.verified_at) : ''} · پشتیبان خارج از سرور در این نما تأیید نشده است.</p></div><StatusBadge tone={h.resources?.backup?.state==='verified'&&h.resources.backup.verified?'success':h.resources?.backup?.state==='stale'?'accent':'muted'}>{h.resources?.backup?.state==='verified'&&h.resources.backup.verified?'بازگردانی محلی تأیید شده':h.resources?.backup?.state==='stale'?'نیاز به بازبینی':'تأیید نشده'}</StatusBadge></div>}
    <a className="text-sm text-[var(--accent-ink)] inline-block py-2" target="_blank" rel="noreferrer"
      href={location.pathname.replace(/\/$/,'')+'/tools'}>ابزارهای تکمیلی پلن، اعلان تلگرام و راهنما (ورود با کلید)</a>
  </GlassCard>
}

type Donation={id:number;amount:number;source:string;slug:string;created_at:number;time_known:number};
export function DonationLedger(){
  const [q,search]=useState(''), [days,period]=useState('1'), [source,provider]=useState(''), [page,go]=useState(1);
  const {data,state}=usePanel<Page<Donation>&{amount:number;channels:number}>('donations',{q,days,source,page:String(page)});
  return <GlassCard className="admin-ledger space-y-4">
    <OfficeHeading icon={HeartHandshake} title="گردش حمایت‌ها" subtitle="مرور حمایت‌های ثبت‌شده با بازه و منبع دلخواه"/>
    <div className="grid sm:grid-cols-3 gap-3">
      <input className={field} placeholder="جست‌وجوی کانال" value={q} onChange={e=>{search(e.target.value);go(1)}}/>
      <select aria-label="بازهٔ گزارش" className={field} value={days} onChange={e=>{period(e.target.value);go(1)}}>
        <option value="1">امروز</option><option value="7">۷ روز</option><option value="30">۳۰ روز</option>
      </select>
      <select aria-label="منبع حمایت" className={field} value={source} onChange={e=>{provider(e.target.value);go(1)}}>
        <option value="">همهٔ منابع</option><option value="donofa">دونوفا</option><option value="reymit">ریمیت</option><option value="foreign">ارزی</option>
      </select>
    </div>
    {state}
    {data && <div className="ledger-stats">
      <div><small>مجموع با تبدیل ارز</small><strong>{formatToman(data.amount)}</strong></div>
      <div><small>پرداخت</small><strong>{n(data.total)}</strong></div>
      <div><small>کانال</small><strong>{n(data.channels)}</strong></div>
    </div>}
    {data?.total===0 && <p className="admin-blank">در این بازه حمایتی پیدا نشد.</p>}
    {data?.items.map(d=><div className="ledger-row" key={d.id}>
      <bdi>{d.slug}</bdi><span>{d.source==='reymit'?'ریمیت':d.source==='donofa'?'دونوفا':d.source==='foreign'?'ارزی':d.source}</span>
      <strong>{formatToman(d.amount)}</strong><span>{!d.time_known && 'زمان ثبت '}{time(d.created_at)}</span>
    </div>)}
    <Pages data={data} select={go}/>
  </GlassCard>
}

type Flag={key:string;label:string;enabled:boolean;description:string};
export function FeatureControls(){
  const {data,state,busy,save}=usePanel<{items:Flag[]}>('flags');
  return <GlassCard className="feature-grid"><OfficeHeading icon={SlidersHorizontal} title="دسترسی سراسری قابلیت‌ها" subtitle="فعال‌سازی یا توقف هر قابلیت برای همهٔ کانال‌ها"/>{state}
    {data?.items.filter(f=>f.key!=='yalda_theme' && !f.key.includes('widget')).map(f=>
      <div data-flag={f.enabled} className="glass-panel flex flex-wrap gap-3 p-3 items-center justify-between" key={f.key}>
        <div><strong>{f.label}</strong><p className="text-xs text-[var(--text-secondary)]">{f.description}</p></div>
        <GlassButton disabled={busy} aria-pressed={f.enabled} onClick={()=>{
          if(confirm('تغییر وضعیت «'+f.label+'» برای همهٔ کانال‌ها؟'))
            void save('flags/'+encodeURIComponent(f.key),'PATCH',{enabled:!f.enabled},fresh=>fresh.items.some(i=>i.key===f.key && i.enabled!==f.enabled))
        }}>{f.enabled?'روشن':'خاموش'}</GlassButton>
      </div>)}
  </GlassCard>
}

type Command={id?:number;name:string;response:string;cooldown_sec:number;required_role:string;enabled:boolean;uses?:number;aliases:string[]};
const empty:Command={name:'',response:'',cooldown_sec:10,required_role:'all',enabled:true,aliases:[]};
export function GlobalCommands(){
  const [draft,set]=useState(empty), [page,go]=useState(1);
  const {data,state,save,busy,read}=usePanel<Page<Command>>('commands',{page:String(page),limit:'20'});
  const patch=(p:Partial<Command>)=>set(old=>({...old,...p}));
  return <div className="command-office">
    <GlassCard className="space-y-4">
    <OfficeHeading icon={FileText} title={draft.id?'ویرایش دستور':'دستور سراسری جدید'} subtitle="نام، پاسخ، دسترسی و فاصلهٔ اجرای دستور را تعیین کنید."/>
    <form className="grid sm:grid-cols-2 gap-3" onSubmit={async e=>{
      e.preventDefault();
      const ok=await save(draft.id?'commands/'+draft.id:'commands',draft.id?'PATCH':'POST',draft,fresh=>
        fresh.items.some(c=>c.name===draft.name.trim().toLowerCase().replace(/^!+/,'') && c.response===draft.response.trim() &&
          c.enabled===draft.enabled && c.cooldown_sec===draft.cooldown_sec && c.required_role===draft.required_role &&
          c.aliases.join(',')===draft.aliases.map(a=>a.trim().toLowerCase().replace(/^!+/, '')).filter(Boolean).join(',')));
      if(ok)set(empty);
    }}>
      <label>نام دستور<input required className={field} value={draft.name} onChange={e=>patch({name:e.target.value})}/></label>
      <label>نام‌های دیگر با ویرگول<input className={field} value={draft.aliases.join(',')} onChange={e=>patch({aliases:e.target.value.split(/[,،]/)})}/></label>
      <label className="sm:col-span-2">پاسخ<textarea className={field} required maxLength={450} value={draft.response} onChange={e=>patch({response:e.target.value})}/></label>
      <label>فاصله به ثانیه<input className={field} type="number" min={0} max={3600} required value={draft.cooldown_sec} onChange={e=>patch({cooldown_sec:+e.target.value})}/></label>
      <label>دسترسی<select className={field} value={draft.required_role} onChange={e=>patch({required_role:e.target.value})}>
        {Object.entries({all:'همه',subscriber:'مشترک',vip:'ویژه',moderator:'مادریتور',broadcaster:'استریمر'}).map(([k,v])=><option value={k} key={k}>{v}</option>)}
      </select></label>
      <div className="flex gap-3 items-center flex-wrap sm:col-span-2">
        <label><input type="checkbox" checked={draft.enabled} onChange={e=>patch({enabled:e.target.checked})}/> فعال</label>
        <AmberButton disabled={busy || !data || (!draft.id && page!==1)} type="submit">{draft.id?'ذخیرهٔ ویرایش':'افزودن دستور'}</AmberButton>
        <GlassButton onClick={()=>{go(1);set(empty);if(page===1)void read()}}>فرم تازه</GlassButton>
      </div>
    </form>{state}
    </GlassCard>
    <GlassCard className="space-y-3">
    <OfficeHeading icon={ListChecks} title="دستورهای سراسری" subtitle="دستورهای ثبت‌شده و تعداد استفاده از آن‌ها">{data&&<StatusBadge tone="accent">{n(data.total)} دستور</StatusBadge>}</OfficeHeading>
    {data?.total===0 && <p>هنوز دستوری ثبت نشده است.</p>}
    {data?.items.map(c=><div key={c.id} className="glass-panel p-3 space-y-2 text-sm">
      <div className="flex items-center justify-between"><strong><bdi>!{c.name}</bdi> · {c.enabled?'فعال':'خاموش'} · {n(c.uses||0)} اجرا</strong>
      <GlassButton onClick={()=>{set(c);window.scrollTo(0,0)}}>ویرایش</GlassButton></div><p>{c.response}</p>
    </div>)}
    <Pages data={data} select={p=>{go(p);set(empty)}}/>
    </GlassCard>
  </div>
}

type Log={id:number;source:string;level:string;message:string;created_at:number;action:string;target:string};
export function OperationsLog(){
  const [level,filter]=useState('error'),[page,go]=useState(1);
  const audit=level==='audit';
  const {data,state}=usePanel<Page<Log>>(audit?'audit':'logs',{level,page:String(page)});
  return <GlassCard className="space-y-3">
    <OfficeHeading icon={Activity} title="رویدادهای سرور و مدیریت" subtitle="فیلتر و مرور خطاها، هشدارها و تاریخچهٔ فعالیت مدیر"/>
    <select className={field} aria-label="نوع گزارش" value={level} onChange={e=>{filter(e.target.value);go(1)}}>
      <option value="error">خطاها</option><option value="warn">هشدارها</option><option value="info">اطلاع‌رسانی</option>
      <option value="">همهٔ لاگ‌ها</option><option value="audit">تاریخچهٔ تغییرات مدیریت</option>
    </select>{state}
    {data?.total===0 && <p className="admin-blank">رویدادی برای این فیلتر نیست.</p>}
    {data?.items.map(l=><div key={l.id} data-level={audit?"audit":l.level} className="log-record glass-panel p-3 text-sm">
      <div className="flex flex-wrap justify-between gap-2 text-[var(--accent-ink)]"><bdi>{audit?l.action:l.source+' · '+l.level}</bdi><time>{time(l.created_at)}</time></div>
      <p dir="auto">{audit?l.target:l.message}</p>
    </div>)}
    <Pages data={data} select={go}/>
  </GlassCard>
}

type Streamer={id:number;slug:string;plan:string;plan_expires_at:number;is_live:boolean;viewers:number;title:string;bot_enabled:boolean;
  moderator_verified:boolean;kick_connected:boolean;messages_today:number;commands_count:number;timers_count:number;telegram_linked:boolean;donofa_configured:boolean};
export function ChannelOperations(){
  const [q,search]=useState(''),[page,go]=useState(1),[filter,select]=useState(''),[days,period]=useState(30);
  const {adminSessionToken,showToast,refreshAdminData}=usePatogh();
  const [planPending,setPlanPending]=useState(false);
  const [full,setFull]=useState<Record<number,unknown>>({});
  const {data,state,busy,save,read:reload}=usePanel<Page<Streamer>>('streamers',{q,page:String(page),plan:filter,live:filter==='live'?'1':'',issues:filter==='issues'?'1':''});
  return <GlassCard className="space-y-4 text-sm"><OfficeHeading icon={Users} title="کانال‌ها و اشتراک‌ها" subtitle="مدیریت پلن‌ها و دسترسی ربات با جزئیات هر کانال">{data&&<StatusBadge tone="accent">{n(data.total)} کانال</StatusBadge>}</OfficeHeading>
    <div className="grid sm:grid-cols-3 gap-3 items-end">
      <input className={field} value={q} placeholder="جست‌وجوی استریمر" onChange={e=>{search(e.target.value);go(1)}}/>
      <select aria-label="فیلتر کانال" className={field} value={filter} onChange={e=>{select(e.target.value);go(1)}}>
        <option value="">همه</option><option value="live">زنده</option><option value="pro">Pro</option>
        <option value="free">رایگان</option><option value="issues">نیازمند بررسی ربات</option>
      </select>
      <label>مدت اعطای Pro به روز<input type="number" min={1} max={365} className={field} value={days} onChange={e=>period(+e.target.value)}/></label>
    </div>{state}
    {data?.total===0 && <p className="admin-blank">کانالی با این مشخصات پیدا نشد.</p>}
    {data?.items.map(c=><div className="admin-channel glass-panel p-4 space-y-3" key={c.id}>
      <div className="admin-channel-header"><span className="admin-channel-avatar"><Users size={20}/></span><div className="admin-channel-identity"><strong><bdi>{c.slug}</bdi></strong><p>{c.plan_expires_at?'انقضا: '+time(c.plan_expires_at):'اطلاعات کانال'}</p></div>
        <StatusBadge tone={c.plan==='free'?'muted':'accent'}>{c.plan==='free'?'رایگان':c.plan}</StatusBadge>
        {c.is_live&&<StatusBadge tone="success">زنده · {n(c.viewers)} بیننده</StatusBadge>}</div>
      {c.is_live&&c.title&&<p className="admin-channel-live-title"><Radio size={15}/><bdi>{c.title}</bdi></p>}
      <dl className="admin-channel-statline"><div><dt>پیام امروز</dt><dd>{n(c.messages_today)}</dd></div><div><dt>دستورها</dt><dd>{n(c.commands_count)}</dd></div><div><dt>تایمرها</dt><dd>{n(c.timers_count)}</dd></div></dl>
      <div className="admin-channel-connections"><StatusBadge tone={c.kick_connected?'success':'muted'}>{c.kick_connected?'حساب متصل':'حساب قطع'}</StatusBadge><StatusBadge tone={c.moderator_verified?'success':'muted'}>{c.moderator_verified?'ماد تأیید شده':'ماد تأیید نشده'}</StatusBadge><StatusBadge tone={c.telegram_linked?'success':'muted'}>تلگرام {c.telegram_linked?'متصل':'قطع'}</StatusBadge><StatusBadge tone={c.donofa_configured?'success':'muted'}>دونوفا {c.donofa_configured?'تنظیم شده':'تنظیم نشده'}</StatusBadge></div>
      <div className="flex flex-wrap gap-2">
        <GlassButton disabled={planPending || busy || (c.plan==='free' && (!Number.isInteger(days)||days<1||days>365))} onClick={async()=>{
          const plan=c.plan==='free'?'pro':'free';
          if (!confirm('تغییر پلن '+c.slug+' به '+(plan==='pro'?n(days)+' روز Pro':'رایگان')+'؟'))return;
          setPlanPending(true);
          try {
          const r=await requestAdmin('/admin/api/streamers/'+c.id+'/plan',{method:'PATCH',body:JSON.stringify({plan,days})},adminSessionToken);
          if(!r.ok)return showToast(r.error||'پلن تغییر نکرد.','error');
          const read=await requestAdmin<Page<Streamer>>('/admin/api/streamers?exact='+c.id,{},adminSessionToken);
          if(!read.data?.items.some(i=>i.id===c.id && i.plan===plan))return showToast('تغییر پلن تأیید نشد.','error');
          await Promise.all([reload(),refreshAdminData()]);
          } finally {setPlanPending(false)}
        }}>{c.plan==='free'?'اعطای Pro':'بازگشت به رایگان'}</GlassButton>
        <GlassButton disabled={busy} onClick={()=>void save('streamers/'+c.id+'/bot','PATCH',{enabled:!c.bot_enabled},
          fresh=>fresh.items.some(i=>i.id===c.id && i.bot_enabled!==c.bot_enabled))}>{c.bot_enabled?'توقف ربات':'فعال کردن ربات'}</GlassButton>
        <GlassButton onClick={async()=>{
          if(full[c.id]){setFull({...full,[c.id]:undefined});return}
          const r=await requestAdmin('/admin/api/streamers/'+c.id+'/full',{},adminSessionToken);
          if(!r.ok)return showToast(r.error||'جزئیات کامل دریافت نشد.','error');
          setFull({...full,[c.id]:r.data});
        }}>{full[c.id]?'بستن جزئیات':'جزئیات کامل'}</GlassButton>
        <GlassButton onClick={async()=>{
          const r=await requestAdmin<{ok:boolean;slug:string}>('/admin/api/streamers/'+c.id+'/view-as',{method:'POST',body:'{}'},adminSessionToken);
          if(!r.ok||!r.data?.ok||r.data.slug!==c.slug)return showToast(r.error||'ورود به کانال تأیید نشد.','error');
          window.history.replaceState(null,'','/app/#/dashboard');window.location.reload();
        }}>ورود به داشبورد</GlassButton>
      </div>
      {!!full[c.id] && <div className="space-y-2">{Object.entries((full[c.id] as {sections?:Record<string,{count:number;rows:unknown[]}>}).sections||{}).map(([name,s])=>
        <details key={name} className="glass-panel p-3"><summary className="cursor-pointer font-bold"><bdi>{name}</bdi> · {n(s.count)}</summary>
        <pre dir="ltr" className="text-[11px] overflow-auto max-h-80 whitespace-pre-wrap">{JSON.stringify(s.rows,null,1)}</pre></details>)}
        <details className="glass-panel p-3"><summary className="cursor-pointer font-bold">تنظیمات</summary>
        <pre dir="ltr" className="text-[11px] overflow-auto max-h-80 whitespace-pre-wrap">{JSON.stringify((full[c.id] as {settings?:unknown}).settings,null,1)}</pre></details></div>}
    </div>)}
    <Pages data={data} select={go}/>
  </GlassCard>
}
