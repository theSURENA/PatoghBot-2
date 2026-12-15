import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  Copy,
  Flame,
  HeartHandshake,
  Layers,
  MessageSquare,
  Music2,
  Pin,
  Radio,
  ShieldCheck,
  Sparkles,
  Terminal,
  Trash2,
  Zap,
} from 'lucide-react';
import { usePatogh } from '../context/PatoghContext';
import { DEMO_FAQ } from '../data/demoData';
import { formatFaNumber, formatToman } from '../utils/formatters';
import { Bdi } from '../components/ui/Bdi';
import { AmberButton, GlassButton, GlassCard } from '../components/ui/GlassPrimitives';
import { LivePulse } from '../components/ui/LivePulse';
import { PublicChrome } from '../components/ui/PublicChrome';
import { YaldaHero } from '../components/ui/YaldaHero';

type ShowcaseTab = 'chat' | 'goal' | 'song' | 'poll';

export function LandingPage() {
  const {
    setPage,
    setPublicTab,
    enterDemoMode,
    hasActiveSession,
    showToast,
    donationGoal,
  } = usePatogh();

  const [copiedCmd, setCopiedCmd] = useState(false);
  const [showcaseTab, setShowcaseTab] = useState<ShowcaseTab>('chat');
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const handleCopyMod = () => {
    if (navigator.clipboard) {
      void navigator.clipboard.writeText('/mod PATOGHbot');
    }
    setCopiedCmd(true);
    showToast('دستور /mod PATOGHbot کپی شد.', 'success');
    setTimeout(() => setCopiedCmd(false), 2000);
  };

  const goalPct = Math.min(
    100,
    Math.round((donationGoal.currentAmount / Math.max(1, donationGoal.targetAmount)) * 100)
  );

  return (
    <PublicChrome>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-8 sm:pt-12 space-y-20">
        <YaldaHero />
        {/* HERO SECTION */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: 'easeOut' }}
            className="lg:col-span-6 space-y-6"
          >
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full glass-panel text-xs font-semibold text-[var(--accent-ink)]">
              <Sparkles className="w-3.5 h-3.5" />
              <span>پاتوق استریمر فارسی · جایگزین فارسی BotRix</span>
            </div>

            <h1 className="text-3xl sm:text-5xl font-black text-[var(--text-primary)] leading-[1.25]">
              چتی که واقعاً می‌خوانی
            </h1>

            <p className="text-base sm:text-lg text-[var(--text-secondary)] leading-8 max-w-xl">
              درود! پاتوق‌بات چت شلوغ استریم <Bdi className="font-semibold">Kick</Bdi> را به یک
              اتاق کنترل گرم، خوانا و بدون شلوغی تبدیل می‌کند. همگام با دونوفا و ریمیت، ویجت‌های
              آماده‌ی <Bdi>OBS</Bdi>، چنل‌پوینت و ربات تلگرام — بدون نیاز به <Bdi>VPN</Bdi>.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              {hasActiveSession ? (
                <AmberButton onClick={() => setPage('cockpit')} className="px-6 py-3 text-sm">
                  رفتن به اتاق کنترل استریم
                  <ArrowLeft className="w-4 h-4" />
                </AmberButton>
              ) : (
                <AmberButton onClick={() => setPage('login')} className="px-6 py-3 text-sm">
                  ورود سریع با <Bdi>Kick</Bdi>
                  <ArrowLeft className="w-4 h-4" />
                </AmberButton>
              )}
              <GlassButton onClick={() => enterDemoMode('cockpit')} className="px-5 py-3 text-sm">
                <Radio className="w-4 h-4 text-[var(--accent-ink)]" />
                پیش‌نمایش اتاق کنترل (نمایشی)
              </GlassButton>
            </div>

            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-2 text-xs text-[var(--text-muted)]">
              <span className="inline-flex items-center gap-1.5">
                <Check className="w-4 h-4 text-[var(--accent-ink)]" />
                نصب با یک دستور <Bdi mono>/mod PATOGHbot</Bdi>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Check className="w-4 h-4 text-[var(--accent-ink)]" />
                اتصال مستقیم دونوفا و ریمیت
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Check className="w-4 h-4 text-[var(--accent-ink)]" />
                ورود دسکتاپ با QR بدون فیلترشکن
              </span>
            </div>
          </motion.div>

          {/* FLOATING LIQUID GLASS COCKPIT PREVIEW */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.08, ease: 'easeOut' }}
            className="lg:col-span-6"
          >
            <motion.div
              animate={{ y: [0, -6, 0] }}
              transition={{ duration: 6, repeat: Infinity, ease: 'easeInOut' }}
              className="glass-card p-4 sm:p-5 relative overflow-hidden"
            >
              {/* Preview Header */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3.5 mb-3.5 border-b border-[var(--border-subtle)]">
                <div className="flex items-center gap-2.5">
                  <LivePulse active label="پخش زنده · پیش‌نمایش" />
                  <span className="text-xs text-[var(--text-muted)]">
                    <Bdi>demo_streamer</Bdi>
                  </span>
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <span className="px-2.5 py-1 rounded-full bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-primary)] font-semibold tabular-nums">
                    {formatFaNumber(348)} بیننده
                  </span>
                  <span className="px-2.5 py-1 rounded-full bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[var(--accent-ink)] font-semibold">
                    ۲۴ ویجت <Bdi>OBS</Bdi>
                  </span>
                </div>
              </div>

              {/* Pinned notice inside preview */}
              <div className="mb-3 rounded-xl px-3 py-2 bg-[var(--accent-soft)] border border-[var(--accent-border)] flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <Pin className="w-3.5 h-3.5 text-[var(--accent-ink)] shrink-0" />
                  <span className="truncate text-[var(--text-primary)]">
                    <strong className="text-[var(--accent-ink)]">demo_mod:</strong> درود بچه‌ها!
                    قرعه‌کشی <Bdi>!شرکت</Bdi> تا لحظاتی دیگر باز می‌شه.
                  </span>
                </div>
                <span className="text-[11px] text-[var(--text-muted)] shrink-0">پین‌شده</span>
              </div>

              {/* Mini chat lines */}
              <div className="space-y-2.5">
                <div className="rounded-xl px-3 py-2.5 bg-[var(--bg-elevated)] flex items-start justify-between gap-2">
                  <div className="text-xs leading-6">
                    <span className="inline-block px-1.5 py-0.5 rounded bg-[#8B7CF6]/20 text-[#C4B5FD] text-[10px] font-bold ml-1.5">
                      VIP
                    </span>
                    <span className="font-bold text-[#FFC966] ml-1.5">سارا:</span>
                    <span className="text-[var(--text-primary)]">
                      درود امیر! استریم امشب خیلی تمیز و خواناست.
                    </span>
                  </div>
                  <span className="text-[10px] text-[var(--text-muted)] shrink-0">۲۱:۱۲</span>
                </div>

                <div className="rounded-xl px-3 py-2.5 bg-[var(--bg-elevated)] flex items-start justify-between gap-2">
                  <div className="text-xs leading-6">
                    <span className="inline-block px-1.5 py-0.5 rounded bg-[var(--accent-soft)] text-[var(--accent-ink)] text-[10px] font-bold ml-1.5">
                      ربات
                    </span>
                    <span className="font-bold text-[#F5B544] ml-1.5">پاتوق‌بات:</span>
                    <span className="text-[var(--text-primary)]">
                      نرخ لحظه‌ای دلار: ۸۲٬۴۰۰ تومان | تتر: ۸۲٬۶۵۰ تومان
                    </span>
                  </div>
                  <span className="text-[10px] text-[var(--text-muted)] shrink-0">۲۱:۱۳</span>
                </div>

                <div className="rounded-xl px-3 py-2.5 bg-[var(--accent-soft)] border border-[var(--accent-border)] flex items-center justify-between gap-2">
                  <div className="text-xs leading-6">
                    <span className="font-bold text-[var(--accent-ink)] ml-1.5">ممد_کلان:</span>
                    <span className="text-[var(--text-primary)]">
                      حمایت {formatToman(250000)} از دونوفا ارسال شد!
                    </span>
                  </div>
                  <HeartHandshake className="w-4 h-4 text-[var(--accent-ink)] shrink-0" />
                </div>
              </div>

              {/* Embedded Donofa goal */}
              <div className="mt-4 pt-3.5 border-t border-[var(--border-subtle)] space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[var(--text-primary)]">
                    هدف دونیت: {donationGoal.title}
                  </span>
                  <span className="font-bold text-[var(--accent-ink)] tabular-nums">
                    {formatFaNumber(goalPct)}٪
                  </span>
                </div>
                <div className="h-2.5 rounded-full bg-[var(--bg-elevated)] overflow-hidden">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${goalPct}%`,
                      background: 'linear-gradient(90deg, #FFC966 0%, #F5B544 100%)',
                    }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)] tabular-nums">
                  <span>{formatToman(donationGoal.currentAmount)} جمع‌شده</span>
                  <span>هدف: {formatToman(donationGoal.targetAmount)}</span>
                </div>
              </div>
            </motion.div>
          </motion.div>
        </section>

        {/* FEATURES GRID — EVERY CARD HAS REAL MINI-UI PREVIEW */}
        <section className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)]">
                ابزارهای یکپارچه‌ی استریمر فارسی
              </h2>
              <p className="text-sm text-[var(--text-secondary)] mt-1.5">
                هر قابلیت با پیش‌نمایش واقعی طراحی شده تا در میانه‌ی استریم کمترین کلیک را بگیرد.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setPublicTab('guide');
                setPage('public');
              }}
              className="glass-btn px-4 py-2 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 self-start sm:self-auto"
            >
              مشاهده‌ی راهنما و قالب‌ها
              <ArrowLeft className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {/* Feature 1: Live chat */}
            <GlassCard className="flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-[var(--accent-ink)]">
                  <MessageSquare className="w-4 h-4" />
                  <h3 className="text-base font-bold text-[var(--text-primary)]">
                    اتاق کنترل و فیلتر چت زنده
                  </h3>
                </div>
                <p className="text-xs text-[var(--text-secondary)] leading-6">
                  بزرگ‌ترین پنل صفحه با فیلتر سریع دونیت و دستورها و دکمه‌ی پین یا تایم‌اوت روی هاور.
                </p>
              </div>
              <div className="glass-panel rounded-2xl p-3 space-y-2 text-[11px]">
                <div className="flex items-center justify-between gap-2 bg-[var(--bg-elevated)] rounded-xl px-2.5 py-2">
                  <span className="truncate text-[var(--text-primary)]">
                    <strong className="text-[#FFC966]">پارسا:</strong> !شرکت
                  </span>
                  <div className="flex items-center gap-1 text-[var(--text-muted)]">
                    <Pin className="w-3 h-3 text-[var(--accent-ink)]" />
                    <Trash2 className="w-3 h-3" />
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="px-2 py-0.5 rounded-full bg-[var(--accent-soft)] text-[var(--accent-ink)] font-semibold">
                    همه
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-[var(--bg-elevated)] text-[var(--text-muted)]">
                    دونیت‌ها
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-[var(--bg-elevated)] text-[var(--text-muted)]">
                    فقط مادها
                  </span>
                </div>
              </div>
            </GlassCard>

            {/* Feature 2: Built-in Persian Commands */}
            <GlassCard className="flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-[var(--accent-ink)]">
                  <Terminal className="w-4 h-4" />
                  <h3 className="text-base font-bold text-[var(--text-primary)]">
                    دستورات بومی و نرخ‌های لحظه‌ای
                  </h3>
                </div>
                <p className="text-xs text-[var(--text-secondary)] leading-6">
                  پاسخ فوری به <Bdi>!دلار</Bdi>، <Bdi>!طلا</Bdi>، <Bdi>!هوا</Bdi>، <Bdi>!فال</Bdi>،
                  شبکه‌های اجتماعی و ساخت دستور از داخل چت با <Bdi>!addcom</Bdi>.
                </p>
              </div>
              <div className="glass-panel rounded-2xl p-3 space-y-2 text-[11px]">
                <div className="flex items-center justify-between">
                  <Bdi mono className="text-[var(--accent-ink)] font-bold">
                    !طلا
                  </Bdi>
                  <span className="text-[var(--text-muted)]">فعال · خودکار</span>
                </div>
                <div className="rounded-xl bg-[var(--bg-elevated)] px-2.5 py-2 text-[var(--text-primary)]">
                  طلای ۱۸ عیار: ۶٬۲۱۰٬۰۰۰ تومان | سکه: ۷۵٬۴۰۰٬۰۰۰ تومان
                </div>
              </div>
            </GlassCard>

            {/* Feature 3: Action Chain & GIF Donations */}
            <GlassCard className="flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-[var(--accent-ink)]">
                  <Flame className="w-4 h-4" />
                  <h3 className="text-base font-bold text-[var(--text-primary)]">
                    چنل‌پوینت و گیف دونیت زنجیره‌ای
                  </h3>
                </div>
                <p className="text-xs text-[var(--text-secondary)] leading-6">
                  مراحل قابل چیدمان صدا، ویدیو، <Bdi>GIF</Bdi>، متن و <Bdi>TTS</Bdi> با اجرای
                  نوبتی و بدون تداخل روی صحنه.
                </p>
              </div>
              <div className="glass-panel rounded-2xl p-3 space-y-2 text-[11px]">
                <div className="flex items-center justify-between gap-1.5">
                  <span className="px-2 py-1 rounded-lg bg-[var(--bg-elevated)] text-[var(--text-primary)]">
                    ۱. صدا
                  </span>
                  <span className="text-[var(--text-muted)]">←</span>
                  <span className="px-2 py-1 rounded-lg bg-[var(--accent-soft)] text-[var(--accent-ink)] font-semibold">
                    ۲. گیف روی صحنه
                  </span>
                  <span className="text-[var(--text-muted)]">←</span>
                  <span className="px-2 py-1 rounded-lg bg-[var(--bg-elevated)] text-[var(--text-primary)]">
                    ۳. <Bdi>TTS</Bdi>
                  </span>
                </div>
                <div className="text-[var(--text-muted)]">
                  هماهنگ با دونوفا و ریمیت · تست زنده با یک کلیک
                </div>
              </div>
            </GlassCard>

            {/* Feature 4: Donofa & Reymit */}
            <GlassCard className="flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-[var(--accent-ink)]">
                  <HeartHandshake className="w-4 h-4" />
                  <h3 className="text-base font-bold text-[var(--text-primary)]">
                    همگام‌سازی دونوفا و ریمیت
                  </h3>
                </div>
                <p className="text-xs text-[var(--text-secondary)] leading-6">
                  ارسال ایمن کلید خام فقط به سرور (بدون ذخیره در مرورگر)، هدف دونیت و تشکر خودکار در چت.
                </p>
              </div>
              <div className="glass-panel rounded-2xl p-3 space-y-2 text-[11px]">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[var(--text-primary)]">دونوفا متصل</span>
                  <span className="text-[var(--accent-ink)] font-bold tabular-nums">۶۵٪ هدف</span>
                </div>
                <div className="h-2 rounded-full bg-[var(--bg-elevated)] overflow-hidden">
                  <div className="h-full w-[65%] rounded-full bg-[#F5B544]" />
                </div>
              </div>
            </GlassCard>

            {/* Feature 5: 24 OBS Widgets */}
            <GlassCard className="flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-[var(--accent-ink)]">
                  <Layers className="w-4 h-4" />
                  <h3 className="text-base font-bold text-[var(--text-primary)]">
                    ۲۴ ویجت شیشه‌ای آماده <Bdi>OBS</Bdi>
                  </h3>
                </div>
                <p className="text-xs text-[var(--text-secondary)] leading-6">
                  ویرایشگر تصویری با جابه‌جایی روی صحنه، بسته‌های تم آماده و لینک <Bdi>Browser Source</Bdi>.
                </p>
              </div>
              <div className="glass-panel rounded-2xl p-3 flex items-center justify-between gap-2 text-[11px]">
                <div className="flex items-center gap-1.5">
                  <span className="w-4 h-4 rounded-full bg-[#F5B544] border border-white/30" />
                  <span className="w-4 h-4 rounded-full bg-[#8B7CF6] border border-white/30" />
                  <span className="w-4 h-4 rounded-full bg-[#1C1829] border border-white/30" />
                  <span className="w-4 h-4 rounded-full bg-[#F3EFE6] border border-black/20" />
                </div>
                <span className="text-[var(--text-primary)] font-semibold">۴ تم شیشه‌ای</span>
              </div>
            </GlassCard>

            {/* Feature 6: Telegram & Mini-App */}
            <GlassCard className="flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-[var(--accent-ink)]">
                  <Zap className="w-4 h-4" />
                  <h3 className="text-base font-bold text-[var(--text-primary)]">
                    اعلان تلگرام و مینی‌اپ موبایل
                  </h3>
                </div>
                <p className="text-xs text-[var(--text-secondary)] leading-6">
                  گزارش شروع استریم، پیام دونیت و کنترل سریع چت با <Bdi>@PatoghKickBot</Bdi>.
                </p>
              </div>
              <div className="glass-panel rounded-2xl p-3 space-y-1.5 text-[11px]">
                <div className="flex items-center justify-between text-[var(--accent-ink)] font-semibold">
                  <Bdi>@PatoghKickBot</Bdi>
                  <span>مینی‌اپ فعال</span>
                </div>
                <div className="text-[var(--text-primary)]">
                  گزارش شبانه: ۲٬۴۸۰ پیام چت و ۱٬۰۰۰٬۰۰۰ تومان حمایت ثبت شد.
                </div>
              </div>
            </GlassCard>
          </div>
        </section>

        {/* LIVE WIDGETS SHOWCASE GALLERY */}
        <section className="glass-card p-5 sm:p-8 space-y-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h2 className="text-2xl font-extrabold text-[var(--text-primary)]">
                گالری زنده‌ی ویجت‌های <Bdi>Liquid Glass</Bdi>
              </h2>
              <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-1">
                پیش‌نمایش واقعی ویجت‌ها روی صحنه‌ی استریم قبل از کپی لینک به <Bdi>OBS Studio</Bdi>
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'chat', label: 'چت شیشه‌ای' },
                  { id: 'goal', label: 'هدف دونیت' },
                  { id: 'song', label: 'آهنگ در حال پخش' },
                  { id: 'poll', label: 'نظرسنجی زنده' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setShowcaseTab(tab.id)}
                  className={`px-3.5 py-2 rounded-full text-xs font-semibold transition-colors ${
                    showcaseTab === tab.id
                      ? 'amber-cta'
                      : 'glass-btn text-[var(--text-secondary)]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* Scene Canvas */}
          <div
            className="rounded-[22px] p-6 sm:p-10 min-h-[260px] flex items-center justify-center relative overflow-hidden border border-[var(--border-subtle)]"
            style={{
              background:
                'radial-gradient(circle at 20% 20%, rgba(245,181,68,0.18), transparent 48%), radial-gradient(circle at 80% 80%, rgba(139,124,246,0.2), transparent 52%), #110E1A',
            }}
          >
            {showcaseTab === 'chat' && (
              <div className="w-full max-w-md glass-panel rounded-[20px] p-4 space-y-2.5 text-xs text-[#F4F1EA]">
                <div className="flex items-center justify-between pb-2 border-b border-white/10">
                  <span className="font-bold text-[#FFC966]">چت استریم</span>
                  <span className="text-[11px] text-[#A79F92]">پوسته: کهربایی</span>
                </div>
                <div>
                  <span className="text-[#FFC966] font-bold">سارا:</span> درود بچه‌ها، همگی
                  خوش‌اومدین!
                </div>
                <div>
                  <span className="text-[#A78BFA] font-bold">نیما:</span> ویجت‌های جدید روی صحنه
                  خیلی شفاف و خوش‌رنگن.
                </div>
                <div>
                  <span className="text-[#F5B544] font-bold">پاتوق‌بات:</span> استریم از ۲ ساعت
                  پیش فعاله!
                </div>
              </div>
            )}

            {showcaseTab === 'goal' && (
              <div className="w-full max-w-md glass-panel rounded-[20px] p-5 space-y-3 text-[#F4F1EA]">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold">هدف: تامین میکروفون استودیویی</span>
                  <span className="font-bold text-[#FFC966] tabular-nums">۶۵٪</span>
                </div>
                <div className="h-3 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full rounded-full w-[65%]"
                    style={{ background: 'linear-gradient(90deg, #FFC966, #F5B544)' }}
                  />
                </div>
                <div className="flex justify-between text-[11px] text-[#A79F92] tabular-nums">
                  <span>۶٬۴۵۰٬۰۰۰ تومان</span>
                  <span>۱۰٬۰۰۰٬۰۰۰ تومان</span>
                </div>
              </div>
            )}

            {showcaseTab === 'song' && (
              <div className="w-full max-w-sm glass-panel rounded-[20px] p-4 flex items-center gap-3.5 text-[#F4F1EA]">
                <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-[#F5B544]/40 to-[#8B7CF6]/40 border border-white/15 flex items-center justify-center shrink-0">
                  <Music2 className="w-5 h-5 text-[#FFC966]" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold truncate">شب‌های تهران (Lo-Fi)</div>
                  <div className="text-[11px] text-[#A79F92] truncate">
                    Kourosh Beats · درخواست سارا
                  </div>
                </div>
                <span className="text-[11px] text-[#FFC966] font-bold tabular-nums">۰۳:۴۲</span>
              </div>
            )}

            {showcaseTab === 'poll' && (
              <div className="w-full max-w-md glass-panel rounded-[20px] p-4 space-y-2.5 text-xs text-[#F4F1EA]">
                <div className="font-bold text-sm">بازی بعدی امشب کدام باشد؟</div>
                {[
                  { label: '۱. Counter-Strike 2', pct: 52 },
                  { label: '۲. Valorant', pct: 31 },
                  { label: '۳. گپ‌وگفت با بچه‌ها', pct: 17 },
                ].map((opt) => (
                  <div key={opt.label} className="space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <span>{opt.label}</span>
                      <span className="text-[#FFC966] font-bold tabular-nums">
                        {formatFaNumber(opt.pct)}٪
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#F5B544]"
                        style={{ width: `${opt.pct}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-[var(--text-secondary)]">
              ۲۴ ویجت قابل ویرایش با لینک اختصاصی <Bdi>Browser Source</Bdi> در داشبورد در دسترس است.
            </span>
            <AmberButton onClick={() => enterDemoMode('widgets')} className="text-xs">
              باز کردن ویرایشگر ویجت‌ها
              <ArrowLeft className="w-4 h-4" />
            </AmberButton>
          </div>
        </section>

        {/* 3-STEP SETUP */}
        <section className="space-y-6">
          <div className="text-center max-w-2xl mx-auto space-y-2">
            <h2 className="text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)]">
              شروع کار در سه قدم ساده
            </h2>
            <p className="text-sm text-[var(--text-secondary)]">
              بدون نیاز به سرور شخصی یا تنظیمات پیچیده، در کمتر از دو دقیقه ربات را به کانال کیک وصل کنید.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <GlassCard className="space-y-3">
              <span className="inline-flex w-8 h-8 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[var(--accent-ink)] text-sm font-black items-center justify-center">
                ۱
              </span>
              <h3 className="text-base font-bold text-[var(--text-primary)]">
                ورود با <Bdi>Kick</Bdi> یا <Bdi>QR</Bdi>
              </h3>
              <p className="text-xs text-[var(--text-secondary)] leading-6">
                با حساب استریمر کیک وارد شوید؛ برای راحتی روی کامپیوتر، ورود با اسکن کد QR هم بدون VPN کار می‌کند.
              </p>
            </GlassCard>

            <GlassCard className="space-y-3">
              <span className="inline-flex w-8 h-8 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[var(--accent-ink)] text-sm font-black items-center justify-center">
                ۲
              </span>
              <h3 className="text-base font-bold text-[var(--text-primary)]">
                ماد کردن <Bdi>PATOGHbot</Bdi>
              </h3>
              <p className="text-xs text-[var(--text-secondary)] leading-6">
                دستور زیر را کپی کنید و در چت کانال خود بفرستید تا ربات مجوز پاسخگویی بگیرد:
              </p>
              <button
                type="button"
                onClick={handleCopyMod}
                className="w-full glass-panel rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-xs hover:border-[var(--accent-border)]"
              >
                <Bdi mono className="font-bold text-[var(--accent-ink)]">
                  /mod PATOGHbot
                </Bdi>
                <span className="inline-flex items-center gap-1 text-[11px] text-[var(--text-secondary)]">
                  {copiedCmd ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedCmd ? 'کپی شد' : 'کپی'}
                </span>
              </button>
            </GlassCard>

            <GlassCard className="space-y-3">
              <span className="inline-flex w-8 h-8 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[var(--accent-ink)] text-sm font-black items-center justify-center">
                ۳
              </span>
              <h3 className="text-base font-bold text-[var(--text-primary)]">
                اتصال دونیت و <Bdi>OBS</Bdi>
              </h3>
              <p className="text-xs text-[var(--text-secondary)] leading-6">
                کلید خام دونوفا یا ریمیت را وارد کنید و لینک ویجت‌های شیشه‌ای را درون Browser Source قرار دهید.
              </p>
            </GlassCard>
          </div>
        </section>

        {/* FAQ ACCORDION */}
        <section className="max-w-3xl mx-auto space-y-5">
          <div className="text-center space-y-1.5">
            <h2 className="text-2xl font-extrabold text-[var(--text-primary)]">سوالات متداول</h2>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
              پاسخ شفاف به پرسش‌های پرتکرار استریمرها و مادریتورها
            </p>
          </div>

          <div className="space-y-2.5">
            {DEMO_FAQ.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <GlassCard key={item.q} padding="p-0" className="overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="w-full px-5 py-4 flex items-center justify-between gap-3 text-right"
                  >
                    <span className="text-sm font-bold text-[var(--text-primary)]">{item.q}</span>
                    <ChevronDown
                      className={`w-4 h-4 text-[var(--accent-ink)] shrink-0 transition-transform ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="px-5 pb-4 text-xs sm:text-sm text-[var(--text-secondary)] leading-7 border-t border-[var(--border-subtle)] pt-3">
                      {item.a}
                    </div>
                  )}
                </GlassCard>
              );
            })}
          </div>
        </section>

        {/* BOTTOM CTA */}
        <section className="glass-card p-6 sm:p-10 flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--accent-ink)]">
              <ShieldCheck className="w-4 h-4" />
              <span>امنیت کلیدها سمت سرور · بدون نیاز به فیلترشکن</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-black text-[var(--text-primary)]">
              آماده‌ی راه‌اندازی پاتوق کانال خودتان هستید؟
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <GlassButton
              onClick={() => {
                setPublicTab('pricing');
                setPage('public');
              }}
            >
              مشاهده‌ی تعرفه‌ها
            </GlassButton>
            <AmberButton onClick={() => setPage(hasActiveSession ? 'cockpit' : 'login')}>
              {hasActiveSession ? 'رفتن به داشبورد' : 'شروع رایگان با Kick'}
              <ArrowLeft className="w-4 h-4" />
            </AmberButton>
          </div>
        </section>
      </div>
    </PublicChrome>
  );
}
