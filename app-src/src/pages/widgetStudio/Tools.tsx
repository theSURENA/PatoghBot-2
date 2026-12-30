import React, { useState, useEffect } from 'react';
import { requestApi } from '../../api/client';
import { digits, registry } from './registry';
const base = '/api/widget-studio/';
const headers = { 'X-Patogh-Widget': '1' };
const message = 'دریافت اطلاعات ممکن نشد. اتصال را بررسی کنید.';
export function Profiles({ blocked }) {
  const [note, setNote] = useState(''),
    [pending, busy] = useState(false);
  async function exportAll() {
    const result = await requestApi<any>(base + 'profiles/export', { cache: 'no-store', headers });
    if (!result.data?.widgets) return setNote(message);
    const url = URL.createObjectURL(new Blob([JSON.stringify(result.data)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'patogh-profile.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
  async function load(file: File) {
    if (!file) return;
    busy(true);
    try {
      if (file.size > 1048576) throw Error();
      const data = JSON.parse(await file.text());
      if (!Array.isArray(data.widgets) || data.version !== 1) throw Error();
      if (!confirm('فقط منابعی که از قبل وجود ندارند به این کانال اضافه شوند؟')) return;
      const result = await requestApi<any>(base + 'profiles/import', {
        method: 'POST',
        headers,
        body: JSON.stringify(data),
      });
      if (!result.data?.added) throw Error();
      const check = await requestApi<any>(base + 'profiles/export', { cache: 'no-store', headers });
      if (!result.data.added.every((kind) => check.data?.widgets?.some((w) => w.kind === kind)))
        return setNote('افزودن منابع تأیید نشد. دوباره بررسی کنید.');
      setNote(
        digits(result.data.added.length) +
          ' منبع افزوده و بازخوانی شد. ' +
          digits(result.data.kept.length) +
          ' منبع موجود دست‌نخورده ماند.',
      );
    } catch {
      setNote('ورود پرونده ممکن نشد. نسخه و محتوای آن را بررسی کنید.');
    } finally {
      busy(false);
    }
  }
  return (
    <fieldset className="ws-fields" disabled={blocked || pending}>
      <small>
        پرونده شامل متن تنظیمات است. کد سفارشی، فایل‌ها، تاریخچه و لینک خصوصی منتقل نمی‌شوند. تنظیمات موجود
        حفظ می‌شوند.
      </small>
      <button className="ws-button" onClick={exportAll}>
        دانلود پروفایل ویجت‌ها
      </button>
      <label>
        افزودن ویجت‌ها از پروفایل
        <input
          type="file"
          accept=".json"
          onChange={(e) => {
            load(e.target.files[0]);
            e.target.value = '';
          }}
        />
      </label>
      <span role="status">{note}</span>
    </fieldset>
  );
}

export function Health({ blocked }) {
  const [rows, setRows] = useState<any[]>([]),
    [note, setNote] = useState(''),
    [tick, refresh] = useState(0);
  useEffect(() => {
    setRows([]);
    setNote('');
    if (blocked) return;
    let active = true;
    async function run() {
      const response = await requestApi<any>(base + 'diagnostics/health', { cache: 'no-store', headers });
      if (!active) return;
      if (!response.ok || !Array.isArray(response.data?.items)) {
        setRows([]);
        return setNote(message);
      }
      setRows(response.data.items);
      const font = new FontFace('Probe', 'url(/fonts/Dastkhat-widget.woff2)');
      await font.load().then(
        () => {
          if (active) setNote('قلم دست‌خط بارگیری شد.');
        },
        () => {
          if (active) setNote('قلم بارگیری نشد. اتصال را بررسی کنید.');
        },
      );
    }
    run();
    const id = setInterval(run, 600000);
    return () => {
      active = false;
      clearInterval(id);
    };
  }, [tick, blocked]);
  return (
    <div>
      <p>{blocked ? 'در دمو وضعیت منبع واقعی بررسی نمی‌شود.' : 'اتصال منبع و تأیید شروع پخش صف بررسی می‌شوند. دیده‌شدن تصویر یا شنیده‌شدن صدا در OBS را جداگانه بررسی کنید.'}</p>
      <button className="ws-button" disabled={blocked} onClick={() => refresh(tick + 1)}>
        بررسی دوبارهٔ منابع
      </button>
      <small role="status">{note}</small>
      {rows
        .filter((r) => registry.has(r.kind))
        .map((r) => (
          <p key={r.kind}>
            {registry.get(r.kind).title} ·{' '}
            {r.connected
              ? 'متصل'
              : !r.linked
                ? 'لینک دریافت نشده'
                : r.lastSeen
                  ? 'ارتباط قطع است'
                  : 'در انتظار نصب'}
            {r.lastSeen && ' · آخرین ارتباط ثبت‌شده ' + new Date(r.lastSeen).toLocaleString('fa-IR',{timeZone:'Asia/Tehran'})}
            {r.lastPlayedAt ? ' · آخرین تأیید پخش صف ' + new Date(r.lastPlayedAt).toLocaleString('fa-IR',{timeZone:'Asia/Tehran'}) : ' · تأیید پخش صف ثبت نشده'}
            {r.queue.pending > 0 && ' · در انتظار ' + digits(r.queue.pending)}
            {r.queue.paused ? ' · صف متوقف است' : ''}
            {r.queue.stale ? ' · پیام منقضی دارد' : ''}
          </p>
        ))}
    </div>
  );
}

export function ChatBox({ blocked }) {
  const [text, change] = useState(''),
    [note, report] = useState(''),
    [sending, busy] = useState(false);
  async function post() {
    if (!text.trim() || blocked || sending) return;
    busy(true);
    report('');
    try {
      const result = await requestApi<any>('/api/chat/say', {
        method: 'POST',
        body: JSON.stringify({ text: text.trim() }),
      });
      if (!result.data?.ok) return report('ارسال تأیید نشد. اتصال کانال را بررسی کنید.');
      change('');
      report('پیام به چت کانال فرستاده شد.');
    } finally {
      busy(false);
    }
  }
  return (
    <details>
      <summary>ارسال به چت کانال جاری</summary>
      <label>
        متن عمومی
        <textarea disabled={sending} value={text} maxLength={500} onChange={(e) => change(e.target.value)} />
      </label>
      <button className="ws-button" onClick={post} disabled={blocked || sending || !text.trim()}>
        ارسال با نام کانال
      </button>
      <small role="status">{note}</small>
    </details>
  );
}
