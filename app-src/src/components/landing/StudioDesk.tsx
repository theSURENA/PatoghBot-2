import React, { useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowLeft, CirclePlay, Coins, HeartHandshake, MessagesSquare, PanelsTopLeft, Send } from 'lucide-react';
import { usePatogh } from '../../context/PatoghContext';
import './desk.css';

const keys = [
  [MessagesSquare,'چت زنده','پین، پاسخ و مدیریت','پیام پین شد','بازی بعدی چیه؟','چت'],
  [HeartHandshake,'دونیت‌ها','دونوفا و ریمیت','دونیت تازه','۲۵۰٬۰۰۰ تومان','دونیت'],
  [Coins,'چنل‌پوینت','امتیاز و پاداش','پاداش انتخاب بازی','۱٬۵۰۰ امتیاز','امتیاز'],
  [PanelsTopLeft,'داک استریم','کنار پنجرهٔ پخش','داک استریم','چت کنار تصویر','داک'],
  [Send,'همراه تلگرام','مدیریت از گوشی','همراه تلگرام','گزارش امروز','تلگرام']
] as const;

export function StudioDesk() {
  const {hasActiveSession,setPage,enterDemoMode}=usePatogh();
  const [selected,pick]=useState(1);
  const [Icon,,,label,example]=keys[selected];
  const reduce=useReducedMotion();
  const art=useRef<HTMLDivElement>(null);
  function track(e:React.PointerEvent<HTMLElement>){
    if(reduce||e.pointerType!=='mouse'||!art.current)return;
    const b=e.currentTarget.getBoundingClientRect();
    art.current.style.setProperty('--dx',((e.clientX-b.left)/b.width-.5)*14+'px');
    art.current.style.setProperty('--dy',((e.clientY-b.top)/b.height-.5)*10+'px');
  }
  return <section className="pb-desk" aria-label="معرفی پاتوق‌بات" onPointerMove={track}
    onPointerLeave={()=>art.current?.removeAttribute('style')}>
    <div className="pb-copy">
      <span className="pb-eyebrow"><i aria-hidden>{[6,10,17,12,22,8,13,5,9].map((h,i)=><b key={i} style={{height:h}}/>)}</i>استریمر هستی؟</span>
      <h1>اتاق کنترل <em>استریم</em></h1>
      <svg className="pb-arrow" viewBox="0 0 174 68" aria-hidden="true"><path d="M169 5Q120 79 8 36M39 25L7 36L29 60"/></svg>
      <p>چت رو مدیریت کن، دونیت‌ها رو ببین و همون‌جا برای بیننده‌هات قرعه‌کشی کن.</p>
      <div className="pb-cta">
        <button className="lp-cta" onClick={()=>setPage(hasActiveSession?'cockpit':'login')}>{hasActiveSession?'رفتن به اتاق کنترل':'ورود به پاتوق‌بات'}<ArrowLeft/></button>
        <button onClick={()=>hasActiveSession?document.getElementById('lp-preview')?.scrollIntoView({block:'start'}):enterDemoMode('cockpit')}>
          {hasActiveSession?'پیش‌نمایش':'نسخهٔ نمایشی'}<CirclePlay/></button>
      </div>
    </div>
    <div className="pb-illustration" ref={art}>
      <img width="1402" height="1122" fetchPriority="high" src="/app/patogh-desk.webp" alt="ربات پاتوق، پشت میز کنترل استریم با کلیدهای کهربایی و گلیم ایرانی"/>
      <div className="pb-example" aria-live="polite" aria-atomic="true">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={selected} initial={reduce?false:{opacity:0,y:10,scale:.95}} animate={{opacity:1,y:0,scale:1}}
            exit={{opacity:0,y:reduce?0:-6}} transition={{duration:reduce?0:.18}}>
            <i><Icon/></i><span><small>{label}</small><strong>{example}</strong></span>
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
    <div className="pb-keys" role="group" aria-label="نمایش نمونهٔ ابزارها">
      {keys.map(([Key,title,desc,,,short],i)=><button key={title} onClick={()=>pick(i)} aria-label={title} aria-pressed={selected===i}>
        <i className="pb-key"><Key/></i><span><strong>{title}</strong><small>{desc}</small><b>{short}</b></span>
      </button>)}
    </div>
  </section>
}
