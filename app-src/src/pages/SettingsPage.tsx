import { PrivateInput } from '../components/PrivateInput';
import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Archive, Download, Save, Settings, Share2, Upload, Users } from 'lucide-react';
import { ModeratorsPage } from './ModeratorsPage';
import { usePatogh } from '../context/PatoghContext';
import type { BotSettings } from '../types/patogh';
import { Bdi } from '../components/ui/Bdi';
import { AmberButton, GlassButton, GlassCard, SegmentedTabs } from '../components/ui/GlassPrimitives';
import { SwitchToggle } from '../components/ui/SwitchToggle';

type SettingsTab = 'bot' | 'socials' | 'moderators' | 'backup';

export function SettingsPage({ initialTab = 'bot' }: { initialTab?: SettingsTab } = {}) {
  const { session, settings, updateSettings, restoreSettingsJson, showToast } = usePatogh();
  const [draft, setDraft] = useState<BotSettings>(settings);
  React.useEffect(() => setDraft(settings), [settings]);
  const [activeTab, setActiveTab] = useState<SettingsTab>(initialTab);
  React.useEffect(() => setActiveTab(initialTab), [initialTab]);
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
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <SegmentedTabs
          layoutId="settings-tabs"
          ariaLabel="بخش‌های تنظیمات"
          value={activeTab}
          onChange={setActiveTab}
          items={[
            { id: 'bot', label: 'رفتار ربات', icon: Settings },
            { id: 'socials', label: 'شبکه‌های اجتماعی', icon: Share2 },
            { id: 'moderators', label: 'مدیران چت', icon: Users },
            { id: 'backup', label: 'پشتیبان‌گیری', icon: Archive },
          ]}
        />
        {activeTab !== 'moderators' && <AmberButton type="submit" form="patogh-settings-form" className="self-start sm:self-auto px-5">
          <Save className="w-4 h-4" />
          ذخیره‌ی تنظیمات
        </AmberButton>}
      </div>
      {activeTab === 'moderators' ? <ModeratorsPage /> : (
      <form id="patogh-settings-form" onSubmit={handleSave}>

      <AnimatePresence mode="wait" initial={false}>
        {activeTab === 'bot' && (
          <motion.div
            key="bot"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
          >
            <GlassCard className="space-y-3.5 max-w-3xl">
              <div className="space-y-1">
                <h2 className="text-sm font-extrabold text-[var(--text-primary)] inline-flex items-center gap-2">
                  <Settings className="w-4 h-4 text-[var(--accent-ink)]" />
                  تنظیمات رفتار ربات در چت
                </h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  خوش‌آمد و تشکر دونیت ساده اینجاست؛ برای واکنش‌های پیشرفته از بخش «اتوماسیون‌ها» استفاده کنید.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                <div className="glass-panel rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2">
                  <span className="font-semibold">فعال‌بودن ربات در کانال</span>
                  <SwitchToggle
                    checked={draft.botEnabled}
                    onChange={() => setDraft((p) => ({ ...p, botEnabled: !p.botEnabled }))}
                    label="وضعیت کل ربات"
                  />
                </div>

                <div className="glass-panel rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2">
                  <span className="font-semibold">خوش‌آمد به بینندهٔ جدید</span>
                  <SwitchToggle
                    checked={draft.welcomeEnabled}
                    onChange={() => setDraft((p) => ({ ...p, welcomeEnabled: !p.welcomeEnabled }))}
                    label="پیام خوش‌آمد"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="sm:col-span-2">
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

                <div className="sm:col-span-2 glass-panel rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2">
                  <span className="font-semibold">تشکر خودکار در چت پس از دونیت</span>
                  <SwitchToggle
                    checked={draft.donationThanksEnabled}
                    onChange={() =>
                      setDraft((p) => ({ ...p, donationThanksEnabled: !p.donationThanksEnabled }))
                    }
                    label="تشکر دونیت"
                  />
                </div>

                <div className="sm:col-span-2">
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

                <div className="space-y-2">
                  <span className="block text-[var(--text-secondary)]">سکهٔ حضور در استریم زنده</span>
                  <div className="flex flex-wrap gap-1.5" role="group" aria-label="مقدار سکه حضور">
                    {([5, 10] as const).map((v) => (
                      <button key={v} type="button" disabled={session.role === 'moderator'}
                        onClick={() => setDraft((p) => ({ ...p, presenceCoins: v }))}
                        className={`px-3 py-1.5 rounded-full font-extrabold ${draft.presenceCoins === v ? 'amber-cta' : 'glass-btn'}`}>{v} سکه</button>
                    ))}
                    <span className="self-center text-[var(--text-muted)]">هر</span>
                    {([5, 10] as const).map((v) => (
                      <button key={v} type="button" disabled={session.role === 'moderator'}
                        onClick={() => setDraft((p) => ({ ...p, presenceIntervalMin: v }))}
                        className={`px-3 py-1.5 rounded-full font-extrabold ${draft.presenceIntervalMin === v ? 'amber-cta' : 'glass-btn'}`}>{v} دقیقه</button>
                    ))}
                  </div>
                  <p className="text-[11px] leading-5 text-[var(--text-muted)]">بینندهٔ فعال در چت زنده، حداکثر یک‌بار در هر بازه این سکه را می‌گیرد. فقط استریمر می‌تواند نرخ را عوض کند.</p>
                </div>
                <div>
                  <label className="block text-[var(--text-secondary)] mb-1">
                    جایزهٔ روزانهٔ اولین پیام در استریم زنده (۰ = خاموش)
                  </label>
                  <input
                    type="number"
                    disabled={session.role === 'moderator'}
                    min={0}
                    max={10000}
                    value={draft.dailyBonusPoints}
                    onChange={(e) =>
                      setDraft((p) => ({ ...p, dailyBonusPoints: Number(e.target.value) }))
                    }
                    className="glass-input w-full rounded-xl px-3 py-2 text-xs tabular-nums"
                  />
                </div>
              </div>
            </GlassCard>
          </motion.div>
        )}

        {activeTab === 'socials' && (
          <motion.div
            key="socials"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
          >
            <GlassCard className="space-y-3.5 max-w-3xl">
              <div className="space-y-1">
                <h2 className="text-sm font-extrabold text-[var(--text-primary)]">
                  شبکه‌های اجتماعی، دیسکورد و توییچ
                </h2>
                <p className="text-xs text-[var(--text-secondary)]">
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
            </GlassCard>
          </motion.div>
        )}

        {activeTab === 'backup' && (
          <motion.div
            key="backup"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
          >
            <GlassCard className="space-y-3.5 max-w-2xl">
              <div className="space-y-1">
                <h2 className="text-sm font-extrabold text-[var(--text-primary)]">
                  پشتیبان‌گیری و بازیابی تنظیمات (JSON)
                </h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  می‌توانید از تنظیمات کانال نسخهٔ پشتیبان بگیرید یا آن را از فایل JSON بازیابی کنید.
                </p>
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
                <div className="space-y-2 pt-2 border-t border-[var(--border-subtle)]">
                  <textarea
                    rows={4}
                    dir="ltr"
                    value={importText}
                    onChange={(e) => setImportText(e.target.value)}
                    placeholder='{"botEnabled": true, ...}'
                    className="glass-input w-full rounded-xl p-2.5 text-xs font-mono text-left"
                  />
                  <AmberButton
                    onClick={async () => {
                      if (await restoreSettingsJson(importText)) {
                        setJsonModal(false);
                        setImportText('');
                      }
                    }}
                    className="text-xs"
                  >
                    اعمال فایل پشتیبان
                  </AmberButton>
                </div>
              )}
            </GlassCard>
          </motion.div>
        )}
      </AnimatePresence>
    </form>)}
    </div>
  );
}
