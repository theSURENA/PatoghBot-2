import { quickOptionKeys } from './controlPolicy';
import { SeasonDates, SoundLibrary, Screens } from './Library';
import { goal, resetGoal, restoreGoal } from '../../../../public/widget-engine/goals.mjs';
import { Draw } from './Draw';
import {
  frameFields,
  variantFields,
  suggestedVariants,
  initialFields,
} from '../../../../public/widget-engine/catalog.mjs';
import { Profiles, Health, ChatBox } from './Tools';
import { turn, winner as win } from '../../../../public/widget-engine/interactions.mjs';
import { requestApi } from '../../api/client';
import React, { useState, useRef, useEffect } from 'react';
import { Play, Download, Upload } from 'lucide-react';
import {
  SCHEMA_VERSION,
  registry,
  alerts,
  ruleFields,
  options,
  chime,
  settings,
  validateConfig,
  digits,
  type Config,
} from './registry';
import type { useStudio } from './useStudio';
type Studio = ReturnType<typeof useStudio>;
export { Gallery } from './Gallery';
function UploadFile({ audio, chosen, update, imageOnly=false }) {
  const [message, setMessage] = useState(''),
    [uploading, setUploading] = useState(false);
  async function upload(f: File) {
    if (!f) return;
    if(imageOnly && !/^image\/(png|jpeg|webp|gif)$/.test(f.type))return setMessage('یک تصویر PNG، JPG، WebP یا GIF انتخاب کنید.');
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
        {imageOnly?'تصویر شخصی تا ۲ مگابایت':audio ? 'صدای شخصی تا ۲ مگابایت' : 'تصویر تا ۲ یا ویدئو تا ۸ مگابایت'}
        <input
          disabled={uploading}
          type="file"
          accept={
            audio
              ? 'audio/mpeg,audio/ogg,audio/wav'
              : imageOnly?'image/png,image/jpeg,image/gif,image/webp':'image/png,image/jpeg,image/gif,image/webp,video/mp4,video/webm'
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
import { instruments } from '../../../../public/widget-gaming/instruments.mjs';
export function InstrumentControls({studio:s}:{studio:Studio}){
  const c=s.draft, id=s.widget.id;
  const modes=instruments[id.slice(0,3)];
  const art=modes||['W00','W01','W02','W09','W10','W38'].includes(id);
  if(!art || ['W17g','W17e'].includes(id))return null;
  const patch=(changes:any)=>s.edit({layout:{...c.layout,...changes}});
  return <section className="ws-instrument">
    {modes&&<label>فرم نمایش
      <select value={c.layout.instrument||''} onChange={e=>patch({instrument:e.target.value})}>
        <option value="">هماهنگ با تم</option>
        {Object.entries(modes).map(([v,n])=><option key={v} value={v}>{String(n)}</option>)}
      </select>
    </label>}
    {id==='W18'&&<small>هر جمله را در یک سطر بنویس. برای پخش تصویر به‌تنهایی فهرست را خالی کن.</small>}
    <details open={id==='W18'||undefined}><summary>تصویر و نشان دلخواه</summary>
      <UploadFile audio={false} imageOnly chosen={c.layout.artwork!=='none'&&c.layout.artwork} update={artwork=>patch({artwork})}/>
      {!c.layout.artwork&&<button type="button" className="ws-link" onClick={()=>patch({artwork:'none'})}>بدون نشان</button>}
      {c.layout.artwork==='none'&&<button type="button" className="ws-link" onClick={()=>patch({artwork:''})}>بازگشت به نشان تم</button>}
    </details>
  </section>;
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
            { schemaVersion: SCHEMA_VERSION, kind: s.widget.id, config: s.draft },
            (k, v) => (k === 'media' || k === 'audio' || k === 'artwork' ? '' : v),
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
      if (f.size > 120000) throw new Error('حجم فایل بیش از حد مجاز است.');
      const data = JSON.parse(await f.text());
      if (data.kind !== s.widget.id || !data.config) {
        throw new Error('فایل معتبر این ویجت را انتخاب کنید.');
      }
      const check = validateConfig(data.config);
      if (!check.ok) {
        throw new Error(check.errors.join(' '));
      }
      const merged = settings(data.kind, { ...s.draft, ...data.config }, true);
      if (!confirm('تنظیمات فایل و کد سفارشی احتمالی آن در پیش‌نمایش باز شود؟ فقط فایل مطمئن را وارد کنید.'))
        return;
      s.edit(merged);
      setError('');
    } catch (err: any) {
      setError(err?.message && /[آ-ی]/.test(err.message) ? err.message : 'فایل معتبر این ویجت را انتخاب کنید.');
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
  const Speech = typeof window === 'undefined' ? null : (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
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
function MotionFrames({ o, patch }) {
  const [at, select] = useState(50);
  const frame = o.frames.find((f) => f.at === at);
  const edit = (p) => {
    const next = {
      ...Object.fromEntries(Object.keys(frameFields).map((k) => [k, o[k]])),
      at,
      ...frame,
      ...p,
    };
    patch({ frames: [...o.frames.filter((f) => f.at !== at), next].sort((a, b) => a.at - b.at) });
  };
  const { at: time, ...fields } = frameFields;
  const jump = (n: number) => {
    select(n);
    if (o.previewOnSelect)
      document
        .querySelector<HTMLIFrameElement>('.ws-stage iframe')
        ?.contentWindow?.postMessage({ kind: 'W33', seek: n }, location.origin);
  };
  return (
    <section className="ws-fields">
      <h3>خط زمان</h3>
      <small>حرکت از حالت عادی شروع می‌شود. تنظیمات بالا نقطهٔ پایان را تعیین می‌کنند.</small>
      <label>
        زمان کی‌فریم · {digits(String(at))}٪
        <input type="range" dir="ltr" min={1} max={99} value={at} onChange={(e) => jump(+e.target.value)} />
      </label>
      <div className="pb-segmented" role="group" aria-label="قاب‌های خط زمان">
        {o.frames.map((f) => (
          <button type="button" key={f.at} aria-pressed={at === f.at} onClick={() => jump(f.at)}>
            {digits(String(f.at))}٪
          </button>
        ))}
      </div>
      {frame ? (
        <>
          <Fields schema={fields} values={frame} patch={edit} />
          <button className="ws-link" onClick={() => patch({ frames: o.frames.filter((f) => f.at !== at) })}>
            حذف کی‌فریم
          </button>
        </>
      ) : (
        <button className="ws-button" disabled={o.frames.length >= 20} onClick={() => edit({})}>
          افزودن کی‌فریم
        </button>
      )}
      <button
        className="ws-button"
        onClick={() =>
          document
            .querySelector<HTMLIFrameElement>('.ws-stage iframe')
            ?.contentWindow?.postMessage({ kind: 'W33', seek: 0 }, location.origin)
        }
      >
        اجرای حرکت از ابتدا
      </button>
    </section>
  );
}
function Conditions({ o, patch }) {
  const rows = o.variants;
  const change = (variants) => patch({ variants });
  return (
    <section className="ws-fields">
      <h3>بازه‌های آلرت</h3>
      <small>
        ترتیب از بالا به پایین است. فقط یک بازه پخش می‌شود. بازه‌های اختصاصی جایگزین آستانه‌های ساده می‌شوند.
      </small>
      {!rows.length ? (
        <button className="ws-button" onClick={() => change(suggestedVariants(o))}>
          ویرایش سه بازهٔ پیشنهادی
        </button>
      ) : (
        <>
          {rows.map((r, i) => (
            <details key={i}>
              <summary>
                {digits(String(i + 1))} · {digits(String(r.from))} تا{' '}
                {r.to < 0 ? 'بی‌نهایت' : digits(String(r.to))} · {r.effect}
              </summary>
              <Fields
                schema={variantFields}
                values={r}
                patch={(p) => change(rows.map((v, j) => (i === j ? { ...v, ...p } : v)))}
              />
              <div className="ws-pair">
                <button
                  className="ws-button"
                  disabled={!i}
                  onClick={() => {
                    const next = [...rows];
                    next.splice(i, 1);
                    next.splice(i - 1, 0, r);
                    change(next);
                  }}
                >
                  یک ردیف بالاتر
                </button>
                <button className="ws-link" onClick={() => change(rows.filter((_, j) => i !== j))}>
                  حذف بازه
                </button>
              </div>
            </details>
          ))}
          <button
            className="ws-button"
            disabled={rows.length >= 12}
            onClick={() => change([...rows, initialFields(variantFields)])}
          >
            بازهٔ تازه
          </button>
        </>
      )}
    </section>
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
  // Quick setup owns these fields; every config key has one editable home.
  for (const key of quickOptionKeys(k)) delete specific[key];
  // Legacy goal shape is a fallback; a selected model/instrument takes precedence.
  if (k.startsWith('W05') && (c.layout.instrument || c.layout.model || c.theme.startsWith('art-'))) delete specific.shape;
  for (const key of ['baseline', 'priorBaseline', 'priorCount', 'resetAt']) delete specific[key];
  if (k === 'W06') {
    const hidden =
      o.label === 'رویدادهای اخیر'
        ? ['medal', 'template', 'hideZero', 'period', 'speed']
        : ['event', 'order'];
    for (const key of hidden) delete specific[key];
  }
  delete specific.frames;
  delete specific.favorites;
  delete specific.variants;
  if (o.variants?.length)
    for (const key of ['threshold', 'premium', 'special', 'headline']) delete specific[key];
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
              schema={Object.fromEntries(Object.entries(ruleFields(type)).filter(([key])=>key!=='line1'))}
              values={rule}
              patch={(p) => s.edit({ rules: { ...c.rules, [type]: { ...rule, ...p } } })}
            />
          </details>
        </>
      )}
      {o.qr != null && <Artwork config={c} patch={patch} />}
      <Fields schema={specific} values={o} patch={patch} />
      {k === 'W37' && <SeasonDates o={o} patch={patch} />}
      {k === 'W42' && <SoundLibrary o={o} patch={patch} />}
      {['W11', 'W41'].includes(k) && <Screens o={o} patch={patch} />}
      {k === 'W33' && <MotionFrames o={o} patch={patch} />}
      {k === 'W02' && <Conditions o={o} patch={patch} />}
      {k.startsWith('W05') && (
        <>
          <strong>
            مقدار فعلی · {digits(String(goal(o, s.status?.total || 0).amount))} ·{' '}
            {digits(String(goal(o, s.status?.total || 0).pct))}٪
          </strong>
          <small>
            برای آغاز دور تازه، مبنای هدف تغییر می‌کند. پس از ذخیره، تا ۳۰ روز می‌توانید آخرین شروع دوباره را
            برگردانید.
          </small>
          <button
            className="ws-link"
            disabled={s.offline || s.busy}
            onClick={() => {
              if (confirm('مقدار هدف از صفر شروع شود؟') && confirm('مبنای جدید جای شروع قبلی را بگیرد؟'))
                patch(resetGoal(o, s.status?.total || 0));
            }}
          >
            شروع دوبارهٔ هدف
          </button>
          {restoreGoal(o) && (
            <button className="ws-button" onClick={() => patch(restoreGoal(o))}>
              برگرداندن مبنای قبلی
            </button>
          )}
        </>
      )}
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
      {k === 'W31' && <Draw studio={s} />}
      {o.pixels != null && (k !== 'W31' || o.pixels.includes('1')) && (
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
