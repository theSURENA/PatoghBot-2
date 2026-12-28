import {lockedPage} from '../access';
import { ChannelPicker } from '../components/ChannelPicker';
import { OnboardingTour, SectionHelpButton } from './OnboardingTour';
import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AudioLines,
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
  MonitorPlay,
  Music2,
  PanelRightClose,
  PanelRightOpen,
  Radio,
  Send,
  Settings,
  ShieldAlert, LockKeyhole, Crown, ShieldCheck,
  Smartphone,
  Sparkles,
  Sun,
  Terminal,
  Trophy,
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

export const SIDEBAR_NAV_GROUPS: NavGroup[] = [
  {
    id: 'core',
    label: 'اصلی',
    items: [
      { id: 'cockpit', label: 'اتاق کنترل', icon: Radio },
      { id: 'assistant',label:'دستیار استریم',icon:AudioLines },
      { id: 'dashboard', label: 'داشبورد', icon: LayoutDashboard },
      { id: 'obs', label: 'کنترل OBS', icon: MonitorPlay },
    ],
  },
  {
    id: 'chat',
    label: 'چت و تعامل',
    items: [
      { id: 'commands', label: 'دستورهای چت', icon: Terminal },
      { id: 'automations', label: 'اتوماسیون', icon: Sparkles },
      { id: 'timers', label: 'تایمرها', icon: Clock },
      { id: 'raffle', label: 'قرعه‌کشی و نظرسنجی', icon: Gift },
    ],
  },
  {
    id: 'support-rewards',
    label: 'حمایت و پاداش',
    items: [
      { id: 'donations', label: 'دونیت‌ها', icon: HeartHandshake },
      { id: 'gif-donations', label: 'گیف دونیت', icon: Sparkles },
      { id: 'points', label: 'سکه و فروشگاه', icon: Trophy },
      { id: 'channel-points', label: 'چنل‌پوینت', icon: Flame },
      { id: 'raids', label: 'رید و استریمرها', icon: Radio },
    ],
  },
  {
    id: 'broadcast',
    label: 'ابزار پخش',
    items: [
      { id: 'dock', label: 'داک استودیو', icon: Layers },
      { id: 'widgets', label: 'ویجت‌ها', icon: Layers },
      { id: 'songs', label: 'صف آهنگ', icon: Music2 },
      { id: 'telegram', label: 'تلگرام', icon: Send },
    ],
  },
  {
    id: 'manage',
    label: 'مدیریت',
    items: [
      { id: 'connections', label: 'اتصال‌ها', icon: Link2 },
      { id: 'reports', label: 'گزارش‌ها', icon: BarChart3 },
      { id: 'settings', label: 'تنظیمات', icon: Settings },
      { id: 'billing', label: 'تعرفه‌ها و اشتراک', icon: CreditCard },
      { id: 'support', label: 'راهنما و پشتیبانی', icon: HelpCircle },
    ],
  },
];

export const SIDEBAR_NAV_ITEMS: NavEntry[] = SIDEBAR_NAV_GROUPS.flatMap((g) => g.items);

