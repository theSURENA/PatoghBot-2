import React from 'react';
import { motion } from 'motion/react';
import { ArrowRight, Compass, Home, LayoutDashboard, Search, Sparkles } from 'lucide-react';
import { usePatogh } from '../context/PatoghContext';
import { PatoghLogo } from '../components/ui/PatoghLogo';
import { GlassCard } from '../components/ui/GlassPrimitives';
import { Bdi } from '../components/ui/Bdi';

export function NotFoundPage() {
  const { setPage, setPaletteOpen, hasActiveSession, enterDemoMode } = usePatogh();

  const currentPath =
    typeof window !== 'undefined'
      ? `${window.location.pathname}${window.location.hash}`
      : '/';

  return (
    <div className="min-h-screen flex flex-col justify-between px-4 sm:px-6 py-6 relative overflow-hidden">
      {/* Top minimal chrome */}
      <header className="max-w-5xl w-full mx-auto flex items-center justify-between gap-3 z-10">
        <button
          type="button"
          onClick={() => setPage('landing')}
          className="focus:outline-none"
          aria-label="بازگشت به صفحه‌ی اصلی پاتوق‌بات"
        >
          <PatoghLogo showBeta size="md" />
        </button>

        <button
          type="button"
          onClick={() => setPaletteOpen(true)}
          className="glass-btn px-3.5 py-2 rounded-full text-xs text-[var(--text-secondary)] inline-flex items-center gap-2"
        >
          <Search className="w-3.5 h-3.5 text-[var(--accent-ink)]" />
          <span className="hidden sm:inline">جست‌وجوی سریع صفحات</span>
          <Bdi mono className="text-[10px] text-[var(--text-muted)]">
            Ctrl+K
          </Bdi>
        </button>
      </header>

      {/* Center 404 Hero Card */}
      <main className="max-w-2xl w-full mx-auto my-8 z-10">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: 'easeOut' }}
        >
          <GlassCard className="p-6 sm:p-10 text-center relative overflow-hidden border-[var(--accent-border)]">
            {/* Ambient radial glow */}
            <div
              className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-80 h-80 rounded-full blur-3xl opacity-30"
              style={{
                background:
                  'radial-gradient(circle, rgba(245,181,68,0.55) 0%, rgba(139,124,246,0.22) 55%, transparent 75%)',
              }}
              aria-hidden="true"
            />

            {/* Memorable Glass / Amber 404 Badge */}
            <div className="relative mx-auto w-fit mb-6">
              <div className="glass-panel rounded-3xl px-7 py-4 border border-[var(--accent-border)] shadow-[0_0_50px_rgba(245,181,68,0.18)] flex items-center gap-4">
                <span className="w-11 h-11 rounded-2xl bg-[var(--accent-soft)] border border-[var(--accent-border)] flex items-center justify-center shrink-0">
                  <Compass className="w-6 h-6 text-[var(--accent-ink)]" />
                </span>
                <span
                  className="text-5xl sm:text-6xl font-black text-transparent bg-clip-text"
                  style={{
                    backgroundImage: 'linear-gradient(135deg, #FFC966 0%, #F5B544 55%, #C084FC 100%)',
                  }}
                >
                  ۴۰۴
                </span>
              </div>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[10px] font-bold text-[var(--accent-ink)] -mt-2">
                <Sparkles className="w-3 h-3" />
                مسیر نامعتبر
              </span>
            </div>

            <h1 className="text-xl sm:text-3xl font-extrabold text-[var(--text-primary)] mb-3 leading-snug">
              این صفحه توی پاتوق پیدا نشد!
            </h1>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-7 max-w-md mx-auto mb-5">
              به نظر می‌رسد نشانی واردشده جابه‌جا شده یا این مسیر در پاتوق‌بات وجود ندارد. از
              دکمه‌های زیر می‌توانید مستقیم به صفحه‌ی اصلی یا اتاق کنترل برگردید.
            </p>

            {currentPath && currentPath !== '/' && (
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[11px] text-[var(--text-muted)] mb-6 max-w-full overflow-hidden">
                <span className="shrink-0">نشانی درخواستی:</span>
                <Bdi mono className="truncate text-[var(--accent-ink)]">
                  {currentPath}
                </Bdi>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => setPage('landing')}
                className="amber-cta px-5 py-2.5 rounded-full text-xs sm:text-sm font-bold inline-flex items-center gap-2"
              >
                <Home className="w-4 h-4" />
                بازگشت به صفحه‌ی اصلی
              </button>

              <button
                type="button"
                onClick={() => (hasActiveSession ? setPage('cockpit') : enterDemoMode('cockpit'))}
                className="glass-btn px-5 py-2.5 rounded-full text-xs sm:text-sm font-bold inline-flex items-center gap-2 text-[var(--text-primary)]"
              >
                <LayoutDashboard className="w-4 h-4 text-[var(--accent-ink)]" />
                ورود به داشبورد
                <ArrowRight className="w-3.5 h-3.5 rotate-180" />
              </button>
            </div>
          </GlassCard>
        </motion.div>
      </main>

      <footer className="max-w-5xl w-full mx-auto text-center text-[11px] text-[var(--text-muted)] z-10">
        پاتوق‌بات — دستیار هوشمند فارسی استریمرهای <Bdi>Kick</Bdi>
      </footer>
    </div>
  );
}
