import {SocialSettings} from './SocialSettings';
import React,{useState} from 'react';
import {Database} from 'lucide-react';
import {alerts,options,settings,digits, type Config} from './registry';
import {Fields,Special,Transfer} from './Catalog';
import type {useStudio} from './useStudio';
import {emptyVisible,emptyStatePatch,eventControls,hasTimeZone} from './controlPolicy';
import {alertRuleGroups,dataOwnsSpecial,dataSchema,eventTokens} from './dataPolicy';
import {goal,resetGoal,restoreGoal} from '../../../../public/widget-engine/goals.mjs';
import './data-settings.css';
type Studio=ReturnType<typeof useStudio>;
type Patch=(v:Partial<Config>)=>void;
function Section({title,hint,children,open=true}:{title:string;hint?:string;children:React.ReactNode;open?:boolean}){
  return <details className="ws-acc ws-data-section" open={open||undefined}><summary>{title}</summary><div className="ws-acc-body">{hint&&<small>{hint}</small>}{children}</div></details>;
}
function Toggle({label,on,change,disabled=false}:{label:string;on:boolean;change:(v:boolean)=>void;disabled?:boolean}){
  return <button type="button" className="ws-toggle" role="switch" aria-checked={on} disabled={disabled} onClick={()=>change(!on)}>{label}<i/></button>;
}
function Zone({studio:s}:{studio:Studio}){
  const c=s.draft;
  return <label>منطقهٔ زمانی<select dir="ltr" value={c.timeZone} onChange={e=>s.edit({timeZone:e.target.value})}>
    {[...new Set([c.timeZone,'Asia/Tehran','UTC',...(Intl.supportedValuesOf?.('timeZone')??[])])].map(z=><option key={z}>{z}</option>)}
  </select></label>;
}
function Mask({studio:s}:{studio:Studio}){
  const c=s.draft;
  if(!eventControls(s.widget.id,c.options).event||typeof c.options?.filter!=='string')return null;
  return <label>واژه‌های پوشانده‌شده (با ویرگول)<textarea rows={2} maxLength={320} value={c.options.filter}
    onChange={e=>s.edit({options:{...c.options,filter:e.target.value}})}/><small>عبارت‌های جداشده با «،» در متن رویداد با ستاره پنهان می‌شوند؛ این گزینه کل پیام را حذف نمی‌کند.</small></label>;
}
function QuickJump({onQuick,label}:{onQuick:()=>void;label:string}){
  return <button type="button" className="ws-link ws-data-jump" onClick={onQuick}>{label} ↗</button>;
}
function ChatData({studio:s,onQuick}:{studio:Studio;onQuick:()=>void}){
  const c=s.draft,l=c.layout;const patch=(p:Partial<Config['layout']>)=>s.edit({layout:{...l,...p}});
  const number=(n:number)=>digits(String(n),c.numerals);
  return <>
    <Section title="فیلتر و منبع پیام‌ها" hint="فقط پیام‌های واجد شرایط همان کانال دریافت می‌شوند. این تغییرات روی لینک موجود OBS پس از ذخیره اعمال می‌شود.">
      {([
        ['hideBot','پنهان کردن ربات‌ها'],['hideSystem','پنهان کردن پیام‌های سیستمی'],['hideLinks','پنهان کردن پیام‌های دارای لینک']
      ] as const).map(([key,label])=><Toggle key={key} label={label} on={l[key]===true} change={v=>patch({[key]:v})}/>)}
      <Mask studio={s}/>
      <Toggle label="نمایش نام و مبلغ حمایت در چت مستقل" on={l.showTips===true} change={v=>patch({showTips:v})}/>
      <small>فقط در منبع چت مستقل؛ متن خصوصی حمایت‌کننده هرگز نمایش داده نمی‌شود. حالت بررسی حمایت می‌تواند نمایش آن را محدود کند.</small>
      <QuickJump onQuick={onQuick} label={'تعداد پیام‌ها، پیشوند و پنهان کردن فرمان‌ها در تنظیمات سریع'}/>
      <button className="ws-link" type="button" onClick={()=>{if(confirm('فقط فیلترهای پیام به پیش‌فرض برگردند؟'))s.edit({options:{...c.options,filter:s.defaults.options.filter},layout:{...l,hideBot:!!s.defaults.layout.hideBot,hideSystem:!!s.defaults.layout.hideSystem,hideLinks:!!s.defaults.layout.hideLinks,showTips:!!s.defaults.layout.showTips}})}}>بازنشانی فقط فیلترهای این بخش</button>
    </Section>
    <Section title="اطلاعات پیام و نشان‌ها">
      <Toggle label="ساعت پیام" on={l.timestamps===true} change={v=>patch({timestamps:v})}/>
      {l.timestamps&&<Zone studio={s}/>}
      <Toggle label="پنهان کردن نام فرستنده" on={l.hideAuthor===true} change={v=>patch({hideAuthor:v})}/>
      <Toggle label="نمایش نشان‌های نقش‌ها" on={l.roles===true} change={v=>patch({roles:v})}/>
      <Toggle label="نمایش نشان استریمر مهمان" on={l.showGuestStreamer??l.roles===true} change={v=>patch({showGuestStreamer:v})}/>
      <small>نشان بنفش برای استریمر تأییدشده‌ای است که در کانال دیگری چت می‌کند؛ صاحب کانال و ربات شامل این نشان نیستند.</small>
      <Toggle label="نمایش نشان تاپ چتر"  on={l.showTopChatter===true} change={v=>patch({showTopChatter:v})}/>
      <small>تاپ چتر بر اساس فعالیت واقعی جلسهٔ پخش تعیین می‌شود؛ در نبود آمار جلسه، این نشان ظاهر نمی‌شود.</small>
      <label>شیوهٔ نمایش نشان<select value={l.badgeMode||'text'} onChange={e=>patch({badgeMode:e.target.value as 'text'|'icon'|'both'})} disabled={!l.roles&&!l.showTopChatter&&!(l.showGuestStreamer??l.roles)}>
        <option value="text">متن / نوشته</option><option value="icon">فقط آیکن</option><option value="both">آیکن و متن</option>
      </select></label>
      <label>ماندگاری پیام (ثانیه)<input dir="ltr" inputMode="numeric" type="number" min={0} max={600} value={l.lifetime||0}
        onChange={e=>{const n=Number(e.target.value);if(Number.isInteger(n)&&n>=0&&n<=600)patch({lifetime:n})}}/></label>
      <div className="ws-data-presets" role="group" aria-label="زمان ماندگاری پیام">{[0,15,30,60,120,300].map(n=><button key={n} type="button" aria-pressed={(l.lifetime||0)===n} onClick={()=>patch({lifetime:n})}>{n===0?'بدون انقضا':number(n)+' ثانیه'}</button>)}</div>
      <small>صفر یعنی پیام موجود به‌علت زمان حذف نمی‌شود؛ تعداد سطرها و بازپخش محدود همان منبع همچنان اعمال می‌شوند.</small>
    </Section>
  </>;
}
const tokenLabels:Record<string,string>={name:'نام',message:'پیام',amount:'مبلغ',count:'تعداد',months:'ماه',viewers:'بیننده',reward:'جایزه'};
function AlertData({studio:s}:{studio:Studio}){
  const c=s.draft,type=s.eventType,rule=c.rules?.[type],groups=alertRuleGroups(type,rule);
  const [line,setLine]=useState<'line1'|'line2'>('line1');
  const patch=(p:any)=>s.edit({rules:{...c.rules,[type]:{...rule,...p}}});
  const patchOpt=(p:any)=>s.edit({options:{...c.options,...p}});
  const label=alerts[type][0];
  const insert=(key:string)=>{
    const text=String(rule[line]||'');
    const token='{'+key+'}';
    const cap=line==='line1'?120:180;
    const next=text+(text?' ':'')+token;
    if(next.length<=cap)patch({[line]:next});
  };
  return <>
    <Section title="رویداد آلرت" hint="هر نوع رویداد پیکربندی مستقل دارد. فعلاً این نوع را ویرایش می‌کنید؛ انتخاب آن، رویداد زنده تولید نمی‌کند.">
      <label>رویداد آلرت<select value={type} onChange={e=>s.setEventType(e.target.value)}>{Object.entries(alerts).map(([key,a]:[string,any])=><option value={key} key={key}>{a[0]}</option>)}</select></label>
      <div className="ws-data-kpi"><strong>{label}</strong><span>{rule.enabled?'پخش این رویداد فعال است':'این رویداد غیرفعال است'}</span></div>
      <Fields schema={groups.main} values={rule} patch={patch}/>
      {((type!=='donation'&&rule.minAmount>0)||(!['sub','resub'].includes(type)&&rule.minMonths>0))&&<small role="status">آستانهٔ قبلی برای این نوع رویداد ذخیره شده است. برای جلوگیری از حذف ناخواسته، مقدار نامرتبط را صفر کنید.</small>}
    </Section>
    <Section title="متن و متغیرهای رویداد" hint="برای افزودن متغیر واقعی، یکی از خط‌ها را انتخاب کنید. متغیرها فقط با دادهٔ رویداد پر می‌شوند.">
      <div className="ws-data-presets" role="group" aria-label="خط مقصد متغیر">{(['line1','line2'] as const).map((key,i)=><button type="button" key={key} aria-pressed={line===key} onClick={()=>setLine(key)}>{i?'خط دوم':'خط اول'}</button>)}</div>
      <div className="ws-data-presets ws-data-tokens" aria-label="افزودن متغیر متن">{eventTokens(type).map(k=><button type="button" key={k} title={tokenLabels[k]} aria-label={'افزودن '+tokenLabels[k]+' به '+(line==='line1'?'خط اول':'خط دوم')} onClick={()=>insert(k)}><bdi dir="ltr">{'{'+k+'}'}</bdi><span>{tokenLabels[k]}</span></button>)}</div>
      <Fields schema={groups.text} values={rule} patch={patch}/>
    </Section>
    <Section title="قانون‌های مشترک تمام آلرت‌ها" open={false} hint="این تنظیمات روی صف آلرت یکپارچه اعمال می‌شوند، نه فقط رویداد انتخاب‌شده.">
      <Fields schema={{offline:options('W01').offline,rateLimit:options('W01').rateLimit}} values={c.options} patch={patchOpt}/>
      <Mask studio={s}/>
    </Section>
    <Section title="رسانه و صدای همین رویداد" open={false}>
      <Fields schema={groups.audio} values={rule} patch={patch}/>
      <Fields schema={groups.visual} values={rule} patch={patch}/>
    </Section>
    <Section title="منبع مستقل این رویداد" open={false} hint="این لینک اختیاری فقط رویداد انتخاب‌شده را پخش می‌کند. لینک کلی ویجت دست‌نخورده می‌ماند.">
      <button type="button" className="ws-button" disabled={s.demo} onClick={()=>s.copy(false,true)}>کپی لینک فقط برای {label}</button>
      <button type="button" className="ws-link" disabled={s.demo} onClick={()=>{if(confirm('لینک تکی این رویداد لغو شود؟')&&confirm('لینک قدیمی دیگر کار نخواهد کرد. لینک جدید بگیریم؟'))s.copy(true,true)}}>چرخش لینک تکی این رویداد</button>
      <button type="button" className="ws-link" onClick={()=>{if(confirm('فقط تنظیمات '+label+' به پیش‌فرض برگردد؟'))s.edit({rules:{...c.rules,[type]:settings('W01').rules[type]}})}}>بازنشانی فقط همین رویداد</button>
    </Section>
  </>;
}
function GoalData({studio:s,onQuick}:{studio:Studio;onQuick:()=>void}){
  const c=s.draft,o=c.options;
  const saved=s.document?.config?.options;
  const total=typeof s.status?.total==='number'&&Number.isFinite(s.status.total)?s.status.total:undefined;
  const fresh=s.demo||(!s.offline&&total!==undefined);
  const schema=dataSchema(s.widget.id,o,c.layout,c.theme);
  delete schema.source;
  const patch=(p:any)=>s.edit({options:{...o,...p}});
  const result=saved&&(saved.source==='دستی'||total!==undefined)?goal(saved,total??0):undefined;
  const setSource=(source:string)=>{
    if(source===o.source)return;
    if(!fresh&&source!=='دستی')return;
    if(!confirm('با تغییر منبع، شمارش از مبنای تازه آغاز می‌شود. هدف و همهٔ تم‌ها باقی می‌مانند. برای بازگرداندن مبنای قدیمی از تاریخچهٔ نسخه استفاده کنید.'))return;
    patch({source,baseline:source==='دستی'?0:total??0,count:0,priorBaseline:0,priorCount:0,resetAt:0});
  };
  return <>
    <Section title="منبع و میزان پیشرفت">
      <label>منبع<select value={o.source} onChange={e=>setSource(e.target.value)} disabled={!fresh}>{options(s.widget.id).source[1].map((source:string)=><option key={source}>{source}</option>)}</select></label>
      {o.source==='دستی'?<small>در حالت دستی فقط اصلاح دستی تعیین‌کنندهٔ مقدار است.</small>:<small>شمارنده از رویدادهای ثبت‌شده برای خود همین منبع دریافت می‌شود؛ آمار همهٔ تاریخچهٔ کانال نیست.</small>}
      <div className="ws-data-kpi"><strong>{s.demo?'پیش‌نمایش آزمایشی':result?digits(String(result.amount),c.numerals)+' / '+digits(String(result.target),c.numerals):'شمارنده در دسترس نیست'}</strong>{!s.demo&&result&&<span>{s.offline?'آخرین مقدار دریافت‌شده':'آخرین مقدار نسخهٔ ذخیره‌شده'} · {digits(String(result.pct),c.numerals)}٪</span>}</div>
      <QuickJump onQuick={onQuick} label="هدف، اصلاح دستی و نمایش درصد در تنظیمات سریع"/>
      {(!s.demo&&saved?.source!==o.source)&&<small>مبنای منبع جدید در پیش‌نویس ثبت شده است؛ پس از ذخیره و بازخوانی، شمارش تازه شروع می‌شود.</small>}
      <button type="button" className="ws-button" disabled={!fresh||s.busy} onClick={()=>{if(confirm('فقط مبنای این هدف از صفر شروع شود؟ داده‌ای حذف نخواهد شد.'))patch(saved?.source!==o.source?{baseline:o.source==='دستی'?0:total??0,count:0,priorBaseline:0,priorCount:0,resetAt:0}:resetGoal(o,total??0))}}>شروع دوبارهٔ هدف</button>
      {restoreGoal(o)&&<button type="button" className="ws-link" onClick={()=>patch(restoreGoal(o))}>برگرداندن مبنای قبلی</button>}
      <small>این تغییرات تا ذخیره تأیید نمی‌شوند. بازگرداندن مبنای آخرین شروع دوباره تا ۳۰ روز ممکن است.</small>
    </Section>
    <Section title="رسیدن به هدف و مرحله‌ها">
      <Fields schema={schema} values={o} patch={patch}/>
    </Section>
  </>;
}
function sourceHint(id:string){
  if(id==='W06')return 'برچسب‌ها از رویدادهای اخیر یا گزارش واقعی همان کانال ساخته می‌شوند.';
  if(id==='W10')return 'پیام ثابت، کلیدواژه و پین اتاق کنترل سه حالت مستقل هستند.';
  if(id==='W19')return 'نظرسنجی موجود در کانال اولویت دارد؛ در نبود آن از گزینه‌های دستی استفاده می‌شود.';
  if(id==='W20')return 'قرعه‌کشی موجود در کانال اولویت دارد؛ فهرست و قرعهٔ دستی جایگزین هستند.';
  if(id==='W23')return 'عنوان آهنگ فعلی صف پخش اولویت دارد؛ در نبود رویداد، فهرست دستی استفاده می‌شود.';
  if(id.startsWith('W17'))return 'زمان‌سنج نوع انتخاب‌شده و وضعیت آغاز ذخیره‌شده را دنبال می‌کند.';
  return 'فیلدهای مرتبط با همین نوع ویجت از قرارداد واقعی منبع و موتور نمایش خوانده می‌شوند.';
}
export function DataSettingsPanel({studio:s,onQuick}:{studio:Studio;onQuick:()=>void}){
  const c=s.draft,id=s.widget.id,chat=['W09','W38'].includes(id);
  const quick=['W00','W01','W05','W05b','W05c','W05d','W05e','W09','W17a','W38'].includes(id);
  return <div className="ws-data-panel" aria-label="تنظیمات دادهٔ ویجت">
    <div className="ws-data-intro"><Database size={21}/><div><h4>داده و محتوای ویجت</h4><p>{s.demo?'تنظیمات آزمایشی است و به پخش واقعی وصل نیست.':'تنظیم داده‌های همین منبع؛ نمایش نمونهٔ پیش‌نمایش با آمار زنده فرق دارد.'}</p></div></div>
    {id==='W46'?<SocialSettings studio={s}/>:id==='W01'?<AlertData studio={s}/>:chat?<ChatData studio={s} onQuick={onQuick}/>:id.startsWith('W05')?<GoalData studio={s} onQuick={onQuick}/>:dataOwnsSpecial(id)?
      <Section title="منبع و تنظیمات اختصاصی" hint={sourceHint(id)}><Special studio={s}/>{id==='W17a'&&<QuickJump onQuick={onQuick} label="مدت، آغاز، پایان و ساعت هدف در تنظیمات سریع"/>}<Mask studio={s}/>{hasTimeZone(id,c.options?.timer,c.options?.trigger,false)&&<Zone studio={s}/>}</Section>
      :<Section title="منبع این ویجت" hint={id==='W00'?'متن و عنوان خوشامد از تنظیمات سریع کنترل می‌شوند.':'ابزار یا صحنهٔ اختصاصی این ویجت در زبانهٔ اول قرار دارد.'}><QuickJump onQuick={onQuick} label="تنظیمات اختصاصی ویجت"/><Mask studio={s}/></Section>}
    <Section title="متن پیش‌فرض و قالب نمایش" open={false}>
      {(!quick||id==='W01')&&<label>عنوان پیش‌فرض<input maxLength={64} value={c.title} onChange={e=>s.edit({title:e.target.value})}/></label>}
      {id!=='W00'&&<label>زیرنویس پیش‌فرض<input maxLength={240} value={c.subtitle} onChange={e=>s.edit({subtitle:e.target.value})}/></label>}
      <label>اعداد<select value={c.numerals} onChange={e=>s.edit({numerals:e.target.value})}><option value="fa">فارسی</option><option value="en">لاتین</option></select></label>
      <Toggle on={emptyVisible(c)} label="نمایش ویجت در حالت خالی" change={visible=>s.edit(emptyStatePatch(visible))}/>
    </Section>
    <Transfer studio={s}/>
  </div>;
}
