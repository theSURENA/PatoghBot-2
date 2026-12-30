import {usePlayerWindow,PlayerWindow,PopoutButton} from './PlayerWindow';
import {lockedPage} from '../access';
import React, { useEffect, useRef, useState } from 'react';
import { Music2, Pause, Play, SkipForward, X } from 'lucide-react';
import { usePatogh } from '../context/PatoghContext';
import { requestApi } from '../api/client';

export type Track = {
  id: number;
  audio_id: string | null;
  video_id?: string | null;
  channel_title: string | null;
  title: string;
  requested_by: string | null;
  duration_sec: number | null;
  status: string;
};
export type Board = {
  enabled: boolean;
  youtube_configured?: boolean;
  settings: {
    mode: string;
    youtube_enabled?: boolean;
    queue_cap: number;
    per_user_limit: number;
    user_cooldown_sec: number;
    max_duration_sec: number;
    skip_votes_needed: number;
  };
  current: Track | null;
  queue: Track[];
  history: Track[];
  volume: number;
  paused: boolean;
  skip_votes: number;
  player: { active: boolean; kind: string };
};
export function normalizeBoard(raw: any): Board | null {
  if (!raw || typeof raw !== 'object' || !raw.settings || typeof raw.settings !== 'object') return null;
  const track = (t: any): Track | null =>
    t && typeof t === 'object' && Number.isFinite(Number(t.id))
      ? {
          id: Number(t.id),
          audio_id: typeof t.audio_id === 'string' ? t.audio_id : null,
          video_id: typeof t.video_id === 'string' && /^[A-Za-z0-9_-]{11}$/.test(t.video_id) ? t.video_id : null,
          channel_title: typeof t.channel_title === 'string' ? t.channel_title : null,
          title: String(t.title || 'بدون عنوان'),
          requested_by: typeof t.requested_by === 'string' && t.requested_by ? t.requested_by : null,
          duration_sec: Number.isFinite(Number(t.duration_sec)) ? Number(t.duration_sec) : null,
          status: String(t.status || ''),
        }
      : null;
  const list = (v: any) => (Array.isArray(v) ? (v.map(track).filter(Boolean) as Track[]) : []);
  return {
    enabled: raw.enabled !== false,
    youtube_configured: raw.youtube_configured === true,
    settings: {
      mode: String(raw.settings.mode || 'site'),
      youtube_enabled: raw.settings.youtube_enabled === true,
      queue_cap: Number(raw.settings.queue_cap) || 50,
      per_user_limit: Number(raw.settings.per_user_limit) || 3,
      user_cooldown_sec: Number(raw.settings.user_cooldown_sec) || 0,
      max_duration_sec: Number(raw.settings.max_duration_sec) || 600,
      skip_votes_needed: Number(raw.settings.skip_votes_needed) || 3,
    },
    current: track(raw.current),
    queue: list(raw.queue),
    history: list(raw.history),
    volume: Number.isFinite(Number(raw.volume)) ? Number(raw.volume) : 80,
    paused: !!raw.paused,
    skip_votes: Number(raw.skip_votes) || 0,
    player: raw.player && typeof raw.player === 'object' ? raw.player : { active: false, kind: '' },
  };
}
const PlayerContext = React.createContext<ReturnType<typeof useEngine> | null>(null);
export function usePlayer() {
  const engine = React.useContext(PlayerContext);
  if (!engine) throw Error('Missing audio player');
  return engine;
}

