import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Disc3,
  ExternalLink,
  Monitor,
  Music2,
  Pause,
  Play,
  Plus,
  SkipForward,
  Square,
  Trash2,
  Volume2,
} from 'lucide-react';
import { usePatogh } from '../context/PatoghContext';
import { formatFaNumber, formatSecondsToClock } from '../utils/formatters';
import { Bdi } from '../components/ui/Bdi';
import { AmberButton, EmptyState, GlassButton, GlassCard } from '../components/ui/GlassPrimitives';

const PRESET_PLAYLIST = [
  { title: 'Lo-Fi Tehran Rain', artist: 'Pardis Sound' },
  { title: 'Sunset Drive 1984', artist: 'Nima Synth' },
  { title: 'Chill Focus Beats', artist: 'Patogh Radio' },
];

export function SongsPage() {
  const {
    nowPlaying,
    songQueue,
    songOutputMode,
    setSongOutputMode,
    songPlaying,
    setSongPlaying,
    songElapsedSec,
    nowPlayingDurationSec,
    seekSong,
    addSong,
    playSongNow,
    moveSongInQueue,
    stopPlayback,
    removeSong,
    skipSong,
  } = usePatogh();

  const [titleOrUrl, setTitleOrUrl] = useState('');
  const [artist, setArtist] = useState('');
  const [customUrl, setCustomUrl] = useState('');

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = titleOrUrl.trim();
    if (!raw) return;
    const isUrlInput = /^https?:\/\//i.test(raw);
    addSong(raw, artist.trim(), 'استریمر', customUrl.trim() || (isUrlInput ? raw : undefined));
    setTitleOrUrl('');
    setArtist('');
    setCustomUrl('');
  };

  const progressPct =
    nowPlaying && nowPlayingDurationSec > 0
      ? Math.min(100, Math.max(0, (songElapsedSec / nowPlayingDurationSec) * 100))
      : 0;

  return (
    <div className="space-y-6">
      {/* Single Audio Output Mode Switch (OBS vs Web) */}
      <GlassCard className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="text-sm font-extrabold text-[var(--text-primary)] inline-flex items-center gap-2">
            <Volume2 className="w-4 h-4 text-[var(--accent-ink)]" />
            خروجی صدای فعال (یک خروجی در لحظه برای جلوگیری از دوبل شدن صدا)
          </div>
          <p className="text-xs text-[var(--text-secondary)]">
            یا صدا را فقط از <Bdi>OBS Browser Source</Bdi> پخش کنید یا فقط در همین مرورگر بشنوید.
          </p>
        </div>

        <div className="glass-panel rounded-full p-1 inline-flex items-center gap-1 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setSongOutputMode('obs')}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 ${
              songOutputMode === 'obs' ? 'amber-cta' : 'text-[var(--text-secondary)]'
            }`}
          >
            <Monitor className="w-3.5 h-3.5" />
            خروجی <Bdi>OBS</Bdi>
          </button>
          <button
            type="button"
            onClick={() => setSongOutputMode('web')}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 ${
              songOutputMode === 'web' ? 'amber-cta' : 'text-[var(--text-secondary)]'
            }`}
          >
            <Volume2 className="w-3.5 h-3.5" />
            پخش در مرورگر وب
          </button>
        </div>
      </GlassCard>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Now Playing + Add Song */}
        <div className="lg:col-span-5 space-y-5">
          <GlassCard className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-bold text-[var(--accent-ink)]">در حال پخش</div>
              {nowPlaying && (
                <span className="text-[11px] text-[var(--text-muted)]">
                  {songPlaying ? 'ویجت شناور روی کل سایت فعال است' : 'متوقف‌شده'}
                </span>
              )}
            </div>

            {nowPlaying ? (
              <>
                <div className="flex items-center gap-4">
                  <div
                    className={`w-16 h-16 rounded-2xl bg-gradient-to-br ${nowPlaying.coverTone} border border-[var(--border-strong)] flex items-center justify-center shrink-0`}
                  >
                    <Disc3
                      className={`w-7 h-7 text-[#FFC966] ${songPlaying ? 'animate-spin' : ''}`}
                      style={{ animationDuration: '5s' }}
                    />
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="text-sm font-black text-[var(--text-primary)] truncate">
                      {nowPlaying.title}
                    </div>
                    <div className="text-xs text-[var(--text-secondary)] truncate">
                      {nowPlaying.artist} · درخواست <Bdi>{nowPlaying.requestedBy}</Bdi>
                    </div>
                    <div className="flex items-center gap-2 text-[11px] text-[var(--text-muted)] tabular-nums">
                      <span>مدت: {nowPlaying.duration}</span>
                      {nowPlaying.url && (
                        <a
                          href={nowPlaying.url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-[var(--accent-ink)] hover:underline"
                        >
                          <ExternalLink className="w-3 h-3" />
                          لینک منبع
                        </a>
                      )}
                    </div>
                  </div>
                </div>

                {/* Progress bar + Scrubber */}
                <div className="space-y-1.5">
                  <div className="h-2 rounded-full bg-[var(--bg-elevated)] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-l from-[#F5B544] to-[#FFC966] transition-all duration-300"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={Math.max(1, nowPlayingDurationSec)}
                    value={Math.min(songElapsedSec, nowPlayingDurationSec)}
                    onChange={(e) => seekSong(Number(e.target.value))}
                    aria-label="جلو و عقب بردن آهنگ"
                    className="w-full accent-[#F5B544] h-1.5 cursor-pointer"
                  />
                  <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)] tabular-nums">
                    <span>{formatSecondsToClock(songElapsedSec)}</span>
                    <span>{formatSecondsToClock(nowPlayingDurationSec)}</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <AmberButton
                    onClick={() => setSongPlaying((v) => !v)}
                    className="flex-1 text-xs"
                  >
                    {songPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                    {songPlaying ? 'توقف موقت' : 'ادامه پخش'}
                  </AmberButton>
                  <GlassButton onClick={skipSong} className="text-xs">
                    <SkipForward className="w-4 h-4" />
                    بعدی
                  </GlassButton>
                  <GlassButton
                    onClick={stopPlayback}
                    className="text-xs text-rose-400 hover:bg-rose-500/15"
                    title="توقف کامل پخش و بستن ویجت"
                  >
                    <Square className="w-3.5 h-3.5" />
                    توقف
                  </GlassButton>
                </div>
              </>
            ) : (
              <div className="py-4 space-y-3 text-center">
                <div className="text-xs text-[var(--text-muted)]">
                  در حال حاضر هیچ آهنگی پخش نمی‌شود (ویجت شناور هم مخفی است).
                </div>
                {songQueue.length > 0 && (
                  <AmberButton
                    onClick={() => playSongNow(songQueue[0].id)}
                    className="text-xs mx-auto"
                  >
                    <Play className="w-4 h-4" />
                    شروع پخش اولین آهنگ صف
                  </AmberButton>
                )}
              </div>
            )}
          </GlassCard>

          <GlassCard className="space-y-3.5">
            <div className="text-sm font-extrabold text-[var(--text-primary)] inline-flex items-center gap-2">
              <Plus className="w-4 h-4 text-[var(--accent-ink)]" />
              افزودن آهنگ به صف (لینک یوتیوب یا عنوان)
            </div>
            <form onSubmit={handleAdd} className="space-y-3">
              <input
                type="text"
                value={titleOrUrl}
                onChange={(e) => setTitleOrUrl(e.target.value)}
                placeholder="نام آهنگ یا لینک مستقیم YouTube / SoundCloud"
                className="glass-input w-full rounded-xl px-3.5 py-2.5 text-xs sm:text-sm"
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  value={artist}
                  onChange={(e) => setArtist(e.target.value)}
                  placeholder="نام هنرمند یا کانال"
                  className="glass-input w-full rounded-xl px-3.5 py-2 text-xs"
                />
                <input
                  type="url"
                  value={customUrl}
                  onChange={(e) => setCustomUrl(e.target.value)}
                  placeholder="لینک اختیاری (https://...)"
                  className="glass-input w-full rounded-xl px-3.5 py-2 text-xs dir-ltr"
                />
              </div>
              <AmberButton type="submit" className="w-full text-xs">
                افزودن به صف پخش
              </AmberButton>
            </form>

            <div className="pt-2 border-t border-[var(--border-subtle)] space-y-2">
              <div className="text-[11px] font-semibold text-[var(--text-muted)]">
                پلی‌لیست شخصی آماده
              </div>
              <div className="flex flex-wrap gap-1.5">
                {PRESET_PLAYLIST.map((p) => (
                  <button
                    key={p.title}
                    type="button"
                    onClick={() => addSong(p.title, p.artist, 'پلی‌لیست استریمر')}
                    className="glass-btn px-3 py-1 rounded-full text-[11px]"
                  >
                    + {p.title}
                  </button>
                ))}
              </div>
            </div>
          </GlassCard>
        </div>

        {/* Queue */}
        <GlassCard className="lg:col-span-7 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="text-sm font-extrabold text-[var(--text-primary)]">
              صف انتظار ({formatFaNumber(songQueue.length)})
            </div>
            <span className="text-[11px] text-[var(--text-muted)]">
              پخش خودکار به آهنگ بعدی در پایان هر ترک
            </span>
          </div>
          {songQueue.length === 0 ? (
            <EmptyState
              icon={Music2}
              title="صف آهنگ خالی است"
              description="از فرم کنار یا دستور !آهنگ در چت می‌توانید آهنگ جدید اضافه کنید."
            />
          ) : (
            <div className="space-y-2.5">
              {songQueue.map((song, idx) => (
                <div
                  key={song.id}
                  className="glass-panel rounded-2xl p-3 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="text-xs font-bold text-[var(--accent-ink)] w-5 tabular-nums">
                      {formatFaNumber(idx + 1)}
                    </span>
                    <div
                      className={`w-10 h-10 rounded-xl bg-gradient-to-br ${song.coverTone} flex items-center justify-center shrink-0`}
                    >
                      <Music2 className="w-4 h-4 text-[#FFC966]" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-bold text-[var(--text-primary)] truncate">
                        {song.title}
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)] truncate flex items-center gap-1.5">
                        <span>
                          {song.artist} · درخواست <Bdi>{song.requestedBy}</Bdi> · {song.duration}
                        </span>
                        {song.url && (
                          <a
                            href={song.url}
                            target="_blank"
                            rel="noreferrer"
                            className="text-[var(--accent-ink)] hover:underline inline-flex items-center gap-0.5"
                            title="مشاهده لینک"
                          >
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => playSongNow(song.id)}
                      className="p-2 rounded-xl hover:bg-[var(--accent-soft)] text-[var(--accent-ink)]"
                      title="پخش فوری این آهنگ"
                      aria-label={`پخش ${song.title}`}
                    >
                      <Play className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveSongInQueue(song.id, 'up')}
                      disabled={idx === 0}
                      className="p-1.5 rounded-xl hover:bg-[var(--bg-elevated)] text-[var(--text-secondary)] disabled:opacity-30"
                      title="انتقال به بالا"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveSongInQueue(song.id, 'down')}
                      disabled={idx === songQueue.length - 1}
                      className="p-1.5 rounded-xl hover:bg-[var(--bg-elevated)] text-[var(--text-secondary)] disabled:opacity-30"
                      title="انتقال به پایین"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeSong(song.id)}
                      className="p-2 rounded-xl hover:bg-rose-500/15 text-[var(--text-muted)] hover:text-rose-400"
                      title="حذف از صف"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </GlassCard>
      </div>
    </div>
  );
}
