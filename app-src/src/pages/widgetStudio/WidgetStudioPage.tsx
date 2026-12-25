import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  CircleHelp,
  Copy,
  Eye,
  FlaskConical,
  History,
  Image,
  Link2,
  Maximize2,
  Monitor,
  Palette,
  Pause,
  Play,
  Radio,
  Redo2,
  RefreshCw,
  RotateCcw,
  Save,
  Settings2,
  SkipForward,
  SlidersHorizontal,
  Trash2,
  Type,
  Undo2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { usePatogh } from '../../context/PatoghContext';
import {
  ENTER_ANIMS,
  EXIT_ANIMS,
  IDLE_ANIMS,
  SOUND_DEFS,
  SOUND_PACKS,
  digits,
  formatDateTime,
  playSound,
  registry,
  type Config,
} from './registry';
import { useStudio } from './useStudio';
import { Gallery, Special, Transfer } from './Catalog';
import { AppearancePanel } from './AppearancePanel';
import { Scene } from './Scene';
import './studio.css';
import { QuickSetup, packDraft } from './QuickSetup';
import type { ScenePack } from './scenePacks';
import { AmberButton, GlassButton, SegmentedTabs, StatusBadge } from '../../components/ui/GlassPrimitives';

type Studio = ReturnType<typeof useStudio>;
const tabs = [
  ['ظاهر', Palette],
  ['داده', Type],
  ['رفتار', Settings2],
  ['تست', FlaskConical],
] as const;

function Toggle({
  label,
  value,
  onChange,
}: {
  label: string;
  value: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <button
      className="ws-toggle"
      type="button"
      role="switch"
      aria-checked={value}
      onClick={() => onChange(!value)}
    >
      {label}
      <i />
    </button>
  );
}
function Slider({
  label,
  value,
  min,
  max,
  set,
  numerals,
  step = 1,
}: {
  numerals: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  set: (v: number) => void;
}) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  return (
    <label className="ws-slider">
      {label}
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => set(+e.target.value)}
      />
      <input
        aria-label={'مقدار ' + label}
        type="text"
        inputMode="decimal"
        dir="ltr"
        value={digits(text, numerals)}
        onChange={(e) => {
          const raw = digits(e.target.value, 'en').replace('٫', '.');
          if (!/^-?\d*\.?\d*$/.test(raw)) return;
          setText(raw);
          if (raw && +raw >= min && +raw <= max && (step < 1 || Number.isInteger(+raw))) set(+raw);
        }}
        onBlur={() => setText(String(value))}
      />
    </label>
  );
}

