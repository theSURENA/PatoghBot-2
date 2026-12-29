import { useEffect, useRef, useState } from 'react';
import { formatFaNumber } from '../../utils/formatters';
import { counterValueAt } from './counterValue';

interface AnimatedCounterProps {
  value: number;
  suffix?: string;
  className?: string;
}

export function AnimatedCounter({ value, suffix = '', className = '' }: AnimatedCounterProps) {
  const [display, setDisplay] = useState(value);
  const current = useRef(value);

  useEffect(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    let frame = 0;
    let lastPaint = -Infinity;
    const publish = (next: number) => {
      if (current.current === next) return;
      current.current = next;
      setDisplay(next);
    };
    const finish = () => {
      cancelAnimationFrame(frame);
      publish(value);
    };
    if (reduce.matches || document.hidden || !Number.isFinite(value) || !Number.isFinite(current.current)) {
      publish(value);
      return;
    }
    const from = current.current;
    if (from === value) return;
    const start = performance.now();
    const tick = (now: number) => {
      const elapsed = now - start;
      if (elapsed >= 650 || reduce.matches || document.hidden) { finish(); return; }
      // A 30 Hz counter reads naturally even in narrow OBS panels; avoid
      // scheduling a React render for every high-refresh display frame.
      if (now - lastPaint >= 33) {
        publish(counterValueAt(from, value, elapsed));
        lastPaint = now;
      }
      frame = requestAnimationFrame(tick);
    };
    const stopIfHidden = () => { if (document.hidden) finish(); };
    const stopIfReduced = () => { if (reduce.matches) finish(); };
    frame = requestAnimationFrame(tick);
    document.addEventListener('visibilitychange', stopIfHidden);
    reduce.addEventListener('change', stopIfReduced);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('visibilitychange', stopIfHidden);
      reduce.removeEventListener('change', stopIfReduced);
    };
  }, [value]);

  return (
    <span className={`tabular-nums ${className}`}>
      {formatFaNumber(display)}
      {suffix ? ` ${suffix}` : ''}
    </span>
  );
}
