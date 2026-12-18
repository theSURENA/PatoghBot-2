import { ChannelPicker } from '../components/ChannelPicker';
import { OnboardingTour, SectionHelpButton } from './OnboardingTour';
import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  BarChart3,
  Bell,
  Clock,
  Command,
  CreditCard,
  Flame,
  Gift,
  HeartHandshake,
  HelpCircle,
  LayoutDashboard,
  Layers,
  Link2,
  LogOut,
  Megaphone,
  Menu,
  MessageSquare,
  Moon,
  Music2,
  Radio,
  Send,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Sun,
  Terminal,
  Trophy,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { usePatogh } from '../context/PatoghContext';
import type { AppPage } from '../types/patogh';
import { formatFaNumber } from '../utils/formatters';
import { Bdi } from './ui/Bdi';
import { PatoghLogo } from './ui/PatoghLogo';

interface NavEntry {
  id: AppPage;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  // Temporarily closed section (batch 28): badge next to the name and the
  // page itself shows a coming-soon state instead of the real section.
  comingSoon?: boolean;
}

// Flat 18-item RTL sidebar in exact specified order (NO groups)
export const SIDEBAR_NAV_ITEMS: NavEntry[] = [
  { id: 'cockpit', label: 'اتاق کنترل', icon: Radio },
  { id: 'dashboard', label: 'داشبورد', icon: LayoutDashboard },
  { id: 'commands', label: 'دستورات چت', icon: Terminal },
  { id: 'automations', label: 'اتوماسیون', icon: Sparkles },
  { id: 'raids', label: 'رید و استریمرها', icon: Radio },
  { id: 'timers', label: 'تایمرها', icon: Clock },
  { id: 'points', label: 'سکه و فروشگاه', icon: Trophy },
  { id: 'channel-points', label: 'چنل‌پوینت', icon: Flame },
  { id: 'gif-donations', label: 'گیف دونیت', icon: Sparkles },
  { id: 'raffle', label: 'قرعه‌کشی و نظرسنجی', icon: Gift },
  { id: 'songs', label: 'صف آهنگ', icon: Music2 },
  { id: 'donations', label: 'دونیت‌ها', icon: HeartHandshake },
  { id: 'widgets', label: 'ویجت‌ها', icon: Layers },
  { id: 'moderators', label: 'مدیران چت', icon: Users },
  { id: 'dock', label: 'داک OBS و Meld Studio', icon: Layers },
  { id: 'connections', label: 'اتصال‌ها', icon: Link2 },
  { id: 'reports', label: 'گزارش‌ها', icon: BarChart3 },
  { id: 'telegram', label: 'تلگرام', icon: Send },
  { id: 'settings', label: 'تنظیمات', icon: Settings },
  { id: 'billing', label: 'تعرفه‌ها و اشتراک', icon: CreditCard },
  { id: 'support', label: 'راهنما و پشتیبانی', icon: HelpCircle },
];

