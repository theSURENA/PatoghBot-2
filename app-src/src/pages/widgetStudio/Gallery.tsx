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
  Palette,
  Camera,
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
  Hourglass,
} from 'lucide-react';
import { digits, registry, settings, families, theme } from './registry';
import type { useStudio } from './useStudio';
type Studio = ReturnType<typeof useStudio>;
const widgets = Array.from(registry.values()).filter((w: any) => !w.legacy) as any[];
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
  Camera,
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
const variants = {
  W17a: Hourglass,
  W17b: Coins,
  W17c: Timer,
  W17d: Clock3,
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
const palettes = [theme, ...families];

function QuickView({ widget: w, open, close }) {
  const [palette, setPalette] = useState('inherit'),
    [style, change] = useState('clean');
  const ref = useRef<HTMLIFrameElement>(null);
  const send = () => {
    const config = settings(w.id);
    config.theme = palette;
    config.style = style;
    if (config.options) config.options.sound = 'خاموش';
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
  }, [w, style, palette]);
  return (
    <div className="ws-fields">
      <div className="ws-line">
        <h3>{w.title}</h3>
        <button className="ws-link" onClick={close}>
          بازگشت به فهرست
        </button>
      </div>
      <div className="ws-stage ws-bg-0">
        <iframe title="آزمون محلی قالب" src="/widget-engine/?sandbox=demo" ref={ref} onLoad={send} />
      </div>
      <div className="ws-pair">
        <label>
          تم نمونه
          <select value={palette} onChange={(e) => setPalette(e.target.value)}>
            <option value="inherit">پیش‌فرض</option>
            {palettes.map((p) => (
              <option key={p.slug} value={p.slug}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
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
      </div>
      <small>این نمونه محلی و بی‌صداست. تنظیمات ذخیره‌شدهٔ شما را تغییر نمی‌دهد.</small>
      <div className="ws-pair">
        <button className="ws-button" onClick={send}>
          <Play />
          پخش دوباره
        </button>
        <button className="ws-button ws-primary" onClick={open}>
          باز کردن ویرایشگر
        </button>
      </div>
    </div>
  );
}

export function Gallery({ studio: s, select }: { studio: Studio; select: (id: string) => void }) {
  const modal = useRef<HTMLDialogElement>(null);
  const [query, find] = useState(''),
    [group, filter] = useState(''),
    [sample, show] = useState<any>();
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
      <dialog ref={modal} aria-label="کاتالوگ ویجت‌ها" className="ws-library" onClose={() => show(null)}>
        <div className="ws-line">
          <h2>{sample ? 'پیش‌نمایش قالب' : 'انتخاب ویجت'}</h2>
          <button className="ws-link" aria-label="بستن" onClick={() => modal.current.close()}>
            <X />
          </button>
        </div>
        {sample ? (
          <QuickView widget={sample} open={() => go(sample.id)} close={() => show(null)} />
        ) : (
          <>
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
                        modal.current.scrollTop = 0;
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
