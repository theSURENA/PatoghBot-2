import React, { useEffect, useRef, useState } from 'react';
import {
  AnimatePresence,
  motion,
  useReducedMotion,
  useScroll,
  useSpring,
} from 'motion/react';
import {
  ArrowLeft,
  ArrowUp,
  ArrowUpLeft,
  ChevronDown,
  Menu,
  X,
} from 'lucide-react';
import { usePatogh } from '../context/PatoghContext';
import { PatoghLogo } from '../components/ui/PatoghLogo';
import { YaldaHero } from '../components/ui/YaldaHero';
import { PreviewWorkbench } from '../components/landing/PreviewWorkbench';
import { CapabilitiesBento } from '../components/landing/CapabilitiesBento';
import './landing.css';
import { StudioDesk } from '../components/landing/StudioDesk';

const EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];

const ONBOARDING_STEPS = [
  {
    num: '۰۱',
    title: 'اتصال حساب استریم',
    copy: 'با یک‌بار تأیید دسترسی، حسابت بدون نیاز به ورود دوباره متصل می‌ماند.',
  },
  {
    num: '۰۲',
    title: 'فعال‌سازی ربات',
    copy: 'دستور مدیریت را در چت کانال بفرست تا پاتوق‌بات پاسخ بدهد.',
  },
  {
    num: '۰۳',
    title: 'اتصال دونیت و تلگرام',
    copy: 'کلید دونوفا یا ریمیت را وارد کن و اتاق کنترل را باز کن.',
  },
];

const FAQ_ITEMS = [
  {
    q: 'قبل از ورود چطور پاتوق‌بات را امتحان کنم؟',
    a: 'در بخش پیش‌نمایش می‌توانی پیام پین کنی، دونیت آزمایشی ثبت کنی یا پاداش چنل‌پوینت را اجرا کنی. برای دیدن محیط کامل پنل هم نسخهٔ نمایشی آماده است.',
  },
  {
    q: 'آیا راه‌اندازی اتاق کنترل و داک زمان‌بر است؟',
    a: 'خیر. پس از ورود و فعال‌سازی ربات، لینک خصوصی داک و ابزارهای چت بلافاصله آمادهٔ استفاده هستند.',
  },
  {
    q: 'برای اتصال دونیت باید سرویس جدیدی بسازم؟',
    a: 'اگر دونوفا یا ریمیت داری، کافی است از بخش اتصالات کلید همان حساب را وارد کنی تا حمایت‌ها کنار چت نمایش داده شوند.',
  },
  {
    q: 'مادریتورها هم به ربات دسترسی دارند؟',
    a: 'بله. پس از معرفی مادریتور در پنل، آن‌ها می‌توانند از ابزارهای مدیریت ربات و همراه تلگرام استفاده کنند.',
  },
];

function scrollToSection(id: string) {
  const el = document.getElementById(id);
  if (!el) return;
  el.focus({ preventScroll: true });
  el.scrollIntoView({
    behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
  });
}

const ONE_AWARDS_URL = 'https://theoneawards.com';
const ONE_AWARDS_LOGO = '/app/theoneawards-logo.svg';
const FINAL_VOTE_START = Date.parse('2026-12-31T21:00:00+03:30');
const FINAL_VOTE_END = Date.parse('2027-01-14T21:00:00+03:30');
const ONE_AWARDS_PHOTOS = [
  'https://theoneawards.com/media/toa1/toa1-09-960.webp',
  'https://theoneawards.com/media/toa1/toa1-22-960.webp',
  'https://theoneawards.com/media/toa1/toa1-04-960.webp',
  'https://theoneawards.com/media/toa1/toa1-21-960.webp',
  'https://theoneawards.com/media/toa1/toa1-14-c45-720.webp',
];

