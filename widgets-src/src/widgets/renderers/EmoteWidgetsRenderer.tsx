import React, { useEffect, useRef, useState } from 'react';
import { Flame, Trophy } from 'lucide-react';
import { BUILTIN_EMOTES } from '../../design-system/media';
import type { EmoteComboSettings, EmoteWallSettings, WidgetConfig, WidgetEventSource } from '../../contract/types';
import { formatFaNumber, hexToRgba, interpolateTemplate } from '../../utils/format';
import { WidgetFrame } from '../shared/WidgetFrame';

interface FloatingEmote {
  id: string;
  url: string;
  name: string;
  xPercent: number;
  startYPercent: number;
  driftX: number;
  rotation: number;
  durationMs: number;
}

export const EmoteWallRenderer: React.FC<{
  config: WidgetConfig<'emote-wall'>;
  eventSource?: WidgetEventSource;
  isPreview?: boolean;
}> = ({ config, eventSource, isPreview = false }) => {
  const settings = config.settings as EmoteWallSettings;
  const [particles, setParticles] = useState<FloatingEmote[]>(() =>
    isPreview
      ? BUILTIN_EMOTES.slice(0, 6).map((em, idx) => ({
          id: `seed_ew_${idx}`,
          url: em.svgDataUri,
          name: em.name,
          xPercent: 14 + idx * 14,
          startYPercent: 25 + (idx % 3) * 20,
          driftX: (idx % 2 === 0 ? 1 : -1) * 18,
          rotation: settings.randomRotation ? (idx - 2) * 12 : 0,
          durationMs: 3200,
        }))
      : []
  );

  const spawnEmote = (url: string, name: string) => {
    const id = `ew_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const durationMs = Math.round(3600 / Math.max(0.3, settings.speed));
    const item: FloatingEmote = {
      id,
      url,
      name,
      xPercent: 8 + Math.random() * 84,
      startYPercent: settings.motionStyle === 'rain' ? 5 : 85,
      driftX: (Math.random() - 0.5) * 60,
      rotation: settings.randomRotation ? (Math.random() - 0.5) * 34 : 0,
      durationMs,
    };
    setParticles((prev) => [...prev.slice(-(settings.maxConcurrent - 1)), item]);
    window.setTimeout(() => {
      setParticles((prev) => prev.filter((p) => p.id !== id));
    }, durationMs);
  };

  useEffect(() => {
    if (!eventSource) return;
    return eventSource.subscribe((ev) => {
      if (ev.type === 'control_signal' && ev.data.action === 'clear_scene') {
        setParticles([]);
        return;
      }
      if (ev.type !== 'emote') return;
      if (settings.sourceFilter === 'channel' && ev.data.channelOnly === false) return;
      spawnEmote(String(ev.data.url ?? BUILTIN_EMOTES[0].svgDataUri), String(ev.data.name ?? 'emote'));
    });
  }, [eventSource, settings.sourceFilter, settings.speed, settings.maxConcurrent, settings.motionStyle, settings.randomRotation]);

  return (
    <div
      className="relative overflow-hidden pointer-events-none"
      style={{ width: isPreview ? 360 : 520, height: isPreview ? 180 : 320 }}
    >
      {particles.map((p) => {
        const animName =
          settings.motionStyle === 'rain'
            ? 'pb-emote-rain'
            : settings.motionStyle === 'bounce'
              ? 'pb-emote-bounce'
              : settings.motionStyle === 'spiral'
                ? 'pb-emote-spiral'
                : 'pb-emote-float';

        return (
          <img
            key={p.id}
            src={p.url}
            alt={p.name}
            style={{
              position: 'absolute',
              left: `${p.xPercent}%`,
              top: isPreview && p.id.startsWith('seed_ew_') ? `${p.startYPercent}%` : settings.motionStyle === 'rain' ? '-10%' : '90%',
              width: settings.emoteSize,
              height: settings.emoteSize,
              transform: `rotate(${p.rotation}deg)`,
              opacity: settings.fadeOut ? 0.92 : 1,
              animation: p.id.startsWith('seed_ew_')
                ? 'pb-idle-float 2.8s ease-in-out infinite'
                : `${animName} ${p.durationMs}ms ease-out forwards`,
            }}
          />
        );
      })}
      <style>{`
        @keyframes pb-emote-float {
          0% { transform: translate3d(0, 0, 0) scale(0.7); opacity: 0; }
          15% { opacity: 1; transform: translate3d(8px, -30px, 0) scale(1); }
          100% { transform: translate3d(-12px, -280px, 0) scale(0.95); opacity: 0; }
        }
        @keyframes pb-emote-rain {
          0% { transform: translate3d(0, 0, 0) scale(0.8); opacity: 0; }
          15% { opacity: 1; }
          100% { transform: translate3d(10px, 310px, 0) scale(1); opacity: 0; }
        }
        @keyframes pb-emote-bounce {
          0% { transform: translate3d(0, 0, 0) scale(0.5); opacity: 0; }
          35% { transform: translate3d(0, -180px, 0) scale(1.15); opacity: 1; }
          65% { transform: translate3d(0, -80px, 0) scale(0.95); }
          100% { transform: translate3d(0, -240px, 0) scale(0.85); opacity: 0; }
        }
        @keyframes pb-emote-spiral {
          0% { transform: translate3d(0, 0, 0) rotate(0deg) scale(0.7); opacity: 0; }
          25% { opacity: 1; }
          100% { transform: translate3d(38px, -260px, 0) rotate(360deg) scale(1); opacity: 0; }
        }
      `}</style>
    </div>
  );
};

export const EmoteComboRenderer: React.FC<{
  config: WidgetConfig<'emote-combo'>;
  eventSource?: WidgetEventSource;
  isPreview?: boolean;
}> = ({ config, eventSource, isPreview = false }) => {
  const settings = config.settings as EmoteComboSettings;
  const [combo, setCombo] = useState<{
    emoteId: string;
    name: string;
    url: string;
    count: number;
    brokeRecord: boolean;
  } | null>(() =>
    isPreview
      ? {
          emoteId: BUILTIN_EMOTES[2].id,
          name: BUILTIN_EMOTES[2].name,
          url: BUILTIN_EMOTES[2].svgDataUri,
          count: 7,
          brokeRecord: false,
        }
      : null
  );
  const [record, setRecord] = useState(settings.recordCount);
  const expiryTimer = useRef<number | null>(null);

  useEffect(() => {
    setRecord(settings.recordCount);
  }, [settings.recordCount]);

  useEffect(() => {
    if (!eventSource) return;
    return eventSource.subscribe((ev) => {
      if (ev.type === 'control_signal' && ev.data.action === 'clear_scene') {
        setCombo(null);
        return;
      }
      if (ev.type !== 'emote') return;
      const emoteId = String(ev.data.emoteId ?? 'em_fire');
      const name = String(ev.data.name ?? 'emote');
      const url = String(ev.data.url ?? BUILTIN_EMOTES[0].svgDataUri);

      setCombo((prev) => {
        const nextCount =
          prev && prev.emoteId === emoteId
            ? Math.min(settings.maxDisplayCount, prev.count + 1)
            : 1;
        const broke = nextCount > record;
        if (broke) setRecord(nextCount);
        return { emoteId, name, url, count: nextCount, brokeRecord: broke };
      });

      if (expiryTimer.current) window.clearTimeout(expiryTimer.current);
      expiryTimer.current = window.setTimeout(() => {
        setCombo(
          isPreview
            ? {
                emoteId: BUILTIN_EMOTES[2].id,
                name: BUILTIN_EMOTES[2].name,
                url: BUILTIN_EMOTES[2].svgDataUri,
                count: 7,
                brokeRecord: false,
              }
            : null
        );
      }, settings.expirySec * 1000);
    });
  }, [eventSource, settings.expirySec, settings.maxDisplayCount, record, isPreview]);

  if (!combo || (!isPreview && combo.count < settings.threshold)) return null;

  const scaleBoost = 1 + Math.min(0.28, combo.count * 0.012);
  const text = interpolateTemplate(settings.comboTemplate, { count: combo.count });

  return (
    <WidgetFrame
      design={config.design}
      style={{
        transform: `scale(${scaleBoost})`,
        transition: 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1)',
      }}
    >
      <div className="flex items-center gap-3">
        <img src={combo.url} alt={combo.name} className="w-11 h-11 shrink-0" />
        <div>
          <div className="flex items-center gap-1.5 font-black text-[0.95em] tabular-nums" style={{ color: config.design.colors.accent }}>
            <Flame className="w-4 h-4 shrink-0" />
            <span>{text}</span>
          </div>
          {settings.showRecord && (
            <div className="flex items-center gap-1 text-[0.65em] tabular-nums" style={{ color: config.design.colors.muted }}>
              <Trophy className="w-3 h-3" />
              <span>رکورد: {formatFaNumber(record)}</span>
              {combo.brokeRecord && settings.celebrateRecord && (
                <span className="font-bold px-1.5 py-0.5 rounded" style={{ backgroundColor: hexToRgba(config.design.colors.accent, 0.2), color: config.design.colors.accent }}>
                  رکورد جدید!
                </span>
              )}
            </div>
          )}
        </div>
      </div>
    </WidgetFrame>
  );
};
