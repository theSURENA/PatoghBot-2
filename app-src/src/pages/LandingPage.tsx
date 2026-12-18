import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft, ArrowUp, AudioLines, ChevronDown,
  Coins, Heart, Menu, MessageSquare, Pin, Play, Radio, RotateCcw,
  Send, Smartphone, Sparkles, X, Gamepad2, Ghost, Mic, Volume2,
} from 'lucide-react';
import { usePatogh } from '../context/PatoghContext';
import { YaldaHero } from '../components/ui/YaldaHero';
import { PatoghLogo } from '../components/ui/PatoghLogo';
import './landing.css';
import { StreamIntro } from './StreamIntro';

const questions = [
  ['قبل از ورود چطور امتحانش کنم؟', 'همین‌جا یه پیام رو پین کن یا پاداش رو اجرا کن. این پیش‌نمایش به کانال واقعی وصل نیست.'],
  ['چطور ربات رو به کانالم وصل کنم؟', 'با حساب استریم خودت وارد شو و دسترسی‌ها رو تأیید کن. بعد دستور مدیریت ربات رو از راهنمای اتصال کپی کن و توی چت کانالت بفرست تا ربات بتونه جواب بده.'],
  ['برای دونیت باید سرویس جدیدی بسازم؟', 'اگه دونوفا یا ریمیت داری، کافیه از بخش اتصالات همون حساب رو به پاتوق‌بات وصل کنی.'],
];

function jump(id: string) {
  const target = document.getElementById(id);
  target?.focus({ preventScroll: true });
  target?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
}

function Chat() {
  const [pinned, setPinned] = useState(false);
  const messages = ['درود بچه‌ها!', 'بازی بعدی چیه؟', 'یه دست دیگه بریم؟'];
  const faces = [Gamepad2, Ghost, Sparkles];
  return <div className="lp-chat">
    <div className="lp-row"><b><MessageSquare size={18}/>چت زنده</b><AudioLines size={18} aria-hidden="true"/></div>
    {(pinned ? [1,0,2] : [0,1,2]).map(i => {
      const Face = faces[i];
      return <div key={i} className={i === 1 && pinned ? 'lp-message is-pinned' : 'lp-message'}>
        <i data-face={i} aria-hidden="true"><Face size={16}/></i>{messages[i]}
        {i === 1 && <button className="lp-pin" aria-pressed={pinned} onClick={() => setPinned(!pinned)}>
          <Pin size={15} fill={pinned ? 'currentColor' : 'none'}/>{pinned ? 'برداشتن پین' : 'پین کن'}
        </button>}
      </div>;
    })}
  </div>;
}

function Goal() {
  const [raised, setRaised] = useState(false);
  return <div className="lp-goal">
    <div className="lp-row"><b><Heart size={18}/>هدف دونیت</b><strong aria-live="polite">{raised ? '۸۰٪' : '۶۵٪'}</strong></div>
    <div className="lp-track" aria-hidden="true"><i style={{transform: raised ? 'scaleX(.8)' : 'scaleX(.65)'}}/></div>
    <div className="lp-row"><span>{raised ? 'حمایت آزمایشی' : 'میکروفون جدید'}</span>
      <button onClick={() => setRaised(!raised)}>{raised ? <RotateCcw size={16}/> : <Heart size={16}/>}{raised ? 'از نو' : 'دونیت آزمایشی'}</button>
    </div>
  </div>;
}

// Only called by the play button. The visual reward also works without audio.
function playChime() {
  if (!window.AudioContext) return;
  const audio = new AudioContext();
  [523, 659, 784].forEach((frequency, i) => {
    const tone = audio.createOscillator();
    const gain = audio.createGain();
    const start = audio.currentTime + i * .12;
    tone.frequency.value = frequency;
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(.055, start + .02);
    gain.gain.exponentialRampToValueAtTime(.0001, start + .42);
    tone.connect(gain).connect(audio.destination);
    tone.start(start);
    tone.stop(start + .45);
  });
  return audio;
}

