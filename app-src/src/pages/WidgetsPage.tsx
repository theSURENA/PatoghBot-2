import React, { useMemo, useRef, useState } from 'react';
import { Check, Copy, Layers, Move, RefreshCw, Search } from 'lucide-react';
import { usePatogh } from '../context/PatoghContext';
import type { WidgetItem, WidgetThemePack } from '../types/patogh';
import { buildObsOverlayUrl, formatFaNumber } from '../utils/formatters';
import { WidgetRenderer } from '../components/widgets/WidgetRenderer';
import { Bdi } from '../components/ui/Bdi';
import { GlassButton, GlassCard } from '../components/ui/GlassPrimitives';
import { SwitchToggle } from '../components/ui/SwitchToggle';

const THEME_PACKS: Array<{
  id: WidgetThemePack;
  label: string;
  accent: string;
  swatch: string;
}> = [
  { id: 'amber-glass', label: 'شیشه‌ی کهربایی', accent: '#F5B544', swatch: '#F5B544' },
  { id: 'purple-glass', label: 'بنفش آرام', accent: '#8B7CF6', swatch: '#8B7CF6' },
  { id: 'minimal-dark', label: 'تیره مینیمال', accent: '#FFC966', swatch: '#1E1A2A' },
  { id: 'warm-light', label: 'روشن کرمی', accent: '#A36600', swatch: '#F3EFE6' },
];