function Controls({ studio: s, tab }: { studio: Studio; tab: number }) {
  const { draft: c, edit, status, widget } = s;
  const select = (label: string, key: keyof Config, options: Record<string, string>) => (
    <label>
      {label}
      <select value={String(c[key])} onChange={(e) => edit({ [key]: e.target.value })}>
        {Object.entries(options).map(([key, value]) => (
          <option value={key} key={key}>
            {value}
          </option>
        ))}
      </select>
    </label>
  );
  const toggle = (key: keyof Config, label: string) => (
    <Toggle value={!!c[key]} label={label} onChange={(value) => edit({ [key]: value })} />
  );
  const range = (key: keyof Config, label: string, min: number, max: number, step = 1) => (
    <Slider
      numerals={c.numerals}
      label={label}
      value={Number(c[key])}
      min={min}
      max={max}
      step={step}
      set={(value) => edit({ [key]: value })}
    />
  );
  const q = status?.queue;
  const anim = c.animation || { enter: c.animIn || 'fade', exit: c.animOut || 'fade', idle: 'none', speed: c.animSpeed || 1 };
  const soundCfg = c.sound || { pack: 'patogh', enabled: true, volume: 0.6 };
  if (tab === 0)
    return (
      <>
        {widget.id === 'scene' ? <Scene studio={s} /> : widget.id !== 'W00' && <Special studio={s} />}
        <AppearancePanel studio={s} />
        <details className="ws-acc">
          <summary>تنظیمات سریع ظاهر</summary>
          <div className="ws-acc-body">
            <div className="ws-pair">
              {select('سبک نمایش', 'style', {
                clean: 'تمیز',
                glass: 'شیشه‌ای',
                bare: 'بدون پس‌زمینه',
                block: 'بلوکی',
                pill: 'قرصی',
              })}
              {select('حالت رنگ', 'mode', { dark: 'تیره', light: 'روشن' })}
            </div>
            {range('textSize', 'اندازهٔ متن', 12, 72)}
            {range('radius', 'گردی گوشه‌ها', 0, 48)}
            {range('padding', 'فاصلهٔ داخلی', 0, 48)}
            {range('bgOpacity', 'کدری زمینه', 0, 1, 0.01)}
            {select('سایه', 'shadow', { soft: 'ملایم', strong: 'پررنگ', none: 'بدون سایه' })}
          </div>
        </details>
      </>
    );
  if (tab === 1)
    return (
      <>
        <label>
          عنوان پیام
          <input maxLength={64} value={c.title} onChange={(e) => edit({ title: e.target.value })} />
        </label>
        <label>
          زیرنویس
          <input maxLength={100} value={c.subtitle} onChange={(e) => edit({ subtitle: e.target.value })} />
        </label>
        <Transfer studio={s} />
        {select('اعداد', 'numerals', { fa: 'فارسی', en: 'لاتین' })}
        <label>
          منطقهٔ زمانی
          <select dir="ltr" value={c.timeZone} onChange={(e) => edit({ timeZone: e.target.value })}>
            {[...new Set([c.timeZone, 'Asia/Tehran', 'UTC', ...(Intl.supportedValuesOf?.('timeZone') ?? [])])].map(
              (zone) => (
                <option key={zone}>{zone}</option>
              ),
            )}
          </select>
        </label>
        {toggle('showEmptyState', 'نمایش پیام در حالت خالی')}
        {toggle('autoHideWhenEmpty', 'پنهان کردن در حالت خالی')}
      </>
    );
  if (tab === 2)
    return (
      <>
        {toggle('lightMode', 'حالت سبک')}
        {select('کاهش حرکت', 'reducedMotion', { auto: 'مطابق تنظیم دستگاه', on: 'روشن', off: 'خاموش' })}
        <div className="ws-pair">
          <label>
            انیمیشن ورود ({digits(ENTER_ANIMS.length, c.numerals)})
            <select
              value={anim.enter}
              onChange={(e) =>
                edit({ animIn: e.target.value, animation: { ...anim, enter: e.target.value } })
              }
            >
              {ENTER_ANIMS.map((a) => (
                <option key={a.id} value={a.id}>{a.nameFa}</option>
              ))}
            </select>
          </label>
          <label>
            انیمیشن خروج ({digits(EXIT_ANIMS.length, c.numerals)})
            <select
              value={anim.exit}
              onChange={(e) =>
                edit({ animOut: e.target.value, animation: { ...anim, exit: e.target.value } })
              }
            >
              {EXIT_ANIMS.map((a) => (
                <option key={a.id} value={a.id}>{a.nameFa}</option>
              ))}
            </select>
          </label>
        </div>
        <label>
          انیمیشن در حالت انتظار (Idle)
          <select
            value={anim.idle}
            onChange={(e) => edit({ animation: { ...anim, idle: e.target.value } })}
          >
            {IDLE_ANIMS.map((a) => (
              <option key={a.id} value={a.id}>{a.nameFa}</option>
            ))}
          </select>
        </label>
        <Slider
          numerals={c.numerals}
          label="سرعت حرکت"
          value={Number(anim.speed || 1)}
          min={0.5}
          max={2.5}
          step={0.1}
          set={(v) => edit({ animSpeed: v, animation: { ...anim, speed: v } })}
        />
        <details className="ws-acc">
          <summary>پک صدای تم و پیش‌شنیدن</summary>
          <div className="ws-acc-body">
            <label>
              پک صدا
              <select
                value={soundCfg.pack}
                onChange={(e) => edit({ sound: { ...soundCfg, pack: e.target.value } })}
              >
                {Object.entries(SOUND_PACKS).map(([id, pack]: [string, any]) => (
                  <option key={id} value={id}>{pack.nameFa}</option>
                ))}
              </select>
            </label>
            <div className="ws-chip-row">
              {SOUND_DEFS.map((sd) => (
                <button
                  key={sd.id}
                  type="button"
                  className="ws-chip"
                  aria-pressed={(soundCfg as any).cue === sd.id}
                  title={sd.feeling}
                  onClick={() => {
                    playSound(sd.id, soundCfg.volume ?? 0.6);
                    edit({sound:{...soundCfg, pack:soundCfg.pack, cue:sd.id} as Config['sound']});
                  }}
                >
                  <Volume2 size={12} /> {sd.nameFa}
                </button>
              ))}
            </div>
          </div>
        </details>
        <details className="ws-acc">
          <summary>اندازه و جایگاه</summary>
          <div className="ws-acc-body">
            <button
              className="ws-link"
              onClick={() => edit({ width: widget.portrait[0], height: widget.portrait[1] })}
            >
              اندازهٔ عمودی
            </button>
            {range('width', 'عرض', 150, 3840)}
            {range('height', 'ارتفاع', 100, 3840)}
            {select('جایگاه', 'anchor', {
              center: 'وسط',
              top: 'بالا',
              bottom: 'پایین',
              left: 'چپ',
              right: 'راست',
            })}
            {range('offsetX', 'افقی', -1920, 1920)}
            {range('offsetY', 'عمودی', -1920, 1920)}
          </div>
        </details>
        <details className="ws-acc">
          <summary>کد سفارشی و راهنمای متغیرها</summary>
          <div className="ws-acc-body">
            <p>
              کد CSS فقط داخل <bdi dir="ltr">.w-root</bdi> اعمال می‌شود و از سایر بخش‌ها جداست.
            </p>
            <div className="ws-css-vars" dir="ltr">
              --w-text · --w-accent · --w-secondary · --w-tertiary · --w-glow · --w-bg-final · --w-frame-color · --w-texture-opacity · --w-radius · --w-clip
            </div>
            <label>
              کلاس سفارشی (customClass)
              <input
                dir="ltr"
                value={c.customClass || ''}
                onChange={(e) => edit({ customClass: e.target.value })}
                placeholder="my-overlay"
              />
            </label>
            <label>
              سبک سفارشی (CSS)
              <textarea
                dir="ltr"
                maxLength={4000}
                value={c.customCss}
                onChange={(e) => edit({ customCss: e.target.value })}
                placeholder=".w-title { letter-spacing: 0.02em; }"
              />
            </label>
            <label>
              کد جاوااسکریپت
              <textarea
                dir="ltr"
                maxLength={8000}
                value={c.customJs}
                onChange={(e) => edit({ customJs: e.target.value })}
              />
            </label>
          </div>
        </details>
      </>
    );
  return (
    <>
      <p>
        تست روی استریم با نشان <bdi>TEST</bdi> سه ثانیه نمایش داده می‌شود و در آمار کانال نمی‌آید.
      </p>
      <button className="ws-button ws-test" disabled={s.demo || s.dirty || s.busy || !s.document?.config.enabled} onClick={s.test}>
        <Radio />
        تست روی استریم
      </button>
      {status?.waiting?.map((item) => (
        <section key={item.seq}>
          <b>در انتظار بررسی</b>
          <p dir="auto">
            {item.name} · {item.message}
          </p>
          <div className="ws-pair">
            <button className="ws-button" onClick={() => s.review(item.seq, true)}>
              پخش شود
            </button>
            <button className="ws-button" onClick={() => s.review(item.seq, false)}>
              رد پیام
            </button>
          </div>
        </section>
      ))}
      {q && (
        <>
          <div className="ws-line">
            <b>صف رویدادها</b>
            <span>
              {digits(q.pending, c.numerals)} در انتظار{q.playing ? ' · در حال پخش' : ''}
            </span>
          </div>
          {!!q.stale && <p>{digits(q.stale, c.numerals)} رویداد منقضی رد شد.</p>}
          <div className="ws-pair">
            <button className="ws-button" onClick={() => s.control(q.paused ? 'resume' : 'pause')}>
              {q.paused ? <Play /> : <Pause />}
              {q.paused ? 'ادامه' : 'مکث'}
            </button>
            <button className="ws-button" onClick={() => s.control('skip')}>
              <SkipForward />
              رد کردن
            </button>
            <button className="ws-button" onClick={() => s.control('replay')}>
              <RotateCcw />
              پخش دوباره
            </button>
            <button className="ws-button" onClick={() => s.control(q.muted ? 'unmute' : 'mute')}>
              {q.muted ? <VolumeX /> : <Volume2 />}
              {q.muted ? 'وصل صدا' : 'قطع صدا'}
            </button>
          </div>
          <button
            className="pb-btn-danger"
            onClick={() => {
              if (confirm('همهٔ رویدادهای منتظر از صف پاک شوند؟')) s.control('clear');
            }}
          >
            پاک کردن صف
          </button>
        </>
      )}
    </>
  );
}

