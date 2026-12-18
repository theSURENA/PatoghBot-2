import {useState,useEffect,useCallback,useRef} from 'react';
import {requestApi} from '../../api/client';
import {PrivateInput} from '../../components/PrivateInput';
const btn='glass-btn rounded-xl px-3 py-2 disabled:opacity-50';
const input='glass-input rounded-xl px-3 py-2 min-w-0 max-w-full';
const fmt=(n?:number)=>n==null?'—':n.toLocaleString('fa-IR',{maximumFractionDigits:1});
export default function Panel() {
  const [state,update]=useState<any>();
  const [inventory,load]=useState<any>();
  const [error,fail]=useState('');
  const [link,save]=useState('');
  const [open,expand]=useState(false);
  const [busy,lock]=useState(false);
  const [feedback,show]=useState('');
  const seq=useRef(0);
  const refresh=useCallback(async (details=false)=>{
    const n=++seq.current;
    const r=await requestApi<any>('/api/obs/status',{cache:'no-store'});
    if(n!==seq.current)return;
    update(r.ok?r.data:null);
    fail(!r.ok?r.error||'وضعیت قابل دریافت نیست.':'');
    if(!r.data?.connected||!r.data.browser){load(null);return}
    if(details) {
      const info=await requestApi<any>('/api/obs/inventory',{cache:'no-store'});
      if(n!==seq.current)return;
      if(info.ok && info.data?.scenes)load(info.data);
      else {load(null);fail(info.error||'فهرست منابع در دسترس نیست.')}
    }
  },[]);
  useEffect(()=>{
    let timer:number;
    let stopped=false;
    const run=async()=>{
      if(!document.hidden)await refresh(open);
      if(!stopped)timer=window.setTimeout(run,open?6000:12000);
    };
    run();
    return ()=>{stopped=true;clearTimeout(timer)};
  },[refresh,open]);
  async function send(command:object,question?:string){
    if(busy || (question && !confirm(question)))return;
    lock(true);show('در انتظار پاسخ OBS…');
    const r=await requestApi<any>('/api/obs/control',{method:'POST',body:JSON.stringify(command)});
    show(r.ok && r.data?.ok?'OBS فرمان را تأیید کرد.':r.error||'پاسخ فرمان دریافت نشد.');
    await refresh(true);lock(false);
  }
  const m=state?.metrics,p=state?.platform,i=inventory;
  const button=(title:string,type:string,props={},ask=false)=><button className={btn} onClick={()=>send({type,...props},ask?title+' انجام شود؟':undefined)}>{title}</button>;
  const metrics=[
    ['بیت‌ریت OBS · kbps',fmt(m?.kbps)],['فریم افتاده',fmt(m?.dropped)],['FPS',fmt(m?.fps)],['CPU ٪',fmt(m?.cpu)],
    ['مدت پخش',m?.duration==null?'—':[Math.floor(m.duration/3600000),Math.floor(m.duration/60000)%60,Math.floor(m.duration/1000)%60].map(n=>String(n).padStart(2,'0')).join(':')],
    ['تأخیر تقریبی چت تا سرور',state?.chatMs==null?'—':fmt(state.chatMs)+' ms'],
    ['کیک',!p?'نامشخص':p.is_live?'زنده · '+fmt(p.viewers)+' بیننده':'آفلاین'],
    ['ضبط',!m?'—':m.paused?'مکث':m.record?'فعال':'خاموش']
  ];
  return <section className="glass-panel rounded-3xl p-4 text-sm space-y-3">
    <div className="flex flex-wrap justify-between items-center gap-3">
      <h3 className="font-bold">کنترل OBS و سلامت استریم</h3>
      <span className="text-[var(--accent-ink)]">{!state?'در انتظار وضعیت':!state.connected?'OBS متصل نیست':!state.browser?'فقط رابط اتوماسیون':!m?'دادهٔ سلامت نرسیده':m.reconnecting?'اتصال مجدد':m.live?'متصل · در حال پخش':'متصل · پخش خاموش'}</span>
      <button className={btn} onClick={()=>expand(!open)}>{open?'بستن کنترل‌ها':'کنترل و اتصال'}</button>
    </div>
    {state?.warning && <p role="alert" className="text-[var(--accent-ink)]">{state.warning}</p>}
    {error && <p role="alert">{error}</p>}
    {open && <>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">{metrics.map(([name,value])=><div key={name} className="rounded-xl bg-black/25 p-3">
        <small>{name}</small><strong className="block text-lg"><bdi>{value}</bdi></strong>
      </div>)}</div>
      {p && <small>آخرین وضعیت کیک · {new Date(p.updated_at).toLocaleString('fa-IR')}</small>}
      <small className="block">کیک بیت‌ریت پخش نمی‌دهد؛ بیت‌ریت از خروجی OBS اندازه‌گیری می‌شود و تأخیر چت تخمینی است.</small>
      <details className="space-y-3" open={!state?.connected}>
        <summary className="cursor-pointer">رابط خصوصی رایانهٔ پخش</summary>
        <p>لینک را در مرورگر رایانهٔ OBS با همین حساب باز کنید و آن برگه را باز نگه دارید. فرمان‌ها را از اینجا یا گوشی بفرستید. لینک و رمز را روی استریم نمایش ندهید.</p>
        <button disabled={busy} className={btn} onClick={async()=>{
          if(!confirm('لینک قبلی و اتصال فعلی باطل شوند؟'))return;
          lock(true);save('');
          const r=await requestApi<any>('/api/obs/link',{method:'POST',body:'{}'});
          if(r.data?.key)save(location.origin+'/app/#obs-link='+r.data.key);
          else show(r.error||'ساخت لینک انجام نشد.');
          lock(false);refresh();
        }}>ساخت یا تعویض لینک خصوصی</button>
        {link && <div className="flex flex-wrap gap-2"><PrivateInput value={link} readOnly dir="ltr" className={input} onFocus={e=>e.target.select()}/>
          <button className={btn} onClick={async()=>{try{await navigator.clipboard.writeText(link);show('لینک کپی شد.')}catch{show('کپی نشد. از فیلد خصوصی کپی کنید.')}}}>کپی لینک</button>
          <button className={btn} onClick={()=>window.open(link,'_blank','noopener,noreferrer')}>باز کردن رابط</button>
          <button className={btn} onClick={()=>save('')}>پنهان کردن لینک</button></div>}
      </details>
      <p role="status">{feedback}</p>
      {i && <fieldset disabled={busy} className="space-y-4 min-w-0">
        <div className="flex gap-2 flex-wrap">
          {m && <>{button(m.live?'پایان پخش':'شروع پخش','stream',{on:!m.live},true)}
            {button(m.record?'توقف ضبط':'شروع ضبط','record',{on:!m.record},true)}
            {m.record && <>{button(m.paused?'ادامه ضبط':'مکث ضبط','pauseRecord',{on:!m.paused})}{button('تقسیم فایل ضبط','split',{},true)}</>}</>}
          {i.replay!=null && button(i.replay?'توقف بازپخش':'فعال کردن بازپخش','replay',{on:!i.replay},true)}
          {i.replay && button('ذخیره بازپخش','saveReplay')}
          {i.camera!=null && button(i.camera?'قطع دوربین مجازی':'فعال کردن دوربین مجازی','camera',{on:!i.camera},true)}
          {button(i.studio?'خروج از حالت استودیو':'حالت استودیو','studio',{on:!i.studio})}
          <button className={btn} onClick={()=>refresh(true)}>بازخوانی</button>
        </div>
        <h4>روی آنتن · {i.scene} {i.studio && ' / پیش‌نمایش · '+i.preview}</h4>
        <div className="flex flex-wrap gap-2">{i.scenes.map((scene:string)=><button key={scene} className={btn} aria-pressed={scene===(i.studio?i.preview:i.scene)} onClick={()=>send({type:i.studio?'preview':'scene',scene})}>{scene}</button>)}</div>
        <div className="flex flex-wrap items-center gap-2">
          <select className={input} aria-label="ترنزیشن" value={i.transition} onChange={e=>send({type:'transition',name:e.target.value})}>{i.transitions.map(t=><option key={t}>{t}</option>)}</select>
          <form onSubmit={e=>{e.preventDefault();send({type:'duration',ms:Number(new FormData(e.currentTarget).get('ms'))})}}>
            <input name="ms" required type="number" min="50" max="20000" placeholder="میلی‌ثانیه" className={input+' w-28'}/><button className={btn}>تنظیم مدت</button>
          </form>{i.studio && button('انتقال به پخش','cut')}
        </div>
        <h4>منابع صحنه و میکسر</h4>
        {[...i.items,...i.mixer].map(s=><div key={s.id??s.name} className="rounded-xl bg-black/25 p-3 flex flex-wrap gap-2 items-center">
          <strong className="break-all">{s.name}</strong>
          {s.id!=null && <>{button(s.visible?'پنهان کردن':'نمایش منبع','item',{item:s.id,scene:i.scene,on:!s.visible})}
            {button(s.locked?'باز کردن قفل':'قفل منبع','lock',{item:s.id,scene:i.scene,on:!s.locked})}</>}
          {s.mute!=null && button(s.mute?'وصل صدا':'قطع صدا','mute',{source:s.name,on:!s.mute})}
          {s.volume!=null && <label>صدا · {fmt(s.volume)}٪ <input key={s.volume} type="range" defaultValue={s.volume} onPointerUp={e=>send({type:'volume',source:s.name,volume:+e.currentTarget.value})} onKeyUp={e=>{if(e.key.startsWith('Arrow'))send({type:'volume',source:s.name,volume:+e.currentTarget.value})}}/></label>}
          {s.filters?.map(f=><span key={f.name}>{button((f.on?'خاموش کردن ':'روشن کردن ')+f.name,'filter',{source:s.name,filter:f.name,on:!f.on})}</span>)}
          {s.media && ['PLAY','PAUSE','RESTART','STOP','NEXT','PREVIOUS'].map((mode,k)=><span key={mode}>{button(['پخش','مکث','از ابتدا','توقف','بعدی','قبلی'][k],'media',{source:s.name,mode})}</span>)}
        </div>)}
        <form className="flex gap-2 flex-wrap" onSubmit={e=>{e.preventDefault();const name=new FormData(e.currentTarget).get('key');send({type:'hotkey',name},'میانبر اجرا شود؟ '+name)}}>
          <select name="key" className={input} aria-label="میانبر" required>{i.hotkeys.map(k=><option key={k}>{k}</option>)}</select><button className={btn}>اجرای میانبر</button>
        </form>
      </fieldset>}
    </>}
  </section>
}
