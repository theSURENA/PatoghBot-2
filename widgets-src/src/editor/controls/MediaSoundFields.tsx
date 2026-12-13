import React, { useRef, useState } from 'react';
import { Play, Trash2, Upload } from 'lucide-react';
import { BUILTIN_MEDIA, BuiltinMediaArtwork } from '../../design-system/media';
import { BUILTIN_SOUNDS, playWidgetSound } from '../../design-system/sound';
import { isValidUrlOrRelative } from '../../utils/format';
import { FieldShell, SliderField } from './Fields';

export const MediaField: React.FC<{
  label: string;
  source: string;
  customUrl: string | null;
  onChange: (source: string, customUrl: string | null) => void;
}> = ({ label, source, customUrl, onChange }) => {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [urlDraft, setUrlDraft] = useState(customUrl ?? '');
  const [urlErr, setUrlErr] = useState<string | null>(null);

  const handleUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const objectUrl = URL.createObjectURL(file);
    setUrlDraft(objectUrl);
    setUrlErr(null);
    onChange('custom', objectUrl);
  };

  return (
    <FieldShell label={label} error={urlErr} helper="کتابخانه داخلی یا فایل نمایشی محلی (در محصول اصلی آپلود ابری می‌شود)">
      <div className="grid grid-cols-5 gap-1.5">
        {BUILTIN_MEDIA.map((m) => {
          const active = source === m.id;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => onChange(m.id, null)}
              title={m.labelFa}
              className={`flex flex-col items-center justify-center p-1.5 rounded-lg border transition-colors min-h-[54px] ${
                active ? 'border-[#B5F23D] bg-[#B5F23D]/12' : 'border-[#232B36] bg-[#0B0D10] hover:border-[#323D4D]'
              }`}
            >
              <BuiltinMediaArtwork source={m.id} size={28} />
              <span className="text-[10px] text-[#9AA7B4] mt-1 truncate w-full text-center">{m.labelFa}</span>
            </button>
          );
        })}
      </div>

      <div className="flex items-center gap-2 pt-1.5">
        <input
          type="text"
          dir="ltr"
          value={urlDraft}
          placeholder="https://... (تصویر، GIF یا ویدیو)"
          onChange={(e) => {
            const v = e.target.value;
            setUrlDraft(v);
            if (v.trim() && !isValidUrlOrRelative(v.trim())) {
              setUrlErr('آدرس رسانه معتبر نیست');
              return;
            }
            setUrlErr(null);
            if (v.trim()) {
              onChange('custom', v.trim());
            }
          }}
          className="flex-1 rounded-lg bg-[#0B0D10] border border-[#232B36] focus:border-[#B5F23D] focus:outline-none px-2.5 py-1.5 text-[12px] font-mono-code text-[#F2F5F7] min-h-[38px]"
        />
        <input ref={fileRef} type="file" accept="image/*,video/*" className="hidden" onChange={handleUpload} />
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg bg-[#171D26] hover:bg-[#232B36] border border-[#232B36] text-[12px] text-[#F2F5F7] shrink-0"
        >
          <Upload className="w-3.5 h-3.5" />
          فایل
        </button>
        {source !== 'none' && (
          <button
            type="button"
            onClick={() => {
              setUrlDraft('');
              onChange('none', null);
            }}
            aria-label="حذف رسانه"
            className="p-2 rounded-lg bg-[#171D26] hover:text-[#FF5C5C] border border-[#232B36]"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </FieldShell>
  );
};

export const SoundField: React.FC<{
  label: string;
  source: string;
  customUrl: string | null;
  volume: number;
  onChange: (source: string, customUrl: string | null, volume: number) => void;
}> = ({ label, source, customUrl, volume, onChange }) => {
  const [urlDraft, setUrlDraft] = useState(customUrl ?? '');
  const [urlErr, setUrlErr] = useState<string | null>(null);

  return (
    <FieldShell label={label} error={urlErr}>
      <div className="flex items-center gap-2">
        <select
          value={source}
          aria-label={label}
          onChange={(e) => onChange(e.target.value, e.target.value === 'custom' ? customUrl : null, volume)}
          className="flex-1 rounded-lg bg-[#0B0D10] border border-[#232B36] focus:border-[#B5F23D] focus:outline-none px-3 py-2 text-[13px] text-[#F2F5F7] min-h-[42px]"
        >
          <option value="none">بدون صدا</option>
          {BUILTIN_SOUNDS.map((s) => (
            <option key={s.id} value={s.id}>
              {s.nameFa} — {s.moodFa}
            </option>
          ))}
          <option value="custom">آدرس صدای سفارشی (URL)</option>
        </select>

        <button
          type="button"
          onClick={() => playWidgetSound(source, customUrl, volume)}
          aria-label="پخش آزمایشی صدا"
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#B5F23D] text-[#0B0D10] font-bold text-[12.5px] hover:bg-[#C4F661] transition-colors min-h-[42px] shrink-0"
        >
          <Play className="w-3.5 h-3.5" />
          تست
        </button>
      </div>

      {source === 'custom' && (
        <input
          type="text"
          dir="ltr"
          value={urlDraft}
          placeholder="https://.../alert.mp3"
          onChange={(e) => {
            const v = e.target.value;
            setUrlDraft(v);
            if (v.trim() && !isValidUrlOrRelative(v.trim())) {
              setUrlErr('آدرس فایل صوتی معتبر نیست');
              return;
            }
            setUrlErr(null);
            onChange('custom', v.trim() || null, volume);
          }}
          className="w-full mt-1.5 rounded-lg bg-[#0B0D10] border border-[#232B36] focus:border-[#B5F23D] focus:outline-none px-3 py-2 text-[12px] font-mono-code text-[#F2F5F7]"
        />
      )}

      <div className="pt-1">
        <SliderField
          label="حجم صدا"
          value={Math.round(volume * 100)}
          min={0}
          max={100}
          unit="٪"
          onChange={(pct) => onChange(source, customUrl, pct / 100)}
        />
      </div>
    </FieldShell>
  );
};
