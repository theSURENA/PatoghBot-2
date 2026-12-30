import { useEffect, useRef, useState } from 'react';
import { BellRing, CheckCircle2, Eye, Send, RefreshCw } from 'lucide-react';
import { requestAdmin } from '../api/admin';
import { usePatogh } from '../context/PatoghContext';
import { AmberButton, GlassButton, GlassCard, StatusBadge } from '../components/ui/GlassPrimitives';
import { AnnouncementCard, ANNOUNCEMENT_TONES, type Announcement, type AnnouncementTone } from '../components/AnnouncementCard';

type Audience = 'all'|'free'|'pro'|'ultra';
type Draft = {title:string;message:string;audience:Audience;tone:AnnouncementTone;duration_hours:number};
type HistoryItem = Announcement & {audience:Audience;withdrawn_at:number|null;seen_count:number;dismissed_count:number};
const audiences:Record<Audience,string>={all:'همه کاربران داشبورد',free:'پلن رایگان',pro:'پلن پرو',ultra:'پلن الترا'};
const durations:Record<number,string>={1:'۱ ساعت',6:'۶ ساعت',24:'۲۴ ساعت',72:'۳ روز',168:'۷ روز'};
const blank:Draft={title:'',message:'',audience:'all',tone:'news',duration_hours:24};
const stamp=(t:number)=>new Date(t).toLocaleString('fa-IR',{timeZone:'Asia/Tehran',dateStyle:'short',timeStyle:'short'});
function requestKey() {
  return Array.from(crypto.getRandomValues(new Uint8Array(24)), b=>b.toString(16).padStart(2,'0')).join('');
}

