import React, { useState } from 'react';
import {
  ArrowLeftRight,
  Coins,
  Gift,
  Plus,
  ShoppingBag,
  Sparkles,
  Trophy,
  Users,
} from 'lucide-react';
import { usePatogh } from '../context/PatoghContext';
import { formatDurationMinutes, formatFaNumber } from '../utils/formatters';
import { Bdi } from '../components/ui/Bdi';
import { AmberButton, GlassButton, GlassCard } from '../components/ui/GlassPrimitives';
import { SwitchToggle } from '../components/ui/SwitchToggle';

export function PointsShopPage() {
  const {
    leaderboard,
    shopItems,
    addShopItem,
    toggleShopItem,
    redeemShopItemTest,
    transferUserPoints,
    triggerPointsDrop,
    prediction,
    createPrediction,
    resolvePrediction,
    viewerQueue,
    addViewerToQueue,
    pickNextViewerFromQueue,
    clearViewerQueue,
    settings,
    updateSettings,
  } = usePatogh();

  const [itemTitle, setItemTitle] = useState('');
  const [itemDesc, setItemDesc] = useState('');
  const [itemCost, setItemCost] = useState(500);

  const [fromUser, setFromUser] = useState(leaderboard[0]?.username ?? '');
  const [toUser, setToUser] = useState(leaderboard[1]?.username ?? '');
  const [transferAmt, setTransferAmt] = useState(200);
  const [dropAmt, setDropAmt] = useState(100);

  const [predTitle, setPredTitle] = useState('');
  const [predOptA, setPredOptA] = useState('');
  const [predOptB, setPredOptB] = useState('');

  const [queueUser, setQueueUser] = useState('');
  const [queueNote, setQueueNote] = useState('');

  const handleAddItem = (e: React.FormEvent) => {
    e.preventDefault();
    addShopItem({
      title: itemTitle,
      description: itemDesc || 'جایزه‌ی قابل دریافت با سکه‌ی پاتوق',
      cost: itemCost,
      enabled: true,
      cooldownMinutes: 15,
    });
    setItemTitle('');
    setItemDesc('');
  };

  return (
    <div className="space-y-6">
      {/* Earn rules + Drop + Transfer */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <GlassCard className="lg:col-span-4 space-y-3.5">
          <div className="flex items-center gap-2 text-sm font-extrabold text-[var(--text-primary)]">
            <Coins className="w-4 h-4 text-[var(--accent-ink)]" />
            نرخ امتیازدهی و دراپ سکه
          </div>
          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <div className="glass-panel rounded-xl p-3">
              <div className="text-[var(--text-muted)]">هر ۵ دقیقه تماشا</div>
              <div className="text-base font-black text-[var(--accent-ink)] mt-1 tabular-nums">
                {formatFaNumber(settings.pointsPer5Min)} سکه
              </div>
            </div>
            <div className="glass-panel rounded-xl p-3">
              <div className="text-[var(--text-muted)]">جایزه‌ی روزانه</div>
              <div className="text-base font-black text-[var(--text-primary)] mt-1 tabular-nums">
                {formatFaNumber(settings.dailyBonusPoints)} سکه
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 pt-1">
            <input
              type="number"
              min={10}
              value={dropAmt}
              onChange={(e) => setDropAmt(Number(e.target.value) || 50)}
              className="glass-input w-24 rounded-xl px-3 py-2 text-xs tabular-nums"
            />
            <AmberButton onClick={() => triggerPointsDrop(dropAmt)} className="flex-1 text-xs">
              <Gift className="w-3.5 h-3.5" />
              دراپ همگانی در چت
            </AmberButton>
          </div>

          <button
            type="button"
            onClick={() =>
              void updateSettings({
                ...settings,
                pointsPer5Min: settings.pointsPer5Min + 5,
              })
            }
            className="text-[11px] text-[var(--text-muted)] hover:text-[var(--accent-ink)]"
          >
            افزایش نرخ تماشا به {formatFaNumber(settings.pointsPer5Min + 5)} سکه در ۵ دقیقه
          </button>
        </GlassCard>

        {/* Leaderboard (Bot never included) */}
        <GlassCard className="lg:col-span-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-extrabold text-[var(--text-primary)] inline-flex items-center gap-2">
              <Trophy className="w-4 h-4 text-[var(--accent-ink)]" />
              جدول امتیاز بینندگان
            </h2>
            <span className="text-[11px] text-[var(--text-muted)]">بدون حساب ربات</span>
          </div>
          <div className="space-y-2 max-h-60 overflow-y-auto">
            {leaderboard.map((u) => (
              <div
                key={u.username}
                className="glass-panel rounded-xl px-3 py-2 flex items-center justify-between text-xs"
              >
                <div className="flex items-center gap-2.5">
                  <span className="w-6 h-6 rounded-lg bg-[var(--accent-soft)] text-[var(--accent-ink)] font-bold flex items-center justify-center">
                    {formatFaNumber(u.rank)}
                  </span>
                  <div>
                    <div className="font-bold text-[var(--text-primary)]">
                      <Bdi>{u.username}</Bdi>
                    </div>
                    <div className="text-[10px] text-[var(--text-muted)]">
                      {formatDurationMinutes(u.watchMinutes)} · استریک {formatFaNumber(u.streakDays)} روز
                    </div>
                  </div>
                </div>
                <span className="font-black text-[var(--accent-ink)] tabular-nums">
                  {formatFaNumber(u.points)}
                </span>
              </div>
            ))}
          </div>
        </GlassCard>

        {/* Point Transfer */}
        <GlassCard className="lg:col-span-3 space-y-3">
          <div className="text-sm font-extrabold text-[var(--text-primary)] inline-flex items-center gap-1.5">
            <ArrowLeftRight className="w-4 h-4 text-[var(--accent-ink)]" />
            انتقال امتیاز
          </div>
          <div className="space-y-2.5 text-xs">
            <input
              type="text"
              value={fromUser}
              onChange={(e) => setFromUser(e.target.value)}
              placeholder="نام کاربر مبدا"
              dir="ltr"
              className="glass-input w-full rounded-xl px-3 py-2 text-left"
            />
            <input
              type="text"
              value={toUser}
              onChange={(e) => setToUser(e.target.value)}
              placeholder="نام کاربر مقصد"
              dir="ltr"
              className="glass-input w-full rounded-xl px-3 py-2 text-left"
            />
            <input
              type="number"
              min={10}
              value={transferAmt}
              onChange={(e) => setTransferAmt(Number(e.target.value) || 100)}
              className="glass-input w-full rounded-xl px-3 py-2 tabular-nums"
            />
            <GlassButton
              onClick={() => transferUserPoints(fromUser, toUser, transferAmt)}
              className="w-full"
            >
              انتقال سکه
            </GlassButton>
          </div>
        </GlassCard>
      </div>

      {/* Shop Section */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <GlassCard className="lg:col-span-4 space-y-3.5">
          <div className="text-sm font-extrabold text-[var(--text-primary)] inline-flex items-center gap-2">
            <Plus className="w-4 h-4 text-[var(--accent-ink)]" />
            افزودن آیتم به فروشگاه
          </div>
          <form onSubmit={handleAddItem} className="space-y-3">
            <input
              type="text"
              value={itemTitle}
              onChange={(e) => setItemTitle(e.target.value)}
              placeholder="عنوان آیتم (مثلاً چالش بدون اسکوپ)"
              className="glass-input w-full rounded-xl px-3.5 py-2.5 text-xs sm:text-sm"
            />
            <input
              type="text"
              value={itemDesc}
              onChange={(e) => setItemDesc(e.target.value)}
              placeholder="توضیح کوتاه برای بیننده"
              className="glass-input w-full rounded-xl px-3.5 py-2 text-xs"
            />
            <input
              type="number"
              min={50}
              value={itemCost}
              onChange={(e) => setItemCost(Number(e.target.value) || 500)}
              placeholder="هزینه به سکه"
              className="glass-input w-full rounded-xl px-3.5 py-2 text-xs tabular-nums"
            />
            <AmberButton type="submit" className="w-full">
              افزودن به فروشگاه
            </AmberButton>
          </form>
        </GlassCard>

        <GlassCard className="lg:col-span-8 space-y-3">
          <div className="text-sm font-extrabold text-[var(--text-primary)] inline-flex items-center gap-2">
            <ShoppingBag className="w-4 h-4 text-[var(--accent-ink)]" />
            آیتم‌های فروشگاه امتیاز
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {shopItems.map((item) => (
              <div
                key={item.id}
                className="glass-panel rounded-2xl p-3.5 flex flex-col justify-between gap-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-sm font-bold text-[var(--text-primary)]">{item.title}</div>
                    <p className="text-xs text-[var(--text-secondary)] mt-1">{item.description}</p>
                  </div>
                  <SwitchToggle
                    checked={item.enabled}
                    onChange={() => toggleShopItem(item.id)}
                    label={`وضعیت ${item.title}`}
                  />
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-[var(--border-subtle)] text-xs">
                  <span className="font-black text-[var(--accent-ink)] tabular-nums">
                    {formatFaNumber(item.cost)} سکه
                  </span>
                  <GlassButton
                    onClick={() => redeemShopItemTest(item.id)}
                    className="min-h-[32px] py-1 px-3 text-[11px]"
                  >
                    تست خرید ({formatFaNumber(item.redemptions)})
                  </GlassButton>
                </div>
              </div>
            ))}
          </div>
        </GlassCard>
      </div>

      {/* Live Prediction + Viewer Queue */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <GlassCard className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-[var(--text-primary)] inline-flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[var(--accent-ink)]" />
              پیش‌بینی زنده‌ی بینندگان
            </h3>
            <span className="px-2.5 py-0.5 rounded-full bg-[var(--accent-soft)] text-[var(--accent-ink)] text-[11px] font-semibold">
              {prediction.status === 'open' ? 'باز برای شرط‌بندی' : 'پایان‌یافته'}
            </span>
          </div>

          <div className="glass-panel rounded-2xl p-3.5 space-y-2.5">
            <div className="text-xs sm:text-sm font-bold text-[var(--text-primary)]">
              {prediction.title}
            </div>
            {prediction.options.map((opt) => (
              <div
                key={opt.id}
                className="flex items-center justify-between gap-2 bg-[var(--bg-elevated)] rounded-xl px-3 py-2 text-xs"
              >
                <div>
                  <span className="font-semibold text-[var(--text-primary)]">{opt.label}</span>
                  <span className="text-[11px] text-[var(--text-muted)] mr-2 tabular-nums">
                    ({formatFaNumber(opt.totalPoints)} سکه)
                  </span>
                </div>
                <GlassButton
                  onClick={() => resolvePrediction(opt.id)}
                  className="min-h-[30px] px-3 py-1 text-[11px]"
                >
                  {prediction.winnerOptionId === opt.id ? 'برنده شد ✓' : 'اعلام برنده'}
                </GlassButton>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              type="text"
              value={predTitle}
              onChange={(e) => setPredTitle(e.target.value)}
              placeholder="سوال پیش‌بینی جدید"
              className="glass-input rounded-xl px-3 py-2 text-xs sm:col-span-3"
            />
            <input
              type="text"
              value={predOptA}
              onChange={(e) => setPredOptA(e.target.value)}
              placeholder="گزینه‌ی اول"
              className="glass-input rounded-xl px-3 py-2 text-xs"
            />
            <input
              type="text"
              value={predOptB}
              onChange={(e) => setPredOptB(e.target.value)}
              placeholder="گزینه‌ی دوم"
              className="glass-input rounded-xl px-3 py-2 text-xs"
            />
            <AmberButton
              onClick={() => {
                createPrediction(predTitle, predOptA, predOptB);
                setPredTitle('');
                setPredOptA('');
                setPredOptB('');
              }}
              className="min-h-[36px] text-xs"
            >
              شروع پیش‌بینی
            </AmberButton>
          </div>
        </GlassCard>

        <GlassCard className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-[var(--text-primary)] inline-flex items-center gap-2">
              <Users className="w-4 h-4 text-[var(--accent-ink)]" />
              صف بازی با بیننده‌ها ({formatFaNumber(viewerQueue.length)})
            </h3>
            <div className="flex items-center gap-1.5">
              <AmberButton
                onClick={pickNextViewerFromQueue}
                className="min-h-[32px] px-3 py-1 text-[11px]"
              >
                نفر بعدی
              </AmberButton>
              <GlassButton
                onClick={clearViewerQueue}
                className="min-h-[32px] px-3 py-1 text-[11px]"
              >
                پاک‌سازی
              </GlassButton>
            </div>
          </div>

          <div className="space-y-2 max-h-48 overflow-y-auto">
            {viewerQueue.map((vq, idx) => (
              <div
                key={vq.id}
                className="glass-panel rounded-xl px-3 py-2 flex items-center justify-between text-xs"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-bold text-[var(--accent-ink)]">
                    #{formatFaNumber(idx + 1)}
                  </span>
                  <Bdi className="font-bold text-[var(--text-primary)]">{vq.username}</Bdi>
                  <span className="text-[var(--text-muted)] truncate">· {vq.note}</span>
                </div>
                <span className="text-[10px] text-[var(--text-muted)] shrink-0">{vq.joinedAt}</span>
              </div>
            ))}
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={queueUser}
              onChange={(e) => setQueueUser(e.target.value)}
              placeholder="نام کاربری بیننده"
              dir="ltr"
              className="glass-input rounded-xl px-3 py-2 text-xs text-left flex-1"
            />
            <input
              type="text"
              value={queueNote}
              onChange={(e) => setQueueNote(e.target.value)}
              placeholder="توضیح (رنک یا مود)"
              className="glass-input rounded-xl px-3 py-2 text-xs flex-1"
            />
            <GlassButton
              onClick={() => {
                addViewerToQueue(queueUser, queueNote);
                setQueueUser('');
                setQueueNote('');
              }}
              className="min-h-[36px] text-xs"
            >
              افزودن به صف
            </GlassButton>
          </div>
        </GlassCard>
      </div>
    </div>
  );
}
