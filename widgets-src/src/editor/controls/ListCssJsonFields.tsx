import React, { useState } from 'react';
import { ArrowDown, ArrowUp, Check, Copy, Plus, Trash2 } from 'lucide-react';
import { FieldShell } from './Fields';

export const CssField: React.FC<{
  label: string;
  value: string;
  onChange: (css: string) => void;
}> = ({ label, value, onChange }) => {
  const [draft, setDraft] = useState(value);
  const openBraces = (draft.match(/\{/g) ?? []).length;
  const closeBraces = (draft.match(/\}/g) ?? []).length;
  const err = openBraces !== closeBraces ? 'تعداد آکولاد باز و بسته برابر نیست.' : null;

  React.useEffect(() => {
    setDraft(value);
  }, [value]);

  return (
    <FieldShell
      label={label}
      error={err}
      helper="فقط روی ریشه همین ویجت (اسکوپ‌شده) اعمال می‌شود"
    >
      <textarea
        value={draft}
        dir="ltr"
        rows={5}
        placeholder={`.pb-widget-frame {\n  /* استایل سفارشی */\n}`}
        onChange={(e) => {
          const v = e.target.value;
          setDraft(v);
          const ob = (v.match(/\{/g) ?? []).length;
          const cb = (v.match(/\}/g) ?? []).length;
          if (ob === cb) onChange(v);
        }}
        className={`w-full rounded-lg bg-[#0B0D10] border px-3 py-2 text-[12.5px] font-mono-code text-[#B5F23D] focus:outline-none ${
          err ? 'border-[#FF5C5C]' : 'border-[#232B36] focus:border-[#B5F23D]'
        }`}
      />
    </FieldShell>
  );
};

export const JsonViewer: React.FC<{
  label: string;
  data: unknown;
}> = ({ label, data }) => {
  const [copied, setCopied] = useState(false);
  const text = JSON.stringify(data, null, 2);

  const handleCopy = () => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <span className="text-[12.5px] font-medium text-[#F2F5F7]">{label}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 text-[12px] text-[#B5F23D] hover:underline"
        >
          {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
          {copied ? 'کپی شد' : 'کپی JSON'}
        </button>
      </div>
      <pre
        dir="ltr"
        className="max-h-56 overflow-auto rounded-lg bg-[#0B0D10] border border-[#232B36] p-3 text-[11.5px] font-mono-code text-[#9AA7B4] leading-relaxed"
      >
        {text}
      </pre>
    </div>
  );
};

export function ListField<T>({
  label,
  items,
  minItems = 0,
  maxItems = 24,
  onAdd,
  onChange,
  renderItem,
}: {
  label: string;
  items: T[];
  minItems?: number;
  maxItems?: number;
  onAdd: () => T;
  onChange: (next: T[]) => void;
  renderItem: (item: T, index: number, update: (patch: Partial<T>) => void) => React.ReactNode;
}) {
  const move = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= items.length) return;
    const next = [...items];
    const [removed] = next.splice(idx, 1);
    next.splice(target, 0, removed);
    onChange(next);
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-[12.5px] font-bold text-[#F2F5F7]">{label}</span>
        {items.length < maxItems && (
          <button
            type="button"
            onClick={() => onChange([...items, onAdd()])}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#171D26] hover:bg-[#232B36] border border-[#232B36] text-[12px] font-semibold text-[#B5F23D]"
          >
            <Plus className="w-3.5 h-3.5" />
            افزودن
          </button>
        )}
      </div>

      <div className="space-y-2">
        {items.map((item, idx) => (
          <div key={idx} className="rounded-xl border border-[#232B36] bg-[#0B0D10] p-2.5 space-y-2">
            <div className="flex items-center justify-between border-b border-[#232B36]/60 pb-1.5">
              <span className="text-[11.5px] text-[#9AA7B4] tabular-nums">مورد {idx + 1}</span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => move(idx, -1)}
                  aria-label="انتقال به بالا"
                  className="p-1 rounded text-[#9AA7B4] hover:text-[#F2F5F7] disabled:opacity-30"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={idx === items.length - 1}
                  onClick={() => move(idx, 1)}
                  aria-label="انتقال به پایین"
                  className="p-1 rounded text-[#9AA7B4] hover:text-[#F2F5F7] disabled:opacity-30"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
                {items.length > minItems && (
                  <button
                    type="button"
                    onClick={() => onChange(items.filter((_, i) => i !== idx))}
                    aria-label="حذف مورد"
                    className="p-1 rounded text-[#9AA7B4] hover:text-[#FF5C5C]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
            {renderItem(item, idx, (patch) => {
              const next = [...items];
              next[idx] = { ...item, ...patch };
              onChange(next);
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
