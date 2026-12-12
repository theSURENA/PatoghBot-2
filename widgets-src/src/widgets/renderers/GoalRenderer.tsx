import React, { useEffect, useState } from 'react';
import { Sparkles } from 'lucide-react';
import type { GoalSettings, WidgetConfig, WidgetEventSource } from '../../contract/types';
import { formatFaCurrency, formatFaNumber, hexToRgba, interpolateTemplate } from '../../utils/format';
import { WidgetFrame, gradientToCss } from '../shared/WidgetFrame';

type GoalWidgetType = 'donation-goal' | 'follower-goal' | 'subscriber-goal' | 'kicks-goal';

export const GoalRenderer: React.FC<{
  config: WidgetConfig<GoalWidgetType>;
  eventSource?: WidgetEventSource;
  isPreview?: boolean;
}> = ({ config, eventSource, isPreview = false }) => {
  const settings = config.settings as GoalSettings;
  // Batch 19: live render never seeds from config defaults (640/58/…)
  // — those are editor-preview samples. Live starts unknown (null →
  // «—») until the server snapshot arrives; a null snapshot current
  // (follower count not fetched yet) stays unknown, never the sample.
  const [liveCurrent, setLiveCurrent] = useState<number | null>(isPreview ? settings.current : null);
  const [liveTarget, setLiveTarget] = useState(settings.target);
  const [liveTitle, setLiveTitle] = useState(settings.titleTemplate);

  useEffect(() => {
    if (isPreview) setLiveCurrent(settings.current);
    setLiveTarget(settings.target);
    setLiveTitle(settings.titleTemplate);
  }, [isPreview, settings.current, settings.target, settings.titleTemplate]);

  useEffect(() => {
    if (!eventSource) return;
    return eventSource.subscribe((ev) => {
      if (ev.type === 'control_signal' && ev.data.action === 'clear_scene') {
        setLiveCurrent(settings.startValue);
        return;
      }
      if (ev.type === 'goal_update') {
        if (typeof ev.data.current === 'number') setLiveCurrent(ev.data.current);
        else if (ev.data.current === null && !isPreview) setLiveCurrent(null);
        if (typeof ev.data.target === 'number' && ev.data.target > 0) setLiveTarget(ev.data.target);
        if (typeof ev.data.title === 'string' && ev.data.title) setLiveTitle(ev.data.title);
      } else if (config.type === 'donation-goal' && ev.type === 'donation') {
        const amt = Number(ev.data.amount ?? 0);
        setLiveCurrent((c) => (c ?? 0) + amt);
      } else if (config.type === 'follower-goal' && ev.type === 'follow') {
        setLiveCurrent((c) => (c ?? 0) + 1);
      } else if (config.type === 'subscriber-goal' && (ev.type === 'subscribe' || ev.type === 'gift_sub')) {
        const cnt = ev.type === 'gift_sub' ? Math.max(1, Number(ev.data.count ?? 1)) : 1;
        setLiveCurrent((c) => (c ?? 0) + cnt);
      } else if (config.type === 'kicks-goal' && ev.type === 'kicks') {
        const cnt = Number(ev.data.count ?? 0);
        setLiveCurrent((c) => (c ?? 0) + cnt);
      }
    });
  }, [eventSource, config.type, settings.startValue]);

  // Auto-advance to next goal if completed
  useEffect(() => {
    if (settings.autoNextGoal && liveCurrent !== null && liveCurrent >= liveTarget && settings.nextGoals.length > 0) {
      const t = window.setTimeout(() => {
        const next = settings.nextGoals[0];
        if (next) {
          setLiveTarget(next.target);
          setLiveTitle(next.title);
        }
      }, 2800);
      return () => window.clearTimeout(t);
    }
  }, [liveCurrent, liveTarget, settings.autoNextGoal, settings.nextGoals]);

  const currentNum = liveCurrent ?? 0;
  const denom = Math.max(1, liveTarget - settings.startValue);
  const rawPct = liveCurrent === null ? 0 : Math.max(0, Math.min(100, ((currentNum - settings.startValue) / denom) * 100));
  const completed = liveCurrent !== null && currentNum >= liveTarget;
  const remaining = Math.max(0, liveTarget - currentNum);

  const isDonation = config.type === 'donation-goal';
  const accent =
    config.type === 'kicks-goal' && settings.useKickBrandColor
      ? '#53FC18'
      : config.design.colors.progress || config.design.colors.accent;

  const progressBg = gradientToCss(config.design.progressGradient) ?? accent;

  const title = interpolateTemplate(liveTitle, {
    goal: liveTarget,
    current: currentNum,
    percent: Math.round(rawPct),
  });

  const periodLabels: Record<GoalSettings['period'], string> = {
    today: 'امروز',
    week: 'این هفته',
    month: 'این ماه',
    all: 'کل',
  };

  const sourceLabels: Record<'donofa' | 'reymit' | 'manual', string> = {
    donofa: 'دونوفا',
    reymit: 'ریمیت',
    manual: 'دستی',
  };

  const renderBar = () => {
    if (settings.barStyle === 'segmented') {
      const segments = 12;
      const filledSegments = Math.round((rawPct / 100) * segments);
      return (
        <div className="grid grid-cols-12 gap-1 h-4">
          {Array.from({ length: segments }).map((_, i) => (
            <div
              key={i}
              className="rounded-sm transition-all duration-300"
              style={{
                background: i < filledSegments ? progressBg : hexToRgba(config.design.colors.text, 0.12),
              }}
            />
          ))}
        </div>
      );
    }

    const radius = settings.barStyle === 'capsule' ? 999 : 6;
    return (
      <div
        className="w-full overflow-hidden relative"
        style={{
          height: settings.barStyle === 'wave' ? 20 : 14,
          borderRadius: radius,
          backgroundColor: hexToRgba(config.design.colors.text, 0.12),
        }}
      >
        <div
          className="h-full transition-all duration-500 relative overflow-hidden"
          style={{
            width: `${rawPct}%`,
            borderRadius: radius,
            background: progressBg,
          }}
        >
          {settings.barStyle === 'wave' && (
            <div
              aria-hidden="true"
              className="absolute inset-0 opacity-30"
              style={{
                backgroundImage:
                  'repeating-linear-gradient(45deg, rgba(255,255,255,0.35) 0 10px, transparent 10px 20px)',
              }}
            />
          )}
        </div>
      </div>
    );
  };

  return (
    <WidgetFrame
      design={config.design}
      style={{
        minWidth: 340,
        width: config.design.shape.widthMode === 'auto' ? 420 : undefined,
      }}
    >
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-3">
          <div className="font-bold text-[0.88em] truncate">{title}</div>
          <div className="flex items-center gap-2 text-[0.65em] shrink-0" style={{ color: config.design.colors.muted }}>
            <span>{periodLabels[settings.period]}</span>
            {isDonation && settings.showSourceBadge && settings.source && (
              <>
                <span aria-hidden="true">·</span>
                <span>{sourceLabels[settings.source]}</span>
              </>
            )}
          </div>
        </div>

        {renderBar()}

        <div className="flex items-center justify-between gap-3 text-[0.72em] tabular-nums">
          <div className="font-bold">
            {liveCurrent === null ? '—' : isDonation ? formatFaCurrency(currentNum) : formatFaNumber(currentNum)}
            <span className="mx-1.5 font-normal" style={{ color: config.design.colors.muted }}>
              از {isDonation ? formatFaCurrency(liveTarget) : formatFaNumber(liveTarget)}
            </span>
          </div>
          <div className="flex items-center gap-2">
            {settings.showRemaining && !completed && (
              <span style={{ color: config.design.colors.muted }}>
                باقی‌مانده: {isDonation ? formatFaCurrency(remaining) : formatFaNumber(remaining)}
              </span>
            )}
            {settings.showPercent && (
              <span className="font-extrabold" style={{ color: accent }}>
                {formatFaNumber(Math.round(rawPct))}٪
              </span>
            )}
          </div>
        </div>

        {completed && settings.celebrateOnComplete && (
          <div
            className="flex items-center justify-center gap-1.5 text-[0.72em] font-extrabold pt-1 animate-[pb-idle-pulse_1.4s_ease-in-out_infinite]"
            style={{ color: accent }}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{settings.celebrateText}</span>
          </div>
        )}
      </div>
    </WidgetFrame>
  );
};
