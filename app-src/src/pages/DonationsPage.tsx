import {Receipt,ForeignSupport} from '../components/ForeignSupport';
import { PrivateInput } from '../components/PrivateInput';
import { SupportLinks } from '../components/SupportLinks';
import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  HeartHandshake,
  Plus,
  Radio,
  RefreshCw,
  RotateCcw,
  Shield,
} from 'lucide-react';
import { usePatogh } from '../context/PatoghContext';
import type { DonationRecord } from '../types/patogh';
import {
  formatFaNumber,
  formatJalaliDateTimeFa,
  formatRelativeTimeFa,
  formatToman,
} from '../utils/formatters';
import { Bdi } from '../components/ui/Bdi';
import { AmberButton, GlassButton, GlassCard } from '../components/ui/GlassPrimitives';

const DONOFA_STATUS_INFO = {
  connected: { label: 'متصل و همگام با دونوفا', tone: 'text-[var(--success)]' },
  invalid_key: { label: 'کلید API دونوفا نامعتبر است (بدون پیشوند Api وارد کنید)', tone: 'text-[var(--danger)]' },
  rate_limited: { label: 'تعداد درخواست‌ها موقتاً محدود شده؛ چند لحظه بعد تلاش کنید', tone: 'text-[var(--accent-ink)]' },
  goal_not_found: { label: 'هدف دونیت در حساب دونوفای شما پیدا نشد', tone: 'text-[var(--accent-ink)]' },
  pending: { label: 'در انتظار همگام‌سازی', tone: 'text-[var(--text-muted)]' },
};

function DonationRow({ don }: { don: DonationRecord }) {
  const rel = don.createdAtMs ? formatRelativeTimeFa(don.createdAtMs) : don.timestamp;
  const fullDateTime = don.createdAtMs ? formatJalaliDateTimeFa(don.createdAtMs) : '';

  return (
    <div className="glass-panel rounded-2xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
      <div className="space-y-1 min-w-0">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-bold text-[var(--text-primary)]">{don.donorName}</span>
          <span className="px-2 py-0.5 rounded-full bg-[var(--accent-soft)] text-[var(--accent-ink)] text-[10px] font-bold">
            {don.currency ? 'ارزی' : don.platform === 'reymit' ? 'ریمیت' : 'دونوفا'}
          </span>
          <span className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
            <Clock className="w-3 h-3 text-[var(--accent-ink)]" />
            <span>{rel}</span>
            {fullDateTime && (
              <>
                <span>·</span>
                <span className="tabular-nums">{fullDateTime}</span>
              </>
            )}
          </span>
        </div>
        <p className="text-xs text-[var(--text-secondary)]">{don.message}</p>
      </div>
      <span className="text-sm font-black text-[var(--accent-ink)] tabular-nums min-w-0">
        {don.currency ? <Receipt item={don}/> : formatToman(don.amount)}
      </span>
    </div>
  );
}

