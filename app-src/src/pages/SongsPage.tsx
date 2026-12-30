import {PopoutButton} from '../components/PlayerWindow';
import React, { useEffect, useRef, useState } from 'react';
import {
  Music2,
  ArrowUp,
  ArrowDown,
  Plus,
  Search,
  Trash2,
  Radio,
  ListMusic,
  History,
  SlidersHorizontal,
  ChevronDown,
  Pause,
  Play,
  SkipForward,
  Volume2,
  RotateCcw,
  MessageSquareText,
} from 'lucide-react';
import { usePatogh } from '../context/PatoghContext';
import { requestApi } from '../api/client';
import { AmberButton, GlassButton, SegmentedTabs, StatusBadge } from '../components/ui/GlassPrimitives';
import { SurfaceState } from '../components/ui/SurfaceState';
import { normalizeBoard, usePlayer, type Track, type Board } from '../components/MiniPlayer';
import { MusicLibrary } from './MusicLibrary';
import {YouTubePlayer} from '../components/YouTubePlayer';
const modes = { site: 'پخش در سایت', off: 'فقط صف' };
const fa = (n: number) => n.toLocaleString('fa-IR');
function TrackInfo({ track }: { track: Track }) {
  return (
    <div className="min-w-0 flex-1 break-words">
      <strong dir="auto" className="text-[13.5px] font-bold text-[var(--text-primary)]">
        {track.title}
      </strong>
      {track.channel_title && (
        <>
          {' '}
          <bdi className="text-[13px] text-[var(--text-secondary)]">{track.channel_title}</bdi>
        </>
      )}
      <p className="text-xs leading-6 text-[var(--text-muted)]">
        {track.video_id && !track.audio_id ? 'YouTube · ' : track.audio_id?.startsWith('local_') ? 'فایل کانال · ' : track.audio_id ? 'Audius · ' : ''}
        {track.requested_by ? (
          <>
            درخواست <bdi>{track.requested_by}</bdi>
          </>
        ) : (
          'درخواست آهنگ'
        )}
        {!!track.duration_sec &&
          track.duration_sec > 0 &&
          ' · ' +
            fa(Math.floor(track.duration_sec / 60)) +
            ' دقیقه و ' +
            fa(track.duration_sec % 60) +
            ' ثانیه'}
      </p>
    </div>
  );
}
const rankChip =
  'w-6 h-6 shrink-0 rounded-lg bg-[var(--accent-soft)] text-[var(--accent-ink)] text-xs font-extrabold flex items-center justify-center';
function Fold({
  title,
  icon: Icon,
  children,
}: {
  title: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
  children: React.ReactNode;
}) {
  return (
    <details className="glass-panel group px-3.5 py-3">
      <summary className="flex cursor-pointer list-none items-center gap-2 text-[13px] font-bold text-[var(--text-primary)] [&::-webkit-details-marker]:hidden">
        <Icon size={16} className="text-[var(--accent-ink)]" />
        {title}
        <ChevronDown
          size={16}
          className="ms-auto text-[var(--text-muted)] transition-transform group-open:rotate-180"
        />
      </summary>
      <div className="space-y-3 pt-3 text-[13px] leading-7 text-[var(--text-secondary)]">{children}</div>
    </details>
  );
}

function demoBoard() {
  const song = (id: number, title: string, duration_sec: number) => ({ id, title, duration_sec });
  return normalizeBoard({
    settings: { mode: 'site' },
    current: song(1, 'آهنگ نمایشی پاتوق', 189),
    queue: [song(2, 'درخواست دوم', 201), song(3, 'درخواست سوم', 172)],
  })!;
}

