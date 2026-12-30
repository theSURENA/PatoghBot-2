import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type { GradientConfig } from '../../contract/types';
import { getContrastRatio, isValidHexColor } from '../../utils/format';
import { FA } from '../../i18n/fa';
import { FieldShell, SegmentedField, SliderField } from './Fields';

const BRAND_PALETTE = [
  '#B5F23D',
  '#0B0D10',
  '#12161C',
  '#171D26',
  '#F2F5F7',
  '#9AA7B4',
  '#3DDC84',
  '#FFC24B',
  '#FF5C5C',
  '#4CC3FF',
  '#53FC18',
  '#FFFFFF',
];

export const ColorField: React.FC<{
  label: string;
  value: string;
  onChange: (hex: string) => void;
  opacity?: number;
  onOpacityChange?: (alpha: number) => void;
  contrastAgainst?: string;
  helper?: string;
  highlight?: boolean;
  onReset?: () => void;
}> = ({
  label,
  value,
  onChange,
  opacity,
  onOpacityChange,
  contrastAgainst,
  helper,
  highlight,
  onReset,
}) => {
  const [hexDraft, setHexDraft] = useState(value);
  const [hexErr, setHexErr] = useState<string | null>(null);

  React.useEffect(() => {
    setHexDraft(value);
  }, [value]);

  const handleHexInput = (raw: string) => {
    setHexDraft(raw);
    const normalized = raw.startsWith('#') ? raw : `#${raw}`;
    if (!isValidHexColor(normalized)) {
      setHexErr('کد رنگ hex معتبر نیست (مثال: #B5F23D)');
      return;
    }
    setHexErr(null);
    onChange(normalized.toUpperCase());
  };

  const ratio = contrastAgainst ? getContrastRatio(value, contrastAgainst) : null;
  const lowContrast = ratio !== null && ratio < 4.5;

  return (
    <FieldShell label={label} helper={helper} error={hexErr} highlight={highlight} onReset={onReset}>
      <div className="flex items-center gap-2">
        <input
          type="color"
          value={isValidHexColor(value) ? value : '#B5F23D'}
          aria-label={`${label} انتخاب‌گر رنگ`}
          onChange={(e) => {
            const v = e.target.value.toUpperCase();
            setHexDraft(v);
            setHexErr(null);
            onChange(v);
          }}
          className="w-10 h-10 rounded-lg border border-[#232B36] bg-transparent cursor-pointer shrink-0 p-0.5"
        />
        <input
          type="text"
          value={hexDraft}
          dir="ltr"
          aria-label={`${label} کد hex`}
          onChange={(e) => handleHexInput(e.target.value)}
          className={`flex-1 rounded-lg bg-[#0B0D10] border px-3 py-2 text-[13px] font-mono-code text-[#F2F5F7] min-h-[40px] ${
            hexErr ? 'border-[#FF5C5C]' : 'border-[#232B36] focus:border-[#B5F23D]'
          } focus:outline-none`}
        />
      </div>

      <div className="flex flex-wrap gap-1.5 pt-1">
        {BRAND_PALETTE.map((c) => (
          <button
            key={c}
            type="button"
            aria-label={`انتخاب رنگ ${c}`}
            onClick={() => {
              setHexDraft(c);
              setHexErr(null);
              onChange(c);
            }}
            className={`w-5 h-5 rounded border transition-transform hover:scale-110 ${
              value.toUpperCase() === c ? 'border-[#B5F23D] ring-1 ring-[#B5F23D]' : 'border-[#323D4D]'
            }`}
            style={{ backgroundColor: c }}
          />
        ))}
      </div>

      {typeof opacity === 'number' && onOpacityChange && (
        <div className="pt-1">
          <SliderField
            label="شفافیت"
            value={Math.round(opacity * 100)}
            min={0}
            max={100}
            unit="٪"
            onChange={(pct) => onOpacityChange(pct / 100)}
          />
        </div>
      )}

      {lowContrast && (
        <p className="text-[12px] text-[#FFC24B] pt-0.5">{FA.editor.contrastWarning}</p>
      )}
    </FieldShell>
  );
};

