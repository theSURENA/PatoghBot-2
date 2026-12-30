import { donorStart } from '../data/donorPeriod';
import { ActivityPlot, DashHeader, SupportMix } from '../components/StudioSignals';
import {NetworkIcon} from '../components/NetworkIcon';
import {lockedPage} from '../access';
import { SurfaceState } from '../components/ui/SurfaceState';
import React, { useMemo, useState } from 'react';
import {
  LockKeyhole, Activity, ArrowLeft, BarChart3, Clock3, Eye, HeartHandshake,
  LayoutDashboard, MessageSquare, RefreshCw, Share2, Target,
  Terminal, TrendingUp, Trophy, Users,
} from 'lucide-react';
import { PrivateInput } from '../components/PrivateInput';
import { usePatogh } from '../context/PatoghContext';
import { formatFaNumber, formatJalaliMonth, formatToman } from '../utils/formatters';
import { AnimatedCounter } from '../components/ui/AnimatedCounter';
import { Bdi } from '../components/ui/Bdi';
import { AmberButton, GlassButton, GlassCard, SegmentedTabs } from '../components/ui/GlassPrimitives';

type DashTab = 'overview' | 'stats' | 'social';

function StatCard({ label, value, hint, icon: Icon }: {
  label: string; value: React.ReactNode; hint?: string;
  icon: React.ComponentType<{ className?: string }>;
}) {
  return (
    <GlassCard className="space-y-1.5" padding="p-3.5">
      <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--text-secondary)]">
        <span>{label}</span>
        <Icon className="w-4 h-4 text-[var(--accent-ink)] shrink-0" />
      </div>
      <div className="text-xl font-black text-[var(--text-primary)] tabular-nums">{value}</div>
      {hint && <div className="text-[11px] text-[var(--text-muted)] leading-5">{hint}</div>}
    </GlassCard>
  );
}

function CategoryTitle({ children, hint }: { children: React.ReactNode; hint?: string }) {
  return (
    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
      <h3 className="text-sm font-extrabold text-[var(--text-primary)]">{children}</h3>
      {hint && <span className="text-[11px] text-[var(--text-muted)]">{hint}</span>}
    </div>
  );
}

