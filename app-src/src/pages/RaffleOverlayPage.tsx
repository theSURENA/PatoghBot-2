import { SurfaceState } from '../components/ui/SurfaceState';
import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Gift, Sparkles, Trophy } from 'lucide-react';
import { usePatogh } from '../context/PatoghContext';
import { formatFaNumber } from '../utils/formatters';
import { Bdi } from '../components/ui/Bdi';

const WHEEL_COLORS = [
  '#F5B544',
  '#8B7CF6',
  '#FFC966',
  '#34D399',
  '#F97316',
  '#60A5FA',
  '#EC4899',
  '#A78BFA',
];

export interface RouletteWheelVisualProps {
  entries: string[];
  rotationDeg: number;
  spinning: boolean;
  sizePx?: number;
  winner?: string | null;
  prize?: string;
  durationSec?: number;
}

export function RouletteWheelVisual({
  entries,
  rotationDeg,
  spinning,
  sizePx = 280,
  winner,
  prize,
  durationSec = 5,
}: RouletteWheelVisualProps) {
  const safeEntries = entries.length > 0 ? entries : ['در انتظار شرکت‌کننده'];
  const sliceCount = safeEntries.length;
  const sliceAngle = 360 / sliceCount;

  const slices = useMemo(() => {
    const cx = 150;
    const cy = 150;
    const r = 138;
    return safeEntries.map((label, idx) => {
      const startDeg = idx * sliceAngle - 90;
      const endDeg = startDeg + sliceAngle;
      const startRad = (startDeg * Math.PI) / 180;
      const endRad = (endDeg * Math.PI) / 180;
      const x1 = cx + r * Math.cos(startRad);
      const y1 = cy + r * Math.sin(startRad);
      const x2 = cx + r * Math.cos(endRad);
      const y2 = cy + r * Math.sin(endRad);
      const largeArc = sliceAngle > 180 ? 1 : 0;
      const path =
        sliceCount === 1
          ? `M ${cx} ${cy - r} A ${r} ${r} 0 1 1 ${cx - 0.01} ${cy - r} Z`
          : `M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${largeArc} 1 ${x2} ${y2} Z`;
      const midDeg = startDeg + sliceAngle / 2;
      const midRad = (midDeg * Math.PI) / 180;
      const textX = cx + r * 0.62 * Math.cos(midRad);
      const textY = cy + r * 0.62 * Math.sin(midRad);

      return {
        label,
        path,
        fill: WHEEL_COLORS[idx % WHEEL_COLORS.length],
        textX,
        textY,
        midDeg,
      };
    });
  }, [safeEntries, sliceAngle, sliceCount]);

  return (
    <div className="relative flex flex-col items-center justify-center">
      {/* Top Pointer */}
      <div
        className={`relative z-20 -mb-3 transition-transform ${
          spinning ? 'animate-bounce' : ''
        }`}
        aria-hidden="true"
      >
        <div
          className="w-0 h-0 border-l-[12px] border-l-transparent border-r-[12px] border-r-transparent border-t-[22px] border-t-[#FFC966] drop-shadow-[0_4px_10px_rgba(245,181,68,0.8)]"
        />
      </div>

      {/* Outer Ambient Ring */}
      <div
        className={`relative rounded-full p-2.5 aspect-square bg-gradient-to-br from-[#F5B544]/35 via-[#1A1206]/90 to-[#8B7CF6]/35 border border-[#F5B544]/45 shadow-[0_0_55px_rgba(245,181,68,0.22)] ${spinning ? 'animate-pulse shadow-[0_0_85px_rgba(245,181,68,0.45)]' : ''}`}
        style={{ width: `min(100%, ${sizePx + 20}px)` }}
      >
        <svg
          viewBox="0 0 300 300"
          className="w-full h-full rounded-full overflow-visible"
          style={{
            transform: `rotate(${rotationDeg}deg)`,
            transition: spinning
              ? `transform ${Math.min(15, Math.max(2, durationSec))}s cubic-bezier(0.08, 0.82, 0.08, 1)`
              : 'transform 0.4s ease-out',
          }}
        >
          <defs>
            <radialGradient id="patoghWheelSheen" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="rgba(255,255,255,0.18)" />
              <stop offset="85%" stopColor="rgba(0,0,0,0.08)" />
              <stop offset="100%" stopColor="rgba(0,0,0,0.35)" />
            </radialGradient>
          </defs>

          {slices.map((slice, idx) => (
            <g key={`${slice.label}-${idx}`}>
              <path
                d={slice.path}
                fill={slice.fill}
                fillOpacity={0.86}
                stroke="#0c0a12"
                strokeWidth="2.5"
              />
              <text
                x={slice.textX}
                y={slice.textY}
                fill="#120c04"
                fontSize={sliceCount > 10 ? '9' : sliceCount > 6 ? '10.5' : '12'}
                fontWeight="800"
                textAnchor="middle"
                dominantBaseline="middle"
                transform={`rotate(${slice.midDeg}, ${slice.textX}, ${slice.textY})`}
              >
                {slice.label.length > 12 ? `${slice.label.slice(0, 11)}…` : slice.label}
              </text>
            </g>
          ))}

          <circle cx="150" cy="150" r="138" fill="url(#patoghWheelSheen)" pointerEvents="none" />
          <circle
            cx="150"
            cy="150"
            r="34"
            fill="#14101d"
            stroke="#FFC966"
            strokeWidth="3.5"
          />
          <text
            x="150"
            y="151"
            fill="#FFC966"
            fontSize="11"
            fontWeight="900"
            textAnchor="middle"
            dominantBaseline="middle"
          >
            {formatFaNumber(entries.length)} نفر
          </text>
        </svg>
      </div>

      {winner && (
        <div className="mt-4 px-5 py-3 rounded-2xl bg-[#1A1206]/90 border border-[#F5B544]/55 text-center shadow-[0_0_32px_rgba(245,181,68,0.28)]">
          <div className="text-[11px] text-[#FFC966] font-bold inline-flex items-center gap-1.5">
            <Trophy className="w-3.5 h-3.5" />
            برنده‌ی قرعه‌کشی روی صحنه
          </div>
          <div className="text-lg font-black text-white mt-0.5">
            <Bdi>{winner}</Bdi>
          </div>
          {prize && <div className="text-[11px] text-[#BDB3A3] mt-0.5">{prize}</div>}
        </div>
      )}
    </div>
  );
}

