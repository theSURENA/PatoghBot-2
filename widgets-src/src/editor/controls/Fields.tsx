import React, { useState } from 'react';
import { ChevronDown, RotateCcw, Search } from 'lucide-react';
import {
  clampRange,
  findUnknownTemplateVars,
  formatFaNumber,
  interpolateTemplate,
  isValidUrlOrRelative,
} from '../../utils/format';

export const AccordionGroup: React.FC<{
  id: string;
  title: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}> = ({ id, title, defaultOpen = true, children }) => {
  const storageKey = `pb_acc_${id}`;
  const [open, setOpen] = useState<boolean>(() => {
    try {
      const saved = sessionStorage.getItem(storageKey);
      return saved === null ? defaultOpen : saved === '1';
    } catch {
      return defaultOpen;
    }
  });

  const toggle = () => {
    const next = !open;
    setOpen(next);
    try {
      sessionStorage.setItem(storageKey, next ? '1' : '0');
    } catch {
      // ignore
    }
  };

  return (
    <div className="border-b border-[#232B36] pb-3">
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        className="w-full flex items-center justify-between py-2.5 text-sm font-bold text-[#F2F5F7] hover:text-[#B5F23D] transition-colors min-h-[44px]"
      >
        <span>{title}</span>
        <ChevronDown
          className={`w-4 h-4 text-[#9AA7B4] transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
        />
      </button>
      {open && <div className="space-y-4 pt-1">{children}</div>}
    </div>
  );
};

export const FieldShell: React.FC<{
  label: string;
  helper?: string;
  error?: string | null;
  highlight?: boolean;
  onReset?: () => void;
  valueBadge?: string;
  children: React.ReactNode;
}> = ({ label, helper, error, highlight, onReset, valueBadge, children }) => (
  <div
    data-setting-label={label}
    className={`space-y-1.5 rounded-lg transition-colors ${
      highlight ? 'bg-[#B5F23D]/10 ring-1 ring-[#B5F23D] p-2 -mx-2' : ''
    }`}
  >
    <div className="flex items-center justify-between gap-2">
      <label className="text-[12.5px] font-medium text-[#F2F5F7]">{label}</label>
      <div className="flex items-center gap-2 shrink-0">
        {valueBadge && (
          <span className="text-[12px] text-[#9AA7B4] tabular-nums">{valueBadge}</span>
        )}
        {onReset && (
          <button
            type="button"
            onClick={onReset}
            title="برگرداندن به پیش‌فرض"
            aria-label={`برگرداندن ${label} به پیش‌فرض`}
            className="p-1 rounded text-[#66727F] hover:text-[#B5F23D] hover:bg-[#171D26] transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </div>
    {children}
    {error && <p className="text-[12px] text-[#FF5C5C]">{error}</p>}
    {!error && helper && <p className="text-[12px] text-[#66727F]">{helper}</p>}
  </div>
);

export const TextField: React.FC<{
  label: string;
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
  helper?: string;
  isUrl?: boolean;
  highlight?: boolean;
  onReset?: () => void;
}> = ({ label, value, onChange, placeholder, helper, isUrl, highlight, onReset }) => {
  const [draft, setDraft] = useState(value);
  const [err, setErr] = useState<string | null>(null);

  React.useEffect(() => {
    setDraft(value);
  }, [value]);

  const handleChange = (next: string) => {
    setDraft(next);
    if (isUrl && next.trim() && !isValidUrlOrRelative(next.trim())) {
      setErr('آدرس URL معتبر نیست؛ باید با https:// یا http:// شروع شود.');
      return;
    }
    setErr(null);
    onChange(next);
  };

  return (
    <FieldShell label={label} helper={helper} error={err} highlight={highlight} onReset={onReset}>
      <input
        type="text"
        value={draft}
        dir={isUrl ? 'ltr' : 'auto'}
        placeholder={placeholder}
        onChange={(e) => handleChange(e.target.value)}
        className={`w-full rounded-lg bg-[#0B0D10] border px-3 py-2 text-[13.5px] text-[#F2F5F7] placeholder:text-[#66727F] min-h-[42px] ${
          err ? 'border-[#FF5C5C]' : 'border-[#232B36] focus:border-[#B5F23D]'
        } focus:outline-none`}
      />
    </FieldShell>
  );
};

export const TextAreaField: React.FC<{
  label: string;
  value: string;
  onChange: (val: string) => void;
  rows?: number;
  helper?: string;
  highlight?: boolean;
  onReset?: () => void;
}> = ({ label, value, onChange, rows = 3, helper, highlight, onReset }) => (
  <FieldShell label={label} helper={helper} highlight={highlight} onReset={onReset}>
    <textarea
      value={value}
      rows={rows}
      dir="auto"
      onChange={(e) => onChange(e.target.value)}
      className="w-full rounded-lg bg-[#0B0D10] border border-[#232B36] focus:border-[#B5F23D] focus:outline-none px-3 py-2 text-[13.5px] text-[#F2F5F7]"
    />
  </FieldShell>
);

export const TemplateField: React.FC<{
  label: string;
  value: string;
  onChange: (val: string) => void;
  variables?: string[];
  helper?: string;
  highlight?: boolean;
  onReset?: () => void;
}> = ({
  label,
  value,
  onChange,
  variables = ['name', 'amount', 'message', 'reward', 'count', 'channel', 'goal', 'percent', 'time'],
  helper,
  highlight,
  onReset,
}) => {
  const [draft, setDraft] = useState(value);
  React.useEffect(() => {
    setDraft(value);
  }, [value]);

  const unknown = findUnknownTemplateVars(draft);
  const error = unknown.length > 0 ? `متغیر ناشناخته: {${unknown[0]}}` : null;

  const handleChange = (next: string) => {
    setDraft(next);
    if (findUnknownTemplateVars(next).length === 0) {
      onChange(next);
    }
  };

  const insertVar = (v: string) => {
    const next = `${draft}${draft && !draft.endsWith(' ') ? ' ' : ''}{${v}}`;
    handleChange(next);
  };

  const previewText = interpolateTemplate(draft, {
    name: 'سارا_گیمر',
    amount: 200000,
    message: 'دمت گرم!',
    reward: 'پخش صدای بوق',
    count: 5,
    months: 3,
    channel: 'پاتوق گیم',
    goal: 5000000,
    percent: 45,
    time: '۲۱:۳۰',
  });

  return (
    <FieldShell label={label} helper={helper} error={error} highlight={highlight} onReset={onReset}>
      <input
        type="text"
        value={draft}
        dir="auto"
        onChange={(e) => handleChange(e.target.value)}
        className={`w-full rounded-lg bg-[#0B0D10] border px-3 py-2 text-[13.5px] text-[#F2F5F7] min-h-[42px] ${
          error ? 'border-[#FF5C5C]' : 'border-[#232B36] focus:border-[#B5F23D]'
        } focus:outline-none`}
      />
      <div className="flex flex-wrap gap-1 pt-0.5">
        {variables.map((v) => (
          <button
            key={v}
            type="button"
            onClick={() => insertVar(v)}
            className="px-2 py-1 rounded bg-[#171D26] hover:bg-[#232B36] border border-[#232B36] text-[11.5px] font-mono-code text-[#9AA7B4] hover:text-[#B5F23D] transition-colors"
          >
            {`{${v}}`}
          </button>
        ))}
      </div>
      <div className="text-[12px] text-[#9AA7B4] bg-[#0B0D10]/70 rounded px-2.5 py-1.5 border border-[#232B36]/70">
        پیش‌نمایش: <span className="text-[#F2F5F7]">{previewText}</span>
      </div>
    </FieldShell>
  );
};

export const NumberField: React.FC<{
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  onChange: (val: number) => void;
  helper?: string;
  highlight?: boolean;
  onReset?: () => void;
}> = ({ label, value, min, max, step = 1, unit, onChange, helper, highlight, onReset }) => {
  const [warn, setWarn] = useState<string | null>(null);

  const handleRaw = (raw: string) => {
    const parsed = Number(raw);
    if (Number.isNaN(parsed)) {
      setWarn(`عدد معتبر بین ${formatFaNumber(min)} تا ${formatFaNumber(max)} وارد کن.`);
      return;
    }
    const { value: clamped, clamped: wasClamped } = clampRange(parsed, min, max);
    if (wasClamped) {
      setWarn(`مقدار به بازه مجاز (${formatFaNumber(min)} تا ${formatFaNumber(max)}) برگردانده شد.`);
    } else {
      setWarn(null);
    }
    onChange(clamped);
  };

  return (
    <FieldShell
      label={label}
      helper={helper}
      error={warn}
      highlight={highlight}
      onReset={onReset}
      valueBadge={unit ? `${formatFaNumber(value)} ${unit}` : formatFaNumber(value)}
    >
      <input
        type="number"
        value={value}
        min={min}
        max={max}
        step={step}
        dir="ltr"
        onChange={(e) => handleRaw(e.target.value)}
        className="w-full rounded-lg bg-[#0B0D10] border border-[#232B36] focus:border-[#B5F23D] focus:outline-none px-3 py-2 text-[13.5px] text-[#F2F5F7] tabular-nums min-h-[42px]"
      />
    </FieldShell>
  );
};

export const SliderField: React.FC<{
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  onChange: (val: number) => void;
  helper?: string;
  highlight?: boolean;
  onReset?: () => void;
}> = ({ label, value, min, max, step = 1, unit, onChange, helper, highlight, onReset }) => {
  const [warn, setWarn] = useState<string | null>(null);

  const handleNumberInput = (raw: string) => {
    const parsed = Number(raw);
    if (Number.isNaN(parsed)) return;
    const { value: clamped, clamped: wasClamped } = clampRange(parsed, min, max);
    setWarn(
      wasClamped
        ? `مقدار باید بین ${formatFaNumber(min)} تا ${formatFaNumber(max)} باشد.`
        : null
    );
    onChange(clamped);
  };

  return (
    <FieldShell label={label} helper={helper} error={warn} highlight={highlight} onReset={onReset}>
      <div className="flex items-center gap-3">
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          aria-label={label}
          onChange={(e) => {
            setWarn(null);
            onChange(Number(e.target.value));
          }}
          className="flex-1 accent-[#B5F23D] cursor-pointer h-2"
        />
        <div className="flex items-center gap-1 shrink-0">
          <input
            type="number"
            min={min}
            max={max}
            step={step}
            value={value}
            dir="ltr"
            aria-label={`${label} (عدد)`}
            onChange={(e) => handleNumberInput(e.target.value)}
            className="w-18 rounded-md bg-[#0B0D10] border border-[#232B36] focus:border-[#B5F23D] focus:outline-none px-2 py-1 text-center text-[12.5px] text-[#F2F5F7] tabular-nums"
          />
          {unit && <span className="text-[12px] text-[#9AA7B4]">{unit}</span>}
        </div>
      </div>
    </FieldShell>
  );
};

export const SwitchField: React.FC<{
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  helper?: string;
  highlight?: boolean;
}> = ({ label, checked, onChange, helper, highlight }) => (
  <div
    data-setting-label={label}
    className={`flex items-center justify-between gap-3 py-1.5 rounded-lg ${
      highlight ? 'bg-[#B5F23D]/10 ring-1 ring-[#B5F23D] p-2 -mx-2' : ''
    }`}
  >
    <div className="min-w-0">
      <div className="text-[13px] font-medium text-[#F2F5F7]">{label}</div>
      {helper && <div className="text-[12px] text-[#66727F]">{helper}</div>}
    </div>
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative w-11 h-6 rounded-full transition-colors shrink-0 ${
        checked ? 'bg-[#B5F23D]' : 'bg-[#232B36]'
      }`}
    >
      <span
        className={`block w-4.5 h-4.5 rounded-full bg-[#0B0D10] transition-transform duration-200 ${
          checked ? '-translate-x-5.5' : '-translate-x-1'
        }`}
        style={{ marginTop: 3 }}
      />
    </button>
  </div>
);

export const SegmentedField = <T extends string>({
  label,
  value,
  options,
  onChange,
  helper,
  highlight,
}: {
  label: string;
  value: T;
  options: Array<{ value: T; label: string }>;
  onChange: (val: T) => void;
  helper?: string;
  highlight?: boolean;
}) => (
  <FieldShell label={label} helper={helper} highlight={highlight}>
    <div className="grid gap-1 p-1 rounded-lg bg-[#0B0D10] border border-[#232B36]" style={{ gridTemplateColumns: `repeat(${Math.min(4, options.length)}, minmax(0, 1fr))` }}>
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChange(opt.value)}
            className={`px-2 py-2 rounded-md text-[12.5px] font-semibold transition-colors whitespace-nowrap truncate min-h-[38px] ${
              active
                ? 'bg-[#B5F23D] text-[#0B0D10]'
                : 'text-[#9AA7B4] hover:text-[#F2F5F7] hover:bg-[#171D26]'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  </FieldShell>
);

export const SelectField: React.FC<{
  label: string;
  value: string;
  options: Array<{ value: string; label: string }>;
  onChange: (val: string) => void;
  searchable?: boolean;
  helper?: string;
  highlight?: boolean;
}> = ({ label, value, options, onChange, searchable = false, helper, highlight }) => {
  const [query, setQuery] = useState('');
  const filtered = searchable && query.trim()
    ? options.filter((o) => o.label.toLowerCase().includes(query.trim().toLowerCase()))
    : options;

  return (
    <FieldShell label={label} helper={helper} highlight={highlight}>
      {searchable && (
        <div className="relative mb-1.5">
          <Search className="w-3.5 h-3.5 text-[#66727F] absolute right-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="جستجو در فهرست…"
            className="w-full rounded-lg bg-[#0B0D10] border border-[#232B36] focus:border-[#B5F23D] focus:outline-none pr-8 pl-3 py-1.5 text-[12.5px] text-[#F2F5F7]"
          />
        </div>
      )}
      <select
        value={value}
        aria-label={label}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-lg bg-[#0B0D10] border border-[#232B36] focus:border-[#B5F23D] focus:outline-none px-3 py-2 text-[13.5px] text-[#F2F5F7] min-h-[42px]"
      >
        {filtered.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
    </FieldShell>
  );
};