export function LayoutShell({ children }: { children: React.ReactNode }) {
  const {
    page,
    setPage,
    theme,
    toggleTheme,
    setPaletteOpen,
    setSupportChatOpen,
    session,
    logout,
    connections,
    notifications,
    markAllNotificationsRead,
    adminBroadcast,
    dismissAdminBroadcast,
    adminViewingChannel,
    exitAdminView,
    switchToModeratedChannel,
    yaldaEnabled,
  } = usePatogh();

  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  // Auto-close popovers whenever route changes
  useEffect(() => {
    setNotifOpen(false);
    setProfileOpen(false);
    setMobileMenuOpen(false);
  }, [page]);

  // Outside click closes popovers
  useEffect(() => {
    const onPointer = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
    };
    window.addEventListener('mousedown', onPointer);
    return () => window.removeEventListener('mousedown', onPointer);
  }, []);

  const currentNav = SIDEBAR_NAV_ITEMS.find((n) => n.id === page);
  const pageTitle =
    page === 'admin'
      ? 'پنل مدیریت ادمین'
      : page === 'miniapp'
      ? 'مینی‌اپ تلگرام'
      : currentNav?.label ?? 'داشبورد پاتوق‌بات';

  const unreadCount = notifications.filter((n) => !n.read).length;
  const hasBotError = !connections.kickConnected || !connections.botIsMod;

  return (
    <div className="studio-shell min-h-screen flex flex-col lg:flex-row">
      {/* Right Fixed Flat RTL Sidebar */}
      <aside
        className="hidden lg:flex lg:w-[258px] lg:shrink-0 lg:flex-col lg:sticky lg:top-0 lg:h-screen border-l border-[var(--border-subtle)] bg-[var(--bg-glass)] backdrop-blur-2xl z-30"
        aria-label="ناوبری داشبورد"
      >
        <div className="h-16 px-4 flex items-center justify-between border-b border-[var(--border-subtle)] shrink-0">
          <button
            type="button"
            onClick={() => setPage('landing')}
            className="focus:outline-none"
            aria-label="بازگشت به صفحه‌ی اصلی"
          >
            <PatoghLogo showBeta size="sm" />
          </button>
          {session.isDemo && (
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[var(--accent-ink)]">
              نمایشی
            </span>
          )}
        </div>

        {/* Flat 18-item sidebar without headings/groups */}
        <nav className="flex-1 overflow-y-auto p-2.5 space-y-0.5">
          {SIDEBAR_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = page === item.id;
            return (
              <button
                key={item.id}
                aria-current={active ? "page" : undefined}
                type="button"
                onClick={() => setPage(item.id)}
                className={`relative w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold transition-colors ${
                  active
                    ? 'text-[#1A1206]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="patogh-sidebar-pill"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-xl amber-cta -z-0"
                    aria-hidden="true"
                  />
                )}
                <Icon className="w-4 h-4 shrink-0 relative z-10" />
                <span className="truncate relative z-10">{item.label}</span>
                {item.comingSoon && (
                  <span className="relative z-10 mr-auto px-1.5 py-0.5 rounded-full bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[var(--accent-ink)] text-[9px] font-extrabold shrink-0">
                    درحال ساخت
                  </span>
                )}
              </button>
            );
          })}
          {/* Yalda pill: bottom of the list, under راهنما و پشتیبانی
              (batch 28 -- was a floating pill at the top of the page) */}
          {yaldaEnabled && (
            <button
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent('patogh:yalda-fal'))}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold bg-[#2a0a16]/70 border border-[var(--danger-border)] text-[var(--danger)] hover:bg-[#360d1c]/85 transition-colors"
              title="فال حافظ شب یلدا"
            >
              <span className="text-sm leading-none">🍎</span>
              <span className="truncate">شب یلدای پاتوق</span>
              <span className="text-sm leading-none mr-auto">🍉</span>
            </button>
          )}
        </nav>

        <div className="p-3 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2 text-[11px] text-[var(--text-muted)] shrink-0">
          <span className="truncate">
            کانال: <Bdi className="font-semibold text-[var(--text-primary)]">{session.channel}</Bdi>
          </span>
          <span className="px-2 py-0.5 rounded-full bg-[var(--bg-elevated)] text-[10px]">
            {session.plan === 'pro' ? 'Pro' : 'رایگان'}
          </span>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Global Admin Broadcast Banner */}
        {adminBroadcast.active && (
          <div className="bg-[var(--accent-soft)] border-b border-[var(--accent-border)] px-4 sm:px-6 py-2.5">
            <div className="max-w-7xl mx-auto flex items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <Megaphone className="w-4 h-4 text-[var(--accent-ink)] shrink-0" />
                <span className="font-bold text-[var(--accent-ink)] shrink-0">
                  {adminBroadcast.title}:
                </span>
                <span className="text-[var(--text-primary)] truncate">
                  {adminBroadcast.message}
                </span>
              </div>
              <button
                type="button"
                onClick={dismissAdminBroadcast}
                className="text-[var(--text-muted)] hover:text-[var(--text-primary)] shrink-0"
                aria-label="بستن اعلان سراسری"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Admin Impersonation Banner */}
        {adminViewingChannel && (
          <div className="bg-[var(--accent-soft)] backdrop-blur-xl border-b border-[var(--accent-border)] px-4 sm:px-6 py-2">
            <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 font-extrabold text-[var(--accent-ink)]">
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <span>
                  حالت ادمین: در حال مشاهده‌ی داشبورد استریمر <Bdi>{adminViewingChannel}</Bdi>
                </span>
              </div>
              <button
                type="button"
                onClick={exitAdminView}
                className="amber-cta px-3.5 py-1 rounded-full text-[11px] font-bold"
              >
                بازگشت به پنل ادمین
              </button>
            </div>
          </div>
        )}

        {/* Moderator exit: always visible, never buried in the profile menu */}
        {session.role === 'moderator' && (
          <div className="bg-[var(--accent-soft)] backdrop-blur-xl border-b border-[var(--accent-border)] px-4 sm:px-6 py-2">
            <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-bold text-[var(--accent-ink)]">حالت مادریتوری کانال <Bdi>{session.channel}</Bdi></span>
              <span className="flex gap-2">
                <button type="button" className="amber-cta px-3.5 py-1 rounded-full text-[11px] font-bold"
                  onClick={async () => {
                    try {
                      const r = await fetch('/api/moderator/channels').then((x) => x.json()).catch(() => null);
                      const own = r?.own_channel?.slug;
                      if (own) { await switchToModeratedChannel(own); return; }
                    } catch { /* fall through to logout */ }
                    logout();
                  }}>
                  خروج از حالت مادریتور
                </button>
                <button type="button" className="glass-btn px-3.5 py-1 rounded-full text-[11px] font-bold" onClick={logout}>خروج از حساب</button>
              </span>
            </div>
          </div>
        )}

        {/* Sticky Top Bar */}
        <header className="sticky top-0 z-20 px-4 sm:px-6 pt-3">
          <div className="studio-bar max-w-7xl mx-auto glass-panel rounded-[18px] h-14 px-3.5 sm:px-4 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen((v) => !v)}
                className="lg:hidden glass-btn w-9 h-9 rounded-full flex items-center justify-center shrink-0"
                aria-label="منوی صفحات"
              >
                <Menu className="w-4 h-4" />
              </button>
              <h1 className="text-sm sm:text-base font-extrabold text-[var(--text-primary)] truncate">
                {pageTitle}
              </h1>
              {session.isDemo && (
                <span className="hidden sm:inline-flex px-2.5 py-0.5 rounded-full bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[var(--accent-ink)] text-[11px] font-semibold shrink-0">
                  حالت نمایشی
                </span>
              )}
              {session.role === 'moderator' && (
                <span className="hidden sm:inline-flex px-2.5 py-0.5 rounded-full bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[var(--accent-ink)] text-[11px] font-semibold shrink-0">
                  حالت مادریتور · <Bdi className="mr-1">{session.channel}</Bdi>
                </span>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {/* Conditional bot connection badge ONLY on error/disconnected */}
              {hasBotError && (
                <button
                  type="button"
                  onClick={() => setPage('connections')}
                  className="px-2.5 py-1 rounded-full bg-[var(--danger-soft)] border border-[var(--danger-border)] text-[var(--danger)] text-[11px] font-semibold inline-flex items-center gap-1.5"
                >
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">خطای اتصال ربات</span>
                </button>
              )}

              <SectionHelpButton />

              {/* Ctrl+K Palette trigger */}
              <button
                type="button"
                onClick={() => setPaletteOpen(true)}
                className="glass-btn px-3 py-1.5 rounded-full text-xs text-[var(--text-secondary)] inline-flex items-center gap-1.5"
                title="جستجوی سریع (Ctrl+K)"
              >
                <Command className="w-3.5 h-3.5 text-[var(--accent-ink)]" />
                <span className="hidden md:inline">جستجوی سریع</span>
                <span dir="ltr" className="hidden sm:inline font-mono text-[10px] text-[var(--text-muted)]">Ctrl+K</span>
              </button>

              {/* Notifications Popover */}
              <div className="relative" ref={notifRef}>
                <button
                  type="button"
                  onClick={() => {
                    setNotifOpen((v) => !v);
                    setProfileOpen(false);
                  }}
                  className="glass-btn w-9 h-9 rounded-full flex items-center justify-center relative"
                  aria-label="اعلان‌ها"
                >
                  <Bell className="w-4 h-4" />
                  {unreadCount > 0 && (
                    <span className="absolute -top-0.5 -left-0.5 w-4 h-4 rounded-full bg-[#F5B544] text-[#1A1206] text-[10px] font-black flex items-center justify-center">
                      {formatFaNumber(unreadCount)}
                    </span>
                  )}
                </button>

                {notifOpen && (
                  <div className="pb-popover absolute left-0 mt-2 w-80 max-w-[90vw] glass-card p-3.5 space-y-2.5 z-50">
                    <div className="flex items-center justify-between pb-2 border-b border-[var(--border-subtle)]">
                      <span className="text-xs font-bold text-[var(--text-primary)]">اعلان‌ها</span>
                      <button
                        type="button"
                        onClick={() => void markAllNotificationsRead()}
                        className="text-[11px] text-[var(--accent-ink)] hover:underline"
                      >
                        خواندن همه
                      </button>
                    </div>
                    <div className="space-y-2 max-h-64 overflow-y-auto">
                      {notifications.map((n) => (
                        <div
                          key={n.id}
                          className={`rounded-xl p-2.5 text-xs ${
                            n.read
                              ? 'bg-[var(--bg-elevated)] opacity-75'
                              : 'bg-[var(--accent-soft)] border border-[var(--accent-border)]'
                          }`}
                        >
                          <div className="font-bold text-[var(--text-primary)]">{n.title}</div>
                          <div className="text-[11px] text-[var(--text-secondary)] mt-0.5 leading-5">
                            {n.body}
                          </div>
                          <div className="text-[10px] text-[var(--text-muted)] mt-1">{n.timestamp}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Theme Toggle */}
              <button
                type="button"
                onClick={toggleTheme}
                className="glass-btn w-9 h-9 rounded-full flex items-center justify-center"
                aria-label="تغییر تم"
              >
                {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>

              {/* Profile Menu */}
              <div className="relative" ref={profileRef}>
                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen((v) => !v);
                    setNotifOpen(false);
                  }}
                  aria-label="منوی حساب" aria-expanded={profileOpen}
                  className="glass-btn pl-2.5 pr-1.5 py-1 rounded-full inline-flex items-center gap-2 text-xs font-semibold"
                >
                  <span className="w-7 h-7 rounded-full bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[var(--accent-ink)] text-[11px] font-extrabold flex items-center justify-center">
                    {session.avatarUrl?.startsWith('https://') ? <img src={session.avatarUrl} alt="" className="size-full object-cover rounded-full" referrerPolicy="no-referrer" onError={e => { e.currentTarget.hidden = true; }}/>: <span aria-label="کانال">◉</span>}
                  </span>
                  <span className="hidden sm:inline max-w-[96px] truncate">
                    {session.displayName}
                  </span>
                </button>

                {profileOpen && (
                  <div className="pb-popover absolute left-0 mt-2 w-60 glass-card p-2 space-y-1 z-50 text-xs">
                    <div className="px-3 py-2 border-b border-[var(--border-subtle)] mb-1">
                      <div className="font-bold text-[var(--text-primary)]">{session.displayName}</div>
                      <div className="text-[11px] text-[var(--text-muted)]">
                        <Bdi>{session.channel}</Bdi> · {session.plan === 'pro' ? 'طرح Pro' : 'طرح رایگان'}
                      </div>
                    </div>

                    <ChannelPicker />

                    <button
                      type="button"
                      onClick={() => setPage('miniapp')}
                      className="w-full px-3 py-2 rounded-xl text-right hover:bg-[var(--bg-elevated)] flex items-center gap-2 text-[var(--text-primary)]"
                    >
                      <Smartphone className="w-3.5 h-3.5 text-[var(--accent-ink)]" />
                      مینی‌اپ تلگرام
                    </button>

                    <button
                      type="button"
                      onClick={() => setPage('settings')}
                      className="w-full px-3 py-2 rounded-xl text-right hover:bg-[var(--bg-elevated)] flex items-center gap-2 text-[var(--text-primary)]"
                    >
                      <Settings className="w-3.5 h-3.5 text-[var(--accent-ink)]" />
                      تنظیمات کانال
                    </button>

                    <button
                      type="button"
                      onClick={logout}
                      className="w-full px-3 py-2 rounded-xl text-right hover:bg-[var(--danger-soft)] flex items-center gap-2 text-[var(--danger)] mt-1 border-t border-[var(--border-subtle)] pt-2"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      خروج از حساب
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </header>

        {/* Mobile Full Nav Drawer */}
        {mobileMenuOpen && (
          <div className="lg:hidden fixed inset-0 z-50 bg-[#0c0a12]/65 backdrop-blur-md flex">
            <div className="w-72 max-w-[85vw] h-full glass-panel border-l border-[var(--border-subtle)] p-4 flex flex-col">
              <div className="flex items-center justify-between pb-3 mb-3 border-b border-[var(--border-subtle)]">
                <PatoghLogo showBeta size="sm" />
                <button
                  type="button"
                  aria-label="بستن منو"
                  onClick={() => setMobileMenuOpen(false)}
                  className="glass-btn w-8 h-8 rounded-full flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <button type="button" className="glass-btn mb-2 rounded-xl min-h-11 text-sm"
                onClick={() => { setMobileMenuOpen(false); setSupportChatOpen(true); }}>
                پشتیبانی هوشمند
              </button>
              <nav className="flex-1 overflow-y-auto space-y-1">
                {SIDEBAR_NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const active = page === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setPage(item.id)}
                      className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold ${
                        active ? 'amber-cta' : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{item.label}</span>
                      {item.comingSoon && (
                        <span className="mr-auto px-1.5 py-0.5 rounded-full bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[var(--accent-ink)] text-[9px] font-extrabold shrink-0">
                          درحال ساخت
                        </span>
                      )}
                    </button>
                  );
                })}
                {yaldaEnabled && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      window.dispatchEvent(new CustomEvent('patogh:yalda-fal'));
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-bold bg-[#2a0a16]/70 border border-[var(--danger-border)] text-[var(--danger)]"
                  >
                    <span className="text-sm leading-none">🍎</span>
                    <span>شب یلدای پاتوق</span>
                    <span className="text-sm leading-none mr-auto">🍉</span>
                  </button>
                )}
              </nav>
            </div>
            <div className="flex-1" onClick={() => setMobileMenuOpen(false)} />
          </div>
        )}

        {/* Unified Width Page Content */}
        <main className="studio-content flex-1 min-w-0 px-4 sm:px-6 pt-5 pb-28 lg:pb-10">
          <div className="max-w-7xl mx-auto">{children}</div>
          <footer className="max-w-7xl mx-auto mt-10 pt-4 border-t border-[var(--border-subtle)] text-center text-[11px] text-[var(--text-muted)]">
            © {new Date().getFullYear().toLocaleString('fa-IR', { useGrouping: false })} تیم پاتوق‌بات (PatoghBot Team) · همهٔ حقوق محفوظ است.
          </footer>
        </main>
        <OnboardingTour />
      </div>

      {/* Mobile Bottom Dock */}
      <nav
        className="studio-nav lg:hidden fixed bottom-3 inset-x-3 z-30 glass-panel rounded-2xl px-2 py-1.5 flex items-center justify-around"
        aria-label="نوار پایین موبایل"
      >
        {[
          { id: 'cockpit' as AppPage, label: 'اتاق کنترل', icon: MessageSquare },
          { id: 'dashboard' as AppPage, label: 'داشبورد', icon: LayoutDashboard },
          { id: 'commands' as AppPage, label: 'دستورها', icon: Terminal },
          { id: 'widgets' as AppPage, label: 'ویجت‌ها', icon: Layers },
        ].map((item) => {
          const Icon = item.icon;
          const active = page === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setPage(item.id)}
              className={`flex flex-col items-center gap-0.5 px-3 py-1 rounded-xl text-[10px] font-semibold ${
                active ? 'text-[var(--accent-ink)] bg-[var(--accent-soft)]' : 'text-[var(--text-muted)]'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{item.label}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          className="flex flex-col items-center gap-0.5 px-3 py-1 rounded-xl text-[10px] font-semibold text-[var(--text-muted)]"
        >
          <Menu className="w-4 h-4" />
          <span>همه</span>
        </button>
      </nav>
    </div>
  );
}
