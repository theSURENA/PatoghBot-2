import {lockedPage} from '../access';
import {Gauge,Trace} from './Obsidian';
import {AnimatedCounter} from './ui/AnimatedCounter';
import React, {useEffect, useId, useMemo, useState} from 'react';
import { LockKeyhole, Activity, ArrowLeft, ChartSpline, Eye, Gift, HeartHandshake, MessageSquare, Mic, Pencil, Radio, TrendingUp, Users } from 'lucide-react';
import {usePatogh} from '../context/PatoghContext';
import {formatFaNumber as fa,formatDurationMinutes,formatToman} from '../utils/formatters';
import {AmberButton} from './ui/GlassPrimitives';
import type {ActivityDay,ChatMessage} from '../types/patogh';

export function DashHeader(){
  const {streamMeta,reports,peakViewers}=usePatogh();
  const days=reports.dailySeries.slice(-7);
  const values=[
    [Eye,'بینندهٔ فعلی',streamMeta.isLive?streamMeta.viewers:null,null],
    [MessageSquare,'پیام‌های امروز',reports.today.messages,'messages'],
    [Users,'دنبال‌کننده',reports.today.followers,'newFollowers']
  ] as const;
  return <dl className="ob-stats">{values.map(([Icon,label,val,key])=>
    <div key={label} className="glass-card">
      <dt><Icon size={19}/>{label}</dt>
      <dd>{val==null?(key?'—':'آفلاین'):<AnimatedCounter value={val}/>}
        {key? <Trace values={days.map(d=>d[key])}/>:<small>اوج جلسه · {peakViewers?fa(peakViewers):'—'}</small>}
      </dd>
    </div>)}</dl>
}
export function ActivityPlot({series}:{series:ActivityDay[]}){
  const [cursor,show]=useState<number|null>(null);
  const id=useId().replace(/:/g,'');
  const [period,choose]=useState(7);
  const rows=series.slice(-period);
  if(!rows.length)return <section className="pb-plot glass-card"><h3>فعالیت چت</h3><p>با دریافت اولین گزارش، روند پیام‌ها اینجا نمایش داده می‌شه.</p></section>;
  const total=(key:'messages'|'commands')=>rows.reduce((n,d)=>n+d[key],0);
  const active=cursor===null?rows.length-1:Math.min(cursor,rows.length-1);
  const max=Math.max(1,...rows.flatMap(r=>[r.messages,r.commands]));
  const x=(i:number)=>rows.length===1?300:10+i*580/(rows.length-1);
  const y=(v:number)=>190-v*170/max;
  return <section className="pb-plot glass-card">
    <h3><ChartSpline/>فعالیت چت
      <div className="pb-segmented" role="group" aria-label="بازهٔ فعالیت">{[3,7,30].filter(n=>n<=7||series.length>7).map(n=>
        <button key={n} aria-pressed={period===n} onClick={()=>{choose(n);show(null)}}>{fa(n)} روز</button>)}</div></h3>
    <div className="pb-legends"><span>پیام‌ها <b>{fa(total('messages'))}</b></span><span>دستورها <b>{fa(total('commands'))}</b></span></div>
    <div className="pb-graph" key={period} dir="ltr" onPointerMove={e=>{
        const rect=e.currentTarget.getBoundingClientRect();
        show(Math.max(0,Math.min(rows.length-1,Math.round((e.clientX-rect.left)/rect.width*(rows.length-1)))));
      }}>
      <svg viewBox="0 0 600 204" preserveAspectRatio="none" aria-hidden="true">
        {[20,63,106,149,190].map(h=><path key={h} d={'M10 '+h+'H590'} stroke="currentColor" strokeDasharray="4 5" opacity=".12"/>)}
        <path d={'M'+x(active)+' 12 V190'} stroke="currentColor" strokeDasharray="3 3" opacity=".32"/>
        {(['messages','commands'] as const).map((key,index)=>{
          const col=index?'var(--text-muted)':'var(--accent-ink)';
          const d=rows.map((row,i)=>{
            if(!i)return 'M'+x(i)+' '+y(row[key]);
            const mid=(x(i)+x(i-1))/2;
            return 'C'+mid+' '+y(rows[i-1][key])+' '+mid+' '+y(row[key])+' '+x(i)+' '+y(row[key]);
          }).join(' ');
          return <g key={key}>
            <defs><linearGradient id={id+key} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={col} stopOpacity=".32"/><stop offset="1" stopColor={col} stopOpacity=".015"/>
            </linearGradient></defs>
            <path d={d+' V190 H'+x(0)+'Z'} fill={'url(#'+id+key+')'}/>
            <path d={d} fill="none" stroke={col} strokeWidth="2.6" vectorEffect="non-scaling-stroke"/>
            {rows.map((r,i)=><circle key={i} cx={x(i)} cy={y(r[key])} r={active===i?5:3} fill="var(--bg-surface-solid)" stroke={col} strokeWidth="2"/>)}
          </g>
        })}
      </svg>
      <span className="ob-tip" style={{left:Math.min(87,Math.max(13,x(active)/6))+'%',top:'calc((100% - 35px) * '+y(rows[active].messages)/204+' - 6px)'}}>{fa(rows[active].messages)} پیام</span>
      <div className="pb-days">{rows.map((r,i)=><button key={i} aria-pressed={active===i} onMouseEnter={()=>show(i)}
        onFocus={()=>show(i)} onClick={()=>show(i)} aria-label={r.jalaliDate+'، '+fa(r.messages)+' پیام و '+fa(r.commands)+' دستور'}>{rows.length>8&&i%Math.ceil(rows.length/7)?'':r.label}</button>)}</div>
    </div>
    <output>{rows[active].jalaliDate || rows[active].label} · {fa(rows[active].messages)} پیام · {fa(rows[active].commands)} دستور</output>
  </section>
}
export function SupportMix(){
  const {donations,reports,donationGoal,setPage,session}=usePatogh();
  const locked=lockedPage(session,'donations');
  const sum=(key:string)=>donations.reduce((v,d)=>v+(!d.currency&&d.platform===key?d.amount:0),0);
  const a=sum('donofa'),b=sum('reymit');
  const missing=!reports.today.donationsTotal&&['unconfigured','public'].includes(reports.donationSource||'');
  const unavailable=missing?lockedPage(session,'connections'):locked;
  const goal=donationGoal.targetAmount;
  const pct=goal>0?Math.round(100*donationGoal.currentAmount/goal):0;
  return <section className="pb-support glass-card">
    <h3><HeartHandshake/>{goal>0?"هدف حمایت":"حمایت‌های امروز"}<button disabled={locked} data-locked={locked} aria-label="رفتن به دونیت‌ها" onClick={()=>setPage('donations')}>{locked?<LockKeyhole/>:<ArrowLeft/>}</button></h3>
    {goal>0&&<><Gauge fraction={Math.min(1,Math.max(0,pct/100))}>
      <Mic/><strong>{fa(pct)}٪</strong><small>{donationGoal.title}</small></Gauge>
      <div className="ob-amount">{formatToman(donationGoal.currentAmount)} از {formatToman(goal)}</div></>}
    <div className="ob-amount">{goal>0?'امروز · ':''}<b>{missing?'—':formatToman(reports.today.donationsTotal)}</b></div>
    <details><summary>جزئیات حمایت‌ها</summary>{a+b>0?<><p>سهم از حمایت‌های تومانی اخیر</p>
      <div className="pb-split"><i style={{width:100*a/(a+b)+'%'}}/></div>
      <p>دونوفا <b>{formatToman(a)}</b></p><p>ریمیت <b>{formatToman(b)}</b></p>
    </>:<p>{missing?'برای نمایش مبلغ امروز، سرویس دونیت را وصل کن.':'هنوز حمایت تومانی ثبت نشده.'}</p>}</details>
    <button disabled={unavailable} data-locked={unavailable} className="pb-go" onClick={()=>setPage(missing?'connections':'donations')}>
      {missing?'اتصال سرویس':'گزارش حمایت‌ها'}{unavailable?<LockKeyhole size={16}/>:<ArrowLeft size={16}/>}</button>
  </section>
}

