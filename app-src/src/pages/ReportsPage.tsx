import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  Calendar,
  Clock,
  Crown,
  Download,
  FileJson,
  Gift,
  HeartHandshake,
  MessageSquare,
  Terminal,
  TrendingUp,
  Users,
} from 'lucide-react';
import { usePatogh } from '../context/PatoghContext';
import {
  buildReportCsv,
  formatFaNumber,
  formatToman,
} from '../utils/formatters';
import { Bdi } from '../components/ui/Bdi';
import { AmberButton, GlassButton, GlassCard, SegmentedTabs, StatusBadge } from '../components/ui/GlassPrimitives';
import { SurfaceState } from '../components/ui/SurfaceState';

import { donorStart } from '../data/donorPeriod';
import { requestApi } from '../api/client';
import { chatWindows } from '../utils/chatWindows';

type RangePreset = '7d' | '3d' | '1d';
type ChartMetric = 'messages' | 'commands' | 'donationsTotal' | 'newFollowers';

const METRIC_META: Record<
  ChartMetric,
  { label: string; isCurrency?: boolean }
> = {
  messages: { label: 'پیام‌ها' },
  commands: { label: 'اجرای دستورها' },
  donationsTotal: {
    label: 'مجموع دونیت‌ها',
    isCurrency: true,
  },
  newFollowers: { label: 'فالوور جدید' },
};

function StatCard({ label, value, hint, hintTone = 'success', icon: Icon, valueClassName = '' }: {
  label: string;
  value: React.ReactNode;
  hint: React.ReactNode;
  hintTone?: 'success' | 'muted';
  icon: React.ComponentType<{ className?: string }>;
  valueClassName?: string;
}) {
  return (
    <GlassCard className="space-y-1.5" padding="p-3.5 sm:p-4">
      <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--text-secondary)]">
        <span>{label}</span>
        <Icon className="h-4 w-4 shrink-0 text-[var(--accent-ink)]" />
      </div>
      <div className={`text-xl font-black tabular-nums text-[var(--text-primary)] ${valueClassName}`}>{value}</div>
      <div className={`text-[11px] font-semibold ${hintTone === 'success' ? 'text-[var(--success)]' : 'font-normal text-[var(--text-muted)]'}`}>
        {hint}
      </div>
    </GlassCard>
  );
}

