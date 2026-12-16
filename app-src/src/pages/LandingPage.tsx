import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown, ArrowLeft, ArrowUp, AudioLines, ChevronDown,
  Coins, Heart, Menu, MessageSquare, Pin, Play, Radio, RotateCcw,
  Send, Smartphone, Sparkles, X, type LucideIcon,
} from 'lucide-react';
import { usePatogh } from '../context/PatoghContext';
import { YaldaHero } from '../components/ui/YaldaHero';
import { PatoghLogo } from '../components/ui/PatoghLogo';
import './landing.css';

const questions = [
  ['کجا به VPN نیاز ندارم؟', 'در ایران می‌تونی اتاق کنترل پاتوق‌بات رو بدون VPN باز کنی. دسترسی به خود سایت و پخش Kick به اتصال اینترنتت بستگی داره.'],
  ['چطور ربات رو به کانالم وصل کنم؟', 'با حساب Kick وارد شو و دسترسی‌ها رو تأیید کن. بعد دستور مدیریت ربات رو از راهنمای اتصال کپی کن و توی چت کانالت بفرست تا ربات بتونه جواب بده.'],
  ['برای دونیت باید سرویس جدیدی بسازم؟', 'اگه دونوفا یا ریمیت داری، کافیه از بخش اتصالات همون حساب رو به پاتوق‌بات وصل کنی.'],
];

function jump(id: string) {
  const target = document.getElementById(id);
  target?.focus({ preventScroll: true });
  target?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
}

// The illustration is static SVG. Only its enclosing layer moves.
const Waves = React.memo(function Waves() {
  return <svg className="lp-waves" viewBox="0 0 1600 600" preserveAspectRatio="none" aria-hidden="true">
    <defs>
      <linearGradient id="jade-line">
        <stop stopColor="#22cf98" stopOpacity=".05" />
        <stop offset=".18" stopColor="#65ffc2" />
        <stop offset=".49" stopColor="#48fbb6" stopOpacity=".12" />
        <stop offset=".83" stopColor="#45eeb4" />
        <stop offset="1" stopColor="#349391" stopOpacity=".1" />
      </linearGradient>
    </defs>
    {Array.from({length: 42}, (_, i) =>
      <path key={i} stroke="url(#jade-line)" fill="none" opacity={.52 - i * .011}
        d={`M-40 ${155+i*8} C260 ${-75+i*14} 280 ${465-i*5} 740 350 S1280 ${-90+i*16} 1640 ${235+i*4}`} />)}
  </svg>;
});

function Chat({ compact = false }: { compact?: boolean }) {
  const [pinned, setPinned] = useState(false);
  const messages = ['درود بچه‌ها!', 'بازی بعدی چیه؟', 'یه دست دیگه بریم؟', 'چه بردی بود!'];
  return <div className="lp-chat">
    <div className="lp-row"><b><MessageSquare size={18}/>چت زنده</b><span className="lp-dot">نمایشی</span></div>
    {(pinned ? [1,0,2,3] : [0,1,2,3]).slice(0, compact ? 3 : 4).map(i =>
      <div key={i} className={i === 1 && pinned ? 'lp-message is-pinned' : 'lp-message'}>
        <i data-face={i} aria-hidden="true"/>{messages[i]}
        {i === 1 && <button className="lp-pin" aria-pressed={pinned} aria-label="پین پیام بازی بعدی" onClick={() => setPinned(!pinned)}>
          <Pin size={15} fill={pinned ? 'currentColor' : 'none'}/>{pinned ? 'برداشتن پین' : 'پین کن'}
        </button>}
      </div>)}
  </div>;
}

function Goal({ compact = false }: { compact?: boolean }) {
  const [raised, setRaised] = useState(false);
  const percent = raised ? 80 : 65;
  return <div className="lp-goal">
    <div className="lp-row"><b><Heart size={18}/>هدف دونیت</b><strong aria-live="polite">{raised ? '۸۰٪' : '۶۵٪'}</strong></div>
    {!compact && <div className="lp-meter">
      <svg viewBox="0 0 120 120" aria-hidden="true">
        <circle cx="60" cy="60" r="54" />
        <circle cx="60" cy="60" r="54" pathLength="100" strokeDasharray="100" strokeDashoffset={100-percent}/>
      </svg>
      <Heart key={percent} fill="currentColor" size={52}/>
    </div>}
    {compact && <div className="lp-track"><i style={{width:percent+'%'}}/></div>}
    <div className="lp-row"><span>{raised ? 'حمایت ثبت شد' : 'میکروفون جدید'}</span>
      <button onClick={() => setRaised(!raised)}>{raised ? <RotateCcw size={16}/> : <Heart size={16}/>}{raised ? 'از نو' : 'دونیت آزمایشی'}</button>
    </div>
  </div>;
}

function Reward({ compact = false }: { compact?: boolean }) {
  const [step, setStep] = useState(0);
  useEffect(() => {
    if (step === 0 || step === 3) return;
    const timer = window.setTimeout(() => setStep(step + 1), 850);
    return () => clearTimeout(timer);
  }, [step]);
  const labels = ['تشویق مجازی', 'امتیاز خرج شد', 'نمایش افکت', 'تشویق شدی!'];
  return <div className="lp-reward" data-step={step}>
    <div className="lp-row"><b><Coins size={19}/>چنل‌پوینت</b><span>۵۰۰ امتیاز</span></div>
    {!compact && <div className="lp-bars" aria-hidden="true">
      {Array.from({length:35}, (_,i) => <i key={i} style={{height: (12+Math.abs(Math.sin(i*4))*Math.sin(i/11)*80)+'%', animationDelay: -i*.085+'s'}}/>)}
      <Sparkles size={53}/>
    </div>}
    <div className="lp-row"><span aria-live="polite">{labels[step]}</span>
      <button disabled={step === 1 || step === 2} onClick={() => setStep(1)}>
        {step === 3 ? <RotateCcw size={15}/> : <Play size={15}/>}{step === 3 ? 'تکرار' : 'اجرای پاداش'}
      </button>
    </div>
  </div>;
}

