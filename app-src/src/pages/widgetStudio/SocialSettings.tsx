import React from 'react';
import { ArrowUp, ArrowDown, Plus, Trash2 } from 'lucide-react';
import { socialPlatforms, socialModes, socialTransitions, socialLayouts, maxSocialAccounts, validSocialHandle, validSocialLabel } from '../../../../public/widget-engine/social.mjs';
import type {useStudio} from './useStudio';
type Studio=ReturnType<typeof useStudio>;
const platforms=socialPlatforms as Record<string,readonly [string,string]>;
type Account={platform:string;handle:string;label:string};
export function SocialSettings({studio:s}:{studio:Studio}){
  const c=s.draft,o=c.options;
  const accounts:Account[]=o.socialAccounts||[];
  const patch=(p:Record<string,any>)=>s.edit({options:{...o,...p}});
  const update=(i:number,p:Partial<Account>)=>patch({socialAccounts:accounts.map((a,j)=>i===j?{...a,...p}:a)});
  const move=(i:number,n:number)=>{
    const next=[...accounts];[next[i],next[n]]=[next[n],next[i]];patch({socialAccounts:next});
  };
  const modes={چرخشی:'یکی پس از دیگری، با تغییر خودکار',تکی:'فقط اولین حساب تکمیل‌شدهٔ فهرست',هم‌زمان:'همهٔ حساب‌ها در یک قاب'};
  return <>
    <details open className="ws-acc ws-data-section"><summary>حساب‌های شبکهٔ اجتماعی</summary><div className="ws-acc-body">
      <small>فقط نام کاربری عمومی یا نام نمایشی را وارد کنید؛ نیازی به لینک، رمز، ورود به حساب یا اتصال به پلتفرم نیست. ترتیب فهرست، ترتیب پخش است.</small>
      {!accounts.length&&<div className="ws-data-kpi"><strong>هنوز حسابی اضافه نشده</strong><span>در پیش‌نمایش نمونه‌های آزمایشی می‌بینید. در لینک OBS تا ثبت حساب واقعی نمایش خاموش است.</span></div>}
      {accounts.map((a,i)=><div key={i} className="ws-data-kpi ws-social-account">
        <div className="ws-social-account-head"><strong>حساب {i+1}</strong><span>{a.platform&&platforms[a.platform]?.[0]}</span><div className="ws-social-order">
          <button type="button" className="ws-button" disabled={i===0} aria-label={'انتقال حساب '+(i+1)+' به بالا'} onClick={()=>move(i,i-1)}><ArrowUp size={15}/></button>
          <button type="button" className="ws-button" disabled={i===accounts.length-1} aria-label={'انتقال حساب '+(i+1)+' به پایین'} onClick={()=>move(i,i+1)}><ArrowDown size={15}/></button>
          <button type="button" className="ws-button" aria-label={'حذف حساب '+(i+1)} onClick={()=>patch({socialAccounts:accounts.filter((_,j)=>j!==i)})}><Trash2 size={15}/></button>
        </div></div>
        <label>پلتفرم <select aria-label={'پلتفرم حساب '+(i+1)} value={a.platform} onChange={e=>update(i,{platform:e.target.value as Account['platform']})}>{Object.entries(platforms).map(([k,[name]])=><option key={k} value={k}>{name}</option>)}</select></label>
        <label>نام کاربری <input aria-label={'نام کاربری حساب '+(i+1)} autoComplete="off" dir="ltr" maxLength={64} placeholder="@username" value={a.handle} onChange={e=>{if(validSocialHandle(e.target.value))update(i,{handle:e.target.value})}}/></label>
        <small>بدون آدرس کامل یا فاصله؛ حروف، عدد، نقطه، خط تیره و زیرخط مجازند.</small>
        <label>نام نمایشی (اختیاری) <input aria-label={'نام نمایشی حساب '+(i+1)} autoComplete="off" dir="auto" maxLength={64} placeholder="مثلاً کانال اصلی من" value={a.label} onChange={e=>{if(validSocialLabel(e.target.value))update(i,{label:e.target.value})}}/></label>
      </div>)}
      <button type="button" className="ws-button" disabled={accounts.length>=maxSocialAccounts} onClick={()=>patch({socialAccounts:[...accounts,{platform:'instagram',handle:'',label:''}]})}><Plus size={16}/> افزودن حساب اجتماعی</button>
      <small>حداکثر {maxSocialAccounts} حساب؛ نام نمایشی یا نام کاربری باید تکمیل باشد تا آن حساب پخش شود.</small>
    </div></details>
    <details open className="ws-acc ws-data-section"><summary>حالت و حرکت نمایش</summary><div className="ws-acc-body">
      <div className="ws-data-presets" role="group" aria-label="حالت نمایش حساب‌ها">{socialModes.map(mode=><button type="button" key={mode} aria-pressed={o.socialMode===mode} onClick={()=>patch({socialMode:mode})}>{mode}</button>)}</div>
      <small>{modes[o.socialMode]}</small>
      {o.socialMode==='چرخشی'&&<>
        <label>فاصلهٔ تغییر (ثانیه)<input type="number" aria-label="فاصلهٔ تغییر حساب" min={2} max={60} value={o.socialInterval} onChange={e=>{const n=Number(e.target.value);if(Number.isInteger(n)&&n>=2&&n<=60)patch({socialInterval:n})}}/></label>
        <div className="ws-data-presets" role="group" aria-label="فاصلهٔ تغییر سریع">{[3,5,8,12,20].map(n=><button type="button" key={n} aria-pressed={o.socialInterval===n} onClick={()=>patch({socialInterval:n})}>{n} ثانیه</button>)}</div>
        <label>حرکت بین حساب‌ها<select value={o.socialTransition} onChange={e=>patch({socialTransition:e.target.value})}>{socialTransitions.map(x=><option key={x}>{x}</option>)}</select></label>
        <small>تنظیم کاهش حرکت ویجت، حرکت را خاموش می‌کند؛ تغییر حساب ادامه دارد.</small>
      </>}
      {o.socialMode==='هم‌زمان'&&<><label>چیدمان گروه<select value={o.socialLayout} onChange={e=>patch({socialLayout:e.target.value})}>{socialLayouts.map(x=><option key={x}>{x}</option>)}</select></label>
      {o.socialLayout==='عمودی'&&accounts.length>3&&<button type="button" className="ws-button" onClick={()=>s.edit({height:Math.max(c.height,accounts.length*85+110)})}>افزایش ارتفاع برای فهرست</button>}</>}
      <button role="switch" aria-checked={o.socialIcon} type="button" className="ws-toggle" onClick={()=>patch({socialIcon:!o.socialIcon})}>نمایش نشان پلتفرم<i/></button>
      <button role="switch" aria-checked={o.socialPlatform} type="button" className="ws-toggle" onClick={()=>patch({socialPlatform:!o.socialPlatform})}>نمایش نام پلتفرم<i/></button>
      <small>رنگ، فونت، اندازه و ظاهر قاب از زبانه‌های ظاهر و حرکت قابل تغییرند. تغییر تم حساب‌ها را پاک نمی‌کند.</small>
    </div></details>
  </>;
}
