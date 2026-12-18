import { Profiles, Health, ChatBox } from './Tools';
import { turn, winner as win } from '../../../../public/widget-engine/interactions.mjs';
import { requestApi } from '../../api/client';
import React, { useState, useRef, useEffect } from 'react';
import { LayoutGrid, Layers, Search, X, Play, Download, Upload } from 'lucide-react';
import { registry, alerts, ruleFields, options, chime, settings, digits, type Config } from './registry';
import type { useStudio } from './useStudio';
type Studio = ReturnType<typeof useStudio>;
const widgets = Array.from(registry.values()) as any[];
const norm = (s: string) =>
  s
    .replaceAll('ي', 'ی')
    .replaceAll('ك', 'ک')
    .replace(/[آأ]/g, 'ا')
    .replace(/\s|‌/g, '')
    .replace('الات', 'الرت')
    .toLowerCase();

export function Gallery({ studio: s, select }: { studio: Studio; select: (id: string) => void }) {
  const modal = useRef<HTMLDialogElement>(null);
  const [query, find] = useState(''),
    [group, filter] = useState('');
  const groups = [...new Set(widgets.map((w) => w.category))];
  const shown = widgets.filter(
    (w) => (!group || w.category === group) && norm(w.id + w.title + w.category).includes(norm(query)),
  );
  function go(id: string) {
    if (!s.dirty || confirm('تغییرات ذخیره‌نشده کنار گذاشته شوند؟')) {
      modal.current?.close();
      select(id);
    }
  }
  return (
    <div className="ws-gallery">
      <button disabled={s.busy} className="ws-button" onClick={() => modal.current.showModal()}>
        <LayoutGrid />
        کاتالوگ ویجت‌ها
      </button>
      <button disabled={s.busy} className="ws-link" onClick={() => go('scene')}>
        <Layers />
        ویرایش صحنه
      </button>
      <dialog ref={modal} aria-label="کاتالوگ ویجت‌ها" className="ws-library">
        <div className="ws-line">
          <h2>انتخاب ویجت</h2>
          <button className="ws-link" aria-label="بستن" onClick={() => modal.current.close()}>
            <X />
          </button>
        </div>
        <label className="ws-search">
          <Search />
          <input value={query} onChange={(e) => find(e.target.value)} placeholder="جست‌وجو در ویجت‌ها…" />
        </label>
        <div className="ws-chips">
          {['', ...groups].map((g) => (
            <button key={g} className="ws-button" aria-pressed={group === g} onClick={() => filter(g)}>
              {g || 'همه'}
            </button>
          ))}
        </div>
        <div className="ws-cards">
          {shown.map((w) => (
            <button key={w.id} data-widget={w.id} onClick={() => go(w.id)}>
              <span className="ws-art" data-name={w.category}>
                <bdi>{w.id === 'scene' ? 'لایه‌ها' : w.id}</bdi>
                <i />
                <i />
                <i />
              </span>
              <strong>{w.title}</strong>
              <small>
                {w.category} ·{' '}
                <bdi dir="ltr">
                  {digits(w.width)} × {digits(w.height)}
                </bdi>
              </small>
            </button>
          ))}
        </div>
        {!shown.length && (
          <button
            className="ws-link"
            onClick={() => {
              filter('');
              find('');
            }}
          >
            نتیجه‌ای پیدا نشد. همهٔ قالب‌ها را ببین
          </button>
        )}
      </dialog>
    </div>
  );
}