export function WidgetsPage() {
  const { widgets, updateWidget, regenerateWidgetToken, showToast } = usePatogh();
  const [category, setCategory] = useState<'همه' | WidgetItem['category']>('همه');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string>(widgets[0]?.id ?? '');
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [confirmRegen, setConfirmRegen] = useState(false);

  const stageRef = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState(false);

  const filteredWidgets = useMemo(() => {
    const q = search.trim().toLowerCase();
    return widgets.filter((w) => {
      if (category !== 'همه' && w.category !== category) return false;
      if (q && !w.name.toLowerCase().includes(q) && !w.description.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [category, search, widgets]);

  const selected = widgets.find((w) => w.id === selectedId) ?? widgets[0];
  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'https://patoghbot-2.fly.dev';
  const obsUrl = selected && selected.obsToken ? buildObsOverlayUrl(origin, selected.serverType || selected.kind, selected.obsToken) : '';

  const handleCopyUrl = () => {
    if (navigator.clipboard && obsUrl) {
      void navigator.clipboard.writeText(obsUrl);
    }
    setCopiedUrl(true);
    showToast('لینک اختصاصی Browser Source ویجت کپی شد.', 'success');
    setTimeout(() => setCopiedUrl(false), 1800);
  };

  const handleStagePointer = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging || !stageRef.current || !selected) return;
    const rect = stageRef.current.getBoundingClientRect();
    const xPct = Math.max(4, Math.min(72, Math.round(((e.clientX - rect.left) / rect.width) * 100)));
    const yPct = Math.max(4, Math.min(72, Math.round(((e.clientY - rect.top) / rect.height) * 100)));
    updateWidget(selected.id, { positionX: xPct, positionY: yPct });
  };

  return (
    <div className="space-y-6">
      {/* Category Filters & Search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(['همه', 'چت و پیام', 'دونیت و هدف', 'تعامل و بازی', 'اطلاعات و دکور'] as const).map(
            (cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors ${
                  category === cat ? 'amber-cta' : 'glass-btn text-[var(--text-secondary)]'
                }`}
              >
                {cat}
              </button>
            )
          )}
        </div>

        <div className="relative w-full md:w-64">
          <Search className="w-4 h-4 text-[var(--text-muted)] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="جستجو بین ویجت‌ها..."
            className="glass-input w-full rounded-full pr-10 pl-4 py-2 text-xs"
          />
        </div>
      </div>

      {/* Main Split: 24-Widget Gallery + Live Interactive Editor */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* 24 Widgets Grid */}
        <div className="xl:col-span-5 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-1 gap-3 max-h-[820px] overflow-y-auto pl-1">
          {filteredWidgets.length === 0 && (
            <div className="glass-card p-6 text-center space-y-2 sm:col-span-2 xl:col-span-1">
              <p className="text-sm font-bold text-[var(--text-primary)]">هنوز ویجتی ساخته نشده</p>
              <p className="text-xs text-[var(--text-secondary)] leading-6">
                از بخش ویجت‌های داشبورد یک ویجت بسازید تا اینجا با لینک اختصاصی OBS نمایش داده شود.
              </p>
              <a href="/widgets/" className="amber-cta inline-flex px-4 py-2 rounded-full text-xs font-bold">ساخت ویجت</a>
            </div>
          )}
          {filteredWidgets.map((w) => {
            const isSelected = w.id === selected?.id;
            return (
              <button
                key={w.id}
                type="button"
                onClick={() => {
                  setSelectedId(w.id);
                  setConfirmRegen(false);
                }}
                className={`text-right glass-card p-3.5 space-y-2.5 transition-all ${
                  isSelected ? 'border-[#F5B544] shadow-[0_0_24px_-10px_rgba(245,181,68,0.55)]' : ''
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-[var(--text-primary)]">{w.name}</span>
                  <span className="px-2 py-0.5 rounded-full bg-[var(--bg-elevated)] text-[10px] text-[var(--text-muted)]">
                    {w.category}
                  </span>
                </div>
                <p className="text-[11px] text-[var(--text-secondary)] line-clamp-2">{w.description}</p>
                <div className="pointer-events-none">
                  <WidgetRenderer widget={w} compact />
                </div>
              </button>
            );
          })}
        </div>

        {/* Live Editor */}
        {selected && (
          <GlassCard className="xl:col-span-7 space-y-5 xl:sticky xl:top-20">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-extrabold text-[var(--text-primary)] inline-flex items-center gap-2">
                  <Layers className="w-4 h-4 text-[var(--accent-ink)]" />
                  ویرایشگر ویجت: {selected.name}
                </h2>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                  ابعاد پیشنهادی در <Bdi>OBS Browser Source</Bdi>:{' '}
                  <Bdi mono className="text-[var(--accent-ink)] font-bold">
                    {selected.recommendedWidth} × {selected.recommendedHeight}
                  </Bdi>
                </p>
              </div>
              <span className="text-[11px] text-[var(--text-muted)] inline-flex items-center gap-1">
                <Move className="w-3.5 h-3.5 text-[var(--accent-ink)]" />
                برای جابه‌جایی روی صحنه بکشید
              </span>
            </div>

            {/* Interactive Stream Backdrop Stage with Drag-to-Reposition */}
            <div
              ref={stageRef}
              onPointerMove={handleStagePointer}
              onPointerUp={() => setDragging(false)}
              onPointerLeave={() => setDragging(false)}
              className="relative aspect-video rounded-[20px] overflow-hidden border border-[var(--border-strong)] select-none"
              style={{
                background:
                  'radial-gradient(circle at 20% 25%, rgba(245,181,68,0.16), transparent 45%), radial-gradient(circle at 80% 75%, rgba(139,124,246,0.2), transparent 52%), #0F0C18',
              }}
            >
              <div className="absolute top-3 right-3 text-[10px] text-white/45">
                موقعیت: {formatFaNumber(selected.positionX)}٪ از چپ ·{' '}
                {formatFaNumber(selected.positionY)}٪ از بالا
              </div>

              <div
                onPointerDown={() => setDragging(true)}
                className="absolute cursor-grab active:cursor-grabbing w-[280px] sm:w-[320px] max-w-[85%]"
                style={{
                  left: `${selected.positionX}%`,
                  top: `${selected.positionY}%`,
                }}
              >
                <WidgetRenderer widget={selected} />
              </div>
            </div>

            {/* 1-Click Theme Packs */}
            <div className="space-y-2">
              <div className="text-xs font-bold text-[var(--text-primary)]">
                بسته‌های تم شیشه‌ای (یک کلیک)
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {THEME_PACKS.map((tp) => (
                  <button
                    key={tp.id}
                    type="button"
                    onClick={() =>
                      updateWidget(selected.id, {
                        themePack: tp.id,
                        accentColor: tp.accent,
                      })
                    }
                    className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 border transition-colors ${
                      selected.themePack === tp.id
                        ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--accent-ink)]'
                        : 'glass-panel border-[var(--border-subtle)] text-[var(--text-secondary)]'
                    }`}
                  >
                    <span
                      className="w-3.5 h-3.5 rounded-full border border-white/25 shrink-0"
                      style={{ backgroundColor: tp.swatch }}
                    />
                    <span className="truncate">{tp.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Sliders: Opacity, Blur, Radius, Font Size + Sound/GIF */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <label className="block text-[var(--text-secondary)] mb-1">
                  شفافیت پس‌زمینه: {formatFaNumber(selected.glassOpacity)}٪
                </label>
                <input
                  type="range"
                  min={25}
                  max={95}
                  value={selected.glassOpacity}
                  onChange={(e) =>
                    updateWidget(selected.id, { glassOpacity: Number(e.target.value) })
                  }
                  className="w-full accent-[#F5B544]"
                />
              </div>

              <div>
                <label className="block text-[var(--text-secondary)] mb-1">
                  مقدار بلور شیشه: {formatFaNumber(selected.blurPx)} پیکسل
                </label>
                <input
                  type="range"
                  min={0}
                  max={32}
                  value={selected.blurPx}
                  onChange={(e) => updateWidget(selected.id, { blurPx: Number(e.target.value) })}
                  className="w-full accent-[#F5B544]"
                />
              </div>

              <div>
                <label className="block text-[var(--text-secondary)] mb-1">
                  گردی گوشه‌ها: {formatFaNumber(selected.radius)} پیکسل
                </label>
                <input
                  type="range"
                  min={6}
                  max={32}
                  value={selected.radius}
                  onChange={(e) => updateWidget(selected.id, { radius: Number(e.target.value) })}
                  className="w-full accent-[#F5B544]"
                />
              </div>

              <div>
                <label className="block text-[var(--text-secondary)] mb-1">
                  اندازه‌ی قلم: {formatFaNumber(selected.fontSize)} پیکسل
                </label>
                <input
                  type="range"
                  min={11}
                  max={22}
                  value={selected.fontSize}
                  onChange={(e) => updateWidget(selected.id, { fontSize: Number(e.target.value) })}
                  className="w-full accent-[#F5B544]"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-6 text-xs">
              <div className="flex items-center gap-2.5">
                <SwitchToggle
                  checked={selected.soundEnabled}
                  onChange={() =>
                    updateWidget(selected.id, { soundEnabled: !selected.soundEnabled })
                  }
                  label="پخش صدا"
                />
                <span>پخش افکت صوتی ویجت</span>
              </div>
              <div className="flex items-center gap-2.5">
                <SwitchToggle
                  checked={selected.gifEnabled}
                  onChange={() => updateWidget(selected.id, { gifEnabled: !selected.gifEnabled })}
                  label="پخش GIF"
                />
                <span>نمایش تصویر یا GIF همراه</span>
              </div>
            </div>

            {/* Private OBS Token URL + Regenerate Warning */}
            <div className="glass-panel rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-bold text-[var(--text-primary)]">
                  لینک اختصاصی <Bdi>OBS Browser Source</Bdi> (فقط خواندنی)
                </span>
                <span className="text-[11px] text-[var(--text-muted)]">
                  این لینک را فقط در OBS خودتان بگذارید
                </span>
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  readOnly
                  dir="ltr"
                  value={obsUrl || 'لینک خصوصی است؛ برای دیدن لینک تازه، توکن جدید بسازید'}
                  className="glass-input flex-1 rounded-xl px-3 py-2 text-xs font-mono text-left"
                />
                <GlassButton onClick={handleCopyUrl} className="text-xs">
                  {copiedUrl ? <Check className="w-3.5 h-3.5 text-[var(--success)]" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedUrl ? 'کپی شد' : 'کپی لینک'}
                </GlassButton>
              </div>

              {!confirmRegen ? (
                <button
                  type="button"
                  onClick={() => setConfirmRegen(true)}
                  className="text-[11px] text-[var(--text-muted)] hover:text-[#F5B544] inline-flex items-center gap-1"
                >
                  <RefreshCw className="w-3 h-3" />
                  تولید توکن جدید (در صورت لو رفتن لینک)
                </button>
              ) : (
                <div className="rounded-xl p-3 bg-[var(--danger-soft)] border border-[var(--danger-border)] flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-[var(--danger)]">
                    با ساخت توکن جدید، لینک فعلی درون OBS از کار می‌افتد. مطمئن هستید؟
                  </span>
                  <div className="flex items-center gap-2">
                    <GlassButton
                      onClick={() => {
                        regenerateWidgetToken(selected.id);
                        setConfirmRegen(false);
                      }}
                      className="min-h-[32px] px-3 py-1 text-[11px] text-[var(--danger)]"
                    >
                      بله، بازتولید شود
                    </GlassButton>
                    <button
                      type="button"
                      onClick={() => setConfirmRegen(false)}
                      className="text-[11px] text-[var(--text-muted)] px-2"
                    >
                      انصراف
                    </button>
                  </div>
                </div>
              )}
            </div>
          </GlassCard>
        )}
      </div>
    </div>
  );
}
