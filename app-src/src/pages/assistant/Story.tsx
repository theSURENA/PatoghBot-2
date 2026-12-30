import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Panel, Row, Modal, call, download, date, fa } from './shared';
import { usePatogh } from '../../context/PatoghContext';
import { requestApi } from '../../api/client';
import { miniSession } from '../../api/miniSession';
import { canRecordStory, drawStory, storyImage, storyVideo, type StoryCard } from './storyRender';

const labels: Record<string,string> = {
  streams: 'پخش', messages: 'پیام', people: 'نفر در چت', wins: 'قرعه‌کشی',
  follows: 'فالو', clips: 'لحظه', duration: 'دقیقه پخش',
};
type Mode = 'period'|'stream'|'subscriptions'|'donation'|'moments'|'event';
type Donation = {id:number; amount:number; at:number|null; approximate:boolean};
type StoryEvent = {ref:string; type:string; amount:number; at:number};
type Catalog = {
  latest: null | {from:number; to:number; live:boolean; duration:number; messages:number; people:number; peak:number;
    follows:number; wins:number; clips:number; subs:number; renewals:number; gifts:number; raids:number;
    donations:number; amount:number; approximate:boolean};
  donations: Donation[]; events:StoryEvent[]; telegram:{available:boolean;reason:string};
};
const modes: {id:Mode; title:string; detail:string}[] = [
  {id:'period',title:'مرور دوره‌ای',detail:'۳۰ یا ۳۶۵ روز گذشته'},
  {id:'stream',title:'آخرین استریم',detail:'آمار، زمان و حمایت‌های ثبت‌شده'},
  {id:'subscriptions',title:'جشن ساب‌ها',detail:'ساب جدید، تمدید و ساب هدیه'},
  {id:'donation',title:'تشکر ویژه',detail:'یک حمایت ثبت‌شده'},
  {id:'moments',title:'دستاوردهای استریم',detail:'فالو، لحظه‌ها و رید'},
  {id:'event',title:'اتفاق خاص',detail:'یک رویداد ثبت‌شده'},
];
const metric=(value:number,label:string,approx=false)=>({value:(approx?'حدود ':'')+fa(value),label});
const eventLabels:Record<string,string>={follow:'فالو جدید',sub:'ساب جدید',renew:'تمدید ساب',gift:'ساب هدیه',gifted_subs:'ساب هدیه',raid:'رید',kicks:'حمایت Kicks',clip:'لحظهٔ ذخیره‌شده'};
const eventMetric=(e:StoryEvent)=>e.amount>0&&['gift','gifted_subs','raid','kicks'].includes(e.type)
  ?metric(e.amount,e.type==='raid'?'بیننده در رید':eventLabels[e.type]):metric(1,eventLabels[e.type]||'رویداد ثبت‌شده');

