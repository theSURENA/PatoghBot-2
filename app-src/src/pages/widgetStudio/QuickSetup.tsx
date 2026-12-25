import React from 'react';
import { Check, ChevronLeft, Palette, Sparkles } from 'lucide-react';
import { applyThemeToConfig, getTheme, settings, type Config } from './registry';
import type { ScenePack } from './scenePacks';
import type { useStudio } from './useStudio';

type Studio = ReturnType<typeof useStudio>;
const favorites = ['amber', 'persian-garden', 'synthwave-sunset', 'iran-minimal', 'winter-frost', 'sumi-ink'];

// A pack is a draft of ONE source. Never write to the channel's individual sources.
export function packDraft(pack:ScenePack):Partial<Config> {
  return {
    theme:pack.theme, width:1920, height:1080,
    layers:pack.items.map(({kind, nameFa, model, ...rect})=>{
      const config=applyThemeToConfig(settings(kind), pack.theme);
      return {kind,preset:true,name:nameFa,...rect,hidden:false,locked:false,group:0,
        config:{...config,layout:{...config.layout,model}}};
    })
  };
}
export function QuickSetup({studio:s, advanced}:{studio:Studio; advanced:()=>void}) {
  const c=s.draft, id=s.widget.id;
  const isGoal=id.startsWith('W05');
  const fields=isGoal?['target','count']:id==='W09'||id==='W38'?['limit']:[];
  return <div className="quick-setup">
    <label>عنوان روی تصویر<input value={c.title} maxLength={64} onChange={e=>s.edit({title:e.target.value})}/></label>
    {id==='W00' && <label>متن کوتاه<input value={c.subtitle} maxLength={100} onChange={e=>s.edit({subtitle:e.target.value})}/></label>}
    {fields.map(key=> typeof c.options?.[key]==='number' &&
      <label key={key}>{key==='target'?'هدف':key==='count'?'اصلاح دستی':'تعداد پیام‌ها'}
        <input dir="ltr" inputMode="numeric" type="number" min={key==='count'?-1e12:1} max={key==='limit'?30:1e12} value={c.options[key]??''}
          onChange={e=>s.edit({options:{...c.options,[key]:Number(e.target.value)}})}/>
      </label>)}
    {id==='W01' && <label>رویداد برای پیش‌نمایش
      <select value={s.eventType} onChange={e=>s.setEventType(e.target.value)}>
        {Object.entries({follow:'دنبال‌کننده',donation:'دونیت',sub:'اشتراک',gift:'اشتراک هدیه',raid:'رید'}).map(([k,v])=><option key={k} value={k}>{v}</option>)}
      </select></label>}
    {id==='W17a' && <>
      <label>مدت شمارش (ثانیه)
        <input type="number" dir="ltr" min={1} max={86400} inputMode="numeric" value={c.options.seconds||''}
          onChange={e=>s.edit({options:{...c.options,seconds:Number(e.target.value)}})}/>
      </label>
      <div className="pb-segmented" role="group" aria-label="مدت شمارش">{[60,300,600,900].map(seconds=>
        <button type="button" key={seconds} aria-pressed={c.options.seconds===seconds}
          onClick={()=>s.edit({options:{...c.options,seconds,start:0,elapsed:0,trigger:'باز شدن منبع'}})}>
          {(seconds/60).toLocaleString('fa-IR')} دقیقه
        </button>)}</div>
      <label>شروع شمارش
        <select value={c.options.trigger} onChange={e=>s.edit({options:{...c.options,trigger:e.target.value,elapsed:0,start:0}})}>
          <option>باز شدن منبع</option><option>دستی</option>
          {c.options.trigger==='ساعت هدف' && <option>ساعت هدف</option>}
        </select>
      </label>
      {c.options.trigger==='دستی' && <button className="ws-button" type="button" onClick={()=>s.edit({options:{...c.options,start:Date.now(),elapsed:0}})}>شروع مجدد از الان</button>}
      <label>پایان شمارش<input value={c.options.finish} maxLength={90} onChange={e=>s.edit({options:{...c.options,finish:e.target.value}})}/></label>
    </>}
    <div className="pb-card-head"><h3><Palette/> یک ظاهر انتخاب کن</h3></div>
    <div className="quick-colors">{favorites.map(key=>{
      const t=getTheme(key);
      if(!t)return null;
      return <button type="button" key={key} aria-pressed={c.theme===t.id} onClick={()=>s.edit(applyThemeToConfig(c,t))}>
        <span style={{background:'linear-gradient(120deg,'+t.dark.bg+' 50%,'+t.dark.accent+' 51% 76%,'+t.dark.secondary+' 77%)'}}/>
        {t.nameFa}{c.theme===t.id&&<Check size={14}/>}
      </button>;
    })}</div>
    <label>رنگ اصلی<input type="color" value={c.accent==='inherit'?c.colors?.accent||'#f5b544':c.accent}
      onChange={e=>s.edit({accent:e.target.value,colors:{...c.colors!,accent:e.target.value,progress:e.target.value}})}/></label>
    <div className="ws-pair">
      <label>اندازهٔ نوشته<input type="range" min={12} max={72} value={c.textSize} onChange={e=>s.edit({textSize:+e.target.value})}/></label>
      <label>پس‌زمینه<select value={c.style} onChange={e=>s.edit({style:e.target.value})}>
        {Object.entries({glass:'شیشه‌ای',clean:'ساده',bare:'شفاف',block:'توپر',pill:'گرد'}).map(([k,v])=><option key={k} value={k}>{v}</option>)}
      </select></label>
    </div>
    <button className="ws-link" type="button" onClick={advanced}><Sparkles/> تنظیمات کامل {s.widget.title}<ChevronLeft/></button>
  </div>
}
