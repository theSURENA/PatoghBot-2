import { SurfaceState } from '../components/ui/SurfaceState';
import React, { useMemo, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  BookOpen,
  Check,
  Code2,
  Crown,
  FileText,
  Plus,
  RefreshCw,
  Search,
  Shield,
  Sparkles,
  Trophy,
} from 'lucide-react';
import { patoghApi } from '../api/client';
import { usePatogh } from '../context/PatoghContext';
import { DEMO_COMMAND_TEMPLATES, DEMO_HELP_ARTICLES } from '../data/demoData';
import type { PublicTab } from '../types/patogh';
import { formatDurationMinutes, formatFaNumber } from '../utils/formatters';
import { Bdi } from '../components/ui/Bdi';
import { AmberButton, GlassButton, GlassCard } from '../components/ui/GlassPrimitives';
import { PublicChrome } from '../components/ui/PublicChrome';

import {Calendar} from './assistant/CalendarBoard';
import { PublicBlog } from './PublicBlog';
import './landing.css';
const PUBLIC_TABS: Array<{ id: PublicTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'pricing', label: 'تعرفه‌ها', icon: Crown },
  { id: 'calendar', label:'تقویم پخش',icon:Activity },
  { id: 'blog', label:'مرکز آموزش',icon:BookOpen },
  { id: 'guide', label: 'راهنما و قالب‌ها', icon: BookOpen },
  { id: 'docs', label: 'مستندات', icon: Code2 },
  { id: 'leaderboard', label: 'لیدربورد', icon: Trophy },
  { id: 'status', label: 'وضعیت سرویس', icon: Activity },
  { id: 'privacy', label: 'حریم خصوصی', icon: Shield },
  { id: 'terms', label: 'قوانین', icon: FileText },
];

// Isolate command punctuation from the surrounding Persian sentence.
function GuideText({text}:{text:string}) {
  return <>{text.split(/(\/mod PATOGHbot|\/start|!addcom|\$\(\w+\))/g).map((part,i)=>
    i%2 ? <bdi dir="ltr" key={i}>{part}</bdi> : part
  )}</>
}

function WatchBoard({channel}: {channel: string}) {
  const [rows, setRows] = useState<{username: string; minutes: number; points: number; streak: number}[]>([]);
  const [message, setMessage] = useState('در حال دریافت زمان تماشا…');
  React.useEffect(() => {
    let stopped = false;
    const refresh = async () => {
      const res = await patoghApi.getWatchLeaderboard(channel);
      if (stopped) return;
      if (!Array.isArray(res.data?.top)) return setMessage(res.error || 'جدول تماشا در دسترس نیست.');
      setRows(res.data.top);
      setMessage(res.data.top.length ? '' : 'هنوز زمان تماشایی ثبت نشده است.');
    };
    void refresh();
    const timer = setInterval(() => { if (!document.hidden) void refresh(); }, 60000);
    return () => { stopped = true; clearInterval(timer); };
  }, [channel]);
  return <GlassCard className="space-y-4">
    <h1 className="text-xl font-extrabold">برترین بینندگان <Bdi>{channel}</Bdi> بر اساس زمان حضور تخمینی</h1>
    <p className="text-xs">دقیقه‌های حضور با فعالیت چت هنگام پخش زنده تخمین زده می‌شوند. تماشای بی‌پیام قابل اندازه‌گیری نیست.</p>
    {message.startsWith('در حال') ? <SurfaceState compact kind="loading" title={message}/> : message && <p role="status">{message}</p>}
    <ol className="divide-y divide-[var(--border-subtle)]">
      {rows.map((row, i) => <li key={i} className="flex flex-wrap gap-3 py-3 text-sm">
        <span className="text-[var(--accent-ink)]">{formatFaNumber(i + 1)}</span>
        <Bdi>{row.username}</Bdi>
        <span className="ms-auto">{formatFaNumber(row.minutes)} دقیقه</span>
        <span>استریک {formatFaNumber(row.streak)} روز</span><strong>{formatFaNumber(row.points)} سکه</strong>
      </li>)}
    </ol>
  </GlassCard>;
}

