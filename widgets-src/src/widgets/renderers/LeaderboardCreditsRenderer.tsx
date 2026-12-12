import React, { useEffect, useState } from 'react';
import { Flame, Medal, Trophy } from 'lucide-react';
import type {
  EndCreditsSettings,
  LeaderboardSettings,
  WidgetConfig,
  WidgetEventSource,
} from '../../contract/types';
import { SAMPLE_TOP_CHATTERS, SAMPLE_TOP_DONATORS } from '../../simulator/sample-data';
import { formatFaCurrency, formatFaNumber, hexToRgba } from '../../utils/format';
import { WidgetFrame } from '../shared/WidgetFrame';

const MEDAL_COLORS = ['#FFC24B', '#CBD5E1', '#D97745'];

export const LeaderboardRenderer: React.FC<{
  config: WidgetConfig<'top-donators' | 'top-chatters' | 'points-streak-leaderboard'>;
  eventSource?: WidgetEventSource;
  isPreview?: boolean;
}> = ({ config, eventSource, isPreview = false }) => {
  const settings = config.settings as LeaderboardSettings;
  // Sample rows are preview-only; in OBS the real snapshot fills this.
  const [donators, setDonators] = useState(isPreview ? SAMPLE_TOP_DONATORS : []);
  const [chatters, setChatters] = useState(isPreview ? SAMPLE_TOP_CHATTERS : []);
  const [showStreak, setShowStreak] = useState(false);

  useEffect(() => {
    if (config.type !== 'points-streak-leaderboard' || !settings.rotateBetweenPointsAndStreak) return;
    const t = window.setInterval(() => setShowStreak((s) => !s), (settings.rotateIntervalSec ?? 8) * 1000);
    return () => window.clearInterval(t);
  }, [config.type, settings.rotateBetweenPointsAndStreak, settings.rotateIntervalSec]);

  useEffect(() => {
    if (!eventSource) return;
    return eventSource.subscribe((ev) => {
      if (ev.type === 'control_signal' && ev.data.action === 'leaderboard_snapshot') {
        if (Array.isArray(ev.data.donators)) setDonators(ev.data.donators as typeof donators);
        if (Array.isArray(ev.data.chatters)) setChatters(ev.data.chatters as typeof chatters);
      } else if (config.type === 'top-donators' && ev.type === 'donation') {
        const amt = Number(ev.data.amount ?? 0);
        setDonators((prev) => {
          const idx = prev.findIndex((r) => r.name === ev.actor.displayName);
          const next = [...prev];
          if (idx >= 0) {
            next[idx] = { ...next[idx], amount: (next[idx].amount ?? 0) + amt };
          } else {
            next.push({ name: ev.actor.displayName, amount: amt });
          }
          return next.sort((a, b) => (b.amount ?? 0) - (a.amount ?? 0));
        });
      } else if (config.type !== 'top-donators' && ev.type === 'chat_message') {
        setChatters((prev) => {
          const idx = prev.findIndex((r) => r.name === ev.actor.displayName);
          const next = [...prev];
          if (idx >= 0) {
            next[idx] = {
              ...next[idx],
              messages: (next[idx].messages ?? 0) + 1,
              points: (next[idx].points ?? 0) + 25,
            };
          } else {
            next.push({ name: ev.actor.displayName, messages: 1, points: 25, streakDays: 1 });
          }
          return next.sort((a, b) => (b.points ?? 0) - (a.points ?? 0));
        });
      }
    });
  }, [eventSource, config.type]);

  const rows =
    config.type === 'top-donators'
      ? donators.slice(0, settings.limit)
      : showStreak
        ? [...chatters].sort((a, b) => (b.streakDays ?? 0) - (a.streakDays ?? 0)).slice(0, settings.limit)
        : chatters.slice(0, settings.limit);

  const headerTitle =
    config.type === 'top-donators'
      ? 'تاپ دونیتورها'
      : config.type === 'top-chatters'
        ? 'تاپ چترها'
        : showStreak
          ? 'رکورد استریک روزانه'
          : 'لیدربورد امتیاز پاتوق';

  const periodFa: Record<LeaderboardSettings['period'], string> = {
    today: 'امروز',
    week: 'این هفته',
    month: 'این ماه',
    all: 'کل',
  };

  return (
    <WidgetFrame design={config.design} style={{ width: 340 }}>
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2 pb-1.5 border-b" style={{ borderColor: hexToRgba(config.design.colors.border, 0.4) }}>
          <div className="flex items-center gap-1.5 font-extrabold text-[0.8em]">
            {showStreak ? (
              <Flame className="w-4 h-4" style={{ color: config.design.colors.accent }} />
            ) : (
              <Trophy className="w-4 h-4" style={{ color: config.design.colors.accent }} />
            )}
            <span>{headerTitle}</span>
          </div>
          <span className="text-[0.64em]" style={{ color: config.design.colors.muted }}>
            {periodFa[settings.period]}
          </span>
        </div>

        <div className="space-y-1.5">
          {rows.length === 0 && (
            <div className="text-center py-3 text-[0.72em]" style={{ color: config.design.colors.muted }}>
              هنوز داده‌ای برای نمایش نیست
            </div>
          )}
          {rows.map((row, idx) => {
            const isFirst = idx === 0 && settings.highlightFirst;
            return (
              <div
                key={row.name}
                className="flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 transition-all duration-300"
                style={{
                  backgroundColor: isFirst
                    ? hexToRgba(config.design.colors.accent, 0.14)
                    : hexToRgba(config.design.colors.text, 0.04),
                  border: isFirst ? `1px solid ${hexToRgba(config.design.colors.accent, 0.45)}` : undefined,
                  fontSize: '0.74em',
                }}
              >
                <div className="flex items-center gap-2 min-w-0">
                  {settings.showMedals && idx < 3 ? (
                    <Medal className="w-4 h-4 shrink-0" style={{ color: MEDAL_COLORS[idx] }} />
                  ) : (
                    <span className="w-4 text-center font-bold tabular-nums" style={{ color: config.design.colors.muted }}>
                      {formatFaNumber(idx + 1)}
                    </span>
                  )}
                  <span className="font-bold truncate bidi-isolate">{row.name}</span>
                </div>
                <span className="font-extrabold tabular-nums shrink-0" style={{ color: isFirst ? config.design.colors.accent : config.design.colors.text }}>
                  {config.type === 'top-donators'
                    ? formatFaCurrency(row.amount ?? 0)
                    : config.type === 'top-chatters'
                      ? `${formatFaNumber(row.messages ?? 0)} پیام`
                      : showStreak
                        ? `${formatFaNumber(row.streakDays ?? 0)} روز`
                        : `${formatFaNumber(row.points ?? 0)} امتیاز`}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </WidgetFrame>
  );
};

export const EndCreditsRenderer: React.FC<{
  config: WidgetConfig<'end-credits'>;
  eventSource?: WidgetEventSource;
  isPreview?: boolean;
}> = ({ config, eventSource, isPreview = false }) => {
  const settings = config.settings as EndCreditsSettings;
  const [cycleKey, setCycleKey] = useState(0);
  const [realSections, setRealSections] = useState<Record<string, string[]> | null>(null);

  useEffect(() => {
    if (!eventSource) return;
    return eventSource.subscribe((ev) => {
      if (ev.type === 'control_signal' && ev.data.action === 'restart_credits') {
        setCycleKey((k) => k + 1);
      }
      if (ev.type === 'control_signal' && ev.data.action === 'credits_snapshot' && ev.data.sections) {
        setRealSections(ev.data.sections as Record<string, string[]>);
      }
    });
  }, [eventSource]);

  const sampleSections = [
    { key: 'donations' as const, title: 'حامیان دونیت', names: SAMPLE_TOP_DONATORS.slice(0, 5).map((d) => `${d.name} · ${formatFaCurrency(d.amount ?? 0)}`) },
    { key: 'subs' as const, title: 'سابسکرایبرهای پاتوق', names: ['سارا_گیمر', 'night_owl_fa', 'کیان‌پلی', 'مریم'] },
    { key: 'followers' as const, title: 'فالوورهای تازه', names: ['پرهام', 'رضا_تهران', 'نیلوفر', 'آرمان'] },
    { key: 'raids' as const, title: 'ریدهای امشب', names: ['نیلوفر (۳۴ نفر)', 'کیان‌پلی (۱۸ نفر)'] },
  ];
  const sections = (realSections
    ? sampleSections.map((s) => ({ ...s, names: realSections[s.key] ?? [] }))
    : isPreview
      ? sampleSections
      : sampleSections.map((s) => ({ ...s, names: [] as string[] }))
  ).filter((s) => settings.includeSections.includes(s.key) && (isPreview || s.names.length > 0));

  const durationSec = Math.max(8, Math.round(420 / Math.max(15, settings.scrollSpeed)));

  return (
    <WidgetFrame design={config.design} style={{ width: 380, height: 280, overflow: 'hidden' }}>
      <div
        key={cycleKey}
        className="text-center space-y-5"
        style={{
          animation: `pb-credits-scroll ${durationSec}s linear infinite`,
        }}
      >
        <div>
          <div className="font-black text-[1.05em]" style={{ color: config.design.colors.accent }}>{settings.title}</div>
          <div className="text-[0.7em] mt-1" style={{ color: config.design.colors.muted }}>{settings.introText}</div>
        </div>

        {sections.length === 0 && (
          <div className="text-[0.72em]" style={{ color: config.design.colors.muted }}>
            هنوز نامی برای تیتراژ نیست
          </div>
        )}
        {sections.map((sec) => (
          <div key={sec.key} className="space-y-1">
            <div className="text-[0.76em] font-extrabold" style={{ color: config.design.colors.accent }}>{sec.title}</div>
            {sec.names.map((n, i) => (
              <div key={i} className="text-[0.72em] bidi-isolate">{n}</div>
            ))}
          </div>
        ))}

        <div className="text-[0.76em] font-bold pt-2" style={{ color: config.design.colors.muted }}>
          {settings.outroText}
        </div>
      </div>
      <style>{`
        @keyframes pb-credits-scroll {
          0% { transform: translateY(70%); }
          100% { transform: translateY(-105%); }
        }
      `}</style>
    </WidgetFrame>
  );
};
