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
} from 'lucide-react';
import { usePatogh } from '../context/PatoghContext';
import type { ObsDockLayout, WidgetThemePack } from '../types/patogh';
import { buildObsMonitorUrl, formatFaNumber } from '../utils/formatters';
import { Bdi } from '../components/ui/Bdi';
import { AmberButton, GlassButton, GlassCard } from '../components/ui/GlassPrimitives';
import { SwitchToggle } from '../components/ui/SwitchToggle';
import { ObsMonitorDockPreview } from './ObsMonitorDockPage';

const DOCK_THEMES: Array<{ id: WidgetThemePack; label: string }> = [
  { id: 'amber-glass', label: 'شیشه‌ای کهربایی' },
  { id: 'purple-glass', label: 'شیشه‌ای یاسی' },
  { id: 'minimal-dark', label: 'مشکی مینیمال' },
  { id: 'warm-light', label: 'روشن گرم' },
];

const DOCK_ACCENTS = ['#F5B544', '#FFC966', '#8B7CF6', '#34D399', '#60A5FA'];

const DOCK_LAYOUTS: Array<{ id: ObsDockLayout; label: string }> = [
  { id: 'chat-top', label: 'چت بالا + هدف و رویداد پایین' },
  { id: 'goal-top', label: 'هدف دونیت بالا + چت وسط' },
  { id: 'compact-split', label: 'خلاصه بالا + چت پایین' },
  { id: 'chat-only', label: 'فقط چت سریع (داک باریک)' },
];

