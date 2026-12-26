import {useEffect,useState,type ReactNode} from 'react';
import {Clock3} from 'lucide-react';
import {formatFaNumber as fa} from '../utils/formatters';
import type {ChatTimer} from '../types/patogh';

export function Gauge({fraction,children,round=false}:{fraction:number;children:ReactNode;round?:boolean}){
  const segments=round?72:66;
  return <div className="ob-gauge" data-round={round}>
    <svg viewBox={round?'0 0 280 280':'0 0 280 204'} aria-hidden="true">
      {Array.from({length:segments},(_,i)=><rect key={i} x={137.7} y={10} width={4.6} rx={2.3}
        height={i%6?22:29} style={{animationDelay:i*8+'ms'}}
        fill={i<Math.round(segments*fraction)?'var(--accent-ink)':'var(--border-strong)'}
        transform={'rotate('+((i/(round?segments:segments-1)-.5)*(round?360:232))+' 140 140)'}/>)}
    </svg><div>{children}</div>
  </div>
}

export function Trace({values}:{values:number[]}){
  if(values.length<2)return null;
  const max=Math.max(1,...values);
  return <svg aria-hidden="true" viewBox="0 0 100 40" className="ob-trace">
    <polyline stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" fill="none" strokeWidth="2"
      points={values.map((v,i)=>(2+96*i/(values.length-1))+','+(36-32*v/max)).join(' ')}/>
  </svg>
}

// A cooldown is not a promised dispatch. Live status, chat traffic and delivery
// can delay sending. Unsent timers have no last_sent from which to count down.
export function TimerPreview({timers,live}:{timers:ChatTimer[];live:boolean}){
  const [now,setNow]=useState(Date.now);
  useEffect(()=>{const id=setInterval(()=>setNow(Date.now()),1000);return()=>clearInterval(id)},[]);
  const active=timers.filter(t=>t.enabled);
  const pending=active.filter(t=>t.lastSentAt && (live||t.liveOnly===false)).map(t=>{
    const interval=t.intervalMinutes*60;
    const left=Math.ceil((t.lastSentAt!-now)/1000)+interval;
    return {t,interval,left};
  }).filter(t=>t.left>0).sort((a,b)=>a.left-b.left);
  const next=pending[0];
  const pad=(v:number)=>v.toString().padStart(2,'0').replace(/\d/g,d=>'۰۱۲۳۴۵۶۷۸۹'[+d]);
  const frequency=Array.from({length:60},(_,i)=>active.reduce((acc,t)=>acc+Number((i+1)%t.intervalMinutes===0),0));
  const peak=Math.max(1,...frequency);
  return <section className="ob-timer glass-card">
    <Gauge round fraction={next?1-next.left/next.interval:active.length/Math.max(timers.length,1)}><Clock3 size={32}/></Gauge>
    <div className="ob-count">
      <small>{next?'تا پایان وقفهٔ تایمر':'تایمرهای فعال'}</small>
      <bdi dir="ltr">{next?pad(Math.floor(next.left/60))+':'+pad(next.left%60):fa(active.length)+' / '+fa(timers.length)}</bdi>
      <span>{next?next.t.name:!active.length?'تایمر تازه بساز':!live?'پخش آفلاین است':'طبق شرایط چت'}</span>
    </div>
    <div className="ob-frequency">
      <h3>الگوی تکرار در یک ساعت</h3>
      <div aria-hidden="true">{frequency.map((n,j)=><i key={j} data-hit={!!n} style={{height:(n?42+50*n/peak:14)+'%',animationDelay:j*8+'ms'}}/>)}</div>
      <small>با فرض شروع هم‌زمان · ارسال به وضعیت پخش و تعداد پیام‌ها بستگی دارد.</small>
    </div>
  </section>
}
