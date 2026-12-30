import {ImportCommands} from './assistant/Import';
import {NetworkIcon} from '../components/NetworkIcon';
import { PrivateInput } from '../components/PrivateInput';
import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { LockKeyhole, Archive, Coins, Download, HeartHandshake, Save, Settings, Share2, Upload, Users } from 'lucide-react';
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
  const [saving, setSaving] = useState(false);
  const baseline = React.useRef(settings);
  const dirty = JSON.stringify(draft) !== JSON.stringify(settings);
  React.useEffect(() => {
    const previous = baseline.current;
    baseline.current = settings;
    setDraft(current => JSON.stringify(current) === JSON.stringify(previous) ? settings : current);
  }, [settings]);
  React.useEffect(() => { setDraft(settings); }, [session.channel, session.role]);
  const [activeTab, setActiveTab] = useState<SettingsTab>(initialTab);
  React.useEffect(() => {
    if(initialTab==='bot'&&sessionStorage.getItem('pb-open-social')==='1'){
      sessionStorage.removeItem('pb-open-social');setActiveTab('socials');
    }
  },[initialTab]);
  const [jsonModal, setJsonModal] = useState(false);
  const [importText, setImportText] = useState('');

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      if (await updateSettings(draft)) setDraft(current => current === draft ? baseline.current : current);
    } finally { setSaving(false); }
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
    <div className="space-y-5">
      <div className="pb-toolbar">
        <SegmentedTabs
          layoutId="settings-tabs"
          ariaLabel="بخش‌های تنظیمات"
          value={activeTab}
          onChange={setActiveTab}
          items={[
            { id: 'bot', label: 'رفتار ربات', icon: Settings },
            { id: 'socials', label: 'شبکه‌های اجتماعی', icon: Share2 },
            { id: 'moderators', label: 'مدیران کانال', icon: session.role==='moderator'?LockKeyhole:Users, disabled:session.role==='moderator' },
            { id: 'backup', label: 'پشتیبان‌گیری', icon: session.role==='moderator'?LockKeyhole:Archive, disabled:session.role==='moderator' },
          ]}
        />
        {dirty && activeTab !== 'moderators' && <GlassButton type="button" disabled={saving} onClick={() => setDraft(settings)}>لغو تغییرات ذخیره‌نشده</GlassButton>}
        {activeTab !== 'moderators' && activeTab !== 'backup' && <AmberButton disabled={saving} aria-busy={saving} type="submit"  form="patogh-settings-form" className="px-5">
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
            <div className="space-y-4 lg:space-y-5">
              <p className="pb-intro">
                خوش‌آمد و تشکر دونیت ساده اینجاست؛ برای واکنش‌های پیشرفته از بخش «اتوماسیون‌ها» استفاده کنید.
              </p>
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:gap-5">
                <GlassCard className="space-y-4">
                  <div className="pb-card-head">
                    <h2>
                      <Settings className="w-4 h-4" />
                      تنظیمات رفتار ربات در چت
                    </h2>
                  </div>
                  <div className="grid grid-cols-1 gap-2.5 text-[13px] sm:grid-cols-2">
                    <div className="glass-panel flex items-center justify-between gap-2 px-3.5 py-2.5">
                      <span className="font-semibold">فعال‌بودن ربات در کانال</span>
                      <SwitchToggle
                        checked={draft.botEnabled}
                        onChange={() => setDraft((p) => ({ ...p, botEnabled: !p.botEnabled }))}
                        label="وضعیت کل ربات"
                      />
                    </div>
                    <div className="glass-panel flex items-center justify-between gap-2 px-3.5 py-2.5">
                      <span className="font-semibold">خوش‌آمد به بینندهٔ جدید</span>
                      <SwitchToggle
                        checked={draft.welcomeEnabled}
                        onChange={() => setDraft((p) => ({ ...p, welcomeEnabled: !p.welcomeEnabled }))}
                        label="پیام خوش‌آمد"
                      />
                    </div>
                  </div>
                  <div className="text-[13px]">
                    <label className="mb-1.5 block text-[var(--text-secondary)]">
                      متن خوش‌آمد (از <Bdi mono>{'{user}'}</Bdi> استفاده کنید)
                    </label>
                    <input
                      type="text"
                      aria-label="متن خوش‌آمد" value={draft.welcomeMessage}
                      onChange={(e) => setDraft((p) => ({ ...p, welcomeMessage: e.target.value }))}
                      className="glass-input w-full px-3.5 py-2.5 text-sm"
                    />
                  </div>
                </GlassCard>

                <GlassCard className="space-y-4">
                  <div className="pb-card-head">
                    <h2>
                      <HeartHandshake className="w-4 h-4" />
                      تشکر دونیت در چت
                    </h2>
                  </div>
                  <div className="glass-panel flex items-center justify-between gap-2 px-3.5 py-2.5 text-[13px]">
                    <span className="font-semibold">تشکر خودکار در چت پس از دونیت</span>
                    <SwitchToggle
                      checked={draft.donationThanksEnabled}
                      onChange={() =>
                        setDraft((p) => ({ ...p, donationThanksEnabled: !p.donationThanksEnabled }))
                      }
                      label="تشکر دونیت"
                    />
                  </div>
                  <div className="text-[13px]">
                    <label className="mb-1.5 block text-[var(--text-secondary)]">
                      الگوی تشکر دونیت (<Bdi mono>{'{donor}'}</Bdi> و <Bdi mono>{'{amount}'}</Bdi>)
                    </label>
                    <input
                      type="text"
                      aria-label="الگوی تشکر دونیت" value={draft.donationThanksTemplate}
                      onChange={(e) =>
                        setDraft((p) => ({ ...p, donationThanksTemplate: e.target.value }))
                      }
                      className="glass-input w-full px-3.5 py-2.5 text-sm"
                    />
                  </div>
                </GlassCard>
              </div>

              <GlassCard className="space-y-4">
                <div className="pb-card-head">
                  <h2>
                    <Coins className="w-4 h-4" />
                    سکه و جایزهٔ حضور
                  </h2>
                </div>
                <div className="grid grid-cols-1 gap-4 text-[13px] lg:grid-cols-2">
                  <div className="space-y-2">
                    <span className="block text-[var(--text-secondary)]">سکهٔ حضور در استریم زنده</span>
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="pb-segmented" role="group" aria-label="مقدار سکه حضور">
                        {([5, 10] as const).map((v) => (
                          <button key={v} type="button" disabled={session.role === 'moderator'}
                            aria-pressed={draft.presenceCoins === v}
                            onClick={() => setDraft((p) => ({ ...p, presenceCoins: v }))}>{v} سکه</button>
                        ))}
                      </div>
                      <span className="text-[var(--text-muted)]">هر</span>
                      <div className="pb-segmented" role="group" aria-label="بازه سکه حضور">
                        {([5, 10] as const).map((v) => (
                          <button key={v} type="button" disabled={session.role === 'moderator'}
                            aria-pressed={draft.presenceIntervalMin === v}
                            onClick={() => setDraft((p) => ({ ...p, presenceIntervalMin: v }))}>{v} دقیقه</button>
                        ))}
                      </div>
                    </div>
                    <p className="pb-card-sub">بینندهٔ فعال در چت زنده، حداکثر یک‌بار در هر بازه این سکه را می‌گیرد. فقط استریمر می‌تواند نرخ را عوض کند.</p>
                  </div>
                  <div>
                    <label className="mb-1.5 block text-[var(--text-secondary)]">
                      جایزهٔ روزانهٔ اولین پیام در استریم زنده (۰ = خاموش)
                    </label>
                    <input
                      type="number"
                      disabled={session.role === 'moderator'}
                      min={0}
                      max={10000}
                      aria-label="جایزهٔ روزانهٔ اولین پیام" value={draft.dailyBonusPoints}
                      onChange={(e) =>
                        setDraft((p) => ({ ...p, dailyBonusPoints: Number(e.target.value) }))
                      }
                      className="glass-input w-full px-3.5 py-2.5 text-sm tabular-nums"
                    />
                  </div>
                </div>
              </GlassCard>
            </div>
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
            <GlassCard className="space-y-4">
              <div className="space-y-1">
                <div className="pb-card-head">
                  <h2>
                    <Share2 className="w-4 h-4" />
                    شبکه‌های اجتماعی، دیسکورد و توییچ
                  </h2>
                </div>
                <p className="pb-card-sub">
                  با ذخیره‌ی هر لینک، دستور متناظر آن (<Bdi>!اینستا</Bdi>، <Bdi>!دیسکورد</Bdi>،{' '}
                  <Bdi>!توییچ</Bdi> و ...) خودکار در چت ساخته می‌شود.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4 text-[13px] sm:grid-cols-2 lg:grid-cols-3">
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
                  <div key={s.key} className="network-field"><NetworkIcon id={s.key}/>
                    <label className="mb-1.5 block text-[var(--text-secondary)]">{s.label}</label>
                    <PrivateInput
                      type="text" aria-label={s.label}
                      dir="ltr"
                      value={draft.socials[s.key]}
                      onChange={(e) =>
                        setDraft((p) => ({
                          ...p,
                          socials: { ...p.socials, [s.key]: e.target.value },
                        }))
                      }
                      className="glass-input w-full px-3.5 py-2.5 text-sm text-left"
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
            <div className="space-y-4 lg:space-y-5">
              <p className="pb-intro">
                این فایل فقط پیش‌نویس تنظیمات ربات و لینک‌هاست. فرمان‌ها، تایمرها، ویجت‌ها و تاریخچهٔ کانال در آن نیستند.
              </p>
              <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2 lg:gap-5">
                <GlassCard className="space-y-4">
                  <div className="pb-card-head">
                    <h2>
                      <Download className="w-4 h-4" />
                      پشتیبان‌گیری از تنظیمات (JSON)
                    </h2>
                  </div>
                  <GlassButton onClick={handleExportBackup}>
                    <Download className="w-4 h-4" />
                    دانلود فایل پشتیبان
                  </GlassButton>
                </GlassCard>
                <GlassCard className="space-y-4">
                  <div className="pb-card-head">
                    <h2>
                      <Upload className="w-4 h-4" />
                      بازیابی تنظیمات (JSON)
                    </h2>
                  </div>
                  {!session.isDemo&&session.role==="streamer"&&<ImportCommands/>}
                  <GlassButton onClick={() => setJsonModal((v) => !v)} aria-expanded={jsonModal}>
                    <Upload className="w-4 h-4" />
                    بازیابی از JSON
                  </GlassButton>
                  {jsonModal && (
                    <div className="space-y-3 border-t border-[var(--border-subtle)] pt-4">
                      <textarea
                    rows={4}
                    dir="ltr"
                    aria-label="فایل تنظیمات JSON" value={importText}
                    onChange={(e) => setImportText(e.target.value)}
                    placeholder='{"botEnabled": true, ...}'
                    className="glass-input w-full p-3 text-[13px] font-mono text-left"
                  />
                  <AmberButton
                    onClick={async () => {
                      if (await restoreSettingsJson(importText)) {
                        setDraft(baseline.current);
                        setJsonModal(false);
                        setImportText('');
                      }
                    }}
                  >
                        اعمال فایل پشتیبان
                      </AmberButton>
                    </div>
                  )}
                </GlassCard>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </form>)}
    </div>
  );
}