function updateDemo(b: Board, path: string, data: Record<string, unknown>): Board {
  if (path === '/settings') {
    const changes = Object.fromEntries(
      Object.entries(data).map(([k, v]) => [k, k === 'mode' ? v : Number(v)]),
    );
    return { ...b, settings: { ...b.settings, ...changes } };
  }
  if (path === '/control') {
    if (data.action === 'volume') return { ...b, volume: Number(data.value) };
    if (data.action === 'skip' && b.current)
      return {
        ...b,
        paused: false,
        current: b.queue[0] ?? null,
        queue: b.queue.slice(1),
        history: [{ ...b.current, status: 'skipped' }, ...b.history],
      };
    return { ...b, paused: data.action === 'pause' };
  }
  if (path === '/reorder' && Array.isArray(data.ids)) {
    const order = data.ids;
    return { ...b, queue: b.queue.slice().sort((a, c) => order.indexOf(a.id) - order.indexOf(c.id)) };
  }
  if (path.endsWith('/remove'))
    return { ...b, queue: b.queue.filter((t) => t.id !== Number(path.split('/')[1])) };
  const item: Track = {
    id: Date.now(),
    title: String(data.query).trim(),
    channel_title: null,
    audio_id: null,
    duration_sec: null,
    requested_by: null,
    status: 'queued',
  };
  return b.current || b.settings.mode === 'off' ? { ...b, queue: [...b.queue, item] } : { ...b, current: item };
}

