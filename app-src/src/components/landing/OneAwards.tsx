import { useEffect, useState } from 'react';
import { ArrowUpLeft } from 'lucide-react';
import { getVoteClock, voteEnd } from './vote';

const site = 'https://theoneawards.com';
const units = ['روز', 'ساعت', 'دقیقه', 'ثانیه'];
const digit = new Intl.NumberFormat('fa-IR', { minimumIntegerDigits: 2, useGrouping: false });

export function AwardsLink() {
  return (
    <a
      className="awards-link"
      href={site}
      target="_blank"
      rel="noreferrer"
      aria-label="وب‌سایت رسمی The One Awards"
    >
      <img src="/app/theoneawards-logo.svg" alt="" width="68" height="68" />
      <ArrowUpLeft size={14} />
    </a>
  );
}

export function OneAwards({ onEnd }: { onEnd: () => void }) {
  const [clock, setClock] = useState(() => getVoteClock(Date.now()));
  useEffect(() => {
    let timer: number;
    function tick() {
      window.clearTimeout(timer);
      const now = Date.now();
      if (now >= voteEnd) return onEnd();
      setClock(getVoteClock(now));
      if (!document.hidden) timer = window.setTimeout(tick, 1000 - (now % 1000));
    }
    tick();
    document.addEventListener('visibilitychange', tick);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [onEnd]);
  if (!clock) return null;
  const caption = clock.open ? 'تا پایان رأی‌گیری نهایی' : 'تا شروع رأی‌گیری نهایی';
  return (
    <section className="awards" id="lp-oneawards" aria-label="The One Awards" tabIndex={-1}>
      <div className="awards-info">
        <AwardsLink />
        <div>
          <h2>{caption}</h2>
          <a href={site + '/kit'} target="_blank" rel="noreferrer">
            ۱۰ تا ۲۴ دی ۱۴۰۵، ساعت ۲۱ به وقت تهران
          </a>
        </div>
      </div>
      <div role="timer" dir="ltr" aria-label={caption} className="awards-clock">
        {clock.digits.map((n, i) => (
          <div key={units[i]}>
            <b key={n}>{digit.format(n)}</b>
            <small>{units[i]}</small>
          </div>
        ))}
      </div>
      <a className="awards-go" target="_blank" rel="noreferrer" href={clock.open ? site + '/vote' : site}>
        {clock.open ? 'شرکت در رأی‌گیری' : 'سایت جشنواره'}
        <ArrowUpLeft size={16} />
      </a>
    </section>
  );
}
