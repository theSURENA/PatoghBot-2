import React, { useEffect, useState } from 'react';
import { Panel, Row, Modal, call, download, date, fa } from './shared';
const labels = {
  streams: 'پخش',
  messages: 'پیام',
  people: 'نفر در چت',
  wins: 'قرعه‌کشی',
  follows: 'فالو',
  clips: 'لحظه',
  duration: 'دقیقه پخش',
};
export function Story({ uid = 0 }: any) {
  const [days, period] = useState(30),
    [data, set] = useState<any>(),
    [error, fail] = useState('');
  useEffect(() => {
    let stale = false;
    set(null);
    fail('');
    call('/wrapped?days=' + days + '&uid=' + uid)
      .then((x) => !stale && set(x))
      .catch((e) => !stale && fail(e.message));
    return () => {
      stale = true;
    };
  }, [days, uid]);
  const items = Object.entries(labels)
    .filter(([k]) => data?.[k] != null)
    .map(([k, v]) => [fa(k === 'duration' ? Math.round(data[k] / 60000) : data[k]), v]);
  async function save() {
    await document.fonts.ready;
    const canvas = document.createElement('canvas');
    canvas.width = 1080;
    canvas.height = 1920;
    const g = canvas.getContext('2d');
    const grad = g.createLinearGradient(0, 0, 1080, 1920);
    grad.addColorStop(0, '#1c3730');
    grad.addColorStop(0.52, '#101516');
    grad.addColorStop(1, '#0a0b0c');
    g.fillStyle = grad;
    g.fillRect(0, 0, 1080, 1920);
    g.textAlign = 'right';
    g.direction = 'rtl';
    const font = getComputedStyle(document.body).fontFamily;
    const ink = '#adedd7';
    const line = (t: string, y: number, size: number, color = '#f2f5f4') => {
      g.fillStyle = color;
      g.font = '700 ' + size + 'px ' + font;
      g.fillText(t, 990, y, 900);
    };
    function draw(t: number) {
      g.fillStyle = grad;
      g.fillRect(0, 0, 1080, 1920);
      for (let i = 0; i < 5; i++) {
        g.beginPath();
        g.strokeStyle = '#adedd721';
        g.lineWidth = 2;
        g.arc(40, 100, 180 + i * 54 + 18 * Math.sin(t * 5), 0, Math.PI * 2);
        g.stroke();
      }
      line('پاتوق', 178, 73, ink);
      line(uid ? 'من توی پاتوق' : 'پخش‌های من', 383, 112);
      line(fa(days) + ' روز گذشته', 484, 56, ink);
      items.forEach(([n, title], i) => {
        const y = 677 + i * (1050 / items.length);
        g.globalAlpha = Math.min(1, Math.max(0, (t - i * 0.075) * 4));
        line(n, y, 88, ink);
        g.font = '500 54px ' + font;
        g.fillStyle = '#f2f5f4';
        g.textAlign = 'left';
        g.fillText(title, 92, y);
        g.textAlign = 'right';
        g.globalAlpha = 1;
        g.fillStyle = '#ffffff24';
        g.fillRect(92, y + 50, 900, 2);
      });
      line('PatoghBot', 1830, 45, ink);
    }
    draw(1);
    return { canvas, draw };
  }
  async function exportFile(video: boolean) {
    try {
      const { canvas, draw } = await save();
      if (!video) {
        canvas.toBlob((b) => b && download(b, 'Patogh.png'));
        return;
      }
      const s = canvas.captureStream(24),
        rec = new MediaRecorder(s),
        parts: Blob[] = [];
      rec.ondataavailable = (e) => parts.push(e.data);
      rec.onstop = () => {
        s.getTracks().forEach((x) => x.stop());
        download(
          new Blob(parts, { type: rec.mimeType }),
          'Patogh.' + (rec.mimeType.includes('mp4') ? 'mp4' : 'webm'),
        );
      };
      rec.start();
      const start = performance.now();
      const tick = () => {
        const t = (performance.now() - start) / 4000;
        draw(t);
        if (t < 1) requestAnimationFrame(tick);
        else rec.stop();
      };
      tick();
    } catch {
      fail('این مرورگر از ضبط پشتیبانی نمی‌کند. تصویر را بگیر.');
    }
  }
  return (
    <Panel title={uid ? 'خاطرات بیننده' : 'پاتوق من'}>
      <p>خروجی عمودی بر اساس داده‌های ثبت‌شده، بدون شناسه یا مبلغ حمایت. انتشار با خودت است.</p>
      <select aria-label="بازه آمار" value={days} onChange={(e) => period(+e.target.value)}>
        <option value="30">۳۰ روز گذشته</option>
        <option value="365">۳۶۵ روز گذشته</option>
      </select>
      {error && <p role="alert">{error}</p>}
      <div className="as-numbers">
        {items.map(([n, v]) => (
          <div key={v}>
            <b>{n}</b>
            <small>{v}</small>
          </div>
        ))}
      </div>
      {data && (
        <div className="as-tools">
          <button onClick={() => exportFile(false)}>تصویر استوری</button>
          {typeof MediaRecorder !== 'undefined' && (
            <button onClick={() => exportFile(true)}>ویدئوی ۴ ثانیه‌ای</button>
          )}
        </div>
      )}
    </Panel>
  );
}
export function Viewer({ uid, close }: any) {
  const [v, set] = useState<any>(),
    [message, fail] = useState('');
  useEffect(() => {
    call('/viewer/' + uid)
      .then(set)
      .catch((e) => fail(e.message));
  }, [uid]);
  return (
    <>
      {message && <p role="alert">{message}</p>}
      {v && (
        <>
          <h2>
            <bdi>{v.username}</bdi>
          </h2>
          <Row title="اولین و آخرین حضور ثبت‌شده" detail={date(v.first_seen) + ' تا ' + date(v.last_seen)} />
          <p>
            {fa(v.watch_minutes)} دقیقه تماشا · {fa(v.points)} سکه · {fa(v.predictions)} پیش‌بینی با پرداخت
          </p>
          <Story uid={uid} />
          <button
            onClick={async () => {
              if (confirm('کارت این بیننده در این کانال پنهان شود؟ سابقه و سکه‌ها حفظ می‌شوند.'))
                try {
                  await call('', { op: 'forget', id: uid });
                  close();
                } catch (e) {
                  fail(e.message);
                }
            }}
          >
            پنهان کردن کارت
          </button>
        </>
      )}
    </>
  );
}
export function ViewerButton({ uid, name }: any) {
  const [open, toggle] = useState(false);
  return (
    <>
      <button style={{ color: 'inherit' }} onClick={() => toggle(true)} title="کارت بیننده">
        {name}
      </button>
      {open && (
        <Modal close={() => toggle(false)}>
          <Viewer uid={uid} close={() => toggle(false)} />
        </Modal>
      )}
    </>
  );
}