export function PublicPages() {
  const channel = new URLSearchParams(typeof location === 'undefined' ? '' : location.search).get('channel');
  const {
    session, publicTab, connections, onboarding, boardUnavailable,
    setPublicTab,
    setPage,
    hasActiveSession,
    enterDemoMode,
    leaderboard,
    serviceStatus,
    refreshServiceStatus,
    addCustomCommand,
    showToast,
  } = usePatogh();

  React.useEffect(() => {
    if (publicTab !== 'status') return;
    void refreshServiceStatus();
    const timer = setInterval(() => { if (!document.hidden) void refreshServiceStatus(); }, 30000);
    return () => clearInterval(timer);
  }, [publicTab, refreshServiceStatus]);

  const [guideSearch, setGuideSearch] = useState('');
  const [refreshingStatus, setRefreshingStatus] = useState(false);

  const filteredArticles = useMemo(() => {
    const q = guideSearch.trim().toLowerCase();
    if (!q) return DEMO_HELP_ARTICLES;
    return DEMO_HELP_ARTICLES.filter(
      (a) =>
        a.title.toLowerCase().includes(q) ||
        a.summary.toLowerCase().includes(q) ||
        a.category.toLowerCase().includes(q) ||
        a.steps.some((s) => s.toLowerCase().includes(q))
    );
  }, [guideSearch]);

  const handleInstallTemplate = async (trigger: string, response: string) => {
    if (!hasActiveSession) return setPage('login');
    if (!session.isDemo && session.role === 'streamer' && (!connections.kickConnected || !onboarding.modVerified)) return setPage('dashboard');
    await addCustomCommand(trigger, response, 'everyone', 15);
  };

  const handleRefreshStatus = async () => {
    setRefreshingStatus(true);
    try { await refreshServiceStatus(); } finally { setRefreshingStatus(false); }
  };

  return (
    <PublicChrome>
      <div className="public-layout">
        <nav className="public-sections" aria-label="بخش‌های عمومی">
          {PUBLIC_TABS.map(({id,icon:Icon,label})=>(
            id==='calendar'||id==='blog' ? <a key={id} href={'/'+id} aria-current={publicTab===id?'page':undefined}><Icon className="size-[18px]"/>{label}</a>
            : <button key={id} onClick={()=>setPublicTab(id)} aria-current={publicTab===id?'page':undefined}>
              <Icon className="size-[18px]"/>{label}
            </button>
          ))}
        </nav>
        <select aria-label="بخش‌های عمومی" className="public-select" value={publicTab} onChange={(e)=>{const v=e.target.value as PublicTab;if(v==='calendar'||v==='blog') location.assign('/'+v);else setPublicTab(v)}}>
          {PUBLIC_TABS.map(({id,label})=><option key={id} value={id}>{label}</option>)}
        </select>
        <div className="public-sheet" key={publicTab}>
        {publicTab==='calendar'&&<Calendar/>}
        {publicTab==='blog'&&<PublicBlog/>}
        {/* PRICING (ONLY Free and Pro — Pro highlighted, price = به‌زودی) */}
        {publicTab === 'pricing' && (
          <div className="space-y-8">
            <div className="space-y-2 max-w-2xl">
              <h1 className="text-2xl sm:text-3xl font-black text-[var(--text-primary)]">
                تعرفه‌های پاتوق‌بات
              </h1>
              <p className="text-sm text-[var(--text-secondary)] leading-7">
                شروع کار با همه‌ی ابزارهای اصلی کاملاً رایگان است. اشتراک حرفه‌ای برای استریمرهایی طراحی شده که ظرفیت بیشتر و امکانات پیشرفته‌ی صحنه می‌خواهند.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Free Plan */}
              <GlassCard padding="p-6 sm:p-7" className="flex flex-col justify-between gap-6">
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-xl font-extrabold text-[var(--text-primary)]">رایگان</h2>
                    <span className="px-3 py-1 rounded-full bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-secondary)]">
                      پایه و همیشگی
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
                    مناسب برای شروع رایگان استریم
                  </p>
                  <ul className="space-y-2.5 text-xs sm:text-sm text-[var(--text-primary)] pt-2">
                    {[
                      'اتصال چت زنده و اتاق کنترل کامل',
                      'تمامی دستورات بومی (!دلار، !طلا، !هوا، !فال و ...)',
                      'ساخت تا ۱۵ دستور سفارشی و ۵ تایمر خودکار',
                      'قرعه‌کشی و نظرسنجی',
                      'اتصال دونوفا و نمایش هدف دونیت',
                      'داک OBS و ربات تلگرام',
                    ].map((feat) => (
                      <li key={feat} className="flex items-start gap-2">
                        <Check className="w-4 h-4 text-[var(--accent-ink)] shrink-0 mt-0.5" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <GlassButton
                  onClick={() => setPage(hasActiveSession ? 'dashboard' : 'login')}
                  className="w-full"
                >
                  {hasActiveSession ? 'بازگشت به داشبورد' : 'شروع رایگان'}
                </GlassButton>
              </GlassCard>

              {/* Pro Plan (Highlighted & Primary) */}
              <div className="glass-card p-5 sm:p-6 flex flex-col justify-between gap-5 border-[var(--accent-border)] shadow-[0_20px_50px_-24px_rgba(19,138,99,0.4)] relative overflow-hidden">
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-xl font-extrabold text-[var(--text-primary)] inline-flex items-center gap-2">
                      <Crown className="w-5 h-5 text-[var(--accent-ink)]" />
                      حرفه‌ای (<Bdi>Pro</Bdi>)
                    </h2>
                    <span className="px-3 py-1 rounded-full bg-[var(--accent-soft)] border border-[var(--accent-border)] text-xs font-bold text-[var(--accent-ink)]">
                      پیشنهادی
                    </span>
                  </div>
                  <div className="text-3xl font-black text-[var(--accent-ink)]">به‌زودی</div>
                  <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
                    برای کانال‌های فعال با اتوماسیون کامل صحنه، اکشن زنجیره‌ای و دسترسی‌های نامحدود
                  </p>
                  <ul className="space-y-2.5 text-xs sm:text-sm text-[var(--text-primary)] pt-2">
                    {[
                      'دستورهای سفارشی و تایمرهای نامحدود',
                      'زنجیره‌ی اکشن چندمرحله‌ای در چنل‌پوینت و گیف دونیت',
                      'همگام‌سازی هم‌زمان دونوفا و ریمیت همراه با خوانش صوتی (TTS)',
                      'مدیریت پیشرفته مادریتورها با لاگ رویدادها و گزارش‌گیری CSV',
                      'پشتیبانی اولویت‌دار در تیکت و مینی‌اپ تلگرام',
                    ].map((feat) => (
                      <li key={feat} className="flex items-start gap-2">
                        <Sparkles className="w-4 h-4 text-[var(--accent-ink)] shrink-0 mt-0.5" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <AmberButton
                  onClick={() => hasActiveSession ? setPage('billing') : enterDemoMode('billing')}
                  className="w-full"
                >
                  بررسی جزئیات پلن حرفه‌ای
                  <ArrowLeft className="w-4 h-4" />
                </AmberButton>
              </div>
            </div>
          </div>
        )}

        {/* HELP GUIDE & 1-CLICK TEMPLATES */}
        {publicTab === 'guide' && (
          <div className="space-y-8">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h1 className="text-2xl font-extrabold text-[var(--text-primary)]">
                  راهنما و قالب‌های آماده
                </h1>
                <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-1">
                  مقالات آموزشی را جستجو کنید یا قالب دستورهای محبوب را با یک کلیک به پنل خود اضافه کنید.
                </p>
              </div>
              <div className="relative w-full sm:w-72">
                <Search className="w-4 h-4 text-[var(--text-muted)] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={guideSearch}
                  onChange={(e) => setGuideSearch(e.target.value)}
                  aria-label="جست‌وجو در راهنما" placeholder="جست‌وجو در راهنما…"
                  className="glass-input w-full rounded-full pr-10 pl-4 py-2.5 text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {!filteredArticles.length && <p role="status">راهنمایی پیدا نشد. <button className="text-[var(--accent-ink)]" onClick={()=>setGuideSearch('')}>پاک کردن جست‌وجو</button></p>}
              {filteredArticles.map((art) => (
                <GlassCard key={art.id} className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2.5 py-0.5 rounded-full bg-[var(--accent-soft)] text-[var(--accent-ink)] text-[11px] font-semibold">
                      {art.category}
                    </span>
                  </div>
                  <h2 className="text-base font-bold text-[var(--text-primary)]">{art.title}</h2>
                  <p className="text-xs text-[var(--text-secondary)]"><GuideText text={art.summary}/></p>
                  <ol className="space-y-1.5 text-xs text-[var(--text-primary)] pt-1">
                    {art.steps.map((step, i) => (
                      <li key={step} className="flex items-start gap-2">
                        <span className="text-[var(--accent-ink)] font-bold">
                          {formatFaNumber(i + 1)}.
                        </span>
                        <span><GuideText text={step}/></span>
                      </li>
                    ))}
                  </ol>
                </GlassCard>
              ))}
            </div>

            <div className="space-y-4">
              <h2 className="text-lg font-extrabold text-[var(--text-primary)]">
                قالب دستورهای آماده (نصب با یک کلیک)
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {DEMO_COMMAND_TEMPLATES.map((tpl) => (
                  <GlassCard key={tpl.id} className="flex flex-col justify-between gap-4">
                    <div className="space-y-2">
                      <Bdi mono className="text-sm font-bold text-[var(--accent-ink)]">
                        {tpl.trigger}
                      </Bdi>
                      <p className="text-xs text-[var(--text-secondary)]">{tpl.description}</p>
                      <div className="glass-panel rounded-xl p-2.5 text-[11px] text-[var(--text-primary)]">
                        {tpl.response}
                      </div>
                    </div>
                    <AmberButton
                      onClick={() => handleInstallTemplate(tpl.trigger, tpl.response)}
                      className="w-full text-xs"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      نصب در دستورهای من
                    </AmberButton>
                  </GlassCard>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* DOCS */}
        {publicTab === 'docs' && <h1 className="font-bold mb-6">مستندات پاتوق‌بات</h1>}
        {publicTab === 'docs' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <GlassCard className="space-y-3">
              <h2 className="text-lg font-bold text-[var(--text-primary)]">
                اتصال <Bdi>PATOGHbot</Bdi> به چت کانال
              </h2>
              <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-7">
                ۱) با دکمه‌ی ورود وارد داشبورد شوید. ۲) در چت کانال خود دستور{' '}
                <Bdi mono className="text-[var(--accent-ink)] font-bold">
                  /mod PATOGHbot
                </Bdi>{' '}
                را بفرستید. ۳) در راه‌اندازی کانال دسترسی ربات را بررسی کنید.
              </p>
            </GlassCard>

            <GlassCard className="space-y-3">
              <h2 className="text-lg font-bold text-[var(--text-primary)]">
                اتصال دونوفا و ریمیت بدون خطای کلید
              </h2>
              <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-7">
                هنگام ثبت کلید دونوفا، تنها <strong>کلید خام</strong> را در فیلد بنویسید؛ سرور
                به‌صورت خودکار پیشوند <Bdi mono>Api </Bdi> را در هدر درخواست قرار می‌دهد. هیچ کلیدی در
                مرورگر یا <Bdi mono>localStorage</Bdi> ذخیره نمی‌شود.
              </p>
            </GlassCard>

            <GlassCard className="space-y-3">
              <h2 className="text-lg font-bold text-[var(--text-primary)]">
                متغیرهای قابل استفاده در پاسخ دستورها
              </h2>
              <div className="grid grid-cols-2 gap-2 text-xs">
                {[
                  { varName: '$(sender)', desc: 'نام بیننده‌ی فرستنده‌ی دستور' },
                  { varName: '$(count)', desc: 'تعداد اجرای این دستور' },
                  { varName: '$(randomuser)', desc: 'انتخاب تصادفی یک کاربر چت' },
                  { varName: '$(tehran_time)', desc: 'ساعت دقیق تهران' },
                ].map((v) => (
                  <div key={v.varName} className="glass-panel rounded-xl p-2.5 space-y-1">
                    <Bdi mono className="text-[var(--accent-ink)] font-bold">
                      {v.varName}
                    </Bdi>
                    <p className="text-[11px] text-[var(--text-secondary)]">{v.desc}</p>
                  </div>
                ))}
              </div>
            </GlassCard>

            <GlassCard className="space-y-3">
              <h2 className="text-lg font-bold text-[var(--text-primary)]">
                مدیریت دستورها از داخل چت
              </h2>
              <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-7">
                استریمر و مادریتورهای مجاز می‌توانند مستقیماً در چت کانال با دستور{' '}
                <Bdi mono className="text-[var(--accent-ink)]">
                  !addcom !نام متن_پاسخ
                </Bdi>{' '}
                دستور تازه بسازند تا بلافاصله در داشبورد نیز نمایش داده شود.
              </p>
            </GlassCard>
          </div>
        )}

        {/* LEADERBOARD */}
        {publicTab === 'leaderboard' && channel && <WatchBoard channel={channel} key={channel}/>}
        {publicTab === 'leaderboard' && !channel && !session.isDemo && boardUnavailable && <div role="alert">دریافت لیدربورد انجام نشد. <button onClick={()=>location.reload()}>تلاش دوباره</button></div>}
        {publicTab === 'leaderboard' && !channel && (session.isDemo || !boardUnavailable) && (
          <GlassCard className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-xl font-extrabold text-[var(--text-primary)]">
                  برترین بینندگان کانال
                </h1>
                <p className="text-xs text-[var(--text-secondary)] mt-1">
                  حساب ربات پاتوق‌بات به‌صورت خودکار از لیدربورد بینندگان کنار گذاشته می‌شود.
                </p>
              </div>
              <span className="px-3 py-1 rounded-full bg-[var(--accent-soft)] text-[var(--accent-ink)] text-xs font-semibold">
                {session.isDemo ? 'پیش‌نمایش' : <bdi>{session.channel}</bdi>}
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs sm:text-sm">
                <thead>
                  <tr className="text-[var(--text-muted)] border-b border-[var(--border-subtle)] text-right">
                    <th className="py-3 px-2">رتبه</th>
                    <th className="py-3 px-2">بیننده</th>
                    <th className="py-3 px-2">سکه</th>
                    <th className="py-3 px-2">مدت تماشا</th>
                    <th className="py-3 px-2">استریک</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {!leaderboard.length && <tr><td className="p-6 text-center" colSpan={5}>هنوز سکه‌ای ثبت نشده است.</td></tr>}
                  {leaderboard.map((u) => (
                    <tr key={u.username} className="hover:bg-[var(--bg-elevated)]">
                      <td className="py-3 px-2 font-bold text-[var(--accent-ink)]">
                        #{formatFaNumber(u.rank)}
                      </td>
                      <td className="py-3 px-2 font-semibold text-[var(--text-primary)]">
                        <Bdi>{u.username}</Bdi>
                      </td>
                      <td className="py-3 px-2 tabular-nums font-bold">
                        {formatFaNumber(u.points)}
                      </td>
                      <td className="py-3 px-2 text-[var(--text-secondary)]">
                        {formatFaNumber(u.watchMinutes)} دقیقه
                      </td>
                      <td className="py-3 px-2 text-[var(--text-secondary)]">
                        {formatFaNumber(u.streakDays)} روز
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </GlassCard>
        )}

        {/* SERVICE STATUS (NO fake 99.9%) */}
        {publicTab === 'status' && (
          <GlassCard className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-xl font-extrabold text-[var(--text-primary)]">
                  وضعیت لحظه‌ای سرویس‌های پاتوق‌بات
                </h1>
                <p className="text-xs text-[var(--text-secondary)] mt-1">
                  آخرین بررسی · {serviceStatus.checkedAt} ·
                  {serviceStatus.source === 'live' ? 'پاسخ زنده سرور' : 'وضعیت در دسترس نیست'}
                </p>
              </div>
              <GlassButton onClick={handleRefreshStatus} disabled={refreshingStatus}>
                <RefreshCw className={`w-3.5 h-3.5 ${refreshingStatus ? 'animate-spin' : ''}`} />
                بررسی مجدد
              </GlassButton>
            </div>

            <div className="space-y-2.5">
              {serviceStatus.services.map((svc) => (
                <div
                  key={svc.name}
                  className="glass-panel rounded-2xl px-4 py-3 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`w-2.5 h-2.5 rounded-full ${
                        svc.status === 'operational'
                          ? 'bg-[var(--success)]'
                          : svc.status === 'degraded'
                          ? 'bg-[var(--accent)]'
                          : 'bg-[var(--danger)]'
                      }`}
                    />
                    <span className="text-xs sm:text-sm font-semibold text-[var(--text-primary)]">
                      {svc.name}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 text-xs">
                    {typeof svc.latencyMs === 'number' && (
                      <span className="text-[var(--text-muted)] tabular-nums">
                        {formatFaNumber(svc.latencyMs)} میلی‌ثانیه
                      </span>
                    )}
                    <span
                      className={`font-semibold ${
                        svc.status === 'operational'
                          ? 'text-[var(--success)]'
                          : svc.status === 'degraded'
                          ? 'text-[var(--accent-ink)]'
                          : 'text-[var(--danger)]'
                      }`}
                    >
                      {svc.status === 'operational'
                        ? 'عادی و فعال'
                        : svc.status === 'degraded'
                        ? 'آماده نیست'
                        : 'اختلال'}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </GlassCard>
        )}

        {/* PRIVACY & TERMS */}
        {publicTab === 'privacy' && (
          <GlassCard className="space-y-4">
            <h1 className="text-xl font-extrabold text-[var(--text-primary)]">
              حریم خصوصی و امنیت داده‌ها در پاتوق‌بات
            </h1>
            <div className="space-y-3 text-xs sm:text-sm text-[var(--text-secondary)] leading-7">
              <p>
                ۱. احراز هویت استریمر از طریق درگاه رسمی سرویس پخش و نشست امن سمت
                سرور انجام می‌شود.
              </p>
              <p>
                ۲. کلیدهای <Bdi>API</Bdi> دونوفا و توکن ریمیت مستقیماً به سرور ارسال می‌شوند و هرگز
                در حافظه‌ی مرورگر (<Bdi mono>localStorage</Bdi> یا <Bdi mono>sessionStorage</Bdi>)
                نگهداری نمی‌شوند.
              </p>
              <p>
                ۳. لینک‌های ویجت <Bdi>OBS</Bdi> فقط دارای توکن نمایشی خواندنی هستند و امکان تغییر
                تنظیمات کانال از طریق لینک ویجت وجود ندارد.
              </p>
              <p>
                ۴. لینک مانیتور خصوصی داک <Bdi>OBS</Bdi> یک توکن جداگانه دارد که استریمر هر زمان
                می‌تواند آن را باطل و بازتولید کند.
              </p>
            </div>
          </GlassCard>
        )}

        {publicTab === 'terms' && (
          <GlassCard className="space-y-4">
            <h1 className="text-xl font-extrabold text-[var(--text-primary)]">
              شرایط استفاده از سرویس پاتوق‌بات
            </h1>
            <div className="space-y-3 text-xs sm:text-sm text-[var(--text-secondary)] leading-7">
              <p>
                ۱. استفاده از پاتوق‌بات برای مدیریت چت و ویجت‌های استریم تابع قوانین پلتفرم{' '}
                پخش و احترام متقابل میان کاربران است.
              </p>
              <p>
                ۲. مسئولیت محتوای دستورهای سفارشی، تایمرها و رسانه‌های بارگذاری‌شده در بخش چنل‌پوینت
                و گیف دونیت بر عهده‌ی استریمر و مادریتورهای مجاز کانال است.
              </p>
              <p>
                ۳. در صورت نیاز به راهنمایی، حذف داده یا گزارش مشکل فنی می‌توانید از تیکت پشتیبانی و
                دکمه‌ی چت راهنما استفاده کنید.
              </p>
            </div>
          </GlassCard>
        )}
        </div>
      </div>
    </PublicChrome>
  );
}