export function ReportsPage() {
  const { reports, customCommands, session, donations, chatMessages, showToast } = usePatogh();
  const [range, setRange] = useState<RangePreset>('7d');
  const [metric, setMetric] = useState<ChartMetric>('messages');

  const filteredDays = useMemo(() => {
    if (range === '1d') return reports.dailySeries.slice(-1);
    if (range === '3d') return reports.dailySeries.slice(-3);
    return reports.dailySeries;
  }, [range, reports.dailySeries]);

  const maxMetricValue = useMemo(
    () => Math.max(...filteredDays.map((d) => d[metric]), 1),
    [filteredDays, metric]
  );

  const totals = useMemo(() => {
    return filteredDays.reduce(
      (acc, d) => ({
        messages: acc.messages + d.messages,
        commands: acc.commands + d.commands,
        followers: acc.followers + d.newFollowers,
        donations: acc.donations + d.donationsTotal,
      }),
      { messages: 0, commands: 0, followers: 0, donations: 0 }
    );
  }, [filteredDays]);

  const weekDailyAvg = useMemo(() => {
    const divisor = Math.max(1, reports.dailySeries.length);
    return {
      messages: Math.round(reports.dailySeries.reduce((n,d)=>n+d.messages,0) / divisor),
      commands: Math.round(reports.dailySeries.reduce((n,d)=>n+d.commands,0) / divisor),
      donations: Math.round(reports.dailySeries.reduce((n,d)=>n+d.donationsTotal,0) / divisor),
    };
  }, [reports.dailySeries.length, reports.week]);

  const peakHours = useMemo(
    () => chatWindows(chatMessages, parseInt(range, 10)),
    [chatMessages, range]
  );
  const maxPeakHour = peakHours[0]?.count ?? 0;

  const topCommands = useMemo(
    () => [...customCommands].sort((a, b) => b.usageCount - a.usageCount).slice(0, 5),
    [customCommands]
  );

  type Ranking = {
    days: number; from: number; through: number;
    topDonors: {name:string; total:number; count:number}[];
    topChatters: {username:string; messagesCount:number}[];
  };
  const days = parseInt(range, 10);
  const key = JSON.stringify([session.channel, session.role, days, session.isDemo]);
  const [remote, setRemote] = useState<{key:string; value:Ranking|null}>();
  React.useEffect(() => {
    if (session.isDemo) return;
    let live = true;
    setRemote(undefined);
    void requestApi<Ranking>('/api/reports?rankingDays=' + days, { cache: 'no-store' }).then(result => {
      const r = result.data;
      if (live) setRemote({key, value: result.ok && r?.days === days && Array.isArray(r.topDonors)
        && Array.isArray(r.topChatters) ? r : null});
    }).catch(() => { if (live) setRemote({key, value:null}); });
    return () => { live = false; };
  }, [key, days, session.isDemo]);
  const ranks = useMemo(() => {
    if (!session.isDemo) return remote?.key === key ? remote.value : undefined;
    const through = Date.now();
    const from = donorStart('today', through) - (days - 1) * 86400000;
    const map = new Map<string, Ranking['topDonors'][number]>();
    for (const d of donations) {
      if (!(d.createdAtMs >= from && d.createdAtMs <= through) || !d.donorName || d.donorName === 'ناشناس') continue;
      const row = map.get(d.donorName) ?? {name:d.donorName, total:0, count:0};
      row.total += d.amount;
      row.count++;
      map.set(row.name, row);
    }
    const chat = new Map<string, number>();
    for (const m of chatMessages) {
      if (!m.deleted && m.timestampMs >= from && m.timestampMs <= through && !m.badges.includes('bot'))
        chat.set(m.username, (chat.get(m.username) ?? 0) + 1);
    }
    return {from, through, days,
      topDonors: [...map.values()].sort((a,b) => b.total-a.total).slice(0,5),
      topChatters: [...chat].map(([username,messagesCount])=>({username,messagesCount}))
        .sort((a,b) => b.messagesCount-a.messagesCount).slice(0,5)};
  }, [remote, key, days, session.isDemo, donations, chatMessages]);
  const topDonors = ranks?.topDonors ?? [];
  const topChatters = ranks?.topChatters ?? [];
  const rankNote = ranks === undefined ? 'دریافت رتبه‌ها…' : ranks === null ? 'رتبه‌ها در دسترس نیستند.' : '';
  const period = days === 1 ? 'امروز' : formatFaNumber(days) + ' روز اخیر';
  const bounds = filteredDays.length ? filteredDays[0].jalaliDate + ' تا ' + filteredDays.at(-1)!.jalaliDate : 'بدون داده';

  const handleDownloadCsv = () => {
    const csv = buildReportCsv(filteredDays, { range, exportedAt: new Date().toISOString() });
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `patoghbot-report-${range}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('فایل گزارش جلالی با فرمت CSV آماده و دانلود شد.', 'success');
  };

  const handleDownloadJson = () => {
    const payload = {
      scope: { totals: range, timeZone: 'Asia/Tehran', bounds, topDonors: 'dated named donations in range', topCommands: 'all available usage counts', topChatters: 'stored chat in range', rankingFrom: ranks?.from, rankingThrough: ranks?.through, demo: session.isDemo, comparison: 'today, week and month' },
      exportedAt: new Date().toISOString(),
      range,
      totals,
      comparison: {
        today: reports.today,
        weekDailyAvg,
        month: reports.month,
      },
      dailySeries: filteredDays,
      topCommands: topCommands.map((c) => ({ trigger: c.trigger, usageCount: c.usageCount })),
      topChatters: ranks ? topChatters.map((u) => ({
        username: u.username,
        messagesCount: u.messagesCount,
      })) : null,
      topDonors: ranks?.topDonors ?? null,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `patoghbot-report-${range}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('گزارش کامل با فرمت JSON دانلود شد.', 'success');
  };

  const activeMetric = METRIC_META[metric];
  if (!filteredDays.length) return <SurfaceState title="دادهٔ روزانه در دسترس نیست">گزارش و خروجی پس از دریافت دادهٔ روزانه فعال می‌شوند.</SurfaceState>;

  return (
    <div className="space-y-5">
      {/* Jalali Range Filter & CSV/JSON Export */}
      <div className="pb-toolbar">
        <SegmentedTabs
          layoutId="reports-range-tabs"
          ariaLabel="بازه گزارش"
          value={range}
          onChange={setRange}
          items={[
            { id: '7d', label: '۷ روز اخیر', icon: Calendar },
            { id: '3d', label: '۳ روز اخیر' },
            { id: '1d', label: 'امروز' },
          ]}
        />

        <div className="flex flex-wrap items-center gap-2">
          <GlassButton onClick={handleDownloadJson}>
            <FileJson className="w-4 h-4 text-[var(--accent-ink)]" />
            خروجی JSON
          </GlassButton>
          <AmberButton onClick={handleDownloadCsv}>
            <Download className="w-4 h-4" />
            خروجی CSV (تقویم جلالی)
          </AmberButton>
        </div>
      </div>

      <p className="pb-card-sub" role="status">{bounds} · ساعت تهران · رتبه‌ها فقط از پیام‌های ثبت‌شده و حمایت‌های نام‌دار با زمان مشخص محاسبه می‌شوند. فرمان‌ها شمارندهٔ کل دارند. CSV فقط ردیف‌های روزانه را دارد. {rankNote}</p>
      {/* Period Summary */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard
          label="جمع پیام‌ها"
          icon={MessageSquare}
          value={formatFaNumber(totals.messages)}
          hint={days === 1 ? reports.today.messagesDelta : period}
        />
        <StatCard
          label="اجرای دستورها"
          icon={Terminal}
          value={formatFaNumber(totals.commands)}
          hint={days === 1 ? reports.today.commandsDelta : period}
        />
        <StatCard
          label="دنبال‌کننده‌ی جدید"
          icon={Users}
          value={`+${formatFaNumber(totals.followers)}`}
          valueClassName="text-[var(--success)]"
          hintTone="muted"
          hint={`کل کانال ${reports.today.followers == null ? '—' : formatFaNumber(reports.today.followers)} (${reports.today.followersDelta})`}
        />
        <StatCard
          label="مجموع دونیت بازه"
          icon={HeartHandshake}
          value={formatToman(totals.donations)}
          valueClassName="text-[var(--accent-ink)]"
          hint={days === 1 ? reports.today.donationsDelta : period}
        />
      </div>

      {/* Interactive Metric Chart + Peak Hours */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:gap-5">
        <GlassCard className="lg:col-span-7 space-y-4">
          <div className="pb-card-head">
            <h2>
              <BarChart3 className="w-4 h-4" />
              روند {activeMetric.label} در بازه‌ی جلالی
            </h2>
            <SegmentedTabs
              layoutId="reports-metric-tabs"
              ariaLabel="شاخص نمودار گزارش"
              value={metric}
              onChange={setMetric}
              items={(Object.keys(METRIC_META) as ChartMetric[]).map((k) => ({
                id: k,
                label: METRIC_META[k].label,
              }))}
            />
          </div>

          <div className="grid gap-2 items-end h-44 pt-3" style={{ gridTemplateColumns: `repeat(${filteredDays.length}, minmax(0, 1fr))` }}>
            {filteredDays.map((day) => {
              const val = day[metric];
              const h = val > 0 ? Math.max(1, Math.round((val / maxMetricValue) * 100)) : 0;
              return (
                <div key={day.jalaliDate} className="flex flex-col items-center gap-1.5 h-full justify-end">
                  <span className="text-[10px] font-bold tabular-nums text-center">
                    {activeMetric.isCurrency
                      ? `${formatFaNumber(Math.round(val / 1000))}هـ`
                      : formatFaNumber(val)}
                  </span>
                  <div className="w-full max-w-[40px] flex-1 flex items-end">
                    <div
                      className="w-full rounded-t-[14px] transition-all duration-300"
                      style={{
                        height: `${h}%`,
                        background: 'linear-gradient(var(--accent-ink), var(--accent-border))',
                      }}
                    />
                  </div>
                  <span className="text-[11px] text-[var(--text-muted)]">{day.label}</span>
                </div>
              );
            })}
          </div>
        </GlassCard>

        {/* Peak Hours */}
        <GlassCard className="lg:col-span-5 space-y-4">
          <div className="pb-card-head">
            <h2>
              <Clock className="w-4 h-4" />
              ساعت‌های اوج فعالیت چت
            </h2>
            {peakHours.length > 0 && <StatusBadge tone="accent">اوج · {formatFaNumber(maxPeakHour)} پیام</StatusBadge>}
          </div>

          <div className="space-y-2.5">
            <p className="text-xs text-[var(--text-muted)]">
              {peakHours.length
                ? 'پرتکرارترین بازه‌های دو ساعته در پیام‌های اخیرِ در دسترس، به وقت تهران'
                : 'در این بازه پیام تازه‌ای برای محاسبهٔ ساعت اوج در دسترس نیست.'}
            </p>
            {peakHours.map((slot) => {
              const pct = Math.max(1, Math.round((slot.count / maxPeakHour) * 100));
              const isPeak = slot.count === maxPeakHour;
              return (
                <div key={slot.start} className="space-y-1 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[var(--text-primary)] tabular-nums">
                      {formatFaNumber(slot.start)} تا {formatFaNumber(slot.start + 2)}
                    </span>
                    <span className="text-[11px] text-[var(--text-muted)] tabular-nums">
                      {formatFaNumber(slot.count)} پیام/بازه
                    </span>
                  </div>
                  <div className="h-2.5 rounded-full bg-[var(--bg-elevated)] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{
                        width: `${pct}%`,
                        background: isPeak ? 'var(--accent-ink)' : 'var(--text-muted)',
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </GlassCard>
      </div>

      {/* Period Comparison Cards */}
      <GlassCard className="space-y-4">
        <div className="pb-card-head">
          <h2>
            <TrendingUp className="w-4 h-4" />
            مقایسه‌ی دوره‌ای
          </h2>
          <span className="pb-card-sub">امروز در برابر میانگین هفت روز اخیر و کل ماه</span>
        </div>
        <div className="grid grid-cols-1 gap-3 text-[13px] md:grid-cols-3">
          <div className="glass-panel space-y-1.5 p-3.5">
            <div className="text-[var(--text-muted)]">پیام‌های چت</div>
            <div className="flex items-baseline justify-between">
              <span className="text-base font-black text-[var(--text-primary)] tabular-nums">
                امروز: {formatFaNumber(reports.today.messages)}
              </span>
              <span className="text-[11px] text-[var(--success)] font-bold">
                {reports.today.messagesDelta}
              </span>
            </div>
            <div className="text-[11px] text-[var(--text-secondary)] tabular-nums">
              میانگین روزانهٔ هفت روز اخیر: {formatFaNumber(weekDailyAvg.messages)} · کل ماه:{' '}
              {formatFaNumber(reports.month.messages)}
            </div>
          </div>

          <div className="glass-panel space-y-1.5 p-3.5">
            <div className="text-[var(--text-muted)]">دستورهای اجراشده</div>
            <div className="flex items-baseline justify-between">
              <span className="text-base font-black text-[var(--text-primary)] tabular-nums">
                امروز: {formatFaNumber(reports.today.commandsRun)}
              </span>
              <span className="text-[11px] text-[var(--success)] font-bold">
                {reports.today.commandsDelta}
              </span>
            </div>
            <div className="text-[11px] text-[var(--text-secondary)] tabular-nums">
              میانگین روزانهٔ هفت روز اخیر: {formatFaNumber(weekDailyAvg.commands)} · کل ماه:{' '}
              {formatFaNumber(reports.month.commandsRun)}
            </div>
          </div>

          <div className="glass-panel space-y-1.5 p-3.5">
            <div className="text-[var(--text-muted)]">حمایت‌های مالی و تماشا</div>
            <div className="flex items-baseline justify-between">
              <span className="text-base font-black text-[var(--accent-ink)] tabular-nums">
                امروز: {formatToman(reports.today.donationsTotal)}
              </span>
              <span className="text-[11px] text-[var(--success)] font-bold">
                {reports.today.donationsDelta}
              </span>
            </div>
            <div className="text-[11px] text-[var(--text-secondary)] tabular-nums">
              میانگین هفت روز اخیر: {formatToman(weekDailyAvg.donations)} · ساعت تماشا امروز:{' '}
              {formatFaNumber(reports.today.watchHours)} ساعت ({reports.today.watchDelta})
            </div>
          </div>
        </div>
      </GlassCard>

      {/* Top Lists */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3 lg:gap-5">
        <GlassCard className="space-y-4">
          <div className="pb-card-head">
            <h2>
              <Terminal className="w-4 h-4" />
              پراستفاده‌ترین دستورها · کل شمارنده‌ها
            </h2>
          </div>
          <div className="space-y-2">
            {topCommands.length === 0 && <SurfaceState compact title="هنوز دستوری اجرا نشده است" />}
            {topCommands.map((cmd, idx) => (
              <div
                key={cmd.id}
                className="glass-panel flex items-center justify-between px-3.5 py-2.5 text-[13px]"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-[var(--accent-ink)] font-black tabular-nums">
                    #{formatFaNumber(idx + 1)}
                  </span>
                  <Bdi mono className="font-bold text-[var(--text-primary)] truncate">
                    {cmd.trigger}
                  </Bdi>
                </div>
                <span className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                  {formatFaNumber(cmd.usageCount)} بار
                </span>
              </div>
            ))}
          </div>
        </GlassCard>

        <GlassCard className="space-y-4">
          <div className="pb-card-head">
            <h2>
              <Users className="w-4 h-4" />
              فعال‌ترین بیننده‌های چت · {period}
            </h2>
          </div>
          <div className="space-y-2">
            {topChatters.length === 0 && <SurfaceState compact title={rankNote || "در این بازه پیامی ثبت نشده است"} />}
            {topChatters.map((u, idx) => (
              <div
                key={u.username}
                className="glass-panel flex items-center justify-between px-3.5 py-2.5 text-[13px]"
              >
                <div className="min-w-0">
                  <div className="font-bold text-[var(--text-primary)] flex items-center gap-1.5">
                    <span className="text-[var(--accent-ink)] font-black tabular-nums">
                      #{formatFaNumber(idx + 1)}
                    </span>
                    <Bdi>{u.username}</Bdi>
                  </div>
                  <div className="text-[10px] text-[var(--text-muted)]">
                    {period}
                  </div>
                </div>
                <span className="text-[11px] font-bold text-[var(--accent-ink)] tabular-nums">
                  {formatFaNumber(u.messagesCount)} پیام
                </span>
              </div>
            ))}
          </div>
        </GlassCard>

        <GlassCard className="space-y-4">
          <div className="pb-card-head">
            <h2>
              <Crown className="w-4 h-4" />
              برترین حامیان · {period}
            </h2>
          </div>
          <div className="space-y-2">
            {topDonors.length === 0 && <SurfaceState compact title={rankNote || "در این بازه حمایت نام‌دار ثبت نشده است"} />}
            {topDonors.map((d, idx) => (
              <div
                key={d.name}
                className="glass-panel flex items-center justify-between px-3.5 py-2.5 text-[13px]"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Gift className="w-3.5 h-3.5 text-[var(--accent-ink)] shrink-0" />
                  <span className="font-bold text-[var(--text-primary)] truncate">
                    {formatFaNumber(idx + 1)}. {d.name}
                  </span>
                </div>
                <span className="text-[11px] font-black text-[var(--success)] tabular-nums shrink-0">
                  {formatToman(d.total)}
                </span>
              </div>
            ))}
          </div>
        </GlassCard>
      </div>

      {/* Complementary Table */}
      <GlassCard className="space-y-3 overflow-x-auto">
        <div className="pb-card-head">
          <h2>
            <Calendar className="w-4 h-4" />
            جزئیات روزانه‌ی بازه
          </h2>
          <span className="pb-card-sub">{formatFaNumber(filteredDays.length)} روز · تقویم جلالی</span>
        </div>
        <table>
          <thead>
            <tr>
              <th>تاریخ جلالی</th>
              <th>روز</th>
              <th>پیام‌ها</th>
              <th>دستورها</th>
              <th>فالوور جدید</th>
              <th>دونیت</th>
            </tr>
          </thead>
          <tbody>
            {filteredDays.map((d) => (
              <tr key={d.jalaliDate}>
                <td className="font-semibold tabular-nums">{d.jalaliDate}</td>
                <td>{d.label}</td>
                <td className="tabular-nums">{formatFaNumber(d.messages)}</td>
                <td className="tabular-nums">{formatFaNumber(d.commands)}</td>
                <td className="text-[var(--success)] tabular-nums">
                  +{formatFaNumber(d.newFollowers)}
                </td>
                <td className="font-bold text-[var(--accent-ink)] tabular-nums">
                  {formatToman(d.donationsTotal)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </GlassCard>
    </div>
  );
}