export default function AdminAnnouncementComposer() {
  const {adminSessionToken,showToast}=usePatogh();
  const [draft,setDraft]=useState<Draft>(blank);
  const [prepared,setPrepared]=useState<{input:Draft;key:string}|null>(null);
  const [history,setHistory]=useState<HistoryItem[]>([]);
  const [loading,setLoading]=useState(true);
  const [listError,setListError]=useState('');
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const [stagedWithdraw,setStagedWithdraw]=useState<number|null>(null);
  const lock=useRef(false);
  const version=useRef(0);

  async function load() {
    const n=++version.current;setLoading(true);setListError('');
    const r=await requestAdmin<{items:HistoryItem[]}>('/admin/api/dashboard-announcements',{},adminSessionToken);
    if(n!==version.current)return;
    setLoading(false);
    if(!r.ok||!Array.isArray(r.data?.items)){setListError(r.error||'تاریخچه خوانده نشد.');return;}
    setHistory(r.data.items);
  }
  useEffect(()=>{void load();return ()=>{version.current++;};},[adminSessionToken]);
  function change<K extends keyof Draft>(key:K, value:Draft[K]) {
    setDraft(prev=>({...prev,[key]:value}));setPrepared(null);setError('');
  }
  function preview() {
    if(lock.current)return;
    if(!draft.title.trim() || draft.title.trim().length>100 || !draft.message.trim() || draft.message.trim().length>900){
      setError('عنوان (تا ۱۰۰ نویسه) و متن (تا ۹۰۰ نویسه) را وارد کنید.');return;
    }
    setError('');
    if(!prepared)setPrepared({input:{...draft,title:draft.title.trim(),message:draft.message.trim()},key:requestKey()});
  }
  async function publish() {
    if(!prepared||lock.current)return;
    lock.current=true;setBusy(true);setError('');
    // Idempotency key remains the same after network failure so retries
    // cannot create a duplicate announcement.
    const r=await requestAdmin<{ok:boolean;item:HistoryItem}>('/admin/api/dashboard-announcements',{
      method:'POST',body:JSON.stringify({...prepared.input,request_key:prepared.key,confirm:true}),
    },adminSessionToken);
    lock.current=false;setBusy(false);
    if(!r.ok || !r.data?.ok || !r.data.item?.id || r.data.item.title!==prepared.input.title || r.data.item.message!==prepared.input.message){
      setError(r.error||'انتشار تأیید نشد. پیش از تکرار، تاریخچه را بررسی کنید.');return;
    }
    setHistory(prev=>[r.data!.item,...prev.filter(i=>i.id!==r.data!.item.id)]);
    setDraft(blank);setPrepared(null);
    showToast('اطلاعیه منتشر شد و در داشبوردهای واجد شرایط نمایش داده می‌شود.','success');
    void load();
  }
  async function withdraw(id:number) {
    if(stagedWithdraw!==id||lock.current)return;
    lock.current=true;setBusy(true);setError('');
    const r=await requestAdmin<{ok:boolean;item:HistoryItem}>('/admin/api/dashboard-announcements/'+id+'/withdraw',{
      method:'POST',body:JSON.stringify({confirm:true}),
    },adminSessionToken);
    lock.current=false;setBusy(false);
    if(!r.ok||!r.data?.item?.withdrawn_at||r.data.item.id!==id){setError(r.error||'توقف اعلان تأیید نشد.');return;}
    setHistory(prev=>prev.map(item=>item.id===id?r.data!.item:item));setStagedWithdraw(null);
    showToast('اطلاعیه غیرفعال شد.','success');
  }
  const active=(item:HistoryItem)=>!item.withdrawn_at&&item.expires_at>Date.now();
  return <GlassCard className="pa-composer">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h3 className="text-base font-extrabold text-[var(--text-primary)] inline-flex items-center gap-2"><BellRing size={18} className="text-[var(--accent-ink)]"/> پاپ‌آپ اطلاعیه داشبورد</h3>
        <p className="mt-1 text-xs leading-6 text-[var(--text-muted)]">یک پیام قابل بستن برای کاربران واردشده؛ مستقل از اعلان هدر، چت و تلگرام.</p>
      </div>
      <StatusBadge tone="muted">بدون ارسال خارجی</StatusBadge>
    </div>
    <div className="pa-composer-grid">
      <form className="grid gap-3" onSubmit={e=>{e.preventDefault();preview();}}>
        <label className="pa-field">عنوان
          <input className="glass-input" value={draft.title} maxLength={100} required onChange={e=>change('title',e.target.value)} placeholder="مثلاً امکانات تازه در پاتوق" disabled={busy}/>
        </label>
        <label className="pa-field">متن پیام
          <textarea aria-label="متن پیام" className="glass-input" value={draft.message} maxLength={900} rows={3} required onChange={e=>change('message',e.target.value)} placeholder="جزئیات اطلاعیه…" disabled={busy}/>
          <small>{draft.message.length.toLocaleString('fa-IR')} از ۹۰۰ نویسه</small>
        </label>
        <div className="pa-choice-grid">
          <label className="pa-field">مخاطب
            <select className="glass-input" value={draft.audience} onChange={e=>change('audience',e.target.value as Audience)} disabled={busy}>
              {Object.entries(audiences).map(([k,v])=><option key={k} value={k}>{v}</option>)}
            </select>
          </label>
          <label className="pa-field">انقضا بعد از انتشار
            <select className="glass-input" value={draft.duration_hours} onChange={e=>change('duration_hours',Number(e.target.value))} disabled={busy}>
              {Object.entries(durations).map(([k,v])=><option key={k} value={k}>{v}</option>)}
            </select>
          </label>
        </div>
        <label className="pa-field">سبک اطلاعیه
          <select className="glass-input" value={draft.tone} onChange={e=>change('tone',e.target.value as AnnouncementTone)} disabled={busy}>
            {Object.entries(ANNOUNCEMENT_TONES).map(([k,v])=><option key={k} value={k}>{v.label}</option>)}
          </select>
        </label>
        <GlassButton type="submit" disabled={busy||!draft.title.trim()||!draft.message.trim()}><Eye size={16}/>بررسی و آماده‌سازی انتشار</GlassButton>
        {prepared&&<div className="pa-confirm" role="status">
          <strong className="text-sm">تأیید نهایی</strong>
          <p className="text-xs leading-6">این اعلان برای {audiences[prepared.input.audience]} تا {durations[prepared.input.duration_hours]} پس از انتشار قابل مشاهده است. هر کاربر پس از بستن، دوباره آن را نمی‌بیند.</p>
          <div className="flex flex-wrap gap-2">
            <AmberButton type="button" onClick={()=>void publish()} disabled={busy}><Send size={16}/>{busy?'در حال ثبت…':'تأیید و انتشار پاپ‌آپ'}</AmberButton>
            <GlassButton type="button" onClick={()=>setPrepared(null)} disabled={busy}>لغو تأیید</GlassButton>
          </div>
        </div>}
        {error&&<p className="text-xs leading-6 text-[var(--danger)]" role="alert">{error}</p>}
      </form>
      <div className="grid gap-3">
        <p className="text-xs text-[var(--text-muted)]">پیش‌نمایش زنده (به هیچ کاربری ارسال نمی‌شود)</p>
        <div className="pa-preview">
          <AnnouncementCard item={draft}/>
          <div className="pa-actions">
            <span className="amber-cta flex items-center justify-center gap-2 rounded-xl p-3 text-sm"><CheckCircle2 size={16}/> متوجه شدم</span>
            <small>این پیام پس از خواندن دوباره نمایش داده نمی‌شود.</small>
          </div>
        </div>
      </div>
    </div>
    <div className="flex items-center justify-between gap-3 border-t border-[var(--glass-border)] pt-4">
      <h4 className="font-bold text-sm">تاریخچه انتشار</h4>
      <GlassButton onClick={()=>void load()} disabled={loading||busy}><RefreshCw size={14}/>تازه‌سازی</GlassButton>
    </div>
    {loading&&<p className="text-xs text-[var(--text-muted)]" role="status">خواندن تاریخچه…</p>}
    {listError&&<p className="text-xs text-[var(--danger)]" role="alert">{listError}</p>}
    {!loading&&!listError&&!history.length&&<p className="text-xs text-[var(--text-muted)]">هنوز هیچ پاپ‌آپی منتشر نشده است.</p>}
    <div className="pa-history">
      {history.map(item=><article key={item.id}>
        <div className="min-w-0 flex-1 space-y-1">
          <h4 dir="auto">{item.title}</h4>
          <small>{audiences[item.audience]} · {item.seen_count.toLocaleString('fa-IR')} مشاهده · {item.dismissed_count.toLocaleString('fa-IR')} بسته شده</small>
          <small className="block">انقضا: {stamp(item.expires_at)}</small>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge tone={active(item)?'success':'muted'}>{active(item)?'فعال':item.withdrawn_at?'متوقف شده':'منقضی'}</StatusBadge>
          {active(item)&&stagedWithdraw!==item.id&&<GlassButton disabled={busy} onClick={()=>setStagedWithdraw(item.id)}>توقف نمایش</GlassButton>}
          {active(item)&&stagedWithdraw===item.id&&<>
            <GlassButton disabled={busy} onClick={()=>void withdraw(item.id)} className="text-[var(--danger)]">تأیید توقف</GlassButton>
            <GlassButton disabled={busy} onClick={()=>setStagedWithdraw(null)}>لغو</GlassButton>
          </>}
        </div>
      </article>)}
    </div>
  </GlassCard>;
}