function useEngine() {
  const { session, showToast } = usePatogh();
  const channel = session.channel;
  const popup=usePlayerWindow();
  // Browser tabs can inherit a copy of sessionStorage. Give each mounted
  // player its own lease instead of letting duplicated tabs share one.
  const [playerId] = useState(
    () =>
      globalThis.crypto?.randomUUID?.() ?? 'player-' + Date.now() + '-' + Math.random().toString(36).slice(2),
  );
  const [board, set] = useState<Board>();
  const [claimed, claim] = useState(false);
  const [error, fail] = useState('');
  const [message, status] = useState('');
  const [time, clock] = useState(0);
  const [duration, length] = useState(0);
  const audio = useRef<HTMLAudioElement>(null);
  const seq = useRef(0);
  const refresh = useRef<() => void>(() => {});
  const reload = React.useCallback(() => refresh.current(), []);
  const active = session.authenticated && !session.isDemo && !lockedPage(session,'songs');
  const handoffKey = 'pb-ended-player:' + channel;
  const currentId = board?.current?.id;
  const audioId = board?.current?.audio_id;
  const source =
    active && claimed && board?.enabled && board.settings.mode !== 'off' && audioId
      ? audioId.startsWith('local_')
        ? '/api/songs/media/' + encodeURIComponent(audioId)
        : 'https://api.audius.co/v1/tracks/' + encodeURIComponent(audioId) + '/stream?app_name=Patogh'
      : undefined;
  const accept = React.useCallback((next: Board) => {
    seq.current++;
    set(next);
    fail('');
  }, []);
  const play = React.useCallback(() => {
    const el = audio.current;
    if (!el?.getAttribute('src')) return;
    if (el.error) el.load();
    void el.play().catch((e) => {
      if (e.name !== 'AbortError' && el === audio.current)
        status(
          e.name === 'NotAllowedError'
            ? 'برای اجازهٔ مرورگر، شروع پخش را بزنید.'
            : 'صدا دریافت نشد. دوباره تلاش کنید یا آهنگ بعدی را بزنید.',
        );
    });
  }, []);
  useEffect(() => {
    if (!active) return;
    const release = () =>
      void fetch('/api/songs/player/release', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ channel, player_id: playerId }),
        keepalive: true,
      }).catch(() => {});
    const hide = () => {
      seq.current++;
      audio.current?.pause();
      claim(false);
      // A keepalive request may be dropped on reload. Only record a player
      // when the document actually leaves, never while a tab could be cloned.
      try { sessionStorage.setItem(handoffKey, playerId); } catch { /* lease expires */ }
      release();
    };
    window.addEventListener('pagehide', hide);
    window.addEventListener('pageshow', reload);
    return () => {
      window.removeEventListener('pagehide', hide);
      window.removeEventListener('pageshow', reload);
      release();
    };
  }, [active, channel, playerId, handoffKey]);
  useEffect(() => {
    if (!active) {
      claim(false);
      set(undefined);
      popup.host?.ownerDocument.defaultView?.close();
      return;
    }
    seq.current++;
    claim(false);
    set(undefined);
    fail('');
    let pending = false,
      stopped = false,
      expiry = 0;
    async function read() {
      if (stopped || pending) return;
      pending = true;
      const version = seq.current;
      let previous: string | null = null;
      try { previous = sessionStorage.getItem(handoffKey); } catch { /* storage disabled */ }
      if (previous && previous !== playerId) {
        await requestApi('/api/songs/player/release', {
          method: 'POST', body: JSON.stringify({channel, player_id: previous}),
        });
        if (stopped) return;
      }
      if (previous) {
        try { sessionStorage.removeItem(handoffKey); } catch { /* storage disabled */ }
      }
      const start = Date.now();
      const r = await requestApi<{ view: Board; claimed: boolean }>('/api/songs/player/claim', {
        method: 'POST',
        body: JSON.stringify({ channel, player_id: playerId }),
      });
      pending = false;
      if (stopped) return;
      const next = normalizeBoard(r.data?.view);
      if (!r.ok || !next) {
        fail(r.error || 'دریافت صف انجام نشد.');
        if ([401, 403, 409].includes(r.status)) claim(false);
        return;
      }
      const ttl = 13500 - (Date.now() - start);
      window.clearTimeout(expiry);
      const owns = !!r.data?.claimed && ttl > 0;
      claim(owns);
      if (owns)
        expiry = window.setTimeout(() => {
          audio.current?.pause();
          claim(false);
          fail('ارتباط پخش‌کننده قطع شد.');
        }, ttl);
      if (version === seq.current) set(next);
      fail('');
    }
    refresh.current = read;
    void read();
    const timer = setInterval(read, 3000);
    window.addEventListener('focus', read);
    return () => {
      stopped = true;
      refresh.current = () => {};
      clearInterval(timer);
      window.clearTimeout(expiry);
      window.removeEventListener('focus', read);
    };
  }, [active, channel, playerId, handoffKey]);
  useEffect(() => {
    const el = audio.current;
    // Two successive requests can share a URL. Reset the position even
    // when React has no src attribute to update.
    if (source && el && el.readyState > 0 && el.currentTime > 0) el.currentTime = 0;
    clock(0);
    length(el && Number.isFinite(el.duration) ? el.duration : 0);
    status('');
  }, [currentId, source]);
  useEffect(() => {
    if (audio.current) audio.current.volume = (board?.volume ?? 80) / 100;
  }, [board?.volume, currentId, source]);
  useEffect(() => {
    if (!source || board?.paused) audio.current?.pause();
    else play();
  }, [currentId, source, board?.paused, play]);

  const finish = async (expectedId = currentId, errored = false) => {
    if (!expectedId || expectedId !== currentId || !claimed) return;
    const r = await requestApi<{ view: Board }>('/api/songs/player/ended', {
      method: 'POST',
      body: JSON.stringify({ channel, player_id: playerId, song_id: expectedId, error: errored }),
    });
    const next = normalizeBoard(r.data?.view);
    if (r.ok && next) accept(next);
    else {
      fail(r.error || 'پایان آهنگ تأیید نشد.');
      status('پایان پخش تأیید نشد.');
    }
  };
  const control = async (action: string) => {
    const r = await requestApi<{ view: Board }>('/api/songs/control', {
      method: 'POST',
      body: JSON.stringify({ action, channel }),
    });
    const next = normalizeBoard(r.data?.view);
    if (r.ok && next) accept(next);
    else showToast(r.error || 'کنترل پخش انجام نشد.', 'error');
  };
  return {
    board,
    ...popup,
    accept,
    claimed,
    error,
    message,
    time,
    duration,
    audio,
    source,
    status,
    clock,
    length,
    play,
    reload,
    control,
    finish,
  };
}