function OneAwardsHeaderLink({ mobile = false }: { mobile?: boolean }) {
  return (
    <a
      className={`lp-oneawards-link${mobile ? ' is-mobile' : ''}`}
      href={ONE_AWARDS_URL}
      target="_blank"
      rel="noreferrer"
      aria-label="The One Awards، د وان آواردز، باز شدن در برگهٔ تازه"
      title="The One Awards"
    >
      <span className="lp-oneawards-wordmark" dir="ltr" aria-hidden="true">
        <span>THE ONE</span>
        <small>AWARDS</small>
      </span>
      <span className="lp-oneawards-divider" aria-hidden="true" />
      <img src={ONE_AWARDS_LOGO} alt="" width="30" height="30" decoding="async" />
      <ArrowUpLeft size={13} aria-hidden="true" className="lp-oneawards-arrow" />
    </a>
  );
}

function OneAwardsCountdown() {
  const shouldReduceMotion = useReducedMotion();
  const [now, setNow] = useState(() => Date.now());
  const [photo, setPhoto] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);

  useEffect(() => {
    if (paused || shouldReduceMotion) return;
    const t = window.setInterval(
      () => setPhoto((v) => (v + 1) % ONE_AWARDS_PHOTOS.length),
      4500,
    );
    return () => window.clearInterval(t);
  }, [paused, shouldReduceMotion]);

  const votingOpen = now >= FINAL_VOTE_START && now < FINAL_VOTE_END;
  const votingDone = now >= FINAL_VOTE_END;
  const target = votingOpen ? FINAL_VOTE_END : FINAL_VOTE_START;
  const diff = Math.max(0, target - now);
  const units = [
    { value: Math.floor(diff / 86400000), label: 'روز' },
    { value: Math.floor(diff / 3600000) % 24, label: 'ساعت' },
    { value: Math.floor(diff / 60000) % 60, label: 'دقیقه' },
    { value: Math.floor(diff / 1000) % 60, label: 'ثانیه' },
  ];

  return (
    <section className="lp-oneawards" id="lp-oneawards" aria-labelledby="lp-oneawards-title">
      <div className="lp-oneawards-inner">
        <div className="lp-oneawards-copy">
          <div className="lp-oneawards-brandline">
            <img src={ONE_AWARDS_LOGO} alt="نشان رسمی The One Awards" width="44" height="44" loading="lazy" decoding="async" />
            <span dir="ltr" aria-hidden="true">
              <strong>THE ONE</strong>
              <small>AWARDS</small>
            </span>
          </div>
          <p className="lp-oneawards-eyebrow">دورهٔ دوم · بهترین‌های یوتیوب و استریم فارسی</p>
          <h2 id="lp-oneawards-title">
            {votingDone ? 'رای‌گیری نهایی به پایان رسید.' : votingOpen ? 'رای‌گیری نهایی در حال انجام است.' : 'تا شروع رای‌گیری نهایی'}
          </h2>
          {!votingDone && (
            <div className="lp-oneawards-timer" dir="ltr" role="timer" aria-label={votingOpen ? 'زمان باقی‌مانده تا پایان رای‌گیری نهایی' : 'زمان باقی‌مانده تا شروع رای‌گیری نهایی'}>
              {units.map((u) => (
                <span key={u.label} className={`lp-oneawards-unit${u.label === 'ثانیه' ? ' is-seconds' : ''}`}>
                  <span className="lp-oneawards-digits" aria-hidden="true">
                    <strong key={u.value} className="tabular-nums">{u.value.toLocaleString('fa-IR', { minimumIntegerDigits: 2, useGrouping: false })}</strong>
                  </span>
                  <small>{u.label}</small>
                </span>
              ))}
            </div>
          )}
          <p className="lp-oneawards-dates">
            رای نهایی از <strong>۱۰ دی، ساعت ۲۱:۰۰</strong> تا <strong>۲۴ دی، ساعت ۲۱:۰۰</strong> به وقت تهران.
          </p>
          <a className="lp-oneawards-cta" href={ONE_AWARDS_URL} target="_blank" rel="noreferrer">
            <span>رفتن به سایت د وان آواردز</span>
            <ArrowUpLeft size={15} aria-hidden="true" />
          </a>
          <small className="lp-oneawards-source">
            نشان و زمان‌بندی از{' '}
            <a href="https://theoneawards.com/kit" target="_blank" rel="noreferrer">کیت رسانهٔ رسمی جشنواره</a>
            {' '}برداشته شده است.
          </small>
        </div>

        <figure
          className="lp-oneawards-gallery"
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
          onFocus={() => setPaused(true)}
          onBlur={() => setPaused(false)}
        >
          <div className="lp-oneawards-photos">
            {ONE_AWARDS_PHOTOS.map((src, i) => (
              <img
                key={src}
                src={src}
                alt={i === photo ? 'عکسی از مراسم دورهٔ اول The One Awards' : ''}
                aria-hidden={i !== photo}
                className={i === photo ? 'is-active' : ''}
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
              />
            ))}
            <span className="lp-oneawards-gallery-shade" aria-hidden="true" />
            <figcaption>از مراسم دورهٔ اول · عکس‌ها از سایت رسمی جشنواره</figcaption>
          </div>
          <div className="lp-oneawards-dots" role="group" aria-label="انتخاب عکس مراسم">
            {ONE_AWARDS_PHOTOS.map((src, i) => (
              <button
                key={src}
                type="button"
                aria-label={`عکس ${(i + 1).toLocaleString('fa-IR')} از مراسم دورهٔ اول`}
                aria-pressed={i === photo}
                className={i === photo ? 'is-active' : ''}
                onClick={() => setPhoto(i)}
              />
            ))}
          </div>
        </figure>
      </div>
      <p className="lp-oneawards-credit">
        تایمر، عکس‌ها و نشان این بخش از{' '}
        <a href={ONE_AWARDS_URL} target="_blank" rel="noreferrer">سایت رسمی The One Awards</a>
        {' '}برداشته شده و فقط برای ارجاع است.
      </p>
    </section>
  );
}

