import React, { useState } from 'react';
import {
  Disc3,
  Monitor,
  Music2,
  Pause,
  Play,
  Plus,
  SkipForward,
  Trash2,
  Volume2,
} from 'lucide-react';
import { usePatogh } from '../context/PatoghContext';
import { formatFaNumber } from '../utils/formatters';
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
    addSong,
    removeSong,
    skipSong,
  } = usePatogh();

  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    addSong(title, artist);
    setTitle('');
    setArtist('');
  };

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
            <div className="text-xs font-bold text-[var(--accent-ink)]">در حال پخش</div>
            {nowPlaying ? (
              <div className="flex items-center gap-4">
                <div
                  className={`w-16 h-16 rounded-2xl bg-gradient-to-br ${nowPlaying.coverTone} border border-[var(--border-strong)] flex items-center justify-center shrink-0`}
                >
                  <Disc3 className={`w-7 h-7 text-[#FFC966] ${songPlaying ? 'animate-spin' : ''}`} />
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="text-sm font-black text-[var(--text-primary)] truncate">
                    {nowPlaying.title}
                  </div>
                  <div className="text-xs text-[var(--text-secondary)] truncate">
                    {nowPlaying.artist} · درخواست {nowPlaying.requestedBy}
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)] tabular-nums">
                    مدت: {nowPlaying.duration}
                  </div>
                </div>
              </div>
            ) : (
              <div className="text-xs text-[var(--text-muted)] py-4">آهنگی در حال پخش نیست.</div>
            )}

            <div className="flex items-center gap-2 pt-1">
              <AmberButton
                onClick={() => setSongPlaying((v) => !v)}
                className="flex-1 text-xs"
              >
                {songPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                {songPlaying ? 'توقف موقت' : 'ادامه پخش'}
              </AmberButton>
              <GlassButton onClick={skipSong} className="text-xs">
                <SkipForward className="w-4 h-4" />
                آهنگ بعدی
              </GlassButton>
            </div>
          </GlassCard>

          <GlassCard className="space-y-3.5">
            <div className="text-sm font-extrabold text-[var(--text-primary)] inline-flex items-center gap-2">
              <Plus className="w-4 h-4 text-[var(--accent-ink)]" />
              افزودن آهنگ به صف (لینک یوتیوب یا عنوان)
            </div>
            <form onSubmit={handleAdd} className="space-y-3">
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="نام آهنگ یا لینک YouTube"
                className="glass-input w-full rounded-xl px-3.5 py-2.5 text-xs sm:text-sm"
              />
              <input
                type="text"
                value={artist}
                onChange={(e) => setArtist(e.target.value)}
                placeholder="نام هنرمند یا کانال"
                className="glass-input w-full rounded-xl px-3.5 py-2 text-xs"
              />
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
          <div className="text-sm font-extrabold text-[var(--text-primary)]">
            صف انتظار ({formatFaNumber(songQueue.length)})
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
                    <span className="text-xs font-bold text-[var(--accent-ink)] w-5">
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
                      <div className="text-[11px] text-[var(--text-muted)] truncate">
                        {song.artist} · درخواست <Bdi>{song.requestedBy}</Bdi> · {song.duration}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeSong(song.id)}
                    className="p-2 rounded-xl hover:bg-rose-500/15 text-[var(--text-muted)] hover:text-rose-400"
                    title="حذف از صف"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </GlassCard>
      </div>
    </div>
  );
}
