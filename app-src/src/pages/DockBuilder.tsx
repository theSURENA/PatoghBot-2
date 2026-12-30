import { PrivateInput } from '../components/PrivateInput';
import { ToastViewport } from '../components/ui/ToastViewport';
import { BadgePicker } from '../components/chat/Badges';
import React, { useState } from 'react';
import {
  Check,
  Copy,
  Monitor,
  Palette,
  RefreshCw,
  SlidersHorizontal,
  Type,
  Undo2,
  LayoutPanelTop,
} from 'lucide-react';
import { usePatogh } from '../context/PatoghContext';
import type { ObsDockLayout, ObsDockConfig } from '../types/patogh';
import { buildObsMonitorUrl, formatFaNumber } from '../utils/formatters';
import { AmberButton, GlassButton, GlassCard, SegmentedTabs } from '../components/ui/GlassPrimitives';
import { SwitchToggle } from '../components/ui/SwitchToggle';
import { ObsMonitorDockPreview } from './ObsMonitorDockPage';
import { DOCK_PALETTES, readableDockColor } from './dockPalette';

const DOCK_THEMES: Array<{ id: ObsDockConfig['theme']; label: string; accent: string }> = [
  { id: 'amber-glass', label: 'شیشه‌ای کهربایی', accent: '#F5B544' },
  { id: 'purple-glass', label: 'شیشه‌ای یاسی', accent: '#B3A3FF' },
  { id: 'minimal-dark', label: 'مشکی مینیمال', accent: '#E2E8F0' },
  { id: 'warm-light', label: 'روشن گرم', accent: '#934512' },
  { id: 'ocean', label: 'آبی اعماق', accent: '#63D7FF' },
  { id: 'forest', label: 'سبز جنگلی', accent: '#80EBB4' },
  { id: 'sakura', label: 'شکوفه', accent: '#FFA2CC' },
  { id: 'contrast', label: 'کنتراست بالا', accent: '#FFEA36' },
  { id: 'paper', label: 'کاغذ آبی', accent: '#084B8C' },
  { id: 'terminal', label: 'ترمینال', accent: '#A9FF76' },
  { id: 'telegram-night', label: 'تلگرام شب', accent: DOCK_PALETTES['telegram-night'].accent },
  { id: 'graphite-warm', label: 'گرافیت گرم', accent: DOCK_PALETTES['graphite-warm'].accent },
  { id: 'sage-matte', label: 'سبز مریم‌گلی', accent: DOCK_PALETTES['sage-matte'].accent },
];

const DOCK_ACCENTS = ['#ACF3DB', '#F5B544', '#F3EBD6', '#8B7CF6', '#34D399', '#60A5FA', ...(['telegram-night','graphite-warm','sage-matte'] as const).map(t=>DOCK_PALETTES[t].accent)];

const DOCK_LAYOUTS: Array<{ id: ObsDockLayout; label: string }> = [
  { id: 'chat-top', label: 'چت بالا + هدف و رویداد پایین' },
  { id: 'goal-top', label: 'هدف دونیت بالا + چت وسط' },
  { id: 'compact-split', label: 'خلاصه بالا + چت پایین' },
  { id: 'chat-only', label: 'فقط چت سریع (داک باریک)' },
];

