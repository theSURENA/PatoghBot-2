import { ChannelPicker } from '../components/ChannelPicker';
import { OnboardingTour, SectionHelpButton } from './OnboardingTour';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  BarChart3,
  Bell,
  ChevronDown,
  ChevronsUpDown,
  Clock,
  Coins,
  CreditCard,
  Flame,
  Gift,
  HeartHandshake,
  HelpCircle,
  LayoutDashboard,
  LayoutGrid,
  Layers,
  Link2,
  LogOut,
  Megaphone,
  Menu,
  MessageSquare,
  Moon,
  MonitorPlay,
  Music2,
  PanelRightClose,
  PanelRightOpen,
  Radio,
  Search,
  Send,
  Settings,
  ShieldAlert,
  Smartphone,
  Sparkles,
  Sun,
  Terminal,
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
}

interface NavGroup {
  id: string;
  label: string;
  items: NavEntry[];
}

const PRIMARY_NAV_ITEMS: NavEntry[] = [
  { id: 'cockpit', label: 'اتاق کنترل', icon: Radio },
  { id: 'dashboard', label: 'داشبورد', icon: LayoutDashboard },
  { id: 'obs', label: 'کنترل OBS', icon: MonitorPlay },
  { id: 'commands', label: 'دستورهای چت', icon: Terminal },
  { id: 'timers', label: 'تایمرها', icon: Clock },
  { id: 'raffle', label: 'قرعه‌کشی و نظرسنجی', icon: Gift },
  { id: 'donations', label: 'دونیت‌ها', icon: HeartHandshake },
  { id: 'points', label: 'سکه و فروشگاه', icon: Coins },
  { id: 'channel-points', label: 'چنل‌پوینت', icon: Flame },
  { id: 'dock', label: 'داک استریم', icon: Layers },
  { id: 'telegram', label: 'تلگرام', icon: Send },
];

const MORE_NAV_ITEMS: NavEntry[] = [
  { id: 'automations', label: 'اتوماسیون', icon: Sparkles },
  { id: 'gif-donations', label: 'گیف دونیت', icon: Sparkles },
  { id: 'raids', label: 'رید و استریمرها', icon: Radio },
  { id: 'widgets', label: 'ویجت‌ها', icon: Layers },
  { id: 'songs', label: 'صف آهنگ', icon: Music2 },
  { id: 'reports', label: 'گزارش‌ها', icon: BarChart3 },
  { id: 'moderators', label: 'مدیران کانال', icon: ShieldAlert },
  { id: 'billing', label: 'تعرفه‌ها و اشتراک', icon: CreditCard },
];

const UTILITY_NAV_ITEMS: NavEntry[] = [
  { id: 'connections', label: 'اتصال‌ها', icon: Link2 },
  { id: 'settings', label: 'تنظیمات', icon: Settings },
  { id: 'support', label: 'پشتیبانی', icon: HelpCircle },
];

export const SIDEBAR_NAV_GROUPS: NavGroup[] = [
  { id: 'primary', label: 'اصلی', items: PRIMARY_NAV_ITEMS },
  { id: 'more', label: 'همهٔ ابزارها', items: MORE_NAV_ITEMS },
  { id: 'utility', label: 'مدیریت', items: UTILITY_NAV_ITEMS },
];

export const SIDEBAR_NAV_ITEMS: NavEntry[] = SIDEBAR_NAV_GROUPS.flatMap((g) => g.items);

const SIDEBAR_COLLAPSE_KEY = 'patogh_sidebar_collapsed';

function formatUptimeClock(totalMinutes: number): string {
  const safe = Math.max(0, Math.floor(totalMinutes || 0));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  const padFa = (n: number) =>
    String(n)
      .padStart(2, '0')
      .replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);
  return `${padFa(h)}:${padFa(m)}:۰۰`;
}

