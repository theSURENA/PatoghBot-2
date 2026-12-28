import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { requestApi } from '../api/client';
import { ArrowUpLeft, Download } from 'lucide-react';

export function RaidDialog({
  owner,
  target,
  close,
  manual,
  ready,
}: {
  owner: string;
  target: string;
  close: () => void;
  manual: () => void;
  ready: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [seconds, setSeconds] = useState(5),
    [status, setStatus] = useState(''),
    [sent, lock] = useState(false);
  const pending = useRef(true);
  const enabled = document.documentElement.dataset.patoghRaid === '1';
  const cancel = () => {
    pending.current = false;
    window.dispatchEvent(new Event('patogh-raid-cancel'));
    close();
  };
  useEffect(() => {
    const node = dialog.current!;
    node.showModal();
    const start = performance.now();
    let task = 0,
      timeout = 0;
    pending.current = true;
    const finish = (e: Event) => {
      window.clearTimeout(timeout);
      const state = (e as CustomEvent).detail;
      setStatus(
        state === 'submitted'
          ? 'فرمان در چت وارد شد. نتیجه و تأیید نهایی را در پنجرهٔ سرویس پخش ببین.'
          : state === 'manual'
            ? 'چت رسمی باز شد. اگر دستور در کادر مانده، آن را بررسی کن و Enter بزن.'
            : 'وضعیت ارسال مشخص نیست. قبل از تلاش دوباره چت را بررسی کن.',
      );
      lock(false);
    };
    const run = async () => {
      if (!pending.current) return;
      const elapsed = performance.now() - start;
      if (elapsed < 5000) {
        setSeconds(Math.ceil((5000 - elapsed) / 1000));
        task = window.setTimeout(run, 90);
        return;
      }
      setSeconds(0);
      if (!enabled) return;
      setStatus('بررسی دوبارهٔ کانال و مقصد…');
      const result = await requestApi<any>('/api/raids', { cache: 'no-store' });
      if (!pending.current) return;
      if (
        !result.ok ||
        result.data?.owner !== owner ||
        result.data?.stale ||
        !result.data?.items?.some((x: any) => x.slug === target) ||
        performance.now() - start > 25000 ||
        document.hidden
      ) {
        setStatus('حساب یا پخش زندهٔ مقصد تأیید نشد. فرمانی ارسال نشد.');
        return;
      }
      lock(true);
      pending.current = false;
      setStatus('در حال باز کردن چت رسمی…');
      timeout = window.setTimeout(() => finish(new Event('timeout')), 14500);
      window.dispatchEvent(new Event('patogh-raid-run'));
    };
    const hide = () => {
      if (document.hidden && pending.current) cancel();
    };
    document.addEventListener('visibilitychange', hide);
    window.addEventListener('patogh-raid-result', finish);
    task = window.setTimeout(run, 100);
    return () => {
      pending.current = false;
      window.clearTimeout(task);
      window.clearTimeout(timeout);
      window.removeEventListener('patogh-raid-result', finish);
      document.removeEventListener('visibilitychange', hide);
      node.close();
    };
  }, [target, owner, enabled]);
  useEffect(() => {
    if (!ready && pending.current) cancel();
  }, [ready]);
  return createPortal(
    <dialog
      ref={dialog}
      className="pb-raid-dialog"
      dir="rtl"
      data-raid-destination={target}
      data-raid-owner={owner}
      aria-labelledby="raid-target"
      onCancel={(e) => {
        e.preventDefault();
        if (!sent) cancel();
      }}
      onClick={(e) => {
        if (e.target === dialog.current && !sent) cancel();
      }}
    >
      <section>
        <span
          className="pb-raid-tick"
          style={{ background: 'conic-gradient(var(--accent-ink) ' + seconds * 20 + '%,#ffffff18 0)' }}
        >
          <b>{seconds ? seconds.toLocaleString('fa-IR') : <ArrowUpLeft />}</b>
        </span>
        <h2 id="raid-target">
          رید به <bdi dir="ltr">@{target}</bdi>
        </h2>
        <p>
          از کانال <bdi dir="ltr">@{owner}</bdi>
        </p>
        <p role="status">
          {status ||
            (enabled
              ? 'تا پایان شمارش فرصت داری منصرف بشی. بعد، فرمان در چت رسمی اجرا می‌شه.'
              : 'برای ارسال بدون کپی، افزونهٔ پاتوق رو یک بار نصب کن. بدون افزونه چیزی ارسال نمی‌شه.')}
        </p>
        <button className="amber-cta rounded-xl w-full py-3" autoFocus disabled={sent} onClick={cancel}>
          {seconds || status.startsWith('بررسی') ? 'انصراف از رید' : 'بستن'}
        </button>
        {!enabled && <RaidInstall />}
        {!seconds && !sent && (
          <button
            className="glass-btn rounded-xl w-full py-3"
            onClick={() => {
              pending.current = false;
              manual();
            }}
          >
            نمایش چت و فرمان دستی
          </button>
        )}
      </section>
    </dialog>,
    document.body,
  );
}
export function RaidInstall() {
  return (
    <details className="text-sm text-right leading-7">
      <summary className="cursor-pointer">راه‌اندازی رید بدون کپی در کروم و اج</summary>
      <a className="flex items-center gap-1 underline" download href="/patogh-raid.zip">
        <Download size={15} />
        دریافت افزونهٔ پاتوق
      </a>
      <p>
        فایل رو از حالت فشرده خارج کن. در <bdi>chrome://extensions</bdi> یا <bdi>edge://extensions</bdi> گزینهٔ
        Developer mode رو روشن کن و با Load unpacked پوشهٔ افزونه رو انتخاب کن. صفحهٔ پاتوق رو تازه کن و در سایت
        پخش با حساب همین کانال وارد شو.
      </p>
      <p>
        افزونه فقط روی پاتوق و پنجرهٔ چت رسمی اجرا می‌شه و مجوز خواندن کوکی نداره. ممکنه خود سرویس تأیید نهایی
        بخواد.
      </p>
    </details>
  );
}
