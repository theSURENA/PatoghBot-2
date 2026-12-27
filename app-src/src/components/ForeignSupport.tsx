import {useState} from 'react';
import type {DonationRecord} from '../types/patogh';
import {requestApi} from '../api/client';
import {usePatogh} from '../context/PatoghContext';
import {PrivateInput} from './PrivateInput';

export function Receipt({item}:{item?:DonationRecord}) {
  if(!item?.currency) return null;
  return <div className="text-xs leading-6 text-[var(--accent-ink)]">
    <bdi dir="ltr">{item.original_amount} {item.currency}</bdi> · تقریباً {item.amount.toLocaleString('fa-IR')} تومان
    {item.rate_toman!=null && <div className="text-[var(--text-secondary)]">نرخ هر واحد {item.rate_toman.toLocaleString('fa-IR')} تومان
      {item.rate_source&&<> · <bdi>{item.rate_source}</bdi></>}{!!item.rate_at&&Number.isFinite(new Date(item.rate_at).getTime())&&<> · {new Date(item.rate_at).toLocaleString('fa-IR',{timeZone:'Asia/Tehran'})}</>}</div>}
  </div>
}
export function ForeignSupport() {
  const {refreshControlRoom}=usePatogh();
  const [key,setKey]=useState('');
  const [busy,lock]=useState(false);
  const [status,show]=useState('');
  const path='/api/donations/foreign';
  return <details className="glass-panel rounded-3xl p-5 text-sm space-y-3">
    <summary className="cursor-pointer text-[var(--accent-ink)]">ثبت حمایت ارزی</summary>
    <p>فقط رسید قطعی را ثبت کنید. پرداخت اینجا انجام نمی‌شود. ثبت، آلرت و اتوماسیون را فعال می‌کند. تبدیل تقریبی با نرخ زمان ثبت ثابت می‌ماند.</p>
    <form className="grid sm:grid-cols-2 gap-3" onSubmit={async e=>{
      e.preventDefault();
      if(busy)return;
      const form=e.currentTarget;
      const fields=Object.fromEntries(new FormData(form));
      lock(true); show('');
      const saved=await requestApi<DonationRecord>(path,{method:'POST',body:JSON.stringify(fields)});
      const read=saved.ok ? await requestApi<{items:DonationRecord[]}>('/api/donations',{cache:'no-store'}) : null;
      const row=read?.data?.items.find(r=>r.id===saved.data?.id && r.currency===fields.currency && r.amount===saved.data?.amount);
      if(row) {
        await refreshControlRoom();
        show('رسید تأیید شد · تقریباً '+row.amount.toLocaleString('fa-IR')+' تومان');
        form.reset();
      } else show(saved.error || 'بازخوانی انجام نشد. برای بررسی دوباره از همان شناسه استفاده کنید.');
      lock(false);
    }}>
      <input className="glass-input rounded-xl p-3" name="id" placeholder="شناسه یکتای رسید" required maxLength={150}/>
      <input className="glass-input rounded-xl p-3" name="donor" placeholder="نام حامی" maxLength={60}/>
      <input className="glass-input rounded-xl p-3" inputMode="decimal" dir="ltr" name="amount" placeholder="مبلغ اصلی" required/>
      <select className="glass-input rounded-xl p-3" name="currency" aria-label="ارز">{['USD','EUR','GBP','CAD','AED','TRY','USDT','BTC','ETH'].map(c=><option key={c}>{c}</option>)}</select>
      <input className="glass-input rounded-xl p-3" name="message" placeholder="پیام حامی" maxLength={300}/>
      <button className="glass-btn rounded-xl p-3" disabled={busy}>ثبت رسید دریافتی</button>
    </form>
    <details><summary className="cursor-pointer">وب‌هوک خصوصی رسیدهای تأییدشده</summary>
      <p>کلید را فقط در سرور مورد اعتماد نگه دارید. ساخت کلید، قبلی را باطل می‌کند. کلید فقط همین بار نمایش داده می‌شود.</p>
      <code className="block break-all text-left" dir="ltr">POST {location.origin}/hooks/support<br/>Authorization: Bearer KEY<br/>JSON · id, currency, amount, donor, message</code>
      <button disabled={busy} className="glass-btn rounded-xl p-2" onClick={async()=>{
        if(!confirm('کلید قبلی باطل شود؟'))return;
        lock(true); setKey('');
        const res=await requestApi<{key:string}>(path+'/key',{method:'POST',body:'{}'});
        if(res.data?.key)setKey(res.data.key); else show(res.error||'ساخت کلید انجام نشد.');
        lock(false);
      }}>ساخت و تعویض کلید</button>
      {key && <PrivateInput readOnly value={key} className="glass-input rounded-xl p-2 min-w-0" onFocus={e=>e.target.select()}/>}
    </details>
    <p role="status">{status}</p>
  </details>
}