export function SongPlayer({ children }: { children: React.ReactNode }) {
  const engine = useEngine();
  const { audio, source, status, clock, length, finish } = engine;
  return (
    <PlayerContext.Provider value={engine}>
      <audio
        ref={audio}
        src={source}
        preload="metadata"
        onPlaying={() => status('در حال پخش')}
        onPause={(e) => {
          if (!e.currentTarget.ended) status('');
        }}
        onWaiting={() => status('در حال دریافت صدا…')}
        onTimeUpdate={(e) => clock(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) =>
          length(Number.isFinite(e.currentTarget.duration) ? e.currentTarget.duration : 0)
        }
        onError={() => {
          if (source) status('صدا دریافت نشد. دوباره تلاش کنید یا آهنگ بعدی را بزنید.');
        }}
        onEnded={() => void finish()}
      />
      <PlayerWindow/>
      {children}
    </PlayerContext.Provider>
  );
}

export function MiniPlayer() {
  const { page, setPage } = usePatogh();
  const { board, claimed, message, play, source, control } = usePlayer();
  const [dismissed, setDismissed] = useState(false);
  const current = board?.current;
  useEffect(() => setDismissed(false), [current?.id]);
  if (page === 'songs' || dismissed || !board?.enabled || !current || board.settings.mode === 'off')
    return null;
  const video = !current.audio_id && !!current.video_id;
  const retry = !!source && !board.paused && message !== 'در حال پخش';
  return (
    <div
      className="fixed z-40 bottom-[150px] lg:bottom-6 left-1/2 -translate-x-1/2 w-[min(430px,calc(100vw-1.5rem))]"
      aria-label="مینی‌پلیر آهنگ"
    >
      <div className="glass-card px-3 py-2.5 flex items-center gap-2.5 border border-[var(--accent-border)] shadow-2xl">
        <button
          type="button"
          onClick={() => setPage('songs')}
          className="min-w-0 flex-1 text-right flex items-center gap-2.5"
          title="باز کردن صف آهنگ"
        >
          <span className="w-9 h-9 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[var(--accent-ink)] flex items-center justify-center shrink-0">
            <Music2 className="w-4 h-4" />
          </span>
          <span className="min-w-0">
            <span className="block text-xs font-extrabold truncate" dir="auto">
              {current.title}
            </span>
            <span className="block text-[10px] text-[var(--text-muted)] truncate">
              {board.paused ? 'مکث' : claimed ? message || 'در انتظار پخش' : 'پخش در برگهٔ دیگری فعال است'}
              {current.requested_by ? (
                <>
                  {' '}
                  · اضافه‌شده توسط <bdi>{current.requested_by}</bdi>
                </>
              ) : null}
              {board.queue?.length ? ` · ${board.queue.length.toLocaleString('fa-IR')} آهنگ در صف` : ''}
            </span>
          </span>
        </button>
        <button
          type="button"
          aria-label={video ? 'باز کردن پلیر تصویری یوتیوب' : retry ? 'شروع پخش' : board.paused ? 'ادامهٔ پخش' : 'مکث'}
          className="amber-cta w-9 h-9 rounded-full flex items-center justify-center shrink-0"
          onClick={() => {
            if (video) { setPage('songs'); return; }
            if (retry) play();
            else if (board.paused) void control('resume');
            else void control('pause');
          }}
        >
          {video || board.paused || retry ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
        </button>
        <button
          type="button"
          aria-label="آهنگ بعدی"
          className="glass-btn w-9 h-9 rounded-full flex items-center justify-center shrink-0"
          onClick={() => void control('skip')}
        >
          <SkipForward className="w-4 h-4" />
        </button>
        <PopoutButton/>
        <button
          type="button"
          aria-label="بستن مینی‌پلیر"
          className="w-7 h-7 rounded-full hover:bg-[var(--danger-soft)] text-[var(--text-muted)] flex items-center justify-center shrink-0"
          onClick={() => setDismissed(true)}
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
