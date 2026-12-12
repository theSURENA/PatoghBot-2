import React, { useEffect, useState } from 'react';
import {
  Coins,
  Gift,
  Heart,
  Pause,
  Pin,
  Play,
  RotateCcw,
  Star,
  Trash2,
  Users,
  VolumeX,
  Zap,
} from 'lucide-react';
import type {
  ActivityFeedSettings,
  EventLabelsSettings,
  LabelMetricKey,
  PinnedMessageSettings,
  RecentDonationsMarqueeSettings,
  WidgetConfig,
  WidgetEvent,
  WidgetEventSource,
} from '../../contract/types';
import { createInitialSeededFeedEvents, SAMPLE_TOP_DONATORS } from '../../simulator/sample-data';
import { formatFaCurrency, formatRelativeTimeFa, hexToRgba, interpolateTemplate } from '../../utils/format';
import { WidgetFrame } from '../shared/WidgetFrame';

export const EventLabelsRenderer: React.FC<{
  config: WidgetConfig<'event-labels'>;
  eventSource?: WidgetEventSource;
  isPreview?: boolean;
}> = ({ config, eventSource, isPreview = false }) => {
  const settings = config.settings as EventLabelsSettings;
  const emptyMetric = { name: '—', amount: 0, count: 0, reward: '' };
  const [metrics, setMetrics] = useState<Record<LabelMetricKey, { name: string; amount: number; count: number; reward: string }>>(
    isPreview
      ? {
    last_follower: { name: 'مریم', amount: 0, count: 1, reward: '' },
    last_subscriber: { name: 'night_owl_fa', amount: 0, count: 1, reward: '' },
    last_gift_sub: { name: 'امیررضا', amount: 0, count: 5, reward: '' },
    last_donator: { name: 'سارا_گیمر', amount: 200000, count: 1, reward: '' },
    top_donation: { name: 'امیررضا', amount: 1200000, count: 1, reward: '' },
    last_raid: { name: 'نیلوفر', amount: 0, count: 34, reward: '' },
    last_redeem: { name: 'کیان‌پلی', amount: 0, count: 1, reward: 'پخش صدای بوق' },
    today_top_donator: { name: 'امیررضا', amount: 1200000, count: 1, reward: '' },
        }
      : {
          last_follower: emptyMetric, last_subscriber: emptyMetric, last_gift_sub: emptyMetric,
          last_donator: emptyMetric, top_donation: emptyMetric, last_raid: emptyMetric,
          last_redeem: emptyMetric, today_top_donator: emptyMetric,
        },
  );
  const [activeIndex, setActiveIndex] = useState(0);
  const [flash, setFlash] = useState(false);

  useEffect(() => {
    if (!eventSource) return;
    return eventSource.subscribe((ev) => {
      if (ev.type === 'follow') {
        setMetrics((p) => ({ ...p, last_follower: { name: ev.actor.displayName, amount: 0, count: 1, reward: '' } }));
      } else if (ev.type === 'subscribe') {
        setMetrics((p) => ({ ...p, last_subscriber: { name: ev.actor.displayName, amount: 0, count: 1, reward: '' } }));
      } else if (ev.type === 'gift_sub') {
        setMetrics((p) => ({ ...p, last_gift_sub: { name: ev.actor.displayName, amount: 0, count: Number(ev.data.count ?? 1), reward: '' } }));
      } else if (ev.type === 'donation') {
        const amt = Number(ev.data.amount ?? 0);
        setMetrics((p) => ({
          ...p,
          last_donator: { name: ev.actor.displayName, amount: amt, count: 1, reward: '' },
          top_donation: amt >= p.top_donation.amount ? { name: ev.actor.displayName, amount: amt, count: 1, reward: '' } : p.top_donation,
          today_top_donator: amt >= p.today_top_donator.amount ? { name: ev.actor.displayName, amount: amt, count: 1, reward: '' } : p.today_top_donator,
        }));
      } else if (ev.type === 'raid') {
        setMetrics((p) => ({ ...p, last_raid: { name: ev.actor.displayName, amount: 0, count: Number(ev.data.viewers ?? 1), reward: '' } }));
      } else if (ev.type === 'redeem') {
        setMetrics((p) => ({ ...p, last_redeem: { name: ev.actor.displayName, amount: 0, count: 1, reward: String(ev.data.rewardTitle ?? '') } }));
      } else {
        return;
      }
      if (settings.flashOnUpdate) {
        setFlash(true);
        setTimeout(() => setFlash(false), 600);
      }
    });
  }, [eventSource, settings.flashOnUpdate]);

  const list = settings.selectedLabels.length > 0 ? settings.selectedLabels : (['last_follower'] as LabelMetricKey[]);

  useEffect(() => {
    if (!settings.rotateEnabled || list.length <= 1) return;
    const t = window.setInterval(() => {
      setActiveIndex((i) => (i + 1) % list.length);
    }, Math.max(2, settings.rotateIntervalSec) * 1000);
    return () => window.clearInterval(t);
  }, [settings.rotateEnabled, settings.rotateIntervalSec, list.length]);

  const currentKey = list[activeIndex % list.length];
  const m = metrics[currentKey];
  const text = interpolateTemplate(settings.templates[currentKey] ?? '{name}', m);

  return (
    <WidgetFrame design={config.design} style={{ minWidth: 260, maxWidth: 460 }}>
      <div className="relative flex items-center justify-between gap-3">
        <div className="font-bold text-[0.85em] truncate bidi-isolate">{text}</div>
        {flash && (
          <span
            aria-hidden="true"
            className="w-2.5 h-2.5 rounded-full shrink-0"
            style={{ backgroundColor: config.design.colors.accent, animation: 'pb-flash-accent 0.6s ease-out' }}
          />
        )}
      </div>
    </WidgetFrame>
  );
};

