import { PrivateInput } from '../components/PrivateInput';
import { RedeemSource } from '../components/RedeemSource';
import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  FlaskConical,
  HeartHandshake,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { usePatogh } from '../context/PatoghContext';
import type { DonationPlatform } from '../types/patogh';
import { findMatchingGifTier, formatFaNumber, formatToman } from '../utils/formatters';
import { ActionChainEditor } from '../components/action-chain/ActionChainEditor';
import { Bdi } from '../components/ui/Bdi';
import { AmberButton, GlassButton, GlassCard } from '../components/ui/GlassPrimitives';
import { SwitchToggle } from '../components/ui/SwitchToggle';

export function GifDonationsPage() {
  const {
    session, donationGoal,
    setDonationPlatform,
    submitDonofaApiKey,
    submitReymitToken,
    gifTiers,
    addGifTier,
    updateGifTier,
    deleteGifTier,
    toggleGifTier,
    updateGifTierSteps,
  } = usePatogh();

  const [selectedTierId, setSelectedTierId] = useState(gifTiers[0]?.id ?? '');
  const [tierTitle, setTierTitle] = useState('');
  const [tierMin, setTierMin] = useState(100000);
  const [tierMax, setTierMax] = useState<string>('');
  const [donofaKeyInput, setDonofaKeyInput] = useState('');
  const [reymitTokenInput, setReymitTokenInput] = useState('');
  const [simAmount, setSimAmount] = useState(250000);

  const selectedTier = gifTiers.find((t) => t.id === selectedTierId) ?? gifTiers[0] ?? null;

  const [editTitle, setEditTitle] = useState('');
  const [editMin, setEditMin] = useState(50000);
  const [editMax, setEditMax] = useState('');

  useEffect(() => {
    if (!selectedTier) return;
    setEditTitle(selectedTier.title);
    setEditMin(selectedTier.minAmount);
    setEditMax(selectedTier.maxAmount != null ? String(selectedTier.maxAmount) : '');
  }, [selectedTier?.id, selectedTier?.title, selectedTier?.minAmount, selectedTier?.maxAmount]);

  const showDonofa = session.role!=='moderator' && (donationGoal.platform === 'donofa' || donationGoal.platform === 'both');
  const showReymit = session.role!=='moderator' && (donationGoal.platform === 'reymit' || donationGoal.platform === 'both');

  const matchedSimTier = useMemo(
    () => findMatchingGifTier(gifTiers, simAmount),
    [gifTiers, simAmount]
  );

  const handleCreateTier = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedMax = tierMax.trim() ? Number(tierMax) : null;
    if (!await addGifTier(tierTitle, tierMin, parsedMax)) return;
    setTierTitle('');
    setTierMax('');
  };

  const handleSaveTierBounds = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTier || !editTitle.trim()) return;
    const parsedMax = editMax.trim() ? Number(editMax) : null;

    updateGifTier(selectedTier.id, {
      title: editTitle.trim(),
      minAmount: editMin,
      maxAmount: parsedMax && parsedMax > 0 ? parsedMax : null,
    });
  };

  return (
    <div className="space-y-6">
      <RedeemSource tier={selectedTier?.id || ''}/>
      {/* Platform Selector: Donofa / Reymit / Both */}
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
                      ? 'text-[var(--success)] font-semibold'
                      : 'text-[var(--text-muted)]'
                  }
                >
                  {donationGoal.hasApiKeyConfigured ? 'متصل' : 'ثبت‌نشده'}
                </span>
              </div>
              <div className="flex gap-2">
                <PrivateInput
                  type="password"
                  value={donofaKeyInput}
                  onChange={(e) => setDonofaKeyInput(e.target.value)}
                  placeholder="کلید خام دونوفا (بدون پیشوند Api)"
                  dir="ltr"
                  className="glass-input flex-1 rounded-xl px-3 py-2 text-xs text-left"
                />
                <AmberButton
                  onClick={async () => {
                    if (await submitDonofaApiKey(donofaKeyInput)) setDonofaKeyInput('');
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
                      ? 'text-[var(--success)] font-semibold'
                      : 'text-[var(--accent-ink)]'
                  }
                >
                  {donationGoal.hasReymitTokenConfigured ? 'متصل' : 'در انتظار ثبت توکن'}
                </span>
              </div>
              <div className="flex gap-2">
                <PrivateInput
                  type="password"
                  value={reymitTokenInput}
                  onChange={(e) => setReymitTokenInput(e.target.value)}
                  placeholder="کلید API ریمیت"
                  dir="ltr"
                  className="glass-input flex-1 rounded-xl px-3 py-2 text-xs text-left"
                />
                <AmberButton
                  onClick={async () => {
                    if (await submitReymitToken(reymitTokenInput)) setReymitTokenInput('');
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

      {/* Tiers + Add Tier with Min & Max bounds + Simulator */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <GlassCard className="lg:col-span-4 space-y-4">
          <div className="text-sm font-extrabold text-[var(--text-primary)] inline-flex items-center gap-2">
            <Plus className="w-4 h-4 text-[var(--accent-ink)]" />
            قانون مبلغی جدید (کف و سقف دقیق)
          </div>
          <form onSubmit={handleCreateTier} className="space-y-3 text-xs">
            <input
              type="text"
              value={tierTitle}
              onChange={(e) => setTierTitle(e.target.value)}
              placeholder="عنوان قانون (مثلاً دونیت ۵۰۰ تا ۹۹۹ هزار تومان)"
              className="glass-input w-full rounded-xl px-3.5 py-2 text-xs sm:text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[10px] text-[var(--text-muted)] mb-1">کف مبلغ (تومان)</label>
                <input
                  type="number"
                  min={1000}
                  step={10000}
                  value={tierMin}
                  onChange={(e) => setTierMin(Number(e.target.value) || 50000)}
                  className="glass-input w-full rounded-xl px-3 py-2 tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[10px] text-[var(--text-muted)] mb-1">سقف مبلغ (خالی=بی‌نهایت)</label>
                <input
                  type="number"
                  min={1000}
                  step={10000}
                  value={tierMax}
                  onChange={(e) => setTierMax(e.target.value)}
                  placeholder="بدون سقف"
                  className="glass-input w-full rounded-xl px-3 py-2 tabular-nums"
                />
              </div>
            </div>
            <AmberButton type="submit" className="w-full text-xs">
              ساخت قانون گیف دونیت
            </AmberButton>
          </form>

          {/* Range Matching Simulator */}
          <div className="glass-panel rounded-2xl p-3.5 space-y-2 border border-[var(--accent-border)] text-xs">
            <div className="font-bold text-[var(--accent-ink)] inline-flex items-center gap-1.5">
              <FlaskConical className="w-3.5 h-3.5" />
              شبیه‌ساز تطبیق مبلغ دونیت
            </div>
            <input
              type="number"
              min={1000}
              step={10000}
              value={simAmount}
              onChange={(e) => setSimAmount(Number(e.target.value) || 0)}
              className="glass-input w-full rounded-xl px-3 py-1.5 tabular-nums"
            />
            <div className="text-[11px] text-[var(--text-secondary)]">
              برای مبلغ <strong>{formatToman(simAmount)}</strong>:{' '}
              {matchedSimTier ? (
                <span className="text-[var(--success)] font-bold">
                  قانون «{matchedSimTier.title}» اجرا می‌شود
                </span>
              ) : (
                <span className="text-[var(--danger)] font-bold">هیچ قانون فعالی در این بازه نیست</span>
              )}
            </div>
          </div>
        </GlassCard>

        <GlassCard className="lg:col-span-8 space-y-3">
          <div className="text-sm font-extrabold text-[var(--text-primary)] inline-flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[var(--accent-ink)]" />
            قوانین مبلغی فعال (بالاترین قانون منطبق در بازه اجرا می‌شود)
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
                    {tier.maxAmount != null && tier.maxAmount > 0
                      ? ` تا ${formatToman(tier.maxAmount)}`
                      : ' به بالا'}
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
        <GlassCard className="space-y-5">
          {/* Editable Min / Max Bounds for Selected Tier */}
          <form
            onSubmit={handleSaveTierBounds}
            className="glass-panel rounded-2xl p-4 space-y-3 border border-[var(--border-subtle)]"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-sm font-extrabold text-[var(--text-primary)] inline-flex items-center gap-2">
                <Pencil className="w-4 h-4 text-[var(--accent-ink)]" />
                ویرایش بازه‌ی مبلغی «{selectedTier.title}»
              </div>
              <GlassButton
                onClick={() => deleteGifTier(selectedTier.id)}
                className="min-h-[30px] px-3 py-1 text-[11px] text-[var(--danger)]"
              >
                <Trash2 className="w-3.5 h-3.5" />
                حذف قانون
              </GlassButton>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 text-xs items-end">
              <div className="sm:col-span-4">
                <label className="block text-[10px] text-[var(--text-muted)] mb-1">عنوان قانون</label>
                <input
                  type="text"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="glass-input w-full rounded-xl px-3 py-2"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="block text-[10px] text-[var(--text-muted)] mb-1">کف مبلغ (تومان)</label>
                <input
                  type="number"
                  min={1000}
                  step={10000}
                  value={editMin}
                  onChange={(e) => setEditMin(Number(e.target.value) || 50000)}
                  className="glass-input w-full rounded-xl px-3 py-2 tabular-nums"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="block text-[10px] text-[var(--text-muted)] mb-1">سقف مبلغ (خالی=بدون سقف)</label>
                <input
                  type="number"
                  min={1000}
                  step={10000}
                  value={editMax}
                  onChange={(e) => setEditMax(e.target.value)}
                  placeholder="بدون سقف"
                  className="glass-input w-full rounded-xl px-3 py-2 tabular-nums"
                />
              </div>
              <div className="sm:col-span-2">
                <AmberButton type="submit" className="w-full min-h-[36px] text-xs">
                  <Check className="w-3.5 h-3.5" />
                  ذخیره
                </AmberButton>
              </div>
            </div>
          </form>

          <div>
            <h2 className="text-base font-extrabold text-[var(--text-primary)] mb-3">
              ویرایش زنجیره‌ی اکشن برای «{selectedTier.title}»
            </h2>
            <ActionChainEditor
              steps={selectedTier.steps}
              onChange={(nextSteps) => updateGifTierSteps(selectedTier.id, nextSteps)}
            />
          </div>
        </GlassCard>
      )}
    </div>
  );
}
