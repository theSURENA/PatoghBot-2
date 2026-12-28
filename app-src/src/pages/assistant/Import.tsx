import React, { useState } from 'react';
import { call, Row } from './shared';
export function ImportCommands() {
  const [items, set] = useState<any[]>([]),
    [message, notify] = useState(''),
    [busy, lock] = useState(false);
  async function load(file?: File) {
    if (!file) return;
    set([]);
    notify('');
    try {
      if (file.size > 100000) throw Error();
      const text = (await file.text()).trim();
      let raw;
      if (text.startsWith('[') || text.startsWith('{')) {
        const parsed = JSON.parse(text);
        raw = parsed.commands || parsed;
      } else
        raw = text
          .split(/\r?\n/)
          .filter(Boolean)
          .map((line) => {
            const [name, ...rest] = line.split('\t');
            return { name, response: rest.join(' ') };
          });
      if (!Array.isArray(raw) || !raw.length || raw.length > 75) throw Error();
      const list = raw.map((x) => ({
        name: String(x.name || x.command || x.trigger || '')
          .replace(/^!/, '')
          .trim(),
        response: String(x.response || x.message || '').trim(),
      }));
      if (list.some((x) => !x.name || !x.response)) throw Error();
      set(list);
    } catch {
      notify('فایل خوانده نشد. حداکثر ۷۵ دستور با نام و پاسخ لازم است.');
    }
  }
  async function save() {
    lock(true);
    try {
      const r = await call('/import', { items });
      const actual = await call('/import?batch=' + r.ids.join(','));
      if (
        actual.items.length !== items.length ||
        actual.items.some((x, i) => x.response !== items[i].response || x.enabled)
      )
        throw Error('نتیجهٔ ورود را در فهرست دستورها بررسی کن.');
      notify('دستورها اضافه شدند و خاموش هستند. آن‌ها را در بخش دستورها مرور و فعال کن.');
      set([]);
    } catch (e) {
      notify(e.message);
    } finally {
      lock(false);
    }
  }
  return (
    <div className="assistant">
      <h3>انتقال دستورها از ربات دیگر</h3>
      <p>
        فایل JSON با نام و پاسخ در فیلدهای name و response یا فایل TSV با دو ستون بدون سربرگ. نام‌های تکراری
        جایگزین نمی‌شوند.
      </p>
      <input
        type="file"
        aria-label="فایل دستورها"
        accept=".json,.tsv,.txt"
        disabled={busy}
        onChange={(e) => load(e.target.files?.[0])}
      />
      {items.map((x, i) => (
        <Row key={i} title={x.name} detail={x.response} />
      ))}
      {!!items.length && (
        <button type="button" disabled={busy} onClick={save}>
          افزودن به‌صورت خاموش
        </button>
      )}
      {message && <p role="status">{message}</p>}
    </div>
  );
}
