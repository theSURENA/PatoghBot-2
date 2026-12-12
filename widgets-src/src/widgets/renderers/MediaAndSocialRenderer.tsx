import React, { useEffect, useState } from 'react';
import { Award, Eye, Music, UserPlus } from 'lucide-react';
import { playWidgetSound } from '../../design-system/sound';
import type {
  NowPlayingSettings,
  PollSettings,
  ShoutoutSettings,
  ViewerCounterSettings,
  WidgetConfig,
  WidgetEventSource,
} from '../../contract/types';
import { INITIAL_SAMPLE_POLL, SAMPLE_SONGS } from '../../simulator/sample-data';
import { formatDurationMS, formatFaNumber, hexToRgba, interpolateTemplate } from '../../utils/format';
import { WidgetFrame } from '../shared/WidgetFrame';

export const NowPlayingRenderer: React.FC<{
  config: WidgetConfig<'now-playing'>;
  eventSource?: WidgetEventSource;
  isPreview?: boolean;
}> = ({ config, eventSource, isPreview = false }) => {
  const settings = config.settings as NowPlayingSettings;
  const [song, setSong] = useState(isPreview ? SAMPLE_SONGS[0] : null);
  const [elapsed, setElapsed] = useState(isPreview ? SAMPLE_SONGS[0].elapsedSec : 0);
  const [emptyQueue, setEmptyQueue] = useState(false);

  useEffect(() => {
    if (!eventSource) return;
    return eventSource.subscribe((ev) => {
      if (ev.type === 'control_signal' && ev.data.action === 'clear_scene') {
        setEmptyQueue(true);
        return;
      }
      if (ev.type !== 'song_update') return;
      if (ev.data.empty) {
        setSong(null);
        setEmptyQueue(true);
        return;
      }
      setEmptyQueue(false);
      setSong({
        title: String(ev.data.title ?? ''),
        artist: String(ev.data.artist ?? ''),
        requester: String(ev.data.requester ?? ev.actor.displayName),
        durationSec: Number(ev.data.durationSec ?? 200),
        elapsedSec: Number(ev.data.elapsedSec ?? 0),
        nextTitle: String(ev.data.nextTitle ?? ''),
        accent: String(ev.data.accent ?? config.design.colors.accent),
      });
      setElapsed(Number(ev.data.elapsedSec ?? 0));
    });
  }, [eventSource, config.design.colors.accent]);

  useEffect(() => {
    if (!song) return;
    const t = window.setInterval(() => {
      setElapsed((e) => (e + 1 >= song.durationSec ? song.durationSec : e + 1));
    }, 1000);
    return () => window.clearInterval(t);
  }, [song]);

  if (!song && !isPreview) return null;
  if (emptyQueue && settings.hideWhenEmpty && !isPreview) return null;
  if (emptyQueue && isPreview && settings.hideWhenEmpty) {
    return (
      <WidgetFrame design={config.design} style={{ width: 350 }}>
        <div className="text-xs text-center py-2" style={{ color: config.design.colors.muted }}>
          صف درخواست آهنگ خالی است (در OBS پنهان می‌شود)
        </div>
      </WidgetFrame>
    );
  }

  if (!song) return null;
  const pct = Math.min(100, Math.round((elapsed / Math.max(1, song.durationSec)) * 100));

  return (
    <WidgetFrame design={config.design} style={{ width: 380 }}>
      <div className="space-y-2.5">
        <div className="flex items-center gap-3">
          {settings.showCover && (
            <div
              className="w-12 h-12 rounded-xl shrink-0 flex items-center justify-center font-black text-lg"
              style={{
                background: `linear-gradient(135deg, ${config.design.colors.accent}, ${hexToRgba(config.design.colors.accent, 0.35)})`,
                color: '#0B0D10',
              }}
            >
              <Music className="w-6 h-6" />
            </div>
          )}
          <div className="min-w-0 flex-1">
            <div className="font-extrabold text-[0.82em] truncate">{song.title}</div>
            <div className="text-[0.68em] truncate" style={{ color: config.design.colors.muted }}>
              {song.artist}
              {settings.showRequester && ` · درخواست: ${song.requester}`}
            </div>
          </div>
          {settings.showEqualizer && (
            <div className="flex items-end gap-0.5 h-5 shrink-0" aria-hidden="true">
              {[0, 0.2, 0.4, 0.15].map((delay, i) => (
                <span
                  key={i}
                  className="w-1 rounded-full origin-bottom"
                  style={{
                    height: '100%',
                    backgroundColor: config.design.colors.accent,
                    animation: `pb-eq-bar 0.75s ease-in-out ${delay}s infinite`,
                  }}
                />
              ))}
            </div>
          )}
        </div>

        {settings.showProgress && (
          <div className="space-y-1">
            <div className="h-1.5 w-full rounded-full overflow-hidden" style={{ backgroundColor: hexToRgba(config.design.colors.text, 0.14) }}>
              <div
                className="h-full transition-all duration-300"
                style={{ width: `${pct}%`, backgroundColor: config.design.colors.accent }}
              />
            </div>
            <div className="flex justify-between text-[0.58em] tabular-nums" style={{ color: config.design.colors.muted }}>
              <span>{formatDurationMS(elapsed)}</span>
              <span>{formatDurationMS(song.durationSec)}</span>
            </div>
          </div>
        )}

        {settings.showNextSong && song.nextTitle && (
          <div className="text-[0.62em] truncate pt-1 border-t" style={{ borderColor: hexToRgba(config.design.colors.border, 0.35), color: config.design.colors.muted }}>
            آهنگ بعدی: <span style={{ color: config.design.colors.text }}>{song.nextTitle}</span>
          </div>
        )}
      </div>
    </WidgetFrame>
  );
};

