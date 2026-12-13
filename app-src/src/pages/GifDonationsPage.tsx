import React, { useState } from 'react';
import { HeartHandshake, Plus, Sparkles } from 'lucide-react';
import { usePatogh } from '../context/PatoghContext';
import type { DonationPlatform } from '../types/patogh';
import { formatFaNumber, formatToman } from '../utils/formatters';
import { ActionChainEditor } from '../components/action-chain/ActionChainEditor';
import { Bdi } from '../components/ui/Bdi';
import { AmberButton, GlassCard } from '../components/ui/GlassPrimitives';
import { SwitchToggle } from '../components/ui/SwitchToggle';

export function GifDonationsPage() {
  const {
    donationGoal,
    setDonationPlatform,
    submitDonofaApiKey,
    submitReymitToken,
    gifTiers,
    addGifTier,
    toggleGifTier,
    updateGifTierSteps,
  } = usePatogh();

  const [selectedTierId, setSelectedTierId] = useState(gifTiers[0]?.id ?? '');
  const [tierTitle, setTierTitle] = useState('');
  const [tierMin, setTierMin] = useState(100000);
  const [donofaKeyInput, setDonofaKeyInput] = useState('');
  const [reymitTokenInput, setReymitTokenInput] = useState('');

  const selectedTier = gifTiers.find((t) => t.id === selectedTierId) ?? gifTiers[0] ?? null;
  const showDonofa = donationGoal.platform === 'donofa' || donationGoal.platform === 'both';
  const showReymit = donationGoal.platform === 'reymit' || donationGoal.platform === 'both';

  const handleCreateTier = (e: React.FormEvent) => {
    e.preventDefault();
    addGifTier(tierTitle, tierMin);
    setTierTitle('');
  };

  return (
    <div className="space-y-6">
      {/* Platform Selector: Donofa / Reymit / Both (Reymit form shown only when selected) */}
      <GlassCard className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold text-[var(--text-primary)] inline-flex items-center gap-2">
              <HeartHandshake className="w-4 h-4 text-[var(--accent-ink)]" />
              اتصال درگاه گیف دونیت
            </h2>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              دونوفا، ریمیت یا هر دو را هم‌زمان متصل کنید؛ کلیدها فقط به سرور ارسال می‌شوند و در مرورگر ذخیره نمی‌گردند.
            </p>
          </div>

          <div className="glass-panel rounded-full p-1 inline-flex items-center gap-1 self-start">
            {(
              [
                { id: 'donofa', label: 'فقط دونوفا' },
                { id: 'reymit', label: 'فقط ریمیت' },
                { id: 'both', label: 'هر دو هم‌زمان' },
              ] as Array<{ id: DonationPlatform; label: string }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setDonationPlatform(opt.id)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors ${
                  donationGoal.platform === opt.id
                    ? 'amber-cta'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {showDonofa && (
            <div className="glass-panel rounded-2xl p-4 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-[var(--text-primary)]">کلید خام دونوفا</span>
                <span
                  className={
                    donationGoal.hasApiKeyConfigured
                      ? 'text-emerald-400 font-semibold'
                      : 'text-[var(--text-muted)]'
                  }
                >
                  {donationGoal.hasApiKeyConfigured ? 'متصل' : 'ثبت‌نشده'}
                </span>
              </div>
              <div className="flex gap-2">
                <input
                  type="password"
                  value={donofaKeyInput}
                  onChange={(e) => setDonofaKeyInput(e.target.value)}
                  placeholder="کلید خام دونوفا (بدون پیشوند Api)"
                  dir="ltr"
                  className="glass-input flex-1 rounded-xl px-3 py-2 text-xs text-left"
                />
                <AmberButton
                  onClick={() => {
                    void submitDonofaApiKey(donofaKeyInput);
                    setDonofaKeyInput('');
                  }}
                  className="min-h-[36px] px-4 py-1 text-xs"
                >
                  ثبت کلید
                </AmberButton>
              </div>
              <p className="text-[11px] text-[var(--text-muted)]">
                سرور پیشوند <Bdi mono>Api </Bdi> را به‌طور خودکار به درخواست اضافه می‌کند.
              </p>
            </div>
          )}

          {showReymit && (
            <div className="glass-panel rounded-2xl p-4 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-[var(--text-primary)]">توکن اختصاصی ریمیت (Reymit)</span>
                <span
                  className={
                    donationGoal.hasReymitTokenConfigured
                      ? 'text-emerald-400 font-semibold'
                      : 'text-[var(--accent-ink)]'
                  }
                >
                  {donationGoal.hasReymitTokenConfigured ? 'متصل' : 'در انتظار ثبت توکن'}
                </span>
              </div>
              <div className="flex gap-2">
                <input
                  type="password"
                  value={reymitTokenInput}
                  onChange={(e) => setReymitTokenInput(e.target.value)}
                  placeholder="Reymit Webhook / Token"
                  dir="ltr"
                  className="glass-input flex-1 rounded-xl px-3 py-2 text-xs text-left"
                />
                <AmberButton
                  onClick={() => {
                    void submitReymitToken(reymitTokenInput);
                    setReymitTokenInput('');
                  }}
                  className="min-h-[36px] px-4 py-1 text-xs"
                >
                  اتصال ریمیت
                </AmberButton>
              </div>
            </div>
          )}
        </div>
      </GlassCard>

      {/* Tiers + Add Tier */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <GlassCard className="lg:col-span-4 space-y-3.5">
          <div className="text-sm font-extrabold text-[var(--text-primary)] inline-flex items-center gap-2">
            <Plus className="w-4 h-4 text-[var(--accent-ink)]" />
            قانون مبلغی جدید
          </div>
          <form onSubmit={handleCreateTier} className="space-y-3">
            <input
              type="text"
              value={tierTitle}
              onChange={(e) => setTierTitle(e.target.value)}
              placeholder="عنوان قانون (مثلاً دونیت از ۵۰۰ هزار تومان)"
              className="glass-input w-full rounded-xl px-3.5 py-2 text-xs sm:text-sm"
            />
            <input
              type="number"
              min={10000}
              step={10000}
              value={tierMin}
              onChange={(e) => setTierMin(Number(e.target.value) || 50000)}
              placeholder="حداقل مبلغ به تومان"
              className="glass-input w-full rounded-xl px-3.5 py-2 text-xs tabular-nums"
            />
            <AmberButton type="submit" className="w-full text-xs">
              ساخت قانون گیف دونیت
            </AmberButton>
          </form>
        </GlassCard>

        <GlassCard className="lg:col-span-8 space-y-3">
          <div className="text-sm font-extrabold text-[var(--text-primary)] inline-flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[var(--accent-ink)]" />
            قوانین مبلغی فعال (بالاترین بازه‌ی منطبق اجرا می‌شود)
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {gifTiers.map((tier) => {
              const isSelected = tier.id === selectedTier?.id;
              return (
                <div
                  key={tier.id}
                  onClick={() => setSelectedTierId(tier.id)}
                  className={`cursor-pointer rounded-2xl p-3.5 space-y-2 border transition-colors ${
                    isSelected
                      ? 'bg-[var(--accent-soft)] border-[var(--accent-border)]'
                      : 'glass-panel border-[var(--border-subtle)]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="text-xs font-bold text-[var(--text-primary)]">{tier.title}</div>
                    <div onClick={(e) => e.stopPropagation()}>
                      <SwitchToggle
                        checked={tier.enabled}
                        onChange={() => toggleGifTier(tier.id)}
                        label={`فعال‌سازی ${tier.title}`}
                      />
                    </div>
                  </div>
                  <div className="text-xs font-black text-[var(--accent-ink)] tabular-nums">
                    از {formatToman(tier.minAmount)}
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)]">
                    {formatFaNumber(tier.steps.length)} مرحله روی صحنه
                  </div>
                </div>
              );
            })}
          </div>
        </GlassCard>
      </div>

      {selectedTier && (
        <GlassCard className="space-y-4">
          <h2 className="text-base font-extrabold text-[var(--text-primary)]">
            ویرایش زنجیره‌ی اکشن برای «{selectedTier.title}»
          </h2>
          <ActionChainEditor
            steps={selectedTier.steps}
            onChange={(nextSteps) => updateGifTierSteps(selectedTier.id, nextSteps)}
          />
        </GlassCard>
      )}
    </div>
  );
}
