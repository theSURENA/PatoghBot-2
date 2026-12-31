import { Check, Zap } from 'lucide-react';
import { formatFaNumber } from '../utils/formatters';
import { KICK_REWARD_DEFAULT_COLOR, normalizeKickRewardColor, kickRewardPreviewForeground } from '../utils/kickRewardColor';

const PALETTE = [
  ['#00E701', 'سبز Kick'], ['#35A7FF', 'آبی'], ['#854DFF', 'بنفش'],
  ['#E84D8A', 'صورتی'], ['#FF4747', 'قرمز'], ['#F89131', 'نارنجی'],
  ['#FFD23C', 'طلایی'], ['#12C8B1', 'فیروزه‌ای'], ['#374151', 'خاکستری تیره'],
  ['#F4F4F5', 'سفید'],
] as const;

export function KickRewardColorPicker({ value, onChange, disabled, title, cost, context, allowEmpty = false, compact = false }: {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  title: string;
  cost: number;
  context: 'ساخت' | 'ویرایش';
  allowEmpty?: boolean;
  compact?: boolean;
}) {
  const color = normalizeKickRewardColor(value);
  const invalid = !color && !(allowEmpty && !value.trim());
  const foreground = color ? kickRewardPreviewForeground(color) : undefined;
  return <fieldset disabled={disabled} className={`min-w-0 disabled:opacity-75 ${compact ? (context==='ویرایش'?'grid grid-cols-1 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] items-center gap-x-3 gap-y-1.5':'space-y-1.5') : 'space-y-2.5'}`}>
    <legend className="text-[11px] font-semibold text-[var(--text-secondary)]">رنگ پس‌زمینهٔ پاداش در Kick</legend>
    <div className={compact?'space-y-1.5':'contents'}>
    <div className="flex flex-wrap gap-1.5" role="group" aria-label={`رنگ‌های پیشنهادی پاداش (${context})`}>
      {PALETTE.map(([hex, name]) => <button key={hex} type="button"
        aria-label={`انتخاب رنگ ${name} (${context})`} aria-pressed={color === hex}
        title={name + ' · ' + hex}
        className={`${compact?'w-7 h-7':'w-8 h-8'} shrink-0 rounded-lg border border-[var(--border-subtle)] grid place-items-center focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2`}
        style={{backgroundColor: hex, color: kickRewardPreviewForeground(hex), outline: color === hex ? '2px solid var(--accent-ink)' : undefined, outlineOffset: 2}}
        onClick={() => onChange(hex)}>{color === hex && <Check className="w-4 h-4" />}</button>)}
    </div>
    <div className="flex items-center gap-2" dir="ltr">
      <input type="color" value={(color ?? KICK_REWARD_DEFAULT_COLOR).toLowerCase()} onChange={e => onChange(e.target.value.toUpperCase())}
        aria-label={`انتخاب رنگ سفارشی Kick (${context})`} className={`${compact?'w-8 h-8':'w-10 h-10'} rounded-md shrink-0 cursor-pointer bg-transparent border border-[var(--border-subtle)] p-1`}/>
      <input dir="ltr" type="text" value={value} onChange={e => onChange(e.target.value)}
        maxLength={32} pattern={allowEmpty ? '(^#[0-9A-Fa-f]{6}$)|(^$)' : '^#[0-9A-Fa-f]{6}$'}
        required={!allowEmpty} aria-invalid={invalid} aria-label={`کد HEX رنگ Kick (${context})`}
        placeholder="#00E701" autoComplete="off" spellCheck={false}
        className="glass-input min-w-0 flex-1 px-2 py-2 text-xs font-mono"/>
    </div>
    {invalid && <p role="alert" className="text-[11px] text-[var(--danger)]">کد رنگ باید ۶ رقم هگزادسیمال و با # شروع شود.</p>}
    {!color && !invalid && <p className="text-[11px] text-[var(--text-muted)]">رنگ فعلی از Kick دریافت نشده؛ تا زمانی که رنگی انتخاب نکنید تغییر نمی‌کند.</p>}
    </div>
    <div className="space-y-1">
      <p className="text-[11px] text-[var(--text-muted)]">پیش‌نمایش تقریبی کارت در Kick (قبل از ذخیره)</p>
      <div aria-label={`پیش‌نمایش رنگ پاداش (${context})`} className={`${compact?'min-h-11 p-2':'min-h-14 p-3'} rounded-xl flex items-center gap-2 break-words border border-[var(--border-subtle)]`}
        style={color ? {backgroundColor: color, color: foreground} : {backgroundColor: 'var(--bg-elevated)', color: 'var(--text-secondary)'}}>
        <Zap aria-hidden="true" className="w-5 h-5 shrink-0"/>
        <strong className="min-w-0 flex-1 text-xs">{title.trim() || 'نام پاداش شما'}</strong>
        <span className="text-xs font-bold whitespace-nowrap">{formatFaNumber(cost || 0)} پوینت</span>
      </div>
    </div>
    <p className={`text-[11px] text-[var(--text-muted)] ${compact&&context==='ویرایش'?'lg:col-span-2':''}`}>این رنگ پس از تأیید ذخیره در Kick اعمال می‌شود؛ روی افکت صحنه یا نشان کارت پاتوق تأثیری ندارد.</p>
  </fieldset>;
}
