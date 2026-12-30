import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion, useScroll, useSpring } from 'motion/react';
import { ArrowLeft, ArrowUp, Copy, Check, ChevronDown, Menu, X, CalendarDays, BookOpen } from 'lucide-react';
import { usePatogh } from '../context/PatoghContext';
import { PatoghLogo } from '../components/ui/PatoghLogo';
import { YaldaHero } from '../components/ui/YaldaHero';
import { StudioTour } from '../components/landing/StudioTour';
import { AwardsLink, OneAwards } from '../components/landing/OneAwards';
import { voteEnd } from '../components/landing/vote';
import './landing.css';
import './public-resources.css';
import { StudioDesk } from '../components/landing/StudioDesk';

const EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];

const ONBOARDING_STEPS = [
  {
    num: '۰۱',
    title: 'اتصال حساب استریم',
    copy: 'وارد پاتوق‌بات شو و دسترسی‌های لازم برای مدیریت کانالت رو تأیید کن.',
  },
  {
    num: '۰۲',
    title: 'فعال‌سازی ربات',
    copy: 'این دستور رو در چت کانالت بفرست تا پاتوق‌بات بتونه پاسخ بده.',
  },
  {
    num: '۰۳',
    title: 'باز کردن داک',
    copy: (
      <>
        لینک خصوصی داک رو از پنل بردار و در <bdi>OBS</bdi> یا <bdi>Meld Studio</bdi> باز کن.
      </>
    ),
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

function ModCommand() {
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText('/mod PATOGHbot');
      setCopied(true);
      setError(false);
    } catch {
      setError(true);
      setCopied(false);
    }
  }
  return (
    <div className="mod-command">
      <button onClick={copy} aria-label="کپی دستور مدیریت">
        <bdi dir="ltr">/mod PATOGHbot</bdi>
        {copied ? <Check size={16} /> : <Copy size={16} />}
      </button>
      <small role="status">{copied ? 'کپی شد' : error ? 'دستور را انتخاب و کپی کن.' : ''}</small>
    </div>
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
        <p className="lp-eyebrow">راهنما</p>
        <h2 id="lp-faq-title">پرسش‌های متداول</h2>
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
  const [awards, setAwards] = useState(() => Date.now() < voteEnd);
  const endAwards = useCallback(() => setAwards(false), []);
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
            <PatoghLogo showBeta={false} size="sm" />
          </button>

          <nav className="lp-nav-desktop" aria-label="منوی اصلی">
            <button type="button" onClick={() => go('lp-preview')}>
              اتاق کنترل
            </button>
            <button type="button" onClick={() => go('lp-features')}>
              امکانات
            </button>
            <a href="/blog">آموزش</a>
            <a href="/calendar">تقویم</a>
            <button type="button" onClick={() => visitPublic('guide')}>راهنما</button>
            <button type="button" onClick={() => go('lp-faq')}>
              پرسش‌ها
            </button>
          </nav>

          <div className="lp-header-actions">
            {awards && <AwardsLink />}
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
              <button type="button" onClick={() => go('lp-preview')}>
                اتاق کنترل
              </button>
              <button type="button" onClick={() => go('lp-features')}>
                امکانات
              </button>
              <a href="/blog">آموزش</a>
              <a href="/calendar">تقویم</a>
              <button type="button" onClick={() => visitPublic('guide')}>راهنما</button>
              <button type="button" onClick={() => go('lp-faq')}>
                پرسش‌ها
              </button>
              {awards && <button onClick={() => go('lp-oneawards')}>The One Awards</button>}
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

        {awards && <OneAwards onEnd={endAwards} />}
        <StudioTour />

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
              <h2 id="lp-steps-title">سه قدم تا اولین پخش</h2>
              <p className="lp-section-sub">از اولین ورود تا باز کردن داک کنار صحنهٔ پخش.</p>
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
                  {i === 1 && <ModCommand />}
                </motion.li>
              ))}
            </ol>
          </section>
        </div>

        <div className="lp-yalda-wrap">
          <YaldaHero />
        </div>

        <section className="lp-section lp-resource-strip" aria-label="آموزش و تقویم پاتوق">
          <div className="lp-resource-box">
            <span className="lp-resource-symbol" aria-hidden="true"><BookOpen size={25}/></span>
            <div><p className="lp-eyebrow">مرکز آموزش</p><h2>راه ساده‌ترِ استریم</h2><p>راهنماهای ابزارها و شروع سریع، در یک جای مشخص.</p></div>
            <a href="/blog" className="lp-text-action">دیدن آموزش‌ها <ArrowLeft size={16}/></a>
          </div>
          <div className="lp-resource-box lp-resource-calendar">
            <span className="lp-resource-symbol" aria-hidden="true"><CalendarDays size={25}/></span>
            <div><span className="lp-resource-soon">به‌زودی</span><h2>تقویم پخش روی صفحهٔ اصلی</h2><p>نمای ویژهٔ رویدادها و پخش‌ها اینجا تکمیل می‌شود؛ تقویم را از صفحهٔ خودش ببین.</p></div>
            <a className="lp-text-action" href="/calendar">رفتن به تقویم <ArrowLeft size={16}/></a>
          </div>
        </section>

        <FaqAccordion />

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
            <h2>{hasActiveSession ? 'برگرد به اتاق کنترل.' : 'آمادهٔ پخشی؟'}</h2>
            <p>چت، حمایت‌ها و پاداش‌ها کنار صحنهٔ استریم تو.</p>
            <div className="lp-hero-actions lp-closing-actions">
              <button type="button" className="lp-cta" onClick={handleLogin}>
                <span>{hasActiveSession ? 'رفتن به داشبورد' : 'ورود به پاتوق‌بات'}</span>
                <ArrowLeft size={16} aria-hidden="true" />
              </button>
              {!hasActiveSession && (
                <button type="button" className="lp-text-action" onClick={() => enterDemoMode('cockpit')}>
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
            <a href="/blog">مرکز آموزش</a>
            <a href="/calendar">تقویم پخش</a>
            {!hasActiveSession && (
              <button type="button" onClick={() => enterDemoMode('cockpit')}>
                نسخهٔ نمایشی
              </button>
            )}
            <button type="button" onClick={() => visitPublic('pricing')}>
              تعرفه‌ها
            </button>
            <button type="button" onClick={() => visitPublic('docs')}>
              مستندات
            </button>
            <button type="button" onClick={() => visitPublic('status')}>
              وضعیت سرویس
            </button>
            <button type="button" onClick={() => visitPublic('leaderboard')}>
              لیدربورد
            </button>
            <button type="button" onClick={() => visitPublic('privacy')}>
              حریم خصوصی
            </button>
            <button type="button" onClick={() => visitPublic('terms')}>
              شرایط استفاده
            </button>
            <button type="button" onClick={() => setSupportChatOpen(true)}>
              پشتیبانی
            </button>
            <button type="button" onClick={() => setPage('support')}>
              تماس و ثبت درخواست
            </button>
          </div>

          <small className="lp-footer-copy">
            © {new Date().getFullYear().toLocaleString('fa-IR', { useGrouping: false })} تیم پاتوق‌بات (PatoghBot Team) · همهٔ حقوق محفوظ است.
          </small>
        </div>
      </footer>
    </div>
  );
}
