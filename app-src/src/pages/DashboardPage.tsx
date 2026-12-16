import { SurfaceState } from '../components/ui/SurfaceState';
import React, { useMemo, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  CheckCircle2,
  HeartHandshake,
  MessageSquare,
  RefreshCw,
  Share2,
  Sparkles,
  Terminal,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import { usePatogh } from '../context/PatoghContext';
import { formatFaNumber, formatJalaliMonth, formatToman } from '../utils/formatters';
import { AnimatedCounter } from '../components/ui/AnimatedCounter';
import { Bdi } from '../components/ui/Bdi';
import { AmberButton, GlassButton, GlassCard } from '../components/ui/GlassPrimitives';

export function DashboardPage() {
  const {
    reports,
    streamMeta,
    backendReachable,
    events,
    donations,
    onboarding,
    verifyBotModOnboarding,
    dismissOnboarding,
    setPage,
    connections,
    topDonors: realTopDonors,
    topDonorPeriod,
    setTopDonorPeriod,
    session,
    socialStats,
    refreshSocialStats,
  } = usePatogh();

  const [showSetup, setShowSetup] = useState(false);
  const [topDonorCount, setTopDonorCount] = useState<3 | 5 | 10>(3);

  const maxChatVal = useMemo(
    () => Math.max(...reports.dailySeries.map((d) => d.messages), 1),
    [reports.dailySeries]
  );

  const maxMonthDon = useMemo(
    () => Math.max(...reports.monthlyDonations.map((d) => d.amount), 1),
    [reports.monthlyDonations]
  );

  const topDonors = useMemo(() => {
    if (!session.isDemo) return realTopDonors.slice(0, topDonorCount);
    const map = new Map<string, number>();
    for (const d of donations) {
      map.set(d.donorName, (map.get(d.donorName) ?? 0) + d.amount);
    }
    return Array.from(map.entries())
      .map(([name, total]) => ({ name, total, count: 0 }))
      .sort((a, b) => b.total - a.total)
      .slice(0, topDonorCount);
  }, [donations, topDonorCount, realTopDonors, session.isDemo]);

  const completedSteps = [
    onboarding.modVerified,
    onboarding.donationConnected,
    Boolean(connections.chatroomId),
  ].filter(Boolean).length;

  return (
    <div className="studio-home space-y-6">
      <div className="studio-intro">
        <div>
          <span className="studio-kicker">{session.isDemo ? 'پیش‌نمایش داشبورد' : streamMeta.isLive ? 'در حال پخش' : 'پخش متوقف است'}</span>
          <h2>امروز در کانالت</h2>
        </div>
        <AmberButton onClick={() => setPage('cockpit')}>اتاق کنترل <ArrowLeft size={18}/></AmberButton>
      </div>
      {!session.isDemo && !backendReachable &&
        <SurfaceState compact kind="error" title="اطلاعات کانال در دسترس نیست." onAction={() => location.reload()}/>}
      {/* 3-Step Post-Login Onboarding Checklist */}
      {!onboarding.dismissed && (
        <GlassCard className="studio-setup space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-extrabold text-[var(--text-primary)] inline-flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[var(--accent-ink)]" />
                راه‌اندازی کانال · {formatFaNumber(completedSteps)} از ۳
              </h2>
              {completedSteps < 3 && <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                دسترسی ربات، درگاه دونیت و شناسهٔ چت را بررسی کنید.
              </p>}
            </div>
            {completedSteps === 3 ? (
              <button type="button" aria-expanded={showSetup} aria-controls="setup-steps"
                className="glass-btn px-3 py-2 rounded-full text-xs" onClick={() => setShowSetup(open => !open)}>
                {showSetup ? 'جمع کردن' : 'جزئیات'}
              </button>
            ) : <button
              type="button"
              onClick={dismissOnboarding}
              className="glass-btn px-3 py-1.5 rounded-full text-[11px] inline-flex items-center gap-1"
            >
              <X className="w-3.5 h-3.5" />
              بستن راهنما
            </button>}
          </div>

          <div className="studio-progress" aria-hidden="true">
            {[onboarding.modVerified, onboarding.donationConnected, Boolean(connections.chatroomId)].map((done, i) =>
              <span data-done={done} key={i}/>)}
          </div>
          <div id="setup-steps" className={completedSteps === 3 && !showSetup ? 'hidden' : 'grid grid-cols-1 md:grid-cols-3 gap-3'}>
            <div className="glass-panel rounded-2xl p-3.5 flex flex-col justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span className="text-[var(--text-primary)]">۱. ماد کردن PATOGHbot</span>
                  {onboarding.modVerified && <CheckCircle2 className="w-4 h-4 text-emerald-400" />}
                </div>
                <p className="text-[11px] text-[var(--text-secondary)] leading-5">
                  دستور <Bdi mono>/mod PATOGHbot</Bdi> را در چت کانال خودتان بفرستید تا ربات اجازهٔ پاسخ‌گویی داشته باشد.
                </p>
              </div>
              <GlassButton
                onClick={verifyBotModOnboarding}
                className="min-h-[34px] py-1 text-xs w-full"
              >
                {onboarding.modVerified ? 'تاییدشده ✓' : 'بررسی دسترسی ربات'}
              </GlassButton>
            </div>

            <div className="glass-panel rounded-2xl p-3.5 flex flex-col justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span className="text-[var(--text-primary)]">۲. اتصال دونوفا یا ریمیت</span>
                  {onboarding.donationConnected && (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  )}
                </div>
                <p className="text-[11px] text-[var(--text-secondary)] leading-5">
                  کلید خام دونیت را ثبت کنید تا هدف و آلرت‌ها همگام شوند.
                </p>
              </div>
              <GlassButton
                onClick={() => setPage('donations')}
                className="min-h-[34px] py-1 text-xs w-full"
              >
                تنظیم درگاه دونیت
              </GlassButton>
            </div>

            <div className="glass-panel rounded-2xl p-3.5 flex flex-col justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span className="text-[var(--text-primary)]">۳. ثبت شناسهٔ اتاق چت</span>
                  {Boolean(connections.chatroomId) && (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  )}
                </div>
                <p className="text-[11px] text-[var(--text-secondary)] leading-5">
                  {connections.chatroomId ? 'شناسه ثبت شده است. وضعیت دریافت پیام را در اتصالات بررسی کنید.' : 'شناسه به‌صورت خودکار از سرویس پخش دریافت می‌شود. اگر ثبت نشد، به اتصالات بروید.'}
                </p>
              </div>
              <AmberButton
                onClick={() => setPage('connections')}
                className="min-h-[34px] py-1 text-xs w-full"
              >
                بررسی اتصال چت
                <ArrowLeft className="w-3.5 h-3.5" />
              </AmberButton>
            </div>
          </div>
        </GlassCard>
      )}

      {/* KPIs with period-over-period deltas */}
      <div className="studio-metrics grid grid-cols-2 xl:grid-cols-4 gap-3">
        <GlassCard className="space-y-2">
          <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
            <span>پیام‌های چت امروز</span>
            <MessageSquare className="w-4 h-4 text-[var(--accent-ink)]" />
          </div>
          <div className="text-2xl font-black text-[var(--text-primary)]">
            <AnimatedCounter value={reports.today.messages} />
          </div>
          <div className="text-[11px] text-emerald-400 font-semibold inline-flex items-center gap-1">
            <TrendingUp className="w-3 h-3" />
            {reports.today.messagesDelta}
          </div>
        </GlassCard>

        <GlassCard className="space-y-2">
          <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
            <span>اجرای دستورهای ربات</span>
            <Terminal className="w-4 h-4 text-[var(--accent-ink)]" />
          </div>
          <div className="text-2xl font-black text-[var(--text-primary)]">
            <AnimatedCounter value={reports.today.commandsRun} />
          </div>
          <div className="text-[11px] text-emerald-400 font-semibold inline-flex items-center gap-1">
            <TrendingUp className="w-3 h-3" />
            {reports.today.commandsDelta}
          </div>
        </GlassCard>

        <GlassCard className="space-y-2">
          <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
            <span>مجموع دونیت امروز</span>
            <HeartHandshake className="w-4 h-4 text-[var(--accent-ink)]" />
          </div>
          <div className="text-2xl font-black text-[var(--text-primary)]">
            <AnimatedCounter value={reports.today.donationsTotal} suffix="تومان" />
          </div>
          <div className="text-[11px] text-[var(--accent-ink)] font-semibold inline-flex items-center gap-1">
            <TrendingUp className="w-3 h-3" />
            {reports.today.donationsDelta}
          </div>
        </GlassCard>

        <GlassCard className="space-y-2">
          <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
            <span>دنبال‌کننده‌های کانال</span>
            <Users className="w-4 h-4 text-[var(--accent-ink)]" />
          </div>
          <div className="text-2xl font-black text-[var(--text-primary)]">
            {reports.today.followers == null ? '—' : <AnimatedCounter value={reports.today.followers} />}
          </div>
          <div className="text-[11px] text-emerald-400 font-semibold">
            {reports.today.followersDelta}
          </div>
        </GlassCard>
      </div>

      {/* Charts Row: 7-day Chat + Jalali Month Donations */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <GlassCard className="lg:col-span-7 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-extrabold text-[var(--text-primary)]">
                نمودار فعالیت ۷ روز اخیر چت
              </h3>
              <p className="text-[11px] text-[var(--text-muted)]">
                تعداد پیام‌های ارسالی و دستورهای پردازش‌شده در هر روز
              </p>
            </div>
            <Activity className="w-4 h-4 text-[var(--accent-ink)]" />
          </div>

          {!reports.dailySeries.length && <SurfaceState title="هنوز داده‌ای از چت نداریم"/>}
          <div className="grid grid-cols-7 gap-2 items-end h-44 pt-4 empty:hidden">
            {reports.dailySeries.map((day) => {
              const heightPct = Math.max(0, Math.round((day.messages / maxChatVal) * 100));
              return (
                <div key={day.jalaliDate} className="flex flex-col items-center gap-2 h-full justify-end">
                  <span className="text-[10px] font-bold text-[var(--text-secondary)] tabular-nums">
                    {formatFaNumber(day.messages)}
                  </span>
                  <div className="w-full max-w-[38px] flex-1 flex items-end">
                    <div
                      className="w-full rounded-t-xl transition-all"
                      style={{
                        height: `${heightPct}%`,
                        background: 'linear-gradient(180deg, #FFC966 0%, #F5B544 100%)',
                      }}
                      title={`${day.label}: ${formatFaNumber(day.messages)} پیام`}
                    />
                  </div>
                  <span className="text-[11px] text-[var(--text-muted)]">{day.label}</span>
                </div>
              );
            })}
          </div>
        </GlassCard>

        <GlassCard className="lg:col-span-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-extrabold text-[var(--text-primary)]">
                حمایت‌های ماه ({formatJalaliMonth()})
              </h3>
              <p className="text-[11px] text-[var(--text-muted)]">
                جمع کل ماه جاری: {formatToman(reports.month.donationsTotal)}
              </p>
            </div>
          </div>

          <div className="space-y-3 pt-1">
            {!reports.monthlyDonations.length && <SurfaceState title="هنوز دونیتی ثبت نشده"/>}
            {reports.monthlyDonations.map((w) => {
              const pct = Math.max(0, Math.round((w.amount / maxMonthDon) * 100));
              return (
                <div key={w.label} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-[var(--text-primary)] font-semibold">{w.label}</span>
                    <span className="text-[var(--accent-ink)] font-bold tabular-nums">
                      {formatToman(w.amount)}
                    </span>
                  </div>
                  <div className="h-2.5 rounded-full bg-[var(--bg-elevated)] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#F5B544]"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </GlassCard>
      </div>

      {/* Bottom Row: Top Donors 3/5/10 + Recent Events + Connection Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <GlassCard className="lg:col-span-6 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-extrabold text-[var(--text-primary)]">برترین حامیان</h3>
            <div className="flex items-center gap-1">
              {([['today', 'امروز'], ['week', 'این هفته'], ['month', 'این ماه'], ['all', 'همه']] as const).map(([per, label]) => (
                <button
                  key={per}
                  type="button"
                  onClick={() => setTopDonorPeriod(per)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                    topDonorPeriod === per ? 'amber-cta' : 'glass-btn text-[var(--text-secondary)]'
                  }`}
                >
                  {label}
                </button>
              ))}
              {([3, 5, 10] as const).map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setTopDonorCount(n)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                    topDonorCount === n
                      ? 'amber-cta'
                      : 'glass-btn text-[var(--text-secondary)]'
                  }`}
                >
                  {formatFaNumber(n)} برتر
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            {topDonors.length === 0 && (
              <SurfaceState title="هنوز حمایتی ثبت نشده">بازهٔ دیگری را انتخاب کن یا اتصال دونیت را بررسی کن.</SurfaceState>
            )}
            {topDonors.map((d, idx) => (
              <div
                key={d.name}
                className="glass-panel rounded-xl px-3.5 py-2.5 flex items-center justify-between text-xs"
              >
                <div className="flex items-center gap-2.5">
                  <span className="w-6 h-6 rounded-lg bg-[var(--accent-soft)] text-[var(--accent-ink)] font-extrabold flex items-center justify-center">
                    {formatFaNumber(idx + 1)}
                  </span>
                  <span className="font-bold text-[var(--text-primary)]">{d.name}</span>
                </div>
                <span className="font-bold text-[var(--accent-ink)] tabular-nums">
                  {formatToman(d.total)}
                </span>
              </div>
            ))}
          </div>
        </GlassCard>

        <GlassCard className="lg:col-span-6 space-y-3.5">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-[var(--text-primary)]">
              رویدادهای اخیر و وضعیت اتصال
            </h3>
            <span className="text-[11px] text-[var(--text-muted)]">
              ربات: {connections.botIsMod ? 'متصل و مدیر' : 'نیاز به /mod'}
            </span>
          </div>

          <div className="space-y-2">
            {!events.length && <SurfaceState title="هنوز رویدادی نداری">اولین رویداد کانال اینجا نمایش داده می‌شود.</SurfaceState>}
            {events.slice(0, 4).map((ev) => (
              <div
                key={ev.id}
                className="glass-panel rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-[var(--text-primary)] truncate">
                    {ev.title}
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)] truncate">{ev.detail}</div>
                </div>
                <span className="text-[10px] text-[var(--text-muted)] shrink-0">
                  {ev.timestamp}
                </span>
              </div>
            ))}
          </div>
        </GlassCard>
      </div>

      {/* Social Media Follower Stats (Honest availability; never fabricated) */}
      <GlassCard className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-extrabold text-[var(--text-primary)] inline-flex items-center gap-2">
              <Share2 className="w-4 h-4 text-[var(--accent-ink)]" />
              شبکه‌های اجتماعی و آمار دنبال‌کننده‌ها
            </h3>
            <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
              وضعیت هر حساب متصل با تعداد فالوور و تغییر اخیر — در صورت نبود اتصال مستقیم API، مقدار «در دسترس نیست» نمایش داده می‌شود.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <GlassButton onClick={refreshSocialStats} className="min-h-[32px] px-3 py-1 text-xs">
              <RefreshCw className="w-3.5 h-3.5" />
              بررسی آمار
            </GlassButton>
            <GlassButton onClick={() => setPage('settings')} className="min-h-[32px] px-3 py-1 text-xs">
              مدیریت لینک‌ها
            </GlassButton>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
          {socialStats.map((item) => (
            <div
              key={item.id}
              className="glass-panel rounded-2xl p-3.5 flex flex-col justify-between gap-2.5 text-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-extrabold text-[var(--text-primary)]">{item.label}</span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                    item.status === 'synced'
                      ? 'bg-emerald-500/15 text-emerald-400'
                      : item.status === 'unavailable'
                      ? 'bg-[var(--accent-soft)] text-[var(--accent-ink)]'
                      : 'bg-[var(--bg-elevated)] text-[var(--text-muted)]'
                  }`}
                >
                  {item.status === 'synced'
                    ? 'به‌روزرسانی‌شده'
                    : item.status === 'unavailable'
                    ? 'در دسترس نیست'
                    : 'ثبت‌نشده'}
                </span>
              </div>

              <div className="text-[11px] text-[var(--text-muted)] truncate" dir="ltr">
                <Bdi>{item.handleOrUrl || 'حسابی تنظیم نشده'}</Bdi>
              </div>

              <div className="pt-1 border-t border-[var(--border-subtle)] flex items-baseline justify-between gap-2">
                <div>
                  <div className="text-[10px] text-[var(--text-muted)]">فالوور / عضو</div>
                  <div
                    className={`text-sm font-black tabular-nums ${
                      item.followersCount !== null
                        ? 'text-[var(--text-primary)]'
                        : 'text-[var(--text-secondary)]'
                    }`}
                  >
                    {item.followersCount !== null
                      ? formatFaNumber(item.followersCount)
                      : 'در دسترس نیست'}
                  </div>
                </div>
                <div className="text-left">
                  <div className="text-[10px] text-[var(--text-muted)]">تغییر اخیر</div>
                  <div className="text-[11px] font-semibold text-[var(--accent-ink)]">
                    {item.recentDelta ?? 'در دسترس نیست'}
                  </div>
                </div>
              </div>

              <div className="text-[10px] text-[var(--text-muted)]">
                آخرین همگام‌سازی: {item.updatedAt ?? 'در دسترس نیست'}
              </div>
            </div>
          ))}
        </div>
      </GlassCard>
    </div>
  );
}
