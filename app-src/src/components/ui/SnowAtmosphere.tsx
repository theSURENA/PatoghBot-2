import { useEffect, useRef } from 'react';
import { usePatogh } from '../../context/PatoghContext';

/* Winter snow replacing Yalda: three depth layers, gentle sway,
   flakes settle as soft drifts along the bottom edge. */
export function SnowAtmosphere() {
  const { page } = usePatogh();
  const ref = useRef<HTMLCanvasElement>(null);
  const hidden = page === 'obs-monitor' || page === 'raffle-overlay';
  useEffect(() => {
    if (hidden) return;
    const cv = ref.current; if (!cv) return;
    const ctx = cv.getContext('2d'); if (!ctx) return;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let w = 0, h = 0, raf = 0, t = 0;
    type Flake = { x: number; y: number; r: number; s: number; a: number; ph: number; layer: number };
    let flakes: Flake[] = [];
    const resize = () => {
      w = cv.width = innerWidth; h = cv.height = innerHeight;
      const n = Math.min(260, Math.floor(w / 6));
      flakes = Array.from({ length: n }, (_, i) => {
        const layer = i % 10 < 6 ? 0 : i % 10 < 9 ? 1 : 2;
        return { x: Math.random() * w, y: Math.random() * h,
          r: layer === 0 ? .7 + Math.random() : layer === 1 ? 1.6 + Math.random() * 1.6 : 3.4 + Math.random() * 3.6,
          s: .25 + layer * .35 + Math.random() * .4,
          a: layer === 2 ? .1 + Math.random() * .18 : .3 + Math.random() * .5,
          ph: Math.random() * 6.28, layer };
      });
    };
    const drifts = () => {
      for (let i = 0; i < 16; i++) {
        const cx = (i / 15) * w + Math.sin(i * 7.3) * 60, cy = h + 18 + (i % 3) * 8;
        const g = ctx.createRadialGradient(cx, cy - 16, 8, cx, cy, 190);
        g.addColorStop(0, 'rgba(255,255,255,.20)'); g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(cx, cy, 190, 34, 0, 0, 7); ctx.fill();
      }
    };
    const draw = () => {
      ctx.clearRect(0, 0, w, h); t += .008;
      for (const f of flakes) {
        f.y += f.s; f.x += Math.sin(t * 2 + f.ph) * .35;
        if (f.y > h + 8) { f.y = -8; f.x = Math.random() * w; }
        if (f.x > w + 8) f.x = -8; if (f.x < -8) f.x = w + 8;
        const g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r * 2.1);
        g.addColorStop(0, `rgba(255,255,255,${f.a})`);
        g.addColorStop(.55, `rgba(240,247,255,${f.a * .5})`);
        g.addColorStop(1, 'rgba(240,247,255,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(f.x, f.y, f.r * 2.1, 0, 7); ctx.fill();
      }
      drifts();
      if (!reduced) raf = requestAnimationFrame(draw);
    };
    resize(); draw();
    addEventListener('resize', resize);
    return () => { cancelAnimationFrame(raf); removeEventListener('resize', resize); };
  }, [hidden]);
  if (hidden) return null;
  return <canvas ref={ref} className="pb-snow" aria-hidden="true" />;
}
