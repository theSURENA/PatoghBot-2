import React, { useState, useRef, useEffect } from 'react';
import {
  LayoutGrid,
  Layers,
  Search,
  X,
  Play,
  Heart,
  Gift,
  AudioLines,
  Timer,
  MessageCircle,
  MessageSquareQuote,
  Target,
  ChartColumn,
  Clock3,
  CalendarDays,
  Coins,
  ListOrdered,
  Users,
  Frame,
  MonitorPlay,
  Star,
  Type,
  Vote,
  Dices,
  Trophy,
  Shield,
  Music,
  Film,
  Sparkles,
  Table2,
  Gamepad2,
  Spade,
  Paintbrush,
  Subtitles,
  Pencil,
  Code,
  KeyRound,
  Grid3x3,
  ShoppingBag,
  Image,
  Flower2,
  MessagesSquare,
  FlaskConical,
  Wand2,
  PanelsTopLeft,
  Volume2,
  BookOpen,
  Activity,
  ArrowRightLeft,
  ClipboardCheck,
  Sunset,
  Hourglass,
} from 'lucide-react';
import {
  digits,
  registry,
  settings,
  families,
  ALL_THEMES,
  theme,
  applyThemeToConfig,
  modelsFor,
} from './registry';
import type { useStudio } from './useStudio';
import { AmberButton, GlassButton } from '../../components/ui/GlassPrimitives';
type Studio = ReturnType<typeof useStudio>;
// Legacy source URLs remain valid, but retired templates stay out of the gallery.
const widgets = (Array.from(registry.values()) as any[]).filter((w) => w.id !== 'W17e');
const icons = [
  Heart,
  Gift,
  Sparkles,
  ListOrdered,
  AudioLines,
  Target,
  Users,
  ChartColumn,
  Coins,
  MessageCircle,
  MessageSquareQuote,
  MonitorPlay,
  CameraIconFallback,
  Frame,
  PanelsTopLeft,
  Star,
  Sparkles,
  Clock3,
  Type,
  Vote,
  Dices,
  Trophy,
  Shield,
  Music,
  Film,
  Star,
  Table2,
  Gamepad2,
  Spade,
  Paintbrush,
  Subtitles,
  Pencil,
  Code,
  KeyRound,
  Grid3x3,
  ShoppingBag,
  Image,
  Flower2,
  MessagesSquare,
  FlaskConical,
  Wand2,
  PanelsTopLeft,
  Volume2,
  BookOpen,
  Activity,
  ArrowRightLeft,
];
function CameraIconFallback(props: any) {
  return <MonitorPlay {...props} />;
}
const variants: Record<string, any> = {
  W17a: Hourglass,
  W17b: Coins,
  W17c: Timer,
  W17d: Clock3,
  W17e: Sunset,
  W17f: CalendarDays,
  W17g: ClipboardCheck,
  scene: Layers,
};
const norm = (s: string) =>
  s
    .replaceAll('ي', 'ی')
    .replaceAll('ك', 'ک')
    .replace(/[آأ]/g, 'ا')
    .replace(/\s|‌/g, '')
    .replace('الات', 'الرت')
    .toLowerCase();
const palettes = [
  ...ALL_THEMES.map((t: any) => ({ slug: t.id, nameFa: t.nameFa })),
  ...families.filter((f: any) => !ALL_THEMES.some((t: any) => t.id === f.slug)),
];

