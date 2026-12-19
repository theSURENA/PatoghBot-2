import {useEffect,useRef,useState} from 'react';
import {requestApi} from '../../api/client';
import {connect} from './bridge';
import {PrivateInput} from '../../components/PrivateInput';

export default function Link({token}:{token:string}) {
  const stop=useRef<()=>void>(null);
  const local=useRef<any>(null);
  const [status,show]=useState('');
  const [active,set]=useState(false);
  const [types,list]=useState<string[]>([]);
  const [output,result]=useState('');
  const [port,setPort]=useState(()=>{try{return localStorage.getItem('patogh_obs_port')||'4455'}catch{return '4455'}});
  useEffect(()=>()=>stop.current?.(),[]);
  return <main dir="rtl" className="max-w-xl mx-auto p-5 space-y-5">
    <section className="glass-panel p-5 rounded-3xl space-y-4">
      <h1 className="text-xl font-bold text-[var(--accent-ink)]">اتصال محلی OBS</h1>
      <ol className="text-sm leading-7 text-[var(--text-secondary)] space-y-1">
        <li>۱. در OBS از منوی Tools گزینهٔ WebSocket Server Settings را باز و Enable را بزنید.</li>
        <li>۲. رمز همان صفحه را اینجا وارد کنید؛ رمز فقط در حافظهٔ همین برگه می‌ماند و روی سرور ذخیره نمی‌شود.</li>
        <li>۳. این برگه را باز نگه دارید و از بخش «کنترل OBS» سایت یا گوشی فرمان بدهید.</li>
      </ol>
      <p className="text-xs text-[var(--text-muted)]">در همین مرورگر باید وارد حساب صاحب کانال باشید.</p>
      {active?<button className="glass-btn p-3 rounded-xl" onClick={()=>stop.current?.()}>قطع اتصال</button>:<form className="space-y-3" onSubmit={async e=>{
        e.preventDefault();
        const fields=new FormData(e.currentTarget);
        set(true); show('در حال بررسی لینک…');
        const r=await requestApi<{ok:boolean}>('/api/obs/verify',{method:'POST',body:JSON.stringify({key:token})});
        if(!r.data?.ok){set(false);show(r.error||'لینک معتبر نیست.');return}
        try {
          show('در حال اتصال به OBS…');
          stop.current=connect(token,Number(fields.get('port')),String(fields.get('password')),async (message,call)=>{
            show(message);set(!!call);local.current=call;result('');list([]);
            if(call) {
              const version=await call('GetVersion').catch(()=>null);
              if(local.current===call)list(version?.availableRequests?.sort() || []);
            }
          });
        } catch {set(false);show('اتصال محلی در این مرورگر مجاز نیست.')}
      }}>
        <details><summary className="cursor-pointer text-xs text-[var(--text-muted)]">درگاه پیشرفته (پیش‌فرض 4455)</summary>
        <label className="block mt-2">درگاه محلی <input name="port" className="glass-input rounded-xl p-2" type="number" value={port} onChange={e=>{setPort(e.target.value);try{localStorage.setItem('patogh_obs_port',e.target.value)}catch{}}} min="1" max="65535" required/></label></details>
        <PrivateInput name="password" placeholder="رمز وب‌سوکت OBS (اگر رمز گذاشته‌اید)" className="glass-input rounded-xl p-3 min-w-0 flex-1"/>
        <button className="glass-btn p-3 rounded-xl">اتصال به OBS</button>
      </form>}
      <p role="status">{status}</p>
      <a className="block text-[var(--accent-ink)]" href="/#/obs" target="_blank" rel="noreferrer">کنترل OBS در برگهٔ دیگر</a>
      <button onClick={()=>{stop.current?.();location.replace('/app/#/obs');location.reload()}}>خروج از رابط و بازگشت</button>
    </section>
    {types.length>0 && <details className="glass-panel p-5 rounded-3xl space-y-3" onToggle={e=>{if(!e.currentTarget.open)result('')}}>
      <summary>کنسول پیشرفتهٔ محلی · {types.length} درخواست</summary>
      <p>فهرست از همین نسخهٔ OBS خوانده شده. پاسخ‌ها ممکن است محرمانه باشند. هنگام اشتراک صفحه این بخش را ببندید.</p>
      <a className="text-[var(--accent-ink)]" rel="noreferrer" target="_blank" href="https://github.com/obsproject/obs-websocket/blob/master/docs/generated/protocol.md">پارامترهای درخواست</a>
      <form className="space-y-3" onSubmit={async e=>{
        e.preventDefault();
        const f=new FormData(e.currentTarget),method=String(f.get('method'));
        try {
          const data=JSON.parse(String(f.get('json')));
          if(!method.startsWith('Get') && !confirm('این فرمان ممکن است تغییر برگشت‌ناپذیر ایجاد کند. اجرا شود؟ '+method))return;
          const response=await local.current(method,data);
          result(JSON.stringify(response,null,2));
        } catch(error){result(String(error))}
      }}>
        <select className="glass-input w-full p-2 rounded-xl" dir="ltr" name="method" defaultValue="GetVersion">{types.map(t=><option key={t}>{t}</option>)}</select>
        <textarea name="json" dir="ltr" className="glass-input w-full rounded-xl p-2" defaultValue="{}"/>
        <button className="glass-btn p-2 rounded-xl">اجرای محلی</button>
      </form>
      {output && <><pre className="overflow-auto max-h-72 text-xs" dir="ltr">{output}</pre><button onClick={()=>result('')}>بستن پاسخ</button></>}
    </details>}
  </main>
}
