import { RaidReviews } from './StreamTools';
import {AdminHealth, ChannelOperations, DonationLedger, GlobalCommands, FeatureControls, OperationsLog} from './AdminOperations';
import { adminApi, requestAdmin } from '../api/admin';
import { SurfaceState } from '../components/ui/SurfaceState';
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
  Globe, Heart,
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
import type { AdminBroadcast } from '../types/patogh';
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
  | 'donations' | 'commands' | 'flags'
  | 'logs'
  | 'bot';

const ADMIN_TABS: Array<{
  id: AdminTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'overview', label: 'نمای کلی', icon: Activity },
  { id: 'streamers', label: 'استریمرها و پلن', icon: Users },
  { id: 'donations', label: 'حمایت‌ها', icon: Heart },
  { id: 'commands', label: 'دستورها', icon: FileText },
  { id: 'flags', label: 'تنظیمات سراسری', icon: Activity },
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
    impersonateStreamer,
    adminBroadcast,
    publishAdminBroadcast,
    deactivateAdminBroadcast,
    tickets,
    replyToTicket,
    bugReports,
    markBugReviewed,
    directoryStreamers,
    adminSessionToken, showToast,
    adminBotAccountConnected,
    toggleAdminBotAccount,
    serviceStatus,
    refreshServiceStatus,
  } = usePatogh();

  const [keyInput, setKeyInput] = useState('');
  const [totpInput, setTotpInput] = useState('');
  const [totpSetup, setTotpSetup] = useState<any>(null);
  const [totpMsg, setTotpMsg] = useState('');
  const [showKey, setShowKey] = useState(false);

  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [version,refresh]=useState(0);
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
  const [dirHandle, setDirHandle] = useState('');

  const [matches,setMatches]=useState<typeof directoryStreamers>();
  const [dirError,dirFail]=useState('');
  const [checking,setChecking]=useState(false);
  const [approvals,setApprovals]=useState<any>(null);
  const loadApprovals=async()=>{
    const res=await requestAdmin<any>('/admin/api/directory/approvals',{},adminSessionToken);
    if(res.ok && res.data) setApprovals(res.data);
  };
  useEffect(()=>{ if(adminAuthenticated && activeTab==='directory') void loadApprovals(); },[adminAuthenticated,activeTab,version]);
  useEffect(()=>{
    if (!adminAuthenticated || activeTab!=='directory') return;
    let active=true;
    setMatches(undefined);
    if (!dirQuery.trim())return;
    const timer=setTimeout(async()=>{
      const res=await adminApi.listDirectory(adminSessionToken,dirQuery.trim());
      if (!active)return;
      if (res.ok && res.data) {setMatches(res.data);dirFail('')}
      else dirFail(res.error || 'جست‌وجو انجام نشد.');
    },220);
    return ()=>{active=false;clearTimeout(timer)};
  },[dirQuery,adminSessionToken,activeTab,adminAuthenticated,version]);
  async function addChannel(){
    const handle=dirHandle.trim().toLowerCase().replace(/^@/,'');
    if(checking || !handle)return;
    setChecking(true);dirFail('');
    try{
      const res=await adminApi.addDirectoryStreamer({handle},adminSessionToken);
      if(!res.ok || res.data?.item?.slug!==handle)return dirFail(res.error || 'کانال تأیید نشد.');
      const read=await adminApi.listDirectory(adminSessionToken,handle);
      if (!read.data?.some(d=>d.handle===handle))return dirFail('ثبت کانال در بازخوانی تأیید نشد.');
      setDirHandle('');setDirQuery(handle);setMatches(read.data);
      await refreshAdminData();
    }finally{setChecking(false)}
  }

  useEffect(() => {
    void refreshAdminAuthStatus();
  }, [refreshAdminAuthStatus]);

  useEffect(() => {
    if (adminAuthenticated) {
      void refreshAdminData();
    }
  }, [adminAuthenticated, refreshAdminData]);

  const filteredTickets = useMemo(
    () => tickets.filter((t) => (ticketFilter === 'all' ? true : t.status === ticketFilter)),
    [ticketFilter, tickets]
  );

  const filteredDirectory = dirQuery.trim() ? matches || [] : directoryStreamers;

  const changeBadge = async (slug:string,enabled:boolean) => {
    const res = await requestAdmin('/admin/api/directory/badge',{method:'POST',body:JSON.stringify({slug,enabled})},adminSessionToken);
    if(!res.ok) return showToast(res.error || 'نشان تغییر نکرد.','error');
    await refreshAdminData();
    refresh(v=>v+1);
  };

  const handleKeySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!keyInput.trim()) return;
    const isUnclaimed = adminAuthStatus?.mode === 'unclaimed';
    const ok = isUnclaimed ? await claimAdminKey(keyInput) : await verifyAdminKey(keyInput, totpInput);
    if (ok) {
      setKeyInput('');
    }
  };

  // SECRET KEY GATE (when not authenticated)
  if (!adminAuthenticated) {
    const isUnclaimed = adminAuthStatus?.mode === 'unclaimed';
    return (
      <div className="studio-gate min-h-screen flex items-center justify-center p-4">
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
                : 'کلید مدیریت را برای ورود وارد کنید.'}
            </p>
          </div>

          <form onSubmit={handleKeySubmit} className="space-y-3.5">
            <div className="relative">
              <input
                type={showKey ? 'text' : 'password'}
                dir="ltr"
                value={keyInput}
                onChange={(e) => setKeyInput(e.target.value)}
                placeholder={isUnclaimed ? 'کلید جدید، حداقل ۶ نویسه' : 'کلید مدیریت'}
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

            <input dir="ltr" value={totpInput} onChange={(e)=>setTotpInput(e.target.value)} placeholder="کد Google Authenticator یا بازیابی (اگر فعال است)" className="glass-input w-full rounded-xl px-4 py-3 text-sm text-left" autoComplete="one-time-code" />
            {adminAuthError && (
              <SurfaceState compact kind="error" title={adminAuthError}/>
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
    <div className="studio-admin min-h-screen px-4 sm:px-6 lg:px-8 py-5 pb-16">
      <div className="max-w-7xl mx-auto space-y-5">
        {/* Standalone Admin Command Bar */}
        <GlassCard className="admin-head p-4 sm:p-5 border-[var(--accent-border)]">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="w-9 h-9 rounded-2xl bg-[var(--accent-soft)] border border-[var(--accent-border)] flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-5 h-5 text-[var(--accent-ink)]" />
                </span>
                <h1 className="text-base sm:text-xl font-black text-[var(--text-primary)]">
                  مدیریت پاتوق‌بات
                </h1>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold inline-flex items-center gap-1.5 ${
                    adminDataSource === 'live'
                      ? 'bg-[var(--success-soft)] border border-[var(--success-border)] text-[var(--success)]'
                      : 'bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[var(--accent-ink)]'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      adminDataSource === 'live' ? 'bg-[var(--success)]' : 'bg-[#F5B544]'
                    }`}
                  />
                  {adminDataSource === 'live' ? 'متصل به سرور ادمین' : 'سرور ادمین پاسخ نداد'}
                </span>
              </div>
              <p className="text-xs text-[var(--text-secondary)]">
                وضعیت کانال‌ها، سرویس‌ها و درخواست‌های پشتیبانی
              </p>
              {adminError && (
                <SurfaceState compact kind="error" title={adminError}/>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {/* Yalda Seasonal Theme Toggle */}
              <div className="glass-panel rounded-2xl px-3.5 py-2 flex items-center gap-3 border border-[var(--danger-border)]">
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
                  refresh(v=>v+1);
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
                className="text-xs text-[var(--danger)]"
              >
                <LogOut className="w-3.5 h-3.5" />
                قفل و خروج
              </GlassButton>
            </div>
          </div>

          {/* Sub-navigation Tabs */}
          <div className="admin-sections overflow-x-auto mt-4 pt-3 border-t border-[var(--border-subtle)] flex gap-1.5">
            {ADMIN_TABS.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  aria-current={active ? 'page' : undefined}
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
                    <span className="px-1.5 py-0.2 rounded-full bg-[var(--danger-soft)] text-[var(--danger)] text-[10px]">
                      {formatFaNumber((adminOverview.openTickets || 0) + (adminOverview.newBugs || 0))}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </GlassCard>

        {adminLoading && <SurfaceState compact kind="loading" title="در حال دریافت گزارش مدیریت…"/>}
        {activeTab === 'overview' && (
          <div className="space-y-5">
            <AdminHealth key={version}/>
            <div className="studio-metrics grid grid-cols-2 lg:grid-cols-5 gap-3.5">
              <GlassCard className="space-y-1.5">
                <div className="text-xs text-[var(--text-muted)] flex items-center justify-between">
                  <span>حساب‌های ثبت‌شده</span>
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
                  <Radio className="w-4 h-4 text-[var(--success)]" />
                </div>
                <div className="text-2xl font-black text-[var(--success)] tabular-nums">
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
                  <span>پیام چت امروز</span>
                  <Sparkles className="w-4 h-4 text-[var(--accent-ink)]" />
                </div>
                <div className="text-xl sm:text-2xl font-black text-[var(--accent-ink)] tabular-nums">
                  {adminOverview.messagesToday !== null
                    ? formatFaNumber(adminOverview.messagesToday)
                    : 'در دسترس نیست'}
                </div>
                <div className="text-[11px] text-[var(--text-secondary)]">
                  پیام ربات{' '}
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
                    ? `${formatFaNumber(adminOverview.donationsTodayCount)} حمایت امروز`
                    : 'بدون داده'}
                </div>
              </GlassCard>

              <GlassCard className="space-y-1.5">
                <div className="text-xs text-[var(--text-muted)] flex items-center justify-between">
                  <span>پشتیبانی و باگ باز</span>
                  <Bug className="w-4 h-4 text-[var(--danger)]" />
                </div>
                <div className="text-2xl font-black text-[var(--danger)] tabular-nums">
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
                              ? 'bg-[var(--success-soft)] text-[var(--success)]'
                              : srv.status === 'degraded'
                              ? 'bg-[#F5B544]/20 text-[#F5B544]'
                              : 'bg-[var(--danger-soft)] text-[var(--danger)]'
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
                            <span className="px-1.5 py-0.2 rounded-full bg-[var(--accent-soft)] text-[var(--accent-ink)] text-[9px] font-bold">
                              بات
                            </span>
                          )}
                          {st.isLive && !st.isBot && (
                            <span className="px-1.5 py-0.2 rounded-full bg-[var(--success-soft)] text-[var(--success)] text-[9px] font-bold">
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

        {activeTab === 'streamers' && <ChannelOperations key={version}/>}
        {activeTab === 'donations' && <DonationLedger key={version}/>}
        {activeTab === 'commands' && <GlobalCommands key={version}/>}
        {activeTab === 'flags' && (<><GlassCard className="p-5 space-y-3"><h3 className="font-black">ورود دومرحله‌ای Google Authenticator</h3><p className="text-xs">اول راه‌اندازی را بزن، کلید را در Authenticator وارد کن، بعد کد ۶رقمی را اینجا تأیید کن. کدهای بازیابی را امن نگه دار.</p><div className="flex gap-2"><AmberButton onClick={async()=>{const r=await requestAdmin<any>('/admin/api/totp/setup',{method:'POST',body:'{}'});setTotpSetup(r.data);setTotpMsg(r.ok?'کلید ساخته شد':'خطا');}}>شروع راه‌اندازی</AmberButton><input dir="ltr" value={totpInput} onChange={e=>setTotpInput(e.target.value)} placeholder="کد ۶رقمی" className="glass-input rounded-xl px-3 py-2 text-sm"/><AmberButton onClick={async()=>{const r=await requestAdmin<any>('/admin/api/totp/enable',{method:'POST',body:JSON.stringify({totp_code:totpInput})});setTotpMsg(r.ok?'فعال شد. کدهای بازیابی: '+(r.data.recovery_codes||[]).join(' ، '):(r.error||'خطا'));}}>فعال‌سازی</AmberButton></div>{totpSetup?.secret&&<p dir="ltr" className="text-xs break-all select-all">{totpSetup.secret}</p>}{totpMsg&&<p className="text-xs break-all">{totpMsg}</p>}</GlassCard><FeatureControls key={version}/></>)}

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
                    className="min-h-[30px] px-3 py-1 text-[11px] text-[var(--danger)]"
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
                            ? 'bg-[var(--danger-soft)] text-[var(--danger)]'
                            : tk.status === 'answered'
                            ? 'bg-[var(--success-soft)] text-[var(--success)]'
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
                        <span className="text-[10px] text-[var(--success)] font-semibold inline-flex items-center gap-1">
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

        {/* TAB 5: Persian Streamers Directory (verified only) */}
        {activeTab === 'directory' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <GlassCard className="lg:col-span-4 space-y-3.5">
              <h3 className="text-sm font-extrabold text-[var(--text-primary)] inline-flex items-center gap-2">
                <Plus className="w-4 h-4 text-[var(--accent-ink)]" />
                افزودن استریمر
              </h3>
              <p className="text-xs leading-6">پس از تأیید کانال در کیک، نشان بنفش استریمر مهمان در کانال‌های دیگر خودکار ظاهر می‌شود. تیک طلایی اختیاری است.</p>
              <form className="space-y-3" onSubmit={e=>{e.preventDefault();void addChannel()}}>
                <input className="glass-input w-full rounded-xl p-2" dir="ltr" placeholder="شناسهٔ کانال کیک" required disabled={checking}
                  value={dirHandle} onChange={e=>setDirHandle(e.target.value)}/>
                <AmberButton disabled={checking || !dirHandle.trim()} type="submit">بررسی و افزودن</AmberButton>
              </form>
              <div className="glass-panel rounded-2xl p-3 space-y-2 text-xs leading-6" aria-label="بررسی تأیید استریمرها">
                <div className="flex items-center justify-between gap-2">
                  <strong>بررسی تأیید استریمرها</strong>
                  <GlassButton onClick={()=>void loadApprovals()}>بررسی دوباره</GlassButton>
                </div>
                {!approvals ? <p>در حال بررسی…</p> : <>
                  <p>تأییدشده: {Number(approvals.verified||0).toLocaleString('fa-IR')} · در انتظار بررسی: {Number(approvals.pending_unknown||0).toLocaleString('fa-IR')} · تیک طلایی: {Number(approvals.manual_badges||0).toLocaleString('fa-IR')} · زنده الان: {Number(approvals.live_now||0).toLocaleString('fa-IR')}</p>
                  {approvals.ok
                    ? <p className="text-emerald-400">ناسازگاری در تأییدها پیدا نشد.</p>
                    : <p className="text-red-400">{approvals.issues?.length?.toLocaleString('fa-IR')} ناسازگاری: {approvals.issues?.map((i:any)=>i.slug).join('، ')}</p>}
                </>}
              </div>
              {checking && <SurfaceState compact kind="loading" title="در حال بررسی کانال…"/>}
              {dirError && <SurfaceState compact kind="error" title={dirError}/>}
              <RaidReviews/>
            </GlassCard>

            <GlassCard className="lg:col-span-8 space-y-3.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <h3 className="text-sm font-extrabold text-[var(--text-primary)] inline-flex items-center gap-2">
                  <Globe className="w-4 h-4 text-[var(--accent-ink)]" />
                  فهرست استریمرهای فارسی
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
                {dirQuery.trim() && !matches && !dirError && <SurfaceState kind="loading" compact title="جست‌وجوی کانال…"/>}
                {matches?.length===0 && <SurfaceState title="کانالی پیدا نشد."/>}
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
                          <span className="px-2 py-0.2 rounded-full bg-[var(--success-soft)] text-[var(--success)] text-[10px] font-bold">
                            زنده
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                        به‌روزرسانی: {d.updatedAt}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <GlassButton onClick={()=>void changeBadge(d.id,!d.manualBadge)}>{d.manualBadge?'برداشتن تیک طلایی':'افزودن تیک طلایی'}</GlassButton>
                    </div>
                  </div>
                ))}
              </div>
            </GlassCard>
          </div>
        )}

        {activeTab === 'logs' && <OperationsLog key={version}/>}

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
                  این بخش فقط در پورتال محرمانه‌ی ادمین در دسترس است و نشست اصلی <Bdi>PATOGHbot</Bdi> با درگاه چت را کنترل می‌کند.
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
                    ? 'اکانت ربات به درگاه چت متصل و آماده‌ی پاسخ‌گویی است.'
                    : 'هنوز وصل نیست؛ بدون اتصال PATOGHbot دستورها کار نمی‌کنند. دکمه را بزن و با خود حساب PATOGHbot وارد شو.'}
                </div>
              </div>
              <GlassButton onClick={() => void toggleAdminBotAccount()}>
                {adminBotAccountConnected ? 'اتصال دوباره با حساب PATOGHbot' : 'اتصال با حساب PATOGHbot'}
              </GlassButton>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="glass-panel rounded-xl p-3 space-y-1">
                <div className="text-[var(--text-muted)]">نام کاربری ربات در سرویس پخش</div>
                <Bdi mono className="font-extrabold text-[var(--accent-ink)] text-sm">
                  PATOGHbot
                </Bdi>
              </div>
              <div className="glass-panel rounded-xl p-3 space-y-1">
                <div className="text-[var(--text-muted)]">سرور رله (Relay Gateway)</div>
                <Bdi mono className="font-bold text-[var(--text-primary)]">
                  {typeof window !== 'undefined' ? window.location.host : 'patoghbot.ir'}
                </Bdi>
              </div>
            </div>
          </GlassCard>
        )}
      </div>
    </div>
  );
}
