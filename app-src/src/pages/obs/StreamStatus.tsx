import { useEffect, useRef, useState } from 'react';
import { requestApi } from '../../api/client';
import { deriveStreamStatus, formatUptime, type StreamStatusInput } from './streamStatus';

const fmt = (n?: number | null) => (n == null ? '—' : n.toLocaleString('fa-IR'));

// Single source of truth for live/viewers/uptime in the control room:
// the rail below no longer repeats viewers/offline, it only edits
// title/category. Polls every 2s (and immediately on focus/return),
// keeps the last good snapshot on a failed poll instead of blanking,
// and falls back to the context streamMeta until the first OBS-status
// response lands so the numbers never disagree with the chat header.
export default function StreamStatus({
  fallback,
}: {
  fallback?: { isLive: boolean; viewers: number; uptimeMinutes: number };
}) {
  const [raw, setRaw] = useState<StreamStatusInput | null>(null);
  const [failed, setFailed] = useState(false);
  const [fetchedAt, setFetchedAt] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now);
  const busy = useRef(false);

  useEffect(() => {
    let stopped = false;
    let timer: number;
    const run = async () => {
      if (!document.hidden && !busy.current) {
        busy.current = true;
        try {
          const r = await requestApi<StreamStatusInput>('/api/obs/status', { cache: 'no-store' });
          if (!stopped) {
            if (r.ok && r.data) { setRaw(r.data); setFetchedAt(Date.now()); }
            setFailed(!r.ok);
          }
        } finally {
          busy.current = false;
        }
      }
      if (!stopped) timer = window.setTimeout(run, 2000);
    };
    const wake = () => { if (!document.hidden) void run(); };
    void run();
    const tick = window.setInterval(() => setNow(Date.now()), 1000);
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('focus', wake);
    return () => {
      stopped = true;
      clearTimeout(timer);
      clearInterval(tick);
      document.removeEventListener('visibilitychange', wake);
      window.removeEventListener('focus', wake);
    };
  }, []);

  const s = deriveStreamStatus(raw, now);
  const live = s.known ? s.live : !!fallback?.isLive;
  const viewers = s.known ? s.viewers : live ? fallback?.viewers ?? null : null;
  const uptime = s.known
    ? formatUptime(s.uptimeSec)
    : live && fallback ? formatUptime(fallback.uptimeMinutes * 60) : null;
  const ageSec = fetchedAt == null ? null : Math.max(0, Math.floor((now - fetchedAt) / 1000));

  const tiles: [string, string, string?][] = [
    ['بیننده', live ? fmt(viewers) : '—',
      !s.known && !fallback ? 'در انتظار وضعیت کانال'
        : !live ? 'پخش آفلاین است'
        : s.stale ? `دادهٔ کانال ${fmt(s.platformAgeSec)} ثانیه قدیمی است` : 'به‌روزرسانی تازه از کانال'],
    ['مدت پخش', uptime ?? '—', live ? undefined : 'با شروع پخش شمرده می‌شود'],
    ['بیت‌ریت', s.bitrateKbps == null ? '—' : fmt(s.bitrateKbps) + ' kbps',
      s.bitrateKbps == null ? s.bitrateReason ?? undefined : 'اندازه‌گیری‌شده از OBS'],
    ['تأخیر چت (تخمینی)', s.lagMs == null ? '—' : fmt(s.lagMs) + ' ms',
      s.lagMs == null ? 'پیام تازه‌ای برای سنجش نیست' : 'میانهٔ تأخیر رسیدن پیام‌ها'],
  ];
  return (
    <section className="glass-panel rounded-3xl p-4 text-sm space-y-3" aria-label="وضعیت استریم و OBS">
      <div className="flex flex-wrap justify-between items-center gap-2">
        <h3 className="font-bold inline-flex items-center gap-2">
          <span aria-hidden="true" className={`w-2.5 h-2.5 rounded-full ${live ? 'bg-[var(--danger)] animate-pulse' : 'bg-[var(--text-muted)]'}`} />
          وضعیت استریم
        </h3>
        <span className="text-[11px] text-[var(--text-muted)]">
          {s.obsConnected ? 'OBS متصل' : 'OBS متصل نیست'}
          {' · تازه‌سازی خودکار'}
          {ageSec != null ? ` · آخرین دریافت ${fmt(ageSec)} ثانیه پیش` : ''}
        </span>
      </div>
      {failed && <p role="alert" className="text-[var(--accent-ink)]">دریافت تازهٔ وضعیت انجام نشد؛ آخرین وضعیت معتبر نمایش داده می‌شود.</p>}
      <div className="grid grid-cols-2 gap-2">
        {tiles.map(([name, value, note]) => (
          <div key={name} className="rounded-xl bg-black/25 p-3">
            <small>{name}</small>
            <strong className="block text-lg tabular-nums"><bdi>{value}</bdi></strong>
            {note && <small className="text-[var(--text-muted)]">{note}</small>}
          </div>
        ))}
      </div>
      {s.mismatch && <p role="alert" className="text-[var(--accent-ink)]">{s.mismatch}</p>}
      {s.warning && <p role="alert" className="text-[var(--accent-ink)]">{s.warning}</p>}
    </section>
  );
}
