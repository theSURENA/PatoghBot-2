import React, { useMemo, useState } from 'react';
import { BarChart3, Calendar, Download } from 'lucide-react';
import { usePatogh } from '../context/PatoghContext';
import { buildReportCsv, formatFaNumber, formatToman } from '../utils/formatters';
import { AmberButton, GlassCard } from '../components/ui/GlassPrimitives';

type RangePreset = '7d' | '3d' | '1d';

export function ReportsPage() {
  const { reports, showToast } = usePatogh();
  const [range, setRange] = useState<RangePreset>('7d');

  const filteredDays = useMemo(() => {
    if (range === '1d') return reports.dailySeries.slice(-1);
    if (range === '3d') return reports.dailySeries.slice(-3);
    return reports.dailySeries;
  }, [range, reports.dailySeries]);

  const maxMessages = useMemo(
    () => Math.max(...filteredDays.map((d) => d.messages), 1),
    [filteredDays]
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

  return (
    <div className="space-y-6">
      {/* Jalali Range Filter & CSV Export */}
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

        <AmberButton onClick={handleDownloadCsv} className="text-xs self-start sm:self-auto">
          <Download className="w-4 h-4" />
          خروجی CSV (تقویم جلالی)
        </AmberButton>
      </div>

      {/* Period Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <GlassCard className="space-y-1">
          <div className="text-xs text-[var(--text-muted)]">جمع پیام‌ها</div>
          <div className="text-xl font-black tabular-nums">{formatFaNumber(totals.messages)}</div>
        </GlassCard>
        <GlassCard className="space-y-1">
          <div className="text-xs text-[var(--text-muted)]">اجرای دستورها</div>
          <div className="text-xl font-black tabular-nums">{formatFaNumber(totals.commands)}</div>
        </GlassCard>
        <GlassCard className="space-y-1">
          <div className="text-xs text-[var(--text-muted)]">دنبال‌کننده‌ی جدید</div>
          <div className="text-xl font-black text-emerald-400 tabular-nums">
            +{formatFaNumber(totals.followers)}
          </div>
        </GlassCard>
        <GlassCard className="space-y-1">
          <div className="text-xs text-[var(--text-muted)]">مجموع دونیت بازه</div>
          <div className="text-xl font-black text-[var(--accent-ink)] tabular-nums">
            {formatToman(totals.donations)}
          </div>
        </GlassCard>
      </div>

      {/* Chart */}
      <GlassCard className="space-y-4">
        <div className="text-sm font-extrabold text-[var(--text-primary)] inline-flex items-center gap-2">
          <BarChart3 className="w-4 h-4 text-[var(--accent-ink)]" />
          روند پیام‌ها در بازه‌ی جلالی انتخاب‌شده
        </div>
        <div className="grid grid-cols-7 gap-2 items-end h-40 pt-3">
          {filteredDays.map((day) => {
            const h = Math.max(16, Math.round((day.messages / maxMessages) * 100));
            return (
              <div key={day.jalaliDate} className="flex flex-col items-center gap-1.5 h-full justify-end">
                <span className="text-[10px] font-bold tabular-nums">
                  {formatFaNumber(day.messages)}
                </span>
                <div className="w-full max-w-[40px] flex-1 flex items-end">
                  <div
                    className="w-full rounded-t-xl"
                    style={{
                      height: `${h}%`,
                      background: 'linear-gradient(180deg, #FFC966, #F5B544)',
                    }}
                  />
                </div>
                <span className="text-[11px] text-[var(--text-muted)]">{day.label}</span>
              </div>
            );
          })}
        </div>
      </GlassCard>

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
                <td className="py-3 px-2 text-emerald-400 tabular-nums">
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