function formatTodayJalali(): string {
  try {
    return new Intl.DateTimeFormat('fa-IR', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(new Date());
  } catch {
    return '';
  }
}

export function LayoutShell({ children }: { children: React.ReactNode }) {
  const {
    page,
    setPage,
    theme,
    toggleTheme,
    setPaletteOpen,
    setSupportChatOpen,
    session,
    streamMeta,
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

  const isMorePageActive = MORE_NAV_ITEMS.some((item) => item.id === page);
  const [moreOpen, setMoreOpen] = useState<boolean>(isMorePageActive);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(SIDEBAR_COLLAPSE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  const todayJalali = useMemo(() => formatTodayJalali(), []);

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_COLLAPSE_KEY, next ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  useEffect(() => {
    if (isMorePageActive) setMoreOpen(true);
    setNotifOpen(false);
    setProfileOpen(false);
    setMobileMenuOpen(false);
  }, [page, isMorePageActive]);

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
      : currentNav?.label ?? 'داشبورد';

  const unreadCount = notifications.filter((n) => !n.read).length;
  const hasBotError = !connections.kickConnected || !connections.botIsMod;

  const renderNavItem = (item: NavEntry, isCompact: boolean, isMobile = false) => {
    const Icon = item.icon;
    const active = page === item.id;
    return (
      <button
        key={item.id}
        aria-current={active ? 'page' : undefined}
        type="button"
        title={isCompact ? item.label : undefined}
        aria-label={isCompact ? item.label : undefined}
        onClick={() => {
          setPage(item.id);
          setMobileMenuOpen(false);
        }}
        className={`pb-nav-item relative w-full flex items-center rounded-xl text-[13px] font-semibold transition-colors ${
          isCompact ? 'justify-center px-0 py-2.5' : 'gap-2.5 px-3 py-2'
        } ${
          active
            ? 'text-[var(--accent-ink)]'
            : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-white/[0.04]'
        }`}
      >
        {active && (
          <motion.span
            layoutId={isMobile ? 'patogh-mobile-sidebar-pill' : 'patogh-sidebar-pill'}
            transition={{ type: 'spring', stiffness: 480, damping: 36 }}
            className="pb-nav-active-bg absolute inset-0 rounded-xl z-0"
            aria-hidden="true"
          />
        )}
        <Icon className="w-[17px] h-[17px] shrink-0 relative z-10" />
        {!isCompact && <span className="truncate relative z-10">{item.label}</span>}
      </button>
    );
  };

  const renderSidebarNav = (isCompact: boolean, isMobile = false) => (
    <div className="flex flex-col h-full">
      <div className="space-y-0.5">
        {PRIMARY_NAV_ITEMS.map((item) => renderNavItem(item, isCompact, isMobile))}

        {/* Collapsible "همهٔ ابزارها" Drawer */}
        <div className="pt-1">
          <button
            type="button"
            onClick={() => setMoreOpen((v) => !v)}
            aria-expanded={moreOpen}
            title={isCompact ? 'همهٔ ابزارها' : undefined}
            className={`w-full flex items-center rounded-xl text-[13px] font-semibold transition-colors ${
              isCompact ? 'justify-center px-0 py-2.5' : 'gap-2.5 px-3 py-2'
            } ${
              isMorePageActive && !moreOpen
                ? 'text-[var(--accent-ink)] bg-[var(--accent-soft)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-white/[0.04]'
            }`}
          >
            <LayoutGrid className="w-[17px] h-[17px] shrink-0" />
            {!isCompact && (
              <>
                <span className="truncate">همهٔ ابزارها</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 mr-auto text-[var(--text-muted)] transition-transform duration-200 ${
                    moreOpen ? 'rotate-180' : ''
                  }`}
                />
              </>
            )}
          </button>

          <AnimatePresence initial={false}>
            {(moreOpen || isCompact) && (
              <motion.div
                initial={isCompact ? false : { height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                className="overflow-hidden"
              >
                <div className={isCompact ? 'space-y-0.5 pt-0.5' : 'space-y-0.5 pt-0.5 pr-2'}>
                  {MORE_NAV_ITEMS.map((item) => renderNavItem(item, isCompact, isMobile))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {yaldaEnabled && (
          <div className="pt-2 mt-2 border-t border-[var(--border-subtle)]/70">
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                window.dispatchEvent(new CustomEvent('patogh:yalda-fal'));
              }}
              className={`w-full flex items-center rounded-xl text-xs font-bold bg-[var(--danger-soft)] border border-[var(--danger-border)] text-[var(--danger)] transition-colors ${
                isCompact ? 'justify-center px-0 py-2.5' : 'gap-2.5 px-3 py-2'
              }`}
              title="فال حافظ شب یلدا"
              aria-label="فال حافظ شب یلدا"
            >
              <span className="text-sm leading-none">🍎</span>
              {!isCompact && (
                <>
                  <span className="truncate">شب یلدای پاتوق</span>
                  <span className="text-sm leading-none mr-auto">🍉</span>
                </>
              )}
            </button>
          </div>
        )}
      </div>

      {/* Bottom pinned utility links */}
      <div className="mt-auto pt-3 border-t border-[var(--border-subtle)]/70 space-y-0.5">
        {UTILITY_NAV_ITEMS.map((item) => renderNavItem(item, isCompact, isMobile))}
      </div>
    </div>
  );

  return (
    <div className="studio-shell min-h-screen flex flex-col lg:flex-row" data-page={page}>
      {/* Right Collapsible Obsidian RTL Sidebar */}
      <aside
        className={`studio-sidebar hidden lg:flex lg:shrink-0 lg:flex-col lg:sticky lg:top-0 lg:h-screen border-l border-[var(--border-subtle)] z-30 ${
          collapsed ? 'lg:w-[72px]' : 'lg:w-[244px]'
        }`}
        aria-label="ناوبری داشبورد"
      >
        <div
          className={`h-16 flex items-center shrink-0 ${
            collapsed ? 'justify-center px-2' : 'justify-between px-4'
          }`}
        >
          {!collapsed && (
            <button
              type="button"
              onClick={() => setPage('landing')}
              className="focus:outline-none min-w-0"
              aria-label="بازگشت به صفحه‌ی اصلی"
            >
              <PatoghLogo size="sm" />
            </button>
          )}
          <button
            type="button"
            onClick={toggleCollapsed}
            className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-white/[0.05] transition-colors"
            aria-label={collapsed ? 'باز کردن منو' : 'جمع کردن منو'}
            title={collapsed ? 'باز کردن منو' : 'جمع کردن منو'}
          >
            {collapsed ? (
              <PanelRightOpen className="w-4 h-4" />
            ) : (
              <PanelRightClose className="w-4 h-4" />
            )}
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-2.5 pb-2 scrollbar-thin flex flex-col">
          {renderSidebarNav(collapsed, false)}
        </nav>

        {/* Bottom Channel Profile Switcher Card */}
        <div
          ref={profileRef}
          className="relative p-2.5 border-t border-[var(--border-subtle)]/80 shrink-0"
        >
          <button
            type="button"
            onClick={() => {
              setProfileOpen((v) => !v);
              setNotifOpen(false);
            }}
            aria-label="منوی حساب"
            aria-expanded={profileOpen}
            className={`w-full flex items-center rounded-xl transition-colors hover:bg-white/[0.05] ${
              collapsed ? 'justify-center p-1.5' : 'gap-2.5 px-2.5 py-2 text-right'
            }`}
          >
            <span className="relative w-9 h-9 rounded-full bg-[#241f35] border border-[var(--glass-border-strong)] text-[var(--accent-ink)] text-xs font-extrabold flex items-center justify-center overflow-hidden shrink-0">
              {session.avatarUrl?.startsWith('https://') ? (
                <img
                  src={session.avatarUrl}
                  alt=""
                  className="size-full object-cover rounded-full"
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    e.currentTarget.hidden = true;
                  }}
                />
              ) : (
                <span aria-hidden="true">◉</span>
              )}
              <span
                className={`absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full ring-2 ring-[var(--surface-chrome)] ${
                  hasBotError ? 'bg-[var(--danger)]' : 'bg-[var(--live-green)]'
                }`}
              />
            </span>
            {!collapsed && (
              <>
                <span className="min-w-0 flex-1">
                  <span className="block text-xs font-extrabold text-[var(--text-primary)] truncate">
                    <Bdi>{session.displayName || session.channel}</Bdi>
                  </span>
                  <span className="block text-[11px] text-[var(--text-muted)] truncate">
                    {session.isDemo
                      ? 'نسخهٔ نمایشی'
                      : session.plan === 'pro'
                      ? 'طرح Pro'
                      : 'طرح رایگان'}
                  </span>
                </span>
                <ChevronsUpDown className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
              </>
            )}
          </button>

          <AnimatePresence>
            {profileOpen && (
              <motion.div
                initial={{ opacity: 0, y: 6, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 6, scale: 0.98 }}
                transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                className="pb-popover absolute bottom-full right-2.5 left-2.5 mb-2 min-w-[228px] glass-card p-2 space-y-1 z-50 text-xs"
              >
                <div className="px-3 py-2 border-b border-[var(--border-subtle)] mb-1">
                  <div className="font-bold text-[var(--text-primary)]">{session.displayName}</div>
                  <div className="text-[11px] text-[var(--text-muted)]">
                    <Bdi>{session.channel}</Bdi> ·{' '}
                    {session.plan === 'pro' ? 'طرح Pro' : 'طرح رایگان'}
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
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Global Admin Broadcast Banner */}
        {adminBroadcast.active && (
          <div className="bg-[var(--accent-soft)] border-b border-[var(--accent-border)] px-4 sm:px-6 py-2">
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

        {/* Moderator Banner */}
        {session.role === 'moderator' && (
          <div className="bg-[var(--accent-soft)] backdrop-blur-xl border-b border-[var(--accent-border)] px-4 sm:px-6 py-2">
            <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-bold text-[var(--accent-ink)]">
                حالت مادریتوری کانال <Bdi>{session.channel}</Bdi>
              </span>
              <span className="flex gap-2">
                <button
                  type="button"
                  className="amber-cta px-3.5 py-1 rounded-full text-[11px] font-bold"
                  onClick={async () => {
                    try {
                      const r = await fetch('/api/moderator/channels')
                        .then((x) => x.json())
                        .catch(() => null);
                      const own = r?.own_channel?.slug;
                      if (own) {
                        await switchToModeratedChannel(own);
                        return;
                      }
                    } catch {
                      // fall through
                    }
                    logout();
                  }}
                >
                  خروج از حالت مادریتور
                </button>
                <button
                  type="button"
                  className="glass-btn px-3.5 py-1 rounded-full text-[11px] font-bold"
                  onClick={logout}
                >
                  خروج از حساب
                </button>
              </span>
            </div>
          </div>
        )}

        {/* Clean Integrated Topbar (matching reference design) */}
        <header className="sticky top-0 z-20 px-4 sm:px-6 pt-3 pb-2">
          <div className="studio-bar max-w-7xl mx-auto h-12 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen((v) => !v)}
                className="lg:hidden glass-btn w-9 h-9 rounded-full flex items-center justify-center shrink-0"
                aria-label="منوی صفحات"
              >
                <Menu className="w-4 h-4" />
              </button>

              <div className="pb-heading min-w-0 flex items-center gap-3">
                <h1 className="text-lg sm:text-[22px] font-black text-[var(--text-primary)] tracking-tight truncate">
                  {pageTitle}
                </h1>

                {page === 'cockpit' ? (
                  <div className="hidden sm:flex items-center gap-2.5 text-xs">
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-bold border ${
                        streamMeta.isLive
                          ? 'bg-[var(--success-soft)] border-[var(--success-border)] text-[var(--live-green)]'
                          : 'bg-white/[0.04] border-[var(--glass-border)] text-[var(--text-muted)]'
                      }`}
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-current" aria-hidden="true" />
                      {streamMeta.isLive ? 'زنده' : 'آفلاین'}
                    </span>
                    {streamMeta.isLive && (
                      <>
                        <span className="h-3.5 w-px bg-[var(--glass-border-strong)]" aria-hidden="true" />
                        <span className="tabular-nums font-semibold text-[var(--text-secondary)]">
                          {formatUptimeClock(streamMeta.uptimeMinutes)}
                        </span>
                      </>
                    )}
                  </div>
                ) : (
                  todayJalali && (
                    <div className="hidden sm:flex items-center gap-3 text-xs text-[var(--text-muted)]">
                      <span className="h-4 w-px bg-[var(--glass-border-strong)]" aria-hidden="true" />
                      <span className="font-medium truncate">{todayJalali}</span>
                    </div>
                  )
                )}

                {session.role === 'moderator' && (
                  <span className="studio-badge" data-tone="accent">
                    مادریتور · <Bdi>{session.channel}</Bdi>
                  </span>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {hasBotError && (
                <button
                  type="button"
                  onClick={() => setPage('connections')}
                  className="studio-badge cursor-pointer"
                  aria-label="خطای اتصال"
                  data-tone="danger"
                >
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">خطای اتصال</span>
                </button>
              )}

              <SectionHelpButton />

              {/* Sleek Pill Search Input Trigger */}
              <button
                type="button"
                onClick={() => setPaletteOpen(true)}
                className="pb-search-pill h-9 px-3 sm:px-3.5 rounded-full text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] inline-flex items-center gap-2.5 transition-colors"
                title="جستجو در پنل (Ctrl+K)"
                aria-label="جستجو در پنل"
              >
                <Search className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                <span className="hidden md:inline min-w-[104px] text-right">جستجو در پنل</span>
                <kbd
                  dir="ltr"
                  className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded-md bg-white/[0.06] border border-white/[0.08] font-mono text-[10px] text-[var(--text-secondary)]"
                >
                  ⌘K
                </kbd>
              </button>

              {/* Theme Toggle */}
              <button
                type="button"
                onClick={toggleTheme}
                className="pb-theme-shortcut pb-circle-btn w-9 h-9 rounded-full flex items-center justify-center"
                aria-label="تغییر تم"
                title={theme === 'dark' ? 'تم روشن' : 'تم تیره'}
              >
                {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>

              {/* Notifications Popover */}
              <div className="relative" ref={notifRef}>
                <button
                  type="button"
                  onClick={() => {
                    setNotifOpen((v) => !v);
                    setProfileOpen(false);
                  }}
                  className="pb-circle-btn w-9 h-9 rounded-full flex items-center justify-center relative"
                  aria-label="اعلان‌ها"
                >
                  <Bell className="w-4 h-4" />
                  {unreadCount > 0 && (
                    <span className="absolute -top-0.5 -left-0.5 w-4 h-4 rounded-full bg-[var(--accent)] text-[var(--accent-on)] text-[10px] font-black flex items-center justify-center">
                      {formatFaNumber(unreadCount)}
                    </span>
                  )}
                </button>

                <AnimatePresence>
                  {notifOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: -6, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -6, scale: 0.98 }}
                      transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                      className="pb-popover absolute left-0 mt-2 w-80 max-w-[90vw] glass-card p-3.5 space-y-2.5 z-50"
                    >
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
                            <div className="text-[10px] text-[var(--text-muted)] mt-1">
                              {n.timestamp}
                            </div>
                          </div>
                        ))}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </div>
        </header>

        {/* Mobile Full Nav Drawer */}
        <AnimatePresence>
          {mobileMenuOpen && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              className="lg:hidden fixed inset-0 z-50 studio-backdrop flex"
            >
              <motion.div
                initial={{ x: '100%' }}
                animate={{ x: 0 }}
                exit={{ x: '100%' }}
                transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                className="w-72 max-w-[84vw] h-full bg-[var(--surface-chrome)] border-l border-[var(--border-subtle)] p-3.5 flex flex-col shadow-2xl"
              >
                <div className="flex items-center justify-between pb-3 mb-2 border-b border-[var(--border-subtle)]">
                  <PatoghLogo size="sm" />
                  <button
                    type="button"
                    aria-label="بستن منو"
                    onClick={() => setMobileMenuOpen(false)}
                    className="glass-btn w-8 h-8 rounded-full flex items-center justify-center"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="flex gap-2 mb-2">
                  <button
                    type="button"
                    className="glass-btn flex-1 rounded-xl min-h-[36px] text-xs font-semibold"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      setSupportChatOpen(true);
                    }}
                  >
                    پشتیبانی هوشمند
                  </button>
                  <button
                    type="button"
                    onClick={toggleTheme}
                    className="glass-btn px-3 rounded-xl min-h-[36px] flex items-center justify-center"
                    aria-label="تغییر تم"
                  >
                    {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                  </button>
                </div>
                <nav className="flex-1 overflow-y-auto pr-0.5 flex flex-col">
                  {renderSidebarNav(false, true)}
                </nav>
                <div className="pt-2.5 mt-2 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2 text-xs">
                  <span className="truncate font-bold text-[var(--text-primary)]">
                    <Bdi>{session.displayName || session.channel}</Bdi>
                  </span>
                  <button
                    type="button"
                    onClick={logout}
                    className="text-[var(--danger)] hover:underline inline-flex items-center gap-1 shrink-0"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    خروج
                  </button>
                </div>
              </motion.div>
              <div className="flex-1" onClick={() => setMobileMenuOpen(false)} />
            </motion.div>
          )}
        </AnimatePresence>

        {/* Unified Width Page Content */}
        <main className="studio-content flex-1 min-w-0 px-4 sm:px-6 pt-3 pb-24 lg:pb-8">
          <div className="max-w-7xl mx-auto">{children}</div>
          <footer className="max-w-7xl mx-auto mt-10 pt-4 border-t border-[var(--border-subtle)]/70 text-center text-[11px] text-[var(--text-muted)]">
            © {new Date().getFullYear().toLocaleString('fa-IR', { useGrouping: false })} تیم پاتوق‌بات (PatoghBot Team) · همهٔ حقوق محفوظ است.
          </footer>
        </main>
        <OnboardingTour />
      </div>

      {/* Mobile Bottom Dock */}
      <nav
        className="studio-nav lg:hidden fixed bottom-2.5 inset-x-2.5 z-30 glass-panel px-1.5 py-1 flex items-center justify-around"
        aria-label="نوار پایین موبایل"
      >
        {[
          { id: 'cockpit' as AppPage, label: 'اتاق کنترل', icon: MessageSquare },
          { id: 'dashboard' as AppPage, label: 'داشبورد', icon: LayoutDashboard },
          { id: 'widgets' as AppPage, label: 'ویجت‌ها', icon: Layers },
          { id: 'donations' as AppPage, label: 'دونیت', icon: HeartHandshake },
        ].map((item) => {
          const Icon = item.icon;
          const active = page === item.id;
          return (
            <button
              key={item.id}
              aria-current={active ? 'page' : undefined}
              type="button"
              onClick={() => {
                setPage(item.id);
                setMobileMenuOpen(false);
              }}
              className={`flex flex-col items-center gap-0.5 px-2.5 py-1 rounded-xl text-[10px] font-semibold transition-colors ${
                active
                  ? 'text-[var(--accent-ink)] bg-[var(--accent-soft)]'
                  : 'text-[var(--text-muted)]'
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
          className="flex flex-col items-center gap-0.5 px-2.5 py-1 rounded-xl text-[10px] font-semibold text-[var(--text-muted)]"
        >
          <Menu className="w-4 h-4" />
          <span>همه</span>
        </button>
      </nav>
    </div>
  );
}
