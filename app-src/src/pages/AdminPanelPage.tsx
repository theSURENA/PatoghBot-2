import { AdminDeployment } from './AdminDeployment';
import AdminAnnouncementComposer from './AdminAnnouncementComposer';
import {AdminSecondFactor} from './AdminSecondFactor';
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
  ChevronLeft,
  GitBranch,
  Rocket,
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
import { AmberButton, GlassButton, GlassCard, StatusBadge } from '../components/ui/GlassPrimitives';
import { SwitchToggle } from '../components/ui/SwitchToggle';

type AdminTab =
  | 'overview' | 'deployment'
  | 'streamers'
  | 'broadcast'
  | 'support'
  | 'directory'
  | 'donations' | 'commands' | 'flags'
  | 'logs'
  | 'bot';

const ADMIN_GROUPS: Array<{ label: string; items: Array<{ id: AdminTab; label: string; icon: React.ComponentType<{ className?: string }> }> }> = [
  { label: 'مرکز فرمان', items: [
    { id: 'overview', label: 'نمای کلی', icon: Activity },
    { id: 'deployment', label: 'انتشار و نسخه', icon: Rocket },
  ] },
  { label: 'کانال‌ها و جامعه', items: [
    { id: 'streamers', label: 'استریمرها و پلن', icon: Users },
    { id: 'directory', label: 'دایرکتوری فارسی', icon: Globe },
    { id: 'donations', label: 'حمایت‌ها', icon: Heart },
  ] },
  { label: 'ارتباطات و ربات', items: [
    { id: 'broadcast', label: 'اعلان سراسری', icon: Megaphone },
    { id: 'support', label: 'پشتیبانی و باگ', icon: Headphones },
    { id: 'commands', label: 'دستورها', icon: FileText },
    { id: 'bot', label: 'اکانت بات', icon: Bot },
  ] },
  { label: 'زیرساخت و تنظیمات', items: [
    { id: 'flags', label: 'تنظیمات سراسری', icon: ShieldCheck },
    { id: 'logs', label: 'لاگ و سلامت', icon: Server },
  ] },
];
const ADMIN_TABS = ADMIN_GROUPS.flatMap(group => group.items);

