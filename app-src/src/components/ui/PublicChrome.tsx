import React from 'react';
import { ArrowLeft, LayoutDashboard, LogIn, Moon, Sun, ArrowRight, Headphones } from 'lucide-react';
import { usePatogh } from '../../context/PatoghContext';
import type { PublicTab } from '../../types/patogh';
import { Bdi } from './Bdi';
import { AmberButton } from './GlassPrimitives';
import { PatoghLogo } from './PatoghLogo';

interface PublicChromeProps {
  children: React.ReactNode;
}

export function PublicChrome({ children }: PublicChromeProps) {
  const {
    page,
    setPage,
    setPublicTab,
    theme,
    toggleTheme,
    hasActiveSession,
    enterDemoMode,
    setSupportChatOpen,
  } = usePatogh();

  const navigatePublic = (tab: PublicTab) => {
    setPublicTab(tab);
    setPage('public');
  };

  const navigateHome = () => {
    setPage('landing');
  };

  return (
    <div className="studio-public min-h-screen flex flex-col relative">
      <header className="public-header">
        <div>
          <button onClick={navigateHome} aria-label="صفحهٔ اصلی پاتوق‌بات">
            <PatoghLogo size="sm" />
          </button>
          <nav aria-label="منوی عمومی">
            <button onClick={navigateHome}>
              <ArrowRight size={16} />
              صفحهٔ اصلی
            </button>
            {page === 'support' ? (
              <button onClick={() => navigatePublic('guide')}>راهنما و قالب‌ها</button>
            ) : (
              <button onClick={() => setPage('support')}>
                <Headphones size={17} />
                پشتیبانی
              </button>
            )}
            <a href="/blog">آموزش</a>
            <a href="/calendar">تقویم</a>
            {!hasActiveSession && <button onClick={() => enterDemoMode('dashboard')}>نسخهٔ نمایشی</button>}
          </nav>
          <button
            className="glass-btn"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'تغییر به تم روشن' : 'تغییر به تم تیره'}
          >
            {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          <AmberButton onClick={() => setPage(hasActiveSession ? 'dashboard' : 'login')}>
            {hasActiveSession ? <LayoutDashboard size={17} /> : <LogIn size={17} />}
            {hasActiveSession ? 'داشبورد' : 'ورود'}
          </AmberButton>
        </div>
      </header>

      {/* Page Body */}
      <main className="flex-1">{children}</main>

      {/* Public Footer */}
      <footer className="mt-16 border-t border-[var(--border-subtle)]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
            <div className="md:col-span-2 space-y-3">
              <PatoghLogo size="sm" />
              <p className="text-sm text-[var(--text-secondary)] leading-7 max-w-md">اتاق کنترل استریم</p>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setSupportChatOpen(true)}
                  className="glass-btn px-3.5 py-1.5 rounded-full text-xs font-medium"
                >
                  گفت‌وگو با پشتیبانی
                </button>
                <button onClick={() => setPage('support')} className="glass-btn px-3 py-1.5">
                  ثبت درخواست
                </button>
                <button
                  type="button"
                  onClick={() => navigatePublic('status')}
                  className="glass-btn px-3.5 py-1.5 rounded-full text-xs font-medium inline-flex items-center gap-1.5"
                >
                  وضعیت سرورها
                  <ArrowLeft className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="space-y-2.5">
              <h3 className="text-xs font-bold text-[var(--text-primary)]">محصول و راهنما</h3>
              <ul className="space-y-2 text-xs text-[var(--text-secondary)]">
                <li><a href="/blog" className="hover:text-[var(--accent-ink)]">مرکز آموزش</a></li>
                <li><a href="/calendar" className="hover:text-[var(--accent-ink)]">تقویم پخش و همکاری</a></li>
                <li>
                  <button
                    type="button"
                    onClick={() => navigatePublic('pricing')}
                    className="hover:text-[var(--accent-ink)]"
                  >
                    تعرفه‌ها (رایگان و حرفه‌ای)
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => navigatePublic('guide')}
                    className="hover:text-[var(--accent-ink)]"
                  >
                    راهنمای شروع سریع و قالب دستورها
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => navigatePublic('docs')}
                    className="hover:text-[var(--accent-ink)]"
                  >
                    مستندات فنی و متغیرها
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => navigatePublic('leaderboard')}
                    className="hover:text-[var(--accent-ink)]"
                  >
                    جدول برترین‌های تماشا
                  </button>
                </li>
              </ul>
            </div>

            <div className="space-y-2.5">
              <h3 className="text-xs font-bold text-[var(--text-primary)]">شفافیت و ارتباط</h3>
              <ul className="space-y-2 text-xs text-[var(--text-secondary)]">
                <li>
                  <button
                    type="button"
                    onClick={() => navigatePublic('privacy')}
                    className="hover:text-[var(--accent-ink)]"
                  >
                    حریم خصوصی و امنیت کلیدها
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => navigatePublic('terms')}
                    className="hover:text-[var(--accent-ink)]"
                  >
                    شرایط استفاده از سرویس
                  </button>
                </li>
                <li>
                  <span>
                    <a className="text-[var(--accent-ink)]" href="https://t.me/PatoghKickBot">
                      ربات تلگرام پاتوق‌بات
                    </a>
                  </span>
                </li>
                <li>
                  <span>
                    اکانت ربات چت: <Bdi className="text-[var(--text-primary)]">PATOGHbot</Bdi>
                  </span>
                </li>
              </ul>
            </div>
          </div>

          <div className="mt-8 pt-6 border-t border-[var(--border-subtle)] flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[var(--text-muted)]">
            <span>درود بر جامعه‌ی استریمرهای فارسی — پاتوق‌بات</span>
            <span>
              © {new Date().getFullYear().toLocaleString('fa-IR', { useGrouping: false })} تیم پاتوق‌بات (PatoghBot Team) · همهٔ حقوق محفوظ است.
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
