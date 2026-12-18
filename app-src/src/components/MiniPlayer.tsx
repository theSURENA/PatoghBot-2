import React, { useEffect, useRef, useState } from 'react';
import { Music2, Pause, Play, SkipForward, X } from 'lucide-react';
import { usePatogh } from '../context/PatoghContext';
import { requestApi } from '../api/client';

type Track = { id: number; audio_id: string | null; title: string; channel_title: string | null; requested_by: string | null };
type Board = { enabled: boolean; settings: { mode: string }; current: Track | null; queue: Track[]; paused: boolean; volume: number };

// شناسهٔ پخش‌کننده در یک برگه ثابت می‌ماند تا رفتن از صفحهٔ آهنگ به
// مینی‌پلیر (و برعکس) claim را از دست ندهد. randomUUID در بعضی
// مرورگرها/زمینه‌های ناامن نیست؛ نبودنش نباید صفحه را کرش کند.
export function playerId(): string {
  try {
    const saved = sessionStorage.getItem('patogh:player-id');
    if (saved) return saved;
    const id = typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `p-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
    sessionStorage.setItem('patogh:player-id', id);
    return id;
  } catch {
    return `p-${Math.random().toString(36).slice(2, 14)}`;
  }
}

// مینی‌پلیر: بیرون از صفحهٔ آهنگ هم پخش ادامه دارد. وقتی صفحهٔ آهنگ
// باز است این کامپوننت رندر نمی‌شود تا دو پخش‌کننده صدا را دوبل نکنند.
export function MiniPlayer() {
  const { session, page, setPage } = usePatogh();
  const [board, setBoard] = useState<Board | null>(null);
  const [claimed, setClaimed] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [id] = useState(playerId);
  const audio = useRef<HTMLAudioElement>(null);
  const channel = session.channel;
  const active = session.authenticated && !session.isDemo && page !== 'songs' &&
    !['landing', 'login', 'public', 'admin', 'miniapp', 'obs-monitor', 'raffle-overlay', 'not-found'].includes(page);

  useEffect(() => { setDismissed(false); }, [board?.current?.id]);
  useEffect(() => {
    if (!active) { setBoard(null); setClaimed(false); return; }
    let stop = false;
    const read = async () => {
      const r = await requestApi<{ view: Board; claimed: boolean }>('/api/songs/player/claim', {
        method: 'POST', body: JSON.stringify({ channel, player_id: id }),
      }).catch(() => null);
      if (stop || !r?.ok || !r.data?.view) return;
      setBoard(r.data.view); setClaimed(!!r.data.claimed);
    };
    void read();
    const timer = setInterval(() => { if (!document.hidden) void read(); }, 3500);
    return () => { stop = true; clearInterval(timer); };
  }, [active, channel, id]);

  const current = board?.current;
  const source = claimed && current?.audio_id && board?.settings?.mode !== 'off'
    ? 'https://api.audius.co/v1/tracks/' + encodeURIComponent(current.audio_id) + '/stream?app_name=Patogh'
    : undefined;
  useEffect(() => {
    const el = audio.current;
    if (!el) return;
    el.volume = Math.min(1, Math.max(0, (board?.volume ?? 80) / 100));
    if (!source || board?.paused) el.pause();
    else void el.play().catch(() => { /* مرورگر اجازه نداد؛ دکمهٔ پخش هست */ });
  }, [source, board?.paused, board?.volume, current?.id]);

  if (!active || dismissed || !board?.enabled || !current) return null;
  const control = async (action: string) => {
    const r = await requestApi<{ view: Board }>('/api/songs/control', { method: 'POST', body: JSON.stringify({ action }) }).catch(() => null);
    if (r?.ok && r.data?.view) setBoard(r.data.view);
  };
  return <div className="fixed z-40 bottom-[150px] lg:bottom-6 left-1/2 -translate-x-1/2 w-[min(430px,calc(100vw-1.5rem))]" aria-label="مینی‌پلیر آهنگ">
    <div className="glass-card px-3 py-2.5 flex items-center gap-2.5 border border-[var(--accent-border)] shadow-2xl">
      <audio ref={audio} key={current.id} src={source} preload="metadata"
        onEnded={async () => {
          const r = await requestApi<{ view: Board }>('/api/songs/player/ended', {
            method: 'POST', body: JSON.stringify({ channel, player_id: id, song_id: current.id }),
          }).catch(() => null);
          if (r?.ok && r.data?.view) setBoard(r.data.view);
        }} />
      <button type="button" onClick={() => setPage('songs')} className="min-w-0 flex-1 text-right flex items-center gap-2.5" title="باز کردن صف آهنگ">
        <span className="w-9 h-9 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[var(--accent-ink)] flex items-center justify-center shrink-0"><Music2 className="w-4 h-4" /></span>
        <span className="min-w-0">
          <span className="block text-xs font-extrabold truncate" dir="auto">{current.title}</span>
          <span className="block text-[10px] text-[var(--text-muted)] truncate">
            {board.paused ? 'مکث' : claimed ? 'در حال پخش' : 'پخش در برگهٔ دیگری فعال است'}
            {current.requested_by ? <> · اضافه‌شده توسط <bdi>{current.requested_by}</bdi></> : null}
            {board.queue?.length ? ` · ${(board.queue.length).toLocaleString('fa-IR')} آهنگ در صف` : ''}
          </span>
        </span>
      </button>
      <button type="button" aria-label={board.paused ? 'ادامهٔ پخش' : 'مکث'} className="amber-cta w-9 h-9 rounded-full flex items-center justify-center shrink-0"
        onClick={() => { if (board.paused) void control('resume'); else void control('pause'); }}>
        {board.paused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
      </button>
      <button type="button" aria-label="آهنگ بعدی" className="glass-btn w-9 h-9 rounded-full flex items-center justify-center shrink-0" onClick={() => void control('skip')}>
        <SkipForward className="w-4 h-4" />
      </button>
      <button type="button" aria-label="بستن مینی‌پلیر" className="w-7 h-7 rounded-full hover:bg-[var(--danger-soft)] text-[var(--text-muted)] flex items-center justify-center shrink-0" onClick={() => setDismissed(true)}>
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  </div>;
}
