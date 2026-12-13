import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, HeartHandshake, RefreshCw, Shield } from 'lucide-react';
import { usePatogh } from '../context/PatoghContext';
import { formatFaNumber, formatToman } from '../utils/formatters';
import { Bdi } from '../components/ui/Bdi';
import { AmberButton, GlassButton, GlassCard } from '../components/ui/GlassPrimitives';

const DONOFA_STATUS_INFO = {
  connected: { label: 'متصل و همگام با دونوفا', tone: 'text-emerald-400' },
  invalid_key: { label: 'کلید API دونوفا نامعتبر است (بدون پیشوند Api وارد کنید)', tone: 'text-rose-400' },
  rate_limited: { label: 'تعداد درخواست‌ها موقتاً محدود شده؛ چند لحظه بعد تلاش کنید', tone: 'text-[#F5B544]' },
  goal_not_found: { label: 'هدف دونیت در حساب دونوفای شما پیدا نشد', tone: 'text-[#F5B544]' },
  pending: { label: 'در انتظار همگام‌سازی', tone: 'text-[var(--text-muted)]' },
};

export function DonationsPage() {
  const {
    donationGoal,
    donations,
    updateDonationGoal,
    submitDonofaApiKey,
    syncDonofaNow,
  } = usePatogh();

  const [goalTitle, setGoalTitle] = useState(donationGoal.title);
  const [goalTarget, setGoalTarget] = useState(donationGoal.targetAmount);
  const [apiKey, setApiKey] = useState('');
  const [syncing, setSyncing] = useState(false);

  const pct = Math.min(
    100,
    Math.round((donationGoal.currentAmount / Math.max(1, donationGoal.targetAmount)) * 100)
  );

  const handleSaveGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateDonationGoal(goalTitle, goalTarget);
  };

  const handleKeySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitDonofaApiKey(apiKey);
    setApiKey('');
  };

  const handleSync = async () => {
    setSyncing(true);
    await syncDonofaNow();
    setSyncing(false);
  };

  const statusMeta = DONOFA_STATUS_INFO[donationGoal.donofaStatus];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Goal Editor & Live Progress */}
        <GlassCard className="lg:col-span-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-extrabold text-[var(--text-primary)] inline-flex items-center gap-2">
              <HeartHandshake className="w-4 h-4 text-[var(--accent-ink)]" />
              هدف دونیت فعال
            </h2>
            <GlassButton onClick={handleSync} disabled={syncing} className="min-h-[34px] px-3 py-1 text-xs">
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
              همگام‌سازی الان
            </GlassButton>
          </div>

          <div className="glass-panel rounded-2xl p-4 space-y-2.5">
            <div className="flex items-center justify-between text-xs font-bold">
              <span>{donationGoal.title}</span>
              <span className="text-[var(--accent-ink)] tabular-nums">{formatFaNumber(pct)}٪</span>
            </div>
            <div className="h-3 rounded-full bg-[var(--bg-elevated)] overflow-hidden">
              <div
                className="h-full rounded-full transition-all"
                style={{
                  width: `${pct}%`,
                  background: 'linear-gradient(90deg, #FFC966, #F5B544)',
                }}
              />
            </div>
            <div className="flex justify-between text-xs text-[var(--text-secondary)] tabular-nums">
              <span>{formatToman(donationGoal.currentAmount)}</span>
              <span>هدف: {formatToman(donationGoal.targetAmount)}</span>
            </div>
            <div className="text-[11px] text-[var(--text-muted)]">
              آخرین همگام‌سازی: {donationGoal.lastSyncedAt}
            </div>
          </div>

          <form onSubmit={handleSaveGoal} className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                عنوان هدف نمایش‌داده‌شده روی استریم
              </label>
              <input
                type="text"
                value={goalTitle}
                onChange={(e) => setGoalTitle(e.target.value)}
                className="glass-input w-full rounded-xl px-3.5 py-2 text-xs sm:text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                مبلغ هدف (تومان)
              </label>
              <input
                type="number"
                min={50000}
                step={50000}
                value={goalTarget}
                onChange={(e) => setGoalTarget(Number(e.target.value) || 1000000)}
                className="glass-input w-full rounded-xl px-3.5 py-2 text-xs tabular-nums"
              />
            </div>
            <AmberButton type="submit" className="w-full text-xs">
              به‌روزرسانی هدف دونیت
            </AmberButton>
          </form>
        </GlassCard>

        {/* Secure Donofa Key Form */}
        <GlassCard className="lg:col-span-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-extrabold text-[var(--text-primary)] inline-flex items-center gap-2">
              <Shield className="w-4 h-4 text-[var(--accent-ink)]" />
              اتصال امن کلید <Bdi>Donofa</Bdi>
            </h2>
            <span className={`text-xs font-semibold inline-flex items-center gap-1 ${statusMeta.tone}`}>
              {donationGoal.donofaStatus === 'connected' ? (
                <CheckCircle2 className="w-3.5 h-3.5" />
              ) : (
                <AlertTriangle className="w-3.5 h-3.5" />
              )}
              {statusMeta.label}
            </span>
          </div>

          <p className="text-xs text-[var(--text-secondary)] leading-6">
            فقط <strong>کلید خام دونوفا</strong> را وارد کنید؛ سرور پاتوق‌بات پیشوند{' '}
            <Bdi mono className="text-[var(--accent-ink)]">
              Api{' '}
            </Bdi>
            را به‌صورت خودکار اضافه می‌کند. این کلید مستقیماً به سرور ارسال می‌شود و هرگز در مرورگر ذخیره نمی‌گردد.
          </p>

          <form onSubmit={handleKeySubmit} className="space-y-3">
            <input
              type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder="کلید خام دونوفا (بدون پیشوند Api)"
              dir="ltr"
              className="glass-input w-full rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-left"
            />
            <AmberButton type="submit" className="w-full text-xs">
              ارسال امن کلید به سرور
            </AmberButton>
          </form>
        </GlassCard>
      </div>

      {/* Recent Donations Table */}
      <GlassCard className="space-y-3">
        <div className="text-sm font-extrabold text-[var(--text-primary)]">
          دونیت‌های اخیر ({formatFaNumber(donations.length)})
        </div>
        <div className="space-y-2.5">
          {donations.map((don) => (
            <div
              key={don.id}
              className="glass-panel rounded-2xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
            >
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-bold text-[var(--text-primary)]">{don.donorName}</span>
                  <span className="px-2 py-0.5 rounded-full bg-[var(--accent-soft)] text-[var(--accent-ink)] text-[10px] font-bold">
                    {don.platform === 'reymit' ? 'ریمیت' : 'دونوفا'}
                  </span>
                  <span className="text-[11px] text-[var(--text-muted)]">{don.timestamp}</span>
                </div>
                <p className="text-xs text-[var(--text-secondary)]">{don.message}</p>
              </div>
              <span className="text-sm font-black text-[var(--accent-ink)] tabular-nums shrink-0">
                {formatToman(don.amount)}
              </span>
            </div>
          ))}
        </div>
      </GlassCard>
    </div>
  );
}