export function Story({ uid = 0 }: any) {
  const {session} = usePatogh();
  const personal = !uid && session.role === 'streamer' && !session.isDemo;
  const channelKey = session.channel + ':' + (miniSession.channel || '') + ':' + uid;
  const [days, period] = useState(30);
  const [mode,setMode] = useState<Mode>('period');
  const [raw,setRaw] = useState<any>();
  const [catalog,setCatalog] = useState<Catalog|null>(null);
  const [selected,setSelected] = useState<number>(0);
  const [eventRef,setEventRef] = useState('');
  const [refresh,reload] = useState(0);
  const [error,fail] = useState('');
  const [catalogError,failCatalog] = useState('');
  const [notice,inform] = useState('');
  const [busy,lock] = useState(false);
  const preview=useRef<HTMLCanvasElement>(null);
  const active=useRef(channelKey);
  const running=useRef(false);
  active.current=channelKey;
  useEffect(()=>{active.current=channelKey;return()=>{active.current='';};},[channelKey]);
  useEffect(()=>{setMode('period');setSelected(0);setEventRef('');},[channelKey]);
  useEffect(() => {
    let stale=false;
    setRaw(null); fail(''); inform('');
    call('/wrapped?days=' + days + '&uid=' + uid)
      .then(x=>!stale&&setRaw(x)).catch(e=>!stale&&fail(e.message));
    return ()=>{stale=true;};
  },[days,uid,channelKey,refresh]);
  useEffect(()=>{
    let stale=false;
    setCatalog(null); failCatalog('');
    if(personal)call('/story').then((x:Catalog)=>{
      if(stale)return;
      setCatalog(x);setSelected(old=>x.donations.some(d=>d.id===old)?old:x.donations[0]?.id||0);
      setEventRef(old=>x.events.some(e=>e.ref===old)?old:x.events[0]?.ref||'');
    }).catch(e=>!stale&&failCatalog(e.message));
    return ()=>{stale=true;};
  },[channelKey,personal,refresh]);
  const card=useMemo<StoryCard|null>(()=>{
    if(mode==='period'||!personal) {
      if(!raw)return null;
      const items=Object.entries(labels).filter(([k])=>raw[k]!=null)
        .map(([k,v])=>metric(k==='duration'?Math.round(raw[k]/60000):raw[k],v));
      return {title:uid?'من توی پاتوق':'پخش‌های من',subtitle:fa(days)+' روز گذشته',items};
    }
    if(mode==='donation'){
      const d=catalog?.donations.find(x=>x.id===selected);
      return d?{title:'یک حمایت ویژه',subtitle:d.at?date(d.at):'حمایت ثبت‌شده',items:[metric(d.amount,'تومان',d.approximate)]}:null;
    }
    if(mode==='event'){
      const e=catalog?.events.find(x=>x.ref===eventRef);
      return e?{title:'اتفاق ویژه',subtitle:date(e.at)||'رویداد ثبت‌شده',items:[eventMetric(e)]}:null;
    }
    const s=catalog?.latest;
    if(!s)return null;
    const subtitle=(s.live?'تا این لحظه · ':'آخرین پخش · ')+date(s.from);
    if(mode==='subscriptions')return {title:'جشن ساب‌ها',subtitle,items:[
      metric(s.subs,'ساب جدید'),metric(s.renewals,'تمدید'),metric(s.gifts,'ساب هدیه'),
      metric(s.subs+s.renewals+s.gifts,'مجموع ساب‌های ثبت‌شده')
    ]};
    if(mode==='moments')return {title:'دستاوردهای استریم',subtitle,items:[
      metric(s.follows,'فالو جدید'),metric(s.peak,'اوج بیننده'),metric(s.raids,'رید'),metric(s.clips,'لحظه ذخیره‌شده'),metric(s.wins,'قرعه‌کشی')
    ]};
    return {title:'آخرین استریم من',subtitle,items:[
      metric(Math.round(s.duration/60000),'دقیقه پخش'),metric(s.peak,'اوج بیننده'),metric(s.messages,'پیام'),
      metric(s.people,'نفر در چت'),metric(s.subs+s.renewals+s.gifts,'ساب ثبت‌شده'),
      metric(s.donations,'حمایت ثبت‌شده'),metric(s.amount,'تومان حمایت',s.approximate)
    ]};
  },[raw,mode,personal,days,uid,catalog,selected,eventRef]);
  useEffect(()=>{
    if(!card)return;
    let stale=false;
    void document.fonts.ready.then(()=>{
      if(!stale&&preview.current)drawStory(preview.current,card);
    }).catch(()=>!stale&&fail('پیش‌نمایش استوری آماده نشد.'));
    return ()=>{stale=true;};
  },[card]);
  async function exportFile(video:boolean, toTelegram=false) {
    if(running.current||!card)return;
    if(toTelegram&&(!personal||!catalog?.telegram.available))return;
    running.current=true;lock(true);fail('');inform('');
    const scope=channelKey;
    // Snapshot the visible story and channel before starting a recording.
    try{
      await document.fonts.ready;
      const canvas=document.createElement('canvas');
      drawStory(canvas,card);
      const blob=video?await storyVideo(canvas,card):await storyImage(canvas);
      if(active.current!==scope)throw Error('کانال فعال تغییر کرده است؛ خروجی را دوباره بساز.');
      const ext=video?(blob.type.includes('mp4')?'mp4':'webm'):'png';
      if(!toTelegram){
        download(blob,'Patogh.'+ext);inform('فایل استوری آمادهٔ دانلود شد.');return;
      }
      if(blob.size>12*1024*1024)throw Error('حجم فایل از سقف ۱۲ مگابایت بیشتر است؛ نسخهٔ تصویر را ارسال کن.');
      const mini=miniSession.init;
      const result=await requestApi<{ok:boolean;sent_at:number}>((mini?'/api/tg':'/api')+'/assistant/story/telegram',{
        method:'POST',body:blob,headers:{'Content-Type':blob.type,...(mini?{'X-Telegram-Init-Data':mini}:{})},
      });
      if(!result.ok||!result.data?.ok||!result.data.sent_at)throw Error(result.error||'تحویل فایل در تلگرام تأیید نشد.');
      inform('فایل در گفت‌وگوی خصوصی تلگرام متصل تحویل داده شد.');
    }catch(e){fail(e instanceof Error?e.message:'ساخت یا ارسال فایل انجام نشد.');}
    finally{running.current=false;lock(false);}
  }
  const recording=canRecordStory();
  return <Panel title={uid?'خاطرات بیننده':'پاتوق من'} side={personal?<button type="button" disabled={busy} onClick={()=>reload(x=>x+1)}>تازه‌سازی آمار</button>:null}>
    <p>استوری عمودی ۹:۱۶ با آمار واقعی ثبت‌شده؛ بدون نام یا متن خصوصی حامی و بیننده. انتشار به انتخاب خودت است.</p>
    {personal&&<div className="story-modes" role="group" aria-label="نوع استوری">
      {modes.map(x=><button type="button" key={x.id} className={mode===x.id?'story-mode-active':''} aria-pressed={mode===x.id}
        disabled={busy} onClick={()=>{setMode(x.id);fail('');inform('');}}>
        <strong>{x.title}</strong><small>{x.detail}</small>
      </button>)}
    </div>}
    <div className="story-workspace">
      <div className="story-controls">
        {mode==='period'&&<label>بازه آمار<select aria-label="بازه آمار" value={days} disabled={busy} onChange={e=>period(+e.target.value)}>
          <option value="30">۳۰ روز گذشته</option><option value="365">۳۶۵ روز گذشته</option></select></label>}
        {mode==='donation'&&<label>حمایت مورد نظر<select aria-label="حمایت مورد نظر" value={selected} disabled={busy||!catalog?.donations.length} onChange={e=>setSelected(+e.target.value)}>
          {!catalog?.donations.length&&<option value="0">هنوز حمایتی ثبت نشده</option>}
          {catalog?.donations.map((d,i)=><option key={d.id} value={d.id}>{fa(i+1)} · {d.approximate?'حدود ':''}{fa(d.amount)} تومان · {d.at?date(d.at):'زمان نامشخص'}</option>)}</select></label>}
        {mode==='event'&&<label>رویداد مورد نظر<select aria-label="رویداد مورد نظر" value={eventRef} disabled={busy||!catalog?.events.length} onChange={e=>setEventRef(e.target.value)}>
          {!catalog?.events.length&&<option value="">هنوز رویدادی ثبت نشده</option>}
          {catalog?.events.map(e=><option key={e.ref} value={e.ref}>{eventLabels[e.type]} · {date(e.at)}{e.amount>0&&['gift','gifted_subs','raid','kicks'].includes(e.type)?' · '+fa(e.amount):''}</option>)}</select></label>}
        {card?<div className="as-numbers story-numbers">{card.items.map(({value,label})=><div key={label}><b>{value}</b><small>{label}</small></div>)}</div>:
          <p role="status">{(mode==='period'&&!error)||(!catalog&&!catalogError)?'در حال دریافت داده…':'داده‌ای برای این نوع استوری ثبت نشده است.'}</p>}
        {mode==='stream'&&card&&<small>فقط حمایت‌های دارای زمان معتبر در این پخش شمرده می‌شوند؛ مبلغ تبدیل‌شدهٔ حمایت ارزی تقریبی است.</small>}
        {catalogError&&<p role="alert">{catalogError}</p>}{error&&<p role="alert">{error}</p>}{notice&&<p role="status" className="story-success">{notice}</p>}
        {card&&<div className="story-actions">
          <p>دریافت خروجی</p>
          <div className="as-tools"><button type="button" className="as-primary" disabled={busy} onClick={()=>exportFile(false)}>تصویر استوری</button>
            {recording&&<button type="button" disabled={busy} onClick={()=>exportFile(true)}>ویدئوی ۴ ثانیه‌ای</button>}</div>
          {personal&&<><p>ارسال فایل با کیفیت اصلی به تلگرام خصوصی من</p>
            {catalog?.telegram.available?<div className="as-tools">
              <button type="button" disabled={busy} onClick={()=>exportFile(false,true)}>ارسال تصویر به تلگرام</button>
              {recording&&<button type="button" disabled={busy} onClick={()=>exportFile(true,true)}>ارسال ویدئو به تلگرام</button>}
            </div>:<small>{catalog?.telegram.reason||'هنوز اتصال خصوصی تلگرام تأیید نشده است.'}</small>}</>}
          {busy&&<p role="status">در حال آماده‌سازی یا ارسال فایل… صفحه را باز نگه دار.</p>}
        </div>}
      </div>
      {card&&<div className="story-preview"><canvas ref={preview} width="1080" height="1920" aria-label="پیش‌نمایش استوری ۹:۱۶"/><small>پیش‌نمایش واقعی خروجی</small></div>}
    </div>
  </Panel>;
}