export function DonationsPage() {
  const {
    donationGoal,
    donations,
    updateDonationGoal,
    submitDonofaApiKey, submitReymitToken, setDonationPlatform,
    syncDonofaNow,
    resetCurrentStreamDonations,
    session, addDemoDonation,
  } = usePatogh();

  const [goalTitle, setGoalTitle] = useState(donationGoal.title);
  const [goalTarget, setGoalTarget] = useState(donationGoal.targetAmount);
  React.useEffect(() => setGoalTitle(donationGoal.title), [donationGoal.title]);
  React.useEffect(() => setGoalTarget(donationGoal.targetAmount), [donationGoal.targetAmount]);
  const [reymitKey, setReymitKey] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [syncing, setSyncing] = useState(false);

  const [testDonor, setTestDonor] = useState('حامی_امشب');
  const [testAmount, setTestAmount] = useState(120000);
  const [testMsg, setTestMsg] = useState('دمت گرم استریم امشب عالیه!');

  const currentStreamDonations = useMemo(
    () => donations.filter((d) => d.isCurrentStream),
    [donations]
  );

  const currentStreamTotal = useMemo(
    () => currentStreamDonations.reduce((acc, d) => acc + d.amount, 0),
    [currentStreamDonations]
  );

  const pct = Math.min(
    100,
    donationGoal.targetAmount <= 0 ? 0 : Math.round((donationGoal.currentAmount / Math.max(1, donationGoal.targetAmount)) * 100)
  );

  const handleSaveGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateDonationGoal(goalTitle, goalTarget);
  };

  const handleKeySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (await submitDonofaApiKey(apiKey)) setApiKey('');
  };

  const handleSync = async () => {
    setSyncing(true);
    await syncDonofaNow();
    setSyncing(false);
  };

  const statusMeta = DONOFA_STATUS_INFO[donationGoal.donofaStatus];

  return (
    <div className="space-y-6">
      {!session.isDemo && session.role === 'streamer' && <><ForeignSupport/><SupportLinks/></>}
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
            <div role="progressbar" aria-label="پیشرفت هدف" aria-valuenow={pct} className="h-5 rounded-full bg-[var(--bg-elevated)] overflow-hidden">
              <div
                className="h-full rounded-full transition-all"
                style={{
                  width: `${pct}%`,
                  background: 'linear-gradient(90deg, var(--accent-bright), var(--accent), #d87c42)',
                }}
              />
            </div>
            <div className="flex justify-between text-xs text-[var(--text-secondary)] tabular-nums">
              <span>{donations.some(d=>d.currency) && 'حدود '}{formatToman(donationGoal.currentAmount)}</span>
              <span>هدف: {formatToman(donationGoal.targetAmount)}</span>
            </div>
            <div className="text-[11px] text-[var(--text-muted)]">
              <strong className="block text-lg text-[var(--accent-ink)]">{!donationGoal.targetAmount ? 'یک هدف مشخص کن' : donationGoal.currentAmount >= donationGoal.targetAmount ? 'به هدف رسیدی!' : formatToman(donationGoal.targetAmount - donationGoal.currentAmount) + ' تا هدف'}</strong>
              آخرین همگام‌سازی: {donationGoal.lastSyncedAt || 'هنوز انجام نشده'}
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

        {session.role !== 'moderator' && <>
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
            <PrivateInput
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
          <form className="border-t border-white/10 pt-4 space-y-3" onSubmit={async e => {
            e.preventDefault();
            if (await submitReymitToken(reymitKey)) setReymitKey('');
          }}>
            <h2>کلید API ریمیت · {donationGoal.hasReymitTokenConfigured ? 'ثبت شده' : 'ثبت نشده'}</h2>
            <PrivateInput dir="ltr" required placeholder="کلید API ریمیت" className="glass-input p-3 rounded-xl w-full" value={reymitKey} onChange={e => setReymitKey(e.target.value)} />
            <AmberButton type="submit" className="w-full text-xs">بررسی و ثبت ریمیت</AmberButton>
          </form>
          <label className="flex items-center justify-between gap-2">منبع دونیت
            <select className="glass-input p-2 rounded-xl" value={donationGoal.platform} onChange={e=>setDonationPlatform(e.target.value as typeof donationGoal.platform)}>
              <option value="donofa">دونوفا</option><option value="reymit">ریمیت</option><option value="both">هر دو</option>
            </select>
          </label>
        </GlassCard></>}
      </div>

      {/* NEW SECTION: Current Stream Donations (دونیت‌های این استریم) */}
      <GlassCard className="space-y-4 border-[var(--accent-border)]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <h2 className="text-base font-extrabold text-[var(--text-primary)] inline-flex items-center gap-2">
              <Radio className="w-4 h-4 text-[var(--success)]" />
              دونیت‌های این استریم
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              فقط حمایت‌های ثبت‌شده در استریم جاری را با جمع کل و تعداد مجزا از تاریخچه‌ی کلی نشان می‌دهد.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="glass-panel rounded-xl px-3.5 py-2 text-xs flex items-center gap-3">
              <div>
                <span className="text-[var(--text-muted)] ml-1">جمع این استریم:</span>
                <span className="font-black text-[var(--accent-ink)] tabular-nums">
                  {formatToman(currentStreamTotal)}
                </span>
              </div>
              <span className="text-[var(--border-subtle)]">|</span>
              <div>
                <span className="text-[var(--text-muted)] ml-1">تعداد:</span>
                <span className="font-black text-[var(--text-primary)] tabular-nums">
                  {formatFaNumber(currentStreamDonations.length)}
                </span>
              </div>
            </div>

             {session.isDemo && (<>
             <GlassButton
              onClick={resetCurrentStreamDonations}
              className="min-h-[34px] px-3 py-1 text-xs"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              شروع استریم جدید
            </GlassButton>
          </>)}
          </div>
        </div>

         {session.isDemo && (<>
         {/* Quick test donation trigger */}
        <div className="glass-panel rounded-2xl p-3 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
          <input
            type="text"
            value={testDonor}
            onChange={(e) => setTestDonor(e.target.value)}
            placeholder="نام حامی"
            className="glass-input sm:col-span-3 rounded-xl px-3 py-1.5 text-xs"
          />
          <input
            type="number"
            min={10000}
            step={10000}
            value={testAmount}
            onChange={(e) => setTestAmount(Number(e.target.value) || 50000)}
            className="glass-input sm:col-span-3 rounded-xl px-3 py-1.5 text-xs tabular-nums"
          />
          <input
            type="text"
            value={testMsg}
            onChange={(e) => setTestMsg(e.target.value)}
            placeholder="پیام دونیت آزمایشی"
            className="glass-input sm:col-span-4 rounded-xl px-3 py-1.5 text-xs"
          />
          <AmberButton
            onClick={() => addDemoDonation(testDonor, testAmount, testMsg, 'donofa')}
            className="sm:col-span-2 min-h-[34px] py-1 text-xs w-full"
          >
            <Plus className="w-3.5 h-3.5" />
            تست دونیت
          </AmberButton>
        </div>

          </>)}
        {currentStreamDonations.length === 0 ? (
          <div className="glass-panel rounded-2xl p-6 text-center text-xs text-[var(--text-muted)]">
            در این استریم هنوز دونیتی ثبت نشده است؛ پس از واریز، اینجا نمایش داده می‌شود.
          </div>
        ) : (
          <div className="space-y-2.5">
            {currentStreamDonations.map((don) => (
              <DonationRow key={don.id} don={don} />
            ))}
          </div>
        )}
      </GlassCard>

      {/* Overall Recent Donations History */}
      <GlassCard className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="text-sm font-extrabold text-[var(--text-primary)]">
            همه‌ی دونیت‌های اخیر ({formatFaNumber(donations.length)})
          </div>
          <span className="text-[11px] text-[var(--text-muted)]">
            شامل زمان نسبی، تاریخ شمسی و ساعت دقیق
          </span>
        </div>
        <div className="space-y-2.5">
          {donations.map((don) => (
            <DonationRow key={don.id} don={don} />
          ))}
        </div>
      </GlassCard>
    </div>
  );
}
