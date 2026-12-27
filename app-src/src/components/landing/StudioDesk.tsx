import { useRef } from 'react';
import { motion, useReducedMotion, useScroll, useTransform } from 'motion/react';
import { ArrowLeft, CirclePlay } from 'lucide-react';
import { usePatogh } from '../../context/PatoghContext';
import { PreviewWorkbench } from './PreviewWorkbench';

// Two families of contour lines form a continuous audio ribbon behind the studio.
function Signal() {
  return (
    <svg className="signal" viewBox="0 0 1440 560" preserveAspectRatio="none" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="signal-ink">
          <stop stopColor="#90efcb" />
          <stop offset=".23" stopColor="#68c5ad" stopOpacity=".4" />
          <stop offset=".5" stopColor="#acf3db" stopOpacity="0" />
          <stop offset=".78" stopColor="#61c9b4" stopOpacity=".55" />
          <stop offset="1" stopColor="#aff6da" />
        </linearGradient>
      </defs>
      {[0, 1].map((layer) => (
        <g key={layer} stroke="url(#signal-ink)" strokeWidth={layer ? 0.85 : 0.65}>
          {Array.from({ length: 44 }, (_, i) => {
            const t = i / 43;
            const y = layer ? t : 1 - t;
            return (
              <path
                key={i}
                opacity={0.07 + 0.45 * Math.sin(Math.PI * t)}
                d={
                  'M-60 ' +
                  (85 + 260 * y) +
                  ' C180 ' +
                  (40 + 560 * t) +
                  ' 245 ' +
                  (580 - 390 * t) +
                  ' 540 330 S900 270 990 346 S1290 ' +
                  (-80 + 540 * t) +
                  ' 1500 ' +
                  (270 - 150 * y)
                }
              />
            );
          })}
        </g>
      ))}
    </svg>
  );
}

export function StudioDesk() {
  const { hasActiveSession, setPage, enterDemoMode } = usePatogh();
  const hero = useRef<HTMLElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: hero, offset: ['start start', 'end start'] });
  const scale = useTransform(scrollYProgress, [0, 0.36, 1], [0.96, 1, 0.985]);
  const lift = useTransform(scrollYProgress, [0, 1], [0, 120]);
  return (
    <section ref={hero} className="signal-hero" aria-labelledby="studio-headline">
      <motion.div className="signal-field" style={reduce ? undefined : { y: lift }}>
        <Signal />
      </motion.div>
      <div className="signal-copy">
        <h1 id="studio-headline">
          اتاق کنترل <em>استریم</em>
        </h1>
        <p>چت رو مدیریت کن، دونیت‌ها رو ببین و به بیننده‌هات پاداش بده. همه از یک‌جا.</p>
        <div className="lp-hero-actions">
          <button className="lp-cta" onClick={() => setPage(hasActiveSession ? 'cockpit' : 'login')}>
            {hasActiveSession ? 'رفتن به اتاق کنترل' : 'شروع با پاتوق‌بات'}
            <ArrowLeft size={18} />
          </button>
          {!hasActiveSession && (
            <button className="lp-text-action" onClick={() => enterDemoMode('dashboard')}>
              <CirclePlay size={19} />
              نسخهٔ نمایشی
            </button>
          )}
        </div>
      </div>
      <motion.div className="signal-board" style={reduce ? undefined : { scale }}>
        <PreviewWorkbench />
      </motion.div>
    </section>
  );
}
