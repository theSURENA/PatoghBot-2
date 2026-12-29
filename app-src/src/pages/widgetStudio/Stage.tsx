import React, { useEffect, useRef, useState } from 'react';
import {
  Columns2,
  Expand,
  Image,
  Play,
  Square,
  Repeat,
  VolumeX,
  Volume2,
  Ratio,
  Scan,
  X,
} from 'lucide-react';

import { alerts, digits, type Config } from './registry';
import type { useStudio } from './useStudio';
type Studio = ReturnType<typeof useStudio>;
export const supportsQuickSetup = (kind: string) =>
  ['W00', 'W01', 'W05', 'W05b', 'W05c', 'W05d', 'W05e', 'W09', 'W17a', 'W38'].includes(kind);
const backgrounds = ['بازی', 'شفاف', 'روشن', 'تیره', 'غروب'];
const events = {
  follow: 'دنبال‌کننده',
  donation: 'دونیت',
  sub: 'اشتراک',
  giftsub: 'اشتراک هدیه',
  raid: 'رید',
};

export function Preview({ studio: s }: { studio: Studio }) {
  const [loop, repeat] = useState(false);
  const [audible, sound] = useState(false);
  const [playing, play] = useState(false);
  const [chatText, setChatText] = useState('');
  const end = useRef<number>(0);
  const serial=useRef(0);
  const [background, setBackground] = useState(3);
  const [full, setFull] = useState(false);
  const [scene, setScene] = useState(false);
  const [compare, setCompare] = useState(false);
  const [samplePercent,setPercent]=useState<number|null>(null);
  const [scenario,phase]=useState('mid');
  const [zoom,scale]=useState(1);
  const [pos,position]=useState({x:50,y:50});
  const queue=useRef<number>(0);
  const [remaining,left]=useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const original: Config = s.document?.config || s.defaults;
  const config = compare ? original : s.draft;
  const kind = s.widget.id;
  const goal = kind.startsWith('W05');
  const chat = kind === 'W09' || kind === 'W38';
  const percent=samplePercent??(goal && +config.options.count>0
    ? Math.min(150,Math.floor(+config.options.count*100/Math.max(1,+config.options.target))) : 65);
  const send = (test = false,sequence=0) =>
    frame.current?.contentWindow?.postMessage(
      {
        kind,
        config,
        scenario:test?'mid':scenario, sequence,
        goalPercent: percent,
        test,

        eventType: chat?'chat':s.eventType,
        muted: !test || !audible,
        chatText,
      },
      location.origin,
    );
  function burst(delay=360){
    stop();
    let n=0;
    const next=()=>{
      send(true,++n);left(10-n);play(true);
      if(n<10) queue.current=window.setTimeout(next,chat?delay:3300);
      else end.current=window.setTimeout(()=>play(false),3100);
    };
    next();
  }
  const start = () => {
    window.clearTimeout(queue.current);left(0);
    if (!config.enabled) return;
    send(true,chat?++serial.current:0);
    play(true);
    window.clearTimeout(end.current);
    end.current = window.setTimeout(() => play(false), 3100);
  };
  const stop = () => {
    window.clearTimeout(queue.current);left(0);
    window.clearTimeout(end.current);
    play(false);
    repeat(false);
    frame.current?.contentWindow?.postMessage({ kind, relay: true, muted: true }, location.origin);
    if(chat){serial.current=0;send()}
  };
  useEffect(
    () => () => {
      window.clearTimeout(queue.current);window.clearTimeout(end.current);
    },
    [],
  );
  useEffect(() => {
    serial.current=0;
    window.clearTimeout(queue.current);left(0);send();
    play(false);
    window.clearTimeout(end.current);
    if (!config.enabled) repeat(false);
    if (loop && config.enabled) {
      const id = window.setInterval(() => {
        if (!document.hidden) start();
      }, 3600);
      return () => window.clearInterval(id);
    }
  }, [config, s.eventType, scenario, percent, full, loop, audible]);

  useEffect(() => {
    if (full) dialog.current?.showModal();
    else dialog.current?.close();
  }, [full]);
  useEffect(() => {
    setCompare(false);
  }, [s.draft]);
  const size = scene
    ? { width: config.width / 19.2 + '%', height: config.height / 10.8 + '%' }
    : chat
      ? { height: '100%' }
      : undefined;
  const content = (
    <>
      <div className="ws-line ws-stage-title">
        <h3>
          <span className="ws-lamp" />
          {compare ? (s.demo ? 'پیش‌فرض' : 'نسخهٔ ذخیره‌شده') : 'آزمایش محلی'}{' '}
          <bdi dir="ltr">{digits(config.width + ' × ' + config.height)}</bdi>
        </h3>
        <div className="ws-actions">
          <button
            className="ws-link"
            aria-pressed={compare}
            disabled={!compare && !s.demo && !s.dirty}
            onClick={() => setCompare(!compare)}
          >
            <Columns2 />
            {compare ? 'بازگشت به ویرایش' : 'مقایسه'}
          </button>
          <button
            className="pb-icon-btn"
            aria-label={full ? 'خروج از تمام‌صفحه' : 'تمام‌صفحه'}
            onClick={() => setFull(!full)}
          >
            {full ? <X /> : <Expand />}
          </button>
        </div>
      </div>
      <div data-chat={chat} className={'ws-stage ws-screen ws-view-' + background} data-scene={scene} onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId)}}
        onPointerMove={e=>{
          if(!e.currentTarget.hasPointerCapture(e.pointerId))return;
          const box=e.currentTarget.getBoundingClientRect();
          position({x:Math.min(95,Math.max(5,100*(e.clientX-box.left)/box.width)),y:Math.min(95,Math.max(5,100*(e.clientY-box.top)/box.height))});
        }}>
        <iframe
          title="پیش‌نمایش ویجت"
          src="/widget-engine/?sandbox=demo"
          ref={frame}
          style={{...size,left:pos.x+'%',top:pos.y+'%',transform:'translate(-50%,-50%) scale('+zoom+')',pointerEvents:'none'}}
          onLoad={() => send()}
        />
        {!config.enabled && <span>ویجت خاموش است</span>}
        {scene && <small dir="ltr">1920 × 1080</small>}
      </div>
      <div className="ws-line ws-stage-bar">
        <button
          className="ws-button"
          aria-label="تست در پیش‌نمایش"
          disabled={!config.enabled}
          onClick={start}
        >
          <Play />
          {chat?'فرستادن پیام':playing?'پخش دوباره':'پخش نمونه'}
        </button>
        <div className="ws-transport">
          <button
            title="توقف نمونه"
            aria-label="توقف نمونه"
            className="pb-icon-btn"
            onClick={stop}
            disabled={!playing && !loop}
          >
            <Square />
          </button>
          <button
            className="pb-icon-btn"
            aria-label="تکرار نمونه"
            title="تکرار نمونه"
            aria-pressed={loop}
            disabled={!config.enabled}
            onClick={() => repeat(!loop)}
          >
            <Repeat />
          </button>
          {!chat&&!goal&&<button
            className="pb-icon-btn"
            aria-label="صدای نمونه"
            title="صدای نمونه"
            aria-pressed={audible}
            onClick={() => sound(!audible)}
          >
            {audible ? <Volume2 /> : <VolumeX />}
          </button>}
        </div>
        <div className="ws-actions">
          <label>
            <Image />
            <select
              aria-label="پس‌زمینهٔ پیش‌نمایش"
              value={background}
              onChange={(e) => setBackground(+e.target.value)}
            >
              {backgrounds.map((b, i) => (
                <option key={b} value={i}>
                  {b}
                </option>
              ))}
            </select>
          </label>
          <button className="ws-link" aria-pressed={scene} onClick={() => setScene(!scene)}>
            {scene ? <Scan /> : <Ratio />}
            {scene ? 'نمای نزدیک' : 'روی صحنه'}
          </button>
        </div>
      </div>
      {chat&&<div className="wh-compose">
        <input aria-label="پیام آزمایشی" maxLength={180} value={chatText} placeholder="پیام دلخواه را بنویس و Enter بزن"
          onKeyDown={e=>{if(e.key==='Enter'&&!e.nativeEvent.isComposing){e.preventDefault();start()}}}
          onChange={e=>setChatText(e.target.value)}/>
        <button className="ws-button" disabled={!config.enabled||loop} onClick={()=>burst(1150)}>چت عادی</button>
        <button className="ws-button" disabled={!config.enabled||loop} onClick={()=>burst()}>{remaining?digits(remaining)+' در صف':'۱۰ پیام سریع'}</button>
      </div>}
      <div className="ws-line ws-scenario">
        <label>بزرگ‌نمایی<input type="range" min=".5" max="2.5" step=".1" value={zoom} onChange={e=>scale(+e.target.value)}/></label>
        <button className="ws-link" onClick={()=>{scale(1);position({x:50,y:50})}}>وسط صحنه</button>
        {!goal&&<select value={scenario} aria-label="وضعیت آزمایشی" onChange={e=>phase(e.target.value)}>
          <option value="mid">دادهٔ نمونه</option><option value="empty">بدون رویداد</option>
          {kind==='W19'&&<option value="start">آغاز رأی‌گیری</option>}
          {(kind==='W19'||(kind.startsWith('W17')&&kind!=='W17g'))&&<option value="end">پایان</option>}
        </select>}
        {(['W01','W02','W04'].includes(kind))&&<button disabled={!config.enabled||loop} className="ws-link" onClick={()=>burst()}>{remaining?digits(remaining)+' در صف':chat?'۱۰ پیام سریع':'۱۰ رویداد پیاپی'}</button>}
      </div>
      {config.theme==='art-derby'&&config.options?.modeLabel!=='نتیجه'&&<button className="ws-button" disabled={compare} onClick={()=>s.edit({options:{...config.options,modeLabel:'نتیجه'}})}>استفاده از دادهٔ نتیجهٔ مسابقه</button>}
      {config.theme==='art-stand'&&config.options?.label!=='برترین حامیان'&&<button className="ws-button" disabled={compare} onClick={()=>s.edit({options:{...config.options,label:'برترین حامیان'}})}>استفاده از رتبهٔ حامیان</button>}
      {goal && (
        <div className="ws-line ws-scenario">
          <label>
            پیشرفت نمونه
            <input
              type="range"
              aria-label="درصد آزمایشی"
              min="0"
              max="150"
              value={percent ?? 0}
              onChange={(e) => setPercent(+e.target.value)}
            />
            <output>{digits(percent) + '٪'}</output>
          </label>
          <button className="ws-button" onClick={()=>setPercent(percent>=150?10:Math.min(150,percent+10))}>حمایت ۱۰٪+</button>
          {[0,65,100,125].map(n=><button key={n} className="ws-link" aria-pressed={percent===n} onClick={()=>setPercent(n)}>{digits(n)}٪</button>)}
        </div>
      )}
      {kind === 'W01' && (
        <div role="group" aria-label="رویداد آزمایشی" className="ws-scenario ws-events">
          {Object.entries(events).map(([k, v]) => (
            <button key={k} aria-pressed={s.eventType === k} onClick={() => s.setEventType(k)}>
              {v}
            </button>
          ))}
          <select
            aria-label="همهٔ رویدادها"
            value={s.eventType}
            onChange={(e) => s.setEventType(e.target.value)}
          >
            {Object.keys(alerts).map((key) => (
              <option key={key} value={key}>
                {alerts[key][0]}
              </option>
            ))}
          </select>
        </div>
      )}
    </>
  );
  return (
    <section className="ws-preview ws-panel glass-card">
      {!full && content}
      <dialog
        className="ws-theatre ws-panel"
        ref={dialog}
        onCancel={() => setFull(false)}
        aria-label="پیش‌نمایش بزرگ"
      >
        {full && content}
      </dialog>
    </section>
  );
}
