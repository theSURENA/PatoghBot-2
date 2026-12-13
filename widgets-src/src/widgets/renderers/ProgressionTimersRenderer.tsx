import React, { useEffect, useState } from 'react';
import { Flame, Pause, Sparkles, Timer } from 'lucide-react';
import type {
  CountdownSettings,
  HypeTrainSettings,
  SubathonTimerSettings,
  WidgetConfig,
  WidgetEventSource,
} from '../../contract/types';
import { formatDurationHMS, formatFaNumber, formatTimeClock, hexToRgba } from '../../utils/format';
import { WidgetFrame } from '../shared/WidgetFrame';
import { computeHypeTrainPoints, computeSubathonAddedSeconds } from '../shared/logic';

export const HypeTrainRenderer: React.FC<{
  config: WidgetConfig<'hype-train'>;
  eventSource?: WidgetEventSource;
  isPreview?: boolean;
}> = ({ config, eventSource, isPreview = false }) => {
  const settings = config.settings as HypeTrainSettings;
  // Batch 18: the seeded points/names are preview-only; live starts
  // at zero with no contributors until real events arrive.
  const [points, setPoints] = useState(isPreview ? 760 : 0);
  const [remainingSec, setRemainingSec] = useState(settings.durationSec);
  const [contributors, setContributors] = useState<string[]>(
    isPreview ? ['سارا_گیمر', 'امیررضا', 'night_owl_fa'] : [],
  );

  useEffect(() => {
    setRemainingSec(settings.durationSec);
  }, [settings.durationSec]);

  useEffect(() => {
    if (!eventSource) return;
    return eventSource.subscribe((ev) => {
      if (ev.type === 'control_signal' && ev.data.action === 'clear_scene') {
        setPoints(0);
        setContributors([]);
        return;
      }
      const pts = computeHypeTrainPoints(ev, settings.pointsPerEvent);
      if (pts <= 0) return;
      setPoints((p) => p + pts);
      setRemainingSec(settings.durationSec);
      setContributors((prev) =>
        prev.includes(ev.actor.displayName) ? prev : [ev.actor.displayName, ...prev].slice(0, 5)
      );
    });
  }, [eventSource, settings.pointsPerEvent, settings.durationSec]);

  useEffect(() => {
    const t = window.setInterval(() => {
      setRemainingSec((r) => (r > 0 ? r - 1 : 0));
    }, 1000);
    return () => window.clearInterval(t);
  }, []);

  const thresholds = settings.levelThresholds;
  let level = 1;
  let prevThreshold = 0;
  let nextThreshold = thresholds[0];
  for (let i = 0; i < thresholds.length; i++) {
    if (points >= thresholds[i]) {
      level = Math.min(5, i + 2);
      prevThreshold = thresholds[i];
      nextThreshold = thresholds[Math.min(4, i + 1)];
    } else {
      nextThreshold = thresholds[i];
      break;
    }
  }

  const levelSpan = Math.max(1, nextThreshold - prevThreshold);
  const pct = points >= thresholds[4]
    ? 100
    : Math.max(0, Math.min(100, Math.round(((points - prevThreshold) / levelSpan) * 100)));

  const levelColors = ['#B5F23D', '#3DDC84', '#4CC3FF', '#FFC24B', '#FF5C5C'];
  const levelColor = levelColors[level - 1] ?? config.design.colors.accent;

  return (
    <WidgetFrame design={config.design} style={{ width: 390 }}>
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-black text-[0.86em]">
            <Flame className="w-4 h-4 shrink-0" style={{ color: levelColor }} />
            <span>هایپ‌ترین · سطح {formatFaNumber(level)}</span>
          </div>
          <span className="text-[0.72em] font-bold tabular-nums" style={{ color: levelColor }}>
            {formatDurationHMS(remainingSec).slice(3)}
          </span>
        </div>

        <div className="h-3.5 w-full rounded-full overflow-hidden" style={{ backgroundColor: hexToRgba(config.design.colors.text, 0.12) }}>
          <div
            className="h-full transition-all duration-400 rounded-full"
            style={{ width: `${pct}%`, backgroundColor: levelColor }}
          />
        </div>

        <div className="flex items-center justify-between gap-2 text-[0.66em]" style={{ color: config.design.colors.muted }}>
          <span className="truncate">مشارکت: {contributors.join('، ') || 'منتظر حمایت'}</span>
          <span className="font-bold tabular-nums shrink-0" style={{ color: config.design.colors.text }}>
            {formatFaNumber(pct)}٪
          </span>
        </div>
      </div>
    </WidgetFrame>
  );
};

