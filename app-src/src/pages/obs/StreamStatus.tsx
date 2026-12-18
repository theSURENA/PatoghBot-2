import { useEffect, useState } from 'react';
import { requestApi } from '../../api/client';
import { deriveStreamStatus, formatUptime, type StreamStatusInput } from './streamStatus';

const fmt = (n?: number | null) => (n == null ? '—' : n.toLocaleString('fa-IR'));

// Kick-dashboard-style status strip for the live control room.
// Live/viewers/uptime are platform data; bitrate is OBS-measured only
// (Kick exposes none) and lag is a labelled chat-delay estimate.
export default function StreamStatus() {
  const [raw, setRaw] = useState<StreamStatusInput | null>(null);
  const [failed, setFailed] = useState(false);
  const [now, setNow] = useState(Date.now);

  useEffect(() => {
    let stopped = false;
    let timer: number;
    const run = async () => {
      if (!document.hidden) {
        const r = await requestApi<StreamStatusInput>('/api/obs/status', { cache: 'no-store' });
        if (!stopped) { setRaw(r.ok ? r.data : null); setFailed(!r.ok); }
      }
      if (!stopped) timer = window.setTimeout(run, 6000);
    };
    run();
    const tick = window.setInterval(() => setNow(Date.now()), 1000);
    return () => { stopped = true; clearTimeout(timer); clearInterval(tick); };
  }, []);

  const s = deriveStreamStatus(raw, now);
  const tiles: [string, string, string?][] = [
    ['وضعیت پخش', !s.known ? 'نامشخص' : s.live ? 'زنده' : 'آفلاین',
      s.platformAgeSec == null ? undefined : s.stale ? `دادهٔ کیک ${fmt(s.platformAgeSec)} ثانیه قدیمی است` : 'به‌روزرسانی تازه از کیک'],
    ['بیننده', fmt(s.viewers)],
    ['مدت پخش', formatUptime(s.uptimeSec) ?? '—'],
    ['بیت‌ریت', s.bitrateKbps == null ? '—' : fmt(s.bitrateKbps) + ' kbps',
      s.bitrateKbps == null ? s.bitrateReason ?? undefined : 'اندازه‌گیری‌شده از OBS'],
    ['تأخیر چت (تخمینی)', s.lagMs == null ? '—' : fmt(s.lagMs) + ' ms',
      s.lagMs == null ? 'پیام تازه‌ای برای سنجش نیست' : 'میانهٔ تأخیر رسیدن پیام‌ها'],
  ];
  return (
    <section className="glass-panel rounded-3xl p-4 text-sm space-y-3" aria-label="وضعیت استریم">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <h3 className="font-bold">وضعیت استریم</h3>
        <span className={s.live ? 'text-[var(--success)]' : 'text-[var(--text-muted)]'}>
          {!s.known ? 'در انتظار وضعیت' : s.live ? '● در حال پخش' : 'آفلاین'}
          {s.obsConnected ? ' · OBS متصل' : ' · OBS متصل نیست'}
        </span>
      </div>
      {failed && <p role="alert">وضعیت استریم قابل دریافت نیست.</p>}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-2">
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
