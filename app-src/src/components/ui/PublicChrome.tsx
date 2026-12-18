import React from 'react';
import { ArrowLeft, LayoutDashboard, LogIn, Menu, Moon, Sparkles, Sun, X } from 'lucide-react';
import { usePatogh } from '../../context/PatoghContext';
import type { PublicTab } from '../../types/patogh';
import { Bdi } from './Bdi';
import { AmberButton, GlassButton } from './GlassPrimitives';
import { PatoghLogo } from './PatoghLogo';

interface PublicChromeProps {
  children: React.ReactNode;
}

const PUBLIC_NAV_ITEMS: Array<{ label: string; tab?: PublicTab; isHome?: boolean }> = [
  { label: 'صفحه اصلی', isHome: true },
  { label: 'تعرفه‌ها', tab: 'pricing' },
  { label: 'راهنما و قالب‌ها', tab: 'guide' },
  { label: 'مستندات', tab: 'docs' },
  { label: 'لیدربورد', tab: 'leaderboard' },
  { label: 'وضعیت سرویس', tab: 'status' },
];

export function PublicChrome({ children }: PublicChromeProps) {
  const {
    page,
    setPage,
    publicTab,
    setPublicTab,
    theme,
    toggleTheme,
    hasActiveSession,
    session,
    enterDemoMode,
    setSupportChatOpen,
  } = usePatogh();
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);

  const navigatePublic = (tab: PublicTab) => {
    setPublicTab(tab);
    setPage('public');
    setMobileMenuOpen(false);
  };

  const navigateHome = () => {
    setPage('landing');
    setMobileMenuOpen(false);
  };

  return (
    <div className="studio-public min-h-screen flex flex-col relative">
      {/* Top Public Navigation */}
      <header className="sticky top-0 z-40 px-4 sm:px-6 pt-3">
        <div className="max-w-7xl mx-auto glass-panel rounded-[20px] px-4 sm:px-5 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-6">
            <button
              type="button"
              onClick={navigateHome}
              className="rounded-xl focus:outline-none"
              aria-label="صفحه‌ی اصلی پاتوق‌بات"
            >
              <PatoghLogo showBeta size="md" />
            </button>

            <nav className="hidden lg:flex items-center gap-1" aria-label="منوی عمومی">
              {PUBLIC_NAV_ITEMS.map((item) => {
                const active = item.isHome
                  ? page === 'landing'
                  : page === 'public' && publicTab === item.tab;
                return (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => (item.isHome ? navigateHome() : navigatePublic(item.tab!))}
                    className={`px-3.5 py-2 rounded-full text-xs font-semibold transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[var(--accent-soft)] text-[var(--accent-ink)] border border-[var(--accent-border)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              className="glass-btn w-10 h-10 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              aria-label={theme === 'dark' ? 'تغییر به تم روشن' : 'تغییر به تم تیره'}
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {hasActiveSession ? (
              <div className="hidden sm:flex items-center gap-2">
                <div className="glass-btn px-3 py-1.5 rounded-full inline-flex items-center gap-2">
                  <span className="w-6 h-6 rounded-full bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[var(--accent-ink)] text-[11px] font-bold flex items-center justify-center">
                    {session.avatarUrl?.startsWith('https://') ? <img src={session.avatarUrl} alt="" className="size-full object-cover rounded-full" referrerPolicy="no-referrer" onError={e => { e.currentTarget.hidden = true; }}/>: <span aria-label="کانال">◉</span>}
                  </span>
                  <span className="text-xs font-semibold text-[var(--text-primary)]">
                    {session.displayName}
                  </span>
                </div>
                <AmberButton onClick={() => setPage('dashboard')} className="px-4 py-2 text-xs">
                  <LayoutDashboard className="w-4 h-4" />
                  داشبورد استریمر
                </AmberButton>
              </div>
            ) : (
              <div className="hidden sm:flex items-center gap-2">
                <GlassButton onClick={() => enterDemoMode('cockpit')} className="text-xs px-3.5">
                  <Sparkles className="w-3.5 h-3.5 text-[var(--accent-ink)]" />
                  پیش‌نمایش زنده
                </GlassButton>
                <AmberButton onClick={() => setPage('login')} className="text-xs px-4">
                  <LogIn className="w-4 h-4" />
                  ورود به پاتوق‌بات
                </AmberButton>
              </div>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="lg:hidden glass-btn w-10 h-10 rounded-full flex items-center justify-center text-[var(--text-primary)]"
              aria-label="منوی موبایل"
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="lg:hidden max-w-7xl mx-auto mt-2 glass-panel rounded-[20px] p-4 space-y-3">
            <div className="grid grid-cols-2 gap-2">
              {PUBLIC_NAV_ITEMS.map((item) => {
                const active = item.isHome
                  ? page === 'landing'
                  : page === 'public' && publicTab === item.tab;
                return (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => (item.isHome ? navigateHome() : navigatePublic(item.tab!))}
                    className={`px-3 py-2.5 rounded-xl text-xs font-semibold text-right ${
                      active
                        ? 'bg-[var(--accent-soft)] text-[var(--accent-ink)] border border-[var(--accent-border)]'
                        : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
            <div className="pt-2 border-t border-[var(--border-subtle)] flex flex-wrap gap-2">
              {hasActiveSession ? (
                <AmberButton onClick={() => setPage('dashboard')} className="w-full text-xs">
                  رفتن به داشبورد ({session.displayName})
                </AmberButton>
              ) : (
                <>
                  <AmberButton onClick={() => setPage('login')} className="flex-1 text-xs">
                    ورود به پاتوق‌بات
                  </AmberButton>
                  <GlassButton
                    onClick={() => enterDemoMode('cockpit')}
                    className="flex-1 text-xs"
                  >
                    پیش‌نمایش زنده
                  </GlassButton>
                </>
              )}
            </div>
          </div>
        )}
      </header>

      {/* Page Body */}
      <main className="flex-1">{children}</main>

      {/* Public Footer */}
      <footer className="mt-16 border-t border-[var(--border-subtle)]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
            <div className="md:col-span-2 space-y-3">
              <PatoghLogo showBeta size="md" />
              <p className="text-sm text-[var(--text-secondary)] leading-7 max-w-md">
                اتاق کنترل استریم
              </p>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setSupportChatOpen(true)}
                  className="glass-btn px-3.5 py-1.5 rounded-full text-xs font-medium"
                >
                  گفتگو با راهنمای پشتیبانی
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
                    <a className="text-[var(--accent-ink)]" href="https://t.me/PatoghKickBot">ربات تلگرام پاتوق‌بات</a>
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
            <span>© {new Date().getFullYear().toLocaleString('fa-IR',{useGrouping:false})} تیم پاتوق‌بات (PatoghBot Team) · همهٔ حقوق محفوظ است.</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
