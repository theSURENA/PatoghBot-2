import React, { useEffect, useRef, useState } from 'react';
import { BuiltinMediaArtwork } from '../../design-system/media';
import { playWidgetSound, speakTts } from '../../design-system/sound';
import type {
  AlertsSettings,
  RedeemAlertSettings,
  WidgetConfig,
  WidgetEvent,
  WidgetEventSource,
} from '../../contract/types';
import { formatFaCurrency, formatFaNumber, hexToRgba, interpolateTemplate } from '../../utils/format';
import { WidgetFrame } from '../shared/WidgetFrame';
import { resolveDonationTier, shouldTriggerAlertForEvent } from '../shared/logic';

export interface RendererProps<T extends WidgetConfig['type']> {
  config: WidgetConfig<T>;
  eventSource?: WidgetEventSource;
  isPreview?: boolean;
  allowSound?: boolean;
}

interface QueuedAlert {
  id: string;
  title: string;
  subtitle: string;
  mediaSource: string;
  mediaUrl: string | null;
  soundSource: string;
  soundUrl: string | null;
  holdMs: number;
  accentColor: string;
  compact: boolean;
  priority: number;
  ttsText?: string;
}

export const AlertsRenderer: React.FC<RendererProps<'alerts'>> = ({
  config,
  eventSource,
  isPreview = false,
  allowSound = true,
}) => {
  const settings = config.settings as AlertsSettings;
  const [queue, setQueue] = useState<QueuedAlert[]>([]);
  const [active, setActive] = useState<QueuedAlert | null>(() =>
    isPreview
      ? {
          id: 'preview_seed',
          title: interpolateTemplate(settings.events.donation.titleTemplate, {
            name: 'سارا_گیمر',
            amount: 200000,
          }),
          subtitle: 'دمت گرم، ادامه بده! امشب استریم عالیه',
          mediaSource: settings.events.donation.mediaSource,
          mediaUrl: settings.events.donation.mediaUrl,
          soundSource: settings.events.donation.soundSource,
          soundUrl: settings.events.donation.soundUrl,
          holdMs: settings.events.donation.holdMs,
          accentColor: config.design.colors.accent,
          compact: false,
          priority: 0,
        }
      : null
  );
  const [phase, setPhase] = useState<'enter' | 'idle' | 'exit'>('idle');
  const timersRef = useRef<number[]>([]);

  const clearTimers = () => {
    timersRef.current.forEach((t) => window.clearTimeout(t));
    timersRef.current = [];
  };

  useEffect(() => {
    if (!eventSource) return;
    const unsub = eventSource.subscribe((ev: WidgetEvent) => {
      if (ev.type === 'control_signal') {
        const act = ev.data.action;
        if (act === 'dismiss_alert') {
          setPhase('exit');
          const t = window.setTimeout(() => setActive(null), config.design.animation.exitMs);
          timersRef.current.push(t);
        } else if (act === 'clear_scene') {
          clearTimers();
          setQueue([]);
          setActive(null);
        }
        return;
      }

      const check = shouldTriggerAlertForEvent(ev, settings);
      if (!check.show || !check.ruleKey) return;
      const rule = settings.events[check.ruleKey];

      const amount = Number(ev.data.amount ?? 0);
      const count = Number(ev.data.count ?? ev.data.viewers ?? 1);
      const months = Number(ev.data.months ?? 1);
      const msg = String(ev.data.message ?? '');
      const reward = String(ev.data.rewardTitle ?? '');

      const tier = ev.type === 'donation' ? resolveDonationTier(amount, settings.tiers) : null;

      const ctx = {
        name: ev.actor.displayName,
        amount,
        message: msg,
        reward,
        count,
        months,
        channel: ev.channel.displayName,
      };

      const item: QueuedAlert = {
        id: ev.id,
        title: interpolateTemplate(rule.titleTemplate, ctx),
        subtitle: interpolateTemplate(rule.subtitleTemplate, ctx),
        mediaSource: tier ? tier.mediaSource : rule.mediaSource,
        mediaUrl: tier ? tier.mediaUrl : rule.mediaUrl,
        soundSource: tier ? tier.soundSource : rule.soundSource,
        soundUrl: tier ? tier.soundUrl : rule.soundUrl,
        holdMs: rule.holdMs || config.design.animation.holdMs,
        accentColor: tier ? tier.accentColor : config.design.colors.accent,
        compact: check.compact,
        priority: ev.type === 'donation' ? amount : 1,
        ttsText:
          settings.tts.enabled && msg
            ? settings.tts.mode === 'message_only'
              ? msg
              : `${ev.actor.displayName} گفت: ${msg}`
            : undefined,
      };

      if (config.design.animation.queueMode === 'replace') {
        setQueue([]);
        setActive(item);
      } else {
        setQueue((prev) => {
          const next = [...prev, item];
          if (settings.queuePriority === 'donation_amount') {
            next.sort((a, b) => b.priority - a.priority);
          }
          return next.slice(0, settings.maxQueue);
        });
      }
    });
    return () => {
      unsub();
      clearTimers();
    };
  }, [eventSource, settings, config.design.colors.accent, config.design.animation.holdMs, config.design.animation.queueMode, config.design.animation.exitMs]);

  // Keep preview sample updated when templates/colors change
  useEffect(() => {
    if (isPreview && active?.id === 'preview_seed') {
      setActive((prev) =>
        prev
          ? {
              ...prev,
              title: interpolateTemplate(settings.events.donation.titleTemplate, {
                name: 'سارا_گیمر',
                amount: 200000,
              }),
              mediaSource: settings.events.donation.mediaSource,
              mediaUrl: settings.events.donation.mediaUrl,
              accentColor: config.design.colors.accent,
            }
          : null
      );
    }
  }, [isPreview, settings.events.donation.titleTemplate, settings.events.donation.mediaSource, settings.events.donation.mediaUrl, config.design.colors.accent, active?.id]);

  // Consume queue
  useEffect(() => {
    if (active && active.id !== 'preview_seed') return;
    if (queue.length === 0) return;

    const [next, ...rest] = queue;
    setQueue(rest);
    setActive(next);
  }, [queue, active]);

  // Run enter -> idle -> exit lifecycle for real triggered alerts
  useEffect(() => {
    if (!active || active.id === 'preview_seed') return;
    clearTimers();
    setPhase('enter');

    const enterT = window.setTimeout(() => {
      setPhase('idle');
    }, 30);

    if (allowSound && config.design.sound.enabled) {
      playWidgetSound(active.soundSource || config.design.sound.source, active.soundUrl || config.design.sound.url, config.design.sound.volume);
    }
    if (allowSound && active.ttsText) {
      speakTts(active.ttsText, settings.tts.voiceLang, settings.tts.rate);
    }

    const exitT = window.setTimeout(() => {
      setPhase('exit');
    }, Math.max(800, active.holdMs));

    const doneT = window.setTimeout(() => {
      setActive(isPreview ? {
        id: 'preview_seed',
        title: interpolateTemplate(settings.events.donation.titleTemplate, { name: 'سارا_گیمر', amount: 200000 }),
        subtitle: 'دمت گرم، ادامه بده! امشب استریم عالیه',
        mediaSource: settings.events.donation.mediaSource,
        mediaUrl: settings.events.donation.mediaUrl,
        soundSource: settings.events.donation.soundSource,
        soundUrl: settings.events.donation.soundUrl,
        holdMs: settings.events.donation.holdMs,
        accentColor: config.design.colors.accent,
        compact: false,
        priority: 0,
      } : null);
      setPhase('idle');
    }, Math.max(800, active.holdMs) + config.design.animation.exitMs);

    timersRef.current.push(enterT, exitT, doneT);
    return clearTimers;
  }, [active?.id]);

  if (!active) return null;

  const isVertical = config.design.shape.layoutDirection === 'vertical';
  const titlePart = config.design.typography.parts?.title;
  const msgPart = config.design.typography.parts?.message;

  return (
    <WidgetFrame
      design={{
        ...config.design,
        colors: { ...config.design.colors, accent: active.accentColor, border: active.accentColor },
      }}
      isEntering={phase === 'enter'}
      isExiting={phase === 'exit'}
      style={{
        minWidth: active.compact ? 260 : 340,
        maxWidth: 520,
      }}
    >
      <div
        className={`flex items-center gap-4 ${isVertical ? 'flex-col text-center' : 'flex-row text-start'}`}
      >
        {!active.compact && active.mediaSource !== 'none' && (
          <div
            className="shrink-0 flex items-center justify-center rounded-xl"
            style={{
              backgroundColor: hexToRgba(active.accentColor, 0.12),
              padding: 8,
              border: config.design.skin === 'orbit' ? `2px solid ${active.accentColor}` : undefined,
            }}
          >
            <BuiltinMediaArtwork
              source={active.mediaSource}
              customUrl={active.mediaUrl}
              accentColor={active.accentColor}
              size={54}
            />
          </div>
        )}
        <div className="min-w-0 flex-1 space-y-1">
          <div
            className="font-extrabold break-words"
            style={{
              fontSize: titlePart?.fontSize ? `${titlePart.fontSize}px` : undefined,
              fontWeight: titlePart?.fontWeight ?? config.design.typography.fontWeight,
              color: titlePart?.color ?? config.design.colors.text,
              overflowWrap: 'anywhere',
            }}
          >
            {active.title}
          </div>
          {active.subtitle && !active.compact && (
            <div
              className="break-words"
              style={{
                fontSize: msgPart?.fontSize ? `${msgPart.fontSize}px` : '0.72em',
                fontWeight: msgPart?.fontWeight ?? 500,
                color: msgPart?.color ?? config.design.colors.muted,
                overflowWrap: 'anywhere',
              }}
            >
              {active.subtitle}
            </div>
          )}
        </div>
      </div>
    </WidgetFrame>
  );
};

