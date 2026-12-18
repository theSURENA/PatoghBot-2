import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  Calendar,
  Clock,
  Crown,
  Download,
  FileJson,
  Gift,
  Terminal,
  TrendingUp,
  Users,
} from 'lucide-react';
import { usePatogh } from '../context/PatoghContext';
import {
  buildReportCsv,
  formatDurationMinutes,
  formatFaNumber,
  formatToman,
} from '../utils/formatters';
import { Bdi } from '../components/ui/Bdi';
import { AmberButton, GlassButton, GlassCard } from '../components/ui/GlassPrimitives';

type RangePreset = '7d' | '3d' | '1d';
type ChartMetric = 'messages' | 'commands' | 'donationsTotal' | 'newFollowers';

const METRIC_META: Record<
  ChartMetric,
  { label: string; color: string; isCurrency?: boolean }
> = {
  messages: { label: 'پیام‌ها', color: 'linear-gradient(180deg, #FFC966, #F5B544)' },
  commands: { label: 'اجرای دستورها', color: 'linear-gradient(180deg, #FFC966, #F5B544)' },
  donationsTotal: {
    label: 'مجموع دونیت‌ها',
    color: 'linear-gradient(180deg, #34D399, #10B981)',
    isCurrency: true,
  },
  newFollowers: { label: 'فالوور جدید', color: 'linear-gradient(180deg, #60A5FA, #3B82F6)' },
};