const guide:Record<AdminTab,string>={
 overview:'وضعیت سرویس‌ها، فعالیت کانال‌ها و موارد نیازمند رسیدگی',
 deployment:'مقایسهٔ نسخهٔ اجراشده، شاخهٔ main و مسیر امن انتشار روی سرور',
 streamers:'مدیریت اشتراک، دسترسی ربات و وضعیت اتصال هر کانال',
 donations:'بررسی مبالغ و تعداد پرداخت‌ها به تفکیک کانال و سرویس',
 commands:'تعریف پاسخ‌ها و سطح دسترسی دستورهای مشترک کانال‌ها',
 flags:'امنیت ورود و دسترسی به قابلیت‌ها در سراسر پاتوق',
 broadcast:'تنظیم متن و بررسی پیش‌نمایش قبل از انتشار برای همه',
 support:'پیگیری مکالمه‌های پشتیبانی و گزارش‌های خطا',
 directory:'تأیید هویت کانال‌ها و مدیریت فهرست استریمرهای فارسی',
 logs:'بررسی رویدادهای سرور و تاریخچهٔ تغییرات مدیران',
 bot:'وضعیت هویت ربات مرکزی و دسترسی ارسال پیام'
};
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
  const [showKey, setShowKey] = useState(false);
  const [loginMethod,setLoginMethod]=useState<'password'|'authenticator'|'enroll'>('password');

  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  useEffect(()=>{window.scrollTo({top:0,behavior:'instant'})},[activeTab]);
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
  const [savingTicket,setSavingTicket]=useState('');
  async function submitTicket(id:string,close=false) {
    const text=ticketReplies[id]||'';
    if(savingTicket||(!close&&!text.trim()))return;
    if(close&&!window.confirm('این تیکت بدون ارسال پاسخ بسته شود؟'))return;
    setSavingTicket(id);
    try {
      if(await replyToTicket(id,close?'':text,close?'closed':'answered')){
        setTicketReplies(prev=>({...prev,[id]:''}));
      }
    } finally { setSavingTicket(''); }
  }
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
      void refreshServiceStatus();
    }
  }, [adminAuthenticated, refreshAdminData, refreshServiceStatus]);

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
    const needKey=loginMethod!=='authenticator';
    const needCode=loginMethod!=='password';
    if ((needKey&&!keyInput.trim()) || (needCode&&!totpInput.trim())) return;
    const isUnclaimed = adminAuthStatus?.mode === 'unclaimed';
    const ok = isUnclaimed ? await claimAdminKey(keyInput) : await verifyAdminKey(needKey?keyInput:'',needCode?totpInput:'');
    if (ok) {
      setKeyInput('');
      setTotpInput('');
      setShowKey(false);
      setLoginMethod('password');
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
                : 'روش ورود را انتخاب کنید. روی دستگاه مورد اعتماد، رمز یا کد Authenticator کافی است.'}
            </p>
          </div>

          {!isUnclaimed && <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="روش ورود">
            {([
              ['password','رمز مدیریت'],
              ['authenticator','Authenticator'],
              ['enroll','تأیید دستگاه'],
            ] as const).map(([method,label])=><button key={method} type="button"
              aria-pressed={loginMethod===method} className={loginMethod===method?'amber-cta rounded-xl px-2 py-2 text-xs':'glass-btn rounded-xl px-2 py-2 text-xs'}
              onClick={()=>{setLoginMethod(method);setKeyInput('');setTotpInput('');setShowKey(false);}}>{label}</button>)}
          </div>}
          {loginMethod==='enroll'&&!isUnclaimed&&<p className="text-xs text-[var(--text-secondary)] leading-6">فقط روی دستگاه شخصی، یک‌بار رمز و کد را وارد کنید تا برای ۳۰ روز مورد اعتماد باشد.</p>}
          {loginMethod==='authenticator'&&!isUnclaimed&&<p className="text-xs text-[var(--text-secondary)] leading-6">ورود با کد فقط روی دستگاهی که قبلاً تأیید کرده‌اید ممکن است.</p>}
          <form onSubmit={handleKeySubmit} className="space-y-3.5">
            {(isUnclaimed || loginMethod!=='authenticator') && <div className="relative">
              <input
                type={showKey ? 'text' : 'password'}
                dir="ltr"
                value={keyInput}
                onChange={(e) => setKeyInput(e.target.value)}
                placeholder={isUnclaimed ? 'کلید جدید، حداقل ۶ نویسه' : 'کلید مدیریت'}
                className="glass-input w-full rounded-xl pl-10 pr-4 py-3 text-sm text-left"
                autoComplete="current-password"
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
            </div>}

            {!isUnclaimed && loginMethod!=='password' && <input dir="ltr" aria-label="کد Authenticator" value={totpInput} onChange={(e)=>setTotpInput(e.target.value.replace(/[۰-۹٠-٩]/g,d=>String(d.charCodeAt(0)%16)))} placeholder={loginMethod==='enroll'?'کد Authenticator یا بازیابی':'کد شش‌رقمی Authenticator'} className="glass-input w-full rounded-xl px-4 py-3 text-sm text-left" autoComplete="one-time-code" inputMode={loginMethod==='authenticator'?'numeric':undefined} maxLength={loginMethod==='authenticator'?6:12} />}
            {adminAuthError && (
              <SurfaceState compact kind="error" title={adminAuthError}/>
            )}

            <AmberButton type="submit" aria-busy={adminAuthBusy} disabled={adminAuthBusy} className="w-full">
              {!adminAuthBusy && <ShieldCheck className="w-4 h-4" />}
              {adminAuthBusy
                ? 'در حال بررسی...'
                : isUnclaimed
                ? 'ثبت کلید و ورود به پنل ادمین'
                : 'تأیید و ورود'}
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

  const pending = (adminOverview.openTickets ?? 0) + (adminOverview.newBugs ?? 0);
  // DEDICATED STANDALONE ADMIN PORTAL (Completely separate from streamer dashboard)
  return (
    <div className="studio-admin min-h-screen px-4 sm:px-6 lg:px-8 py-5 pb-16">
      <div className="admin-grid">
       <aside className="admin-rail">
        <div className="admin-brand"><PatoghLogo size="sm"/><span className="admin-security-tag"><ShieldCheck size={14}/> مدیریت</span></div>
        <div className="admin-rail-caption"><h2>اتاق مدیریت</h2><p>کنترل و نظارت بر پاتوق</p></div>
        <div className="pb-admin-nav">
          <label>بخش مدیریت
            <select value={activeTab} onChange={e=>setActiveTab(e.target.value as AdminTab)}>
              {ADMIN_GROUPS.map(group => <optgroup key={group.label} label={group.label}>
                {group.items.map(t => <option key={t.id} value={t.id}>{t.label}{t.id==='support' && pending>0 ? ' · '+formatFaNumber(pending) : ''}</option>)}
              </optgroup>)}
            </select>
          </label>
          <div className="admin-nav-groups" role="tablist" aria-label="بخش‌های مدیریت" aria-orientation="vertical">
            {ADMIN_GROUPS.map(group => <div className="admin-nav-group" key={group.label} role="presentation">
              <span className="admin-nav-label" role="presentation">{group.label}</span>
              {group.items.map(t => <button type="button" role="tab" key={t.id} aria-label={t.label} aria-selected={activeTab===t.id} tabIndex={activeTab===t.id?0:-1}
                  onClick={()=>setActiveTab(t.id)} onKeyDown={e=>{
                    const all=Array.from(e.currentTarget.closest('[role=tablist]')!.querySelectorAll<HTMLButtonElement>('[role=tab]'));
                    const i=all.indexOf(e.currentTarget);
                    const next=e.key==='Home'?0:e.key==='End'?all.length-1:e.key==='ArrowDown'||e.key==='ArrowLeft'?i+1:e.key==='ArrowUp'||e.key==='ArrowRight'?i-1:null;
                    if(next===null)return; e.preventDefault(); const tab=all[(next+all.length)%all.length];tab.focus();tab.click();
                  }}>
                <t.icon className="admin-nav-icon"/><span>{t.label}</span>
                {t.id==='support' && pending>0 && <span className="admin-nav-count" title="تیکت و باگ باز">{formatFaNumber(pending)}</span>}
                {activeTab===t.id && <span className="admin-nav-mark" aria-hidden="true"/>}
              </button>)}
            </div>)}
          </div>
        </div>
        <div className="admin-rail-foot"><span className="admin-rail-foot-icon"><Lock size={16}/></span><div><strong>نشست مدیریت</strong><p>دسترسی محدود به مدیر</p></div></div>
       </aside>
       <main className="admin-pane space-y-5" data-tool={activeTab}>
        <header className="admin-head">
          <span className="admin-symbol" aria-hidden="true">{ADMIN_TABS.map(t=>t.id===activeTab?<t.icon key={t.id} className="size-6"/>:null)}</span>
          <div className="admin-head-copy">
           <div className="admin-breadcrumb"><span>مرکز مدیریت</span><ChevronLeft size={14}/><span>{ADMIN_GROUPS.find(g=>g.items.some(t=>t.id===activeTab))?.label}</span></div>
           <h1>{ADMIN_TABS.find(t=>t.id===activeTab)?.label}</h1>
           <p>{guide[activeTab]}</p>
           <div role="status" className="admin-state" data-ready={!adminError&&adminDataSource==='live'}>
             {adminLoading?'در حال دریافت اطلاعات…':adminError?'دریافت ناقص':adminDataSource==='live'?'متصل به سرور':'در انتظار اتصال'}
             {adminOverview.checkedAt!=='—'&&<span> · {adminOverview.checkedAt}</span>}
           </div>
          </div>
          <div className="admin-actions">
              <GlassButton disabled={adminLoading}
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
        </header>
        {adminError && <SurfaceState compact kind="error" title={adminError}/>}
        {adminLoading && <SurfaceState compact kind="loading" title="در حال دریافت گزارش مدیریت…"/>}
        {activeTab === 'overview' && (
          <div className="space-y-5">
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
                  حساب ربات · {adminError || adminDataSource!=='live'?'نامشخص':adminBotAccountConnected ? 'متصل به Relay' : 'قطع‌شده'}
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
                <div className={pending?"text-2xl font-black text-[var(--danger)] tabular-nums":"text-2xl font-black tabular-nums"}>
                  {adminOverview.openTickets==null||adminOverview.newBugs==null?'—':formatFaNumber(pending)}
                </div>
                <div className="text-[11px] text-[var(--text-secondary)]">
                  {adminOverview.openTickets==null?'—':formatFaNumber(adminOverview.openTickets)} تیکت ·{' '}
                  {adminOverview.newBugs==null?'—':formatFaNumber(adminOverview.newBugs)} باگ جدید
                </div>
                <button className="pb-admin-jump" onClick={()=>setActiveTab('support')}>رسیدگی به درخواست‌ها ←</button>
              </GlassCard>
            </div>

            <div className="admin-release-launch">
              <span className="admin-release-launch-icon"><Rocket size={23}/></span>
              <div><h2>نسخهٔ سایت و انتشار تغییرات</h2><p>آخرین تغییرات main، نسخهٔ داشبورد روی سرور و مسیر امن انتشار</p></div>
              <AmberButton onClick={()=>setActiveTab('deployment')}><GitBranch size={16}/> بررسی انتشار <ChevronLeft size={15}/></AmberButton>
            </div>
            <AdminHealth key={version} openLogs={()=>setActiveTab('logs')}/>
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
                  {!serviceStatus.services.length&&<p className="pb-card-sub">گزارش سرویس‌ها در دسترس نیست.</p>}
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
                        <StatusBadge
                          tone={
                            srv.status === 'operational'
                              ? 'success'
                              : srv.status === 'degraded'
                              ? 'accent'
                              : 'danger'
                          }
                        >
                          {srv.status === 'operational'
                            ? 'سالم'
                            : srv.status === 'degraded'
                            ? 'نیاز به بررسی'
                            : 'آفلاین'}
                        </StatusBadge>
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
                    دسترسی سریع به کانال‌ها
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
                  {!adminStreamers.length&&!adminLoading&&<p className="pb-card-sub">{adminError?'فهرست کانال‌ها در دسترس نیست.':'هنوز کانالی ثبت نشده است.'}</p>}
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

        {activeTab === 'deployment' && <AdminDeployment key={version} openLogs={()=>setActiveTab('logs')}/>}
        {activeTab === 'streamers' && <ChannelOperations key={version}/>}
        {activeTab === 'donations' && <DonationLedger key={version}/>}
        {activeTab === 'commands' && <GlobalCommands key={version}/>}
        {activeTab === 'flags' && (<>
              <div className="glass-panel rounded-2xl px-3.5 py-2 flex items-center gap-3 justify-between">
                <div className="text-xs">
                  <div className="font-extrabold text-[var(--text-primary)] inline-flex items-center gap-1.5">

                    <span>تم شب یلدا</span>
                  </div>
                  <div className="text-[10px] text-[var(--text-muted)]">
                    {yaldaEnabled ? 'فعال در کل سایت' : 'غیرفعال'}
                  </div>
                </div>
                <SwitchToggle
                  checked={yaldaEnabled}
                  onChange={() => void toggleYaldaTheme()}
                  label="روشن و خاموش کردن تم یلدا"
                />
              </div>

              <AdminSecondFactor/>
              <FeatureControls key={version}/>
            </>)}
        {/* TAB 3: Global Broadcast */}
        {activeTab === 'broadcast' && (
          <>
          <AdminAnnouncementComposer/>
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
          </>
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
                {!filteredTickets.length&&!adminLoading&&!adminError&&<p className="pb-card-sub">تیکتی با این وضعیت وجود ندارد.</p>}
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
                          maxLength={2000} disabled={savingTicket===tk.id} aria-label="پاسخ به تیکت"
                          value={ticketReplies[tk.id] || ''}
                          onChange={(e) =>
                            setTicketReplies((prev) => ({ ...prev, [tk.id]: e.target.value }))
                          }
                          placeholder="پاسخ کوتاه به استریمر..."
                          className="glass-input flex-1 rounded-xl px-2.5 py-1.5 text-xs"
                        />
                        <div className="flex gap-1.5 shrink-0">
                          <AmberButton
                            disabled={!!savingTicket || !ticketReplies[tk.id]?.trim()}
                            onClick={() => void submitTicket(tk.id)}
                            className="min-h-[30px] px-3 py-1 text-[11px]"
                          >
                            ثبت پاسخ
                          </AmberButton>
                          <GlassButton
                            disabled={!!savingTicket} onClick={() => void submitTicket(tk.id,true)}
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
                {!bugReports.length&&!adminLoading&&!adminError&&<p className="pb-card-sub">گزارشی ثبت نشده است.</p>}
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
              <p className="text-xs leading-6">پس از تأیید کانال در Kick، نشان بنفش استریمر مهمان در کانال‌های دیگر خودکار ظاهر می‌شود. تیک طلایی اختیاری است.</p>
              <form className="space-y-3" onSubmit={e=>{e.preventDefault();void addChannel()}}>
                <input className="glass-input w-full rounded-xl p-2" dir="ltr" placeholder="شناسهٔ کانال Kick" required disabled={checking}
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
                    ? <p className="text-[var(--success)]">ناسازگاری در تأییدها پیدا نشد.</p>
                    : <p className="text-[var(--danger)]">{approvals.issues?.length?.toLocaleString('fa-IR')} ناسازگاری: {approvals.issues?.map((i:any)=>i.slug).join('، ')}</p>}
                </>}
              </div>
              {checking && <SurfaceState compact kind="loading" title="در حال بررسی کانال…"/>}
              {dirError && <SurfaceState compact kind="error" title={dirError}/>}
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
          <GlassCard className="bot-management space-y-4">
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
       </main>
      </div>
    </div>
  );
}
