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
import { AmberButton, GlassButton, GlassCard, SegmentedTabs } from '../components/ui/GlassPrimitives';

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
  const [tab, setTab] = useState<'overview' | 'connect' | 'links' | 'foreign'>('overview');
  const [listFilter, setListFilter] = useState<'all' | 'current' | 'donofa' | 'reymit' | 'foreign'>('all');
  const [editDonofaKey, setEditDonofaKey] = useState(false);
  const [editReymitKey, setEditReymitKey] = useState(false);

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
    if (await submitDonofaApiKey(apiKey)) { setApiKey(''); setEditDonofaKey(false); }
  };

  const handleSync = async () => {
    setSyncing(true);
    await syncDonofaNow();
    setSyncing(false);
  };

  const statusMeta = DONOFA_STATUS_INFO[donationGoal.donofaStatus];
  const donofaDone = donationGoal.hasApiKeyConfigured || donationGoal.donofaStatus === 'connected';
  const reymitDone = donationGoal.hasReymitTokenConfigured;
  const filteredDonations = donations.filter((d) =>
    listFilter === 'all' ? true
    : listFilter === 'current' ? d.isCurrentStream
    : listFilter === 'foreign' ? !!d.currency
    : d.platform === listFilter && !d.currency);
  const filterCount = (key: typeof listFilter) => donations.filter((d) =>
    key === 'all' ? true : key === 'current' ? d.isCurrentStream
    : key === 'foreign' ? !!d.currency : d.platform === key && !d.currency).length;

  return (
    <div className="space-y-5">
      <SegmentedTabs layoutId="donations-tabs" ariaLabel="دسته‌های دونیت" value={tab} onChange={setTab}
        items={[
          { id: 'overview', label: 'هدف و فهرست' },
          ...(session.role !== 'moderator' ? [{ id: 'connect' as const, label: 'اتصال و کلید امن' }] : []),
          ...(!session.isDemo && session.role === 'streamer'
            ? [{ id: 'links' as const, label: 'لینک حمایت' }, { id: 'foreign' as const, label: 'حمایت ارزی' }]
            : []),
        ]} />
      {tab === 'links' && !session.isDemo && session.role === 'streamer' && <SupportLinks />}
      {tab === 'foreign' && !session.isDemo && session.role === 'streamer' && <ForeignSupport />}
      {(tab === 'overview' || tab === 'connect') && <>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Goal Editor & Live Progress */}
        {tab === 'overview' && <GlassCard className="lg:col-span-12 space-y-4">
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

          <div className="relative overflow-hidden rounded-3xl border border-[var(--accent-border)] bg-gradient-to-br from-[#F5B544]/25 via-[#1A1206]/80 to-[#8B7CF6]/20 p-4 sm:p-5">
            <div className="flex items-center gap-4">
              <div className="relative shrink-0 w-24 h-24 rounded-full grid place-items-center"
                style={{ background: `conic-gradient(#F5B544 ${pct * 3.6}deg, rgba(255,255,255,0.10) 0deg)` }}
                role="progressbar" aria-label="پیشرفت هدف" aria-valuenow={pct}>
                <div className="w-[76px] h-[76px] rounded-full bg-[#14101d] grid place-items-center text-center">
                  <span className="text-lg font-black text-[#FFC966] tabular-nums">{formatFaNumber(pct)}٪</span>
                </div>
              </div>
              <div className="min-w-0 space-y-1">
                <div className="text-sm font-extrabold truncate">{donationGoal.title}</div>
                <div className="text-xl font-black text-[var(--accent-ink)] tabular-nums">
                  {donations.some(d=>d.currency) && 'حدود '}{formatToman(donationGoal.currentAmount)}
                </div>
                <div className="text-xs text-[var(--text-secondary)] tabular-nums">از هدف {formatToman(donationGoal.targetAmount)}</div>
                <strong className="block text-sm text-[#FFC966]">
                  {!donationGoal.targetAmount ? 'یک هدف مشخص کن' : donationGoal.currentAmount >= donationGoal.targetAmount ? 'به هدف رسیدی! 🎉' : formatToman(donationGoal.targetAmount - donationGoal.currentAmount) + ' تا هدف'}
                </strong>
              </div>
            </div>
            <div className="mt-4 space-y-1.5">
              <div className="h-3.5 rounded-full bg-black/35 overflow-hidden">
                <div className="h-full rounded-full transition-all duration-700"
                  style={{ width: `${pct}%`, background: 'linear-gradient(90deg, #FFC966, #F5B544, #d87c42, #8B7CF6)' }} />
              </div>
              <div className="flex justify-between text-[10px] font-bold text-[var(--text-muted)] tabular-nums">
                {[0, 25, 50, 75, 100].map((m) => (
                  <span key={m} className={pct >= m ? 'text-[var(--accent-ink)]' : ''}>{formatFaNumber(m)}٪</span>
                ))}
              </div>
              <div className="text-[11px] text-[var(--text-muted)]">آخرین همگام‌سازی: {donationGoal.lastSyncedAt || 'هنوز انجام نشده'}</div>
            </div>
          </div>

          <form onSubmit={handleSaveGoal} className="grid sm:grid-cols-[1fr_220px_auto] gap-3 items-end">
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
        </GlassCard>}

        {tab === 'connect' && session.role !== 'moderator' && <>
        <GlassCard className="lg:col-span-12 space-y-4">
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

          {donofaDone && !editDonofaKey ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--success-border)] bg-[var(--success-soft)] px-3.5 py-2.5 text-xs">
              <span className="inline-flex items-center gap-1.5 font-bold text-[var(--success)]"><CheckCircle2 className="w-4 h-4" /> کلید دونوفا امن روی سرور ثبت شده است.</span>
              <GlassButton className="text-[11px] min-h-[30px] py-1" onClick={() => setEditDonofaKey(true)}>تغییر کلید</GlassButton>
            </div>
          ) : (<>
          <p className="text-xs text-[var(--text-secondary)] leading-6">
            فقط <strong>کلید خام دونوفا</strong> را وارد کنید؛ سرور پاتوق‌بات پیشوند{' '}
            <Bdi mono className="text-[var(--accent-ink)]">Api </Bdi>
            را خودکار اضافه می‌کند. کلید مستقیم به سرور می‌رود و هرگز در مرورگر ذخیره نمی‌شود.
          </p>
          <form onSubmit={handleKeySubmit} className="flex flex-wrap gap-2">
            <PrivateInput
              type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder="کلید خام دونوفا (بدون پیشوند Api)"
              dir="ltr"
              className="glass-input flex-1 min-w-[220px] rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-left"
            />
            <AmberButton type="submit" className="text-xs">ارسال امن کلید به سرور</AmberButton>
            {donofaDone && <GlassButton className="text-xs" onClick={() => { setEditDonofaKey(false); setApiKey(''); }}>لغو</GlassButton>}
          </form>
          </>)}
          <div className="border-t border-white/10 pt-4 space-y-3">
            <h2 className="text-sm font-extrabold">کلید API ریمیت · {reymitDone ? 'ثبت شده' : 'ثبت نشده'}</h2>
            {reymitDone && !editReymitKey ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--success-border)] bg-[var(--success-soft)] px-3.5 py-2.5 text-xs">
                <span className="inline-flex items-center gap-1.5 font-bold text-[var(--success)]"><CheckCircle2 className="w-4 h-4" /> کلید ریمیت امن روی سرور ثبت شده است.</span>
                <GlassButton className="text-[11px] min-h-[30px] py-1" onClick={() => setEditReymitKey(true)}>تغییر کلید</GlassButton>
              </div>
            ) : (
              <form className="flex flex-wrap gap-2" onSubmit={async e => {
                e.preventDefault();
                if (await submitReymitToken(reymitKey)) { setReymitKey(''); setEditReymitKey(false); }
              }}>
                <PrivateInput dir="ltr" required placeholder="کلید API ریمیت" className="glass-input px-3.5 py-2.5 rounded-xl flex-1 min-w-[220px] text-left" value={reymitKey} onChange={e => setReymitKey(e.target.value)} />
                <AmberButton type="submit" className="text-xs">بررسی و ثبت ریمیت</AmberButton>
                {reymitDone && <GlassButton className="text-xs" onClick={() => { setEditReymitKey(false); setReymitKey(''); }}>لغو</GlassButton>}
              </form>
            )}
          </div>
          <label className="flex items-center justify-between gap-2">منبع دونیت
            <select className="glass-input p-2 rounded-xl" value={donationGoal.platform} onChange={e=>setDonationPlatform(e.target.value as typeof donationGoal.platform)}>
              <option value="donofa">دونوفا</option><option value="reymit">ریمیت</option><option value="both">هر دو</option>
            </select>
          </label>
        </GlassCard></>}
      </div>

      {tab === 'overview' && <>
      {/* Current Stream Donations */}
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
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-sm font-extrabold text-[var(--text-primary)]">
            دونیت‌ها ({formatFaNumber(filteredDonations.length)})
          </div>
          <span className="text-[11px] text-[var(--text-muted)]">زمان نسبی، تاریخ شمسی و ساعت دقیق</span>
        </div>
        <SegmentedTabs layoutId="donation-list-filter" ariaLabel="دسته‌بندی دونیت‌ها" value={listFilter} onChange={setListFilter}
          items={[
            { id: 'all', label: 'همه', count: filterCount('all') },
            { id: 'current', label: 'این استریم', count: filterCount('current') },
            { id: 'donofa', label: 'دونوفا', count: filterCount('donofa') },
            { id: 'reymit', label: 'ریمیت', count: filterCount('reymit') },
            { id: 'foreign', label: 'ارزی', count: filterCount('foreign') },
          ]} />
        {filteredDonations.length === 0 ? (
          <div className="glass-panel rounded-2xl p-5 text-center text-xs text-[var(--text-muted)]">در این دسته دونیتی ثبت نشده است.</div>
        ) : (
        <div className="space-y-2.5">
          {filteredDonations.map((don) => (
            <DonationRow key={don.id} don={don} />
          ))}
        </div>)}
      </GlassCard>
      </>}
      </>}
    </div>
  );
}
