import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Bot,
  Bug,
  CheckCircle2,
  Crown,
  Eye,
  EyeOff,
  FileText,
  Globe,
  Headphones,
  HeartHandshake,
  KeyRound,
  Lock,
  LogOut,
  Megaphone,
  MessageSquareWarning,
  Plus,
  Radio,
  RefreshCw,
  Search,
  Send,
  Server,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import { usePatogh } from '../context/PatoghContext';
import type { AdminBroadcast, DirectoryStreamer } from '../types/patogh';
import { formatFaNumber, formatToman } from '../utils/formatters';
import { Bdi } from '../components/ui/Bdi';
import { PatoghLogo } from '../components/ui/PatoghLogo';
import { AmberButton, GlassButton, GlassCard } from '../components/ui/GlassPrimitives';
import { SwitchToggle } from '../components/ui/SwitchToggle';

type AdminTab =
  | 'overview'
  | 'streamers'
  | 'broadcast'
  | 'support'
  | 'directory'
  | 'logs'
  | 'bot';

const ADMIN_TABS: Array<{
  id: AdminTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'overview', label: 'نمای کلی', icon: Activity },
  { id: 'streamers', label: 'استریمرها و پلن', icon: Users },
  { id: 'broadcast', label: 'اعلان سراسری', icon: Megaphone },
  { id: 'support', label: 'پشتیبانی و باگ', icon: Headphones },
  { id: 'directory', label: 'دایرکتوری فارسی', icon: Globe },
  { id: 'logs', label: 'لاگ و سلامت', icon: FileText },
  { id: 'bot', label: 'اکانت بات', icon: Bot },
];