function UploadFile({ audio, chosen, update }) {
  const [message, setMessage] = useState(''),
    [uploading, setUploading] = useState(false);
  async function upload(f: File) {
    if (!f) return;
    const kind = audio ? 'sound' : f.type.startsWith('video/') ? 'video' : 'image';
    if (f.size > (kind === 'video' ? 8 : 2) * 1024 * 1024) return setMessage('حجم فایل بیش از حد مجاز است.');
    setUploading(true);
    try {
      const reader = new FileReader();
      const data = await new Promise<string>((resolve, reject) => {
        reader.onerror = reject;
        reader.onload = () => resolve(String(reader.result).split(',')[1]);
        reader.readAsDataURL(f);
      });
      const result = await requestApi<any>('/api/channel-points/media', {
        method: 'POST',
        body: JSON.stringify({ kind, mime: f.type, name: 'رسانهٔ ویجت', data_base64: data }),
      });
      if (!result.data?.media?.id) throw Error();
      update((audio ? '' : kind + ':') + result.data.media.id);
      setMessage('فایل آماده است. تنظیمات را ذخیره کنید.');
    } catch {
      setMessage('بارگذاری ممکن نشد. نوع و اندازهٔ فایل را بررسی کنید.');
    } finally {
      setUploading(false);
    }
  }
  return (
    <div>
      <label>
        {audio ? 'صدای شخصی تا ۲ مگابایت' : 'تصویر تا ۲ یا ویدئو تا ۸ مگابایت'}
        <input
          disabled={uploading}
          type="file"
          accept={
            audio
              ? 'audio/mpeg,audio/ogg,audio/wav'
              : 'image/png,image/jpeg,image/gif,image/webp,video/mp4,video/webm'
          }
          onChange={(e) => upload(e.target.files[0])}
        />
      </label>
      {chosen && (
        <button className="ws-link" onClick={() => update('')}>
          برداشتن فایل
        </button>
      )}
      <small>{uploading ? 'در حال بارگذاری…' : message}</small>
    </div>
  );
}
export function Fields({ schema, values, patch }) {
  return (
    <>
      {Object.entries(schema).map(([key, spec]: [string, any]) => {
        const [label, value, min, max] = spec;
        const update = (v) => patch({ [key]: v });
        if (key === 'media' || key === 'audio')
          return <UploadFile key={key} audio={key === 'audio'} chosen={values[key]} update={update} />;
        if (key.endsWith('Color'))
          return (
            <label key={key}>
              {label}
              <input type="color" value={values[key] || '#ffffff'} onChange={(e) => update(e.target.value)} />
              <button className="ws-link" onClick={() => update('')}>
                رنگ تم
              </button>
            </label>
          );
        const prop = { value: values[key], onChange: (e) => update(e.target.value) };
        if (typeof value === 'boolean')
          return (
            <button
              key={key}
              className="ws-button"
              role="switch"
              aria-checked={values[key]}
              onClick={() => update(!values[key])}
            >
              {label} · {values[key] ? 'روشن' : 'خاموش'}
            </button>
          );
        return (
          <label key={key}>
            {label}
            {Array.isArray(value) ? (
              <select {...prop}>
                {value.map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            ) : typeof value === 'number' ? (
              <input
                type="number"
                dir="ltr"
                min={min}
                max={max}
                step={Number.isInteger(value) && Number.isInteger(min) ? 1 : 0.05}
                value={values[key]}
                onChange={(e) => update(Number(e.target.value))}
                onBlur={() => update(Math.min(max, Math.max(min, values[key])))}
              />
            ) : min > 300 ? (
              <textarea {...prop} maxLength={min} />
            ) : (
              <input {...prop} maxLength={min} />
            )}
          </label>
        );
      })}
    </>
  );
}
export function Transfer({ studio: s }: { studio: Studio }) {
  const [error, setError] = useState('');
  const file = useRef<HTMLInputElement>(null);
  function download() {
    const link = document.createElement('a');
    const url = URL.createObjectURL(
      new Blob(
        [
          JSON.stringify(
            { kind: s.widget.id, config: s.draft },
            (k, v) => (k === 'media' || k === 'audio' ? '' : v),
            2,
          ),
        ],
        { type: 'application/json' },
      ),
    );
    link.href = url;
    link.download = 'patogh-' + s.widget.id + '.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
  async function read(f: File) {
    if (!f) return;
    try {
      if (f.size > 120000) throw Error();
      const data = JSON.parse(await f.text());
      if (data.kind !== s.widget.id || !data.config) throw Error();
      const merged = settings(data.kind, { ...s.draft, ...data.config }, true);
      if (!confirm('تنظیمات فایل و کد سفارشی احتمالی آن در پیش‌نمایش باز شود؟ فقط فایل مطمئن را وارد کنید.'))
        return;
      s.edit(merged);
      setError('');
    } catch {
      setError('فایل معتبر این ویجت را انتخاب کنید.');
    }
  }
  return (
    <details>
      <summary>انتقال تنظیمات</summary>
      <p>
        فایل شامل متن و کد تنظیمات است. لینک خصوصی در فایل قرار نمی‌گیرد. قبل از ذخیره پیش‌نمایش را بررسی
        کنید.
      </p>
      <div className="ws-pair">
        <button className="ws-button" onClick={download}>
          <Download />
          خروجی
        </button>
        <button className="ws-button" onClick={() => file.current.click()}>
          <Upload />
          ورودی
        </button>
      </div>
      <input
        ref={file}
        hidden
        type="file"
        accept=".json"
        onChange={(e) => {
          read(e.target.files[0]);
          e.target.value = '';
        }}
      />
      {error && <p role="alert">{error}</p>}
    </details>
  );
}

function Dictation({ onText }) {
  const [active, setActive] = useState(false),
    ref = useRef<any>(null);
  const Speech = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
  useEffect(() => () => ref.current?.abort(), []);
  if (!Speech?.available) return <p>تشخیص محلی گفتار در دسترس نیست. زیرنویس را دستی وارد کنید.</p>;
  return (
    <button
      className="ws-button"
      onClick={async () => {
        if (active) {
          ref.current?.stop();
          return;
        }
        try {
          if ((await Speech.available({ langs: ['fa-IR'], processLocally: true })) !== 'available')
            throw Error();
          const mic = (ref.current = new Speech());
          mic.lang = 'fa-IR';
          mic.processLocally = true;
          mic.continuous = true;
          mic.onresult = (e) => onText(e.results[e.results.length - 1][0].transcript.slice(0, 500));
          mic.onend = () => setActive(false);
          mic.start();
          setActive(true);
        } catch {
          alert('بستهٔ گفتار فارسی روی دستگاه در دسترس نیست.');
        }
      }}
    >
      {active ? 'پایان شنیدن' : 'گفتار محلی با میکروفن'}
    </button>
  );
}
function Artwork({ config: c, patch }: { config: Config; patch: (v: any) => void }) {
  const [text, setText] = useState(''),
    [error, report] = useState('');
  async function make() {
    try {
      const url = new URL(text);
      if (
        url.protocol !== 'https:' ||
        url.username ||
        url.password ||
        url.hash ||
        /token|widget-engine|monitor\.|dock|secret|obs-link/i.test(url.href) ||
        text.length > 180
      )
        throw Error();
      const qr = await import('qrcode');
      const code = qr.create(url.href, { errorCorrectionLevel: 'M' });
      if (code.modules.data.length > 5000) throw Error();
      patch({ qr: Array.from(code.modules.data).join('') });
      report('');
    } catch {
      report('لینک عمومی کوتاه و امن وارد کنید. از لینک‌های خصوصی استفاده نکنید.');
    }
  }
  async function download() {
    const canvas = document.createElement('canvas'),
      ctx = canvas.getContext('2d');
    canvas.width = canvas.height = 512;
    const bits = c.options.qr;
    if (bits) {
      const n = Math.sqrt(bits.length),
        s = Math.floor(512 / (n + 8)),
        left = Math.floor((512 - n * s) / 2);
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, 512, 512);
      ctx.fillStyle = '#000';
      for (let i = 0; i < bits.length; i++)
        if (bits[i] === '1') ctx.fillRect(left + (i % n) * s, left + Math.floor(i / n) * s, s, s);
    } else {
      ctx.fillStyle = c.accent === 'inherit' ? '#E0A040' : c.accent;
      ctx.font = '300px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(c.options.symbol || '✦', 256, 245);
    }
    const a = document.createElement('a');
    a.href = canvas.toDataURL();
    a.download = 'patogh.png';
    a.click();
  }
  return (
    <details>
      <summary>رمزینه و دانلود تصویر</summary>
      <label>
        لینک عمومی
        <input type="url" dir="ltr" value={text} onChange={(e) => setText(e.target.value)} />
      </label>
      <button className="ws-button" onClick={make}>
        ساخت رمزینه روی دستگاه
      </button>
      {error && <small role="alert">{error}</small>}
      {c.options.qr && (
        <button className="ws-link" onClick={() => patch({ qr: '' })}>
          برداشتن رمزینه
        </button>
      )}
      <button className="ws-button" onClick={download}>
        دانلود تصویر
      </button>
    </details>
  );
}
export function Special({ studio: s }: { studio: Studio }) {
  const c = s.draft,
    o = c.options,
    k = s.widget.id;
  const patch = (p) => s.edit({ options: { ...o, ...p } });
  const type = s.eventType,
    rule = c.rules?.[type];
  const { sound, volume, filter, ...specific } = options(k);
  delete specific.qr;
  delete specific.pixels;
  delete specific.board;
  delete specific.start;
  delete specific.elapsed;
  if (k.startsWith('W17')) {
    if (k !== 'W17') delete specific.timer;
    if (o.timer !== 'دوناتون')
      for (const key of ['extra', 'maxSeconds', 'addFollow', 'addSub', 'addCurrency']) delete specific[key];
    if (o.timer !== 'افطار و سحر') for (const key of ['method', 'city', 'both']) delete specific[key];
    if (o.timer !== 'تمرکز و استراحت') for (const key of ['work', 'rest']) delete specific[key];
    if (o.timer !== 'کارها') delete specific.list;
    if (!['شمارش معکوس', 'دوناتون'].includes(o.timer))
      for (const key of ['seconds', 'finish', 'zeroSound']) delete specific[key];
    if (!['شمارش معکوس', 'دوناتون', 'کرنومتر', 'تمرکز و استراحت'].includes(o.timer)) delete specific.trigger;
    if (o.trigger !== 'ساعت هدف' && !(o.timer === 'افطار و سحر' && o.method === 'دستی'))
      delete specific.clock;
  }
  const step = (n: number) =>
    patch({ count: Math.max(k.startsWith('W05') ? -1e12 : 0, Math.min(1e12, o.count + n * (o.step || 1))) });
  return (
    <>
      {k === 'W01' && (
        <>
          <label>
            رویداد آلرت
            <select value={type} onChange={(e) => s.setEventType(e.target.value)}>
              {Object.keys(alerts).map((key) => (
                <option key={key} value={key}>
                  {alerts[key][0]}
                </option>
              ))}
            </select>
          </label>
          <button className="ws-button" disabled={s.demo} onClick={() => s.copy(false, true)}>
            کپی لینک فقط برای {alerts[type][0]}
          </button>
          <button
            className="ws-link"
            disabled={s.demo}
            onClick={() => {
              if (
                confirm('لینک تکی این رویداد لغو شود؟') &&
                confirm('لینک قدیمی دیگر کار نخواهد کرد. لینک جدید بگیریم؟')
              )
                s.copy(true, true);
            }}
          >
            چرخش لینک تکی این رویداد
          </button>
          <details>
            <summary>تنظیمات {alerts[type][0]}</summary>
            <Fields
              schema={ruleFields(type)}
              values={rule}
              patch={(p) => s.edit({ rules: { ...c.rules, [type]: { ...rule, ...p } } })}
            />
          </details>
        </>
      )}
      {o.qr != null && <Artwork config={c} patch={patch} />}
      <Fields schema={specific} values={o} patch={patch} />
      {o.count != null && (
        <div className="ws-pair">
          <button className="ws-button" onClick={() => step(1)}>
            افزایش
          </button>
          <button className="ws-button" onClick={() => step(-1)}>
            کاهش
          </button>
        </div>
      )}
      {o.draw != null && (
        <button className="ws-button" onClick={() => patch({ draw: Math.floor(Math.random() * 1e9) })}>
          قرعهٔ تازه
        </button>
      )}
      {o.timer === 'افطار و سحر' && o.method !== 'دستی' && (
        <small>
          اوقات تقریبی با مختصات مرکز شهر محاسبه می‌شوند. برای کاربرد شرعی با تقویم محلی تطبیق دهید.
        </small>
      )}
      {o.timer === 'کارها' &&
        o.list.split('\n').map(
          (line, i) =>
            line.trim() && (
              <button
                key={i}
                className="ws-button"
                aria-pressed={line.startsWith('✓ ')}
                onClick={() =>
                  patch({
                    list: o.list
                      .split('\n')
                      .map((v, j) => (j !== i ? v : v.startsWith('✓ ') ? v.slice(2) : '✓ ' + v))
                      .join('\n'),
                  })
                }
              >
                {line}
              </button>
            ),
        )}
      {k === 'W11' && (
        <button className="ws-button" onClick={() => patch({ start: o.start ? 0 : Date.now() })}>
          {o.start ? 'بازنشانی' : 'شروع شمارش'}
        </button>
      )}
      {specific.trigger && o.trigger === 'دستی' && (
        <div className="ws-pair">
          <button
            className="ws-button"
            onClick={() =>
              patch(
                o.start
                  ? { elapsed: o.elapsed + Math.max(0, Math.floor((Date.now() - o.start) / 1000)), start: 0 }
                  : { start: Date.now() },
              )
            }
          >
            {o.start ? 'مکث زمان‌سنج' : o.elapsed ? 'ادامهٔ زمان‌سنج' : 'شروع زمان‌سنج'}
          </button>
          <button className="ws-button" onClick={() => patch({ start: 0, elapsed: 0 })}>
            بازنشانی زمان
          </button>
        </div>
      )}
      {k === 'W30' && <Dictation onText={(caption) => patch({ caption })} />}
      {o.pixels != null && (
        <>
          <div className="ws-pixels" dir="ltr">
            {Array.from({ length: 256 }, (_, i) => (
              <button
                key={i}
                aria-label={'خانه ' + i}
                aria-pressed={o.pixels[i] === '1'}
                onClick={() => {
                  const p = o.pixels.padEnd(256, '0').split('');
                  p[i] = p[i] === '1' ? '0' : '1';
                  patch({ pixels: p.join('') });
                }}
              />
            ))}
          </div>
          <button className="ws-link" onClick={() => patch({ pixels: '' })}>
            پاک کردن بوم
          </button>
        </>
      )}
      {o.game === 'دوز' && <Board board={o.board} play={(board) => patch({ board })} />}
      {k === 'W40' && (
        <>
          <small>الگوساز محلی برای شمارنده، پیام و ساعت. متن به سرویس بیرونی فرستاده نمی‌شود.</small>
          <button
            className="ws-button"
            onClick={() => {
              const counter = /سکه|شمار/.test(o.prompt),
                clock = /ساعت/.test(o.prompt);
              const title = counter ? 'شمارندهٔ سکه' : clock ? 'ساعت پخش' : o.prompt.slice(0, 64);
              const customJs = counter
                ? 'const show=()=>Patogh.render.text("🪙 "+(' +
                  Number(o.count) +
                  '+Patogh.counter.get("coins")).toLocaleString("fa-IR"));show();Patogh.on("event",()=>{Patogh.counter.increment("coins");show()});'
                : clock
                  ? 'Patogh.render.tick(()=>Patogh.render.text(new Date().toLocaleTimeString("fa-IR",{timeZone:"Asia/Tehran"})))'
                  : 'Patogh.render.text(Patogh.settings.get().subtitle)';
              s.edit({ title, subtitle: o.prompt.slice(64), animIn: 'scale', customJs });
            }}
          >
            ساخت و بازبینی در محیط جدا
          </button>
        </>
      )}
      {k === 'W04' && (
        <small>
          فقط صدای فارسی نصب‌شده روی دستگاه پخش به کار می‌رود. در نبود صدا، پیام به صورت متنی نمایش داده
          می‌شود.
        </small>
      )}
      {k === 'W32' && <p>کد و سبک سفارشی را در زبانهٔ رفتار وارد کنید.</p>}
      {k === 'W38' && <ChatBox blocked={s.demo} />}
      {k === 'W45' && <Profiles blocked={s.demo || s.dirty} />}
      {k === 'W44' && <Health blocked={s.demo} />}
      {k === 'W44' && (
        <p>
          {s.offline
            ? 'دسترسی به سرور قطع است'
            : s.status?.connected
              ? 'منبع متصل است'
              : 'لینک را در منبع مرورگر باز کنید'}{' '}
          · {s.status?.queue?.stale ? 'صف را بررسی کنید' : 'رویداد منقضی ندارید'}
        </p>
      )}
      {k === 'W45' && (
        <p>
          تم حساب برای ویجت‌های دارای تم پیش‌فرض اعمال می‌شود. از بخش انتقال تنظیمات در زبانهٔ دادهٔ هر ویجت،
          فایل آن را بگیرید و در همان ویجت روی پروفایل مقصد وارد کنید.
        </p>
      )}
      <details open={k === 'W42'}>
        <summary>صدا و پالایش پیام</summary>
        <Fields schema={{ sound, volume, filter }} values={o} patch={patch} />
        <button className="ws-button" disabled={o.sound === 'خاموش'} onClick={() => chime(o.sound, o.volume)}>
          <Play />
          پیش‌شنیدن
        </button>
      </details>
    </>
  );
}
function Board({ board, play }) {
  const move = (i: number) => play(turn(board, i));
  return (
    <>
      <div className="ws-board">
        {[...board].map((v, i) => (
          <button key={i} className="ws-button" disabled={v !== '-' || win(board)} onClick={() => move(i)}>
            {v === '-' ? '·' : v}
          </button>
        ))}
      </div>
      <button className="ws-link" onClick={() => play('---------')}>
        {win(board) ? 'بازی تمام شد · ' : ''}شروع دوباره
      </button>
    </>
  );
}