export function DockBuilder() {
  const { connections, obsDockConfig, updateObsDockConfig, rotateMonitorToken, session, showToast } = usePatogh();
  const [copiedMon, setCopiedMon] = useState(false);
  const [previewWidth, setPreviewWidth] = useState<300 | 360 | 420>(360);

  const effectivePreviewWidth =
    previewWidth === 300 || previewWidth === 360 || previewWidth === 420 ? previewWidth : 360;

  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'https://patoghbot-2.fly.dev';
  const monitorUrl = !connections.obsMonitorToken || session.isDemo ? '' : buildObsMonitorUrl(origin, connections.obsMonitorToken, obsDockConfig);

  const copyMonitorUrl = async () => {
    if (!monitorUrl) return;
    try { await navigator.clipboard.writeText(monitorUrl); }
    catch { return showToast('کپی نشد. لینک را دستی کپی کنید.', 'error'); }
    setCopiedMon(true);
    showToast('لینک شخصی‌سازی‌شده‌ی داک OBS کپی شد.', 'success');
    setTimeout(() => setCopiedMon(false), 1800);
  };

  return (
      <GlassCard className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-extrabold text-[var(--text-primary)] inline-flex items-center gap-2">
              <Monitor className="w-4 h-4 text-[var(--accent-ink)]" />
              طراحی و پیش‌نمایش داک مانیتور <Bdi>OBS و Melt</Bdi>
            </h2>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              پیش از کپی کردن لینک، تم، رنگ کهربایی، اندازه‌ی متن، چیدمان چت و بخش‌های داک را شخصی‌سازی کنید.
            </p>
          </div>
          <p className="text-xs leading-6">لینک خصوصی را در داک مرورگر OBS یا پنل وب Melt وارد کنید. دارندهٔ لینک امکان ارسال پیام دارد. آن را روی تصویر پخش نگذارید.</p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Customizer Controls */}
          <div className="lg:col-span-7 space-y-4">
            <div className="glass-panel rounded-2xl p-4 space-y-4">
              <div className="text-xs font-extrabold text-[var(--text-primary)] inline-flex items-center gap-2">
                <Palette className="w-4 h-4 text-[var(--accent-ink)]" />
                ظاهر، رنگ و تایپوگرافی داک
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {DOCK_THEMES.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => updateObsDockConfig({ theme: t.id })}
                    className={`px-2.5 py-2 rounded-xl text-[11px] font-bold border transition-all ${
                      obsDockConfig.theme === t.id
                        ? 'amber-cta border-transparent'
                        : 'glass-panel border-[var(--border-subtle)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span className="text-xs text-[var(--text-secondary)]">رنگ تاکید:</span>
                  {DOCK_ACCENTS.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => updateObsDockConfig({ accentColor: hex })}
                      className={`w-6 h-6 rounded-full border-2 transition-transform ${
                        obsDockConfig.accentColor === hex
                          ? 'scale-110 border-white'
                          : 'border-transparent opacity-80'
                      }`}
                      style={{ backgroundColor: hex }}
                      aria-label={`انتخاب رنگ ${hex}`}
                    />
                  ))}
                </div>

                <div className="flex items-center gap-2 text-xs">
                  <span className="text-[var(--text-secondary)]">اندازه‌ی متن:</span>
                  <input
                    type="range"
                    min={11}
                    max={18}
                    value={obsDockConfig.fontSize}
                    onChange={(e) => updateObsDockConfig({ fontSize: Number(e.target.value) })}
                    className="accent-[#F5B544] w-24"
                  />
                  <span className="font-bold text-[var(--accent-ink)] tabular-nums">
                    {formatFaNumber(obsDockConfig.fontSize)}px
                  </span>
                </div>
              </div>
            </div>

            <div className="glass-panel rounded-2xl p-4 space-y-3.5">
              <div className="text-xs font-extrabold text-[var(--text-primary)] inline-flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-[var(--accent-ink)]" />
                چیدمان و روشن/خاموش بخش‌های داک
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {DOCK_LAYOUTS.map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => updateObsDockConfig({ layout: l.id })}
                    className={`px-3 py-2 rounded-xl text-xs font-bold text-right border transition-all ${
                      obsDockConfig.layout === l.id
                        ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--accent-ink)]'
                        : 'glass-panel border-[var(--border-subtle)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {l.label}
                  </button>
                ))}
              </div>

              <BadgePicker/>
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
                    className="rounded-xl bg-[var(--bg-elevated)] px-3 py-2 flex items-center justify-between gap-2"
                  >
                    <span className="text-[var(--text-primary)]">{toggle.label}</span>
                    <SwitchToggle
                      checked={obsDockConfig[toggle.key]}
                      onChange={() =>
                        updateObsDockConfig({ [toggle.key]: !obsDockConfig[toggle.key] })
                      }
                      label={toggle.label}
                    />
                  </label>
                ))}
              </div>
            </div>

            {/* Generated URL Copy Bar */}
            <div className="space-y-2">
              <div className="text-xs font-bold text-[var(--text-secondary)]">
                لینک اختصاصی داک OBS (همراه با تنظیمات بالا):
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  readOnly
                  dir="ltr"
                  placeholder={session.isDemo ? 'پیش‌نمایش بدون لینک واقعی' : 'لینک خصوصی در دسترس نیست'}
                  value={monitorUrl}
                  className="glass-input flex-1 min-w-0 rounded-xl px-3 py-2 text-xs font-mono text-left"
                />
                <AmberButton disabled={!monitorUrl} onClick={copyMonitorUrl} className="text-xs shrink-0">
                  {copiedMon ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedMon ? 'کپی شد' : 'کپی لینک داک'}
                </AmberButton>
                <GlassButton disabled={!monitorUrl} onClick={() => { if (confirm('با ساخت لینک تازه، لینک قبلی از کار می‌افتد. ادامه می‌دهید؟')) rotateMonitorToken(); }} className="text-xs shrink-0">
                  <RefreshCw className="w-3.5 h-3.5" />
                  چرخش توکن
                </GlassButton>
              </div>
            </div>
          </div>

          {/* Live Narrow OBS Dock Preview */}
          <div className="lg:col-span-5 flex flex-col items-center gap-3">
            <div className="flex items-center justify-between w-full text-xs">
              <span className="font-bold text-[var(--text-primary)]">
                پیش‌نمایش زنده (مناسب داک OBS):
              </span>
              <div className="flex items-center gap-1">
                {([300, 360, 420] as const).map((w) => (
                  <button
                    key={w}
                    type="button"
                    onClick={() => setPreviewWidth(w as never)}
                    className={`px-2 py-0.5 rounded-lg text-[10px] font-bold ${
                      effectivePreviewWidth === w
                        ? 'amber-cta'
                        : 'glass-panel text-[var(--text-secondary)]'
                    }`}
                  >
                    {formatFaNumber(w)}px
                  </button>
                ))}
              </div>
            </div>

            <div className="w-full flex justify-center overflow-x-auto pb-1">
              <ObsMonitorDockPreview
                config={obsDockConfig}
                embedded
                maxWidthPx={effectivePreviewWidth}
              />
            </div>
          </div>
        </div>

      </GlassCard>
  );
}

export function DockDialog() {
  const ref = React.useRef<HTMLDialogElement>(null);
  const [open,setOpen] = useState(false);
  return <>
    <button className="glass-btn rounded-full text-xs px-3 py-2" onClick={() => {
      setOpen(true);
      ref.current?.showModal();
    }}>ساخت داک</button>
    <dialog dir="rtl" ref={ref} onClose={() => setOpen(false)}
      className="m-auto w-[min(96vw,1100px)] max-h-[90dvh] rounded-3xl bg-[var(--bg-canvas)] text-[var(--text-primary)] backdrop:bg-black/70 backdrop:backdrop-blur-lg">
      <div className="sticky top-0 z-20 bg-[var(--bg-canvas)] p-3">
        <button className="amber-cta px-4 py-2 rounded-full text-xs" onClick={() => ref.current?.close()}>بازگشت به اتاق کنترل</button>
      </div>
      {open && <><ToastViewport/><DockBuilder/></>}
    </dialog>
  </>;
}
