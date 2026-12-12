import React, { useEffect, useRef, useState } from 'react';
import { Gift, Sparkles, Trophy } from 'lucide-react';
import { BUILTIN_EMOTES } from '../../design-system/media';
import { playWidgetSound } from '../../design-system/sound';
import type {
  GiveawayWinnerSettings,
  TheCupSettings,
  WheelOfFortuneSettings,
  WidgetConfig,
  WidgetEventSource,
} from '../../contract/types';
import { formatFaNumber, hexToRgba } from '../../utils/format';
import { WidgetFrame } from '../shared/WidgetFrame';

interface CupParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  label: string;
  color: string;
}

export const TheCupRenderer: React.FC<{
  config: WidgetConfig<'the-cup'>;
  eventSource?: WidgetEventSource;
  isPreview?: boolean;
}> = ({ config, eventSource, isPreview = false }) => {
  const settings = config.settings as TheCupSettings;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const particlesRef = useRef<CupParticle[]>([]);
  const [fillPct, setFillPct] = useState(isPreview ? 38 : 0);
  const [overflowing, setOverflowing] = useState(false);

  const spawnParticles = (count: number, label: string, color: string) => {
    const r = Math.max(8, Math.min(24, settings.particleSize / 2));
    for (let i = 0; i < count; i++) {
      if (particlesRef.current.length >= 120) {
        particlesRef.current.shift();
      }
      particlesRef.current.push({
        x: 60 + Math.random() * 100,
        y: 16 - i * 14,
        vx: (Math.random() - 0.5) * 2.5,
        vy: 0.5 + Math.random() * 1.5,
        r,
        label,
        color,
      });
    }
  };

  useEffect(() => {
    if (isPreview && particlesRef.current.length === 0) {
      spawnParticles(6, 'پ', config.design.colors.accent);
      spawnParticles(4, 'س', '#4CC3FF');
    }
  }, [isPreview]);

  useEffect(() => {
    if (!eventSource) return;
    return eventSource.subscribe((ev) => {
      if (ev.type === 'control_signal' && ev.data.action === 'clear_scene') {
        particlesRef.current = [];
        setFillPct(0);
        setOverflowing(false);
        return;
      }
      let add = 0;
      if (ev.type === 'follow') add = settings.fillPerEvent.follow;
      else if (ev.type === 'subscribe' || ev.type === 'gift_sub') add = settings.fillPerEvent.subscribe;
      else if (ev.type === 'donation') add = settings.fillPerEvent.donation;
      else if (ev.type === 'redeem') add = settings.fillPerEvent.redeem;
      else return;

      const ballCount = Math.max(1, Math.round(add / 4));
      spawnParticles(ballCount, ev.actor.displayName.slice(0, 1), ev.actor.color ?? config.design.colors.accent);
      setFillPct((prev) => {
        const next = prev + add;
        if (next >= 100) {
          setOverflowing(true);
          if (settings.autoResetOnFull) {
            setTimeout(() => {
              particlesRef.current = [];
              setFillPct(0);
              setOverflowing(false);
            }, 2200);
          }
          return 100;
        }
        return next;
      });
    });
  }, [eventSource, settings.fillPerEvent, settings.autoResetOnFull, config.design.colors.accent]);

  // Lightweight 2D physics loop (max 120 particles)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    let raf = 0;
    let frame = 0;

    const step = () => {
      frame++;
      const w = canvas.width;
      const h = canvas.height;
      const arr = particlesRef.current;
      const g = settings.gravity;
      const bounce = settings.bounciness;

      for (let i = 0; i < arr.length; i++) {
        const p = arr[i];
        p.vy += g;
        p.x += p.vx;
        p.y += p.vy;
        p.vx *= 0.99;

        const leftWall = 26 + p.r;
        const rightWall = w - 26 - p.r;
        const floor = h - 18 - p.r;

        if (p.x < leftWall) {
          p.x = leftWall;
          p.vx = Math.abs(p.vx) * bounce;
        } else if (p.x > rightWall) {
          p.x = rightWall;
          p.vx = -Math.abs(p.vx) * bounce;
        }
        if (p.y > floor) {
          p.y = floor;
          p.vy = -Math.abs(p.vy) * bounce;
          if (Math.abs(p.vy) < 0.6) p.vy = 0;
        }
      }

      // Simple pairwise collision
      for (let i = 0; i < arr.length; i++) {
        for (let j = i + 1; j < arr.length; j++) {
          const a = arr[i];
          const b = arr[j];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const minDist = a.r + b.r;
          const distSq = dx * dx + dy * dy;
          if (distSq > 0.01 && distSq < minDist * minDist) {
            const dist = Math.sqrt(distSq);
            const overlap = (minDist - dist) * 0.5;
            const nx = dx / dist;
            const ny = dy / dist;
            a.x -= nx * overlap;
            a.y -= ny * overlap;
            b.x += nx * overlap;
            b.y += ny * overlap;
          }
        }
      }

      if (frame % 1 === 0) {
        ctx.clearRect(0, 0, w, h);
        // Container outline
        ctx.strokeStyle = config.design.colors.accent;
        ctx.lineWidth = 3;
        ctx.beginPath();
        if (settings.containerShape === 'heart') {
          ctx.moveTo(w / 2, h - 16);
          ctx.bezierCurveTo(20, h - 50, 14, 30, w / 2, 52);
          ctx.bezierCurveTo(w - 14, 30, w - 20, h - 50, w / 2, h - 16);
        } else if (settings.containerShape === 'basket') {
          ctx.moveTo(16, 40);
          ctx.lineTo(32, h - 14);
          ctx.lineTo(w - 32, h - 14);
          ctx.lineTo(w - 16, 40);
        } else {
          ctx.moveTo(22, 22);
          ctx.lineTo(28, h - 14);
          ctx.lineTo(w - 28, h - 14);
          ctx.lineTo(w - 22, 22);
        }
        ctx.stroke();

        for (const p of arr) {
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fillStyle = p.color;
          ctx.fill();
          ctx.fillStyle = '#0B0D10';
          ctx.font = `bold ${Math.max(10, Math.round(p.r))}px Vazirmatn, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(p.label, p.x, p.y + 1);
        }
      }

      raf = requestAnimationFrame(step);
    };

    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [settings.containerShape, settings.gravity, settings.bounciness, config.design.colors.accent]);

  return (
    <WidgetFrame design={config.design}>
      <div className="flex flex-col items-center gap-1.5">
        <canvas ref={canvasRef} width={220} height={190} data-testid="the-cup-canvas" />
        <div className="text-[0.68em] font-bold tabular-nums flex items-center gap-1.5" style={{ color: config.design.colors.accent }}>
          {overflowing && settings.overflowCelebration ? (
            <>
              <Sparkles className="w-3.5 h-3.5" />
              <span>لیوان پر شد!</span>
            </>
          ) : (
            <span>ظرفیت: {formatFaNumber(Math.min(100, Math.round(fillPct)))}٪</span>
          )}
        </div>
      </div>
    </WidgetFrame>
  );
};

export const WheelOfFortuneRenderer: React.FC<{
  config: WidgetConfig<'wheel-of-fortune'>;
  eventSource?: WidgetEventSource;
  allowSound?: boolean;
}> = ({ config, eventSource, allowSound = true }) => {
  const settings = config.settings as WheelOfFortuneSettings;
  const [slices, setSlices] = useState(settings.slices);
  const [rotation, setRotation] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [winner, setWinner] = useState<string | null>(null);

  useEffect(() => {
    setSlices(settings.slices);
  }, [settings.slices]);

  const spin = () => {
    if (spinning || slices.length < 2) return;
    setSpinning(true);
    setWinner(null);

    const totalWeight = slices.reduce((s, sl) => s + Math.max(0.1, sl.weight), 0);
    let pick = Math.random() * totalWeight;
    let winnerIdx = 0;
    for (let i = 0; i < slices.length; i++) {
      pick -= Math.max(0.1, slices[i].weight);
      if (pick <= 0) {
        winnerIdx = i;
        break;
      }
    }

    const sliceDeg = 360 / slices.length;
    const targetSliceCenter = winnerIdx * sliceDeg + sliceDeg / 2;
    const extraSpins = 360 * 5;
    const nextRot = rotation + extraSpins + (360 - (rotation % 360)) + (360 - targetSliceCenter);
    setRotation(nextRot);

    if (allowSound && settings.tickSound) {
      for (let i = 0; i < 10; i++) {
        setTimeout(() => playWidgetSound('builtin:tick', null, 0.35), i * (settings.spinDurationMs / 12));
      }
    }

    setTimeout(() => {
      const won = slices[winnerIdx]?.label ?? '';
      setSpinning(false);
      setWinner(won);
      if (allowSound && settings.winSound) {
        playWidgetSound('builtin:victory', null, config.design.sound.volume);
      }
      if (settings.removeWinnerAfterSpin && slices.length > 2) {
        setSlices((prev) => prev.filter((_, idx) => idx !== winnerIdx));
      }
    }, settings.spinDurationMs);
  };

  useEffect(() => {
    if (!eventSource) return;
    return eventSource.subscribe((ev) => {
      if (ev.type === 'wheel_spin') spin();
    });
  }, [eventSource, slices, spinning, rotation]);

  const size = 240;
  const cx = size / 2;
  const cy = size / 2;
  const r = size / 2 - 8;
  const count = Math.max(2, slices.length);
  const angleStep = (2 * Math.PI) / count;

  return (
    <WidgetFrame design={config.design}>
      <div className="flex flex-col items-center gap-3">
        <div className="relative" style={{ width: size, height: size }}>
          {/* Pointer */}
          <div
            aria-hidden="true"
            className="absolute top-0 left-1/2 -translate-x-1/2 -translate-y-1 z-10 w-0 h-0"
            style={{
              borderLeft: '9px solid transparent',
              borderRight: '9px solid transparent',
              borderTop: `16px solid ${config.design.colors.accent}`,
            }}
          />
          <svg
            width={size}
            height={size}
            viewBox={`0 0 ${size} ${size}`}
            style={{
              transform: `rotate(${rotation}deg)`,
              transition: spinning
                ? `transform ${settings.spinDurationMs}ms cubic-bezier(0.12, 0.85, 0.22, 1)`
                : undefined,
            }}
          >
            {slices.map((sl, i) => {
              const start = i * angleStep - Math.PI / 2;
              const end = start + angleStep;
              const x1 = cx + r * Math.cos(start);
              const y1 = cy + r * Math.sin(start);
              const x2 = cx + r * Math.cos(end);
              const y2 = cy + r * Math.sin(end);
              const mid = (start + end) / 2;
              const tx = cx + r * 0.62 * Math.cos(mid);
              const ty = cy + r * 0.62 * Math.sin(mid);
              const deg = (mid * 180) / Math.PI;
              return (
                <g key={sl.id}>
                  <path
                    d={`M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 0 1 ${x2} ${y2} Z`}
                    fill={sl.color}
                    stroke="#0B0D10"
                    strokeWidth="2"
                  />
                  <text
                    x={tx}
                    y={ty}
                    fill="#FFFFFF"
                    fontSize="11"
                    fontWeight="800"
                    textAnchor="middle"
                    dominantBaseline="middle"
                    transform={`rotate(${deg}, ${tx}, ${ty})`}
                    style={{ textShadow: '0 1px 3px rgba(0,0,0,0.85)' }}
                  >
                    {sl.label.slice(0, 14)}
                  </text>
                </g>
              );
            })}
            <circle cx={cx} cy={cy} r="14" fill="#0B0D10" stroke={config.design.colors.accent} strokeWidth="3" />
          </svg>
        </div>

        {winner && (
          <div
            className="flex items-center gap-1.5 text-[0.78em] font-black px-3 py-1 rounded-lg"
            style={{ backgroundColor: hexToRgba(config.design.colors.accent, 0.18), color: config.design.colors.accent }}
          >
            <Trophy className="w-4 h-4" />
            <span>برنده: {winner}</span>
          </div>
        )}
      </div>
    </WidgetFrame>
  );
};

export const GiveawayWinnerRenderer: React.FC<{
  config: WidgetConfig<'giveaway-winner'>;
  eventSource?: WidgetEventSource;
  isPreview?: boolean;
  allowSound?: boolean;
}> = ({ config, eventSource, isPreview = false, allowSound = true }) => {
  const settings = config.settings as GiveawayWinnerSettings;
  const [rolling, setRolling] = useState(false);
  const [displayName, setDisplayName] = useState(isPreview ? 'سارا_گیمر' : '');
  const [participants, setParticipants] = useState(isPreview ? 96 : 0);
  const [confirmed, setConfirmed] = useState(true);

  const runDraw = (winnerName: string, total: number) => {
    setRolling(true);
    setConfirmed(false);
    setParticipants(total);
    const stepMs = settings.spinSpeed === 'fast' ? 60 : settings.spinSpeed === 'slow' ? 130 : 90;
    let ticks = 0;
    const iv = window.setInterval(() => {
      ticks++;
      // Batch 18: rolling names must never be invented people. The
      // real participant list is not in the event, so roll a neutral
      // placeholder and land on the real winner.
      setDisplayName('؟'.repeat(3 + (ticks % 4)));
      if (ticks >= 18) {
        window.clearInterval(iv);
        setRolling(false);
        setDisplayName(winnerName);
        setConfirmed(true);
        if (allowSound && config.design.sound.enabled) {
          playWidgetSound('builtin:victory', null, config.design.sound.volume);
        }
      }
    }, stepMs);
  };

  useEffect(() => {
    if (!eventSource) return;
    return eventSource.subscribe((ev) => {
      if (ev.type !== 'giveaway_winner') return;
      runDraw(ev.actor.displayName, Number(ev.data.participantsCount ?? 0));
    });
  }, [eventSource, settings.spinSpeed]);

  if (!displayName && !rolling) return null;

  return (
    <WidgetFrame design={config.design} style={{ minWidth: 320, maxWidth: 440 }}>
      <div className="text-center space-y-2.5">
        <div className="flex items-center justify-center gap-1.5 text-[0.68em] font-bold" style={{ color: config.design.colors.accent }}>
          <Gift className="w-4 h-4" />
          <span>قرعه‌کشی: {settings.prizeTitle}</span>
        </div>

        <div
          className="py-3 px-4 rounded-xl font-black text-[1.15em] bidi-isolate"
          style={{
            backgroundColor: hexToRgba(config.design.colors.accent, confirmed ? 0.16 : 0.08),
            border: `1px solid ${hexToRgba(config.design.colors.accent, confirmed ? 0.5 : 0.2)}`,
          }}
        >
          {displayName}
        </div>

        <div className="flex items-center justify-center gap-3 text-[0.66em]" style={{ color: config.design.colors.muted }}>
          {settings.showParticipantsCount && (
            <span className="tabular-nums">{formatFaNumber(participants)} شرکت‌کننده</span>
          )}
          {confirmed && settings.confettiEnabled && !rolling && (
            <span className="inline-flex items-center gap-1 font-bold" style={{ color: config.design.colors.accent }}>
              <img src={BUILTIN_EMOTES[6].svgDataUri} alt="" className="w-4 h-4" />
              مبارک باشه!
            </span>
          )}
        </div>
      </div>
    </WidgetFrame>
  );
};
