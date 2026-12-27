import { useState } from 'react';
import { ChartSpline, HeartHandshake, Mic, Smartphone, Send, Radio, Check } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { ActivityPlot } from '../StudioSignals';
import { Gauge } from '../Obsidian';
import { formatFaNumber as fa } from '../../utils/formatters';

const week = ['شنبه', 'یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه'].map((label, i) => ({
  label,
  jalaliDate: label,
  messages: [830, 1520, 1150, 2010, 1600, 2660, 2440][i],
  commands: [133, 220, 140, 357, 234, 390, 310][i],
  newFollowers: 0,
  donationsTotal: 0,
}));
const views = [
  {
    icon: ChartSpline,
    title: 'فعالیت چت',
    body: 'روزهای شلوغ کانالت رو پیدا کن. روی هر روز بزن تا تعداد پیام‌ها و دستورها رو ببینی.',
  },
  {
    icon: HeartHandshake,
    title: 'هدف حمایت',
    body: 'حمایت‌های دونوفا و ریمیت کنار هم جمع می‌شن. با هر دونیت، فاصله تا هدف رو ببین.',
  },
  {
    icon: Smartphone,
    title: 'همراه تلگرام',
    body: 'از گوشی، شروع پخش و حمایت‌های تازه رو دنبال کن و به چت جواب بده.',
  },
];
function Goal() {
  const [percent, set] = useState(65);
  return (
    <div className="tour-goal">
      <Gauge fraction={percent / 100}>
        <Mic size={20} />
        <strong>{fa(percent)}٪</strong>
        <small>میکروفون استودیو</small>
      </Gauge>
      <p>{fa(percent * 10000)} از ۱٬۰۰۰٬۰۰۰ تومان</p>
      <button
        className="lp-text-action"
        onClick={() => set(percent === 100 ? 65 : Math.min(100, percent + 5))}
      >
        {percent === 100 ? 'شروع دوباره' : 'حمایت آزمایشی ۵۰٬۰۰۰ تومانی'}
      </button>
    </div>
  );
}
function Companion() {
  const [sent, send] = useState(false);
  return (
    <div className="tour-phone">
      <strong>
        <Send size={18} />
        همراه پاتوق
      </strong>
      <p>
        <Radio size={18} />
        پخش زنده شروع شد.
      </p>
      <p>
        <HeartHandshake size={18} />
        ۱۵۰٬۰۰۰ تومان از دونوفا
      </p>
      {sent ? (
        <p role="status">
          <Check size={18} />
          ممنون بابت حمایتت!
        </p>
      ) : (
        <button className="lp-text-action" onClick={() => send(true)}>
          پاسخ آزمایشی به چت
        </button>
      )}
    </div>
  );
}
export function StudioTour() {
  const [scene, select] = useState(0);
  const reduce = useReducedMotion();
  return (
    <section id="lp-features" tabIndex={-1} className="lp-section tour" aria-labelledby="tour-title">
      <div>
        <p className="lp-eyebrow">داخل داشبورد</p>
        <h2 id="tour-title">نبض کانالت رو بگیر</h2>
        <div role="group" aria-label="پیش‌نمایش امکانات">
          {views.map(({ icon: Icon, title, body }, i) => (
            <button key={title} aria-pressed={i === scene} onClick={() => select(i)}>
              <Icon size={20} />
              <span>
                <strong>{title}</strong>
                {scene === i && <small>{body}</small>}
              </span>
            </button>
          ))}
        </div>
      </div>
      <div className="tour-screen ob-dashboard">
        <motion.div
          key={scene}
          initial={reduce ? false : { y: 22, opacity: 0, scale: 0.97 }}
          whileInView={{ opacity: 1, y: 0, scale: 1 }}
          viewport={{ once: true, amount: 0.15 }}
          transition={{ duration: 0.52, ease: [0.2, 0.74, 0.3, 1] }}
        >
          {scene === 0 ? <ActivityPlot series={week} /> : scene === 1 ? <Goal /> : <Companion />}
        </motion.div>
        <small>داده‌های نمایشی</small>
      </div>
    </section>
  );
}
