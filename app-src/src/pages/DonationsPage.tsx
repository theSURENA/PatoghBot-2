import {Receipt,ForeignSupport} from '../components/ForeignSupport';
import { PrivateInput } from '../components/PrivateInput';
import { SupportLinks } from '../components/SupportLinks';
import React, { useMemo, useState } from 'react';
import {
  AlertTriangle, LockKeyhole,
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
import { AmberButton, GlassButton, GlassCard, SegmentedTabs, StatusBadge } from '../components/ui/GlassPrimitives';
import { SurfaceState } from '../components/ui/SurfaceState';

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
    <div className="gift-record glass-panel p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
      <div className="space-y-1 min-w-0">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-bold text-[var(--text-primary)]"><bdi>{don.donorName}</bdi></span>
          <StatusBadge tone="accent">
            {don.currency ? 'ارزی' : don.platform === 'reymit' ? 'ریمیت' : 'دونوفا'}
          </StatusBadge>
          <span className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
            <Clock className="w-3 h-3 text-[var(--accent-ink)]" />
            <span>{rel==='—'?'زمان نامشخص':rel}</span>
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
      <div className="text-sm font-black text-[var(--accent-ink)] tabular-nums min-w-0">
        {don.currency ? <Receipt item={don}/> : formatToman(don.amount)}
      </div>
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

  const [query,filter]=useState('');
  React.useEffect(()=>{
    if(session.role!=='moderator'&&sessionStorage.getItem('pb-open-keys')==='1'){
      sessionStorage.removeItem('pb-open-keys');setTab('connect');
    }
  },[session.role]);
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
  const normalize=(s:string)=>s.toLowerCase().replace(/ي/g,'ی').replace(/ك/g,'ک').replace(/[۰-۹٠-٩]/g,d=>String(d.charCodeAt(0)%16)).replace(/[٬,]/g,'').trim();
  const term=normalize(query);
  const matches=term?donations.filter(d=>normalize([d.donorName,d.message,d.amount,d.original_amount,d.currency].join(' ')).includes(term)):donations;
  const filteredDonations = matches.filter((d) =>
    listFilter === 'all' ? true
    : listFilter === 'current' ? d.isCurrentStream
    : listFilter === 'foreign' ? !!d.currency
    : d.platform === listFilter && !d.currency);
  const filterCount = (key: typeof listFilter) => matches.filter((d) =>
    key === 'all' ? true : key === 'current' ? d.isCurrentStream
    : key === 'foreign' ? !!d.currency : d.platform === key && !d.currency).length;

  return (
    <div className="space-y-5">
      <div className="pb-toolbar">
      <SegmentedTabs layoutId="donations-tabs" ariaLabel="دسته‌های دونیت" value={tab} onChange={setTab}
        items={[
          { id: 'overview', label: 'هدف و فهرست' },
          { id: 'connect', label: 'اتصال و کلید امن', disabled: session.role==='moderator', icon: session.role==='moderator'?LockKeyhole:undefined },
          ...(!session.isDemo
            ? [{ id: 'links' as const, label: 'لینک حمایت' }, { id: 'foreign' as const, label: 'حمایت ارزی' }].map(item=>({...item,disabled:session.role!=='streamer',icon:session.role!=='streamer'?LockKeyhole:undefined}))
            : []),
        ]} />
      </div>
      {tab === 'links' && !session.isDemo && session.role === 'streamer' && <SupportLinks />}
      {tab === 'foreign' && !session.isDemo && session.role === 'streamer' && <ForeignSupport />}
      {(tab === 'overview' || tab === 'connect') && <>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Goal Editor & Live Progress */}
        {tab === 'overview' && <GlassCard className="lg:col-span-12 space-y-4">
          <div className="pb-card-head">
            <h2><HeartHandshake className="w-4 h-4" /> هدف دونیت فعال</h2>
            <GlassButton onClick={handleSync} disabled={syncing} className="text-xs">
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
              همگام‌سازی الان
            </GlassButton>
          </div>

          <div className="glass-panel relative overflow-hidden p-4 sm:p-5">
            <div className="flex items-center gap-4">
              <div className="relative shrink-0 w-24 h-24 rounded-full grid place-items-center"
                style={{ background: `conic-gradient(var(--accent) ${pct * 3.6}deg, var(--bg-elevated) 0deg)` }}
                role="progressbar" aria-label="پیشرفت هدف" aria-valuenow={pct}>
                <div className="w-[76px] h-[76px] rounded-full bg-[var(--bg-elevated)] grid place-items-center text-center">
                  <span className="text-lg font-black text-[var(--accent-ink)] tabular-nums">{formatFaNumber(pct)}٪</span>
                </div>
              </div>
              <div className="min-w-0 space-y-1">
                <div className="text-sm font-extrabold truncate">{donationGoal.title}</div>
                <div className="text-xl font-black text-[var(--accent-ink)] tabular-nums">
                  {donations.some(d=>d.currency) && 'حدود '}{formatToman(donationGoal.currentAmount)}
                </div>
                <div className="text-xs text-[var(--text-secondary)] tabular-nums">از هدف {formatToman(donationGoal.targetAmount)}</div>
                <strong className="block text-sm text-[var(--accent-ink)]">
                  {!donationGoal.targetAmount ? 'یک هدف مشخص کن' : donationGoal.currentAmount >= donationGoal.targetAmount ? 'به هدف رسیدی! 🎉' : formatToman(donationGoal.targetAmount - donationGoal.currentAmount) + ' تا هدف'}
                </strong>
              </div>
            </div>
            <div className="mt-4 space-y-1.5">
              <div className="h-3.5 rounded-full bg-[var(--bg-elevated)] overflow-hidden">
                <div className="h-full rounded-full transition-all duration-700"
                  style={{ width: `${pct}%`, background: 'var(--accent)' }} />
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
                className="glass-input w-full px-3.5 py-2 text-xs sm:text-sm"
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
                className="glass-input w-full px-3.5 py-2 text-xs tabular-nums"
              />
            </div>
            <AmberButton type="submit" className="w-full text-xs">
              به‌روزرسانی هدف دونیت
            </AmberButton>
          </form>
        </GlassCard>}

        {tab === 'connect' && session.role !== 'moderator' && <>
        <GlassCard className="lg:col-span-12 space-y-4">
          <div className="pb-card-head">
            <h2><Shield className="w-4 h-4" /> اتصال امن کلید <Bdi>Donofa</Bdi></h2>
            <StatusBadge tone={donationGoal.donofaStatus === 'connected' ? 'success' : donationGoal.donofaStatus === 'invalid_key' ? 'danger' : donationGoal.donofaStatus === 'pending' ? 'muted' : 'accent'}>
              {donationGoal.donofaStatus === 'connected' ? (
                <CheckCircle2 className="w-3.5 h-3.5" />
              ) : (
                <AlertTriangle className="w-3.5 h-3.5" />
              )}
              {statusMeta.label}
            </StatusBadge>
          </div>

          {donofaDone && !editDonofaKey ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-[14px] border border-[var(--success-border)] bg-[var(--success-soft)] px-3.5 py-2.5 text-xs">
              <span className="inline-flex items-center gap-1.5 font-bold text-[var(--success)]"><CheckCircle2 className="w-4 h-4" /> کلید دونوفا امن روی سرور ثبت شده است.</span>
              <GlassButton className="text-xs" onClick={() => setEditDonofaKey(true)}>تغییر کلید</GlassButton>
            </div>
          ) : (<>
          <p className="pb-card-sub">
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
              className="glass-input flex-1 min-w-[220px] px-3.5 py-2.5 text-xs sm:text-sm text-left"
            />
            <AmberButton type="submit" className="text-xs">ارسال امن کلید به سرور</AmberButton>
            {donofaDone && <GlassButton className="text-xs" onClick={() => { setEditDonofaKey(false); setApiKey(''); }}>لغو</GlassButton>}
          </form>
          </>)}
          <div className="border-t border-[var(--border-subtle)] pt-4 space-y-3">
            <div className="pb-card-head"><h3>کلید API ریمیت</h3><StatusBadge tone={reymitDone ? 'success' : 'muted'}>{reymitDone ? 'ثبت شده' : 'ثبت نشده'}</StatusBadge></div>
            {reymitDone && !editReymitKey ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-[14px] border border-[var(--success-border)] bg-[var(--success-soft)] px-3.5 py-2.5 text-xs">
                <span className="inline-flex items-center gap-1.5 font-bold text-[var(--success)]"><CheckCircle2 className="w-4 h-4" /> کلید ریمیت امن روی سرور ثبت شده است.</span>
                <GlassButton className="text-xs" onClick={() => setEditReymitKey(true)}>تغییر کلید</GlassButton>
              </div>
            ) : (
              <form className="flex flex-wrap gap-2" onSubmit={async e => {
                e.preventDefault();
                if (await submitReymitToken(reymitKey)) { setReymitKey(''); setEditReymitKey(false); }
              }}>
                <PrivateInput dir="ltr" required placeholder="کلید API ریمیت" className="glass-input px-3.5 py-2.5 flex-1 min-w-[220px] text-left" value={reymitKey} onChange={e => setReymitKey(e.target.value)} />
                <AmberButton type="submit" className="text-xs">بررسی و ثبت ریمیت</AmberButton>
                {reymitDone && <GlassButton className="text-xs" onClick={() => { setEditReymitKey(false); setReymitKey(''); }}>لغو</GlassButton>}
              </form>
            )}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-bold text-[var(--text-primary)]">منبع دونیت</span>
            <SegmentedTabs layoutId="donation-platform" ariaLabel="منبع دونیت" value={donationGoal.platform}
              onChange={(v) => setDonationPlatform(v)}
              items={[
                { id: 'donofa', label: 'دونوفا' },
                { id: 'reymit', label: 'ریمیت' },
                { id: 'both', label: 'هر دو' },
              ]} />
          </div>
        </GlassCard></>}
      </div>

      {tab === 'overview' && <>
      {/* Current Stream Donations */}
      <GlassCard className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="pb-card-head">
              <h2><Radio className="w-4 h-4" /> دونیت‌های این استریم</h2>
            </div>
            <p className="pb-card-sub">
              فقط حمایت‌های ثبت‌شده در استریم جاری را با جمع کل و تعداد مجزا از تاریخچه‌ی کلی نشان می‌دهد.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="glass-panel px-3.5 py-2 text-xs flex items-center gap-3">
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
              className="text-xs"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              شروع استریم جدید
            </GlassButton>
          </>)}
          </div>
        </div>

         {session.isDemo && (<>
         {/* Quick test donation trigger */}
        <div className="glass-panel p-3 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
          <input
            type="text"
            value={testDonor}
            onChange={(e) => setTestDonor(e.target.value)}
            placeholder="نام حامی"
            className="glass-input sm:col-span-3 px-3 py-1.5 text-xs"
          />
          <input
            type="number"
            min={10000}
            step={10000}
            value={testAmount}
            onChange={(e) => setTestAmount(Number(e.target.value) || 50000)}
            className="glass-input sm:col-span-3 px-3 py-1.5 text-xs tabular-nums"
          />
          <input
            type="text"
            value={testMsg}
            onChange={(e) => setTestMsg(e.target.value)}
            placeholder="پیام دونیت آزمایشی"
            className="glass-input sm:col-span-4 px-3 py-1.5 text-xs"
          />
          <AmberButton
            onClick={() => addDemoDonation(testDonor, testAmount, testMsg, 'donofa')}
            className="sm:col-span-2 text-xs w-full"
          >
            <Plus className="w-3.5 h-3.5" />
            تست دونیت
          </AmberButton>
        </div>

          </>)}
        {currentStreamDonations.length === 0 ? (
          <SurfaceState compact title="در این استریم هنوز دونیتی ثبت نشده است">پس از واریز، اینجا نمایش داده می‌شود.</SurfaceState>
        ) : (
          <div className="space-y-2.5">
            {currentStreamDonations.map((don) => (
              <DonationRow key={don.platform+':'+don.id} don={don} />
            ))}
          </div>
        )}
      </GlassCard>

      {/* Overall Recent Donations History */}
      <GlassCard className="space-y-3">
        <div className="pb-card-head">
          <h3>دونیت‌ها <span className="tabular-nums">({formatFaNumber(filteredDonations.length)})</span></h3>
          <span className="pb-card-sub">زمان نسبی، تاریخ شمسی و ساعت دقیق</span>
        </div>
        <input type="search" value={query} onChange={e=>filter(e.target.value)} aria-label="جستجوی دونیت" placeholder="نام حامی، پیام یا مبلغ" className="glass-input px-4 py-3 w-full" />
        <SegmentedTabs layoutId="donation-list-filter" ariaLabel="دسته‌بندی دونیت‌ها" value={listFilter} onChange={setListFilter}
          items={[
            { id: 'all', label: 'همه', count: filterCount('all') },
            { id: 'current', label: 'این استریم', count: filterCount('current') },
            { id: 'donofa', label: 'دونوفا', count: filterCount('donofa') },
            { id: 'reymit', label: 'ریمیت', count: filterCount('reymit') },
            { id: 'foreign', label: 'ارزی', count: filterCount('foreign') },
          ]} />
        {filteredDonations.length === 0 ? (
          <SurfaceState compact title={term?'دونیتی با این مشخصات پیدا نشد':'در این دسته دونیتی ثبت نشده است'} />
        ) : (
        <div className="space-y-2.5">
          {filteredDonations.map((don) => (
            <DonationRow key={don.platform+':'+don.id} don={don} />
          ))}
        </div>)}
      </GlassCard>
      </>}
      </>}
    </div>
  );
}