export function SongsPage() {
  const { session, showToast } = usePatogh();
  const engine = usePlayer();
  const [demo, setDemo] = useState(() => (session.isDemo ? demoBoard() : undefined));
  const board = session.isDemo ? demo : engine.board;
  const { audio, source, claimed, play, message, time, duration, error, reload, accept } = engine;
  const audioId = board?.current?.audio_id;
  const [history, showHistory] = useState(false);
  const [level, setLevel] = useState<number>();
  const volume = level ?? board?.volume ?? 80;
  const searchVersion = useRef(0);
  const [query, search] = useState('');
  const [provider,setProvider]=useState<'auto'|'audio'|'youtube'>('auto');
  const [results, setResults] = useState<
    Array<{ audio_id?: string; video_id?: string; title: string; channel_title: string; duration_sec: number }>
  >([]);
  const [searching, setSearching] = useState(false);
  const [busy, wait] = useState(false);
  const writes = useRef(false);
  const [requestError, setRequestError] = useState('');
  const activeChannel = useRef(session.channel);
  activeChannel.current = session.channel;
  useEffect(() => {
    if (audio.current) audio.current.volume = volume / 100;
  }, [volume, audio, source]);

  async function write(path: string, body: Record<string, unknown>) {
    if (writes.current) return false;
    if (session.isDemo) {
      setDemo((b) => b && updateDemo(b, path, body));
      return true;
    }
    const channel = session.channel;
    writes.current = true;
    wait(true);
    setRequestError('');
    try {
      const r = await requestApi<{ view?: Board; song?: Track; inserted?: number[] }>('/api/songs' + path, {
        method: path === '/settings' ? 'PUT' : 'POST',
        body: JSON.stringify(body),
      });
      if (activeChannel.current !== channel) return false;
      if (!r.ok || !r.data) {
        const reason = r.error || 'درخواست ثبت نشد.';
        setRequestError(reason);
        showToast(reason, 'error');
        return false;
      }
      let view = normalizeBoard(r.data.view);
      if (path === '' || path === '/library/queue') {
        const ids = r.data.inserted ?? [r.data.song?.id];
        const check = await requestApi<Board>('/api/songs', { cache: 'no-store' });
        const saved = normalizeBoard(check.data);
        if (activeChannel.current !== channel) return false;
        if (
          !check.ok ||
          !saved ||
          !ids.length ||
          !ids.every((id) => id && [saved.current, ...saved.queue, ...saved.history].some((t) => t?.id === id))
        ) {
          const reason = 'ثبت در صف با بازخوانی تأیید نشد. پیش از تکرار، صف و تاریخچه را بررسی کن.';
          setRequestError(reason);
          showToast(reason, 'error');
          reload();
          return false;
        }
        view = saved;
        showToast(
          r.data.song ? 'به صف اضافه شد · ' + r.data.song.title : fa(ids.length) + ' قطعه به صف اضافه شد.',
          'success',
        );
      }
      if (path === '/settings') {
        const check = await requestApi<Board>('/api/songs', { cache: 'no-store' });
        view = normalizeBoard(check.data);
        if (activeChannel.current !== channel) return false;
        if (
          !check.ok ||
          !view ||
          Object.entries(body).some(
            ([key, value]) => String(view!.settings[key as keyof Board['settings']]) !== String(value),
          )
        ) {
          showToast(check.error || 'تنظیمات صف پس از خواندن دوباره تأیید نشد.', 'error');
          reload();
          return false;
        }
        showToast('تنظیمات صف ذخیره شد.', 'success');
      }
      if (view) {
        accept(view);
      }
      return true;
    } finally {
      writes.current = false;
      wait(false);
    }
  }
  async function commitVolume(value: number) {
    try {
      if (value !== board?.volume) await write('/control', { action: 'volume', value });
    } finally {
      setLevel(undefined);
    }
  }
  async function add(body: Record<string, unknown>) {
    if (await write('', body)) {
      searchVersion.current++;
      search('');
      setResults([]);
      showHistory(false);
    }
  }
  async function find() {
    if (searching || !query.trim()) return;
    const version = ++searchVersion.current;
    setSearching(true);
    setResults([]);
    setRequestError('');
    const r = await requestApi<{ items: typeof results }>('/api/songs/search', {
      method: 'POST',
      body: JSON.stringify({ query,provider }),
    });
    setSearching(false);
    if (searchVersion.current !== version) return;
    if (!r.ok || !r.data?.items?.length) {
      const reason = r.error || 'نتیجهٔ مطمئنی پیدا نشد؛ نام خواننده را هم بنویسید.';
      setRequestError(reason);
      showToast(reason, 'error');
      return;
    }
    setResults(r.data.items.slice(0, 8));
  }
  if (!board)
    return (
      <SurfaceState
        kind={error ? 'error' : 'loading'}
        title={error || 'در حال دریافت صف آهنگ…'}
        onAction={error ? () => reload() : undefined}
      />
    );
  if (!board.enabled) return <SurfaceState title="صف آهنگ برای این کانال غیرفعال است." />;
  const { settings, current, queue, paused } = board;
  const site = settings.mode !== 'off';
  const stamp = (n: number) =>
    [Math.floor(n / 60), Math.floor(n % 60)].map((x) => String(x).padStart(2, '0')).join(':');
  const move = (index: number, d: number) => {
    const ids = queue.map((s) => s.id);
    [ids[index], ids[index + d]] = [ids[index + d], ids[index]];
    void write('/reorder', { ids });
  };

  const videoId=current?.audio_id ? null : current?.video_id;
  const videoEligible=!!(settings.youtube_enabled&&board.youtube_configured&&videoId);
  const playing = (!!source || videoEligible) && !paused && !error && message === 'در حال پخش';
  const statusText = error
    ? 'ارتباط قطع است'
    : !current
      ? 'آمادهٔ درخواست'
      : !site
        ? 'فقط صف'
        : paused
          ? 'مکث'
          : session.isDemo
            ? 'نمایش بی‌صدا'
            : !claimed
              ? 'پخش در تب دیگر'
              : !audioId && !videoEligible
                ? 'درخواست تصویری غیرفعال یا قدیمی'
                : message || 'در انتظار پخش';
  const activeCount = queue.length + Number(!!current);
  const full = activeCount >= settings.queue_cap;
  const total = queue.reduce((sum, t) => sum + (t.duration_sec || 0), 0);
  return (
    <div className="song-desk space-y-4">
      {error && <SurfaceState kind="error" title={error} onAction={() => reload()} />}
      <div className="pb-toolbar">
        <p className="pb-intro">
          {session.isDemo
            ? 'صف تمرینی است. صدا پخش نمی‌شود و تغییرات فقط تا خروج از این صفحه می‌مانند.'
            : site
              ? 'برای پخش، یک تب از پنل را باز نگه دار.'
              : 'درخواست‌ها در صف می‌مانند و صدایی پخش نمی‌شود.'}
        </p>
        <SegmentedTabs
          layoutId="songs-mode"
          ariaLabel="حالت پخش"
          value={site ? 'site' : 'off'}
          onChange={(key) => {
            if (!busy) void write('/settings', { mode: key });
          }}
          items={Object.entries(modes).map(([id, label]) => ({ id, label }))}
        />
      </div>

      <div className="song-columns">
        <section className="song-deck space-y-4" aria-label="پخش‌کننده" data-playing={playing}>
          <div className="pb-card-head">
            <h2>
              <Radio size={18} />
              پخش‌کننده
            </h2>
            {!session.isDemo&&<PopoutButton/>}<StatusBadge tone={error ? 'danger' : playing ? 'success' : 'muted'}>{statusText}</StatusBadge>
          </div>
          <div className="song-sleeve">
            <div className="song-record" aria-hidden="true">
              <Music2 size={21} />
            </div>
            <div className="min-w-0">
              <div className="song-meter" aria-hidden="true">
                {Array.from({ length: 15 }, (_, i) => (
                  <i key={i} style={{ height: 4 + ((i * 7) % 17), animationDelay: -i * 0.12 + 's' }} />
                ))}
              </div>
              {current ? <TrackInfo track={current} /> : <p>منتظر اولین درخواست</p>}
            </div>
          </div>
          {!session.isDemo && site && videoEligible && !engine.host && <YouTubePlayer/>}
          {!session.isDemo && site && videoId && !videoEligible && <p className="pb-card-sub">پلیر رسمی یوتیوب فعال نیست؛ می‌توانید نسخه صوتی مجاز را پیدا کنید.</p>}
          {!session.isDemo && site && current && !audioId && !videoEligible && (
            <GlassButton disabled={busy} onClick={() => write('/' + current.id + '/audio', {})}>
              یافتن نسخهٔ صوتی با همین نام
            </GlassButton>
          )}
          {source && (
            <div className="space-y-3">
              <div
                dir="ltr"
                className="flex items-center gap-3 text-xs tabular-nums text-[var(--text-muted)]"
              >
                <span>{stamp(time)}</span>
                <input
                  className="min-w-0 flex-1 accent-[var(--accent)]"
                  aria-label="زمان پخش"
                  type="range"
                  min={0}
                  max={duration || 1}
                  step={0.1}
                  value={Math.min(time, duration)}
                  disabled={!duration}
                  onChange={(e) => {
                    if (audio.current) audio.current.currentTime = +e.target.value;
                  }}
                />
                <span>{stamp(duration)}</span>
              </div>
              {!paused && (
                <div className="flex flex-wrap gap-2">
                  {!playing && (
                    <GlassButton onClick={play}>
                      <Play size={16} />
                      شروع پخش
                    </GlassButton>
                  )}
                  <GlassButton
                    onClick={() => {
                      if (audio.current) audio.current.currentTime = 0;
                    }}
                  >
                    <RotateCcw size={16} />
                    از ابتدا
                  </GlassButton>
                </div>
              )}
            </div>
          )}
          {current && (
            <div className="pb-player-controls flex flex-wrap items-center gap-2">
              {site && (
                <AmberButton
                  disabled={busy}
                  onClick={() => write('/control', { action: paused ? 'resume' : 'pause' })}
                >
                  {paused ? <Play size={16} /> : <Pause size={16} />}
                  {paused ? 'ادامه' : 'مکث'}
                </AmberButton>
              )}
              <GlassButton disabled={busy} onClick={() => write('/control', { action: 'skip' })}>
                <SkipForward size={16} />
                آهنگ بعدی
              </GlassButton>
              <StatusBadge>
                رأی رد {fa(board.skip_votes)} از {fa(settings.skip_votes_needed)}
              </StatusBadge>
            </div>
          )}
          <label className="glass-panel flex items-center gap-3 p-3.5 text-[13px] font-semibold text-[var(--text-secondary)]">
            <Volume2 size={17} className="shrink-0 text-[var(--accent-ink)]" />
            صدا
            <input
              aria-label="بلندی صدا"
              className="min-w-0 flex-1 accent-[var(--accent)]"
              type="range"
              min="0"
              max="100"
              dir="ltr"
              value={volume}
              disabled={busy || !site}
              onChange={(e) => setLevel(+e.target.value)}
              onPointerUp={(e) => commitVolume(+e.currentTarget.value)}
              onKeyUp={(e) => commitVolume(+e.currentTarget.value)}
              onPointerCancel={() => setLevel(undefined)}
              onBlur={(e) => {
                if (level !== undefined && !busy) void commitVolume(+e.currentTarget.value);
              }}
            />
            <span className="tabular-nums">{fa(volume)}٪</span>
          </label>
          <Fold title="تنظیمات درخواست" icon={SlidersHorizontal}>
            <form
              className="space-y-3"
              key={JSON.stringify(settings)}
              onSubmit={(e) => {
                e.preventDefault();
                void write('/settings', {
                  ...Object.fromEntries(new FormData(e.currentTarget)),
                  mode: site ? 'site' : 'off',
                });
              }}
            >
              <div className="grid gap-3 sm:grid-cols-2">
                {(
                  [
                    ['max_duration_sec', 'حداکثر زمان به ثانیه', 60, 3600],
                    ['queue_cap', 'ظرفیت صف', 1, 200],
                    ['per_user_limit', 'سهم هر بیننده', 1, 20],
                    ['user_cooldown_sec', 'فاصلهٔ درخواست‌ها به ثانیه', 0, 600],
                    ['skip_votes_needed', 'رأی لازم برای رد', 1, 50],
                  ] as const
                ).map(([name, label, min, max]) => (
                  <label
                    key={name}
                    className="space-y-1.5 text-xs font-semibold text-[var(--text-secondary)]"
                  >
                    {label}
                    <input
                      className="glass-input w-full rounded-[14px] px-3 py-2.5 text-sm"
                      type="number"
                      required
                      name={name}
                      min={min}
                      max={max}
                      defaultValue={settings[name]}
                    />
                  </label>
                ))}
              </div>
              <GlassButton type="submit" disabled={busy}>
                ذخیره تنظیمات صف
              </GlassButton>
            </form>
          </Fold>
          <Fold title="درخواست از چت و محدودیت زمان" icon={MessageSquareText}>
            <p>
              در چت بنویسید <bdi>!آهنگ نام آهنگ</bdi> یا نام خواننده را پس از فرمان بگذارید. اولین نسخهٔ مرتبط
              و قابل پخش تا {fa(settings.max_duration_sec / 60)} دقیقه وارد صف می‌شود. برای دیدن نوبت‌ها{' '}
              <bdi>!صف‌آهنگ</bdi> را بفرستید.
            </p>
          </Fold>
        </section>
        <section className="song-list space-y-4" aria-label="مدیریت صف">
          <div className="pb-card-head">
            <h2>
              <ListMusic size={18} />
              درخواست‌ها
            </h2>
            <StatusBadge tone="accent">
              {fa(activeCount)} از {fa(settings.queue_cap)} نوبت
            </StatusBadge>
          </div>
          {session.isDemo ? (
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (query.trim()) void add({ query });
              }}
            >
              <input
                className="glass-input min-w-0 flex-1 rounded-[14px] px-3 py-2 text-sm"
                aria-label="عنوان درخواست"
                placeholder="عنوان درخواست"
                maxLength={90}
                value={query}
                onChange={(e) => search(e.target.value)}
              />
              <AmberButton type="submit" disabled={!query.trim() || full}>
                <Plus size={16} />
                افزودن
              </AmberButton>
            </form>
          ) : (
            <>
              <div className="glass-panel p-3 space-y-2">
                <label className="flex items-center gap-2 text-xs leading-6">
                  <input type="checkbox" checked={!!settings.youtube_enabled} disabled={busy || !board.youtube_configured}
                    onChange={e=>{if(!e.target.checked)setProvider('auto');void write('/settings',{youtube_enabled:e.target.checked});}}/>
                  فعال کردن پلیر رسمی یوتیوب (فقط برای محتوای دارای مجوز استفاده)
                </label>
                {!board.youtube_configured&&<p className="pb-card-sub">جستجوی یوتیوب هنوز در سرور تنظیم نشده است؛ فایل‌های کانال و Audius مستقل باقی می‌مانند.</p>}
              </div>
              <label className="flex items-center gap-2 text-xs">
                منبع درخواست
                <select className="glass-input rounded-lg px-2 py-1" aria-label="منبع درخواست" value={provider}
                  disabled={busy||searching}
                  onChange={e=>{searchVersion.current++;setProvider(e.target.value as typeof provider);setResults([]);setRequestError('');}}>
                  <option value="auto">خودکار؛ اول صوت، سپس یوتیوب</option>
                  <option value="audio">فقط فایل صوتی و Audius</option>
                  <option value="youtube" disabled={!settings.youtube_enabled||!board.youtube_configured}>فقط یوتیوب</option>
                </select>
              </label>
              <form
                className="flex flex-wrap gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!busy && !searching && !full && query.trim()) void add({ query,provider });
                }}
              >
                <input
                  className="glass-input min-w-0 flex-1 rounded-[14px] px-3.5 py-2.5 text-sm"
                  aria-label="نام آهنگ یا نام خواننده"
                  placeholder="نام، خواننده یا لینک آهنگ"
                  dir="auto"
                  maxLength={500}
                  disabled={busy}
                  required
                  value={query}
                  onChange={(e) => {
                    searchVersion.current++;
                    search(e.target.value);
                    setResults([]);
                    setRequestError('');
                  }}
                />
                <AmberButton disabled={busy || searching || full || !query.trim()} type="submit" aria-busy={busy}>
                  <Plus size={16} />
                  {busy ? 'در حال ثبت…' : 'افزودن به صف'}
                </AmberButton>
                <GlassButton disabled={busy || searching || !query.trim()} onClick={find}>
                  <Search size={16} />
                  {searching ? 'در حال جست‌وجو…' : 'دیدن نسخه‌ها'}
                </GlassButton>
              </form>
              {!!results.length && (
                <div className="space-y-2.5" aria-label="نتیجه‌های جست‌وجو">
                  <p className="pb-card-sub">
                    نتیجه‌ها از مرتبط‌ترین چیده شده‌اند؛ همان نسخه‌ای را که می‌خواهید به صف اضافه کنید تا آهنگ
                    اشتباه نیاید.
                  </p>
                  {results.map((item) => (
                    <div key={item.audio_id || item.video_id} className="glass-panel flex flex-wrap items-center gap-3 p-3.5">
                      <div className="min-w-0 flex-1 basis-48">
                        <strong
                          dir="auto"
                          className="block truncate text-[13.5px] font-bold text-[var(--text-primary)]"
                        >
                          {item.title}
                        </strong>
                        <span className="text-xs leading-6 text-[var(--text-muted)]">
                          <bdi>{item.channel_title}</bdi> · {item.video_id ? 'YouTube' : item.audio_id?.startsWith('local_') ? 'فایل کانال' : 'Audius'}
                          {!!item.duration_sec &&
                            ' · ' +
                              fa(Math.floor(item.duration_sec / 60)) +
                              ':' +
                              String(item.duration_sec % 60).padStart(2, '0')}
                        </span>
                      </div>
                      <AmberButton
                        disabled={busy || full}
                        className="min-h-[34px] px-3 py-1 text-xs"
                        onClick={() => add(item.video_id ? {video_id:item.video_id} : {audio_id:item.audio_id})}
                      >
                        <Plus size={15} /> افزودن همین نسخه
                      </AmberButton>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
          {requestError && <p className="p-3 glass-panel text-[13px] leading-7 text-[var(--danger)]" role="alert">{requestError}</p>}
          {full && <p className="pb-card-sub" role="status">ظرفیت صف کامل است؛ ابتدا یک نوبت را حذف یا پخش کنید.</p>}
          <p className="pb-card-sub">
            با Enter نسخهٔ مرتبط از منبع انتخابی وارد صف می‌شود.
            یوتیوب فقط از پلیر رسمی همراه تصویر پخش می‌شود؛ برخی ویدیوها محدودیت پخش دارند.
            برای انتخاب دستی «دیدن نسخه‌ها» را بزنید.
          </p>
          {session.role !== 'moderator' && (
            <MusicLibrary
              board={board}
              demo={session.isDemo}
              busy={busy}
              add={add}
              enqueue={async (list) => {
                if (session.isDemo) {
                  setDemo((b) => list.items.reduce((v, t) => updateDemo(v, '', { query: t.title }), b!));
                  showHistory(false);
                  return true;
                }
                const ok = await write('/library/queue', { id: list.id, revision: list.revision });
                if (ok) showHistory(false);
                return ok;
              }}
            />
          )}
          <div className="song-tabs">
            <div className="pb-segmented" role="group" aria-label="نمایش درخواست‌ها">
              <button type="button" aria-pressed={!history} onClick={() => showHistory(false)}>
                نوبت‌های بعدی
              </button>
              <button type="button" aria-pressed={history} onClick={() => showHistory(true)}>
                <History size={15} /> تاریخچه
              </button>
            </div>
            {!history && total > 0 && (
              <small>
                {queue.some((t) => !t.duration_sec) ? 'حداقل ' : ''}
                {fa(Math.ceil(total / 60))} دقیقه
              </small>
            )}
          </div>
          {!history ? (
            <div className="space-y-2.5">
              {!queue.length && <p className="song-empty">درخواست بعدی اینجا قرار می‌گیرد.</p>}
              {queue.map((track, i) => (
                <div key={track.id} className="song-item glass-panel flex items-center gap-2 p-3">
                  <span className={rankChip}>{fa(i + 1)}</span>
                  <TrackInfo track={track} />
                  <div className="flex gap-1">
                    <button
                      type="button"
                      className="pb-icon-btn disabled:opacity-30"
                      aria-label="جلو بردن"
                      disabled={busy || i === 0}
                      onClick={() => move(i, -1)}
                    >
                      <ArrowUp size={17} />
                    </button>
                    <button
                      type="button"
                      className="pb-icon-btn disabled:opacity-30"
                      aria-label="عقب بردن"
                      disabled={busy || i === queue.length - 1}
                      onClick={() => move(i, 1)}
                    >
                      <ArrowDown size={17} />
                    </button>
                    <button
                      type="button"
                      className="pb-icon-btn"
                      data-tone="danger"
                      aria-label="حذف از صف"
                      disabled={busy}
                      onClick={() => write('/' + track.id + '/remove', {})}
                    >
                      <Trash2 size={17} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <>
              {board.history.length ? (
                <div className="space-y-2.5">
                  {board.history.map((s) => (
                    <div key={s.id} className="glass-panel flex flex-wrap items-center gap-3 p-3.5">
                      <TrackInfo track={s} />
                      <StatusBadge tone={s.status === 'skipped' ? 'muted' : 'success'}>
                        {s.status === 'skipped' ? 'رد شده' : 'پایان یافته'}
                      </StatusBadge>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="song-empty">هنوز آهنگی پخش نشده است.</p>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}
export default SongsPage;