export type SampleLook={palette:string;model:string;style:string};
export function applyLook(config:any,{palette,model,style}:SampleLook){
  const next=ALL_THEMES.some((t:any)=>t.id===palette)?applyThemeToConfig(config,palette):{...config,theme:palette};
  if(!palette.startsWith('studio-'))next.style=style;
  return {...next,layout:{...next.layout,model}};
}
function QuickView({ widget: w, open, close }: { widget: any; open: (look:SampleLook) => void; close: () => void }) {
  const [palette, setPalette] = useState('studio-moon');
  const [style, change] = useState('glass');
  const widgetModels = modelsFor(w.id);
  const [model, setModel] = useState('');
  const ref = useRef<HTMLIFrameElement>(null);
  const send = () => {
    const config=applyLook(settings(w.id),{palette,model,style});
    if (config.options?.sound) config.options.sound = 'خاموش';
    if (w.id === 'scene')
      config.layers = ['W05', 'W17c', 'W00'].map((kind, i) => ({
        kind,
        name: kind,
        config: applyThemeToConfig(settings(kind), palette),
        x: 600,
        y: 140 + i * 290,
        w: 720,
        h: 240,
        locked: false,
        hidden: false,
        group: 0,
      }));
    ref.current?.contentWindow?.postMessage(
      { kind: w.id, config, test: true, goalPercent: 68, muted: true, eventType: 'donation' },
      location.origin,
    );
  };
  useEffect(() => {
    send();
  }, [w, style, palette, model]);
  return (
    <div className="ws-fields">
      <div className="pb-card-head">
        <h3>{w.title}</h3>
        <GlassButton onClick={close}>بازگشت به فهرست</GlassButton>
      </div>
      <div className="ws-stage ws-bg-0">
        <iframe title="آزمون محلی قالب" src="/widget-engine/?sandbox=demo" ref={ref} onLoad={send} />
      </div>
      <div className="ws-pair">
        <label>
          تم نمونه ({digits(palettes.length)})
          <select value={palette} onChange={(e) => setPalette(e.target.value)}>
            {palettes.map((p: any) => (
              <option key={p.slug} value={p.slug}>
                {p.nameFa || p.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          مدل چیدمان
          <select value={model} onChange={(e) => setModel(e.target.value)}>
            <option value="">پیش‌فرض تم</option>
            {widgetModels.map((m: any) => (
              <option key={m.id} value={m.id}>
                {m.nameFa}
              </option>
            ))}
          </select>
        </label>
      </div>
      {!palette.startsWith('studio-') && (
        <label>
          سبک نمونه
          <select value={style} onChange={(e) => change(e.target.value)}>
            {Object.entries({
              clean: 'تمیز',
              glass: 'شیشه‌ای',
              bare: 'بدون پس‌زمینه',
              block: 'بلوکی',
              pill: 'قرصی',
            }).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </label>
      )}
      <small>این پیش‌نمایش بی‌صداست. تغییرات فقط بعد از ذخیره در ویرایشگر روی پخش اعمال می‌شن.</small>
      <div className="ws-pair">
        <GlassButton onClick={send}>
          <Play />
          پخش دوباره
        </GlassButton>
        <AmberButton onClick={()=>open({palette,style,model})}>{w.id==='scene'?'ویرایش صحنه':'ویرایش با همین ظاهر'}</AmberButton>
      </div>
    </div>
  );
}

export function Gallery({ studio: s, select }: { studio: Studio; select: (id: string,look?:SampleLook) => void }) {
  const modal = useRef<HTMLDialogElement>(null);
  const [query, find] = useState('');
  const [group, filter] = useState('');

  const [sample, show] = useState<any>();
  const groups = [...new Set(widgets.map((w) => w.category))];
  const shown = widgets.filter(
    (w) => (!group || w.category === group) && norm(w.id + w.title + w.category).includes(norm(query)),
  );
  function go(id: string,look?:SampleLook) {
    if (s.busy) return;
    if (id === s.widget.id) {
      if(look && id!=='scene')s.edit(applyLook(s.draft,look));
      return modal.current?.close();
    }
    if (!s.dirty || confirm('تغییرات ذخیره‌نشده کنار گذاشته شوند؟')) {
      modal.current?.close();
      select(id,look);
    }
  }
  return (
    <div className="ws-gallery">
      <div className="ws-actions ws-picker">
        <label>
          <LayoutGrid />
          <select
            aria-label="انتخاب از همهٔ ویجت‌ها"
            value={s.widget.id}
            disabled={s.busy}
            onChange={(e) => go(e.target.value)}
          >
            {s.widget.id === 'W17e' && <option value="W17e">{s.widget.title}</option>}
            {groups.map((g) => (
              <optgroup key={g} label={g}>
                {widgets
                  .filter((w) => w.category === g)
                  .map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.title}
                    </option>
                  ))}
              </optgroup>
            ))}
          </select>
        </label>
        <GlassButton
          aria-label="کاتالوگ ویجت‌ها"
          disabled={s.busy}
          onClick={() => {
            find('');
            filter('');
            show(null);
            modal.current?.showModal();
            modal.current?.querySelector('input')?.focus();
          }}
        >
          <Search />
          همهٔ {digits(widgets.length)} ویجت
        </GlassButton>
        <GlassButton disabled={s.busy} aria-pressed={s.widget.id === 'scene'} onClick={() => go('scene')}>
          <Layers />
          ویرایش صحنه
        </GlassButton>
      </div>
      <div className="pb-segmented quick-start" role="group" aria-label="ویجت‌های پرکاربرد">
        {(
          [
            ['W00', 'خوشامد', Heart],
            ['W01', 'هشدار زنده', Gift],
            ['W05', 'هدف حمایت', Target],
            ['W09', 'چت زنده', MessagesSquare],
            ['W17a', 'شمارش معکوس', Timer],
            ['W19', 'نظرسنجی', Vote],
            ['W20', 'گردونه', Dices],
            ['W23', 'آهنگ فعلی', Music],
          ] as const
        ).map(([id, title, Icon]) => (
          <button
            type="button"
            key={id}
            aria-pressed={id === s.widget.id}
            disabled={s.busy}
            onClick={() => id !== s.widget.id && go(id)}
          >
            <Icon size={15} />
            {title}
          </button>
        ))}
      </div>
      <dialog ref={modal} aria-label="کاتالوگ ویجت‌ها" className="ws-library" onClose={() => show(null)}>
        <div className="pb-card-head">
          <h3>{sample ? 'پیش‌نمایش قالب' : 'انتخاب ویجت · ' + digits(shown.length)}</h3>
          <button className="pb-icon-btn" aria-label="بستن" onClick={() => modal.current?.close()}>
            <X />
          </button>
        </div>
        {sample ? (
          <QuickView widget={sample} open={look=>go(sample.id,look)} close={() => show(null)} />
        ) : (
          <>
            <label className="ws-search">
              <Search />
              <input
                className="glass-input"
                value={query}
                onChange={(e) => find(e.target.value)}
                placeholder="جست‌وجو در ویجت‌ها…"
              />
            </label>
            <div className="pb-segmented ws-categories" role="group" aria-label="دسته‌بندی ویجت‌ها">
              {['', ...groups].map((g) => (
                <button type="button" key={g} aria-pressed={group === g} onClick={() => filter(g)}>
                  {g || 'همه'}
                </button>
              ))}
            </div>
            <div className="ws-cards">
              {shown.map((w) => {
                const Icon = variants[w.id] || icons[Number(w.id.slice(1, 3))] || LayoutGrid;
                return (
                  <div key={w.id} className="ws-card-item">
                    <button aria-pressed={s.widget.id === w.id} data-widget={w.id} onClick={() => go(w.id)}>
                      <span className="ws-art" data-name={w.category}>
                        <Icon aria-hidden="true" />
                        <bdi>{w.id === 'scene' ? 'لایه‌ها' : w.id}</bdi>
                      </span>
                      <strong>{w.title}</strong>
                      <small>
                        {w.category} ·{' '}
                        <bdi dir="ltr">
                          {digits(w.width)} × {digits(w.height)}
                        </bdi>
                      </small>
                    </button>
                    <button
                      className="ws-try"
                      aria-label={'تست محلی ' + w.title}
                      onClick={() => {
                        show(w);
                        if (modal.current) modal.current.scrollTop = 0;
                      }}
                    >
                      <Play />
                    </button>
                  </div>
                );
              })}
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
          </>
        )}
      </dialog>
    </div>
  );
}