export const GradientField: React.FC<{
  label: string;
  value: GradientConfig | null | undefined;
  onChange: (g: GradientConfig | null) => void;
}> = ({ label, value, onChange }) => {
  const enabled = Boolean(value);

  const toggle = () => {
    if (enabled) {
      onChange(null);
    } else {
      onChange({
        type: 'linear',
        angle: 135,
        stops: [
          { color: '#12161C', position: 0 },
          { color: '#1D2818', position: 100 },
        ],
      });
    }
  };

  return (
    <div className="space-y-2.5 rounded-lg border border-[#232B36] bg-[#0B0D10]/50 p-3">
      <div className="flex items-center justify-between">
        <span className="text-[12.5px] font-semibold text-[#F2F5F7]">{label}</span>
        <button
          type="button"
          onClick={toggle}
          className={`px-2.5 py-1 rounded text-[12px] font-semibold transition-colors ${
            enabled ? 'bg-[#B5F23D] text-[#0B0D10]' : 'bg-[#171D26] text-[#9AA7B4] hover:text-[#F2F5F7]'
          }`}
        >
          {enabled ? 'فعال (حذف)' : 'افزودن گرادیان'}
        </button>
      </div>

      {value && (
        <div className="space-y-3 pt-1">
          <SegmentedField
            label="نوع گرادیان"
            value={value.type}
            options={[
              { value: 'linear', label: 'خطی' },
              { value: 'radial', label: 'شعاعی' },
            ]}
            onChange={(type) => onChange({ ...value, type })}
          />
          {value.type === 'linear' && (
            <SliderField
              label="زاویه"
              value={value.angle}
              min={0}
              max={360}
              unit="°"
              onChange={(angle) => onChange({ ...value, angle })}
            />
          )}

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[12px] text-[#9AA7B4]">ایستگاه‌های رنگ (۲ تا ۴)</span>
              {value.stops.length < 4 && (
                <button
                  type="button"
                  onClick={() =>
                    onChange({
                      ...value,
                      stops: [...value.stops, { color: '#B5F23D', position: 50 }],
                    })
                  }
                  className="inline-flex items-center gap-1 text-[12px] text-[#B5F23D] hover:underline"
                >
                  <Plus className="w-3.5 h-3.5" />
                  ایستگاه
                </button>
              )}
            </div>

            {value.stops.map((stop, idx) => (
              <div key={idx} className="space-y-1">
                <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={stop.color}
                  aria-label={`رنگ ایستگاه ${idx + 1}`}
                  onChange={(e) => {
                    const next = [...value.stops];
                    next[idx] = { ...stop, color: e.target.value };
                    onChange({ ...value, stops: next });
                  }}
                  className="w-8 h-8 rounded border border-[#232B36] bg-transparent shrink-0"
                />
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={stop.position}
                  aria-label={`موقعیت ایستگاه ${idx + 1}`}
                  onChange={(e) => {
                    const next = [...value.stops];
                    next[idx] = { ...stop, position: Number(e.target.value) };
                    onChange({ ...value, stops: next });
                  }}
                  className="flex-1 accent-[#B5F23D]"
                />
                <span className="text-[11.5px] text-[#9AA7B4] tabular-nums w-9 text-left">
                  {stop.position}٪
                </span>
                {value.stops.length > 2 && (
                  <button
                    type="button"
                    aria-label="حذف ایستگاه"
                    onClick={() =>
                      onChange({
                        ...value,
                        stops: value.stops.filter((_, i) => i !== idx),
                      })
                    }
                    className="p-1 text-[#9AA7B4] hover:text-[#FF5C5C]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
                </div>
                <SliderField label={`شفافیت ایستگاه ${idx + 1}`} value={100 - (stop.opacity ?? 100)} min={0} max={100} unit="٪" onChange={pct=>{
                  const next=[...value.stops];next[idx]={...stop,opacity:100-pct};onChange({...value,stops:next});
                }}/>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