const SIDEBAR_COLLAPSE_KEY = 'patogh_sidebar_collapsed';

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
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(SIDEBAR_COLLAPSE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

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
    setNotifOpen(false);
    setProfileOpen(false);
    setMobileMenuOpen(false);
  }, [page]);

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

  const roleName=session.role==='moderator'?'مادریتور':session.role==='admin'?'مدیر سایت':'استریمر';
  const RoleIcon=session.role==='moderator'?ShieldCheck:Crown;
  const destination=page==='moderators'?'settings':page;
  const currentNav = SIDEBAR_NAV_ITEMS.find((n) => n.id === destination);
  const currentGroup = SIDEBAR_NAV_GROUPS.find((g) => g.items.some((i) => i.id === destination));
  const pageTitle =
    page === 'admin'
      ? 'پنل مدیریت ادمین'
      : page === 'miniapp'
      ? 'مینی‌اپ تلگرام'
      : currentNav?.label ?? 'داشبورد پاتوق‌بات';

  const unreadCount = notifications.filter((n) => !n.read).length;
  const hasBotError = !connections.kickConnected || !connections.botIsMod;

  const navRef = React.useRef<HTMLElement>(null);
  React.useEffect(() => {
    const rail=navRef.current;
    const item=rail?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!rail || !item) return;
    const a=rail.getBoundingClientRect(), b=item.getBoundingClientRect();
    if (b.top<a.top || b.bottom>a.bottom)
      rail.scrollTop+=b.top-a.top-(a.height-b.height)/2;
  },[page,collapsed]);

  const channelCard=(compact:boolean)=><div className="channel-base" data-compact={compact}>
    <div title={roleName+' · '+session.channel}>
      <RoleIcon size={18}/>{!compact&&<><bdi dir="ltr">@{session.channel}</bdi><small>{session.plan==='pro'?'Pro':'رایگان'}</small></>}
    </div>
    {!compact&&<div className="channel-actions">
      <button disabled={lockedPage(session,'settings')} onClick={()=>{setMobileMenuOpen(false);setPage('settings')}}>
        {lockedPage(session,'settings')?<LockKeyhole size={15}/>:<Settings size={15}/>}تنظیمات
      </button>
      <button onClick={logout}><LogOut size={15}/>خروج</button>
    </div>}
  </div>;

  const renderNavGroups = (isCompact: boolean, isMobile = false) => (
    <>
      {SIDEBAR_NAV_GROUPS.map((group, groupIdx) => (
        <div
          key={group.id}
          className={groupIdx > 0 ? 'pt-2 mt-2 border-t border-[var(--border-subtle)]/70' : ''}
        >
          {!isCompact && (
            <div className="studio-sidebar-group-label">{group.label}</div>
          )}
          <div className="space-y-0.5">
            {group.items.map((item) => {
              const Icon = item.icon;
              const locked=lockedPage(session,item.id);
              const active = !locked && destination === item.id;
              return (
                <button
                  key={item.id}
                  aria-current={active ? 'page' : undefined}
                  type="button"
                  disabled={locked} data-locked={locked}
                  title={locked ? item.label+' · دسترسی ندارید' : isCompact ? item.label : undefined}
                  aria-label={locked ? item.label+'، قفل است' : isCompact ? item.label : undefined}
                  onClick={() => {setPage(item.id);setMobileMenuOpen(false)}}
                  className={`relative w-full flex items-center rounded-xl text-xs font-semibold transition-colors ${
                    isCompact ? 'justify-center px-0 py-2.5' : 'gap-2.5 px-3 py-2'
                  } ${
                    active
                      ? 'text-[var(--accent-on)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId={isMobile ? 'patogh-mobile-sidebar-pill' : 'patogh-sidebar-pill'}
                      transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                      className="absolute inset-0 rounded-xl amber-cta z-0"
                      aria-hidden="true"
                    />
                  )}
                  <Icon className="w-4 h-4 shrink-0 relative z-10" />
                  {locked && <LockKeyhole className={isCompact?"rail-lock compact":"rail-lock"} size={14}/>}
                  {!isCompact && (
                    <>
                      <span className="ob-label truncate relative z-10">{item.label}</span>
                    </>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </>
  );

  return (
    <div className="studio-shell min-h-screen flex flex-col lg:flex-row" data-page={page}>
      {/* Right Collapsible Grouped RTL Sidebar */}
      <aside data-compact={collapsed}
        className={`studio-sidebar hidden lg:flex lg:shrink-0 lg:flex-col lg:sticky lg:top-0 lg:h-screen border-l border-[var(--border-subtle)] bg-[var(--bg-glass)] z-30 ${
          collapsed ? 'lg:w-[70px]' : 'lg:w-[244px]'
        }`}
        aria-label="ناوبری داشبورد"
      >
        <div
          className={`h-14 flex items-center border-b border-[var(--border-subtle)] shrink-0 ${
            collapsed ? 'justify-center px-2' : 'justify-between px-3.5'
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
            className="glass-btn w-8 h-8 rounded-lg flex items-center justify-center shrink-0 text-[var(--text-secondary)] hover:text-[var(--accent-ink)]"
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

        <nav ref={navRef} className="flex-1 overflow-y-auto p-2 space-y-0.5 scrollbar-thin">
          {renderNavGroups(collapsed, false)}
          {yaldaEnabled && (
            <div className="pt-2 mt-2 border-t border-[var(--border-subtle)]/70">
              <button
                type="button"
                onClick={() => window.dispatchEvent(new CustomEvent('patogh:yalda-fal'))}
                className={`w-full flex items-center rounded-xl text-xs font-bold bg-[var(--danger-soft)] border border-[var(--danger-border)] text-[var(--danger)] transition-colors ${
                  collapsed ? 'justify-center px-0 py-2.5' : 'gap-2.5 px-3 py-2'
                }`}
                title="فال حافظ شب یلدا"
                aria-label="فال حافظ شب یلدا"
              >
                <span className="text-sm leading-none">🍎</span>
                {!collapsed && (
                  <>
                    <span className="truncate">شب یلدای پاتوق</span>
                    <span className="text-sm leading-none mr-auto">🍉</span>
                  </>
                )}
              </button>
            </div>
          )}
        </nav>

        {channelCard(collapsed)}
      </aside>

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Global Admin Broadcast Banner */}
        {adminBroadcast.active && (
          <div className="bg-[var(--accent-soft)] border-b border-[var(--accent-border)] px-4 sm:px-5 py-2">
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
          <div className="bg-[var(--accent-soft)] backdrop-blur-xl border-b border-[var(--accent-border)] px-4 sm:px-5 py-2">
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
          <div className="bg-[var(--accent-soft)] backdrop-blur-xl border-b border-[var(--accent-border)] px-4 sm:px-5 py-2">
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

        {/* Sticky Top Bar */}
        <header className="sticky top-0 z-20 px-3 sm:px-5 pt-2.5">
          <div className="studio-bar max-w-7xl mx-auto glass-panel h-13 px-3 sm:px-4 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen((v) => !v)}
                className="lg:hidden glass-btn w-9 h-9 rounded-full flex items-center justify-center shrink-0"
                aria-label="منوی صفحات"
              >
                <Menu className="w-4 h-4" />
              </button>
              <div className="pb-heading min-w-0 flex items-center gap-1.5">
                {currentGroup && (
                  <span className="hidden md:inline text-[11px] font-semibold text-[var(--text-muted)] shrink-0">
                    {currentGroup.label} /
                  </span>
                )}
                <h1 className="text-sm sm:text-base font-extrabold text-[var(--text-primary)] truncate">
                  {pageTitle}
                </h1>
                {session.isDemo && (
                  <span className="studio-badge" data-tone="accent">
                    نمایشی
                  </span>
                )}
                {session.role === 'moderator' && (
                  <span className="studio-badge" data-tone="accent">
                    <ShieldCheck size={14}/> {roleName}
                  </span>
                )}
              </div>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              {hasBotError && (
                <button
                  type="button"
                  onClick={() => setPage('connections')}
                  className="studio-badge cursor-pointer" aria-label="خطای اتصال"
                  data-tone="danger"
                >
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">خطای اتصال</span>
                </button>
              )}

              {page==='dashboard'&&<button className="amber-cta hidden lg:flex items-center gap-2 px-4 py-2" onClick={()=>setPage('cockpit')}><Radio size={18}/> اتاق کنترل</button>}
              <SectionHelpButton />
              <button type="button" className="hidden lg:inline-flex glass-btn items-center justify-center"
                title="پشتیبانی هوشمند" aria-label="پشتیبانی هوشمند پاتوق‌بات"
                onClick={() => setSupportChatOpen(true)}>
                <MessageSquare size={17} />
              </button>

              <button
                type="button"
                onClick={() => setPaletteOpen(true)}
                className="glass-btn px-2.5 sm:px-3 py-1.5 rounded-full text-xs text-[var(--text-secondary)] inline-flex items-center gap-1.5"
                title="جستجوی سریع (Ctrl+K)"
                aria-label="جستجوی سریع"
              >
                <Command className="w-3.5 h-3.5 text-[var(--accent-ink)]" />
                <span className="hidden md:inline">جستجو در پنل</span>
                <span
                  dir="ltr"
                  className="hidden sm:inline font-mono text-[10px] text-[var(--text-muted)]"
                >
                  Ctrl+K
                </span>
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

              {/* Theme Toggle */}
              <button
                type="button"
                onClick={toggleTheme}
                className="pb-theme-shortcut glass-btn w-9 h-9 rounded-full flex items-center justify-center"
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
                  aria-label="منوی حساب"
                  aria-expanded={profileOpen}
                  className="glass-btn pl-2 pr-1.5 py-1 rounded-full inline-flex items-center gap-2 text-xs font-semibold"
                >
                  <span className="w-7 h-7 rounded-full bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[var(--accent-ink)] text-[11px] font-extrabold flex items-center justify-center overflow-hidden">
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
                      <span aria-label="کانال">◉</span>
                    )}
                  </span>
                  <span className="role-flag" data-role={session.role}>
                    {roleName}
                  </span>
                </button>

                <AnimatePresence>
                  {profileOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: -6, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -6, scale: 0.98 }}
                      transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                      className="pb-popover absolute left-0 mt-2 w-60 glass-card p-2 space-y-1 z-50 text-xs"
                    >
                      <div className="px-3 py-2 border-b border-[var(--border-subtle)] mb-1">
                        <div className="font-bold text-[var(--text-primary)]">
                          {roleName} · <bdi>{session.displayName}</bdi>
                        </div>
                        <div className="text-[11px] text-[var(--text-muted)]">
                          <Bdi>{session.channel}</Bdi> ·{' '}
                          {session.plan === 'pro' ? 'طرح Pro' : 'طرح رایگان'}
                        </div>
                      </div>

                      <button type="button" onClick={toggleTheme} className="pb-theme-in-menu items-center gap-2 w-full rounded-xl px-3 py-3">
                        {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
                        {theme === 'dark' ? 'تم روشن' : 'تم تیره'}
                      </button>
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
                        disabled={lockedPage(session,'settings')} onClick={() => setPage('settings')}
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
                className="w-72 max-w-[84vw] h-full bg-[var(--bg-canvas)] border-l border-[var(--border-subtle)] p-3.5 flex flex-col shadow-2xl"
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
                <button
                  type="button"
                  className="glass-btn mb-2 rounded-xl min-h-[38px] text-xs font-semibold"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setSupportChatOpen(true);
                  }}
                >
                  پشتیبانی هوشمند
                </button>
                <nav className="flex-1 overflow-y-auto space-y-0.5 pr-0.5">
                  {renderNavGroups(false, true)}
                  {yaldaEnabled && (
                    <div className="pt-2 mt-2 border-t border-[var(--border-subtle)]/70">
                      <button
                        type="button"
                        onClick={() => {
                          setMobileMenuOpen(false);
                          window.dispatchEvent(new CustomEvent('patogh:yalda-fal'));
                        }}
                        className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-bold bg-[var(--danger-soft)] border border-[var(--danger-border)] text-[var(--danger)]"
                      >
                        <span className="text-sm leading-none">🍎</span>
                        <span>شب یلدای پاتوق</span>
                        <span className="text-sm leading-none mr-auto">🍉</span>
                      </button>
                    </div>
                  )}
                </nav>
                {channelCard(false)}
              </motion.div>
              <div className="flex-1" onClick={() => setMobileMenuOpen(false)} />
            </motion.div>
          )}
        </AnimatePresence>

        {/* Unified Width Page Content with lightweight entry motion */}
        <main className="studio-content flex-1 min-w-0 px-3 sm:px-5 pt-4 pb-24 lg:pb-8">
          <motion.div
            key={page}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="max-w-7xl mx-auto"
          >
            {children}
          </motion.div>
          <footer className="max-w-7xl mx-auto mt-8 pt-4 border-t border-[var(--border-subtle)] text-center text-[11px] text-[var(--text-muted)]">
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
          const locked=lockedPage(session,item.id);
              const active = !locked && destination === item.id;
          return (
            <button
              key={item.id}
              disabled={locked} data-locked={locked} aria-current={active ? "page" : undefined}
              type="button"
              onClick={() => {setPage(item.id);setMobileMenuOpen(false)}}
              className={`flex flex-col items-center gap-0.5 px-2.5 py-1 rounded-xl text-[10px] font-semibold transition-colors ${
                active
                  ? 'text-[var(--accent-ink)] bg-[var(--accent-soft)]'
                  : 'text-[var(--text-muted)]'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{locked && <LockKeyhole className="inline" size={12}/>} {item.label}</span>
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