function FaqAccordion() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);
  const shouldReduceMotion = useReducedMotion();

  return (
    <section className="lp-section lp-faq-section" id="lp-faq" aria-labelledby="lp-faq-title" tabIndex={-1}>
      <motion.div
        className="lp-section-head lp-section-head-compact"
        initial={shouldReduceMotion ? false : { opacity: 0, y: 14 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.3 }}
        transition={{ duration: 0.44, ease: EASE }}
      >
        <p className="lp-eyebrow">پاسخ‌های کوتاه</p>
        <h2 id="lp-faq-title">پرسش‌های متداول</h2>
        <p className="lp-section-sub">پاسخ کوتاه به سؤال‌هایی که قبل از ورود پیش می‌آید.</p>
      </motion.div>

      <div className="lp-faq-list">
        {FAQ_ITEMS.map((item, i) => {
          const isOpen = openIndex === i;
          return (
            <div key={item.q} className="lp-faq-item">
              <button
                type="button"
                className="lp-faq-trigger"
                aria-expanded={isOpen}
                onClick={() => setOpenIndex(isOpen ? null : i)}
              >
                <span>{item.q}</span>
                <motion.span
                  className="lp-faq-chevron"
                  animate={{ rotate: isOpen ? 180 : 0 }}
                  transition={{ duration: 0.22, ease: EASE }}
                >
                  <ChevronDown size={17} aria-hidden="true" />
                </motion.span>
              </button>

              <AnimatePresence initial={false}>
                {isOpen && (
                  <motion.div
                    initial={shouldReduceMotion ? false : { height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={shouldReduceMotion ? undefined : { height: 0, opacity: 0 }}
                    transition={{ duration: 0.24, ease: EASE }}
                    style={{ overflow: 'hidden' }}
                  >
                    <p className="lp-faq-answer">{item.a}</p>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          );
        })}
      </div>
    </section>
  );
}

export function LandingPage() {
  const { setPage, setPublicTab, hasActiveSession, enterDemoMode, setSupportChatOpen } = usePatogh();
  const shouldReduceMotion = useReducedMotion();
  const [menuOpen, setMenuOpen] = useState(false);
  const headerRef = useRef<HTMLElement>(null);
  const menuBtnRef = useRef<HTMLButtonElement>(null);

  const { scrollYProgress } = useScroll();
  const smoothProgress = useSpring(scrollYProgress, { stiffness: 260, damping: 34, restDelta: 0.001 });

  useEffect(() => {
    if (!menuOpen) return;
    const onOutside = (e: Event) => {
      if (!headerRef.current?.contains(e.target as Node)) setMenuOpen(false);
    };
    document.addEventListener('pointerdown', onOutside);
    document.addEventListener('focusin', onOutside);
    return () => {
      document.removeEventListener('pointerdown', onOutside);
      document.removeEventListener('focusin', onOutside);
    };
  }, [menuOpen]);

  const handleLogin = () => setPage(hasActiveSession ? 'dashboard' : 'login');

  const visitPublic = (tab: Parameters<typeof setPublicTab>[0]) => {
    setMenuOpen(false);
    setPublicTab(tab);
    setPage('public');
  };

  const go = (id: string) => {
    setMenuOpen(false);
    scrollToSection(id);
  };

  return (
    <div className="lp" dir="rtl" id="lp-top" tabIndex={-1}>
      <div className="lp-ambient" aria-hidden="true" />

      {/* Minimal 3-zone sticky top bar */}
      <header
        ref={headerRef}
        className="lp-header"
        onKeyDown={(e) => {
          if (e.key === 'Escape' && menuOpen) {
            setMenuOpen(false);
            menuBtnRef.current?.focus();
          }
        }}
      >
        <div className="lp-header-inner">
          <button
            type="button"
            className="lp-brand"
            onClick={() => go('lp-top')}
            aria-label="پاتوق‌بات، بازگشت به بالا"
          >
            <PatoghLogo showBeta={false} size="lg" />
          </button>

          <nav className="lp-nav-desktop" aria-label="منوی اصلی">
            <button type="button" onClick={() => go('lp-preview')}>پیش‌نمایش</button>
            <button type="button" onClick={() => go('lp-features')}>امکانات</button>
            <button type="button" onClick={() => visitPublic('guide')}>راهنما</button>
            <button type="button" onClick={() => go('lp-faq')}>پرسش‌ها</button>
          </nav>

          <div className="lp-header-actions">
            <OneAwardsHeaderLink />
            <button type="button" className="lp-header-cta lp-login" onClick={handleLogin}>
              <span>{hasActiveSession ? 'داشبورد من' : 'ورود'}</span>
              <ArrowLeft size={14} aria-hidden="true" />
            </button>

            <button
              ref={menuBtnRef}
              type="button"
              className="lp-menu-toggle"
              aria-expanded={menuOpen}
              aria-controls="lp-mobile-nav"
              aria-label={menuOpen ? 'بستن منو' : 'باز کردن منو'}
              onClick={() => setMenuOpen((v) => !v)}
            >
              {menuOpen ? <X size={18} /> : <Menu size={18} />}
            </button>
          </div>
        </div>

        {!shouldReduceMotion && (
          <motion.div className="lp-scroll-line" style={{ scaleX: smoothProgress }} aria-hidden="true" />
        )}

        <AnimatePresence>
          {menuOpen && (
            <motion.nav
              id="lp-mobile-nav"
              className="lp-nav-mobile"
              aria-label="منوی موبایل"
              initial={shouldReduceMotion ? false : { opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={shouldReduceMotion ? undefined : { opacity: 0, y: -8 }}
              transition={{ duration: 0.18, ease: EASE }}
            >
              <button type="button" onClick={() => go('lp-preview')}>پیش‌نمایش</button>
              <button type="button" onClick={() => go('lp-features')}>امکانات</button>
              <button type="button" onClick={() => visitPublic('guide')}>راهنما</button>
              <button type="button" onClick={() => go('lp-faq')}>پرسش‌ها</button>
              <OneAwardsHeaderLink mobile />
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  setSupportChatOpen(true);
                }}
              >
                پشتیبانی
              </button>
            </motion.nav>
          )}
        </AnimatePresence>
      </header>

      <main className="lp-main">
        <StudioDesk />

        <div className="lp-band-alt">
          <PreviewWorkbench />
        </div>

        <CapabilitiesBento />

        {/* Minimal 3-Step Onboarding Strip */}
        <div className="lp-band-alt">
          <section className="lp-section lp-steps-section" aria-labelledby="lp-steps-title">
            <motion.div
              className="lp-section-head lp-section-head-compact"
              initial={shouldReduceMotion ? false : { opacity: 0, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.3 }}
              transition={{ duration: 0.44, ease: EASE }}
            >
              <p className="lp-eyebrow">شروع سریع</p>
              <h2 id="lp-steps-title">در سه گام آماده است.</h2>
              <p className="lp-section-sub">
                اتصال حساب، فعال‌سازی ربات و اتصال دونیت و تلگرام؛ بدون ورود دوباره.
              </p>
            </motion.div>

            <ol className="lp-onboard-grid">
              {ONBOARDING_STEPS.map((step, i) => (
                <motion.li
                  key={step.num}
                  className="lp-onboard-item"
                  initial={shouldReduceMotion ? false : { opacity: 0, y: 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.25 }}
                  transition={{ duration: 0.44, delay: i * 0.06, ease: EASE }}
                >
                  <span className="lp-onboard-num tabular-nums">{step.num}</span>
                  <h3>{step.title}</h3>
                  <p>{step.copy}</p>
                </motion.li>
              ))}
            </ol>
          </section>
        </div>

        <div className="lp-yalda-wrap">
          <YaldaHero />
        </div>

        <FaqAccordion />

        <OneAwardsCountdown />

        {/* Compact Closing CTA */}
        <section className="lp-closing" aria-label="شروع کار با پاتوق‌بات">
          <motion.div
            className="lp-closing-inner"
            initial={shouldReduceMotion ? false : { opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.3 }}
            transition={{ duration: 0.48, ease: EASE }}
          >
            <p className="lp-eyebrow">اتاق کنترل استریم</p>
            <h2>{hasActiveSession ? 'برگرد به اتاق کنترل.' : 'اتاق کنترلت را بساز.'}</h2>
            <p>فضایی آرام و فارسی برای مدیریت چت، حمایت‌ها و پاداش‌های کانال تو.</p>
            <div className="lp-hero-actions lp-closing-actions">
              <button type="button" className="lp-cta" onClick={handleLogin}>
                <span>{hasActiveSession ? 'رفتن به داشبورد' : 'ورود به پاتوق‌بات'}</span>
                <ArrowLeft size={16} aria-hidden="true" />
              </button>
              {!hasActiveSession && (
                <button
                  type="button"
                  className="lp-text-action"
                  onClick={() => enterDemoMode('cockpit')}
                >
                  <span>مشاهدهٔ نسخهٔ نمایشی</span>
                  <ArrowLeft size={15} aria-hidden="true" />
                </button>
              )}
            </div>
          </motion.div>
        </section>
      </main>

      <footer className="lp-footer">
        <div className="lp-footer-inner">
          <button type="button" className="lp-footer-top" onClick={() => go('lp-top')}>
            <ArrowUp size={15} aria-hidden="true" />
            <span>پاتوق‌بات</span>
          </button>

          <div className="lp-footer-links">
            {!hasActiveSession && (
              <button type="button" onClick={() => enterDemoMode('cockpit')}>نسخهٔ نمایشی</button>
            )}
            <button type="button" onClick={() => visitPublic('docs')}>مستندات</button>
            <button type="button" onClick={() => visitPublic('status')}>وضعیت سرویس</button>
            <button type="button" onClick={() => visitPublic('leaderboard')}>لیدربورد</button>
            <button type="button" onClick={() => visitPublic('privacy')}>حریم خصوصی</button>
            <button type="button" onClick={() => visitPublic('terms')}>شرایط استفاده</button>
            <button type="button" onClick={() => setSupportChatOpen(true)}>پشتیبانی</button>
            <button type="button" onClick={() => setPage('support')}>تماس و ثبت درخواست</button>
          </div>

          <small className="lp-footer-copy">
            © {new Date().getFullYear().toLocaleString('fa-IR', { useGrouping: false })} تیم پاتوق‌بات (PatoghBot Team) · همهٔ حقوق محفوظ است.
          </small>
        </div>
      </footer>
    </div>
  );
}
