import React,{useState} from 'react';
import {AmberButton} from '../components/ui/GlassPrimitives';
import {formatToman,gifCriteria} from '../utils/formatters';
import type {GifDonationTier,GifRuleCriteria,GifRuleMode} from '../types/patogh';

export const modeLabels:Record<GifRuleMode,string>={exact:'مبلغ دقیق',between:'بین دو مبلغ',minimum:'حداقل مبلغ',maximum:'حداکثر مبلغ',any:'هر مبلغ',fallback:'پیش‌فرض (اگر هیچ قانون دیگری نبود)'};
export const providerLabels={any:'همه درگاه‌ها',donofa:'دونوفا',reymit:'ریمیت',foreign:'حمایت ارزی مستقیم'};
export const messageLabels={any:'مهم نیست',present:'پیام داشته باشد',absent:'بدون پیام',contains:'شامل عبارت مشخص'};
export function boundsLabel(t:GifDonationTier) {
  switch(gifCriteria(t).mode) {
    case 'exact': return 'دقیقاً '+formatToman(t.minAmount);
    case 'minimum': return 'از '+formatToman(t.minAmount)+' به بالا';
    case 'maximum': return 'تا '+formatToman(t.maxAmount??0);
    case 'any':return 'هر مبلغ معتبر';
    case 'fallback':return 'فقط اگر هیچ قانون دیگری تطبیق نداشت';
    default:return formatToman(t.minAmount)+' تا '+formatToman(t.maxAmount??0);
  }
}
function parseAmount(value:string) {
  const normalized=value.replace(/[۰-۹]/g,c=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(c))).replace(/[٠-٩]/g,c=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(c))).replace(/[٬,\s]/g,'');
  if(!/^\d+$/.test(normalized))return NaN;
  return Number(normalized);
}
export function GifRuleForm({initial,tiers,onSave,label}:{
  initial?:GifDonationTier;tiers:GifDonationTier[];
  onSave:(title:string,min:number,max:number|null,criteria:GifRuleCriteria)=>Promise<boolean>;label:string;
}) {
  const starting=initial?gifCriteria(initial):{mode:'exact',priority:0,provider:'any',messageMode:'any',messageText:''};
  const [title,setTitle]=useState(initial?.title??'');
  const [criteria,setCriteria]=useState<GifRuleCriteria>(starting);
  const [amount,setAmount]=useState(String(initial?(starting.mode==='maximum'?initial.maxAmount??0:initial.minAmount):100000));
  const [max,setMax]=useState(initial?.maxAmount==null?'':String(initial.maxAmount));
  const [error,setError]=useState(''),[busy,setBusy]=useState(false);
  const patch=(p:Partial<GifRuleCriteria>)=>setCriteria(c=>({...c,...p}));
  const needsAmount=!['any','fallback'].includes(criteria.mode);
  const save=async(e:React.FormEvent)=>{
    e.preventDefault();setError('');
    if(!title.trim())return setError('عنوان قانون لازم است.');
    const n=needsAmount?parseAmount(amount):0;
    const min=criteria.mode==='maximum'?0:n;
    const end=criteria.mode==='exact'||criteria.mode==='maximum'?n:criteria.mode==='between'?parseAmount(max):null;
    if(!Number.isSafeInteger(min)||min<0||min>1e12||(needsAmount&&(!Number.isSafeInteger(n)||n<=0))||
      (end!=null&&(!Number.isSafeInteger(end)||end<min||end>1e12)))return setError('مبلغ صحیح، مثبت و حداکثر یک تریلیون تومان وارد کنید؛ سقف نباید کمتر از کف باشد.');
    if(criteria.mode==='fallback'&&tiers.some(t=>t.id!==initial?.id&&gifCriteria(t).mode==='fallback'))return setError('فقط یک قانون پیش‌فرض قابل تعریف است.');
    if(criteria.messageMode==='contains'&&!criteria.messageText.trim())return setError('عبارت مورد جستجو را وارد کنید.');
    if(!Number.isSafeInteger(criteria.priority)||criteria.priority < -1000||criteria.priority>1000)return setError('اولویت باید عدد صحیح بین ۱۰۰۰- و ۱۰۰۰ باشد.');
    setBusy(true);
    try{
      const ok=await onSave(title.trim(),min,end,criteria);
      if(ok&&!initial)setTitle('');
      if(!ok)setError('ذخیره تایید نشد. پیام خطا را بررسی کنید.');
    }catch{setError('ذخیره ناموفق بود. دوباره تلاش کنید.');}finally{setBusy(false);}
  };
  return <form onSubmit={save} className="space-y-3 text-xs">
    <label className="block">عنوان قانون<input required maxLength={100} value={title} onChange={e=>setTitle(e.target.value)} className="glass-input w-full px-3 py-2" placeholder="مثلاً دونیت رند ۱۰۰ هزار"/></label>
    <label className="block">نوع شرط<select aria-label="نوع شرط" className="glass-input w-full px-3 py-2" value={criteria.mode} onChange={e=>{const mode=e.target.value as GifRuleMode;patch(mode==='fallback'?{mode,provider:'any',messageMode:'any',messageText:''}:{mode});}}>{Object.entries(modeLabels).map(([v,n])=><option key={v} value={v}>{n}</option>)}</select></label>
    {needsAmount&&<div className={'grid gap-2 '+(criteria.mode==='between'?'grid-cols-2':'grid-cols-1')}>
      <label>{criteria.mode==='between'?'کف مبلغ':criteria.mode==='maximum'?'سقف مبلغ':'مبلغ'} (تومان)<input inputMode="numeric" value={amount} onChange={e=>setAmount(e.target.value)} className="glass-input w-full px-3 py-2 tabular-nums"/></label>
      {criteria.mode==='between'&&<label>سقف مبلغ (تومان)<input inputMode="numeric" value={max} onChange={e=>setMax(e.target.value)} className="glass-input w-full px-3 py-2 tabular-nums"/></label>}
    </div>}
    {criteria.mode!=='fallback'&&<details className="glass-panel p-3 space-y-3" open={criteria.provider!=='any'||criteria.messageMode!=='any'||criteria.priority!==0?true:undefined}>
      <summary className="cursor-pointer font-bold">شرط‌های بیشتر و اولویت</summary>
      <label className="block">منبع حمایت<select aria-label="منبع حمایت" className="glass-input w-full p-2" value={criteria.provider} onChange={e=>patch({provider:e.target.value as GifRuleCriteria['provider']})}>{Object.entries(providerLabels).map(([v,n])=><option key={v} value={v}>{n}</option>)}</select></label>
      <label className="block">متن پیام<select aria-label="متن پیام" className="glass-input w-full p-2" value={criteria.messageMode} onChange={e=>patch({messageMode:e.target.value as GifRuleCriteria['messageMode']})}>{Object.entries(messageLabels).map(([v,n])=><option key={v} value={v}>{n}</option>)}</select></label>
      {criteria.messageMode==='contains'&&<label className="block">عبارت مورد نظر<input className="glass-input w-full p-2" maxLength={100} value={criteria.messageText} onChange={e=>patch({messageText:e.target.value})}/></label>}
      <label className="block">اولویت (بیشتر = زودتر)<input type="number" step={1} min={-1000} max={1000} value={criteria.priority} onChange={e=>patch({priority:Number(e.target.value)})} className="glass-input w-full p-2"/></label>
      <p className="text-[var(--text-secondary)]">همه شرط‌ها باید برقرار باشند. برای اولویت مساوی، کف بیشتر و سپس قانون قدیمی‌تر برنده است.</p>
    </details>}
    <p className="text-[var(--text-muted)]">مبلغ به تومان محاسبه می‌شود؛ حمایت ارزی بر اساس معادل ثبت‌شدهٔ تومان است. هیچ نرخی در این فرم محاسبه نمی‌شود.</p>
    {error&&<p role="alert" className="text-[var(--danger)]">{error}</p>}
    <AmberButton type="submit" className="w-full text-xs" disabled={busy}>{busy?'در حال ذخیره…':label}</AmberButton>
  </form>;
}