function Reward() {
  const [step, setStep] = useState(0);
  const sound = useRef<AudioContext | undefined>(undefined);
  useEffect(() => {
    if (step === 0 || step === 3) return;
    const timer = window.setTimeout(() => setStep(step + 1), 850);
    return () => {
      clearTimeout(timer);
      // The chime finishes within the first step. Stop it on early navigation too.
      void sound.current?.close();
      sound.current = undefined;
    };
  }, [step]);
  const labels = ['۵۰۰ سکه', 'سکه خرج شد', 'نمایش افکت', 'تشویق شدی!'];
  function redeem() {
    setStep(1);
    try { sound.current = playChime(); } catch { /* Audio may be unavailable in embedded browsers. */ }
  }
  return <div className="lp-reward" data-step={step}>
    <div className="lp-row"><b><Coins size={19}/>چنل‌پوینت</b><span aria-live="polite">{labels[step]}</span></div>
    <div className="lp-row">
      <div className="lp-bars" aria-hidden="true">
        {[8,14,9,22,16,25,13,7,20,14,23,10,17,8,13].map((height,i) =>
          <i key={i} style={{height, animationDelay: -i*.085+'s'}}/>)}
        {step >= 2 && <Sparkles size={18}/>}
      </div>
      <button aria-label={step === 3 ? 'تکرار پاداش با صدا' : 'اجرای پاداش با صدا'} disabled={step === 1 || step === 2} onClick={redeem}>
        {step === 3 ? <RotateCcw size={15}/> : <Play size={15}/>}{step === 3 ? 'تکرار' : 'اجرای پاداش'}<Volume2 size={15}/>
      </button>
    </div>
  </div>;
}

const chapters = [
  { label: 'چت', title: 'پیام مهم گم نمی‌شه.', copy: 'سؤال «بازی بعدی چیه؟» رو پین کن تا بالای چت بمونه.' },
  { label: 'دونیت', title: 'دونوفا و ریمیت، کنار هم.', copy: 'یه دونیت آزمایشی بزن و ببین چقدر به میکروفون جدید نزدیک می‌شی.' },
  { label: 'چنل‌پوینت', title: 'حالا نوبت بیننده‌هاست.', copy: 'با ۵۰۰ سکه، صدا و افکت تشویق رو امتحان کن.' },
];

function ControlRoom() {
  const [active, select] = useState(0);

  return <section className="lp-tour" id="lp-preview" aria-label="پیش‌نمایش اتاق کنترل" tabIndex={-1}>
    <div className="lp-stage" data-active={active}>
      <div className="lp-orbit" aria-hidden="true"/>
      <div className="lp-roll">
        <div className="lp-room">
          <div className="lp-room-head lp-row">
            <b><i aria-hidden="true"/>اتاق کنترل</b>
            <span>پیش‌نمایش تعاملی</span>
          </div>
          <div className="lp-grid"><Chat/><Goal/><Reward/></div>
        </div>
      </div>
      <div className="lp-chapters" role="group" aria-label="معرفی امکانات">
        {chapters.map(({label}, index) => <button key={label} aria-pressed={active === index}
          aria-controls="lp-caption" onClick={() => select(index)}>{label}</button>)}
      </div>
      <div id="lp-caption" aria-live="polite" aria-atomic="true">
        <h2 key={active}>{chapters[active].title}</h2>
        <p>{chapters[active].copy}</p>
      </div>
    </div>
  </section>;
}

const slides = [
  { icon: Smartphone, name: 'همراه تلگرام', title: 'از گوشی هم کنترل کن.', lines: ['شروع پخش زنده', 'دریافت اعلان دونیت', 'پاسخ از مینی‌اپ'] },
  { icon: MessageSquare, name: 'اتاق کنترل', title: 'گفت‌وگو را دنبال کن.', lines: ['پیام تازه در چت', 'پین پرسش مهم', 'پاسخ از اتاق کنترل'] },
  { icon: Heart, name: 'حمایت مالی', title: 'حمایت‌ها را یک‌جا ببین.', lines: ['اتصال دونوفا و ریمیت', 'رسیدن به ۸۰٪ هدف', 'تشکر خودکار در چت'] },
  { icon: Coins, name: 'چنل‌پوینت', title: 'به چت نقش بده.', lines: ['انتخاب پاداش', 'خرج سکه بیننده', 'اجرای زنجیرهٔ واکنش‌ها'] },
  { icon: Radio, name: 'داک خصوصی', title: 'کنار تصویر بمان.', lines: ['چیدمان دلخواه', 'چت و اتفاقات استریم', 'نمایش در OBS و Meld Studio'] },
];
function Companion() {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(() => typeof matchMedia === 'undefined' || matchMedia('(prefers-reduced-motion: reduce)').matches);
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    if (paused) return;
    let timer: number;
    const observer = new IntersectionObserver(([entry]) => {
      clearInterval(timer);
      if (entry.isIntersecting) timer = window.setInterval(() => {
        if (!document.hidden) setIndex(i => (i+1) % slides.length);
      }, 4600);
    });
    observer.observe(ref.current!);
    return () => { observer.disconnect(); clearInterval(timer); };
  }, [paused]);
  const slide = slides[index];
  return <section ref={ref} className="lp-companion" aria-label="تور امکانات">
    <div>
      <b><slide.icon size={19}/>{slide.name}</b>
      <h2>{slide.title}</h2>
      <div className="lp-steps">
        {slides.map((s,i) => <button key={s.name} aria-label={s.name} aria-pressed={index===i}
          onClick={() => {setPaused(true); setIndex(i);}}><s.icon size={18}/></button>)}
        <button aria-label={paused ? 'پخش تور' : 'توقف تور'} onClick={() => setPaused(!paused)}>{paused ? <Play size={16}/> : 'Ⅱ'}</button>
      </div>
    </div>
    <div className="lp-phone" aria-label="پیش‌نمایش امکانات">
      <div className="lp-row"><b><slide.icon size={18}/>{slide.name}</b><span>پیش‌نمایش</span></div>
      {slide.lines.map((line,i) => <p key={line}><span>{(i+1).toLocaleString('fa-IR')}</span>{line}</p>)}
    </div>
  </section>;
}

