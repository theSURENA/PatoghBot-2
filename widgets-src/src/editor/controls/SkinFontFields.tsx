import React, { useEffect, useState } from 'react';
import { Play, Search } from 'lucide-react';
import { FONT_OPTIONS, ensureFontLoaded } from '../../design-system/fonts';
import { SKINS } from '../../design-system/skins';
import type { AnimationType, PositionAnchor, SkinId } from '../../contract/types';
import { FA } from '../../i18n/fa';
import { hexToRgba } from '../../utils/format';
import { FieldShell, NumberField, SliderField } from './Fields';

export const SkinGalleryField: React.FC<{
  selectedSkin: SkinId;
  customized?: boolean;
  onSelect: (skinId: SkinId) => void;
}> = ({ selectedSkin, customized, onSelect }) => {
  const [query, setQuery] = useState('');
  const filtered = query.trim()
    ? SKINS.filter(
        (s) =>
          s.nameFa.includes(query.trim()) ||
          s.id.toLowerCase().includes(query.trim().toLowerCase()) ||
          s.descriptionFa.includes(query.trim())
      )
    : SKINS;

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[12.5px] font-bold text-[#F2F5F7]">گالری اسکین‌ها (۳۲ طرح)</span>
        {customized && (
          <span className="text-[12px] font-semibold text-[#FFC24B]">{FA.editor.customizedLabel}</span>
        )}
      </div>

      <div className="relative">
        <Search className="w-3.5 h-3.5 text-[#66727F] absolute right-2.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="جستجوی اسکین (مثلاً شیشه‌ای، بلیت، مکانیکی)…"
          className="w-full rounded-lg bg-[#0B0D10] border border-[#232B36] focus:border-[#B5F23D] focus:outline-none pr-8 pl-3 py-1.5 text-[12.5px] text-[#F2F5F7]"
        />
      </div>

      <div className="grid grid-cols-2 gap-2 max-h-[340px] overflow-y-auto pl-1">
        {filtered.map((skin) => {
          const active = skin.id === selectedSkin;
          const colors = skin.design.colors ?? {
            background: '#12161C',
            text: '#F2F5F7',
            accent: '#B5F23D',
            border: '#232B36',
          };
          const radius = Math.min(14, skin.design.shape?.radius ?? 12);
          return (
            <button
              key={skin.id}
              type="button"
              onClick={() => onSelect(skin.id)}
              title={skin.descriptionFa}
              className={`text-right p-2 rounded-xl border transition-all ${
                active
                  ? 'border-[#B5F23D] bg-[#B5F23D]/10 ring-1 ring-[#B5F23D]'
                  : 'border-[#232B36] bg-[#0B0D10] hover:border-[#323D4D]'
              }`}
            >
              {/* Live visual mini-preview of the skin */}
              <div
                className="h-10 w-full mb-1.5 flex items-center justify-between px-2.5 text-[11px] font-bold overflow-hidden"
                style={{
                  backgroundColor: hexToRgba(colors.background, skin.design.colors?.backgroundOpacity ?? 0.92),
                  color: colors.text,
                  borderRadius: `${radius}px`,
                  border: `${Math.max(1, skin.design.shape?.borderWidth ?? 1)}px ${skin.id.startsWith('ticket') ? 'dashed' : 'solid'} ${colors.border}`,
                }}
              >
                <span className="truncate">نمونه</span>
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: colors.accent }}
                />
              </div>
              <div className="text-[12px] font-bold text-[#F2F5F7] truncate">{skin.nameFa}</div>
              <div className="text-[11px] font-mono-code text-[#66727F] truncate">{skin.id}</div>
            </button>
          );
        })}
      </div>
    </div>
  );
};

export const FontField: React.FC<{
  label: string;
  value: string;
  onChange: (fontId: string) => void;
}> = ({ label, value, onChange }) => {
  const [query, setQuery] = useState('');
  const filtered = query.trim()
    ? FONT_OPTIONS.filter((f) => f.label.toLowerCase().includes(query.trim().toLowerCase()))
    : FONT_OPTIONS;

  useEffect(() => {
    ensureFontLoaded(value);
  }, [value]);

  return (
    <FieldShell label={label} helper="فونت انتخاب‌شده به‌صورت تنبل (Lazy) بارگذاری می‌شود">
      <div className="relative mb-1.5">
        <Search className="w-3.5 h-3.5 text-[#66727F] absolute right-2.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="جستجوی فونت فارسی یا لاتین…"
          className="w-full rounded-lg bg-[#0B0D10] border border-[#232B36] focus:border-[#B5F23D] focus:outline-none pr-8 pl-3 py-1.5 text-[12.5px] text-[#F2F5F7]"
        />
      </div>
      <div className="max-h-[210px] overflow-y-auto space-y-1 border border-[#232B36] rounded-lg p-1.5 bg-[#0B0D10]">
        {filtered.map((f) => {
          const active = f.id === value;
          return (
            <button
              key={f.id}
              type="button"
              onMouseEnter={() => ensureFontLoaded(f.id)}
              onClick={() => {
                ensureFontLoaded(f.id);
                onChange(f.id);
              }}
              className={`w-full flex items-center justify-between px-2.5 py-2 rounded-md text-right transition-colors ${
                active ? 'bg-[#B5F23D] text-[#0B0D10] font-bold' : 'text-[#F2F5F7] hover:bg-[#171D26]'
              }`}
              style={{ fontFamily: f.cssFamily }}
            >
              <span className="text-[13px] truncate">{f.label}</span>
              <span className={`text-[11px] shrink-0 ${active ? 'text-[#0B0D10]' : 'text-[#66727F]'}`}>
                {f.category === 'persian' ? 'فارسی' : 'لاتین'}
              </span>
            </button>
          );
        })}
      </div>
    </FieldShell>
  );
};