function Preview({ studio: s }: { studio: Studio }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [background, setBackground] = useState(0);
  const [full, setFull] = useState(false);
  const send = (test = false) =>
    frame.current?.contentWindow?.postMessage(
      {
        kind: s.widget.id,
        config: s.draft,
        total: s.status?.total,
        actualGoal: !test && s.widget.id.startsWith('W05'),
        test,
        inherited: s.document?.inherited,
        eventType: s.eventType,
      },
      location.origin,
    );
  useEffect(() => {
    send();
  }, [s.draft, s.eventType, s.status?.total]);
  useEffect(() => {
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFull(false);
    };
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  }, []);
  return (
    <section className={'ws-preview ws-panel glass-card' + (full ? ' ws-full' : '')}>
      <div className="pb-card-head">
        <h3>
          <Eye />
          پیش‌نمایش زنده
        </h3>
        <div className="ws-actions">
          <button
            className="pb-icon-btn"
            title="تغییر پس‌زمینه"
            aria-label="تغییر پس‌زمینه"
            onClick={() => setBackground((background + 1) % 3)}
          >
            <Image />
          </button>
          <button
            className="pb-icon-btn"
            title="تمام‌صفحه"
            aria-label={full ? 'خروج از تمام‌صفحه' : 'تمام‌صفحه'}
            onClick={() => setFull(!full)}
          >
            {full ? <X /> : <Maximize2 />}
          </button>
        </div>
      </div>
      <div className={'ws-stage ws-bg-' + background}>
        <iframe title="پیش‌نمایش ویجت" src="/widget-engine/?sandbox=demo" ref={frame} onLoad={() => send()} />
        {!s.draft.enabled && <span>ویجت خاموش است</span>}
        <button className="ws-preview-test" onClick={() => send(true)} disabled={!s.draft.enabled}>
          <Play />
          تست در پیش‌نمایش
        </button>
      </div>
    </section>
  );
}