export const PollRenderer: React.FC<{
  config: WidgetConfig<'poll'>;
  eventSource?: WidgetEventSource;
  isPreview?: boolean;
}> = ({ config, eventSource, isPreview = false }) => {
  const settings = config.settings as PollSettings;
  const [poll, setPoll] = useState(() => (isPreview ? structuredClone(INITIAL_SAMPLE_POLL) : null));

  useEffect(() => {
    if (!eventSource) return;
    return eventSource.subscribe((ev) => {
      if (ev.type === 'control_signal' && ev.data.action === 'clear_scene') {
        setPoll(isPreview ? structuredClone(INITIAL_SAMPLE_POLL) : null);
        return;
      }
      if (ev.type !== 'poll_update') return;
      // Full snapshot from the server (real poll) or simulator delta.
      if ('poll' in ev.data) {
        const snap = ev.data.poll as { question: string; finished: boolean; options: Array<{ id: string; label: string; votes: number }> } | null;
        setPoll(
          snap
            ? { question: snap.question, remainingSec: 0, totalSec: 0, finished: snap.finished, options: snap.options }
            : null,
        );
        return;
      }
      const optId = String(ev.data.optionId ?? '');
      const delta = Number(ev.data.deltaVotes ?? 1);
      setPoll((prev) =>
        prev
          ? { ...prev, options: prev.options.map((o) => (o.id === optId ? { ...o, votes: o.votes + delta } : o)) }
          : prev,
      );
    });
  }, [eventSource]);

  useEffect(() => {
    if (!isPreview) return;
    const t = window.setInterval(() => {
      setPoll((prev) => {
        if (!prev) return prev;
        if (prev.remainingSec <= 1) {
          return { ...prev, remainingSec: 0, finished: true };
        }
        return { ...prev, remainingSec: prev.remainingSec - 1 };
      });
    }, 1000);
    return () => window.clearInterval(t);
  }, [isPreview]);

  if (!poll) return null;

  const totalVotes = poll.options.reduce((sum, o) => sum + o.votes, 0);
  const maxVotes = Math.max(...poll.options.map((o) => o.votes), 0);

  return (
    <WidgetFrame design={config.design} style={{ width: 370 }}>
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="font-extrabold text-[0.84em] leading-snug">{poll.question}</div>
          {settings.showTimer && (
            <span className="text-[0.65em] font-bold tabular-nums shrink-0" style={{ color: config.design.colors.accent }}>
              {poll.finished ? 'پایان' : `${formatFaNumber(poll.remainingSec)}ث`}
            </span>
          )}
        </div>

        <div className="space-y-2">
          {poll.options.map((opt) => {
            const pct = totalVotes > 0 ? Math.round((opt.votes / totalVotes) * 100) : 0;
            const isLeader = settings.highlightLeader && opt.votes === maxVotes && totalVotes > 0;
            return (
              <div
                key={opt.id}
                className="relative overflow-hidden rounded-lg px-3 py-2 border"
                style={{
                  borderColor: isLeader ? config.design.colors.accent : hexToRgba(config.design.colors.border, 0.45),
                  backgroundColor: hexToRgba(config.design.colors.text, 0.04),
                }}
              >
                <div
                  className="absolute inset-y-0 right-0 transition-all duration-300"
                  style={{
                    width: `${pct}%`,
                    backgroundColor: hexToRgba(config.design.colors.accent, isLeader ? 0.28 : 0.14),
                  }}
                />
                <div className="relative flex items-center justify-between gap-2 text-[0.74em]">
                  <span className="font-semibold flex items-center gap-1.5">
                    {poll.finished && isLeader && settings.showFinalWinnerAnimation && (
                      <Award className="w-3.5 h-3.5 shrink-0" style={{ color: config.design.colors.accent }} />
                    )}
                    <span>{opt.label}</span>
                  </span>
                  <span className="font-extrabold tabular-nums shrink-0">
                    {formatFaNumber(pct)}٪
                    {settings.showVoteCount && (
                      <span className="mr-1 font-normal text-[0.88em]" style={{ color: config.design.colors.muted }}>
                        ({formatFaNumber(opt.votes)})
                      </span>
                    )}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        {settings.showTimer && settings.timerStyle === 'bar' && (
          <div className="h-1 w-full rounded-full overflow-hidden" style={{ backgroundColor: hexToRgba(config.design.colors.text, 0.1) }}>
            <div
              className="h-full transition-all duration-1000"
              style={{
                width: `${(poll.remainingSec / Math.max(1, poll.totalSec)) * 100}%`,
                backgroundColor: config.design.colors.accent,
              }}
            />
          </div>
        )}
      </div>
    </WidgetFrame>
  );
};

export const ShoutoutRenderer: React.FC<{
  config: WidgetConfig<'shoutout'>;
  eventSource?: WidgetEventSource;
  isPreview?: boolean;
  allowSound?: boolean;
}> = ({ config, eventSource, isPreview = false, allowSound = true }) => {
  const settings = config.settings as ShoutoutSettings;
  const [card, setCard] = useState<{ name: string; category: string; followers: number } | null>(() =>
    isPreview ? { name: 'نیلوفر', category: 'Valorant · شوتر رقابتی', followers: 4280 } : null
  );

  useEffect(() => {
    if (!eventSource) return;
    return eventSource.subscribe((ev) => {
      if (ev.type === 'control_signal' && ev.data.action === 'clear_scene') {
        setCard(null);
        return;
      }
      if (ev.type !== 'shoutout' && ev.type !== 'raid') return;
      setCard({
        name: ev.actor.displayName,
        category: String(ev.data.category ?? ''),
        followers: Number(ev.data.followers ?? 0),
      });
      if (allowSound && config.design.sound.enabled) {
        playWidgetSound(config.design.sound.source, config.design.sound.url, config.design.sound.volume);
      }
    });
  }, [eventSource, allowSound, config.design.sound]);

  if (!card) return null;

  const msg = interpolateTemplate(settings.template, { name: card.name });

  return (
    <WidgetFrame design={config.design} style={{ minWidth: 320, maxWidth: 460 }}>
      <div className="flex items-center gap-3.5">
        <div
          className="w-14 h-14 rounded-2xl shrink-0 flex items-center justify-center font-black text-xl"
          style={{
            backgroundColor: hexToRgba(config.design.colors.accent, 0.18),
            color: config.design.colors.accent,
            border: `2px solid ${config.design.colors.accent}`,
          }}
        >
          {card.name.slice(0, 1)}
        </div>
        <div className="min-w-0 flex-1 space-y-1">
          <div className="font-extrabold text-[0.86em] bidi-isolate">{msg}</div>
          <div className="flex flex-wrap items-center gap-2 text-[0.66em]" style={{ color: config.design.colors.muted }}>
            {settings.showCategory && card.category && <span>{card.category}</span>}
            {settings.showCategory && card.category && settings.showFollowers && card.followers > 0 && <span aria-hidden="true">·</span>}
            {settings.showFollowers && card.followers > 0 && (
              <span className="inline-flex items-center gap-1 tabular-nums">
                <UserPlus className="w-3 h-3" />
                {formatFaNumber(card.followers)} فالوور
              </span>
            )}
          </div>
        </div>
      </div>
    </WidgetFrame>
  );
};

export const ViewerCounterRenderer: React.FC<{
  config: WidgetConfig<'viewer-counter'>;
  eventSource?: WidgetEventSource;
  isPreview?: boolean;
}> = ({ config, eventSource, isPreview = false }) => {
  const settings = config.settings as ViewerCounterSettings;
  const [count, setCount] = useState(isPreview ? 184 : 0);
  const [trend, setTrend] = useState<'up' | 'down' | 'none'>('none');

  useEffect(() => {
    if (!eventSource) return;
    return eventSource.subscribe((ev) => {
      if (ev.type !== 'viewer_count') return;
      const next = Number(ev.data.count ?? 0);
      setCount((prev) => {
        setTrend(next > prev ? 'up' : next < prev ? 'down' : 'none');
        return next;
      });
      setTimeout(() => setTrend('none'), 900);
    });
  }, [eventSource]);

  if (!isPreview && count < settings.hideBelowThreshold) return null;

  const trendColor =
    settings.changeAnimation === 'flash' && trend === 'up'
      ? '#3DDC84'
      : settings.changeAnimation === 'flash' && trend === 'down'
        ? '#FF5C5C'
        : config.design.colors.text;

  return (
    <WidgetFrame design={config.design}>
      <div className="flex items-center gap-2.5 tabular-nums">
        {settings.showIcon && (
          <Eye className="w-5 h-5 shrink-0" style={{ color: config.design.colors.accent }} />
        )}
        <span className="font-black text-[1.1em] transition-colors duration-300" style={{ color: trendColor }}>
          {formatFaNumber(count)}
        </span>
        {settings.label && (
          <span className="text-[0.72em]" style={{ color: config.design.colors.muted }}>
            {settings.label}
          </span>
        )}
      </div>
    </WidgetFrame>
  );
};