export function Viewer({ uid, close }: any) {
  const [v, set] = useState<any>(),
    [message, fail] = useState('');
  useEffect(() => {
    call('/viewer/' + uid)
      .then(set)
      .catch((e) => fail(e.message));
  }, [uid]);
  return (
    <>
      {message && <p role="alert">{message}</p>}
      {v && (
        <>
          <h2>
            <bdi>{v.username}</bdi>
          </h2>
          <Row title="اولین و آخرین حضور ثبت‌شده" detail={date(v.first_seen) + ' تا ' + date(v.last_seen)} />
          <p>
            {fa(v.watch_minutes)} دقیقه تماشا · {fa(v.points)} سکه · {fa(v.predictions)} پیش‌بینی با پرداخت
          </p>
          <Story uid={uid} />
          <button
            onClick={async () => {
              if (confirm('کارت این بیننده در این کانال پنهان شود؟ سابقه و سکه‌ها حفظ می‌شوند.'))
                try {
                  await call('', { op: 'forget', id: uid });
                  close();
                } catch (e) {
                  fail(e.message);
                }
            }}
          >
            پنهان کردن کارت
          </button>
        </>
      )}
    </>
  );
}
export function ViewerButton({ uid, name }: any) {
  const [open, toggle] = useState(false);
  return (
    <>
      <button style={{ color: 'inherit' }} onClick={() => toggle(true)} title="کارت بیننده">
        {name}
      </button>
      {open && (
        <Modal close={() => toggle(false)}>
          <Viewer uid={uid} close={() => toggle(false)} />
        </Modal>
      )}
    </>
  );
}
