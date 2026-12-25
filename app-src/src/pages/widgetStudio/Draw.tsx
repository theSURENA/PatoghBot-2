import React, { useEffect, useRef, useState } from 'react';
import { attachPen } from '../../../../public/widget-engine/ink.mjs';
import { requestApi } from '../../api/client';
import type { useStudio } from './useStudio';
const api = (part: string, body: object) =>
  requestApi<{ url?: string; sent?: boolean; revoked?: boolean }>('/api/widget-studio/W31/' + part, {
    method: 'POST',
    headers: { 'X-Patogh-Widget': '1' },
    body: JSON.stringify(body),
    cache: 'no-store',
  });
export function Draw({ studio: s }: { studio: ReturnType<typeof useStudio> }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const pen = useRef<ReturnType<typeof attachPen>>(null);
  const [status, message] = useState('');
  const [busy, wait] = useState(false);
  const config = s.draft;
  const o = config.options;
  const options = useRef(o);
  options.current = o;
  useEffect(() => {
    if (!ref.current) return;
    let pending = Promise.resolve();
    pen.current = attachPen(
      ref.current,
      () => ({ ...options.current, color: options.current.penColor || '#138A63' }),
      (line) => {
        if (s.demo) return;
        pending = pending
          .then(async () => {
            const { data } = await api('ink', line);
            message(data?.sent ? 'فرمان به سرور رسید.' : 'ارسال خط ممکن نشد.');
          })
          .catch(() => message('ارتباط برقرار نشد.'));
      },
    );
    return () => pen.current?.destroy();
  }, [config.width, config.height, s.demo]);
  async function guest(revoke = false) {
    wait(true);
    try {
      const { data } = await api('guest', { revoke });
      if (data?.revoked) return message('دسترسی مهمان بسته شد.');
      if (!data?.url) return message('ساخت لینک ممکن نشد. وضعیت ویجت و تنظیمات را بررسی کنید.');
      await navigator.clipboard.writeText(location.origin + data.url);
      message('لینک موقت کپی شد. آن را فقط به مهمان مورد اعتماد بدهید.');
    } catch {
      message('کپی نشد. مجوز کلیپ‌بورد و اتصال را بررسی کنید.');
    } finally {
      wait(false);
    }
  }
  return (
    <section className="ws-fields">
      <b>بوم زنده</b>
      <small>
        با برداشتن قلم، خط به منابع باز فرستاده می‌شود. خط‌ها موقت‌اند. در هر بوم تا ۱۲۰ خط می‌ماند.
      </small>
      <canvas
        className="ws-ink"
        ref={ref}
        aria-label="بوم نقاشی زنده"
        width={config.width}
        height={config.height}
      />
      <button
        className="ws-button"
        onClick={() => {
          if (confirm('همهٔ خط‌های زنده پاک شوند؟')) pen.current?.clear();
        }}
      >
        پاک کردن خطوط زنده
      </button>
      {!s.demo && (
        <>
          <small>
            ساخت لینک، دسترسی مهمان قبلی را می‌بندد. تغییر مجوز یا مدت و راه‌اندازی دوبارهٔ سرور هم لینک را
            باطل می‌کند.
          </small>
          <div className="ws-pair">
            <button
              disabled={s.dirty || busy || !o.guestLink || !config.enabled}
              className="ws-button"
              onClick={() => guest()}
            >
              کپی لینک موقت مهمان
            </button>
            <button disabled={busy} className="ws-link" onClick={() => guest(true)}>
              بستن دسترسی مهمان
            </button>
          </div>
          <small role="status">{status}</small>
        </>
      )}
    </section>
  );
}