export function RaffleOverlayPage() {
  const { raffle: ctxRaffle, setPage,session,loadingSession } = usePatogh();
  // Real OBS overlay: ?token=<overlay token> polls the live raffle.
  const [live, setLive] = useState<any>(null);
  const token = typeof window !== 'undefined'
    ? new URLSearchParams(window.location.search).get('token') || '' : '';
  useEffect(() => {
    if (!token) return;
    let alive = true;
    const load = async () => {
      try {
        const res = await fetch('/api/overlay/raffle', { headers: { Authorization: `Bearer ${token}` } });
        if (!res.ok) throw Error();
        const draw = await res.json();
        if (alive) {setLive(draw);notice('')}
      } catch { if (alive) notice('دریافت گردونه انجام نشد. لینک و اتصال را بررسی کنید.') }
    };
    void load();
    const id = setInterval(load, 3000);
    return () => { alive = false; clearInterval(id); };
  }, [token]);
  const raffle = live?.active
    ? { ...ctxRaffle, prize: live.active.title, keyword: live.active.keyword ? String(live.active.keyword).replace(/^!/, '') : ctxRaffle.keyword, spinDurationSec: live.active.spinDurationSec || ctxRaffle.spinDurationSec,
        entries: live.active.entries || [], winner: live.active.winner || live.latest_winner || null, lastWinners: [] }
    : live
      ? { ...ctxRaffle, entries: [], winner: live.latest_winner || null,
          prize: live.latest_title || ctxRaffle.prize, lastWinners: [] }
      : ctxRaffle;

  const [turn,setTurn] = useState(0);
  const [rolling,spin] = useState(false);
  const [result,announce] = useState('');
  const [message,notice] = useState('');
  useEffect(() => {
    if (token || loadingSession || session.isDemo || !session.authenticated) return;
    let alive = true, last = 0, active = 0, timer: number;
    async function refresh() {
      try {
        const res = await fetch('/api/raffles',{cache:'no-store'});
        if (!res.ok) throw Error();
        const {active:draw,items} = await res.json();
        if (!alive) return;
        notice('');
        if (draw) {
          if (active !== draw.id) {clearTimeout(timer);announce('');spin(false);setTurn(0)}
          active = draw.id;
          setLive({active:{...draw,entries:draw.entries.map((e:any)=>e.username)}});
        } else if (items[0]?.status === 'drawn' && last !== items[0].id) {
          const latest = items[0];
          last = latest.id;
          if (last === active) {
            const names = await fetch('/api/raffles/'+last+'/entries',{cache:'no-store'}).then(r=>r.json());
            if (!alive || active !== last || !names.entries) return;
            setLive({active:{...latest,entries:names.entries,spinDurationSec:latest.spinDurationSec}});
            const pos = names.entries.indexOf(latest.winner_username);
            setTurn(2160-(pos+.5)*360/names.entries.length);
            spin(true);
          }
          timer = window.setTimeout(()=>{spin(false);announce(latest.winners?.map((w:any)=>w.username).join('، ') || latest.winner_username)}, last===active ? (latest.spinDurationSec || 5) * 1000 + 120 : 0);
        } else if (!items.length || items[0].status==='closed') {setLive({}); announce('')}
      } catch { if(alive) notice('دریافت گردونه انجام نشد.') }
    }
    void refresh();
    const interval = setInterval(refresh,2000);
    return ()=>{alive=false;clearTimeout(timer);clearInterval(interval)};
  },[token,session.isDemo,session.authenticated,loadingSession]);
  if (token && !live && message) return <div role="alert">{message}</div>;
  if (loadingSession || (token && !live)) return <SurfaceState compact kind="loading" title="دریافت گردونه…"/>;
  if (!token && !session.authenticated) return <button onClick={()=>setPage('login')}>ورود برای نمایش گردونه</button>;
  const isPreviewInBrowser =
    typeof window !== 'undefined' && !window.location.search.includes('obs=1');

  return (
    <div className="min-h-screen w-full flex flex-col items-center justify-center p-6 bg-transparent relative">
      {isPreviewInBrowser && (
        <button
          type="button"
          onClick={() => setPage('raffle')}
          className="fixed top-4 right-4 glass-btn px-3.5 py-2 rounded-full text-xs font-semibold inline-flex items-center gap-2 z-30"
        >
          <ArrowRight className="w-3.5 h-3.5" />
          بازگشت به قرعه‌کشی
        </button>
      )}

      <div className="glass-card p-6 sm:p-8 max-w-md w-full text-center border-[#F5B544]/35">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[var(--accent-ink)] text-xs font-bold mb-3">
          <Sparkles className="w-3.5 h-3.5" />
          گردونه شانس زنده‌ی پاتوق
        </div>

        <h1 className="text-base sm:text-lg font-extrabold text-[var(--text-primary)] mb-1 flex items-center justify-center gap-2">
          <Gift className="w-4 h-4 text-[var(--accent-ink)]" />
          {raffle.prize}
        </h1>
        <p className="text-xs text-[var(--text-secondary)] mb-5">
          برای شرکت، بدون ! در چت بنویسید: <Bdi mono className="text-[var(--accent-ink)] font-bold">{raffle.keyword}</Bdi>
        </p>

        {message && <p role="alert">{message}</p>}
        <RouletteWheelVisual
          entries={raffle.entries}
          rotationDeg={turn}
          spinning={rolling}
          sizePx={260}
          winner={result || raffle.winner}
          prize={raffle.prize}
          durationSec={raffle.spinDurationSec}
        />

        {raffle.lastWinners.length > 1 && (
          <div className="mt-4 flex flex-wrap justify-center gap-1.5">
            {raffle.lastWinners.map((w) => (
              <span
                key={w}
                className="px-2.5 py-1 rounded-full bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[11px] font-bold text-[var(--accent-ink)]"
              >
                <Bdi>{w}</Bdi>
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