export function DashboardPage() {
  const {
    reports,
    streamMeta,
    peakViewers,
    donationGoal,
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
  const [tab, setTab] = useState<DashTab>('overview');
  const connectionIssues=(connections.card || []).filter(c=>
    c.state==='down' || (c.state==='warn' && (c.id==='donofa' || (c.id==='kick' && !session.missingScopes))) ||
    (c.id==='kick' && c.state==='off'));
  const [topDonorCount, setTopDonorCount] = useState<3 | 5 | 10>(3);
  // Honest split: sums over the recent-donations list actually held,
  // labelled as such — not dressed up as a daily total.
  const platformSums = useMemo(() => ({
    donofa: donations.filter((d) => d.platform === 'donofa' && !d.currency).reduce((a, d) => a + d.amount, 0),
    reymit: donations.filter((d) => d.platform === 'reymit' && !d.currency).reduce((a, d) => a + d.amount, 0),
    foreign: donations.filter((d) => !!d.currency).length,
  }), [donations]);
  const goalPct = donationGoal.targetAmount > 0
    ? Math.min(100, Math.round((donationGoal.currentAmount / donationGoal.targetAmount) * 100)) : null;
  const knownSocialFollowers = socialStats.reduce((a, i) => a + (i.followersCount ?? 0), 0);
  const syncedSocial = socialStats.filter((i) => i.updatedAt && i.status === 'synced').length;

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
    const start = donorStart(topDonorPeriod);
    for (const d of donations) {
      if (d.createdAtMs < start) continue;
      map.set(d.donorName, (map.get(d.donorName) ?? 0) + d.amount);
    }
    return Array.from(map.entries())
      .map(([name, total]) => ({ name, total, count: 0 }))
      .sort((a, b) => b.total - a.total)
      .slice(0, topDonorCount);
  }, [donations, topDonorPeriod, topDonorCount, realTopDonors, session.isDemo]);

  return (
    <div className="studio-home ob-dashboard space-y-6">
      <DashHeader/>
      <SegmentedTabs
        layoutId="dashboard-main-tabs"
        ariaLabel="بخش‌های داشبورد"
        value={tab}
        onChange={setTab}
        items={[
          { id: 'overview', label: 'نمای کلی', icon: LayoutDashboard },
          { id: 'stats', label: 'آمار و نمودارها', icon: BarChart3 },
          { id: 'social', label: 'شبکه‌های اجتماعی', icon: Share2, count: syncedSocial },
        ]}
      />
      {tab === 'overview' && (<div className="space-y-6">
      {!session.isDemo && !backendReachable &&
        <SurfaceState compact kind="error" title="اطلاعات کانال در دسترس نیست." onAction={() => location.reload()}/>}
      {session.missingScopes && <a href="/auth/kick/start" className="block glass-panel rounded-xl p-4">بعضی دسترسی‌ها ناقص است. برای تکمیل اتصال کلیک کنید.</a>}
      <div className="pb-data-grid">
        <ActivityPlot series={reports.dailySeries}/>
        <SupportMix/>
      </div>
      {!session.isDemo && connectionIssues.length>0 && <GlassCard className="space-y-3" aria-label="وضعیت اتصال">
        <h3 className="text-sm font-extrabold">اتصال‌هایی که به بررسی نیاز دارند</h3>
        <div className="grid gap-3">
          {connectionIssues.map((c) => <button key={c.id} type="button" disabled={c.id!=='telegram'&&lockedPage(session,'connections')} data-locked={c.id!=='telegram'&&lockedPage(session,'connections')} onClick={() => setPage(c.id === 'telegram' ? 'telegram' : 'connections')}
            className="glass-panel rounded-2xl p-3 text-right space-y-1">
            <span className="flex items-center gap-2 text-xs font-bold">
              <span aria-hidden="true" className={`w-2.5 h-2.5 rounded-full ${c.state === 'ok' ? 'bg-[var(--success)]' : c.state === 'warn' ? 'bg-[var(--accent)]' : c.state === 'down' ? 'bg-[var(--danger)]' : 'bg-[var(--text-muted)]'}`} />
              <Bdi>{c.title}</Bdi>{c.id!=='telegram'&&lockedPage(session,'connections')&&<LockKeyhole size={14}/>}
            </span>
            <span className="block text-[11px] text-[var(--text-secondary)] leading-5">{c.detail}</span>
            <span className="block text-[10px] text-[var(--text-muted)]">{c.last_sync_at ? 'آخرین همگام‌سازی: ' + new Date(c.last_sync_at).toLocaleString('fa-IR', { timeZone: 'Asia/Tehran' }) : 'هنوز همگام‌سازی ثبت نشده'}</span>
          </button>)}
        </div>
      </GlassCard>}

      {/* Bottom Row: Top Donors 3/5/10 + Recent Events + Connection Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <GlassCard className="lg:col-span-6 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-extrabold text-[var(--text-primary)] whitespace-nowrap">برترین حامیان</h3>
            <SegmentedTabs layoutId="dashboard-donor-period" ariaLabel="بازهٔ حمایت"
              value={topDonorPeriod} onChange={setTopDonorPeriod}
              items={[{ id: 'today', label: 'امروز' }, { id: 'week', label: 'این هفته' },
                { id: 'month', label: 'این ماه' }, { id: 'all', label: 'همه' }]} />
            <SegmentedTabs layoutId="dashboard-donor-count" ariaLabel="تعداد حامیان"
              value={String(topDonorCount)}
              onChange={(v) => setTopDonorCount(Number(v) as 3 | 5 | 10)}
              items={[{ id: '3', label: '۳ برتر' }, { id: '5', label: '۵ برتر' }, { id: '10', label: '۱۰ برتر' }]} />
          </div>

          <div className="space-y-2">
            {!session.isDemo && donorState!=='ready' && <SurfaceState compact kind={donorState} title={donorState==='loading'?'دریافت حمایت‌ها…':'دریافت حمایت‌ها انجام نشد.'}/>}
            {(session.isDemo || donorState==='ready') && topDonors.length === 0 && (
              <SurfaceState title="هنوز حمایتی ثبت نشده">بازهٔ دیگری را انتخاب کن یا اتصال دونوفا و ریمیت را بررسی کن.</SurfaceState>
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
              رویدادهای اخیر
            </h3>
            {(!connections.botConnected || !connections.botIsMod) && <span className="text-[11px] text-[var(--text-muted)]">
              ربات · {!connections.botConnected ? 'قطع' : 'نیاز به /mod'}
            </span>}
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

      </div>)}
      {tab === 'stats' && (<div className="space-y-6">
          <section className="space-y-3" aria-label="پخش و مخاطب">
            <CategoryTitle hint="مهم‌ترین عددهای همین پخش">پخش و مخاطب</CategoryTitle>
            <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
              <StatCard icon={Eye} label="بینندهٔ فعلی"
                value={streamMeta.isLive ? <AnimatedCounter value={streamMeta.viewers} /> : 'آفلاین'}
                hint={streamMeta.isLive ? streamMeta.viewersDelta : 'با شروع پخش زنده می‌شود'} />
              <StatCard icon={TrendingUp} label="اوج بینندهٔ این جلسه"
                value={<AnimatedCounter value={peakViewers} />} hint="بیشترین بیننده از وقتی داشبورد باز است" />
              <StatCard icon={Users} label="دنبال‌کننده‌های کانال"
                value={reports.today.followers == null ? '—' : <AnimatedCounter value={reports.today.followers} />}
                hint={reports.today.followersDelta} />
              <StatCard icon={Clock3} label="ساعت تماشای امروز"
                value={<AnimatedCounter value={reports.today.watchHours} />} hint={reports.today.watchDelta} />
            </div>
          </section>
          <section className="space-y-3" aria-label="تعامل چت">
            <CategoryTitle hint="پیام، چتر فعال و اجرای دستور ربات">تعامل چت</CategoryTitle>
            <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
              <StatCard icon={MessageSquare} label="پیام‌های چت امروز"
                value={<AnimatedCounter value={reports.today.messages} />} hint={reports.today.messagesDelta} />
              <StatCard icon={Users} label="چتر فعال امروز"
                value={<AnimatedCounter value={reports.today.activeChatters} />} hint="بیننده‌هایی که امروز پیام داده‌اند" />
              <StatCard icon={Terminal} label="اجرای دستورهای ربات"
                value={<AnimatedCounter value={reports.today.commandsRun} />} hint={reports.today.commandsDelta} />
              <StatCard icon={Activity} label="پیام‌های این هفته"
                value={<AnimatedCounter value={reports.week.messages} />}
                hint={`این ماه: ${formatFaNumber(reports.month.messages)} پیام`} />
            </div>
          </section>
          <section className="space-y-3" aria-label="حمایت دونوفا و ریمیت">
            <CategoryTitle hint="دونوفا و ریمیت جدا، تا معلوم باشد حمایت از کجا آمده">حمایت · دونوفا و ریمیت</CategoryTitle>
            <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
              <StatCard icon={HeartHandshake} label="مجموع حمایت امروز"
                value={donationMissing ? '—' : <AnimatedCounter value={reports.today.donationsTotal} suffix="تومان" />}
                hint={donationMissing ? 'برای مجموع روزانه، دونوفا یا ریمیت را وصل کنید.' : reports.today.donationsDelta} />
              <StatCard icon={HeartHandshake} label={`حمایت این ماه (${formatJalaliMonth()})`}
                value={formatToman(reports.month.donationsTotal)}
                hint={`این هفته: ${formatToman(reports.week.donationsTotal)}`} />
              <StatCard icon={HeartHandshake} label="دونوفا · در فهرست اخیر"
                value={formatToman(platformSums.donofa)}
                hint={donationGoal.hasApiKeyConfigured ? 'دونوفا متصل است' : 'دونوفا هنوز وصل نیست'} />
              <StatCard icon={HeartHandshake} label="ریمیت · در فهرست اخیر"
                value={formatToman(platformSums.reymit)}
                hint={donationGoal.hasReymitTokenConfigured ? 'ریمیت متصل است' : 'ریمیت هنوز وصل نیست'} />
              <StatCard icon={Target} label="پیشرفت هدف حمایت"
                value={goalPct == null ? '—' : `${formatFaNumber(goalPct)}٪`}
                hint={goalPct == null ? 'هدفی ثبت نشده است'
                  : `${formatToman(donationGoal.currentAmount)} از ${formatToman(donationGoal.targetAmount)}`} />
              <StatCard icon={Trophy} label="حمایت‌های فهرست اخیر"
                value={<AnimatedCounter value={donations.length} />}
                hint={platformSums.foreign ? `${formatFaNumber(platformSums.foreign)} حمایت ارزی هم در فهرست است` : 'همهٔ حمایت‌های اخیر تومانی‌اند'} />
            </div>
          </section>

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
                        background: 'linear-gradient(var(--accent-ink), var(--accent-border))',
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
                جمع کل ماه جاری: {formatToman(reports.month.donationsTotal)} · دونوفا و ریمیت با هم
              </p>
            </div>
          </div>

          <div className="space-y-3 pt-1">
            {!reports.monthlyDonations.length && <SurfaceState title="هنوز حمایتی ثبت نشده"/>}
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


          {([['این هفته', reports.week], ['این ماه', reports.month]] as const).map(([label, r]) => (
            <section key={label} className="space-y-3" aria-label={`آمار ${label}`}>
              <CategoryTitle>{label}</CategoryTitle>
              <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
                <StatCard icon={MessageSquare} label="پیام چت" value={<AnimatedCounter value={r.messages} />} />
                <StatCard icon={Users} label="چتر فعال" value={<AnimatedCounter value={r.activeChatters} />} />
                <StatCard icon={Terminal} label="اجرای دستور ربات" value={<AnimatedCounter value={r.commandsRun} />} />
                <StatCard icon={HeartHandshake} label="حمایت دونوفا و ریمیت" value={formatToman(r.donationsTotal)} />
              </div>
            </section>
          ))}
      </div>)}
      {tab === 'social' && (<div className="space-y-5">

          <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
            <StatCard icon={Users} label="دنبال‌کننده‌های کانال"
              value={reports.today.followers == null ? '—' : <AnimatedCounter value={reports.today.followers} />}
              hint={reports.today.followersDelta} />
            <StatCard icon={Share2} label="حساب اجتماعی همگام"
              value={`${formatFaNumber(syncedSocial)} از ${formatFaNumber(socialStats.length)}`}
              hint="حساب‌هایی که آمارشان تازه دریافت شده" />
            <StatCard icon={Users} label="مجموع فالوور شناخته‌شده"
              value={socialStats.some(item=>item.followersCount!=null) ? <AnimatedCounter value={knownSocialFollowers} /> : 'در دسترس نیست'}
              hint="فقط حساب‌هایی که عدد واقعی‌شان رسیده؛ حدسی نیست" />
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
              وضعیت هر حساب متصل با تعداد فالوور و تغییر اخیر — در صورت نبود اتصال مستقیم، مقدار «در دسترس نیست» نمایش داده می‌شود.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <GlassButton onClick={refreshSocialStats} className="min-h-[32px] px-3 py-1 text-xs">
              <RefreshCw className="w-3.5 h-3.5" />
              بررسی آمار
            </GlassButton>
            <GlassButton disabled={lockedPage(session,'settings')} onClick={() => {sessionStorage.setItem('pb-open-social','1');setPage('settings')}} className="min-h-[32px] px-3 py-1 text-xs">
              {lockedPage(session,'settings')&&<LockKeyhole size={15}/>}مدیریت لینک‌ها
            </GlassButton>
          </div>
        </div>

        <div className="network-grid">
          {socialStats.map((item) => (
            <div
              key={item.id} data-connected={!!item.handleOrUrl}
              className="network-tile glass-panel"
            >
              <div className="flex items-center justify-between gap-2">
                <NetworkIcon id={item.platform}/><strong>{item.label}</strong>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                    item.updatedAt && item.status === 'synced'
                      ? 'bg-[var(--success-soft)] text-[var(--success)]'
                      : item.status === 'unavailable'
                      ? 'bg-[var(--accent-soft)] text-[var(--accent-ink)]'
                      : 'bg-[var(--bg-elevated)] text-[var(--text-muted)]'
                  }`}
                >
                  {item.updatedAt && item.status === 'synced'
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
                      item.followersCount != null
                        ? 'text-[var(--text-primary)]'
                        : 'text-[var(--text-secondary)]'
                    }`}
                  >
                    {item.followersCount != null
                      ? formatFaNumber(item.followersCount)
                      : 'در دسترس نیست'}
                  </div>
                </div>
                <div className="text-left">
                  <div className="text-[10px] text-[var(--text-muted)]">تغییر اخیر</div>
                  <div className="text-[11px] font-semibold text-[var(--accent-ink)]">
                    {item.recentDelta ?? '—'}
                  </div>
                </div>
              </div>

              <div className="text-[10px] text-[var(--text-muted)]">
                {item.updatedAt ? 'آخرین بررسی · '+item.updatedAt : 'هنوز آماری دریافت نشده'}
              </div>
            </div>
          ))}
        </div>
      </GlassCard>
      </div>)}
    </div>
  );
}