export const SubathonTimerRenderer: React.FC<{
  config: WidgetConfig<'subathon-timer'>;
  eventSource?: WidgetEventSource;
}> = ({ config, eventSource }) => {
  const settings = config.settings as SubathonTimerSettings;
  const [secondsLeft, setSecondsLeft] = useState(settings.initialSeconds);
  const [lastAdded, setLastAdded] = useState<number | null>(null);

  useEffect(() => {
    setSecondsLeft(settings.initialSeconds);
  }, [settings.initialSeconds]);

  useEffect(() => {
    if (!eventSource) return;
    return eventSource.subscribe((ev) => {
      if (ev.type === 'control_signal' && typeof ev.data.adjustSeconds === 'number') {
        const delta = Number(ev.data.adjustSeconds);
        setSecondsLeft((s) => Math.max(0, Math.min(settings.maxSeconds, s + delta)));
        return;
      }
      const add = computeSubathonAddedSeconds(ev, settings.rules);
      if (add <= 0) return;
      setSecondsLeft((s) => Math.min(settings.maxSeconds, s + add));
      setLastAdded(add);
      setTimeout(() => setLastAdded(null), 1800);
    });
  }, [eventSource, settings.rules, settings.maxSeconds]);

  useEffect(() => {
    if (settings.paused) return;
    const t = window.setInterval(() => {
      setSecondsLeft((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => window.clearInterval(t);
  }, [settings.paused]);

  const isLow = secondsLeft > 0 && secondsLeft <= settings.lowTimeAlertSec;
  const ended = secondsLeft === 0;

  return (
    <WidgetFrame design={config.design} style={{ minWidth: 280 }}>
      <div className="text-center space-y-1">
        <div className="flex items-center justify-center gap-1.5 text-[0.65em] font-bold" style={{ color: config.design.colors.muted }}>
          <Timer className="w-3.5 h-3.5" style={{ color: config.design.colors.accent }} />
          <span>تایمر ساباتون</span>
          {settings.paused && (
            <span className="inline-flex items-center gap-0.5 text-[#FFC24B]">
              <Pause className="w-3 h-3" />
              متوقف
            </span>
          )}
        </div>

        <div
          className={`font-black text-[1.85em] tabular-nums tracking-tight ${isLow ? 'animate-[pb-idle-pulse_1s_ease-in-out_infinite]' : ''}`}
          style={{ color: isLow || ended ? '#FF5C5C' : config.design.colors.text }}
        >
          {ended ? settings.endText : formatDurationHMS(secondsLeft)}
        </div>

        {lastAdded !== null && (
          <div className="text-[0.68em] font-extrabold tabular-nums" style={{ color: config.design.colors.accent }}>
            +{formatFaNumber(lastAdded)} ثانیه اضافه شد!
          </div>
        )}
      </div>
    </WidgetFrame>
  );
};

export const CountdownRenderer: React.FC<{
  config: WidgetConfig<'countdown'>;
}> = ({ config }) => {
  const settings = config.settings as CountdownSettings;
  const [remaining, setRemaining] = useState(settings.durationSec);
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    setRemaining(settings.durationSec);
  }, [settings.durationSec, settings.mode]);

  useEffect(() => {
    const t = window.setInterval(() => {
      setNow(new Date());
      setRemaining((r) => (r > 0 ? r - 1 : 0));
    }, 1000);
    return () => window.clearInterval(t);
  }, []);

  const headline = settings.texts[settings.mode];

  return (
    <WidgetFrame
      design={config.design}
      style={{ minWidth: 380, maxWidth: 620, position: 'relative', overflow: 'hidden' }}
    >
      {settings.animatedBackdrop && (
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none opacity-20"
          style={{
            background: `radial-gradient(circle at 20% 30%, ${config.design.colors.accent}, transparent 55%), radial-gradient(circle at 80% 70%, #4CC3FF, transparent 50%)`,
          }}
        />
      )}
      <div className="relative text-center space-y-2.5">
        <div className="inline-flex items-center gap-1.5 text-[0.66em] font-bold" style={{ color: config.design.colors.accent }}>
          <Sparkles className="w-3.5 h-3.5" />
          <span>{settings.mode === 'starting' ? 'شروع استریم' : settings.mode === 'brb' ? 'استراحت کوتاه' : 'پایان استریم'}</span>
        </div>

        <div className="font-black text-[1.05em] leading-snug">{headline}</div>

        {settings.mode === 'starting' && (
          <div className="font-black text-[2.1em] tabular-nums" style={{ color: config.design.colors.accent }}>
            {formatDurationHMS(remaining)}
          </div>
        )}

        {settings.subMessage && (
          <div className="text-[0.72em]" style={{ color: config.design.colors.muted }}>
            {settings.subMessage}
          </div>
        )}

        {settings.showCurrentClock && (
          <div className="text-[0.64em] tabular-nums pt-1" style={{ color: config.design.colors.muted }}>
            ساعت فعلی: {formatTimeClock(now, true)}
          </div>
        )}
      </div>
    </WidgetFrame>
  );
};