export function ReportsPage() {
  const { reports, customCommands, leaderboard, donations, chatMessages, showToast } = usePatogh();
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
      messages: Math.round(reports.week.messages / divisor),
      commands: Math.round(reports.week.commandsRun / divisor),
      donations: Math.round(reports.week.donationsTotal / divisor),
    };
  }, [reports.dailySeries.length, reports.week]);

  // Peak hours computed from active chat timestamps + evening stream profile
  const peakHours = useMemo(() => {
    const slots = [
      { hour: '۱۶ تا ۱۸', from: 16, to: 18, base: 140 },
      { hour: '۱۸ تا ۲۰', from: 18, to: 20, base: 290 },
      { hour: '۲۰ تا ۲۲', from: 20, to: 22, base: 480 },
      { hour: '۲۲ تا ۲۴', from: 22, to: 24, base: 620 },
      { hour: '۰۰ تا ۰۲', from: 0, to: 2, base: 410 },
      { hour: '۰۲ تا ۰۴', from: 2, to: 4, base: 165 },
    ];
    return slots.map((s) => {
      const liveHits = chatMessages.filter((m) => {
        const h = new Date(m.timestampMs).getHours();
        return h >= s.from && h < s.to;
      }).length;
      return {
        label: s.hour,
        count: s.base + liveHits * 18,
      };
    });
  }, [chatMessages]);

  const maxPeakHour = useMemo(
    () => Math.max(...peakHours.map((p) => p.count), 1),
    [peakHours]
  );

  const topCommands = useMemo(
    () => [...customCommands].sort((a, b) => b.usageCount - a.usageCount).slice(0, 5),
    [customCommands]
  );

  const topChatters = useMemo(
    () => [...leaderboard].sort((a, b) => b.messagesCount - a.messagesCount).slice(0, 5),
    [leaderboard]
  );

  const topDonors = useMemo(() => {
    const map = new Map<string, { name: string; total: number; count: number }>();
    for (const d of donations) {
      const prev = map.get(d.donorName) ?? { name: d.donorName, total: 0, count: 0 };
      prev.total += d.amount;
      prev.count += 1;
      map.set(d.donorName, prev);
    }
    return [...map.values()].sort((a, b) => b.total - a.total).slice(0, 5);
  }, [donations]);

  const handleDownloadCsv = () => {
    const csv = buildReportCsv(filteredDays);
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
      topChatters: topChatters.map((u) => ({
        username: u.username,
        messagesCount: u.messagesCount,
        points: u.points,
      })),
      topDonors,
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

  return (
    <div className="space-y-6">
      {/* Jalali Range Filter & CSV/JSON Export */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="glass-panel rounded-full p-1 inline-flex items-center gap-1 self-start">
          <Calendar className="w-3.5 h-3.5 text-[var(--accent-ink)] mr-2.5" />
          {(
            [
              { id: '7d', label: '۷ روز اخیر' },
              { id: '3d', label: '۳ روز اخیر' },
              { id: '1d', label: 'امروز' },
            ] as const
          ).map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => setRange(r.id)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold ${
                range === r.id ? 'amber-cta' : 'text-[var(--text-secondary)]'
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <GlassButton onClick={handleDownloadJson} className="text-xs">
            <FileJson className="w-4 h-4 text-[var(--accent-ink)]" />
            خروجی JSON
          </GlassButton>
          <AmberButton onClick={handleDownloadCsv} className="text-xs">
            <Download className="w-4 h-4" />
            خروجی CSV (تقویم جلالی)
          </AmberButton>
        </div>
      </div>

      {/* Period Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <GlassCard className="space-y-1">
          <div className="text-xs text-[var(--text-muted)]">جمع پیام‌ها</div>
          <div className="text-xl font-black tabular-nums">{formatFaNumber(totals.messages)}</div>
          <div className="text-[11px] text-[var(--success)] font-semibold">
            {reports.today.messagesDelta}
          </div>
        </GlassCard>
        <GlassCard className="space-y-1">
          <div className="text-xs text-[var(--text-muted)]">اجرای دستورها</div>
          <div className="text-xl font-black tabular-nums">{formatFaNumber(totals.commands)}</div>
          <div className="text-[11px] text-[var(--success)] font-semibold">
            {reports.today.commandsDelta}
          </div>
        </GlassCard>
        <GlassCard className="space-y-1">
          <div className="text-xs text-[var(--text-muted)]">دنبال‌کننده‌ی جدید</div>
          <div className="text-xl font-black text-[var(--success)] tabular-nums">
            +{formatFaNumber(totals.followers)}
          </div>
          <div className="text-[11px] text-[var(--text-muted)]">
            کل کانال {reports.today.followers == null ? '—' : formatFaNumber(reports.today.followers)} ({reports.today.followersDelta})
          </div>
        </GlassCard>
        <GlassCard className="space-y-1">
          <div className="text-xs text-[var(--text-muted)]">مجموع دونیت بازه</div>
          <div className="text-xl font-black text-[var(--accent-ink)] tabular-nums">
            {formatToman(totals.donations)}
          </div>
          <div className="text-[11px] text-[var(--success)] font-semibold">
            {reports.today.donationsDelta} نسبت به دوره‌ی قبل
          </div>
        </GlassCard>
      </div>

      {/* Interactive Metric Chart + Peak Hours */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <GlassCard className="lg:col-span-7 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-sm font-extrabold text-[var(--text-primary)] inline-flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-[var(--accent-ink)]" />
              روند {activeMetric.label} در بازه‌ی جلالی
            </div>
            <div className="flex flex-wrap gap-1">
              {(Object.keys(METRIC_META) as ChartMetric[]).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setMetric(k)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition-colors ${
                    metric === k
                      ? 'amber-cta'
                      : 'glass-panel text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {METRIC_META[k].label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-7 gap-2 items-end h-44 pt-3">
            {filteredDays.map((day) => {
              const val = day[metric];
              const h = Math.max(14, Math.round((val / maxMetricValue) * 100));
              return (
                <div key={day.jalaliDate} className="flex flex-col items-center gap-1.5 h-full justify-end">
                  <span className="text-[10px] font-bold tabular-nums text-center">
                    {activeMetric.isCurrency
                      ? `${formatFaNumber(Math.round(val / 1000))}هـ`
                      : formatFaNumber(val)}
                  </span>
                  <div className="w-full max-w-[40px] flex-1 flex items-end">
                    <div
                      className="w-full rounded-t-xl transition-all duration-300"
                      style={{
                        height: `${h}%`,
                        background: activeMetric.color,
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
          <div className="flex items-center justify-between gap-2">
            <div className="text-sm font-extrabold text-[var(--text-primary)] inline-flex items-center gap-2">
              <Clock className="w-4 h-4 text-[var(--accent-ink)]" />
              ساعت‌های اوج فعالیت چت
            </div>
            <span className="text-[11px] text-[var(--accent-ink)] font-bold">
              اوج: ۲۲ تا ۲۴
            </span>
          </div>

          <div className="space-y-2.5">
            {peakHours.map((slot) => {
              const pct = Math.max(12, Math.round((slot.count / maxPeakHour) * 100));
              const isPeak = slot.count === maxPeakHour;
              return (
                <div key={slot.label} className="space-y-1 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[var(--text-primary)] tabular-nums">
                      {slot.label}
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
                        background: isPeak
                          ? 'linear-gradient(90deg, #FFC966, #F5B544)'
                          : 'linear-gradient(90deg, rgba(139,124,246,0.75), rgba(245,181,68,0.6))',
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
      <GlassCard className="space-y-3">
        <div className="text-sm font-extrabold text-[var(--text-primary)] inline-flex items-center gap-2">
          <TrendingUp className="w-4 h-4 text-[var(--accent-ink)]" />
          مقایسه‌ی دوره‌ای (امروز در برابر میانگین هفته و کل ماه)
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          <div className="glass-panel rounded-2xl p-3.5 space-y-1.5">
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
              میانگین روزانه‌ی هفته: {formatFaNumber(weekDailyAvg.messages)} · کل ماه:{' '}
              {formatFaNumber(reports.month.messages)}
            </div>
          </div>

          <div className="glass-panel rounded-2xl p-3.5 space-y-1.5">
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
              میانگین روزانه‌ی هفته: {formatFaNumber(weekDailyAvg.commands)} · کل ماه:{' '}
              {formatFaNumber(reports.month.commandsRun)}
            </div>
          </div>

          <div className="glass-panel rounded-2xl p-3.5 space-y-1.5">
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
              میانگین هفته: {formatToman(weekDailyAvg.donations)} · ساعت تماشا امروز:{' '}
              {formatFaNumber(reports.today.watchHours)} ساعت ({reports.today.watchDelta})
            </div>
          </div>
        </div>
      </GlassCard>

      {/* Top Lists */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <GlassCard className="space-y-3">
          <div className="text-sm font-extrabold text-[var(--text-primary)] inline-flex items-center gap-2">
            <Terminal className="w-4 h-4 text-[var(--accent-ink)]" />
            پراستفاده‌ترین دستورها
          </div>
          <div className="space-y-2">
            {topCommands.map((cmd, idx) => (
              <div
                key={cmd.id}
                className="glass-panel rounded-xl px-3 py-2 flex items-center justify-between text-xs"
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

        <GlassCard className="space-y-3">
          <div className="text-sm font-extrabold text-[var(--text-primary)] inline-flex items-center gap-2">
            <Users className="w-4 h-4 text-[var(--accent-ink)]" />
            فعال‌ترین بیننده‌های چت
          </div>
          <div className="space-y-2">
            {topChatters.map((u, idx) => (
              <div
                key={u.username}
                className="glass-panel rounded-xl px-3 py-2 flex items-center justify-between text-xs"
              >
                <div className="min-w-0">
                  <div className="font-bold text-[var(--text-primary)] flex items-center gap-1.5">
                    <span className="text-[var(--accent-ink)] font-black tabular-nums">
                      #{formatFaNumber(idx + 1)}
                    </span>
                    <Bdi>{u.username}</Bdi>
                  </div>
                  <div className="text-[10px] text-[var(--text-muted)]">
                    {formatDurationMinutes(u.watchMinutes)}
                  </div>
                </div>
                <span className="text-[11px] font-bold text-[var(--accent-ink)] tabular-nums">
                  {formatFaNumber(u.messagesCount)} پیام
                </span>
              </div>
            ))}
          </div>
        </GlassCard>

        <GlassCard className="space-y-3">
          <div className="text-sm font-extrabold text-[var(--text-primary)] inline-flex items-center gap-2">
            <Crown className="w-4 h-4 text-[var(--accent-ink)]" />
            برترین حامیان دونیت
          </div>
          <div className="space-y-2">
            {topDonors.map((d, idx) => (
              <div
                key={d.name}
                className="glass-panel rounded-xl px-3 py-2 flex items-center justify-between text-xs"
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
      <GlassCard className="overflow-x-auto">
        <table className="w-full text-xs sm:text-sm">
          <thead>
            <tr className="text-[var(--text-muted)] border-b border-[var(--border-subtle)] text-right">
              <th className="py-3 px-2">تاریخ جلالی</th>
              <th className="py-3 px-2">روز</th>
              <th className="py-3 px-2">پیام‌ها</th>
              <th className="py-3 px-2">دستورها</th>
              <th className="py-3 px-2">فالوور جدید</th>
              <th className="py-3 px-2">دونیت</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-subtle)]">
            {filteredDays.map((d) => (
              <tr key={d.jalaliDate} className="hover:bg-[var(--bg-elevated)]">
                <td className="py-3 px-2 font-semibold tabular-nums">{d.jalaliDate}</td>
                <td className="py-3 px-2">{d.label}</td>
                <td className="py-3 px-2 tabular-nums">{formatFaNumber(d.messages)}</td>
                <td className="py-3 px-2 tabular-nums">{formatFaNumber(d.commands)}</td>
                <td className="py-3 px-2 text-[var(--success)] tabular-nums">
                  +{formatFaNumber(d.newFollowers)}
                </td>
                <td className="py-3 px-2 font-bold text-[var(--accent-ink)] tabular-nums">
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
