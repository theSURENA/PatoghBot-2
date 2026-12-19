import { ObsSummaryCard } from './obs/Panel';
import {Receipt} from '../components/ForeignSupport';
import { SurfaceState } from '../components/ui/SurfaceState';
import React, { useMemo, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  HeartHandshake,
  MessageSquare,
  RefreshCw,
  Share2,
  Terminal,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import { PrivateInput } from '../components/PrivateInput';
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
    setPage,
    connections,
    donorState, topDonors: realTopDonors,
    topDonorPeriod,
    setTopDonorPeriod,
    session,
    socialStats,
    refreshSocialStats,
  } = usePatogh();

  const donationMissing = !reports.today.donationsTotal && ['unconfigured', 'public'].includes(reports.donationSource || '');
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

  return (
    <div className="studio-home space-y-6">
      <div className="studio-intro">
        <div>
          <span className="studio-kicker">{session.isDemo ? 'پیش‌نمایش داشبورد' : streamMeta.isLive ? 'در حال پخش' : 'پخش متوقف است'}</span>
          <h2>امروز در کانالت</h2>
        </div>
        <AmberButton onClick={() => setPage('cockpit')}>اتاق کنترل <ArrowLeft size={18}/></AmberButton>
      </div>
      {!session.isDemo && session.role==='streamer' && <ObsSummaryCard/>}
      {donations.some(d=>d.currency) && <section className="glass-panel rounded-2xl p-4">
        <h3>آخرین حمایت ارزی · مجموع‌ها با تبدیل تقریبی</h3>
        <Receipt item={donations.find(d=>d.currency)}/>
      </section>}
      {!session.isDemo && !backendReachable &&
        <SurfaceState compact kind="error" title="اطلاعات کانال در دسترس نیست." onAction={() => location.reload()}/>}
      {session.missingScopes && <a href="/auth/kick/start" className="block glass-panel rounded-xl p-4">بعضی دسترسی‌ها ناقص است. برای تکمیل اتصال کلیک کنید.</a>}
      {!session.isDemo && !!connections.card?.length && <GlassCard className="space-y-3" aria-label="وضعیت اتصال">
        <h3 className="text-sm font-extrabold">وضعیت اتصال</h3>
        <div className="grid sm:grid-cols-3 gap-3">
          {connections.card.map((c) => <button key={c.id} type="button" onClick={() => setPage(c.id === 'telegram' ? 'telegram' : 'connections')}
            className="glass-panel rounded-2xl p-3 text-right space-y-1">
            <span className="flex items-center gap-2 text-xs font-bold">
              <span aria-hidden="true" className={`w-2.5 h-2.5 rounded-full ${c.state === 'ok' ? 'bg-[var(--success)]' : c.state === 'warn' ? 'bg-[var(--accent)]' : c.state === 'down' ? 'bg-[var(--danger)]' : 'bg-[var(--text-muted)]'}`} />
              <Bdi>{c.title}</Bdi>
            </span>
            <span className="block text-[11px] text-[var(--text-secondary)] leading-5">{c.detail}</span>
            <span className="block text-[10px] text-[var(--text-muted)]">{c.last_sync_at ? 'آخرین همگام‌سازی: ' + new Date(c.last_sync_at).toLocaleString('fa-IR', { timeZone: 'Asia/Tehran' }) : 'هنوز همگام‌سازی ثبت نشده'}</span>
          </button>)}
        </div>
      </GlassCard>}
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
          <div className="text-[11px] text-[var(--success)] font-semibold inline-flex items-center gap-1">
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
          <div className="text-[11px] text-[var(--success)] font-semibold inline-flex items-center gap-1">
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
            {donationMissing ? '—' : <AnimatedCounter value={reports.today.donationsTotal} suffix="تومان" />}
          </div>
          <div className="text-[11px] text-[var(--accent-ink)] font-semibold inline-flex items-center gap-1">
            <TrendingUp className="w-3 h-3" />
            {donationMissing ? 'برای مجموع روزانه، سرویس حمایت را وصل کنید.' : reports.today.donationsDelta}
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
          <div className="text-[11px] text-[var(--success)] font-semibold">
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
                  <span title={day.label} className="text-[11px] text-[var(--text-muted)] whitespace-nowrap">
                    <span className="sm:hidden">{day.label.slice(0, 1)}</span>
                    <span className="hidden sm:inline">{day.label}</span>
                  </span>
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
                      className="h-full rounded-full bg-[var(--accent)]"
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
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-extrabold text-[var(--text-primary)] whitespace-nowrap">برترین حامیان</h3>
            <div className="flex flex-wrap items-center gap-1 whitespace-nowrap" role="group" aria-label="بازهٔ حمایت">

              {([['today', 'امروز'], ['week', 'این هفته'], ['month', 'این ماه'], ['all', 'همه']] as const).map(([per, label]) => (
                <button
                  key={per}
                  type="button"
                  aria-pressed={topDonorPeriod === per} onClick={() => setTopDonorPeriod(per)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                    topDonorPeriod === per ? 'amber-cta' : 'glass-btn text-[var(--text-secondary)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1 whitespace-nowrap" role="group" aria-label="تعداد حامیان">
              {([3, 5, 10] as const).map((n) => (
                <button
                  key={n}
                  type="button"
                  aria-pressed={topDonorCount === n} onClick={() => setTopDonorCount(n)}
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
            {!session.isDemo && donorState!=='ready' && <SurfaceState compact kind={donorState} title={donorState==='loading'?'دریافت حمایت‌ها…':'دریافت حمایت‌ها انجام نشد.'}/>}
            {(session.isDemo || donorState==='ready') && topDonors.length === 0 && (
              <SurfaceState title="هنوز حمایتی ثبت نشده">بازهٔ دیگری را انتخاب کن یا اتصال دونیت را بررسی کن.</SurfaceState>
            )}
            {(session.isDemo || donorState==='ready') && topDonors.map((d, idx) => (
              <div
                key={d.name}
                style={{background: `linear-gradient(to left, var(--accent-soft) ${100*d.total/Math.max(1,topDonors[0].total)}%,transparent 0)`}}
                className="glass-panel rounded-xl px-3.5 py-2.5 flex items-center justify-between text-xs"
              >
                <div className="flex items-center gap-2.5">
                  <span className="w-6 h-6 rounded-lg bg-[var(--accent-soft)] text-[var(--accent-ink)] font-extrabold flex items-center justify-center">
                    {formatFaNumber(idx + 1)}
                  </span>
                  <span className="font-bold text-[var(--text-primary)]"><bdi>{d.name}</bdi>{d.count > 0 && <small> · {formatFaNumber(d.count)} حمایت</small>}</span>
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
              ربات · {!connections.botConnected ? 'قطع' : connections.botIsMod ? 'متصل و مدیر' : 'نیاز به /mod'}
            </span>
          </div>

          <div className="space-y-2">
            <div className="text-xs text-[var(--text-secondary)] leading-7">
              {backendReachable ? 'اتصال به سرور برقرار است' : 'ارتباط با سرور قطع است'} · {connections.lastChecked}
            </div>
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
                      ? 'bg-[var(--success-soft)] text-[var(--success)]'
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
                {item.handleOrUrl ? <PrivateInput className="min-w-0 flex-1 bg-transparent" readOnly value={item.handleOrUrl}/> : 'حسابی تنظیم نشده'}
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
