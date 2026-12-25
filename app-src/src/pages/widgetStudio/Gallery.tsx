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
import { packDraft } from './QuickSetup';
import { SCENE_PACKS, type ScenePack } from './scenePacks';
import type { useStudio } from './useStudio';
import { AmberButton, GlassButton, SegmentedTabs } from '../../components/ui/GlassPrimitives';
type Studio = ReturnType<typeof useStudio>;
// Legacy source URLs remain valid, but retired templates stay out of the gallery.
const widgets = (Array.from(registry.values()) as any[]).filter(w=>w.id!=='W17e');
const icons = [
  Heart, Gift, Sparkles, ListOrdered, AudioLines, Target, Users, ChartColumn, Coins, MessageCircle,
  MessageSquareQuote, MonitorPlay, CameraIconFallback, Frame, PanelsTopLeft, Star, Sparkles, Clock3,
  Type, Vote, Dices, Trophy, Shield, Music, Film, Star, Table2, Gamepad2, Spade, Paintbrush, Subtitles,
  Pencil, Code, KeyRound, Grid3x3, ShoppingBag, Image, Flower2, MessagesSquare, FlaskConical, Wand2,
  PanelsTopLeft, Volume2, BookOpen, Activity, ArrowRightLeft,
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
const palettes = [...ALL_THEMES.map((t:any)=>({slug:t.id,nameFa:t.nameFa})),
  ...families.filter((f:any)=>!ALL_THEMES.some((t:any)=>t.id===f.slug))];

function QuickView({ widget: w, open, close }: { widget: any; open: () => void; close: () => void }) {
  const [palette, setPalette] = useState('amber');
  const [style, change] = useState('glass');
  const widgetModels = modelsFor(w.id);
  const [model, setModel] = useState(widgetModels[0]?.id || '');
  const ref = useRef<HTMLIFrameElement>(null);
  const send = () => {
    let config = settings(w.id);
    config = ALL_THEMES.some((t:any)=>t.id===palette) ? applyThemeToConfig(config, palette) : {...config,theme:palette};
    config.style = style;
    config.layout = { ...(config.layout || { density: 'normal', flip: false, mediaPosition: 'start', mediaSize: 1 }), model };
    if (config.options?.sound) config.options.sound = 'خاموش';
    if (w.id === 'scene')
      config.layers = ['W05', 'W17c', 'W00'].map((kind, i) => ({
        kind,
        name: kind,
        config: settings(kind),
        x: 600,
        y: 140 + i * 290,
        w: 720,
        h: 240,
        locked: false,
        hidden: false,
        group: 0,
      }));
    ref.current?.contentWindow?.postMessage(
      { kind: w.id, config, test: true, muted: true, eventType: 'donation' },
      location.origin,
    );
  };
  useEffect(() => {
    send();
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const id = setInterval(() => {
      if (!document.hidden) send();
    }, 3250);
    return () => clearInterval(id);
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
            {widgetModels.map((m: any) => (
              <option key={m.id} value={m.id}>
                {m.nameFa}
              </option>
            ))}
          </select>
        </label>
      </div>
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
      <small>این نمونه محلی و بی‌صداست. تنظیمات ذخیره‌شدهٔ شما را تغییر نمی‌دهد.</small>
      <div className="ws-pair">
        <GlassButton onClick={send}>
          <Play />
          پخش دوباره
        </GlassButton>
        <AmberButton onClick={open}>باز کردن ویرایشگر</AmberButton>
      </div>
    </div>
  );
}

export function Gallery({ studio: s, select }: { studio: Studio; select: (id: string, pack?:ScenePack) => void }) {
  const modal = useRef<HTMLDialogElement>(null);
  const [query, find] = useState('');
  const [group, filter] = useState('');
  const [mode, setMode] = useState<'widgets' | 'packs'>('widgets');
  const [sample, show] = useState<any>();
  const groups = [...new Set(widgets.map((w) => w.category))];
  const shown = widgets.filter(
    (w) => (!group || w.category === group) && norm(w.id + w.title + w.category).includes(norm(query)),
  );
  const shownPacks = SCENE_PACKS.filter((p) =>
    norm(p.nameFa + p.descriptionFa + p.tags.join(' ')).includes(norm(query)),
  );
  function go(id: string) {
    if (!s.dirty || confirm('تغییرات ذخیره‌نشده کنار گذاشته شوند؟')) {
      modal.current?.close();
      select(id);
    }
  }
  function applyPack(pack: ScenePack) {
    if (s.busy || (s.dirty && !confirm('تغییرهای ذخیره‌نشده را کنار بگذاریم؟'))) return;
    modal.current?.close();
    if (s.widget.id==='scene') {
      if (!s.draft.layers?.length || confirm('چیدمان فعلی در پیش‌نمایش جایگزین شود؟ تا زمان ذخیره، پخش تغییر نمی‌کند.'))
        s.edit(packDraft(pack));
    } else select('scene',pack);
  }
  return (
    <div className="ws-gallery">
      <div className="pb-toolbar">
        <div className="pb-section-head">
          <h2>چی روی استریم نمایش بدیم؟</h2>
          <span>از میان‌برها شروع کن یا از کاتالوگ کامل انتخاب کن.</span>
        </div>
        <div className="ws-actions">
          <GlassButton
            disabled={s.busy}
            onClick={() => {
              find(''); filter(''); setMode('widgets');
              modal.current?.showModal();
            }}
          >
            <LayoutGrid />
            کاتالوگ ویجت‌ها
          </GlassButton>
          <GlassButton
            disabled={s.busy}
            onClick={() => {
              find(''); filter(''); setMode('packs');
              modal.current?.showModal();
            }}
          >
            <Sparkles />
            پک‌های صحنه ({digits(SCENE_PACKS.length)})
          </GlassButton>
          <GlassButton disabled={s.busy} onClick={() => go('scene')}>
            <Layers />
            ویرایش صحنه
          </GlassButton>
        </div>
      </div>
      <div className="pb-segmented quick-start" role="group" aria-label="ویجت‌های پرکاربرد">
        {([['W00','خوشامد',Heart],['W01','هشدار زنده',Gift],['W05','هدف حمایت',Target],['W09','چت زنده',MessagesSquare],['W17a','شمارش معکوس',Timer]] as const).map(([id,title,Icon])=>
          <button type="button" key={id} aria-pressed={id===s.widget.id} disabled={s.busy} onClick={()=>id!==s.widget.id&&go(id)}><Icon size={15}/>{title}</button>)}
      </div>
      <dialog ref={modal} aria-label="کاتالوگ ویجت‌ها" className="ws-library" onClose={() => show(null)}>
        <div className="pb-card-head">
          <h3>{sample ? 'پیش‌نمایش قالب' : mode === 'packs' ? 'پک‌های صحنه آماده' : 'انتخاب ویجت'}</h3>
          <button className="pb-icon-btn" aria-label="بستن" onClick={() => modal.current?.close()}>
            <X />
          </button>
        </div>
        {sample ? (
          <QuickView widget={sample} open={() => go(sample.id)} close={() => show(null)} />
        ) : (
          <>
            <SegmentedTabs
              ariaLabel="نوع کاتالوگ"
              layoutId="widget-catalog-mode"
              value={mode}
              onChange={setMode}
              items={[
                { id: 'widgets', label: 'ویجت‌ها', icon: LayoutGrid, count: widgets.length },
                { id: 'packs', label: 'پک‌های صحنه', icon: Sparkles, count: SCENE_PACKS.length },
              ]}
            />
            <label className="ws-search">
              <Search />
              <input
                className="glass-input"
                value={query}
                onChange={(e) => find(e.target.value)}
                placeholder={mode === 'packs' ? 'جست‌وجو در پک‌های صحنه…' : 'جست‌وجو در ویجت‌ها…'}
              />
            </label>
            {mode === 'packs' ? (
              <div className="ws-pack-grid">
                {shownPacks.map((pack) => (
                  <article key={pack.id} className="ws-pack-card">
                    <div
                      className="ws-pack-preview"
                      style={{
                        background: pack.preview.bg,
                        borderColor: pack.preview.accent,
                        color: pack.preview.text,
                      }}
                    >
                      <span
                        className="ws-pack-bar"
                        style={{ background: pack.preview.accent, width: '58%' }}
                      />
                      <div className="ws-pack-row">
                        <i style={{ background: pack.preview.surface, borderColor: `${pack.preview.accent}66` }} />
                        <i style={{ background: pack.preview.surface, borderColor: `${pack.preview.accent}66` }} />
                      </div>
                      <span className="ws-pack-count" style={{ background: pack.preview.accent, color: pack.preview.bg }}>
                        {digits(pack.items.length)} ویجت هماهنگ
                      </span>
                    </div>
                    <strong>{pack.nameFa}</strong>
                    <small>{pack.descriptionFa}</small>
                    <AmberButton onClick={() => applyPack(pack)}>
                      <Sparkles size={14} />
                      پیش‌نمایش روی بوم
                    </AmberButton>
                  </article>
                ))}
                {!shownPacks.length && <small>پک صحنه‌ای با این عبارت پیدا نشد.</small>}
              </div>
            ) : (
              <>
                <div className="pb-segmented ws-categories" role="group" aria-label="دسته‌بندی ویجت‌ها">
                  {['', ...groups].map((g) => (
                    <button
                      type="button"
                      key={g}
                      aria-pressed={group === g}
                      onClick={() => filter(g)}
                    >
                      {g || 'همه'}
                    </button>
                  ))}
                </div>
                <div className="ws-cards">
                  {shown.map((w) => {
                    const Icon = variants[w.id] || icons[Number(w.id.slice(1, 3))] || LayoutGrid;
                    return (
                      <div key={w.id} className="ws-card-item">
                        <button data-widget={w.id} onClick={() => go(w.id)}>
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
          </>
        )}
      </dialog>
    </div>
  );
}