export function ChatPulse({messages}:{messages:ChatMessage[]}){
  const [clock,setClock]=useState(()=>Date.now());
  useEffect(()=>{const timer=setInterval(()=>setClock(Date.now()),5000);return()=>clearInterval(timer)},[]);
  const buckets=useMemo(()=>{
    const buckets=new Array<number>(60).fill(0);
    const end=Math.floor(Math.max(clock,Date.now())/5000);
    for(const m of messages){
      const i=59-(end-Math.floor(m.timestampMs/5000));
      if(i>=0 && i<60 && !m.deleted) buckets[i]++;
    }
    return buckets;
  },[clock,messages]);
  const max=Math.max(1,...buckets);
  return <div className="pb-pulse"><span><Activity size={16}/>نبض چت<small>۵ دقیقهٔ اخیر</small></span>
    <div dir="ltr" role="img" aria-label={fa(buckets.reduce((x,y)=>x+y,0))+' پیام در تاریخچهٔ پنج دقیقهٔ اخیر'}>
      {buckets.map((n,i)=><i key={i} style={{height:(3+97*n/max)+'%',opacity:n?1:.32}}/>)}
    </div>
  </div>
}
export function LiveStrip({edit,open}:{edit:()=>void;open:boolean}){
  const {streamMeta:m,reports,chatMessages,session}=usePatogh();
  const locked=session.role==='moderator'&&!session.permissions?.stream;
  return <section className="pb-live-strip glass-card">
    <button type="button" disabled={locked} onClick={edit} aria-label="ویرایش عنوان و دستهٔ استریم" aria-expanded={open}>
      <small><Radio size={16}/>{m.isLive?'در حال پخش · '+formatDurationMinutes(m.uptimeMinutes):'آفلاین'}</small>
      <strong dir="auto">{m.title||'عنوان پخش را تنظیم کن'}</strong>{locked?<LockKeyhole size={16}/>:<Pencil size={16}/>}
      <span>{m.category||'عنوان و دسته‌ی استریم'}</span>
    </button>
    <div><small><Eye size={18}/>بیننده</small><b>{m.isLive?fa(m.viewers):'—'}</b></div>
    <div><small><MessageSquare size={18}/>پیام امروز</small><b>{fa(reports.today.messages)}</b></div>
    <ChatPulse messages={chatMessages}/>
  </section>
}
export function GoalDial(){
  const {donationGoal:g,setPage,session}=usePatogh();
  const locked=lockedPage(session,'donations');
  const percent=g.targetAmount>0?Math.max(0,Math.min(100,Math.round(100*g.currentAmount/g.targetAmount))):null;
  return <button disabled={locked} data-locked={locked} className="pb-goal glass-card" onClick={()=>setPage('donations')}>
    <span><b>{locked?<LockKeyhole size={18}/>:<HeartHandshake size={18}/>}هدف حمایت</b>
      <span>{g.title || 'هدف تازه بساز'}</span>
      <strong>{percent===null?'تعیین هدف':formatToman(g.currentAmount)}</strong>
      {percent!==null&&<small>{g.targetAmount<=g.currentAmount?'هدف تکمیل شد':formatToman(g.targetAmount-g.currentAmount)+' مونده'}</small>}
    </span>
    <i style={{'--fill':(percent||0)*2.7+'deg'} as React.CSSProperties}>
      <span>{percent===null?<Gift/>:fa(percent)+'٪'}</span><Mic size={15}/>
    </i>
  </button>
}
