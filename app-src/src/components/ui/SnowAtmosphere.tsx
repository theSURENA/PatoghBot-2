import { useEffect, useRef } from 'react';
import { usePatogh } from '../../context/PatoghContext';

/* Natural winter snow (own implementation, inspired by DOM-aware snow
   ideas): three depth layers with soft near flakes, gentle wind gusts,
   accumulation caps that grow/melt on visible card top edges, and a
   ground drift built from landing flakes. Pointer-transparent, capped
   flake count, pauses when tab hidden, respects reduced motion. */
export function SnowAtmosphere() {
  const { page } = usePatogh();
  const ref = useRef<HTMLCanvasElement>(null);
  const hidden = page === 'obs-monitor' || page === 'raffle-overlay';
  useEffect(() => {
    if (hidden) return;
    const cv = ref.current; if (!cv) return;
    const ctx = cv.getContext('2d'); if (!ctx) return;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let w = 0, h = 0, raf = 0, t = Math.random() * 100;
    type Flake = { x: number; y: number; r: number; s: number; a: number; ph: number; layer: number; sway: number };
    type Edge = { x: number; y: number; w: number; pile: Float32Array };
    let flakes: Flake[] = [];
    let edges: Edge[] = [];
    let ground = new Float32Array(0);
    const SEG = 14;
    const spawn = (anywhere = false): Flake => {
      const roll = Math.random();
      const layer = roll < .58 ? 0 : roll < .9 ? 1 : 2;
      return {
        x: Math.random() * (w + 80) - 40,
        y: anywhere ? Math.random() * h : -10 - Math.random() * 30,
        r: layer === 0 ? .6 + Math.random() * 1.1 : layer === 1 ? 1.5 + Math.random() * 1.7 : 3.2 + Math.random() * 3.8,
        s: (.22 + layer * .34) * (.7 + Math.random() * .7),
        a: layer === 2 ? .08 + Math.random() * .16 : .28 + Math.random() * .52,
        ph: Math.random() * 6.28, layer, sway: .4 + Math.random() * 1.1,
      };
    };
    const collectEdges = () => {
      const els = document.querySelectorAll<HTMLElement>(
        '.glass-card,.card-surface,.lp-oneawards,.pb-player-hero');
      const next: Edge[] = [];
      els.forEach((el) => {
        const r = el.getBoundingClientRect();
        if (r.width < 120 || r.top < 40 || r.top > h - 30 || r.bottom < 0) return;
        if (next.some((e) => Math.abs(e.y - r.top) < 6 && Math.abs(e.x - r.left) < 24)) return;
        const prev = edges.find((e) => Math.abs(e.y - r.top) < 10 && Math.abs(e.x - r.left) < 30);
        const n = Math.max(2, Math.floor(r.width / SEG));
        next.push({ x: r.left, y: r.top, w: r.width, pile: prev && prev.pile.length === n ? prev.pile : new Float32Array(n) });
      });
      edges = next.slice(0, 14);
    };
    const resize = () => {
      const dpr = Math.min(1.5, devicePixelRatio || 1);
      w = innerWidth; h = innerHeight;
      cv.width = w * dpr; cv.height = h * dpr;
      cv.style.width = w + 'px'; cv.style.height = h + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const n = Math.min(150, Math.max(50, Math.floor(w / 11)));
      flakes = Array.from({ length: n }, () => spawn(true));
      ground = new Float32Array(Math.ceil(w / SEG) + 1);
      collectEdges();
    };
    const windAt = (y: number) =>
      Math.sin(t * .35) * .45 + Math.sin(t * .11 + 1.7) * .7 + Math.sin(t * 1.3 + y * .004) * .12;
    const drawCap = (e: Edge) => {
      ctx.beginPath();
      let started = false;
      for (let i = 0; i < e.pile.length; i++) {
        const px = e.x + 10 + (i / (e.pile.length - 1)) * (e.w - 20);
        const py = e.y + 1 - e.pile[i];
        if (!started) { ctx.moveTo(px, e.y + 2); started = true; }
        ctx.lineTo(px, py);
      }
      ctx.lineTo(e.x + e.w - 10, e.y + 2); ctx.closePath();
      const g = ctx.createLinearGradient(0, e.y - 9, 0, e.y + 3);
      g.addColorStop(0, 'rgba(255,255,255,.85)');
      g.addColorStop(1, 'rgba(190,215,245,.28)');
      ctx.fillStyle = g; ctx.fill();
    };
    const drawGround = () => {
      ctx.beginPath(); ctx.moveTo(0, h);
      for (let i = 0; i < ground.length; i++) {
        const px = i * SEG;
        const base = 5 + Math.sin(i * .55) * 2.5 + Math.sin(i * .17 + 2) * 3;
        ctx.lineTo(px, h - base - ground[i]);
      }
      ctx.lineTo(w, h); ctx.closePath();
      const g = ctx.createLinearGradient(0, h - 26, 0, h);
      g.addColorStop(0, 'rgba(255,255,255,.34)');
      g.addColorStop(1, 'rgba(200,222,250,.10)');
      ctx.fillStyle = g; ctx.fill();
    };
    let last = 0, edgeTimer = 0;
    const draw = (now = 0) => {
      if (document.hidden) { raf = requestAnimationFrame(draw); return; }
      if (now - last < 33) { if (!reduced) raf = requestAnimationFrame(draw); return; }
      const dt = Math.min(3, (now - last) / 33 || 1); last = now;
      ctx.clearRect(0, 0, w, h); t += .016 * dt;
      if (now - edgeTimer > 900) { edgeTimer = now; collectEdges(); }
      for (const e of edges) {
        for (let i = 0; i < e.pile.length; i++) {
          e.pile[i] = Math.max(0, e.pile[i] - .004 * dt);
          const l = e.pile[i - 1] ?? e.pile[i], r = e.pile[i + 1] ?? e.pile[i];
          e.pile[i] += ((l + r) / 2 - e.pile[i]) * .04 * dt;
        }
      }
      for (let i = 0; i < ground.length; i++) ground[i] = Math.max(0, ground[i] - .003 * dt);
      for (const f of flakes) {
        const wind = windAt(f.y) * (.35 + f.layer * .4);
        f.y += f.s * dt;
        f.x += (wind + Math.sin(t * f.sway + f.ph) * .38) * dt;
        let landed = false;
        if (f.layer < 2) {
          for (const e of edges) {
            if (f.x > e.x + 8 && f.x < e.x + e.w - 8 && f.y >= e.y - 2 && f.y <= e.y + 3) {
              const i = Math.floor(((f.x - e.x) / e.w) * e.pile.length);
              if (e.pile[i] < 8.5) e.pile[i] += .16 + Math.random() * .2;
              landed = true; break;
            }
          }
        }
        if (!landed && f.y >= h - 6) {
          const i = Math.max(0, Math.min(ground.length - 1, Math.floor(f.x / SEG)));
          if (ground[i] < 15) ground[i] += .1 + Math.random() * .14;
          landed = true;
        }
        if (landed || f.y > h + 10) Object.assign(f, spawn());
        if (f.x > w + 14) f.x = -12; if (f.x < -14) f.x = w + 12;
        if (f.layer === 2) {
          const g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r * 2.2);
          g.addColorStop(0, `rgba(245,250,255,${f.a})`);
          g.addColorStop(1, 'rgba(245,250,255,0)');
          ctx.fillStyle = g;
          ctx.beginPath(); ctx.arc(f.x, f.y, f.r * 2.2, 0, 7); ctx.fill();
        } else {
          ctx.fillStyle = `rgba(245,250,255,${f.a})`;
          ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, 7); ctx.fill();
        }
      }
      for (const e of edges) drawCap(e);
      drawGround();
      if (!reduced) raf = requestAnimationFrame(draw);
    };
    resize();
    for (const e of edges) for (let i = 0; i < e.pile.length; i++)
      e.pile[i] = 2.2 + Math.sin(i * .7 + e.x) * 1.1 + Math.random() * 1.6;
    for (let i = 0; i < ground.length; i++) ground[i] = 3 + Math.random() * 5;
    draw();
    addEventListener('resize', resize);
    addEventListener('scroll', collectEdges, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      removeEventListener('resize', resize);
      removeEventListener('scroll', collectEdges);
    };
  }, [hidden]);
  if (hidden) return null;
  return <canvas ref={ref} className="pb-snow" aria-hidden="true" />;
}
