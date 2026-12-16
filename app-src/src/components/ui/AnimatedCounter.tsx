import { useEffect, useRef, useState } from 'react';
import { animate } from 'animejs';
import { formatFaNumber } from '../../utils/formatters';

interface AnimatedCounterProps {
  value: number;
  suffix?: string;
  className?: string;
}

export function AnimatedCounter({ value, suffix = '', className = '' }: AnimatedCounterProps) {
  const [display, setDisplay] = useState(value);
  const prevRef = useRef(value);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      prevRef.current = value;
      setDisplay(value);
      return;
    }

    const state = { current: prevRef.current };
    const anim = animate(state, {
      current: value,
      duration: 650,
      ease: 'outExpo',
      onUpdate: () => {
        setDisplay(Math.round(state.current));
      },
      onComplete: () => {
        prevRef.current = value;
        setDisplay(value);
      },
    });

    return () => {
      anim.pause();
    };
  }, [value]);

  return (
    <span className={`tabular-nums ${className}`}>
      {formatFaNumber(display)}
      {suffix ? ` ${suffix}` : ''}
    </span>
  );
}
