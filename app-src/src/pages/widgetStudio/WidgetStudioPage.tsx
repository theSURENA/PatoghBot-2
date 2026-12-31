import { eventControls } from './controlPolicy';
import { DataSettingsPanel } from './DataSettingsPanel';
import { dataOwnsSpecial } from './dataPolicy';
import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  CircleHelp,
  Copy,
  FlaskConical,
  History,
  Link2,
  PanelsTopLeft,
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
  options,
  getTheme,
  digits,
  formatDateTime,
  playSound,
  registry,
  type Config,
} from './registry';
import { useStudio } from './useStudio';
import { Hub, hiddenWidgets, soonWidgets, applyLook, type SampleLook } from './Gallery';
import { Gallery, InstrumentControls, Special } from './Catalog';
import { AppearancePanel } from './AppearancePanel';
import { Scene } from './Scene';
import './studio.css';
import './hub-preview.css';
import './settings-ux.css';
import { Preview, supportsQuickSetup } from './Stage';
import { canvasPlacement } from './previewGeometry.mjs';
import { QuickSetup } from './QuickSetup';

import { AmberButton, GlassButton, SegmentedTabs, StatusBadge } from '../../components/ui/GlassPrimitives';

type Studio = ReturnType<typeof useStudio>;
const tabs = [
  {id:'0',label:'ظاهر',icon:Palette},
  {id:'4',label:'چیدمان',icon:PanelsTopLeft},
  {id:'1',label:'داده',icon:Type},
  {id:'2',label:'رفتار',icon:Settings2},
  {id:'3',label:'تست',icon:FlaskConical},
] as const;
const tabInfo: Record<number,[string,string]> = {
  0:['ظاهر و رنگ‌بندی','تم، قلم، رنگ و جزئیات گرافیکی را تنظیم کنید.'],
  4:['اندازه و چیدمان','اندازه، جایگاه، فاصله و فرم نمایش را مشخص کنید.'],
  1:['داده و محتوا','متن و فیلترهای همین ویجت؛ پیش‌نمایش با آمار زنده فرق دارد.'],
  2:['رفتار و حرکت','ورود و خروج، سرعت و صدای ویجت را مدیریت کنید.'],
  3:['تست و صف پخش','فقط پس از ذخیره، تست واقعی روی استریم انجام می‌شود.'],
  [-1]:['ابزار اختصاصی','کنترل‌های اختصاصی همین ویجت.'],
};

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
  const anim = c.animation || {
    enter: c.animIn || 'fade',
    exit: c.animOut || 'fade',
    idle: 'none',
    speed: c.animSpeed || 1,
  };
  const eventSettings = eventControls(widget.id,c.options);
  const soundOptions = options(widget.id).sound?.[1] as string[] | undefined;
  if (tab === 0)
    return (
      <>
        <details className="ws-acc" open>
          <summary>سطح و پس‌زمینه</summary>
          <div className="ws-acc-body">
            <div className="ws-pair">
              {select('سبک نمایش', 'style', {
                clean: 'تمیز',
                glass: 'شیشه‌ای',
                bare: 'بدون پس‌زمینه',
                block: 'بلوکی',
                pill: 'قرصی',
              })}
              <label>حالت رنگ تم
                <select value={c.mode} onChange={e=>{
                  const mode=e.target.value;
                  const t=getTheme(c.theme);
                  const pal=t?.[mode];
                  edit({mode,...(pal?{
                    accent:pal.accent,textColor:pal.text,bgColor:pal.bg,
                    colors:{...c.colors,accent:pal.accent,text:pal.text,background:pal.bg,
                      secondary:pal.secondary||pal.accent,progress:pal.progress||pal.accent},
                  }: {})});
                }}><option value="dark">تیره</option><option value="light">روشن</option></select>
              </label>
            </div>
            {range('textSize', 'اندازهٔ متن', 12, 72)}
            {c.style==='clean'&&!c.theme.startsWith('art-')&&!c.shape?.corners&&range('radius', 'گردی گوشه‌ها', 0, 48)}
            {c.style==='clean'&&c.mode!=='light'&&range('bgOpacity', 'کدری زمینه', 0, 1, 0.01)}
            {!c.shape?.hardShadow&&select('سایه', 'shadow', { soft: 'ملایم', strong: 'پررنگ', none: 'بدون سایه' })}
          </div>
        </details>
        {['W09','W38'].includes(widget.id)&&<details className="ws-acc"><summary>رنگ و تأکید پیام چت</summary><div className="ws-acc-body"><QuickSetup studio={s} section="appearance"/></div></details>}
        <AppearancePanel studio={s} />
      </>
    );
  if (tab === 1) return <DataSettingsPanel studio={s}/>;
  if(tab===4)return <>
    {['W09','W38'].includes(widget.id)&&<details className="ws-acc" open><summary>چیدمان و ورود پیام</summary><div className="ws-acc-body"><QuickSetup studio={s} section="layout"/></div></details>}
        <details className="ws-acc" open>
          <summary>اندازه و جایگاه</summary>
          <div className="ws-acc-body">
            <div className="ws-pair">
              <button type="button" className="ws-button" onClick={()=>edit({width:s.defaults.width,height:s.defaults.height})}>ابعاد پیش‌فرض</button>
              <button type="button" className="ws-button" onClick={()=>edit({width:widget.portrait[0],height:widget.portrait[1]})}>ابعاد عمودی</button>
            </div>
            {range('width', 'عرض (پیکسل)', 150, 3840)}
            {range('height', 'ارتفاع (پیکسل)', 100, 3840)}
            {select('جایگاه', 'anchor', {
              center: 'وسط',
              top: 'بالا',
              bottom: 'پایین',
              left: 'چپ',
              right: 'راست',
            })}
            {range('offsetX', 'جابجایی افقی', -1920, 1920)}
            {range('offsetY', 'جابجایی عمودی', -1920, 1920)}
            <small>جابجایی داخل منبع فقط در فضای خالی اطراف ویجت مؤثر است؛ وقتی اندازهٔ منبع و ویجت برابر باشند، محتوای ویجت برای جلوگیری از برش در داخل منبع می‌ماند. جایگیری روی صحنه را در OBS تنظیم کنید.</small>
          </div>
        </details>
    <details className="ws-acc"><summary>فاصلهٔ داخلی</summary><div className="ws-acc-body">{range('padding','فاصلهٔ داخلی (پیکسل)',0,48)}</div></details>
    {widget.id.startsWith('W05')&&<QuickSetup studio={s} section="layout"/>}
    <InstrumentControls studio={s}/>
    <AppearancePanel studio={s} section="layout"/>
  </>;
  if (tab === 2)
    return (
      <>
        {supportsQuickSetup(widget.id)&&<QuickSetup studio={s} section="behavior"/>}
        {['W09','W38'].includes(widget.id) ? <p>نوع ورود پیام در زبانهٔ چیدمان تنظیم می‌شود.</p> : <div className="ws-pair">
          <label>
            انیمیشن ورود
            <select
              value={anim.enter}
              onChange={(e) =>
                edit({ animIn: e.target.value, animation: { ...anim, enter: e.target.value } })
              }
            >
              {ENTER_ANIMS.filter(a=>!['letter-wave','glitch','pixel-in','lightning'].includes(a.id)||a.id===anim.enter).map((a) => (
                <option key={a.id} value={a.id}>
                  {a.nameFa}
                </option>
              ))}
            </select>
          </label>
          <label>
            انیمیشن خروج
            <select
              value={anim.exit}
              onChange={(e) =>
                edit({ animOut: e.target.value, animation: { ...anim, exit: e.target.value } })
              }
            >
              {EXIT_ANIMS.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.nameFa}
                </option>
              ))}
            </select>
          </label>
        </div>}
        <label>
          حرکت خودکار نشانگر
          <select value={anim.idle} onChange={(e) => edit({ animation: { ...anim, idle: e.target.value } })}>
            {IDLE_ANIMS.filter(a=>['none','shine',anim.idle].includes(a.id)).map((a) => (
              <option key={a.id} value={a.id}>
                {a.nameFa}
              </option>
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
        {soundOptions&&eventSettings.volume&&<details className="ws-acc">
          <summary>صدا و پیش‌شنیدن</summary>
          <div className="ws-acc-body">
            {eventSettings.event&&<label>صدای پیش‌فرض رویداد
              <select value={c.options.sound} onChange={e=>edit({options:{...c.options,sound:e.target.value}})}>
                {soundOptions.map(name=><option key={name}>{name}</option>)}
              </select>
            </label>}
            <Slider numerals={c.numerals} label="بلندی صدا" value={Number(c.options.volume)}
              min={0} max={1} step={0.05} set={volume=>edit({options:{...c.options,volume}})}/>
            {eventSettings.event&&<button type="button" className="ws-button" disabled={c.options.sound==='خاموش'||!c.options.volume}
              onClick={()=>playSound(c.options.sound,Number(c.options.volume))}><Volume2 size={14}/> پیش‌شنیدن صدای انتخاب‌شده</button>}
            {widget.id==='W01'&&<small>صدای اختصاصی هر آلرت از زبانهٔ داده تنظیم می‌شود.</small>}
            {widget.id==='W42'&&<small>انتخاب و پخش صدا از زبانهٔ ویجت انجام می‌شود.</small>}
          </div>
        </details>}
        <details className="ws-acc"><summary>پیشرفته: عملکرد و کاهش حرکت</summary><div className="ws-acc-body">
          {toggle('lightMode','حالت سبک برای دستگاه ضعیف')}
          {select('کاهش حرکت','reducedMotion',{auto:'مطابق تنظیم دستگاه',on:'روشن',off:'خاموش'})}</div></details>
        <details className="ws-acc">
          <summary>پیشرفته: کد سفارشی و راهنمای متغیرها</summary>
          <div className="ws-acc-body">
            <p>
              کد CSS فقط داخل <bdi dir="ltr">.w-root</bdi> اعمال می‌شود و از سایر بخش‌ها جداست.
            </p>
            <div className="ws-css-vars" dir="ltr">
              --w-text · --w-accent · --w-secondary · --w-tertiary · --w-glow · --w-bg-final · --w-frame-color
              · --w-texture-opacity · --w-radius · --w-clip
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
        نمونه با نشان <bdi>TEST</bdi> وارد صف منبع می‌شود. نمایش آن را در خروجی بررسی کنید.
      </p>
      {!s.canTest && <p role="status">{s.demo ? 'در دمو فقط پیش‌نمایش محلی در دسترس است.' :
        s.offline ? 'اتصال سرور را بررسی کنید.' : s.conflict ? 'ابتدا تعارض نسخه‌ها را برطرف کنید.' :
        s.dirty ? 'ابتدا تغییرات را ذخیره کنید.' : !s.document?.config.enabled ? 'ابتدا منبع را فعال کنید.' :
        'درخواست در حال پردازش است.'}</p>}
      <button className="ws-button ws-test"  disabled={!s.canTest} onClick={s.test}>
        <Radio />
        تست روی استریم
      </button>
      {s.testNote && <p role="status">{s.testNote}</p>}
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

function Dialog({ title, close, children }: { title: string; close: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current.showModal();
  }, []);
  return (
    <dialog className="ws-panel glass-card" ref={ref} aria-label={title} onCancel={close}>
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
    return registry.has(id) && !hiddenWidgets.has(id) && !soonWidgets.has(id) ? id : '';
  };
  const [kind, choose] = useState(initial);
  const [hubView,setHubView]=useState(()=>new URLSearchParams(location.hash.split('?')[1]).get('view')==='mine'?'mine':'');

  const { session } = usePatogh();
  const pending=useRef<SampleLook|undefined>(undefined);
  function select(id: string,look?:SampleLook,view='') {
    setHubView(view);
    pending.current=id==='scene'?undefined:look;
    const u = new URL(location.href);
    u.hash = id ? '/widgets?source=' + id : '/widgets'+(view==='mine'?'?view=mine':'');
    history.replaceState(history.state, '', u);
    choose(id);
    window.scrollTo({top:0,behavior:'instant'});
  }
  if (!kind) return <Hub key={session.channel} initialView={hubView} select={select}/>;
  return <Editor key={session.channel + ':' + kind} kind={kind} select={select} pending={pending} />;
}
function Editor({ kind,select,pending }: { kind:string;select:(id:string,look?:SampleLook,view?:string)=>void; pending:{current:SampleLook|undefined} }) {
  const s = useStudio(kind),
    { widget, defaults } = s,
    { showToast } = usePatogh();
  useEffect(()=>{
    if(!pending.current || (!s.document&&!s.demo))return;
    const look=pending.current;
    pending.current=undefined;
    if(!s.document?.deletedAt && !s.conflict && (!s.dirty || confirm('تم انتخابی روی پیش‌نویس بازیابی‌شده اعمال شود؟')))s.edit(applyLook(kind,s.draft,look));
  },[s.document,s.demo]);
  const hasTool = kind==='scene'||(!supportsQuickSetup(kind)&&!dataOwnsSpecial(kind));
  const [tab, setTab] = useState(hasTool ? -1 : 1);
  const fields=useRef<HTMLFieldSetElement>(null);
  const [query,find]=useState('');
  useEffect(()=>{
    const clean=(x:string)=>x.replace(/[‌ ]/g,'').toLowerCase();
    const needle=clean(query);
    const controls=Array.from(fields.current?.querySelectorAll<HTMLElement>('label,summary,button[role=switch]')||[]);
    for(const element of controls){
      const match=!!needle && clean(element.textContent||'').includes(needle);
      element.classList.toggle('wh-match',match);
      if(match){
        let parent=element.closest('details');
        while(parent){parent.open=true;parent=parent.parentElement?.closest('details')}
      }
    }
    if(needle)fields.current?.querySelector('.wh-match')?.scrollIntoView({block:'nearest'});
  },[query,tab]);
  const [dialog, setDialog] = useState('');
  const close = () => setDialog('');
  const c = s.draft,
    state = s.status;
  const num = (value: number) => digits(value, c.numerals);
  const date = (at: number) => formatDateTime(at, c.numerals, c.timeZone);
  const dimensions = (config: Pick<Config,'width'|'height'>) => config.width + ' × ' + config.height;
  const active = s.document?.config || defaults;
  const activeCanvas=canvasPlacement(active.canvasPlacement);
  const connection = s.offline
    ? 'ارتباط با سرور قطع است'
    : state?.connected
      ? 'متصل'
      : state?.lastSeen
        ? 'قطع'
        : 'در انتظار اتصال';
  const actionBlocked = s.busy || !!s.conflict || (!s.dirty && s.saved);
  const linkBlocked=s.demo || s.dirty || s.busy || !!s.conflict;
  async function copyDimensions(value:string){
    try {await navigator.clipboard.writeText(value);showToast('ابعاد کپی شد.','success');}
    catch {showToast('کپی نشد. ابعاد را دستی وارد کنید.','error');}
  }
  const installActions = (
    <div className="pb-toolbar ws-heading">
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
        <GlassButton onClick={()=>select('')}>بازگشت به کتابخانه</GlassButton>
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
    <div dir="rtl" className="widget-studio wh-editor space-y-5">
      <div className="ws-editor-header"><Gallery studio={s} select={select} />
      <div className="ws-save-bar glass-card" aria-label="ذخیره و مدیریت ویجت">
        <div role="status">{s.busy?'در حال بررسی ذخیره…':s.conflict?'تعارض نسخه‌ها':s.saveError?s.saveError:s.dirty?'تغییرات ذخیره‌نشده':s.saved?(s.demo?'ذخیره‌شده فقط در این مرورگر':'ذخیره‌شده روی سرور'):'هنوز ذخیره نشده'}</div>
        <div className="ws-actions">
          <GlassButton disabled={s.busy} onClick={()=>{if(!s.dirty||confirm('تغییرات هنوز ذخیره نشده‌اند. از ویرایش خارج می‌شوید؟'))select('')}}>بازگشت به کتابخانه</GlassButton>
          {!s.demo&&<GlassButton disabled={s.busy} onClick={()=>setDialog('obs')}><Link2/> لینک OBS</GlassButton>}
          <AmberButton disabled={actionBlocked} onClick={()=>s.save()}><Save/>{s.demo?'ذخیرهٔ آزمایشی':'ذخیرهٔ ویجت'}</AmberButton>
          <GlassButton disabled={s.busy} onClick={()=>{if(!s.dirty||confirm('تغییرات هنوز ذخیره نشده‌اند. از ویرایش خارج می‌شوید؟'))select('',undefined,'mine')}}>ویجت‌های من</GlassButton>
        </div>
      </div>
      </div>
      <div className="ws-layout">
        <div className="ws-monitor">
          <Preview studio={s} />
          {s.demo ? (
            <div className="ws-source ws-demo-note ws-line">
              <p>پیش‌نمایش محلی است. لینک خصوصی بعد از ورود در دسترس است.</p>
              <GlassButton onClick={() => setDialog('help')}>
                <CircleHelp />
                راهنمای نصب
              </GlassButton>
            </div>
          ) : (
            <section className="ws-source ws-panel glass-card">
              <div className="pb-card-head">
                <h3>
                  <Link2 />
                  لینک ویجت
                </h3>
                <StatusBadge tone={s.offline ? 'danger' : state?.connected && !s.demo ? 'success' : 'muted'}>
                  {connection}
                </StatusBadge>
              </div>
              <div className="ws-output-choices">
                <div className="ws-output-choice">
                  <strong>ویجت مستقیم</strong><small>سازگار با لینک و منابع قبلی؛ جایگاه را در OBS تنظیم کنید.</small>
                  <button className="ws-link" onClick={()=>copyDimensions(dimensions(active))}>
                    <Monitor /> ابعاد ویجت <bdi dir="ltr">{digits(dimensions(active),c.numerals)}</bdi><Copy />
                  </button>
                  <GlassButton disabled={linkBlocked} onClick={()=>s.copy()}>
                    <Copy/> کپی لینک خصوصی
                  </GlassButton>
                </div>
                <div className="ws-output-choice ws-output-canvas">
                  <strong>تمام‌بوم · همان جایگاه پیش‌نمایش</strong><small>منبع مرورگر به اندازهٔ بوم؛ مکان و مقیاس ذخیره‌شده خودکار اعمال می‌شود.</small>
                  <button className="ws-link" onClick={()=>copyDimensions(dimensions(activeCanvas))}>
                    <Monitor /> ابعاد بوم OBS <bdi dir="ltr">{digits(dimensions(activeCanvas),c.numerals)}</bdi><Copy />
                  </button>
                  <AmberButton disabled={linkBlocked} onClick={()=>s.copy(false,false,true)}>
                    <Copy/> کپی لینک تمام‌بوم
                  </AmberButton>
                </div>
              </div>
              <p>
                {s.dirty
                  ? 'اول تغییرات را ذخیره کن تا ابعاد و جایگاه خروجی تمام‌بوم با پیش‌نمایش یکی باشد.'
                  : 'فقط یکی از دو لینک را روی استریم اضافه کن. برای تمام‌بوم، عرض و ارتفاع منبع مرورگر را دقیقاً برابر ابعاد بوم بگذار، Transform را Reset کن و منبع را در X:0 و Y:0 قرار بده.'}
              </p>
              <div className="ws-actions">
                <button className="ws-link" disabled={s.demo||s.busy} onClick={()=>setDialog('rotate')}>
                  <RefreshCw /> چرخش لینک
                </button>
                {tab!==3&&<GlassButton className="flex-1" disabled={!s.canTest} onClick={s.test}>
                  <Radio /> تست روی استریم
                </GlassButton>}
              </div>
              {s.document?.hasLink && !s.document.copyable && (
                <p>کپی دوباره در این سرور ممکن نیست. لینک را در منبع مرورگر نگه دارید.</p>
              )}
              {s.testNote && <p role="status">{s.testNote}</p>}
              {installActions}
              {state?.lastSeen && (
                <p>
                  آخرین اتصال <bdi dir="ltr">{date(state.lastSeen)}</bdi>
                </p>
              )}
              {state?.stream.live === false && <p>استریم آفلاین است.</p>}
            </section>
          )}
        </div>
        <section className="ws-settings ws-panel glass-card">
          <div className="pb-card-head">
            <h3>
              <SlidersHorizontal /> {widget.title}
            </h3>
            <div className="ws-actions">
              <button
                className="pb-icon-btn"
                title="واگرد"
                aria-label="واگرد"
                disabled={!s.canUndo}
                onClick={() => s.undo()}
              >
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
            onChange={(id) => {find('');setTab(Number(id));if(fields.current?.parentElement)fields.current.parentElement.scrollTop=0}}
            items={[
              ...(hasTool?[{id:'-1',label:kind==='scene'?'لایه‌ها':'ابزار',icon:SlidersHorizontal}]:[]),
              ...tabs,
            ]}
          />
          <div className="ws-settings-intro">
            <strong>{tab===-1&&kind==='scene'?'لایه‌های صحنه':tabInfo[tab][0]}</strong>
            <small>{tab===1&&s.demo?'تنظیمات آزمایشی؛ به پخش واقعی وصل نیست.':tabInfo[tab][1]}</small>
          </div>
          {tab!==-1&&<input type="search" value={query} onChange={e=>find(e.target.value)} placeholder="جست‌وجو در تنظیمات این زبانه" aria-label="جست‌وجو در تنظیمات این زبانه"/>}
          <div className="wh-scroll"><fieldset ref={fields} disabled={s.busy} className="ws-fields">
            {tab!==-1?<Controls studio={s} tab={tab}/>:kind==='scene'?<Scene studio={s}/>:<Special studio={s}/>}
          </fieldset></div>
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
                <button className="ws-link" disabled={s.deferred || !s.dirty} onClick={s.defer}>
                  {s.deferred ? 'در انتظار اتصال' : 'نگه‌داشتن تغییر تا وصل شدن'}
                </button>
              </div>
            ) : s.dirty && !s.demo ? (
              <p>تغییرات ذخیره‌نشده</p>
            ) : null}
            <div className="ws-actions">
              {s.demo ? (
                <AmberButton className="flex-1" disabled={actionBlocked} onClick={s.save}><Save/>ذخیرهٔ آزمایشی تغییرات</AmberButton>
              ) : (
                <AmberButton className="flex-1" disabled={actionBlocked} onClick={s.save}>
                  <Save />
                  {s.busy ? 'در حال بررسی…' : s.saveError ? 'تلاش مجدد' : 'ذخیرهٔ تغییرات'}
                </AmberButton>
              )}
              <button
                className="pb-icon-btn ws-reset"
                title="بازگشت به پیش‌فرض"
                aria-label="بازگشت به پیش‌فرض"
                disabled={s.busy}
                onClick={() => {if(confirm('تمام تنظیمات این ویجت به پیش‌فرض برگردد؟ تا ذخیره نکنید، روی OBS اعمال نمی‌شود.'))s.edit(defaults)}}
              >
                <RotateCcw />
              </button>
            </div>
          </div>
        </section>
      </div>
      {dialog === 'obs' && (
        <Dialog title="لینک نصب در OBS" close={close}>
          <p>برای هر ویجت فقط یک حالت انتخاب کنید. تنظیمات ذخیره‌شده روی لینک فعلی اعمال می‌شوند.</p>
          {linkBlocked&&<p role="status">{s.dirty?'ابتدا تغییرات را ذخیره کنید تا لینک و ابعاد دقیق باشند.':s.conflict?'ابتدا تعارض نسخه را برطرف کنید.':'پس از پایان درخواست دوباره تلاش کنید.'}</p>}
          <div className="ws-output-choices">
            <div className="ws-output-choice">
              <strong>ویجت مستقیم</strong><small>جایگاه را در OBS تنظیم کنید.</small>
              <bdi dir="ltr">{dimensions(active)}</bdi>
              <GlassButton disabled={linkBlocked} onClick={()=>{close();void s.copy()}}><Copy/> کپی لینک مستقیم OBS</GlassButton>
            </div>
            <div className="ws-output-choice">
              <strong>تمام‌بوم</strong><small>همان جایگاه و مقیاس پیش‌نمایش، با ابعاد بوم OBS.</small>
              <bdi dir="ltr">{dimensions(activeCanvas)}</bdi>
              <AmberButton disabled={linkBlocked} onClick={()=>{close();void s.copy(false,false,true)}}><Copy/> کپی لینک تمام‌بوم OBS</AmberButton>
            </div>
          </div>
          <GlassButton onClick={()=>setDialog('help')}><CircleHelp/>راهنمای نصب</GlassButton>
        </Dialog>
      )}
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
            برای «ویجت مستقیم»، عرض را {num(active.width)} و ارتفاع را {num(active.height)} بگذارید و جایگاه را در OBS تنظیم کنید.
          </p>
          <p>
            برای «تمام‌بوم»، اندازهٔ پایهٔ بوم OBS را با {num(activeCanvas.width)} × {num(activeCanvas.height)} مطابقت دهید.
            همین عرض و ارتفاع را برای Browser Source وارد کنید. Transform را Reset کنید و X و Y را صفر بگذارید؛ جایگاه را داخل استودیو ویجت ذخیره کنید.
            بعد از تغییر ابعاد بوم در استودیو، عرض و ارتفاع Browser Source در OBS را هم دستی به‌روز کنید. برای هر ویجت فقط یکی از لینک‌ها را اضافه کنید.
          </p>
          <details>
            <summary>وضوح متن و تصویر روی استریم کم است</summary>
            <p>نمای کوچک بوم، کیفیت واقعی را نشان نمی‌دهد؛ در استودیو «بررسی کیفیت ۱۰۰٪» را باز کنید. برای تمام‌بوم، اندازهٔ Browser Source و Base (Canvas) Resolution در Settings → Video را یکسان کنید و از کشیدن یا بزرگ‌کردن دوبارهٔ منبع در OBS بپرهیزید. Output (Scaled) Resolution پایین‌تر، زوم مرورگر یا فشرده‌سازی استریم می‌تواند خروجی را نرم کند. تصویر یا ویدیو را حداقل به اندازهٔ نمایش نهایی آن انتخاب کنید.</p>
          </details>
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
          <p>هر دو حالت لینک مستقیم و تمام‌بوم بلافاصله باطل می‌شوند. نشانی تازهٔ حالت مورد استفاده را دوباره کپی و در OBS و Meld جایگزین کنید.</p>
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
          <input
            className="glass-input"
            dir="ltr"
            readOnly
            value={s.manualLink}
            onFocus={(e) => e.target.select()}
          />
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