export function AdminPanelPage() {
  const {
    adminAuthenticated,
    adminAuthStatus,
    adminAuthError,
    adminAuthBusy,
    refreshAdminAuthStatus,
    verifyAdminKey,
    claimAdminKey,
    logoutAdmin,
    yaldaEnabled,
    toggleYaldaTheme,
    setPage,
    adminOverview,
    adminDataSource,
    adminError,
    adminLoading,
    refreshAdminData,
    adminStreamers,
    toggleStreamerProPlan,
    impersonateStreamer,
    adminBroadcast,
    publishAdminBroadcast,
    deactivateAdminBroadcast,
    tickets,
    replyToTicket,
    bugReports,
    markBugReviewed,
    directoryStreamers,
    addDirectoryStreamer,
    removeDirectoryStreamer,
    adminLogs,
    adminBotAccountConnected,
    toggleAdminBotAccount,
    serviceStatus,
    refreshServiceStatus,
  } = usePatogh();

  const [keyInput, setKeyInput] = useState('');
  const [showKey, setShowKey] = useState(false);

  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [streamerQuery, setStreamerQuery] = useState('');
  const [streamerFilter, setStreamerFilter] = useState<'all' | 'live' | 'pro' | 'free' | 'issues'>('all');

  const [bcTitle, setBcTitle] = useState(adminBroadcast.title);
  const [bcMsg, setBcMsg] = useState(adminBroadcast.message);
  const [bcAud, setBcAud] = useState<AdminBroadcast['audience']>(adminBroadcast.audience);
  // Keep the editor in sync with the server-persisted header announcement.
  React.useEffect(() => {
    setBcTitle(adminBroadcast.title);
    setBcMsg(adminBroadcast.message);
    setBcAud(adminBroadcast.audience);
  }, [adminBroadcast.title, adminBroadcast.message, adminBroadcast.audience]);

  const [ticketFilter, setTicketFilter] = useState<'all' | 'open' | 'answered' | 'closed'>('all');
  const [ticketReplies, setTicketReplies] = useState<Record<string, string>>({});

  const [dirQuery, setDirQuery] = useState('');
  const [dirName, setDirName] = useState('');
  const [dirHandle, setDirHandle] = useState('');
  const [dirPlatform, setDirPlatform] = useState<DirectoryStreamer['platform']>('kick');
  const [dirCategory, setDirCategory] = useState('Just Chatting');
  const [dirIsLive, setDirIsLive] = useState(false);

  const [logLevelFilter, setLogLevelFilter] = useState<'all' | 'info' | 'warn' | 'error'>('all');

  useEffect(() => {
    void refreshAdminAuthStatus();
  }, [refreshAdminAuthStatus]);

  useEffect(() => {
    if (adminAuthenticated) {
      void refreshAdminData();
    }
  }, [adminAuthenticated, refreshAdminData]);

  const filteredStreamers = useMemo(() => {
    const q = streamerQuery.trim().toLowerCase();
    return adminStreamers.filter((st) => {
      if (streamerFilter === 'live' && !st.isLive) return false;
      if (streamerFilter === 'pro' && st.plan !== 'pro') return false;
      if (streamerFilter === 'free' && st.plan !== 'free') return false;
      if (streamerFilter === 'issues' && st.botConnected && st.isMod) return false;
      if (!q) return true;
      return `${st.displayName} ${st.channel}`.toLowerCase().includes(q);
    });
  }, [adminStreamers, streamerFilter, streamerQuery]);

  const filteredTickets = useMemo(
    () => tickets.filter((t) => (ticketFilter === 'all' ? true : t.status === ticketFilter)),
    [ticketFilter, tickets]
  );

  const filteredDirectory = useMemo(() => {
    const q = dirQuery.trim().toLowerCase();
    if (!q) return directoryStreamers;
    return directoryStreamers.filter((d) =>
      `${d.displayName} ${d.handle} ${d.category} ${d.platform}`.toLowerCase().includes(q)
    );
  }, [dirQuery, directoryStreamers]);

  const filteredLogs = useMemo(
    () => adminLogs.filter((l) => (logLevelFilter === 'all' ? true : l.level === logLevelFilter)),
    [adminLogs, logLevelFilter]
  );

  const handleAddDirectory = async (e: React.FormEvent) => {
    e.preventDefault();
    await addDirectoryStreamer({
      displayName: dirName,
      handle: dirHandle,
      platform: dirPlatform,
      category: dirCategory.trim() || 'گفت‌وگو',
      isLive: dirIsLive,
    });
    setDirName('');
    setDirHandle('');
    setDirIsLive(false);
  };

  const handleKeySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!keyInput.trim()) return;
    const isUnclaimed = adminAuthStatus?.mode === 'unclaimed';
    const ok = isUnclaimed ? await claimAdminKey(keyInput) : await verifyAdminKey(keyInput);
    if (ok) {
      setKeyInput('');
    }
  };

  // SECRET KEY GATE (when not authenticated)
  if (!adminAuthenticated) {
    const isUnclaimed = adminAuthStatus?.mode === 'unclaimed';
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <GlassCard className="w-full max-w-md p-6 sm:p-7 space-y-5 border-[var(--accent-border)] backdrop-blur-2xl">
          <div className="flex items-center justify-between gap-2">
            <PatoghLogo size="sm" />
            <span className="px-2.5 py-1 rounded-full bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[var(--accent-ink)] text-[11px] font-bold inline-flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5" />
              دروازه‌ی محرمانه
            </span>
          </div>

          <div className="space-y-1.5">
            <h1 className="text-lg font-black text-[var(--text-primary)] inline-flex items-center gap-2">
              <KeyRound className="w-5 h-5 text-[var(--accent-ink)]" />
              {isUnclaimed ? 'تنظیم کلید اولیه پنل ادمین' : 'ورود به پنل مدیریت پاتوق‌بات'}
            </h1>
            <p className="text-xs text-[var(--text-secondary)] leading-6">
              {isUnclaimed
                ? 'کلید ادمین هنوز روی سرور تنظیم نشده است. یک کلید امن (حداقل ۶ کاراکتر) انتخاب کنید تا روی سرور ثبت شود.'
                : 'این مسیر کاملاً خصوصی است و هیچ لینکی در سایت ندارد. برای دسترسی، کلید محرمانه‌ی ادمین را وارد کنید.'}
            </p>
          </div>

          <form onSubmit={handleKeySubmit} className="space-y-3.5">
            <div className="relative">
              <input
                type={showKey ? 'text' : 'password'}
                dir="ltr"
                value={keyInput}
                onChange={(e) => setKeyInput(e.target.value)}
                placeholder={isUnclaimed ? 'Choose Admin Access Key (min 6 chars)' : 'Enter Admin Access Key'}
                className="glass-input w-full rounded-xl pl-10 pr-4 py-3 text-sm text-left"
                autoComplete="off"
                autoFocus
              />
              <button
                type="button"
                onClick={() => setShowKey((v) => !v)}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                aria-label={showKey ? 'مخفی کردن کلید' : 'نمایش کلید'}
              >
                {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>

            {adminAuthError && (
              <div className="rounded-xl px-3 py-2 bg-rose-500/15 border border-rose-500/35 text-xs text-rose-300">
                {adminAuthError}
              </div>
            )}

            <AmberButton type="submit" disabled={adminAuthBusy} className="w-full">
              <ShieldCheck className="w-4 h-4" />
              {adminAuthBusy
                ? 'در حال بررسی...'
                : isUnclaimed
                ? 'ثبت کلید و ورود به پنل ادمین'
                : 'تایید کلید و ورود'}
            </AmberButton>
          </form>

          <div className="pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between text-[11px] text-[var(--text-muted)]">
            <span>حالت تایید: <Bdi>{adminAuthStatus?.mode ?? 'checking'}</Bdi></span>
            <button
              type="button"
              onClick={() => setPage('landing')}
              className="text-[var(--text-secondary)] hover:text-[var(--accent-ink)] inline-flex items-center gap-1"
            >
              <ArrowRight className="w-3.5 h-3.5" />
              بازگشت به صفحه‌ی اصلی
            </button>
          </div>
        </GlassCard>
      </div>
    );
  }

  // DEDICATED STANDALONE ADMIN PORTAL (Completely separate from streamer dashboard)
  return (
    <div className="min-h-screen px-4 sm:px-6 lg:px-8 py-5 pb-16">
      <div className="max-w-7xl mx-auto space-y-5">
        {/* Standalone Admin Command Bar */}
        <GlassCard className="p-4 sm:p-5 border-[var(--accent-border)]">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="w-9 h-9 rounded-2xl bg-[var(--accent-soft)] border border-[var(--accent-border)] flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-5 h-5 text-[var(--accent-ink)]" />
                </span>
                <h1 className="text-base sm:text-xl font-black text-[var(--text-primary)]">
                  پورتال مدیریت کل پاتوق‌بات
                </h1>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold inline-flex items-center gap-1.5 ${
                    adminDataSource === 'live'
                      ? 'bg-emerald-500/15 border border-emerald-500/40 text-emerald-300'
                      : 'bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[var(--accent-ink)]'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      adminDataSource === 'live' ? 'bg-emerald-400' : 'bg-[#F5B544]'
                    }`}
                  />
                  {adminDataSource === 'live' ? 'متصل به سرور ادمین' : 'سرور ادمین پاسخ نداد'}
                </span>
              </div>
              <p className="text-xs text-[var(--text-secondary)]">
                محیط ایزوله و مستقل مدیریت؛ نظارت بر استریمرها، دونیت‌های سایت، اکانت مرکزی{' '}
                <Bdi>PATOGHbot</Bdi>، تیکت‌ها و تم مناسبتی.
              </p>
              {adminError && (
                <p className="text-[11px] text-[var(--text-muted)]">
                  وضعیت API ادمین: <Bdi>{adminError}</Bdi>
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {/* Yalda Seasonal Theme Toggle */}
              <div className="glass-panel rounded-2xl px-3.5 py-2 flex items-center gap-3 border border-rose-500/25">
                <div className="text-xs">
                  <div className="font-extrabold text-[var(--text-primary)] inline-flex items-center gap-1.5">
                    <span>🍉</span>
                    <span>تم شب یلدا (موقت)</span>
                  </div>
                  <div className="text-[10px] text-[var(--text-muted)]">
                    {yaldaEnabled ? 'فعال در کل سایت' : 'کاملاً خاموش (بدون اثر)'}
                  </div>
                </div>
                <SwitchToggle
                  checked={yaldaEnabled}
                  onChange={() => void toggleYaldaTheme()}
                  label="روشن و خاموش کردن تم یلدا"
                />
              </div>

              <GlassButton
                onClick={() => {
                  void refreshAdminData();
                  void refreshServiceStatus();
                }}
                className="text-xs"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${adminLoading ? 'animate-spin' : ''}`} />
                همگام‌سازی
              </GlassButton>

              <GlassButton
                onClick={() => setPage('landing')}
                className="text-xs"
              >
                <ArrowRight className="w-3.5 h-3.5" />
                سایت اصلی
              </GlassButton>

              <GlassButton
                onClick={() => void logoutAdmin()}
                className="text-xs text-rose-400"
              >
                <LogOut className="w-3.5 h-3.5" />
                قفل و خروج
              </GlassButton>
            </div>
          </div>

          {/* Sub-navigation Tabs */}
          <div className="mt-4 pt-3 border-t border-[var(--border-subtle)] flex flex-wrap gap-1.5">
            {ADMIN_TABS.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-all ${
                    active
                      ? 'amber-cta'
                      : 'glass-panel text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                  {tab.id === 'support' && (adminOverview.openTickets || 0) + (adminOverview.newBugs || 0) > 0 && (
                    <span className="px-1.5 py-0.2 rounded-full bg-rose-500/20 text-rose-300 text-[10px]">
                      {formatFaNumber((adminOverview.openTickets || 0) + (adminOverview.newBugs || 0))}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </GlassCard>

        {/* TAB 1: Overview (with Donations KPI included) */}
        {activeTab === 'overview' && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
              <GlassCard className="space-y-1.5">
                <div className="text-xs text-[var(--text-muted)] flex items-center justify-between">
                  <span>استریمرهای ثبت‌شده</span>
                  <Users className="w-4 h-4 text-[var(--accent-ink)]" />
                </div>
                <div className="text-2xl font-black tabular-nums">
                  {adminOverview.totalStreamers !== null
                    ? formatFaNumber(adminOverview.totalStreamers)
                    : 'در دسترس نیست'}
                </div>
                <div className="text-[11px] text-[var(--text-secondary)]">
                  {adminOverview.proChannels !== null
                    ? `${formatFaNumber(adminOverview.proChannels)} کانال Pro فعال`
                    : 'وضعیت پلن نامشخص'}
                </div>
              </GlassCard>

              <GlassCard className="space-y-1.5">
                <div className="text-xs text-[var(--text-muted)] flex items-center justify-between">
                  <span>کانال‌های آنلاین اکنون</span>
                  <Radio className="w-4 h-4 text-emerald-400" />
                </div>
                <div className="text-2xl font-black text-emerald-400 tabular-nums">
                  {adminOverview.liveChannels !== null
                    ? formatFaNumber(adminOverview.liveChannels)
                    : 'در دسترس نیست'}
                </div>
                <div className="text-[11px] text-[var(--text-secondary)]">
                  اکانت ربات: {adminBotAccountConnected ? 'متصل به Relay' : 'قطع‌شده'}
                </div>
              </GlassCard>

              <GlassCard className="space-y-1.5">
                <div className="text-xs text-[var(--text-muted)] flex items-center justify-between">
                  <span>پیام / دستور امروز</span>
                  <Sparkles className="w-4 h-4 text-[var(--accent-ink)]" />
                </div>
                <div className="text-xl sm:text-2xl font-black text-[var(--accent-ink)] tabular-nums">
                  {adminOverview.messagesToday !== null
                    ? formatFaNumber(adminOverview.messagesToday)
                    : 'در دسترس نیست'}
                </div>
                <div className="text-[11px] text-[var(--text-secondary)]">
                  دستور اجراشده:{' '}
                  {adminOverview.commandsToday !== null
                    ? formatFaNumber(adminOverview.commandsToday)
                    : 'در دسترس نیست'}
                </div>
              </GlassCard>

              <GlassCard className="space-y-1.5">
                <div className="text-xs text-[var(--text-muted)] flex items-center justify-between">
                  <span>دونیت‌های ثبت‌شده</span>
                  <HeartHandshake className="w-4 h-4 text-[var(--accent-ink)]" />
                </div>
                <div className="text-lg sm:text-xl font-black text-[var(--accent-ink)] tabular-nums">
                  {adminOverview.donationsTodayTotal != null
                    ? formatToman(adminOverview.donationsTodayTotal)
                    : 'در دسترس نیست'}
                </div>
                <div className="text-[11px] text-[var(--text-secondary)]">
                  {adminOverview.donationsTodayCount != null
                    ? `${formatFaNumber(adminOverview.donationsTodayCount)} تراکنش در جریان اخیر`
                    : 'بدون داده'}
                </div>
              </GlassCard>

              <GlassCard className="space-y-1.5">
                <div className="text-xs text-[var(--text-muted)] flex items-center justify-between">
                  <span>پشتیبانی و باگ باز</span>
                  <Bug className="w-4 h-4 text-rose-400" />
                </div>
                <div className="text-2xl font-black text-rose-400 tabular-nums">
                  {formatFaNumber((adminOverview.openTickets ?? 0) + (adminOverview.newBugs ?? 0))}
                </div>
                <div className="text-[11px] text-[var(--text-secondary)]">
                  {formatFaNumber(adminOverview.openTickets ?? 0)} تیکت ·{' '}
                  {formatFaNumber(adminOverview.newBugs ?? 0)} باگ جدید
                </div>
              </GlassCard>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Service Health Summary */}
              <GlassCard className="lg:col-span-6 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-extrabold text-[var(--text-primary)] inline-flex items-center gap-2">
                    <Server className="w-4 h-4 text-[var(--accent-ink)]" />
                    سلامت سرویس‌های پاتوق‌بات
                  </h3>
                  <span className="text-[11px] text-[var(--text-muted)]">
                    بررسی: {serviceStatus.checkedAt}
                  </span>
                </div>
                <div className="space-y-2">
                  {serviceStatus.services.map((srv) => (
                    <div
                      key={srv.name}
                      className="glass-panel rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-xs"
                    >
                      <span className="truncate text-[var(--text-primary)]">{srv.name}</span>
                      <div className="flex items-center gap-2 shrink-0">
                        {typeof srv.latencyMs === 'number' && (
                          <Bdi mono className="text-[10px] text-[var(--text-muted)]">
                            {formatFaNumber(srv.latencyMs)}ms
                          </Bdi>
                        )}
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            srv.status === 'operational'
                              ? 'bg-emerald-500/15 text-emerald-400'
                              : srv.status === 'degraded'
                              ? 'bg-[#F5B544]/20 text-[#F5B544]'
                              : 'bg-rose-500/20 text-rose-400'
                          }`}
                        >
                          {srv.status === 'operational'
                            ? 'سالم'
                            : srv.status === 'degraded'
                            ? 'کندی جزئی'
                            : 'آفلاین'}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </GlassCard>

              {/* Quick Streamer Preview & Jump */}
              <GlassCard className="lg:col-span-6 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-extrabold text-[var(--text-primary)] inline-flex items-center gap-2">
                    <Eye className="w-4 h-4 text-[var(--accent-ink)]" />
                    دسترسی سریع به کانال‌ها (<Bdi>View-as</Bdi>)
                  </h3>
                  <button
                    type="button"
                    onClick={() => setActiveTab('streamers')}
                    className="text-xs text-[var(--accent-ink)] font-semibold hover:underline"
                  >
                    مشاهده‌ی همه
                  </button>
                </div>
                <div className="space-y-2">
                  {adminStreamers.slice(0, 4).map((st) => (
                    <div
                      key={st.id}
                      className="glass-panel rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-[var(--text-primary)] flex items-center gap-1.5">
                          <span className="truncate">{st.displayName}</span>
                          {st.isBot && (
                            <span className="px-1.5 py-0.2 rounded-full bg-amber-500/20 text-amber-300 text-[9px] font-bold">
                              بات
                            </span>
                          )}
                          {st.isLive && !st.isBot && (
                            <span className="px-1.5 py-0.2 rounded-full bg-emerald-500/20 text-emerald-300 text-[9px] font-bold">
                              زنده
                            </span>
                          )}
                        </div>
                        <Bdi className="text-[11px] text-[var(--text-muted)]">{st.channel}</Bdi>
                      </div>
                      <AmberButton
                        onClick={() => void impersonateStreamer(st.channel)}
                        className="min-h-[30px] px-3 py-1 text-[11px] shrink-0"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        ورود ادمین
                      </AmberButton>
                    </div>
                  ))}
                </div>
              </GlassCard>
            </div>
          </div>
        )}

        {/* TAB 2: Streamers & Pro Plan */}
        {activeTab === 'streamers' && (
          <GlassCard className="space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <h3 className="text-sm font-extrabold text-[var(--text-primary)] inline-flex items-center gap-2">
                <Users className="w-4 h-4 text-[var(--accent-ink)]" />
                لیست استریمرها و مدیریت اشتراک <Bdi>Pro</Bdi>
              </h3>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative flex-1 sm:w-56">
                  <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute right-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={streamerQuery}
                    onChange={(e) => setStreamerQuery(e.target.value)}
                    placeholder="جست‌وجوی نام یا کانال..."
                    className="glass-input w-full rounded-xl pr-8 pl-3 py-1.5 text-xs"
                  />
                </div>
                <select
                  value={streamerFilter}
                  onChange={(e) =>
                    setStreamerFilter(e.target.value as 'all' | 'live' | 'pro' | 'free' | 'issues')
                  }
                  className="glass-input rounded-xl px-3 py-1.5 text-xs"
                >
                  <option value="all">همه‌ی کانال‌ها</option>
                  <option value="live">فقط در حال پخش</option>
                  <option value="pro">فقط Pro</option>
                  <option value="free">فقط رایگان</option>
                  <option value="issues">نیازمند بررسی ربات</option>
                </select>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-[var(--text-muted)] border-b border-[var(--border-subtle)] text-right">
                    <th className="py-2.5 px-2">استریمر / کانال</th>
                    <th className="py-2.5 px-2">وضعیت ربات و ماد</th>
                    <th className="py-2.5 px-2">پیام امروز</th>
                    <th className="py-2.5 px-2">آخرین فعالیت</th>
                    <th className="py-2.5 px-2">مدیریت پلن</th>
                    <th className="py-2.5 px-2">ورود به داشبورد</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {filteredStreamers.map((st) => (
                    <tr key={st.id} className="hover:bg-[var(--bg-elevated)]">
                      <td className="py-3 px-2 font-bold">
                        <div className="flex items-center gap-1.5">
                          <span>{st.displayName}</span>
                          {st.isBot && (
                            <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 text-[10px]">
                              بات
                            </span>
                          )}
                          {st.isLive && !st.isBot && (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 text-[10px]">
                              زنده
                            </span>
                          )}
                          {st.plan === 'pro' && (
                            <span className="px-2 py-0.5 rounded-full bg-[var(--accent-soft)] text-[var(--accent-ink)] text-[10px]">
                              Pro
                            </span>
                          )}
                        </div>
                        <Bdi className="text-[11px] text-[var(--text-muted)]">{st.channel}</Bdi>
                      </td>
                      <td className="py-3 px-2">
                        <span
                          className={
                            st.botConnected && st.isMod ? 'text-emerald-400' : 'text-[#F5B544]'
                          }
                        >
                          {st.botConnected && st.isMod
                            ? 'متصل و مدیر (/mod)'
                            : st.botConnected
                            ? 'متصل — بدون ماد'
                            : 'ربات قطع است'}
                        </span>
                      </td>
                      <td className="py-3 px-2 text-[var(--text-secondary)] tabular-nums">
                        {st.messagesToday != null ? formatFaNumber(st.messagesToday) : 'در دسترس نیست'}
                      </td>
                      <td className="py-3 px-2 text-[var(--text-secondary)]">{st.lastActive}</td>
                      <td className="py-3 px-2">
                        <GlassButton
                          onClick={() => void toggleStreamerProPlan(st.id)}
                          className="min-h-[30px] px-3 py-1 text-[11px]"
                        >
                          <Crown className="w-3 h-3 text-[var(--accent-ink)]" />
                          {st.plan === 'pro' ? 'لغو Pro' : 'اعطای Pro'}
                        </GlassButton>
                      </td>
                      <td className="py-3 px-2">
                        <AmberButton
                          onClick={() => void impersonateStreamer(st.channel)}
                          className="min-h-[30px] px-3 py-1 text-[11px]"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          ورود به داشبورد
                        </AmberButton>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {filteredStreamers.length === 0 && (
                <div className="text-center py-8 text-xs text-[var(--text-muted)]">
                  استریمری مطابق این فیلتر پیدا نشد.
                </div>
              )}
            </div>
          </GlassCard>
        )}

        {/* TAB 3: Global Broadcast */}
        {activeTab === 'broadcast' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <GlassCard className="lg:col-span-7 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-extrabold text-[var(--text-primary)] inline-flex items-center gap-2">
                  <Megaphone className="w-4 h-4 text-[var(--accent-ink)]" />
                  متن اعلان هدر سایت
                </h3>
                {adminBroadcast.active && (
                  <GlassButton
                    onClick={() => void deactivateAdminBroadcast()}
                    className="min-h-[30px] px-3 py-1 text-[11px] text-rose-400"
                  >
                    غیرفعال‌سازی اعلان فعلی
                  </GlassButton>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  type="text"
                  value={bcTitle}
                  onChange={(e) => setBcTitle(e.target.value)}
                  placeholder="عنوان اعلان سراسری"
                  className="glass-input rounded-xl px-3 py-2 text-xs sm:col-span-2"
                />
                <select
                  value={bcAud}
                  onChange={(e) => setBcAud(e.target.value as AdminBroadcast['audience'])}
                  className="glass-input rounded-xl px-3 py-2 text-xs"
                >
                  <option value="all">همه‌ی کانال‌ها</option>
                  <option value="pro">فقط کانال‌های Pro</option>
                  <option value="free">فقط کانال‌های رایگان</option>
                </select>
              </div>

              <textarea
                rows={3}
                value={bcMsg}
                onChange={(e) => setBcMsg(e.target.value)}
                placeholder="متن پیام سراسری بالای داشبورد..."
                className="glass-input w-full rounded-xl px-3 py-2 text-xs"
              />

              <AmberButton
                onClick={() => void publishAdminBroadcast(bcTitle, bcMsg, bcAud)}
                className="text-xs"
              >
                <Send className="w-3.5 h-3.5" />
                ذخیره و نمایش در هدر سایت
              </AmberButton>
            </GlassCard>

            <GlassCard className="lg:col-span-5 space-y-3">
              <h3 className="text-sm font-extrabold text-[var(--text-primary)]">
                پیش‌نمایش نوار اعلان هدر سایت
              </h3>
              <div className="rounded-2xl bg-[var(--accent-soft)] border border-[var(--accent-border)] p-3.5 text-xs space-y-1.5">
                <div className="flex items-center gap-2 font-bold text-[var(--accent-ink)]">
                  <Megaphone className="w-4 h-4 shrink-0" />
                  <span>{bcTitle || 'بدون عنوان'}</span>
                </div>
                <p className="text-[var(--text-primary)] leading-6">
                  {bcMsg || 'متن اعلان در اینجا نمایش داده می‌شود.'}
                </p>
                <div className="text-[10px] text-[var(--text-muted)]">
                  مخاطب هدف:{' '}
                  {bcAud === 'all'
                    ? 'همه‌ی استریمرها'
                    : bcAud === 'pro'
                    ? 'فقط کاربران Pro'
                    : 'فقط کاربران رایگان'}
                </div>
              </div>
            </GlassCard>
          </div>
        )}

        {/* TAB 4: Support Tickets & !باگ Reports */}
        {activeTab === 'support' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <GlassCard className="space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-extrabold text-[var(--text-primary)] inline-flex items-center gap-2">
                  <MessageSquareWarning className="w-4 h-4 text-[var(--accent-ink)]" />
                  تیکت‌های پشتیبانی
                </h3>
                <select
                  value={ticketFilter}
                  onChange={(e) =>
                    setTicketFilter(e.target.value as 'all' | 'open' | 'answered' | 'closed')
                  }
                  className="glass-input rounded-xl px-2.5 py-1 text-xs"
                >
                  <option value="all">همه</option>
                  <option value="open">باز</option>
                  <option value="answered">پاسخ‌داده‌شده</option>
                  <option value="closed">بسته</option>
                </select>
              </div>

              <div className="space-y-3">
                {filteredTickets.map((tk) => (
                  <div key={tk.id} className="glass-panel rounded-2xl p-3 space-y-2 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-[var(--text-primary)]">
                        {tk.subject}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                          tk.status === 'open'
                            ? 'bg-rose-500/20 text-rose-300'
                            : tk.status === 'answered'
                            ? 'bg-emerald-500/15 text-emerald-400'
                            : 'bg-[var(--bg-elevated)] text-[var(--text-muted)]'
                        }`}
                      >
                        {tk.status === 'open'
                          ? 'باز'
                          : tk.status === 'answered'
                          ? 'پاسخ‌داده‌شده'
                          : 'بسته'}
                      </span>
                    </div>

                    <div className="text-[11px] text-[var(--text-muted)]">
                      کانال: <Bdi className="text-[var(--accent-ink)]">{tk.channel}</Bdi> · {tk.createdAt}
                    </div>
                    <p className="text-[var(--text-secondary)] leading-5">{tk.lastMessage}</p>

                    {tk.status !== 'closed' && (
                      <div className="flex flex-col sm:flex-row gap-2 pt-1">
                        <input
                          type="text"
                          value={ticketReplies[tk.id] || ''}
                          onChange={(e) =>
                            setTicketReplies((prev) => ({ ...prev, [tk.id]: e.target.value }))
                          }
                          placeholder="پاسخ کوتاه به استریمر..."
                          className="glass-input flex-1 rounded-xl px-2.5 py-1.5 text-xs"
                        />
                        <div className="flex gap-1.5 shrink-0">
                          <AmberButton
                            onClick={() => {
                              void replyToTicket(tk.id, ticketReplies[tk.id] || '', 'answered');
                              setTicketReplies((prev) => ({ ...prev, [tk.id]: '' }));
                            }}
                            className="min-h-[30px] px-3 py-1 text-[11px]"
                          >
                            ثبت پاسخ
                          </AmberButton>
                          <GlassButton
                            onClick={() => void replyToTicket(tk.id, '', 'closed')}
                            className="min-h-[30px] px-2.5 py-1 text-[11px]"
                          >
                            بستن
                          </GlassButton>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </GlassCard>

            <GlassCard className="space-y-3.5">
              <h3 className="text-sm font-extrabold text-[var(--text-primary)] inline-flex items-center gap-2">
                <Bug className="w-4 h-4 text-[var(--accent-ink)]" />
                گزارش‌های چتی (<Bdi>!باگ</Bdi>)
              </h3>
              <div className="space-y-2.5">
                {bugReports.map((b) => (
                  <div key={b.id} className="glass-panel rounded-2xl p-3 space-y-2 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold">
                        <Bdi>{b.channel}</Bdi> · توسط <Bdi>{b.reporter}</Bdi>
                      </span>
                      {b.status === 'new' ? (
                        <GlassButton
                          onClick={() => void markBugReviewed(b.id)}
                          className="min-h-[28px] px-2.5 py-0.5 text-[10px]"
                        >
                          علامت بررسی‌شده
                        </GlassButton>
                      ) : (
                        <span className="text-[10px] text-emerald-400 font-semibold inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          بررسی‌شده
                        </span>
                      )}
                    </div>
                    <div className="text-[var(--text-primary)]">{b.message}</div>
                    <div className="text-[11px] text-[var(--text-muted)] bg-[var(--bg-elevated)] rounded-lg px-2.5 py-1.5">
                      {b.chatContext}
                    </div>
                  </div>
                ))}
              </div>
            </GlassCard>
          </div>
        )}

        {/* TAB 5: Persian Streamers Directory (NO Twitch stats) */}
        {activeTab === 'directory' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <GlassCard className="lg:col-span-4 space-y-3.5">
              <h3 className="text-sm font-extrabold text-[var(--text-primary)] inline-flex items-center gap-2">
                <Plus className="w-4 h-4 text-[var(--accent-ink)]" />
                افزودن به دایرکتوری فارسی
              </h3>
              <p className="text-[11px] text-[var(--text-muted)] leading-5">
                برای کانال‌های <Bdi>Twitch</Bdi> عمداً هیچ آمار یا عدد فالوور/بیننده‌ای ذخیره و نمایش داده نمی‌شود.
              </p>
              <form onSubmit={handleAddDirectory} className="space-y-2.5">
                <input
                  type="text"
                  value={dirName}
                  onChange={(e) => setDirName(e.target.value)}
                  placeholder="نام نمایشی استریمر"
                  className="glass-input w-full rounded-xl px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  value={dirHandle}
                  onChange={(e) => setDirHandle(e.target.value)}
                  placeholder="آیدی کانال (مثلاً streamer_fa)"
                  dir="ltr"
                  className="glass-input w-full rounded-xl px-3 py-2 text-xs text-left"
                />
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={dirPlatform}
                    onChange={(e) => setDirPlatform(e.target.value as DirectoryStreamer['platform'])}
                    className="glass-input rounded-xl px-3 py-2 text-xs"
                  >
                    <option value="kick">Kick</option>
                    <option value="twitch">Twitch (بدون آمار)</option>
                  </select>
                  <input
                    type="text"
                    value={dirCategory}
                    onChange={(e) => setDirCategory(e.target.value)}
                    placeholder="دسته‌بندی"
                    className="glass-input rounded-xl px-3 py-2 text-xs"
                  />
                </div>
                <label className="flex items-center justify-between text-xs glass-panel rounded-xl px-3 py-2">
                  <span>اکنون در حال پخش؟</span>
                  <SwitchToggle
                    checked={dirIsLive}
                    onChange={() => setDirIsLive((v) => !v)}
                    label="وضعیت آنلاین استریمر دایرکتوری"
                  />
                </label>
                <AmberButton type="submit" className="w-full text-xs">
                  <Plus className="w-3.5 h-3.5" />
                  ثبت در دایرکتوری
                </AmberButton>
              </form>
            </GlassCard>

            <GlassCard className="lg:col-span-8 space-y-3.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <h3 className="text-sm font-extrabold text-[var(--text-primary)] inline-flex items-center gap-2">
                  <Globe className="w-4 h-4 text-[var(--accent-ink)]" />
                  فهرست استریمرهای فارسی (<Bdi>Kick</Bdi> و <Bdi>Twitch</Bdi>)
                </h3>
                <input
                  type="text"
                  value={dirQuery}
                  onChange={(e) => setDirQuery(e.target.value)}
                  placeholder="جست‌وجو در دایرکتوری..."
                  className="glass-input rounded-xl px-3 py-1.5 text-xs sm:w-52"
                />
              </div>

              <div className="space-y-2">
                {filteredDirectory.map((d) => (
                  <div
                    key={d.id}
                    className="glass-panel rounded-xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-[var(--text-primary)]">{d.displayName}</span>
                        <Bdi className="text-[11px] text-[var(--text-muted)]">{d.handle}</Bdi>
                        {d.isLive && (
                          <span className="px-2 py-0.2 rounded-full bg-emerald-500/15 text-emerald-400 text-[10px] font-bold">
                            زنده
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                        دسته‌بندی: {d.category} · به‌روزرسانی: {d.updatedAt}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                          d.platform === 'kick'
                            ? 'bg-[var(--accent-soft)] text-[var(--accent-ink)]'
                            : 'bg-[#8B7CF6]/20 text-[#C4B5FD]'
                        }`}
                      >
                        {d.platform}
                      </span>
                      <button
                        type="button"
                        onClick={() => void removeDirectoryStreamer(d.id)}
                        className="p-1.5 rounded-lg hover:bg-rose-500/15 text-rose-400"
                        aria-label="حذف از دایرکتوری"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </GlassCard>
          </div>
        )}

        {/* TAB 6: Logs & Health */}
        {activeTab === 'logs' && (
          <GlassCard className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-extrabold text-[var(--text-primary)] inline-flex items-center gap-2">
                <FileText className="w-4 h-4 text-[var(--accent-ink)]" />
                لاگ رویدادهای سیستم و پایش سلامت
              </h3>
              <select
                value={logLevelFilter}
                onChange={(e) => setLogLevelFilter(e.target.value as 'all' | 'info' | 'warn' | 'error')}
                className="glass-input rounded-xl px-3 py-1.5 text-xs"
              >
                <option value="all">همه‌ی سطح‌ها</option>
                <option value="info">اطلاع (Info)</option>
                <option value="warn">هشدار (Warn)</option>
                <option value="error">خطا (Error)</option>
              </select>
            </div>

            <div className="space-y-2">
              {filteredLogs.map((log) => (
                <div
                  key={log.id}
                  className="glass-panel rounded-xl px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase shrink-0 ${
                        log.level === 'info'
                          ? 'bg-emerald-500/15 text-emerald-400'
                          : log.level === 'warn'
                          ? 'bg-[#F5B544]/20 text-[#F5B544]'
                          : 'bg-rose-500/20 text-rose-400'
                      }`}
                    >
                      {log.level}
                    </span>
                    <div className="min-w-0">
                      <div className="font-bold text-[var(--text-primary)]">{log.service}</div>
                      <p className="text-[var(--text-secondary)] leading-5">{log.message}</p>
                    </div>
                  </div>
                  <span className="text-[11px] text-[var(--text-muted)] shrink-0">
                    {log.timestamp}
                  </span>
                </div>
              ))}
            </div>
          </GlassCard>
        )}

        {/* TAB 7: PATOGHbot Central Account Connection (Admin-Only) */}
        {activeTab === 'bot' && (
          <GlassCard className="space-y-4 max-w-2xl">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-extrabold text-[var(--text-primary)] inline-flex items-center gap-2">
                  <Bot className="w-4 h-4 text-[var(--accent-ink)]" />
                  اتصال اکانت مرکزی ربات (<Bdi>PATOGHbot</Bdi>)
                </h3>
                <p className="text-xs text-[var(--text-secondary)] mt-1">
                  این بخش فقط در پورتال محرمانه‌ی ادمین در دسترس است و نشست اصلی <Bdi>PATOGHbot</Bdi> با رله‌ی کیک را کنترل می‌کند.
                </p>
              </div>
            </div>

            <div className="glass-panel rounded-2xl p-4 flex items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="text-sm font-bold text-[var(--text-primary)]">
                  وضعیت رله‌ی اکانت <Bdi>PATOGHbot</Bdi>
                </div>
                <div className="text-xs text-[var(--text-secondary)]">
                  {adminBotAccountConnected
                    ? 'اکانت ربات به درگاه Kick Chat Relay متصل و آماده‌ی پاسخ‌گویی است.'
                    : 'اتصال مرکزی ربات موقتاً متوقف شده است.'}
                </div>
              </div>
              <SwitchToggle
                checked={adminBotAccountConnected}
                onChange={() => void toggleAdminBotAccount()}
                label="وضعیت اتصال اکانت PATOGHbot"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="glass-panel rounded-xl p-3 space-y-1">
                <div className="text-[var(--text-muted)]">نام کاربری ربات در کیک</div>
                <Bdi mono className="font-extrabold text-[var(--accent-ink)] text-sm">
                  PATOGHbot
                </Bdi>
              </div>
              <div className="glass-panel rounded-xl p-3 space-y-1">
                <div className="text-[var(--text-muted)]">سرور رله (Relay Gateway)</div>
                <Bdi mono className="font-bold text-[var(--text-primary)]">
                  patoghbot-2.fly.dev
                </Bdi>
              </div>
            </div>
          </GlassCard>
        )}
      </div>
    </div>
  );
}
