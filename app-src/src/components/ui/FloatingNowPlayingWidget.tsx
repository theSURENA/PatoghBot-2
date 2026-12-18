import React from 'react';
import { Disc3, ListMusic, Pause, Play, SkipForward, Square, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { usePatogh } from '../../context/PatoghContext';
import { formatSecondsToClock } from '../../utils/formatters';

export function FloatingNowPlayingWidget() {
  const {
    nowPlaying,
    songPlaying,
    setSongPlaying,
    songElapsedSec,
    nowPlayingDurationSec,
    skipSong,
    stopPlayback,
    setPage,
    page,
  } = usePatogh();

  // Song queue is temporarily closed (batch 28): never show the floating
  // now-playing widget while the section is درحال ساخت.
  const SONGS_CLOSED = true;
  if (
    SONGS_CLOSED ||
    !nowPlaying ||
    page === 'obs-monitor' ||
    page === 'raffle-overlay' ||
    page === 'miniapp' ||
    page === 'admin'
  ) {
    return null;
  }

  const pct =
    nowPlayingDurationSec > 0
      ? Math.min(100, Math.round((songElapsedSec / nowPlayingDurationSec) * 100))
      : 0;

  return (
    <AnimatePresence>
      <motion.div
        key={nowPlaying.id}
        initial={{ opacity: 0, y: 18, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 14, scale: 0.96 }}
        transition={{ duration: 0.22 }}
        className="fixed bottom-[128px] lg:bottom-20 left-3 sm:left-6 z-30 w-[290px] sm:w-[325px] max-w-[calc(100vw-1.5rem)]"
        aria-label="ویجت آهنگ در حال پخش"
      >
        <div className="glass-card p-3 space-y-2.5 border border-[var(--accent-border)] shadow-2xl">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setPage('songs')}
              className={`w-11 h-11 rounded-2xl bg-gradient-to-br ${nowPlaying.coverTone} border border-[var(--border-strong)] flex items-center justify-center shrink-0 hover:scale-105 transition-transform`}
              title="باز کردن صف آهنگ"
            >
              <Disc3
                className={`w-5 h-5 text-[#FFC966] ${songPlaying ? 'animate-spin' : ''}`}
              />
            </button>

            <button
              type="button"
              onClick={() => setPage('songs')}
              className="min-w-0 flex-1 text-right focus:outline-none"
            >
              <div className="text-[10px] font-bold text-[var(--accent-ink)] inline-flex items-center gap-1">
                <ListMusic className="w-3 h-3" />
                <span>{songPlaying ? 'در حال پخش' : 'متوقف‌شده'}</span>
              </div>
              <div className="text-xs font-extrabold text-[var(--text-primary)] truncate">
                {nowPlaying.title}
              </div>
              <div className="text-[10px] text-[var(--text-muted)] truncate">
                {nowPlaying.artist} · درخواست {nowPlaying.requestedBy}
              </div>
            </button>

            <button
              type="button"
              onClick={stopPlayback}
              className="w-7 h-7 rounded-full hover:bg-[var(--danger-soft)] text-[var(--text-muted)] hover:text-[var(--danger)] flex items-center justify-center shrink-0"
              title="بستن و توقف پخش"
              aria-label="توقف کامل پخش"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Live progress bar */}
          <div className="space-y-1">
            <div className="h-1.5 rounded-full bg-[var(--bg-elevated)] overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${pct}%`,
                  background: 'linear-gradient(90deg, #FFC966, #F5B544)',
                }}
              />
            </div>
            <div className="flex items-center justify-between text-[10px] text-[var(--text-muted)] tabular-nums">
              <span>{formatSecondsToClock(songElapsedSec)}</span>
              <span>{nowPlaying.duration}</span>
            </div>
          </div>

          {/* Compact playback controls */}
          <div className="flex items-center justify-between gap-1.5 pt-0.5">
            <button
              type="button"
              onClick={() => setSongPlaying((v) => !v)}
              className="amber-cta flex-1 py-1.5 px-3 rounded-xl text-[11px] font-extrabold inline-flex items-center justify-center gap-1.5"
            >
              {songPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{songPlaying ? 'توقف' : 'پخش'}</span>
            </button>
            <button
              type="button"
              onClick={skipSong}
              className="glass-btn py-1.5 px-2.5 rounded-xl text-[11px] font-bold inline-flex items-center gap-1"
              title="آهنگ بعدی"
            >
              <SkipForward className="w-3.5 h-3.5" />
              <span>بعدی</span>
            </button>
            <button
              type="button"
              onClick={stopPlayback}
              className="glass-btn py-1.5 px-2 rounded-xl text-[11px] text-[var(--danger)] hover:bg-[var(--danger-soft)]"
              title="توقف کامل"
              aria-label="توقف کامل"
            >
              <Square className="w-3 h-3" />
            </button>
          </div>
        </div>
      </motion.div>
    </AnimatePresence>
  );
}