export const ActivityFeedRenderer: React.FC<{
  config: WidgetConfig<'activity-feed'>;
  eventSource?: WidgetEventSource;
  isPreview?: boolean;
  onReplay?: (ev: WidgetEvent) => void;
}> = ({ config, eventSource, isPreview = false, onReplay }) => {
  const settings = config.settings as ActivityFeedSettings;
  const [events, setEvents] = useState<WidgetEvent[]>(() => (isPreview ? createInitialSeededFeedEvents() : []));
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(false);

  useEffect(() => {
    if (!eventSource) return;
    return eventSource.subscribe((ev) => {
      if (ev.type === 'control_signal' && ev.data.action === 'clear_scene') {
        setEvents([]);
        return;
      }
      if (paused) return;
      if (!settings.allowedTypes.includes(ev.type as ActivityFeedSettings['allowedTypes'][number])) return;
      setEvents((prev) => {
        const next = settings.growthDirection === 'top' ? [ev, ...prev] : [...prev, ev];
        return next.slice(0, settings.maxRows);
      });
    });
  }, [eventSource, paused, settings.allowedTypes, settings.growthDirection, settings.maxRows]);

  const filtered = events
    .filter((ev) => settings.allowedTypes.includes(ev.type as ActivityFeedSettings['allowedTypes'][number]))
    .slice(0, settings.maxRows);

  const getIcon = (type: WidgetEvent['type']) => {
    switch (type) {
      case 'follow': return Heart;
      case 'subscribe': return Star;
      case 'gift_sub': return Gift;
      case 'raid': return Users;
      case 'donation': return Coins;
      default: return Zap;
    }
  };

  const getDetail = (ev: WidgetEvent): string => {
    switch (ev.type) {
      case 'follow': return 'فالو کرد';
      case 'subscribe': return `ساب ${ev.data.months ?? 1} ماهه`;
      case 'gift_sub': return `${ev.data.count ?? 1} ساب هدیه`;
      case 'raid': return `رید ${ev.data.viewers ?? 10} نفر`;
      case 'donation': return formatFaCurrency(Number(ev.data.amount ?? 0));
      case 'redeem': return String(ev.data.rewardTitle ?? 'جایزه');
      case 'kicks': return `${ev.data.count ?? 0} KICKs`;
      default: return '';
    }
  };

  return (
    <WidgetFrame design={config.design} style={{ width: 360 }}>
      <div className="space-y-2">
        {isPreview && settings.showDockControlsInPreview && (
          <div className="flex items-center justify-between pb-2 border-b text-xs" style={{ borderColor: hexToRgba(config.design.colors.border, 0.4) }}>
            <span className="font-bold" style={{ color: config.design.colors.muted }}>فید زنده</span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setPaused((p) => !p)}
                aria-label={paused ? 'ادامه فید' : 'مکث فید'}
                className="p-1.5 rounded hover:bg-white/10"
              >
                {paused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                onClick={() => setMuted((m) => !m)}
                aria-label="بی‌صدا"
                className="p-1.5 rounded hover:bg-white/10"
                style={{ color: muted ? '#FFC24B' : undefined }}
              >
                <VolumeX className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setEvents([])}
                aria-label="پاک‌کردن فید"
                className="p-1.5 rounded hover:bg-white/10"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        <div className="space-y-1.5">
          {filtered.length === 0 ? (
            <div className="text-xs py-3 text-center" style={{ color: config.design.colors.muted }}>
              هنوز رویدادی در فید نیست
            </div>
          ) : (
            filtered.map((ev) => {
              const Icon = getIcon(ev.type);
              return (
                <div
                  key={ev.id}
                  className="flex items-center justify-between gap-2 rounded-lg transition-colors"
                  style={{
                    padding: settings.compactMode ? '4px 8px' : '7px 10px',
                    backgroundColor: hexToRgba(config.design.colors.text, 0.05),
                    fontSize: settings.compactMode ? '0.68em' : '0.74em',
                  }}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Icon className="w-3.5 h-3.5 shrink-0" style={{ color: config.design.colors.accent }} />
                    <span className="font-bold truncate bidi-isolate">{ev.actor.displayName}</span>
                    <span className="truncate" style={{ color: config.design.colors.muted }}>{getDetail(ev)}</span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {settings.showRelativeTime && (
                      <span className="text-[0.82em] tabular-nums" style={{ color: config.design.colors.muted }}>
                        {formatRelativeTimeFa(ev.at)}
                      </span>
                    )}
                    {isPreview && onReplay && (
                      <button
                        type="button"
                        onClick={() => onReplay(ev)}
                        aria-label="پخش دوباره"
                        className="p-1 rounded hover:bg-white/10"
                      >
                        <RotateCcw className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </WidgetFrame>
  );
};

export const PinnedMessageRenderer: React.FC<{
  config: WidgetConfig<'pinned-message'>;
  eventSource?: WidgetEventSource;
  isPreview?: boolean;
}> = ({ config, eventSource, isPreview = false }) => {
  const settings = config.settings as PinnedMessageSettings;
  // Batch 19: live starts hidden — the config text is an editor sample,
  // not a real pin. Only a server pinned_message shows it; a snapshot
  // with text:null clears it again.
  const [msg, setMsg] = useState({ text: settings.text, sender: settings.senderName });
  const [visible, setVisible] = useState(isPreview);

  useEffect(() => {
    if (!isPreview) return;
    setMsg({ text: settings.text, sender: settings.senderName });
    setVisible(true);
  }, [isPreview, settings.text, settings.senderName]);

  useEffect(() => {
    if (!eventSource) return;
    return eventSource.subscribe((ev) => {
      if (ev.type === 'control_signal' && ev.data.action === 'clear_scene') {
        setVisible(false);
        return;
      }
      if (ev.type === 'pinned_message') {
        if (!ev.data.text) { setVisible(false); return; }
        setMsg({
          text: String(ev.data.text),
          sender: String(ev.data.senderName ?? ev.actor.displayName),
        });
        setVisible(true);
      }
    });
  }, [eventSource, settings.text]);

  useEffect(() => {
    if (!visible || settings.holdSec <= 0) return;
    const t = window.setTimeout(() => setVisible(false), settings.holdSec * 1000);
    return () => window.clearTimeout(t);
  }, [visible, settings.holdSec, msg]);

  if (!visible) return null;

  return (
    <WidgetFrame design={config.design} style={{ minWidth: 320, maxWidth: 560 }}>
      <div className="flex items-start gap-3">
        <div
          className="p-2 rounded-lg shrink-0"
          style={{
            backgroundColor: hexToRgba(config.design.colors.accent, 0.16),
            color: config.design.colors.accent,
          }}
        >
          <Pin className="w-4 h-4" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-[0.65em] font-bold mb-0.5 flex items-center gap-1.5" style={{ color: config.design.colors.accent }}>
            <span>پیام سنجاق‌شده</span>
            <span aria-hidden="true">·</span>
            <span className="bidi-isolate" style={{ color: config.design.colors.muted }}>{msg.sender}</span>
          </div>
          <div className="text-[0.82em] font-semibold break-words" style={{ overflowWrap: 'anywhere' }}>
            {msg.text}
          </div>
        </div>
      </div>
    </WidgetFrame>
  );
};

export const RecentDonationsMarqueeRenderer: React.FC<{
  config: WidgetConfig<'recent-donations-marquee'>;
  eventSource?: WidgetEventSource;
  isPreview?: boolean;
}> = ({ config, eventSource, isPreview = false }) => {
  const settings = config.settings as RecentDonationsMarqueeSettings;
  const [donations, setDonations] = useState(() =>
    (isPreview ? SAMPLE_TOP_DONATORS.slice(0, 6) : []).map((d, i) => ({
      id: `sd_${i}`,
      name: d.name,
      amount: d.amount ?? 50000,
      message: i % 2 === 0 ? 'برای حمایت از استریم!' : '',
    }))
  );
  const [cardIdx, setCardIdx] = useState(0);

  useEffect(() => {
    if (!eventSource) return;
    return eventSource.subscribe((ev) => {
      if (ev.type !== 'donation') return;
      setDonations((prev) => [
        {
          id: ev.id,
          name: ev.actor.displayName,
          amount: Number(ev.data.amount ?? 0),
          message: String(ev.data.message ?? ''),
        },
        ...prev,
      ].slice(0, Math.max(1, settings.count)));
    });
  }, [eventSource, settings.count]);

  const list = donations.slice(0, Math.max(1, settings.count));
  if (list.length === 0) return null;

  useEffect(() => {
    if (settings.mode !== 'cards' || list.length <= 1) return;
    const t = window.setInterval(() => setCardIdx((c) => (c + 1) % list.length), 4000);
    return () => window.clearInterval(t);
  }, [settings.mode, list.length]);

  if (settings.mode === 'cards') {
    const item = list[cardIdx % list.length];
    return (
      <WidgetFrame design={config.design} style={{ minWidth: 300, maxWidth: 440 }}>
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="font-bold text-[0.82em] bidi-isolate">{item.name}</div>
            {settings.showMessage && item.message && (
              <div className="text-[0.68em] truncate" style={{ color: config.design.colors.muted }}>{item.message}</div>
            )}
          </div>
          <div className="font-extrabold text-[0.82em] tabular-nums shrink-0" style={{ color: config.design.colors.accent }}>
            {formatFaCurrency(item.amount)}
          </div>
        </div>
      </WidgetFrame>
    );
  }

  const durationSec = Math.max(8, Math.round(900 / Math.max(10, settings.speedPxPerSec)));

  return (
    <WidgetFrame design={config.design} style={{ width: 640, maxWidth: '92vw', overflow: 'hidden' }}>
      <div className="overflow-hidden whitespace-nowrap">
        <div
          className="inline-flex items-center gap-6"
          style={{
            animation: `pb-marquee-rtl ${durationSec}s linear infinite`,
          }}
        >
          {list.map((d) => (
            <span key={d.id} className="inline-flex items-center gap-2 text-[0.78em]">
              <Coins className="w-3.5 h-3.5 shrink-0" style={{ color: config.design.colors.accent }} />
              <span className="font-bold bidi-isolate">{d.name}</span>
              <span className="font-extrabold tabular-nums" style={{ color: config.design.colors.accent }}>
                {formatFaCurrency(d.amount)}
              </span>
              {settings.showMessage && d.message && (
                <span style={{ color: config.design.colors.muted }}>«{d.message}»</span>
              )}
            </span>
          ))}
        </div>
      </div>
    </WidgetFrame>
  );
};