export function LandingPage() {
  const { setPage, setPublicTab, hasActiveSession, enterDemoMode, setSupportChatOpen } = usePatogh();
  const [menu, setMenu] = useState(false);
  const header = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!menu) return;
    const dismiss = (event: Event) => {
      if (!header.current?.contains(event.target as Node)) setMenu(false);
    };
    document.addEventListener('pointerdown', dismiss);
    document.addEventListener('focusin', dismiss);
    return () => {
      document.removeEventListener('pointerdown', dismiss);
      document.removeEventListener('focusin', dismiss);
    };
  }, [menu]);
  const menuButton = useRef<HTMLButtonElement>(null);
  const login = () => setPage(hasActiveSession ? 'dashboard' : 'login');
  const cta = <button className="lp-cta" onClick={login}>
    <span>{hasActiveSession ? 'داشبورد من' : 'ورود به پاتوق‌بات'}</span><ArrowLeft size={20}/>
  </button>;
  function visit(tab: Parameters<typeof setPublicTab>[0]) {
    setPublicTab(tab);
    setPage('public');
  }
  function go(id: string) { setMenu(false); jump(id); }
  return <div className="lp" dir="rtl" id="lp-top" tabIndex={-1}>
    <header ref={header} className="lp-header" onKeyDown={e => {
      if (e.key === 'Escape' && menu) { setMenu(false); menuButton.current?.focus(); }
    }}>
      <button className="lp-brand" onClick={() => go('lp-top')}><PatoghLogo showBeta={false}/></button>
      <button className="lp-menu" ref={menuButton} aria-controls="lp-nav" aria-expanded={menu} aria-label="منو"
        onClick={() => setMenu(!menu)}>{menu ? <X/> : <Menu/>}</button>
      <nav id="lp-nav" data-open={menu} aria-label="منوی اصلی">
        <button onClick={() => go('lp-preview')}>پیش‌نمایش</button>
        <button onClick={() => visit('guide')}>راهنما</button>
        <button onClick={() => go('lp-faq')}>پرسش‌های متداول</button>
        <button className="lp-mobile" onClick={() => { setMenu(false); setSupportChatOpen(true); }}>پشتیبانی</button>
      </nav>
      <button className="lp-login" onClick={login}>{hasActiveSession ? 'داشبورد' : 'ورود'}<ArrowLeft size={17}/></button>
    </header>
    <main>
      <StreamIntro cta={cta} preview={() => go('lp-preview')}/>
      <ControlRoom/>
      <div className="lp-wrap">
        <Companion/>
        <YaldaHero/>
        <section className="lp-faq" id="lp-faq" tabIndex={-1}>
          <h2>پرسش‌های متداول</h2>
          {questions.map(([q,a]) => <details key={q}>
            <summary>{q}<ChevronDown size={19}/></summary><p>{a}</p>
          </details>)}
        </section>
      </div>
      <section className="lp-end">
        <h2>{hasActiveSession ? 'برگرد به داشبورد.' : 'اتاق کنترلت رو بساز.'}</h2>{cta}
      </section>
    </main>
    <footer className="lp-wrap">
      <button onClick={() => go('lp-top')}><ArrowUp size={18}/>پاتوق‌بات</button>
      {!hasActiveSession && <button onClick={() => enterDemoMode('cockpit')}>نسخهٔ نمایشی</button>}
      <button onClick={() => visit('docs')}>مستندات</button>
      <button onClick={() => visit('status')}>وضعیت سرویس</button>
      <button onClick={() => visit('leaderboard')}>لیدربورد</button>
      <button onClick={() => visit('privacy')}>حریم خصوصی</button>
      <button onClick={() => visit('terms')}>شرایط استفاده</button>
      <button onClick={() => setSupportChatOpen(true)}>گفت‌وگو با پشتیبانی</button>
      <button onClick={() => setPage('support')}>تماس و ثبت درخواست</button>
      <small>© {new Date().getFullYear().toLocaleString('fa-IR',{useGrouping:false})} تیم پاتوق‌بات (PatoghBot Team) · همهٔ حقوق محفوظ است.</small>
    </footer>
  </div>;
}
