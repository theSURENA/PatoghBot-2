import { useState } from 'react';
import { Bell, Bug, ChartNoAxesCombined, Heart, Radio, Zap } from 'lucide-react';
import { usePatogh } from '../context/PatoghContext';
import { formatFaNumber, formatToman } from '../utils/formatters';
import { GlassCard, AmberButton } from './ui/GlassPrimitives';
import { SwitchToggle } from './ui/SwitchToggle';

const alerts = [
  ['notifyStreamStart', 'اعلان شروع استریم', 'وقتی کانال آنلاین می‌شود', Radio],
  ['notifyStreamOffline', 'گزارش پایان استریم', 'مدت پخش، اوج بیننده و مجموع حمایت‌ها', ChartNoAxesCombined],
  ['notifyBugReports', 'گزارش باگ', 'وقتی بیننده مشکلی را گزارش می‌کند', Bug],
  ['notifyDonations', 'گزارش دونیت', 'مبلغ و پیام حمایت از دونوفا و ریمیت', Heart],
] as const;

export function TelegramPreferences() {
  const { session, telegramConfig: config, updateTelegramConfig } = usePatogh();
  const [busy, wait] = useState(false);
  const [draft, edit] = useState<string | null>(null);
  const [error, fail] = useState(false);
  const limit = config.minDonationAlert ?? 20000;
  const raw = draft ?? String(limit);
  const normalized = raw.trim().replace(/[۰-۹٠-٩]/g, (d) => String(d.charCodeAt(0) % 16));
  const amount = Number(normalized.replace(/[,٬]/g, ''));
  const valid = /^(?:\d+|\d{1,3}(?:[,٬]\d{3})+)$/.test(normalized) && amount <= 1e12;
  const enabled = (key: (typeof alerts)[number][0]) =>
    config[key] ?? (key === 'notifyBugReports' || key === 'notifyStreamOffline');
  const active = alerts.filter(([key]) => enabled(key)).length;
  const locked = session.role === 'moderator';
  async function apply(patch: Parameters<typeof updateTelegramConfig>[0]) {
    if (locked || busy) return;
    wait(true);
    fail(false);
    try {
      const success = await updateTelegramConfig(patch);
      fail(!success);
      if (success && patch.minDonationAlert !== undefined) edit(null);
    } finally {
      wait(false);
    }
  }
  return (
    <GlassCard className="tg-prefs">
      <div className="pb-card-head">
        <h2>
          <Bell size={18} />
          اعلان‌های کانال
        </h2>
        <span>{formatFaNumber(active)} از ۴ فعال</span>
      </div>
      {locked ? (
        <p>تغییر اعلان‌ها و دستورات با صاحب کانال است.</p>
      ) : (
        <div className="tg-presets">
          {['همه روشن', 'فقط دونیت', 'همه خاموش'].map((title, i) => (
            <button
              type="button"
              disabled={busy}
              key={title}
              aria-pressed={
                i === 0 ? active === 4 : i === 1 ? active === 1 && config.notifyDonations : active === 0
              }
              onClick={() =>
                void apply(
                  Object.fromEntries(
                    alerts.map(([key]) => [key, i === 0 || (i === 1 && key === 'notifyDonations')]),
                  ),
                )
              }
            >
              {title}
            </button>
          ))}
        </div>
      )}
      {alerts.map(([key, title, hint, Icon]) => (
        <div key={key} className="tg-option">
          <Icon size={18} />
          <div>
            <strong>{title}</strong>
            <p>{hint}</p>
          </div>
          <SwitchToggle
            checked={enabled(key)}
            disabled={locked || busy}
            label={title}
            onChange={() => void apply({ [key]: !enabled(key) })}
          />
        </div>
      ))}
      {config.notifyDonations && (
        <form
          className="tg-amount"
          onSubmit={(e) => {
            e.preventDefault();
            if (valid && amount !== limit) void apply({ minDonationAlert: amount });
          }}
        >
          <label htmlFor="tg-limit">حداقل مبلغ اعلان به تومان</label>
          <div className="flex items-center gap-2">
            <input
              className="glass-input flex-1 min-w-0"
              id="tg-limit"
              dir="ltr"
              inputMode="numeric"
              value={raw}
              disabled={locked || busy}
              aria-invalid={!valid}
              aria-describedby="tg-limit-description"
              onChange={(e) => edit(e.target.value)}
            />
            {!locked && (
              <AmberButton type="submit" disabled={!valid || busy || amount === limit}>
                ثبت مبلغ
              </AmberButton>
            )}
          </div>
          <p id="tg-limit-description">
            {!valid
              ? 'عدد صحیح از صفر تا یک تریلیون وارد کنید.'
              : amount === 0
                ? 'برای هر مبلغی اعلان می‌گیرید.'
                : 'از ' + formatToman(amount) + ' به بالا'}
            {valid && amount !== limit ? ' · ثبت نشده' : ''}
          </p>
        </form>
      )}
      <div className="tg-option">
        <Zap size={18} />
        <div>
          <strong>دستورهای سریع تلگرام</strong>
          <p>کنترل کانال از چت ربات</p>
        </div>
        <SwitchToggle
          checked={config.allowBotQuickCommands !== false}
          disabled={locked || busy}
          label="دستورهای سریع تلگرام"
          onChange={() => void apply({ allowBotQuickCommands: config.allowBotQuickCommands === false })}
        />
      </div>
      {error && <p role="alert">تغییر تأیید نشد. دوباره تلاش کنید.</p>}
    </GlassCard>
  );
}