export function DockBuilder({ inDialog = false }: { inDialog?: boolean }) {
  const {
    connections,
    obsDockConfig,
    updateObsDockConfig: apply,
    setPage,
    rotateMonitorToken,
    session,
    showToast,
  } = usePatogh();
  const [tab, select] = useState('style');
  const [history, remember] = useState<ObsDockConfig[]>([]);
  const [initial] = useState(obsDockConfig);
  const updateObsDockConfig = (patch: Partial<ObsDockConfig>) => {
    remember((prev) => [...prev.slice(-29), obsDockConfig]);
    setCopiedMon(false);
    apply(patch);
  };
  const [guide, openGuide] = useState('');
  const [copiedMon, setCopiedMon] = useState(false);
  const [previewWidth, setPreviewWidth] = useState<300 | 360 | 420>(360);

  const effectivePreviewWidth =
    previewWidth === 300 || previewWidth === 360 || previewWidth === 420 ? previewWidth : 360;

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://patoghbot.ir';
  const monitorUrl =
    !connections.obsMonitorToken || session.isDemo
      ? ''
      : buildObsMonitorUrl(origin, connections.obsMonitorToken, obsDockConfig);

  const copyMonitorUrl = async () => {
    if (!monitorUrl) return;
    try {
      await navigator.clipboard.writeText(monitorUrl);
    } catch {
      return showToast('کپی نشد. لینک را دستی کپی کنید.', 'error');
    }
    setCopiedMon(true);
    showToast('لینک شخصی‌سازی‌شده‌ی داک OBS کپی شد.', 'success');
    setTimeout(() => setCopiedMon(false), 1800);
  };

  return (
    <div className="dock-workbench">
      <div className="pb-toolbar db-toolbar">
        <div className="flex flex-wrap gap-2">
          {['OBS', 'Meld Studio'].map((app) => (
            <GlassButton key={app} onClick={() => openGuide(app)}>
              راهنمای تصویری {app}
            </GlassButton>
          ))}
          {guide && (
            <dialog
              ref={(d) => {
                if (d && !d.open) d.showModal();
              }}
              onClose={() => openGuide('')}
              dir="rtl"
              className="m-auto max-w-[94vw] w-[460px] rounded-3xl p-6 border border-[var(--glass-border-strong)] bg-[var(--bg-canvas)] text-[var(--text-primary)] backdrop:bg-black/70"
            >
              <div className="pb-card-head">
                <h2>نصب داک در {guide}</h2>
              </div>
              <ol className="space-y-4 my-5 text-sm leading-7">
                <li>۱. لینک خصوصی داک را از همین صفحه کپی کنید.</li>
                <li>
                  ۲.{' '}
                  {guide === 'OBS'
                    ? 'از منوی Docks گزینهٔ Custom Browser Docks را بزنید.'
                    : 'در چیدمان محیط کار، یک پنل مرورگر وب اضافه کنید. اگر نسخهٔ شما پنل وب ندارد، داک را در پنجرهٔ مرورگر کنار برنامه بگذارید.'}
                  <div
                    aria-hidden
                    dir="ltr"
                    className="mt-2 rounded-xl overflow-hidden border border-white/20 text-xs"
                  >
                    <div className="p-2 bg-white/10">
                      {guide}　›　{guide === 'OBS' ? 'Docks　›　Custom Browser Docks' : 'Layout　›　Web'}
                    </div>
                    <div className="flex gap-2 p-3">
                      <span>Patogh</span>
                      <span className="flex-1 bg-black/50 text-[var(--accent-ink)] px-2 rounded">
                        URL　••••••
                      </span>
                      <span>✓</span>
                    </div>
                  </div>
                </li>
                <li>
                  ۳. نام و لینک را وارد کنید، ذخیره کنید و داک را کنار پیش‌نمایش بگذارید. آن را به صحنهٔ پخش
                  اضافه نکنید.
                </li>
              </ol>
              <GlassButton onClick={() => openGuide('')}>بازگشت به طراحی داک</GlassButton>
            </dialog>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {!inDialog && <GlassButton onClick={() => setPage('cockpit')}>بازگشت به اتاق کنترل</GlassButton>}
          <GlassButton
            disabled={!history.length}
            onClick={() => {
              if (history.length) {
                apply(history[history.length - 1]);
                remember(history.slice(0, -1));
                setCopiedMon(false);
              }
            }}
          >
            <Undo2 size={15} />
            برگرداندن تغییر آخر
          </GlassButton>
          <GlassButton
            disabled={!history.length}
            onClick={() => {
              apply(initial);
              remember([]);
              setCopiedMon(false);
            }}
          >
            بازگردانی ظاهر هنگام ورود
          </GlassButton>
        </div>
      </div>
      <div className="db-grid">
        {/* Live Narrow OBS Dock Preview */}
        <GlassCard className="pb-dock-demo db-simulator space-y-3">
          <div className="pb-card-head">
            <h2>پیش‌نمایش داک</h2>
            <div className="pb-segmented" role="group" aria-label="پهنای پیش‌نمایش داک">
              {([300, 360, 420] as const).map((w) => (
                <button
                  key={w}
                  type="button"
                  aria-pressed={effectivePreviewWidth === w}
                  onClick={() => setPreviewWidth(w)}
                >
                  {formatFaNumber(w)}px
                </button>
              ))}
            </div>
          </div>

          <div className="db-window">
            <ObsMonitorDockPreview config={obsDockConfig} embedded maxWidthPx={effectivePreviewWidth} />
          </div>
        </GlassCard>
        <div className="db-inspector">
          <GlassCard className="db-editor">
            <SegmentedTabs
              ariaLabel="طراحی داک"
              layoutId={inDialog ? 'dock-inline' : 'dock-editor'}
              value={tab}
              onChange={select}
              items={[
                { id: 'style', label: 'ظاهر', icon: Palette },
                { id: 'layout', label: 'چیدمان', icon: LayoutPanelTop },
                { id: 'text', label: 'متن و نشان‌ها', icon: Type },
              ]}
            />
            {tab === 'style' && (
              <>
                <div className="pb-card-head">
                  <h2>تم داک</h2>
                  <small>{DOCK_THEMES.length.toLocaleString('fa-IR')} تم</small>
                </div>
                <div className="db-swatches">
                  {DOCK_THEMES.map((t) => (
                    <button
                      type="button"
                      key={t.id}
                      aria-pressed={obsDockConfig.theme === t.id}
                      onClick={() => updateObsDockConfig({ theme: t.id, accentColor: t.accent })}
                    >
                      <span
                        aria-hidden
                        style={
                          {
                            '--tone': readableDockColor(t.accent, DOCK_PALETTES[t.id]),
                            '--swatch-action': DOCK_PALETTES[t.id].action ?? readableDockColor(t.accent, DOCK_PALETTES[t.id]),
                            background: DOCK_PALETTES[t.id].card,
                          } as React.CSSProperties
                        }
                      >
                        <i />
                        <i />
                        <i />
                        {obsDockConfig.theme === t.id && <Check size={17} />}
                      </span>
                      {t.label}
                    </button>
                  ))}
                </div>
                <small className="db-hint">رنگ متن و دکمه‌ها برای خوانایی با پس‌زمینهٔ هر تم تنظیم می‌شود؛ رنگ دلخواه شما حفظ خواهد شد.</small>
                <div className="db-accents">
                  <label>
                    رنگ تأکید
                    <input
                      type="color"
                      aria-label="رنگ دلخواه"
                      value={obsDockConfig.accentColor}
                      onChange={(e) => updateObsDockConfig({ accentColor: e.target.value })}
                    />
                  </label>
                  {DOCK_ACCENTS.map((hex) => (
                    <button
                      type="button"
                      key={hex}
                      style={{ backgroundColor: hex }}
                      aria-label={'انتخاب رنگ ' + hex}
                      aria-pressed={obsDockConfig.accentColor === hex}
                      onClick={() => updateObsDockConfig({ accentColor: hex })}
                    />
                  ))}
                </div>
              </>
            )}
            {tab === 'layout' && (
              <>
                <div className="pb-card-head">
                  <h2>ترتیب بخش‌ها</h2>
                </div>
                <div className="db-layouts">
                  {DOCK_LAYOUTS.map((l, i) => (
                    <button
                      key={l.id}
                      aria-pressed={l.id === obsDockConfig.layout}
                      onClick={() => updateObsDockConfig({ layout: l.id })}
                    >
                      <span aria-hidden>
                        {[
                          ['chat', 'goal', 'events'],
                          ['goal', 'chat', 'events'],
                          ['goal', 'events', 'chat'],
                          ['chat'],
                        ][i].map((key) => (
                          <i key={key} data-section={key} />
                        ))}
                      </span>
                      {l.label}
                    </button>
                  ))}
                </div>
                {obsDockConfig.layout === 'chat-only' && (
                  <p className="db-hint">در چیدمان باریک، رویدادها و هدف پنهان می‌مانند.</p>
                )}
              </>
            )}
            {tab === 'text' && (
              <>
                <div className="pb-card-head">
                  <h2>خوانایی پیام‌ها</h2>
                </div>
                <label className="db-size">
                  اندازهٔ متن{' '}
                  <input
                    type="range"
                    min={11}
                    max={18}
                    value={obsDockConfig.fontSize}
                    onChange={(e) => updateObsDockConfig({ fontSize: +e.target.value })}
                  />
                  <bdi>{formatFaNumber(obsDockConfig.fontSize)} px</bdi>
                </label>
                <div className="db-type">
                  <label className="inline-flex items-center gap-2">
                    قلم چت{' '}
                    <select
                      className="glass-input min-h-[38px] px-3 py-2"
                      value={obsDockConfig.family || 'dastkhat'}
                      onChange={(e) =>
                        updateObsDockConfig({ family: e.target.value as typeof obsDockConfig.family })
                      }
                    >
                      <option value="dastkhat">دست‌خط</option>
                      <option value="system">سیستم</option>
                      <option value="serif">سریف</option>
                    </select>
                  </label>
                  <label className="inline-flex items-center gap-2">
                    فاصلهٔ سطرها {formatFaNumber(obsDockConfig.lineHeight || 1.75)}{' '}
                    <input
                      type="range"
                      min="1.25"
                      max="2.4"
                      step=".05"
                      value={obsDockConfig.lineHeight || 1.75}
                      onChange={(e) => updateObsDockConfig({ lineHeight: +e.target.value })}
                    />
                  </label>
                  <label className="inline-flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={!!obsDockConfig.bold}
                      onChange={(e) => updateObsDockConfig({ bold: e.target.checked })}
                    />{' '}
                    ضخیم
                  </label>
                </div>
                <BadgePicker onUpdate={updateObsDockConfig} />
              </>
            )}
            {tab === 'layout' && (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                  {[
                    { key: 'showHeader' as const, label: 'نمایش نوار عنوان و بیننده' },
                    { key: 'showPinned' as const, label: 'نمایش پیام پین‌شده' },
                    { key: 'showGoal' as const, label: 'نمایش نوار هدف دونیت' },
                    { key: 'showEvents' as const, label: 'نمایش آخرین رویدادها' },
                    { key: 'showComposer' as const, label: 'کادر ارسال پیام سریع' },
                    { key: 'showBadges' as const, label: 'بج‌های استریمر، ماد و بات' },
                  ].map((toggle) => (
                    <label
                      key={toggle.key}
                      className="glass-panel px-3.5 py-2.5 flex items-center justify-between gap-2"
                    >
                      <span className="text-[var(--text-primary)]">{toggle.label}</span>
                      <SwitchToggle
                        disabled={
                          obsDockConfig.layout === 'chat-only' &&
                          ['showGoal', 'showEvents'].includes(toggle.key)
                        }
                        checked={obsDockConfig[toggle.key]}
                        onChange={() => updateObsDockConfig({ [toggle.key]: !obsDockConfig[toggle.key] })}
                        label={toggle.label}
                      />
                    </label>
                  ))}
                </div>
              </>
            )}
          </GlassCard>
          {/* Generated URL Copy Bar */}
          <GlassCard className="space-y-3 db-install">
            <div className="pb-card-head">
              <h2>
                <Monitor className="w-4 h-4" />
                لینک اختصاصی داک OBS
              </h2>
            </div>
            <p className="pb-card-sub">
              این پیش‌نمایش داک فعال را تغییر نمی‌دهد. ظاهر در این مرورگر می‌ماند. برای اعمال تغییرات، لینک را در داک OBS یا پنل وب Meld جایگزین کن.
              دارندهٔ لینک می‌تواند پیام بفرستد. لینک را روی تصویر پخش نگذار.
            </p>
            {session.isDemo ? (
              <p className="db-hint">برای ساخت لینک خصوصی وارد حساب شو.</p>
            ) : (
              <div className="db-links">
                <PrivateInput
                  readOnly
                  dir="ltr"
                  placeholder={session.isDemo ? 'پیش‌نمایش بدون لینک واقعی' : 'لینک خصوصی در دسترس نیست'}
                  value={monitorUrl}
                  className="glass-input flex-1 min-w-0 min-h-[38px] px-3 py-2 text-xs font-mono text-left"
                />
                <AmberButton disabled={!monitorUrl} onClick={copyMonitorUrl} className="shrink-0">
                  {copiedMon ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedMon ? 'کپی شد' : 'کپی لینک داک'}
                </AmberButton>
                <GlassButton
                  disabled={!monitorUrl}
                  onClick={() => {
                    if (confirm('با ساخت لینک تازه، لینک قبلی از کار می‌افتد. ادامه می‌دهید؟'))
                      rotateMonitorToken();
                  }}
                  className="shrink-0"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  چرخش توکن
                </GlassButton>
              </div>
            )}
          </GlassCard>
        </div>
      </div>
    </div>
  );
}

export function DockDialog() {
  const ref = React.useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        className="glass-btn min-h-[38px] px-3.5 py-2 rounded-full text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap"
        onClick={() => {
          setOpen(true);
          ref.current?.showModal();
        }}
      >
        ساخت داک
      </button>
      <dialog
        dir="rtl"
        ref={ref}
        onClose={() => setOpen(false)}
        className="m-auto w-[min(96vw,1100px)] max-h-[90dvh] rounded-3xl bg-[var(--bg-canvas)] text-[var(--text-primary)] backdrop:bg-black/70 backdrop:backdrop-blur-lg"
      >
        <div className="sticky top-0 z-20 bg-[var(--bg-canvas)] p-3">
          <button
            className="amber-cta min-h-[38px] px-4 py-2 rounded-full text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 whitespace-nowrap"
            onClick={() => ref.current?.close()}
          >
            بازگشت به اتاق کنترل
          </button>
        </div>
        {open && (
          <>
            <ToastViewport />
            <DockBuilder inDialog />
          </>
        )}
      </dialog>
    </>
  );
}