export const AnimationField: React.FC<{
  label: string;
  value: AnimationType;
  onChange: (anim: AnimationType) => void;
}> = ({ label, value, onChange }) => {
  const [pulseKey, setPulseKey] = useState(0);
  const [demoPhase, setDemoPhase] = useState<'in' | 'rest'>('rest');

  const triggerSample = () => {
    setDemoPhase('in');
    setPulseKey((k) => k + 1);
    setTimeout(() => setDemoPhase('rest'), 40);
  };

  return (
    <FieldShell label={label}>
      <div className="flex items-center gap-2">
        <select
          value={value}
          aria-label={label}
          onChange={(e) => {
            onChange(e.target.value as AnimationType);
            triggerSample();
          }}
          className="flex-1 rounded-lg bg-[#0B0D10] border border-[#232B36] focus:border-[#B5F23D] focus:outline-none px-3 py-2 text-[13px] text-[#F2F5F7] min-h-[42px]"
        >
          {(Object.entries(FA.animations.enter) as Array<[AnimationType, string]>).map(([k, lbl]) => (
            <option key={k} value={k}>
              {lbl}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={triggerSample}
          aria-label={`پخش نمونه ${label}`}
          className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-[#171D26] hover:bg-[#232B36] border border-[#232B36] text-[12.5px] text-[#B5F23D] min-h-[42px]"
        >
          <Play className="w-3.5 h-3.5" />
          نمونه
        </button>
      </div>
      <div className="mt-1.5 h-10 rounded-lg bg-[#0B0D10] border border-[#232B36] flex items-center justify-center overflow-hidden">
        <div
          key={pulseKey}
          className="px-3 py-1 rounded bg-[#B5F23D] text-[#0B0D10] text-[12px] font-bold transition-all duration-300"
          style={{
            opacity: demoPhase === 'in' ? 0 : 1,
            transform:
              demoPhase === 'in'
                ? value === 'slide-right'
                  ? 'translateX(28px)'
                  : value === 'slide-left'
                    ? 'translateX(-28px)'
                    : value === 'slide-up'
                      ? 'translateY(16px)'
                      : value === 'slide-down'
                        ? 'translateY(-16px)'
                        : 'scale(0.75)'
                : 'translate(0) scale(1)',
          }}
        >
          پاتوق‌بات
        </div>
      </div>
    </FieldShell>
  );
};

const ANCHOR_GRID: Array<{ anchor: PositionAnchor; x: number; y: number; label: string }> = [
  { anchor: 'top-right', x: 92, y: 10, label: 'بالا راست' },
  { anchor: 'top-center', x: 50, y: 10, label: 'بالا وسط' },
  { anchor: 'top-left', x: 8, y: 10, label: 'بالا چپ' },
  { anchor: 'center-right', x: 92, y: 50, label: 'وسط راست' },
  { anchor: 'center', x: 50, y: 50, label: 'مرکز' },
  { anchor: 'center-left', x: 8, y: 50, label: 'وسط چپ' },
  { anchor: 'bottom-right', x: 92, y: 88, label: 'پایین راست' },
  { anchor: 'bottom-center', x: 50, y: 88, label: 'پایین وسط' },
  { anchor: 'bottom-left', x: 8, y: 88, label: 'پایین چپ' },
];

export const PositionField: React.FC<{
  position: { xPercent: number; yPercent: number; anchor: PositionAnchor; scale: number };
  onChange: (pos: { xPercent: number; yPercent: number; anchor: PositionAnchor; scale: number }) => void;
}> = ({ position, onChange }) => (
  <div className="space-y-3">
    <FieldShell label="موقعیت سریع (۹ نقطه)">
      <div className="grid grid-cols-3 gap-1.5 bg-[#0B0D10] p-2 rounded-xl border border-[#232B36]">
        {ANCHOR_GRID.map((cell) => {
          const active = position.anchor === cell.anchor;
          return (
            <button
              key={cell.anchor}
              type="button"
              onClick={() => onChange({ ...position, anchor: cell.anchor, xPercent: cell.x, yPercent: cell.y })}
              className={`py-2 px-1 rounded-lg text-[11.5px] font-semibold transition-colors ${
                active
                  ? 'bg-[#B5F23D] text-[#0B0D10]'
                  : 'bg-[#12161C] text-[#9AA7B4] hover:text-[#F2F5F7] hover:bg-[#171D26]'
              }`}
            >
              {cell.label}
            </button>
          );
        })}
      </div>
    </FieldShell>

    <div className="grid grid-cols-2 gap-2.5">
      <NumberField
        label="افقی (X٪)"
        value={Math.round(position.xPercent)}
        min={0}
        max={100}
        unit="٪"
        onChange={(xPercent) => onChange({ ...position, xPercent })}
      />
      <NumberField
        label="عمودی (Y٪)"
        value={Math.round(position.yPercent)}
        min={0}
        max={100}
        unit="٪"
        onChange={(yPercent) => onChange({ ...position, yPercent })}
      />
    </div>

    <SliderField
      label="مقیاس ویجت"
      value={Math.round(position.scale * 100)}
      min={50}
      max={200}
      unit="٪"
      onChange={(pct) => onChange({ ...position, scale: pct / 100 })}
    />
  </div>
);
