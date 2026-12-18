import { PrivateInput } from '../components/PrivateInput';
import React, { useState } from 'react';
import { Download, Save, Settings, Upload } from 'lucide-react';
import { usePatogh } from '../context/PatoghContext';
import type { BotSettings } from '../types/patogh';
import { Bdi } from '../components/ui/Bdi';
import { AmberButton, GlassButton, GlassCard } from '../components/ui/GlassPrimitives';
import { SwitchToggle } from '../components/ui/SwitchToggle';

export function SettingsPage() {
  const { session, settings, updateSettings, restoreSettingsJson, showToast } = usePatogh();
  const [draft, setDraft] = useState<BotSettings>(settings);
  React.useEffect(() => setDraft(settings), [settings]);
  const [jsonModal, setJsonModal] = useState(false);
  const [importText, setImportText] = useState('');

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateSettings(draft);
  };

  const handleExportBackup = () => {
    const data = JSON.stringify(draft, null, 2);
    const blob = new Blob([data], { type: 'application/json;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'patoghbot-settings-backup.json';
    a.click();
    URL.revokeObjectURL(url);
    showToast('فایل پشتیبان تنظیمات دانلود شد.', 'success');
  };

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <label className="glass-panel flex flex-wrap items-center gap-4 p-4 rounded-2xl">رنگ رابط در این مرورگر
        <select className="glass-input p-2 rounded-xl" defaultValue={localStorage.getItem('patogh_palette') || 'studio'} onChange={e => {
          localStorage.setItem('patogh_palette', e.target.value);
          document.documentElement.dataset.palette = e.target.value;
        }}><option value="studio">کهربایی پاتوق</option><option value="platform">سبز پلتفرم</option></select>
      </label>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* General Bot Settings */}
        <GlassCard className="lg:col-span-6 space-y-4">
          <div className="text-sm font-extrabold text-[var(--text-primary)] inline-flex items-center gap-2">
            <Settings className="w-4 h-4 text-[var(--accent-ink)]" />
            تنظیمات رفتار ربات در چت
          </div>
          <p className="text-[11px] text-[var(--text-secondary)]">
            خوش‌آمد و تشکر دونیت ساده اینجاست؛ برای واکنش‌های پیشرفته (صدا، اورلی، تلگرام) فقط از بخش
            «اتوماسیون‌ها» استفاده کنید تا پیام تکراری ارسال نشود — قوانین قبلی هم خودکار به فلو تبدیل شده‌اند.
          </p>

          <div className="space-y-3 text-xs">
            <div className="glass-panel rounded-xl px-3.5 py-2.5 flex items-center justify-between">
              <span className="font-semibold">فعال‌بودن پاسخ‌گویی ربات در کانال</span>
              <SwitchToggle
                checked={draft.botEnabled}
                onChange={() => setDraft((p) => ({ ...p, botEnabled: !p.botEnabled }))}
                label="وضعیت کل ربات"
              />
            </div>

            <div className="glass-panel rounded-xl px-3.5 py-2.5 flex items-center justify-between">
              <span className="font-semibold">خوش‌آمدگویی خودکار به بیننده‌ی جدید</span>
              <SwitchToggle
                checked={draft.welcomeEnabled}
                onChange={() => setDraft((p) => ({ ...p, welcomeEnabled: !p.welcomeEnabled }))}
                label="پیام خوش‌آمد"
              />
            </div>

            <div>
              <label className="block text-[var(--text-secondary)] mb-1">
                متن خوش‌آمد (از <Bdi mono>{'{user}'}</Bdi> استفاده کنید)
              </label>
              <input
                type="text"
                value={draft.welcomeMessage}
                onChange={(e) => setDraft((p) => ({ ...p, welcomeMessage: e.target.value }))}
                className="glass-input w-full rounded-xl px-3.5 py-2 text-xs"
              />
            </div>

            <div className="glass-panel rounded-xl px-3.5 py-2.5 flex items-center justify-between">
              <span className="font-semibold">تشکر خودکار در چت پس از دونیت</span>
              <SwitchToggle
                checked={draft.donationThanksEnabled}
                onChange={() =>
                  setDraft((p) => ({ ...p, donationThanksEnabled: !p.donationThanksEnabled }))
                }
                label="تشکر دونیت"
              />
            </div>

            <div>
              <label className="block text-[var(--text-secondary)] mb-1">
                الگوی تشکر دونیت (<Bdi mono>{'{donor}'}</Bdi> و <Bdi mono>{'{amount}'}</Bdi>)
              </label>
              <input
                type="text"
                value={draft.donationThanksTemplate}
                onChange={(e) =>
                  setDraft((p) => ({ ...p, donationThanksTemplate: e.target.value }))
                }
                className="glass-input w-full rounded-xl px-3.5 py-2 text-xs"
              />
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1">
              <div>
                <label className="block text-[var(--text-secondary)] mb-1">
                  سکهٔ فعالیت چت (فاصلهٔ ۵ دقیقه)
                </label>
                <input
                  type="number"
                  disabled={!session.isDemo}
                  title={session.isDemo ? undefined : "تغییر این مقدار هنوز فعال نیست"}
                  min={5}
                  value={session.isDemo ? draft.pointsPer5Min : 1}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, pointsPer5Min: Number(e.target.value) || 25 }))
                  }
                  className="glass-input w-full rounded-xl px-3 py-2 text-xs tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[var(--text-secondary)] mb-1">
                  سکهٔ اولین پیام هر روز در پخش زنده (۰ برای خاموشی)
                </label>
                <input
                  type="number"
                  disabled={session.role === "moderator"} min={0} max={10000}
                  value={draft.dailyBonusPoints}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, dailyBonusPoints: Number(e.target.value) }))
                  }
                  className="glass-input w-full rounded-xl px-3 py-2 text-xs tabular-nums"
                />
              </div>
            </div>
          </div>
        </GlassCard>

        {/* Social Links (auto-creates chat commands) + Backup */}
        <GlassCard className="lg:col-span-6 space-y-4">
          <div>
            <div className="text-sm font-extrabold text-[var(--text-primary)]">
              شبکه‌های اجتماعی، دیسکورد و توییچ
            </div>
            <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
              با ذخیره‌ی هر لینک، دستور متناظر آن (<Bdi>!اینستا</Bdi>، <Bdi>!دیسکورد</Bdi>،{' '}
              <Bdi>!توییچ</Bdi> و ...) خودکار در چت ساخته می‌شود.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            {(
              [
                { key: 'instagram', label: 'اینستاگرام (!اینستا)' },
                { key: 'telegram', label: 'تلگرام (!تلگرام)' },
                { key: 'discord', label: 'سرور دیسکورد (!دیسکورد)' },
                { key: 'youtube', label: 'یوتیوب (!یوتیوب)' },
                { key: 'x', label: 'ایکس / توییتر (!توییتر)' },
                { key: 'twitch', label: 'توییچ (!توییچ)' },
              ] as const
            ).map((s) => (
              <div key={s.key}>
                <label className="block text-[var(--text-secondary)] mb-1">{s.label}</label>
                <PrivateInput
                  type="text"
                  dir="ltr"
                  value={draft.socials[s.key]}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      socials: { ...p.socials, [s.key]: e.target.value },
                    }))
                  }
                  className="glass-input w-full rounded-xl px-3 py-2 text-xs text-left"
                />
              </div>
            ))}
          </div>

          {/* JSON Backup / Restore */}
          <div className="glass-panel rounded-2xl p-3.5 space-y-2.5">
            <div className="text-xs font-bold text-[var(--text-primary)]">
              پشتیبان‌گیری و بازیابی تنظیمات (JSON)
            </div>
            <div className="flex flex-wrap gap-2">
              <GlassButton onClick={handleExportBackup} className="text-xs">
                <Download className="w-3.5 h-3.5" />
                دانلود فایل پشتیبان
              </GlassButton>
              <GlassButton onClick={() => setJsonModal((v) => !v)} className="text-xs">
                <Upload className="w-3.5 h-3.5" />
                بازیابی از JSON
              </GlassButton>
            </div>
            {jsonModal && (
              <div className="space-y-2 pt-2">
                <textarea
                  rows={3}
                  dir="ltr"
                  value={importText}
                  onChange={(e) => setImportText(e.target.value)}
                  placeholder='{"botEnabled": true, ...}'
                  className="glass-input w-full rounded-xl p-2.5 text-xs font-mono text-left"
                />
                <GlassButton
                  onClick={async () => {
                    if (await restoreSettingsJson(importText)) {
                      setJsonModal(false);
                      setImportText('');
                    }
                  }}
                  className="text-xs"
                >
                  اعمال فایل پشتیبان
                </GlassButton>
              </div>
            )}
          </div>

          {/* Primary Save Button attached clearly inside form */}
          <div className="pt-2 flex justify-end">
            <AmberButton type="submit" className="w-full sm:w-auto px-7">
              <Save className="w-4 h-4" />
              ذخیره‌ی تنظیمات کانال
            </AmberButton>
          </div>
        </GlassCard>
      </div>
    </form>
  );
}
