import { ActivityPlot, DashHeader, SupportMix } from '../components/StudioSignals';
import { Receipt } from '../components/ForeignSupport';
import { SurfaceState } from '../components/ui/SurfaceState';
import React, { useMemo, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  BarChart3,
  Bot,
  Clock3,
  Eye,
  Heart,
  HeartHandshake,
  LayoutDashboard,
  MessageSquare,
  Plug,
  RefreshCw,
  Send,
  Share2,
  Target,
  Terminal,
  TrendingUp,
  Trophy,
  Users,
} from 'lucide-react';
import { PrivateInput } from '../components/PrivateInput';
import { usePatogh } from '../context/PatoghContext';
import { formatFaNumber, formatJalaliMonth, formatToman } from '../utils/formatters';
import { AnimatedCounter } from '../components/ui/AnimatedCounter';
import { Bdi } from '../components/ui/Bdi';
import { GlassButton, GlassCard, SegmentedTabs } from '../components/ui/GlassPrimitives';

type DashTab = 'overview' | 'stats' | 'social';

function StatCard({
  label,
  value,
  hint,
  icon: Icon,
}: {
  label: string;
  value: React.ReactNode;
  hint?: string;
  icon: React.ComponentType<{ className?: string }>;
}) {
  return (
    <GlassCard className="pb-stat-card space-y-2" padding="p-4">
      <div className="flex items-center justify-between gap-2 text-xs font-semibold text-[var(--text-secondary)]">
        <span>{label}</span>
        <span className="pb-icon-badge pb-icon-badge--sm" aria-hidden="true">
          <Icon className="w-4 h-4" />
        </span>
      </div>
      <div className="text-xl sm:text-2xl font-black text-[var(--text-primary)] tabular-nums">{value}</div>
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
    donations,
    setPage,
    connections,
    donorState,
    topDonors: realTopDonors,
    topDonorPeriod,
    setTopDonorPeriod,
    session,
    socialStats,
    refreshSocialStats,
  } = usePatogh();

  const donationMissing =
    !reports.today.donationsTotal &&
    ['unconfigured', 'public'].includes(reports.donationSource || '');
  const [tab, setTab] = useState<DashTab>('overview');
  const [topDonorCount, setTopDonorCount] = useState<3 | 5 | 10>(5);

  const platformSums = useMemo(
    () => ({
      donofa: donations
        .filter((d) => d.platform === 'donofa' && !d.currency)
        .reduce((a, d) => a + d.amount, 0),
      reymit: donations
        .filter((d) => d.platform === 'reymit' && !d.currency)
        .reduce((a, d) => a + d.amount, 0),
      foreign: donations.filter((d) => !!d.currency).length,
    }),
    [donations]
  );

  const goalPct =
    donationGoal.targetAmount > 0
      ? Math.min(100, Math.round((donationGoal.currentAmount / donationGoal.targetAmount) * 100))
      : null;
  const knownSocialFollowers = socialStats.reduce((a, i) => a + (i.followersCount ?? 0), 0);
  const syncedSocial = socialStats.filter((i) => i.status === 'synced').length;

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

  // Unified 4-tile connection status strip matching PatoghBot-Dashboard.jpg
  const connectionTiles = useMemo(() => {
    const botOk = connections.botConnected && connections.botIsMod;
    const botWarn = connections.botConnected && !connections.botIsMod;
    const tgOk = Boolean(connections.telegramConnected);
    const donofaOk = Boolean(donationGoal.hasApiKeyConfigured || connections.donofaConnected);
    const reymitOk = Boolean(donationGoal.hasReymitTokenConfigured || connections.reymitConnected);
    return [
      {
        id: 'bot',
        title: 'پاتوق‌بات',
        status: botOk ? 'متصل و مدیر' : botWarn ? 'نیاز به /mod' : 'متصل نیست',
        state: botOk ? 'ok' : botWarn ? 'warn' : 'off',
        tone: 'amber',
        icon: Bot,
        dest: 'connections' as const,
      },
      {
        id: 'telegram',
        title: 'تلگرام',
        status: tgOk ? 'متصل' : 'متصل نیست',
        state: tgOk ? 'ok' : 'off',
        tone: 'sky',
        icon: Send,
        dest: 'telegram' as const,
      },
      {
        id: 'donofa',
        title: 'دونوفا',
        status: donofaOk ? 'متصل' : 'متصل نیست',
        state: donofaOk ? 'ok' : 'off',
        tone: 'coral',
        icon: Heart,
        dest: 'donations' as const,
      },
      {
        id: 'reymit',
        title: 'ریمیت',
        status: reymitOk ? 'متصل' : 'متصل نیست',
        state: reymitOk ? 'ok' : 'off',
        tone: 'violet',
        icon: HeartHandshake,
        dest: 'donations' as const,
      },
    ];
  }, [connections, donationGoal]);

  return (
    <div className="studio-home space-y-5">
      <DashHeader />

      {!session.isDemo && !backendReachable && (
        <SurfaceState
          compact
          kind="error"
          title="اطلاعات کانال در دسترس نیست."
          onAction={() => location.reload()}
        />
      )}

      {session.missingScopes && (
        <a
          href="/auth/kick/start"
          className="block glass-panel rounded-2xl p-3.5 text-xs font-bold text-[var(--accent-ink)] border border-[var(--accent-border)]"
        >
          بعضی دسترسی‌ها ناقص است. برای تکمیل اتصال کلیک کنید.
        </a>
      )}

      {tab === 'overview' && (
        <div className="space-y-5">
          {donations.some((d) => d.currency) && (
            <section className="glass-panel rounded-2xl p-4">
              <h3 className="text-xs font-bold text-[var(--text-secondary)] mb-2">
                آخرین حمایت ارزی · مجموع‌ها با تبدیل تقریبی
              </h3>
              <Receipt item={donations.find((d) => d.currency)} />
            </section>
          )}

          {/* Middle 2-col row: ActivityPlot (2/3) + SupportMix with Top Donors (1/3) */}
          <div className="pb-data-grid">
            <ActivityPlot series={reports.dailySeries} />
            <SupportMix />
          </div>

          {/* Bottom Full-Width Connection Status Strip matching PatoghBot-Dashboard.jpg */}
          <section className="pb-conn-strip glass-card" aria-label="وضعیت اتصال‌ها">
            <div className="pb-conn-strip-head">
              <h3>
                <Plug size={18} />
                وضعیت اتصال‌ها
              </h3>
              <button
                type="button"
                onClick={() => setPage('connections')}
                className="pb-conn-manage"
              >
                مدیریت اتصال‌ها
                <ArrowLeft size={15} />
              </button>
            </div>

            <div className="pb-conn-grid">
              {connectionTiles.map((tile) => {
                const Icon = tile.icon;
                return (
                  <button
                    key={tile.id}
                    type="button"
                    onClick={() => setPage(tile.dest)}
                    className="pb-conn-tile"
                    data-tone={tile.tone}
                  >
                    <span className="pb-conn-icon" aria-hidden="true">
                      <Icon className="w-5 h-5" />
                    </span>
                    <span className="min-w-0 text-right">
                      <span className="block text-sm font-extrabold text-[var(--text-primary)] truncate">
                        {tile.title}
                      </span>
                      <span className="pb-conn-status" data-state={tile.state}>
                        {tile.status}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* Subtle Secondary Tab Switcher for Deep Stats & Socials */}
      <div className="flex items-center justify-between flex-wrap gap-3 pt-1">
        <SegmentedTabs
          layoutId="dashboard-main-tabs"
          ariaLabel="بخش‌های داشبورد"
          value={tab}
          onChange={setTab}
          items={[
            { id: 'overview', label: 'نمای کلی', icon: LayoutDashboard },
            { id: 'stats', label: 'آمار و نمودارها', icon: BarChart3 },
            { id: 'social', label: 'شبکه‌ها و دنبال‌کننده‌ها', icon: Share2, count: syncedSocial },
          ]}
        />
      </div>

      {tab === 'stats' && (
        <div className="space-y-6">
          <section className="space-y-3" aria-label="پخش و مخاطب">
            <CategoryTitle hint="مهم‌ترین عددهای همین پخش">پخش و مخاطب</CategoryTitle>
            <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
              <StatCard
                icon={Eye}
                label="بینندهٔ فعلی"
                value={streamMeta.isLive ? <AnimatedCounter value={streamMeta.viewers} /> : 'آفلاین'}
                hint={streamMeta.isLive ? streamMeta.viewersDelta : 'با شروع پخش زنده می‌شود'}
              />
              <StatCard
                icon={TrendingUp}
                label="اوج بینندهٔ این جلسه"
                value={<AnimatedCounter value={peakViewers} />}
                hint="بیشترین بیننده از وقتی داشبورد باز است"
              />
              <StatCard
                icon={Users}
                label="دنبال‌کننده‌های کانال"
                value={
                  reports.today.followers == null ? (
                    '—'
                  ) : (
                    <AnimatedCounter value={reports.today.followers} />
                  )
                }
                hint={reports.today.followersDelta}
              />
              <StatCard
                icon={Clock3}
                label="ساعت تماشای امروز"
                value={<AnimatedCounter value={reports.today.watchHours} />}
                hint={reports.today.watchDelta}
              />
            </div>
          </section>

          <section className="space-y-3" aria-label="تعامل چت">
            <CategoryTitle hint="پیام، چتر فعال و اجرای دستور ربات">تعامل چت</CategoryTitle>
            <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
              <StatCard
                icon={MessageSquare}
                label="پیام‌های چت امروز"
                value={<AnimatedCounter value={reports.today.messages} />}
                hint={reports.today.messagesDelta}
              />
              <StatCard
                icon={Users}
                label="چتر فعال امروز"
                value={<AnimatedCounter value={reports.today.activeChatters} />}
                hint="بیننده‌هایی که امروز پیام داده‌اند"
              />
              <StatCard
                icon={Terminal}
                label="اجرای دستورهای ربات"
                value={<AnimatedCounter value={reports.today.commandsRun} />}
                hint={reports.today.commandsDelta}
              />
              <StatCard
                icon={Activity}
                label="پیام‌های این هفته"
                value={<AnimatedCounter value={reports.week.messages} />}
                hint={`این ماه: ${formatFaNumber(reports.month.messages)} پیام`}
              />
            </div>
          </section>

          <section className="space-y-3" aria-label="حمایت دونوفا و ریمیت">
            <CategoryTitle hint="دونوفا و ریمیت جدا، تا معلوم باشد حمایت از کجا آمده">
              حمایت · دونوفا و ریمیت
            </CategoryTitle>
            <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
              <StatCard
                icon={HeartHandshake}
                label="مجموع حمایت امروز"
                value={
                  donationMissing ? (
                    '—'
                  ) : (
                    <AnimatedCounter value={reports.today.donationsTotal} suffix="تومان" />
                  )
                }
                hint={
                  donationMissing
                    ? 'برای مجموع روزانه، دونوفا یا ریمیت را وصل کنید.'
                    : reports.today.donationsDelta
                }
              />
              <StatCard
                icon={HeartHandshake}
                label={`حمایت این ماه (${formatJalaliMonth()})`}
                value={formatToman(reports.month.donationsTotal)}
                hint={`این هفته: ${formatToman(reports.week.donationsTotal)}`}
              />
              <StatCard
                icon={HeartHandshake}
                label="دونوفا · در فهرست اخیر"
                value={formatToman(platformSums.donofa)}
                hint={donationGoal.hasApiKeyConfigured ? 'دونوفا متصل است' : 'دونوفا هنوز وصل نیست'}
              />
              <StatCard
                icon={HeartHandshake}
                label="ریمیت · در فهرست اخیر"
                value={formatToman(platformSums.reymit)}
                hint={
                  donationGoal.hasReymitTokenConfigured ? 'ریمیت متصل است' : 'ریمیت هنوز وصل نیست'
                }
              />
              <StatCard
                icon={Target}
                label="پیشرفت هدف حمایت"
                value={goalPct == null ? '—' : `${formatFaNumber(goalPct)}٪`}
                hint={
                  goalPct == null
                    ? 'هدفی ثبت نشده است'
                    : `${formatToman(donationGoal.currentAmount)} از ${formatToman(
                        donationGoal.targetAmount
                      )}`
                }
              />
              <StatCard
                icon={Trophy}
                label="حمایت‌های فهرست اخیر"
                value={<AnimatedCounter value={donations.length} />}
                hint={
                  platformSums.foreign
                    ? `${formatFaNumber(platformSums.foreign)} حمایت ارزی هم در فهرست است`
                    : 'همهٔ حمایت‌های اخیر تومانی‌اند'
                }
              />
            </div>
          </section>

          {/* Full Top Donors Breakdown */}
          <GlassCard className="space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-extrabold text-[var(--text-primary)] whitespace-nowrap">
                فهرست کامل برترین حامیان
              </h3>
              <div className="flex flex-wrap gap-2">
                <SegmentedTabs
                  layoutId="dashboard-donor-period"
                  ariaLabel="بازهٔ حمایت"
                  value={topDonorPeriod}
                  onChange={setTopDonorPeriod}
                  items={[
                    { id: 'today', label: 'امروز' },
                    { id: 'week', label: 'این هفته' },
                    { id: 'month', label: 'این ماه' },
                    { id: 'all', label: 'همه' },
                  ]}
                />
                <SegmentedTabs
                  layoutId="dashboard-donor-count"
                  ariaLabel="تعداد حامیان"
                  value={String(topDonorCount)}
                  onChange={(v) => setTopDonorCount(Number(v) as 3 | 5 | 10)}
                  items={[
                    { id: '3', label: '۳ برتر' },
                    { id: '5', label: '۵ برتر' },
                    { id: '10', label: '۱۰ برتر' },
                  ]}
                />
              </div>
            </div>

            <div className="space-y-2">
              {!session.isDemo && donorState !== 'ready' && (
                <SurfaceState
                  compact
                  kind={donorState}
                  title={donorState === 'loading' ? 'دریافت حمایت‌ها…' : 'دریافت حمایت‌ها انجام نشد.'}
                />
              )}
              {(session.isDemo || donorState === 'ready') && topDonors.length === 0 && (
                <SurfaceState title="هنوز حمایتی ثبت نشده">
                  بازهٔ دیگری را انتخاب کن یا اتصال دونوفا و ریمیت را بررسی کن.
                </SurfaceState>
              )}
              {(session.isDemo || donorState === 'ready') &&
                topDonors.map((d, idx) => (
                  <div
                    key={d.name}
                    style={{
                      background: `linear-gradient(to left, var(--accent-soft) ${
                        (100 * d.total) / Math.max(1, topDonors[0].total)
                      }%,transparent 0)`,
                    }}
                    className="glass-panel rounded-xl px-3.5 py-2.5 flex items-center justify-between text-xs"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="w-6 h-6 rounded-lg bg-[var(--accent-soft)] text-[var(--accent-ink)] font-extrabold flex items-center justify-center">
                        {formatFaNumber(idx + 1)}
                      </span>
                      <span className="font-bold text-[var(--text-primary)]">
                        <bdi>{d.name}</bdi>
                        {d.count > 0 && <small> · {formatFaNumber(d.count)} حمایت</small>}
                      </span>
                    </div>
                    <span className="font-bold text-[var(--accent-ink)] tabular-nums">
                      {formatToman(d.total)}
                    </span>
                  </div>
                ))}
            </div>
          </GlassCard>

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

              {!reports.dailySeries.length && <SurfaceState title="هنوز داده‌ای از چت نداریم" />}
              <div className="grid grid-cols-7 gap-2 items-end h-44 pt-4 empty:hidden">
                {reports.dailySeries.map((day) => {
                  const heightPct = Math.max(0, Math.round((day.messages / maxChatVal) * 100));
                  return (
                    <div
                      key={day.jalaliDate}
                      className="flex flex-col items-center gap-2 h-full justify-end"
                    >
                      <span className="text-[10px] font-bold text-[var(--text-secondary)] tabular-nums">
                        {formatFaNumber(day.messages)}
                      </span>
                      <div className="w-full max-w-[38px] flex-1 flex items-end">
                        <div
                          className="w-full rounded-t-xl transition-all"
                          style={{
                            height: `${heightPct}%`,
                            background: 'linear-gradient(180deg, #F5B544 0%, #D98E1F 100%)',
                          }}
                          title={`${day.jalaliDate}: ${formatFaNumber(day.messages)} پیام`}
                        />
                      </div>
                      <span className="text-[10px] text-[var(--text-muted)]">{day.label}</span>
                    </div>
                  );
                })}
              </div>
            </GlassCard>

            <GlassCard className="lg:col-span-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-extrabold text-[var(--text-primary)]">
                    حمایت‌های ماهانه ({formatJalaliMonth()})
                  </h3>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    تفکیک هفتگی به تومان (تاریخ شمسی)
                  </p>
                </div>
                <HeartHandshake className="w-4 h-4 text-[var(--accent-ink)]" />
              </div>

              <div className="space-y-3">
                {!reports.monthlyDonations.length && (
                  <SurfaceState title="هنوز حمایتی در این ماه ثبت نشده" />
                )}
                {reports.monthlyDonations.map((wk, idx) => {
                  const pct = Math.round((wk.amount / maxMonthDon) * 100);
                  const isCurrent = idx === reports.currentWeekIndex;
                  return (
                    <div key={wk.label} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-[var(--text-secondary)] inline-flex items-center gap-1.5">
                          <span>{wk.label}</span>
                          {isCurrent && (
                            <span className="px-1.5 py-0.5 rounded-full bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[var(--accent-ink)] text-[10px] font-bold">
                              این هفته
                            </span>
                          )}
                        </span>
                        <span className="font-bold text-[var(--text-primary)] tabular-nums">
                          {formatToman(wk.amount)}
                        </span>
                      </div>
                      <div className="h-2.5 rounded-full bg-[var(--bg-elevated)] overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${pct}%`,
                            background: isCurrent
                              ? 'linear-gradient(90deg, #F5B544 0%, #FFE19A 100%)'
                              : 'linear-gradient(90deg, #D98E1F 0%, #F5B544 100%)',
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </GlassCard>
          </div>
        </div>
      )}

      {tab === 'social' && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 xl:grid-cols-3 gap-3">
            <StatCard
              icon={Users}
              label="دنبال‌کننده‌های کانال"
              value={
                reports.today.followers == null ? (
                  '—'
                ) : (
                  <AnimatedCounter value={reports.today.followers} />
                )
              }
              hint={reports.today.followersDelta}
            />
            <StatCard
              icon={Share2}
              label="حساب اجتماعی همگام"
              value={`${formatFaNumber(syncedSocial)} از ${formatFaNumber(socialStats.length)}`}
              hint="حساب‌هایی که آمارشان تازه دریافت شده"
            />
            <StatCard
              icon={Users}
              label="مجموع فالوور شناخته‌شده"
              value={
                knownSocialFollowers ? (
                  <AnimatedCounter value={knownSocialFollowers} />
                ) : (
                  'در دسترس نیست'
                )
              }
              hint="فقط حساب‌هایی که عدد واقعی‌شان رسیده؛ حدسی نیست"
            />
          </div>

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
                <GlassButton
                  onClick={() => setPage('settings')}
                  className="min-h-[32px] px-3 py-1 text-xs"
                >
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
                    {item.handleOrUrl ? (
                      <PrivateInput
                        className="min-w-0 flex-1 bg-transparent"
                        readOnly
                        value={item.handleOrUrl}
                      />
                    ) : (
                      'حسابی تنظیم نشده'
                    )}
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
      )}
    </div>
  );
}
