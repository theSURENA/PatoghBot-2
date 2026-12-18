import { useEffect, useRef } from 'react';
import lottie from 'lottie-web';

// Minimal lightweight Lottie animation JSON for a pulsing LIVE broadcast ring
const LIVE_PULSE_LOTTIE_DATA = {
  v: '5.7.4',
  fr: 30,
  ip: 0,
  op: 60,
  w: 40,
  h: 40,
  nm: 'LivePulse',
  ddd: 0,
  assets: [],
  layers: [
    {
      ddd: 0,
      ind: 1,
      ty: 4,
      nm: 'OuterWave',
      sr: 1,
      ks: {
        o: {
          a: 1,
          k: [
            { t: 0, s: [75], e: [0] },
            { t: 50, s: [0] },
          ],
        },
        r: { a: 0, k: 0 },
        p: { a: 0, k: [20, 20, 0] },
        a: { a: 0, k: [0, 0, 0] },
        s: {
          a: 1,
          k: [
            { t: 0, s: [35, 35, 100], e: [100, 100, 100] },
            { t: 50, s: [100, 100, 100] },
          ],
        },
      },
      shapes: [
        {
          ty: 'el',
          p: { a: 0, k: [0, 0] },
          s: { a: 0, k: [34, 34] },
          nm: 'Ring',
        },
        {
          ty: 'fl',
          c: { a: 0, k: [0.13, 0.77, 0.37, 1] },
          o: { a: 0, k: 100 },
          nm: 'Fill',
        },
      ],
      ip: 0,
      op: 60,
      st: 0,
    },
    {
      ddd: 0,
      ind: 2,
      ty: 4,
      nm: 'CoreDot',
      sr: 1,
      ks: {
        o: { a: 0, k: 100 },
        r: { a: 0, k: 0 },
        p: { a: 0, k: [20, 20, 0] },
        a: { a: 0, k: [0, 0, 0] },
        s: { a: 0, k: [100, 100, 100] },
      },
      shapes: [
        {
          ty: 'el',
          p: { a: 0, k: [0, 0] },
          s: { a: 0, k: [14, 14] },
          nm: 'Core',
        },
        {
          ty: 'fl',
          c: { a: 0, k: [0.13, 0.77, 0.37, 1] },
          o: { a: 0, k: 100 },
          nm: 'CoreFill',
        },
      ],
      ip: 0,
      op: 60,
      st: 0,
    },
  ],
};

interface LivePulseProps {
  active?: boolean;
  label?: string;
}

export function LivePulse({ active = true, label = 'زنده' }: LivePulseProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || !active) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const anim = lottie.loadAnimation({
      container: el,
      renderer: 'svg',
      loop: !prefersReduced,
      autoplay: !prefersReduced,
      animationData: LIVE_PULSE_LOTTIE_DATA,
    });

    if (prefersReduced) {
      anim.goToAndStop(10, true);
    }

    return () => {
      anim.destroy();
    };
  }, [active]);

  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)] whitespace-nowrap shrink-0">
      {active ? (
        <span
          ref={containerRef}
          className="w-5 h-5 inline-block shrink-0"
          aria-hidden="true"
        />
      ) : (
        <span className="w-2.5 h-2.5 rounded-full bg-[var(--text-muted)] inline-block mx-1" aria-hidden="true" />
      )}
      <span>{label}</span>
    </span>
  );
}
