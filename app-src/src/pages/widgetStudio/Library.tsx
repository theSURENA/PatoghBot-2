import React, { useState } from 'react';
import { Heart, Play } from 'lucide-react';
import { sounds, templates } from '../../../../public/widget-engine/catalog.mjs';
import { inSeason, validDay, jalaliDay } from '../../../../public/widget-engine/timers.mjs';
import { chime, digits } from './registry';

export function SeasonDates({ o, patch }) {
  const today = jalaliDay(Date.now());
  const valid =
    validDay(o.firstDay) &&
    validDay(o.lastDay) &&
    (!o.firstDay || !o.lastDay || digits(o.firstDay, 'en') <= digits(o.lastDay, 'en'));
  return (
    <div className="ws-fields">
      <small>
        تاریخ را مانند <bdi dir="ltr">۱۴۰۵/۰۱/۰۱</bdi> بنویسید. تاریخ خالی یعنی بدون محدودیت. هر دو روز در
        بازه هستند.
      </small>
      <small role="status">
        {!valid
          ? 'تاریخ یا ترتیب بازه درست نیست.'
          : inSeason(o)
            ? 'امروز به وقت تهران فعال است.'
            : 'امروز خارج از بازه است. با دکمهٔ تست می‌توانید آن را ببینید.'}
      </small>
      <div className="ws-pair">
        <button className="ws-button" onClick={() => patch({ firstDay: today, lastDay: today })}>
          فقط امروز
        </button>
        <button className="ws-link" onClick={() => patch({ firstDay: '', lastDay: '' })}>
          حذف زمان‌بندی
        </button>
      </div>
    </div>
  );
}
export function SoundLibrary({ o, patch }) {
  const [group, select] = useState('دلخواه');
  const fav = o.favorites ? o.favorites.split('|') : [];
  const groups = ['فالو', 'ساب', 'حمایت', 'امتیاز', 'مرحله', 'جشن'];
  const visible =
    group === 'دلخواه' ? fav : sounds.slice(1).filter((_, i) => groups[Math.floor(i / 4)] === group);
  return (
    <section className="ws-fields">
      <b>کتابخانهٔ صدا</b>
      <small>
        ۲۴ صدای ساخته‌شده با نوسان‌ساز مرورگر، قابل استفاده در پخش خودتان. بدون فایل یا نمونهٔ موسیقی بیرونی.
      </small>
      <div className="pb-segmented" role="group" aria-label="گروه صدا">
        {['دلخواه', ...groups].map((g) => (
          <button type="button" key={g} aria-pressed={g === group} onClick={() => select(g)}>
            {g}
          </button>
        ))}
      </div>
      {!visible.length && <small>از یکی از گروه‌ها صدایی را با قلب به این فهرست اضافه کنید.</small>}
      {visible.map((name) => (
        <div className="ws-line glass-panel ws-sound-row" key={name}>
          <button
            className="ws-button"
            aria-pressed={o.sound === name}
            onClick={() => {
              patch({ sound: name });
              chime(name, o.volume);
            }}
          >
            <Play />
            {name}
          </button>
          <button
            className="pb-icon-btn"
            aria-label={'علاقه به ' + name}
            aria-pressed={fav.includes(name)}
            onClick={() =>
              patch({
                favorites: (fav.includes(name) ? fav.filter((v) => v !== name) : [...fav, name]).join('|'),
              })
            }
          >
            <Heart />
          </button>
        </div>
      ))}
    </section>
  );
}
export function Screens({ o, patch }) {
  const [query, search] = useState(''),
    [category, select] = useState('همه');
  const groups = ['پخش', 'برنامه', 'مناسبت'];
  return (
    <details>
      <summary>جست‌وجوی قالب صفحه</summary>
      <label>
        نام قالب
        <input value={query} onChange={(e) => search(e.target.value)} />
      </label>
      <div className="pb-segmented" role="group" aria-label="دسته قالب صفحه">
        {['همه', ...groups].map((group) => (
          <button
            type="button"
            key={group}
            aria-pressed={category === group}
            onClick={() => select(group)}
          >
            {group}
          </button>
        ))}
      </div>
      <div className="ws-pair">
        {templates.map(
          (screen, i) =>
            screen.includes(query.trim()) &&
            (category === 'همه' || category === groups[Math.floor(i / 4)]) && (
              <button
                key={screen}
                className="ws-button"
                aria-pressed={o.screen === screen}
                onClick={() => patch({ screen })}
              >
                {screen}
              </button>
            ),
        )}
      </div>
    </details>
  );
}