function Dialog({ title, close, children }: { title: string; close: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current.showModal();
  }, []);
  return (
    <dialog className="ws-panel glass-card" ref={ref} onCancel={close}>
      <div className="pb-card-head">
        <h3>{title}</h3>
        <button className="pb-icon-btn" aria-label="بستن" onClick={close}>
          <X />
        </button>
      </div>
      {children}
    </dialog>
  );
}

export default function WidgetStudioPage() {
  const initial = () => {
    const hash = location.hash.split('?')[1];
    const id = new URLSearchParams(hash).get('source');
    return registry.has(id) ? id : 'W00';
  };
  const [kind, choose] = useState(initial);
  const [pending, setPending] = useState<ScenePack>();
  const {session} = usePatogh();
  function select(id: string, pack?:ScenePack) {
    setPending(pack);
    const u = new URL(location.href);
    u.hash = '/widgets?source=' + id;
    history.replaceState(history.state, '', u);
    choose(id);
  }
  return <Editor key={session.channel+':'+kind} kind={kind} select={select} pending={pending} clear={()=>setPending(undefined)} />;
}
function Editor({kind, select, pending, clear}: {kind:string; select:(id:string,pack?:ScenePack)=>void; pending?:ScenePack; clear:()=>void}) {
  const s = useStudio(kind),
    { widget, defaults } = s,
    { showToast } = usePatogh();
  const [tab, setTab] = useState(['W00','W01','W05','W09','W17a'].includes(kind) ? -1 : 0);
  const applied=useRef(false);
  useEffect(()=>{
    if(!pending || applied.current || (!s.demo&&!s.document) || s.document?.deletedAt) return;
    applied.current=true;
    if(!s.conflict && (!(s.dirty || s.draft.layers?.length) ||
      confirm('پک را به جای چیدمان فعلی در پیش‌نمایش باز کنیم؟ تا پیش از ذخیره، پخش تغییری نمی‌کند.'))) {
      s.edit(packDraft(pending));
    }
    clear();
  },[pending,s.document,s.demo]);
  const [dialog, setDialog] = useState('');
  const close = () => setDialog('');
  const c = s.draft,
    state = s.status;
  const num = (value: number) => digits(value, c.numerals);
  const date = (at: number) => formatDateTime(at, c.numerals, c.timeZone);
  const dimensions = (config: Config) => config.width + ' × ' + config.height;
  const active = s.document?.config || defaults;
  const connection = s.offline
    ? 'ارتباط با سرور قطع است'
    : state?.connected
      ? 'متصل'
      : state?.lastSeen
        ? 'قطع'
        : 'در انتظار اتصال';
  const actionBlocked = !s.dirty || s.busy || !!s.conflict || s.demo;
  const title = (
    <div className="pb-toolbar ws-heading">
      <div className="pb-section-head">
        <h2>{widget.title}</h2>
        <span>{s.demo ? 'نسخهٔ نمایشی' : 'تنظیم، پیش‌نمایش و نصب در نرم‌افزار پخش'}</span>
      </div>
      <div className="ws-actions">
        <GlassButton onClick={() => setDialog('help')}>
          <CircleHelp />
          راهنمای نصب
        </GlassButton>
        <GlassButton
          disabled={s.demo}
          onClick={async () => {
            if (await s.history()) setDialog('history');
          }}
        >
          <History />
          نسخه‌ها
        </GlassButton>
      </div>
    </div>
  );

  if (!s.demo && !s.document)
    return (
      <div className="widget-studio ws-panel glass-card" role="status">
        {s.loadingError || 'در حال دریافت ویجت…'}
        {s.loadingError && (
          <button className="ws-button" onClick={s.reload}>
            تلاش مجدد
          </button>
        )}
      </div>
    );
  if (s.document?.deletedAt)
    return (
      <div className="widget-studio space-y-5">
        <Gallery studio={s} select={select} />
        <section className="ws-panel glass-card">
          <div className="pb-section-head">
            <h2>{widget.title} حذف شده است.</h2>
          </div>
          <p className="pb-intro">تا ۳۰ روز فرصت دارید تنظیمات و لینک قبلی را بازیابی کنید.</p>
          <AmberButton onClick={s.toggleDelete}>بازیابی ویجت</AmberButton>
        </section>
      </div>
    );
  return (
    <div dir="rtl" className="widget-studio space-y-5">
      <Gallery studio={s} select={select} />
      <ol className="ws-journey" aria-live="polite" aria-label="مراحل راه‌اندازی ویجت">
        <li><i>۱</i>{widget.title}</li>
        <li data-current={s.dirty||s.demo}><i>۲</i>{s.demo?'تمرین در نسخهٔ نمایشی':s.dirty?'پیش‌نمایش و ذخیره':'بررسی ظاهر'}</li>
        <li data-current={!s.dirty&&!s.demo}><i>۳</i>{state?.connected?'متصل به پخش':'نصب در نرم‌افزار پخش'}</li>
      </ol>
      {title}
      <div className="ws-layout">
        <Preview studio={s} />
        <section className="ws-settings ws-panel glass-card">
          <div className="pb-card-head">
            <h3><SlidersHorizontal/> {tab===-1?'ساخت سریع':'تنظیمات ویجت'}</h3>
            <div className="ws-actions">
              <button className="pb-icon-btn" title="واگرد" aria-label="واگرد" disabled={!s.canUndo} onClick={() => s.undo()}>
                <Undo2 />
              </button>
              <button
                className="pb-icon-btn"
                title="انجام دوباره"
                aria-label="انجام دوباره"
                disabled={!s.canRedo}
                onClick={() => s.undo(true)}
              >
                <Redo2 />
              </button>
            </div>
          </div>
          <SegmentedTabs
            ariaLabel="تنظیمات ویجت"
            layoutId="widget-studio-mode"
            className="ws-mode-tabs"
            value={String(tab)}
            onChange={(id) => setTab(Number(id))}
            items={[
              ...(kind !== 'scene' ? [{ id: '-1', label: 'ساده' }] : []),
              ...tabs.map(([name, Icon], i) => ({ id: String(i), label: name, icon: Icon })),
            ]}
          />
          <fieldset disabled={s.busy} className="ws-fields">
            {tab===-1?<QuickSetup studio={s} advanced={()=>setTab(0)}/>:<Controls studio={s} tab={tab} />}
          </fieldset>
          <div className="ws-bottom">
            <Toggle
              label="فعال بودن ویجت"
              value={c.enabled}
              onChange={(enabled) => {
                if (!s.busy) s.edit({ enabled });
              }}
            />
            {s.conflict ? (
              <div role="alert">
                <p>تنظیمات در دستگاه دیگری تغییر کرده‌اند.</p>
                <button className="ws-link" onClick={s.discard}>
                  نمایش نسخهٔ سرور
                </button>
                <button className="ws-link" onClick={s.rebase}>
                  نگه داشتن تغییر من
                </button>
              </div>
            ) : s.saveError ? (
              <div role="alert">
                <p>{s.saveError}</p>
                <button className="ws-link" disabled={s.deferred} onClick={s.defer}>
                  {s.deferred ? 'در انتظار اتصال' : 'نگه‌داشتن تغییر تا وصل شدن'}
                </button>
              </div>
            ) : s.dirty && !s.demo ? (
              <p>تغییرات ذخیره‌نشده</p>
            ) : null}
            <div className="ws-actions">
              <AmberButton className="flex-1" disabled={actionBlocked} onClick={s.save}>
                <Save />
                {s.busy ? 'در حال بررسی…' : s.saveError ? 'تلاش مجدد' : 'ذخیرهٔ تغییرات'}
              </AmberButton>
              <button
                className="pb-icon-btn ws-reset"
                title="بازگشت به پیش‌فرض"
                aria-label="بازگشت به پیش‌فرض"
                disabled={s.busy}
                onClick={() => s.edit(defaults)}
              >
                <RotateCcw />
              </button>
            </div>
          </div>
        </section>
        <section className="ws-source ws-panel glass-card">
          <div className="pb-card-head">
            <h3>
              <Link2 />
              لینک ویجت
            </h3>
            <StatusBadge tone={s.offline ? 'danger' : state?.connected && !s.demo ? 'success' : 'muted'}>
              {s.demo ? 'نمایشی' : connection}
            </StatusBadge>
          </div>
          <div className="ws-line">
            <button
              className="ws-link"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(dimensions(active));
                  showToast('ابعاد کپی شد.', 'success');
                } catch {
                  showToast('کپی نشد. ابعاد را دستی وارد کنید.', 'error');
                }
              }}
            >
              <Monitor />
              ابعاد پیشنهادی <bdi dir="ltr">{digits(dimensions(active), c.numerals)}</bdi>
              <Copy />
            </button>
            <button className="ws-link" disabled={s.demo} onClick={() => setDialog('rotate')}>
              <RefreshCw />
              چرخش لینک
            </button>
          </div>
          <div className="ws-actions">
            <AmberButton className="flex-1" disabled={s.demo || s.dirty || s.busy || !!s.conflict} onClick={() => s.copy()}>
              <Copy />
              کپی لینک خصوصی
            </AmberButton>
            <GlassButton className="flex-1" disabled={s.demo || s.dirty || s.busy || !active.enabled} onClick={s.test}>
              <Radio />
              تست روی استریم
            </GlassButton>
          </div>
          <p>{s.demo?'در نسخهٔ نمایشی می‌تونی ظاهر رو امتحان کنی. لینک خصوصی بعد از ورود ساخته می‌شه.':
            s.dirty?'اول تغییرات را ذخیره کن تا خروجی با پیش‌نمایش یکی باشد.':
            'در OBS از بخش Sources روی + بزن، Browser را انتخاب کن و لینک را در URL بگذار. لینک را فقط در نرم‌افزار پخش استفاده کن.'}</p>
          {s.document?.hasLink && !s.document.copyable && (
            <p>کپی دوباره در این سرور ممکن نیست. لینک را در منبع مرورگر نگه دارید.</p>
          )}
          {state?.lastSeen && (
            <p>
              آخرین اتصال <bdi dir="ltr">{date(state.lastSeen)}</bdi>
            </p>
          )}
          {state?.stream.live === false && <p>استریم آفلاین است.</p>}
        </section>
      </div>
      {dialog === 'help' && (
        <Dialog title="راهنمای نصب" close={close}>
          <p>لینک خصوصی را کپی کنید و فقط در نرم‌افزار استریم قرار دهید.</p>
          <h4>نصب در OBS</h4>
          <p>
            در بخش منابع، روی + بزنید، Browser را انتخاب کنید و لینک را در URL بگذارید. گزینهٔ توقف منبع وقتی
            دیده نمی‌شود را فعال کنید.
          </p>
          <h4>نصب در Meld Studio</h4>
          <p>یک لایهٔ Browser اضافه کنید و لینک را در کادر نشانی بگذارید.</p>
          <p>
            عرض را {num(active.width)} و ارتفاع را {num(active.height)} بگذارید. مقیاس را با تبدیل منبع تغییر
            دهید تا نوشته‌ها تار نشوند.
          </p>
          <p>
            «تست روی استریم» را بزنید. اگر پیام را ندیدید، فعال بودن ویجت، اتصال و تازه بودن لینک را بررسی
            کنید. برای پخش صدا، صدای مرورگر را در میکسر فعال کنید.
          </p>
          <details>
            <summary>زمینه سیاه است یا تصویر بریده می‌شود</summary>
            <p>
              ویجت را به عنوان منبع مرورگر روی یک تصویر رنگی آزمایش کنید. ابعاد منبع را با عددهای بالا یکسان
              کنید. برای متن شناور سبک بدون پس‌زمینه را انتخاب کنید و کدهای سفارشی پس‌زمینهٔ منبع را بررسی
              کنید.
            </p>
          </details>
          <details>
            <summary>منبع ساکت است</summary>
            <p>
              در تنظیمات ویجت یک صدا انتخاب و پیش‌شنیدن را امتحان کنید. در صف آلرت و میکسر پخش، صدا را وصل و
              خروجی پایش را بررسی کنید. برای خواندن متن، دستگاه پخش باید صدای فارسی محلی داشته باشد.
            </p>
          </details>
          <details>
            <summary>لینک باطل شده است</summary>
            <p>
              از همین صفحه لینک خصوصی فعلی را کپی کنید و نشانی منبع را به طور کامل جایگزین کنید. لینک را به چت
              یا پشتیبانی نفرستید. چرخش دوباره، لینک تازه را نیز باطل می‌کند.
            </p>
          </details>
        </Dialog>
      )}
      {['rotate', 'confirm'].includes(dialog) && (
        <Dialog title="چرخش لینک خصوصی" close={close}>
          <p>لینک قبلی بلافاصله باطل می‌شود. باید نشانی را در همهٔ منابع OBS و Meld جایگزین کنید.</p>
          <div className="ws-actions">
            <button
              className="pb-btn-danger"
              onClick={() => {
                if (dialog === 'rotate') return setDialog('confirm');
                close();
                void s.copy(true);
              }}
            >
              {dialog === 'rotate' ? 'ادامه' : 'تأیید و کپی لینک تازه'}
            </button>
            <GlassButton onClick={close}>لغو</GlassButton>
          </div>
        </Dialog>
      )}
      {s.manualLink && (
        <Dialog title="لینک را دستی کپی کنید" close={s.hideLink}>
          <input className="glass-input" dir="ltr" readOnly value={s.manualLink} onFocus={(e) => e.target.select()} />
          <p>این لینک خصوصی است. در پخش زنده نشانش ندهید.</p>
        </Dialog>
      )}
      {dialog === 'history' && (
        <Dialog title="نسخه‌های قبلی" close={close}>
          {!s.versions.length && <p>هنوز نسخهٔ قبلی ندارید.</p>}
          {s.versions.map((v) => (
            <div className="ws-line" key={v.revision}>
              <span>
                نسخهٔ {num(v.revision)} · <bdi dir="ltr">{date(v.at)}</bdi>
              </span>
              <button
                className="ws-link"
                onClick={() => {
                  s.edit(v.config);
                  close();
                }}
              >
                بازگردانی به ویرایشگر
              </button>
            </div>
          ))}
          <button className="pb-btn-danger" onClick={() => setDialog('delete')}>
            <Trash2 />
            حذف ویجت
          </button>
        </Dialog>
      )}
      {dialog === 'delete' && (
        <Dialog title="ویجت حذف شود؟" close={close}>
          <p>پخش متوقف می‌شود. تا ۳۰ روز امکان بازگردانی دارید.</p>
          <div className="ws-actions">
            <button
              className="pb-btn-danger"
              onClick={() => {
                close();
                void s.toggleDelete();
              }}
            >
              حذف ویجت
            </button>
            <GlassButton onClick={close}>لغو</GlassButton>
          </div>
        </Dialog>
      )}
    </div>
  );
}