export const RedeemAlertRenderer: React.FC<RendererProps<'redeem-alert'>> = ({
  config,
  eventSource,
  isPreview = false,
  allowSound = true,
}) => {
  const settings = config.settings as RedeemAlertSettings;
  const [current, setCurrent] = useState<{
    id: string;
    name: string;
    reward: string;
    message: string;
  } | null>(() =>
    isPreview
      ? { id: 'seed_redeem', name: 'سارا_گیمر', reward: 'نمایش عکس گربه', message: 'این جایزه برای انرژی گرفتن استریم!' }
      : null
  );
  const [phase, setPhase] = useState<'enter' | 'idle' | 'exit'>('idle');

  useEffect(() => {
    if (!eventSource) return;
    return eventSource.subscribe((ev) => {
      if (ev.type === 'control_signal' && ev.data.action === 'clear_scene') {
        setCurrent(null);
        return;
      }
      if (ev.type !== 'redeem') return;
      setPhase('enter');
      setCurrent({
        id: ev.id,
        name: ev.actor.displayName,
        reward: String(ev.data.rewardTitle ?? 'جایزه کانال'),
        message: String(ev.data.message ?? ''),
      });
      if (allowSound && config.design.sound.enabled) {
        playWidgetSound(config.design.sound.source, config.design.sound.url, config.design.sound.volume);
      }
      setTimeout(() => setPhase('idle'), 30);
      setTimeout(() => setPhase('exit'), settings.holdSec * 1000);
      setTimeout(() => {
        setCurrent(
          isPreview
            ? { id: 'seed_redeem', name: 'سارا_گیمر', reward: 'نمایش عکس گربه', message: 'این جایزه برای انرژی گرفتن استریم!' }
            : null
        );
        setPhase('idle');
      }, settings.holdSec * 1000 + config.design.animation.exitMs);
    });
  }, [eventSource, settings.holdSec, config.design.sound, config.design.animation.exitMs, allowSound, isPreview]);

  if (!current) return null;

  const headline = interpolateTemplate(settings.template, {
    name: current.name,
    reward: current.reward,
    message: current.message,
  });

  return (
    <WidgetFrame
      design={config.design}
      isEntering={phase === 'enter'}
      isExiting={phase === 'exit'}
      style={{ minWidth: 320, maxWidth: 480 }}
    >
      <div className="flex items-center gap-3.5">
        <div
          className="shrink-0 rounded-xl p-2"
          style={{ backgroundColor: hexToRgba(config.design.colors.accent, 0.14) }}
        >
          <BuiltinMediaArtwork source="builtin:shield" accentColor={config.design.colors.accent} size={42} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-[0.62em] font-semibold mb-0.5" style={{ color: config.design.colors.accent }}>
            چنل‌پوینت
          </div>
          <div className="font-bold break-words" style={{ overflowWrap: 'anywhere' }}>
            {headline}
          </div>
          {settings.showViewerMessage && current.message && (
            <div className="text-[0.72em] mt-1 break-words" style={{ color: config.design.colors.muted, overflowWrap: 'anywhere' }}>
              {current.message}
            </div>
          )}
        </div>
      </div>
    </WidgetFrame>
  );
};

export function formatAlertPreviewSummary(amount: number): string {
  return `${formatFaCurrency(amount)} (${formatFaNumber(amount)})`;
}