function ControlRoom() {
  const stage = useRef<HTMLDivElement>(null);
  function tilt(event: React.PointerEvent<HTMLDivElement>) {
    if (event.pointerType === 'touch' && event.type === 'pointermove') return;
    const el = event.currentTarget;
    const box = el.getBoundingClientRect();
    el.style.setProperty('--turn', ((event.clientX-box.left)/box.width-.5)*4+'deg');
  }
  function reset() { stage.current?.style.removeProperty('--turn'); }
  return <div className="lp-stage" id="lp-preview" ref={stage} tabIndex={-1}
    onPointerMove={tilt} onPointerDown={tilt} onPointerLeave={reset} onPointerCancel={reset} onPointerUp={reset}>
    <Waves/>
    <div className="lp-roll">
      <div className="lp-room">
        <div className="lp-room-head lp-row">
          <b><Radio size={21}/>اتاق کنترل</b>
          <span>پیش‌نمایش تعاملی</span>
        </div>
        <div className="lp-grid"><Chat compact/><Goal compact/><Reward compact/></div>
      </div>
    </div>
  </div>;
}

function Chapter({icon: Icon, label, title, copy, children}: {
  icon: LucideIcon; label: string; title: string; copy: string; children: React.ReactNode;
}) {
  return <section className="lp-chapter">
    <div>
      <b className="lp-label"><Icon size={20}/>{label}</b>
      <h2>{title}</h2>
      <p>{copy}</p>
    </div>
    <div className="lp-scene">{children}</div>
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
  const login = () => setPage(hasActiveSession ? 'cockpit' : 'login');
  const cta = <button className="lp-cta" onClick={login}>
    <span>{hasActiveSession ? 'اتاق کنترل من' : <>ورود با <bdi>Kick</bdi></>}</span><ArrowLeft size={20}/>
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
        <button onClick={() => go('lp-features')}>امکانات</button>
        <button onClick={() => visit('guide')}>راهنما</button>
        <button onClick={() => go('lp-faq')}>پرسش‌های متداول</button>
      </nav>
      <button className="lp-login" onClick={login}>{hasActiveSession ? 'اتاق کنترل' : 'ورود'}<ArrowLeft size={17}/></button>
    </header>
    <main>
      <section className="lp-hero">
        <div className="lp-intro">
          <p>فارسی، برای استریمر ایرانی</p>
          <h1>اتاق کنترل <bdi>Kick</bdi><br/><em>بدون <bdi>VPN</bdi></em></h1>
          <div className="lp-actions">{cta}<button onClick={() => go('lp-preview')}>امتحان کن <ArrowDown size={18}/></button></div>
        </div>
        <ControlRoom/>
        {!hasActiveSession && <button className="lp-demo" onClick={() => enterDemoMode('cockpit')}>ورود به نسخهٔ نمایشی <ArrowLeft size={17}/></button>}
      </section>
      <div id="lp-features" className="lp-wrap" tabIndex={-1}>
        <Chapter icon={MessageSquare} label="چت زنده" title="پیام مهم گم نمی‌شه." copy="وسط شلوغی چت، سؤال بازی بعدی رو پین کن تا بالای پیام‌ها بمونه.">
          <Chat/>
        </Chapter>
        <Chapter icon={Heart} label="دونوفا و ریمیت" title="هر دونیت، یک قدم نزدیک‌تر." copy="برای استریمت هدف بذار. با یه دونیت آزمایشی ببین چقدر به میکروفون جدید نزدیک می‌شی.">
          <Goal/>
        </Chapter>
        <Chapter icon={AudioLines} label="چنل‌پوینت" title="نوبت بیننده‌هاست." copy="بیننده امتیاز خرج می‌کنه و صدا، تصویر و پیام به ترتیبی که چیدی اجرا می‌شن.">
          <Reward/>
        </Chapter>
        <Chapter icon={Smartphone} label="همراه تلگرام" title="از گوشی هم کنترل کن." copy="اعلان دونیت رو توی تلگرام بگیر و از مینی‌اپ به چت کانالت سر بزن.">
          <div className="lp-phone">
            <div className="lp-row"><b><Send size={18}/>پاتوق‌بات</b><span>پیش‌نمایش</span></div>
            <p>پخش زنده شروع شد <Radio size={18}/></p>
            <p><Heart size={18}/>حمایت تازه از دونوفا</p>
            <p>هدف میکروفون به ۸۰٪ رسید.</p>
          </div>
        </Chapter>
        <YaldaHero/>
        <section className="lp-faq" id="lp-faq" tabIndex={-1}>
          <h2>پرسش‌های متداول</h2>
          {questions.map(([q,a]) => <details key={q}>
            <summary>{q}<ChevronDown size={19}/></summary><p>{a}</p>
          </details>)}
        </section>
      </div>
      <section className="lp-end">
        <h2>{hasActiveSession ? 'برگرد به اتاق کنترل.' : 'کانالت رو وصل کن.'}</h2>{cta}
      </section>
    </main>
    <footer className="lp-wrap">
      <button onClick={() => go('lp-top')}><ArrowUp size={18}/>پاتوق‌بات</button>
      <button onClick={() => visit('docs')}>مستندات</button>
      <button onClick={() => visit('status')}>وضعیت سرویس</button>
      <button onClick={() => visit('leaderboard')}>لیدربورد</button>
      <button onClick={() => setSupportChatOpen(true)}>پشتیبانی</button>
    </footer>
  </div>;
}
