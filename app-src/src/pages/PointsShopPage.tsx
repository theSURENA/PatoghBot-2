import { SurfaceState } from '../components/ui/SurfaceState';
import {requestApi} from '../api/client';
import React, { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Check,
  Coins,
  Crown,
  Eye,
  Gift,
  Map as MapIcon,
  Maximize2,
  Mic,
  Music2,
  Pencil,
  Pin,
  Plus,
  Search,
  ShoppingBag,
  Sparkles,
  Swords,
  Trash2,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { usePatogh } from '../context/PatoghContext';
import type { ShopCategory, ShopIconKey, ShopItem } from '../types/patogh';
import { formatDurationMinutes, formatFaNumber } from '../utils/formatters';
import { Bdi } from '../components/ui/Bdi';
import { AmberButton, GlassButton, GlassCard, StatusBadge } from '../components/ui/GlassPrimitives';
import { SwitchToggle } from '../components/ui/SwitchToggle';

const SHOP_CATEGORIES: ShopCategory[] = [
  'تعامل چت',
  'بازی و چالش',
  'موسیقی و صدا',
  'ویژه و VIP',
];

const SHOP_ICONS: Array<{
  key: ShopIconKey;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
  gradient: string;
}> = [
  { key: 'music', label: 'آهنگ', Icon: Music2, gradient: 'from-[#F5B544]/40 to-[#FFC966]/20' },
  { key: 'pin', label: 'پین چت', Icon: Pin, gradient: 'from-[#F5B544]/40 to-[#F97316]/25' },
  { key: 'swords', label: 'چالش بازی', Icon: Swords, gradient: 'from-[var(--danger-soft)] to-[#F5B544]/25' },
  { key: 'map', label: 'نقشه / مود', Icon: MapIcon, gradient: 'from-[var(--success-soft)] to-[#8B7CF6]/25' },
  { key: 'mic', label: 'صدا / TTS', Icon: Mic, gradient: 'from-[#FFC966]/30 to-[#211C2E]/60' },
  { key: 'crown', label: 'VIP', Icon: Crown, gradient: 'from-[#FFC966]/45 to-[#F5B544]/25' },
  { key: 'sparkles', label: 'افکت', Icon: Sparkles, gradient: 'from-[#C084FC]/40 to-[#F5B544]/25' },
  { key: 'gift', label: 'جایزه', Icon: Gift, gradient: 'from-[#F5B544]/35 to-[#211C2E]/60' },
];

function getShopIconMeta(key: ShopIconKey) {
  return SHOP_ICONS.find((i) => i.key === key) ?? SHOP_ICONS[SHOP_ICONS.length - 1];
}

type Order = {id:number;username:string;reward_name:string;cost_points:number;speech:string|null};
function Orders(){
  const {showToast} = usePatogh();
  const [orders,setOrders]=useState<Order[]>();
  const [error,fail]=useState('');
  const latest = React.useRef(0);
  async function load() {
    const version=++latest.current;
    const res=await requestApi<{items:Order[]}>('/api/rewards/pending',{cache:'no-store'});
    if(version!==latest.current) return;
    if(!res.ok || !res.data?.items) return fail(res.error || 'خریدها دریافت نشدند.');
    fail('');setOrders(res.data.items);
  }
  React.useEffect(()=>{
    void load();
    const timer=setInterval(()=>{if(!document.hidden) void load()},15000);
    return ()=>{clearInterval(timer);latest.current++};
  },[]);
  async function finish(id:number,status:'fulfilled'|'cancelled'){
    const res=await requestApi('/api/rewards/redemptions/'+id+'/status',{method:'POST',body:JSON.stringify({status})});
    if(!res.ok) return showToast(res.error || 'ثبت نتیجهٔ خرید انجام نشد.','error');
    await load();
  }
  return <GlassCard className="space-y-3 text-sm">
    <div className="pb-card-head">
      <h2>خریدهای منتظر تحویل</h2>
      {!!orders?.length && <StatusBadge tone="accent">{formatFaNumber(orders.length)} درخواست</StatusBadge>}
    </div>
    {error ? <SurfaceState kind="error" title={error} onAction={load}/> : !orders ? <SurfaceState compact kind="loading" title="در حال دریافت…"/> : !orders.length ? <SurfaceState compact title="درخواستی برای تحویل ندارید."/> :
    orders.map(o=><div key={o.id} className="glass-panel px-3.5 py-3 space-y-2">
      <p><bdi className="font-bold text-[var(--text-primary)]">{o.username}</bdi> · {o.reward_name} · {formatFaNumber(o.cost_points)} سکه</p>
      {o.speech && <p className="break-words text-[var(--text-secondary)]">{o.speech}</p>}
      <div className="flex flex-wrap gap-2">
        <GlassButton onClick={()=>finish(o.id,'fulfilled')}>{o.speech?'تأیید متن و ارسال به صف پخش':'تحویل شد'}</GlassButton>
        <button type="button" className="pb-btn-danger" onClick={()=>finish(o.id,'cancelled')}>لغو و بازگرداندن سکه</button>
      </div>
    </div>)}
  </GlassCard>
}

export function PointsShopPage() {
  const {
    leaderboard,
    shopItems,
    addShopItem,
    updateShopItem,
    deleteShopItem,
    toggleShopItem,
    redeemShopItemTest,
    session, queueOpen, gamesReady, gameError, gameAction, transferUserPoints,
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
  const [itemCategory, setItemCategory] = useState<ShopCategory>('تعامل چت');
  const [itemIconKey, setItemIconKey] = useState<ShopIconKey>('gift');
  const [itemStock, setItemStock] = useState<string>('');
  const [itemMaxPerUser, setItemMaxPerUser] = useState(1);

  const [shopFilter, setShopFilter] = useState<'all' | ShopCategory>('all');
  const [viewerPreviewOpen, setViewerPreviewOpen] = useState(false);
  const [leaderboardModalOpen, setLeaderboardModalOpen] = useState(false);
  const [leaderboardSearch, setLeaderboardSearch] = useState('');
  const [viewerBalance, setViewerBalance] = useState(6500);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<Partial<ShopItem>>({});

  const [fromUser, setFromUser] = useState('');
  const [toUser, setToUser] = useState('');
  const [transferAmt, setTransferAmt] = useState(200);
  const [dropAmt, setDropAmt] = useState(100);

  const [predTitle, setPredTitle] = useState('');
  const [predOptA, setPredOptA] = useState('');
  const [predOptB, setPredOptB] = useState('');

  const [queueUser, setQueueUser] = useState('');
  const [queueNote, setQueueNote] = useState('');

  const filteredLeaderboard = useMemo(() => {
    const q = leaderboardSearch.trim().toLowerCase();
    if (!q) return leaderboard;
    return leaderboard.filter((u) => u.username.toLowerCase().includes(q));
  }, [leaderboard, leaderboardSearch]);

  const visibleShopItems = useMemo(
    () =>
      shopFilter === 'all'
        ? shopItems
        : shopItems.filter((item) => item.category === shopFilter),
    [shopFilter, shopItems]
  );

  const handleAddItem = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedStock = itemStock.trim() ? Math.max(1, Number(itemStock)) : null;
    const saved = await addShopItem({
      title: itemTitle,
      description: itemDesc || 'جایزه‌ی قابل دریافت با سکه‌ی پاتوق',
      cost: itemCost,
      enabled: true,
      cooldownMinutes: 0,
      category: itemCategory,
      iconKey: itemIconKey,
      stock: Number.isFinite(parsedStock as number) ? parsedStock : null,
      maxPerUser: Math.max(1, itemMaxPerUser),
    });
    if (!saved) return;
    setItemTitle('');
    setItemDesc('');
    setItemStock('');
  };

  const startEditItem = (item: ShopItem) => {
    setEditingItemId(item.id);
    setEditDraft({
      title: item.title,
      description: item.description,
      cost: item.cost,
      category: item.category,
      iconKey: item.iconKey,
      stock: item.stock,
      maxPerUser: item.maxPerUser,
      cooldownMinutes: item.cooldownMinutes,
    });
  };

  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <p className="pb-intro">بیننده با <bdi>!سکه</bdi> موجودی و با <bdi>!فروشگاه</bdi> فهرست را می‌بیند و با <bdi>!خرید ۱</bdi> آیتم شمارهٔ ۱ را می‌خرد و سکه‌اش کم می‌شود.</p>
        <details className="glass-panel px-4 py-3 text-sm leading-7 text-[var(--text-secondary)]">
          <summary className="cursor-pointer font-bold text-[var(--text-primary)]">از چت تا فروشگاه؛ خواندن متن و بازی فوری</summary>
          <div className="space-y-2 pt-2">
            <p>انتقال سکه فقط کار استریمر است؛ بیننده و مادریتور نمی‌توانند سکه جابه‌جا کنند.</p>
            <p>برای خواندن متن، آیتم با نشان میکروفن بسازید. بیننده بعد از شمارهٔ خرید متن می‌نویسد، مثلاً <bdi>!خرید ۱ درود</bdi>. پس از تأیید شما، صدا از منبع مرورگر ریدیم OBS پخش می‌شود. خواندن فارسی به صدای نصب‌شده در مرورگر بستگی دارد.</p>
            <p>برای بازی فوری در چت، <bdi>!حدس ۴۲</bdi> را امتحان کنید یا با <bdi>!تریویا</bdi> یک مسابقهٔ ۱۰ سکه‌ای شروع کنید.</p>
          </div>
        </details>
      </div>
      {!session.isDemo && <Orders/>}
      {/* Earn rules + Drop + Transfer */}
      <div className="pb-section-head"><h2>سکه، لیدربورد و انتقال</h2></div>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-start">
        <GlassCard className="lg:col-span-4 space-y-3.5">
          <div className="pb-card-head">
            <h3><Coins className="w-4 h-4" />دریافت سکه و دراپ سکه</h3>
          </div>
          <div className="space-y-2.5 text-xs">
            <div className="glass-panel p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[var(--text-muted)]">سکهٔ حضور در چت زنده</span>
                <strong className="text-[var(--accent-ink)] tabular-nums">
                  {formatFaNumber(settings.presenceCoins)} سکه هر {formatFaNumber(settings.presenceIntervalMin)} دقیقه
                </strong>
              </div>
              {session.role === 'streamer' ? (
                <div className="flex flex-wrap items-center gap-2">
                  <div className="pb-segmented" role="group" aria-label="مقدار سکهٔ حضور">
                    {([5, 10] as const).map((v) => (
                      <button key={'c'+v} type="button" aria-pressed={settings.presenceCoins === v}
                        onClick={() => void updateSettings({ ...settings, presenceCoins: v })}>{formatFaNumber(v)} سکه</button>
                    ))}
                  </div>
                  <span className="text-[var(--text-muted)]">هر</span>
                  <div className="pb-segmented" role="group" aria-label="بازهٔ سکهٔ حضور">
                    {([5, 10] as const).map((v) => (
                      <button key={'m'+v} type="button" aria-pressed={settings.presenceIntervalMin === v}
                        onClick={() => void updateSettings({ ...settings, presenceIntervalMin: v })}>{formatFaNumber(v)} دقیقه</button>
                    ))}
                  </div>
                </div>
              ) : <p className="text-[11px] text-[var(--text-muted)]">نرخ حضور را فقط استریمر تغییر می‌دهد.</p>}
              <p className="text-[11px] leading-5 text-[var(--text-muted)]">
                هر بینندهٔ فعال در چت، وقتی استریم زنده است، حداکثر یک‌بار در هر بازه این مقدار را می‌گیرد؛
                پیام بیشتر در همان بازه سکهٔ اضافه نمی‌سازد. همین سکه‌ها لیدربورد را می‌سازند.
              </p>
            </div>
            <div className="glass-panel p-3.5 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[var(--text-muted)]">جایزه‌ی روزانه</span>
                <strong className="tabular-nums">{settings.dailyBonusPoints > 0 ? formatFaNumber(settings.dailyBonusPoints) + ' سکه' : 'خاموش'}</strong>
              </div>
              <p className="text-[11px] leading-5 text-[var(--text-muted)]">
                با اولین پیام هر بیننده در هر روزِ استریم زنده، یک‌بار داده می‌شود و از سکهٔ حضور جداست.
                مقدارش در تنظیمات ← رفتار ربات قابل تغییر است؛ صفر یعنی خاموش.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 pt-1">
            <input
              type="number"
              min={10}
              value={dropAmt}
              onChange={(e) => setDropAmt(Number(e.target.value) || 50)}
              className="glass-input w-24 min-h-[38px] px-3 py-2 text-xs tabular-nums"
            />
            <AmberButton onClick={() => triggerPointsDrop(dropAmt)} className="flex-1">
              <Gift className="w-3.5 h-3.5" />
              دراپ همگانی در چت
            </AmberButton>
          </div>

          <details className="text-xs leading-6 text-[var(--text-secondary)]">
            <summary className="cursor-pointer font-bold text-[var(--text-primary)]">دراپ همگانی یعنی چه؟</summary>
            <div className="space-y-1 pt-1.5">
              <p>مبلغ بالا برای <strong>هر نفر</strong> است، بین همه تقسیم نمی‌شود.</p>
              <p>
                با شروع دراپ، ربات در چت اعلام می‌کند و هر بیننده تا ۵ دقیقه فقط یک‌بار با <bdi>!دریافت</bdi> همان مبلغ را می‌گیرد؛
                کسی که دیر برسد یا دوبار بزند چیزی نمی‌گیرد. دراپ سکهٔ حضور و جایزهٔ روزانه را تغییر نمی‌دهد.
              </p>
            </div>
          </details>
        </GlassCard>

        {/* Leaderboard (Bot never included) */}
        <GlassCard className="lg:col-span-5 space-y-3">
          <div className="pb-card-head">
            <h3><Trophy className="w-4 h-4" />لیدربورد بینندگان</h3>
            <div className="flex items-center gap-2">
              <span className="text-[11px] text-[var(--text-muted)]">بدون حساب ربات</span>
              <GlassButton onClick={() => setLeaderboardModalOpen(true)} title="نمای تمام‌صفحه لیدربورد">
                <Maximize2 className="w-3.5 h-3.5" />
                بزرگ‌نمایی
              </GlassButton>
            </div>
          </div>
          <div className="space-y-2 max-h-60 overflow-y-auto">
            {!leaderboard.length && <SurfaceState compact title="هنوز بیننده‌ای در لیدربورد نیست." />}
            {leaderboard.map((u) => (
              <div
                key={u.username}
                className="glass-panel px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
              >
                <div className="flex items-center gap-2.5">
                  <span className="w-6 h-6 rounded-lg bg-[var(--accent-soft)] text-[var(--accent-ink)] font-bold flex items-center justify-center">
                    {formatFaNumber(u.rank)}
                  </span>
                  <div>
                    <div className="font-bold text-[var(--text-primary)]">
                      <Bdi>{u.username}</Bdi>
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)]">
                      {formatFaNumber(u.watchMinutes)} دقیقه · استریک {formatFaNumber(u.streakDays)} روز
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

        {/* Point Transfer — streamer only */}
        {session.role === 'streamer' ? (
        <GlassCard className="lg:col-span-3 space-y-3">
          <div className="pb-card-head">
            <h3><ArrowLeftRight className="w-4 h-4" />انتقال سکه</h3>
          </div>
          <div className="space-y-2.5 text-xs">
            <input
              type="text"
              value={fromUser}
              onChange={(e) => setFromUser(e.target.value)}
              placeholder="مبدأ (خالی برای هدیه)"
              dir="ltr"
              className="glass-input w-full min-h-[38px] px-3 py-2 text-left"
            />
            <input
              type="text"
              value={toUser}
              onChange={(e) => setToUser(e.target.value)}
              placeholder="نام کاربر مقصد"
              dir="ltr"
              className="glass-input w-full min-h-[38px] px-3 py-2 text-left"
            />
            <input
              type="number"
              min={10}
              value={transferAmt}
              onChange={(e) => setTransferAmt(Number(e.target.value) || 100)}
              className="glass-input w-full min-h-[38px] px-3 py-2 tabular-nums"
            />
            <GlassButton
              onClick={() => transferUserPoints(fromUser, toUser, transferAmt)}
              className="w-full"
            >
              {fromUser.trim() ? 'انتقال سکه' : 'هدیه به مقصد'}
            </GlassButton>
            <p className="text-[11px] leading-5 text-[var(--text-muted)]">
              انتقال و هدیهٔ سکه فقط برای استریمر باز است؛ مادریتور و بیننده (ازجمله با دستور چت) نمی‌توانند سکه جابه‌جا کنند.
            </p>
          </div>
        </GlassCard>
        ) : (
        <GlassCard className="lg:col-span-3 space-y-2 text-xs leading-6">
          <div className="pb-card-head">
            <h3><ArrowLeftRight className="w-4 h-4" />انتقال سکه</h3>
            <StatusBadge tone="muted">فقط استریمر</StatusBadge>
          </div>
          <p className="pb-card-sub">انتقال و هدیهٔ سکه فقط کار استریمر است و برای نقش شما بسته است.</p>
        </GlassCard>
        )}
      </div>

      {/* Shop Section */}
      <div className="pb-section-head"><h2>فروشگاه سکه</h2></div>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-start">
        <GlassCard className="lg:col-span-4 space-y-3.5">
          <div className="pb-card-head">
            <h3><Plus className="w-4 h-4" />افزودن آیتم به فروشگاه</h3>
          </div>
          <form onSubmit={handleAddItem} className="space-y-3 text-xs">
            <input
              type="text"
              value={itemTitle}
              onChange={(e) => setItemTitle(e.target.value)}
              placeholder="عنوان آیتم (مثلاً چالش بدون اسکوپ)"
              className="glass-input w-full min-h-[38px] px-3.5 py-2 text-xs sm:text-sm"
            />
            <input
              type="text"
              value={itemDesc}
              onChange={(e) => setItemDesc(e.target.value)}
              placeholder="توضیح کوتاه برای بیننده"
              className="glass-input w-full min-h-[38px] px-3.5 py-2"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={itemCategory}
                onChange={(e) => setItemCategory(e.target.value as ShopCategory)}
                className="glass-input min-h-[38px] px-3 py-2"
              >
                {SHOP_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
              <select
                value={itemIconKey}
                onChange={(e) => setItemIconKey(e.target.value as ShopIconKey)}
                className="glass-input min-h-[38px] px-3 py-2"
              >
                {SHOP_ICONS.map((ic) => (
                  <option key={ic.key} value={ic.key}>
                    آیکون: {ic.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <span className="block text-[11px] text-[var(--text-muted)] mb-1">قیمت (سکه)</span>
                <input
                  type="number"
                  min={50}
                  value={itemCost}
                  onChange={(e) => setItemCost(Number(e.target.value) || 500)}
                  className="glass-input w-full min-h-[38px] px-2.5 py-2 tabular-nums"
                />
              </div>
              <div>
                <span className="block text-[11px] text-[var(--text-muted)] mb-1">موجودی (خالی=∞)</span>
                <input
                  type="number"
                  min={1}
                  value={itemStock}
                  onChange={(e) => setItemStock(e.target.value)}
                  placeholder="نامحدود"
                  className="glass-input w-full min-h-[38px] px-2.5 py-2 tabular-nums"
                />
              </div>
              <div>
                <span className="block text-[11px] text-[var(--text-muted)] mb-1">سقف هر نفر</span>
                <input
                  type="number"
                  min={1}
                  value={itemMaxPerUser}
                  onChange={(e) => setItemMaxPerUser(Number(e.target.value) || 1)}
                  className="glass-input w-full min-h-[38px] px-2.5 py-2 tabular-nums"
                />
              </div>
            </div>
            <AmberButton type="submit" className="w-full">
              افزودن به فروشگاه
            </AmberButton>
          </form>
        </GlassCard>

        <GlassCard className="lg:col-span-8 space-y-4">
          <div className="pb-card-head">
            <h3><ShoppingBag className="w-4 h-4" />آیتم‌های فروشگاه سکه</h3>
            <span className="inline-flex items-center gap-2">
              <StatusBadge tone="accent">{formatFaNumber(shopItems.length)} آیتم</StatusBadge>
              <GlassButton onClick={() => setViewerPreviewOpen(true)}>
                <Eye className="w-3.5 h-3.5" />
                پیش‌نمایش بیننده
              </GlassButton>
            </span>
          </div>

          <div className="pb-segmented max-w-full" role="group" aria-label="فیلتر دستهٔ فروشگاه">
            {(['all', ...SHOP_CATEGORIES] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                aria-pressed={shopFilter === cat}
                onClick={() => setShopFilter(cat)}
              >
                {cat === 'all' ? 'همه‌ی دسته‌ها' : cat}
              </button>
            ))}
          </div>
          {!visibleShopItems.length && <SurfaceState compact title="در این دسته آیتمی نیست." />}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {visibleShopItems.map((item) => {
              const iconMeta = getShopIconMeta(item.iconKey);
              const IconComp = iconMeta.Icon;
              const isEditing = editingItemId === item.id;

              return (
                <div
                  key={item.id}
                  className="glass-panel p-4 flex flex-col justify-between gap-3 border border-[var(--border-subtle)]"
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-start gap-3 min-w-0">
                      <div
                        className={`w-11 h-11 rounded-[14px] bg-gradient-to-br ${iconMeta.gradient} border border-white/15 flex items-center justify-center shrink-0`}
                      >
                        <IconComp className="w-5 h-5 text-[var(--accent-ink)]" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-sm font-bold text-[var(--text-primary)] truncate">
                            {item.title}
                          </span>
                          <StatusBadge tone="muted">{item.category}</StatusBadge>
                        </div>
                        <p className="text-xs text-[var(--text-secondary)] mt-1 leading-5">
                          {item.description}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => (isEditing ? setEditingItemId(null) : startEditItem(item))}
                        className="pb-icon-btn"
                        title="ویرایش آیتم"
                        aria-label={`ویرایش ${item.title}`}
                      >
                        {isEditing ? <X className="w-3.5 h-3.5" /> : <Pencil className="w-3.5 h-3.5" />}
                      </button>
                      <SwitchToggle
                        checked={item.enabled}
                        onChange={() => toggleShopItem(item.id)}
                        label={`وضعیت ${item.title}`}
                      />
                    </div>
                  </div>

                  {/* Inventory & Limits */}
                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-muted)]">
                    <span className="px-2 py-0.5 rounded-md bg-[var(--bg-elevated)]">
                      موجودی:{' '}
                      <strong className="text-[var(--text-primary)]">
                        {item.stock === null ? 'نامحدود' : `${formatFaNumber(item.stock)} عدد`}
                      </strong>
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-[var(--bg-elevated)]">
                      سقف هر کاربر: {item.maxPerUser ? formatFaNumber(item.maxPerUser) + ' بار' : 'نامحدود'}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-[var(--bg-elevated)]">
                      کول‌داون: {formatFaNumber(item.cooldownMinutes)} دقیقه
                    </span>
                  </div>

                  {isEditing && (
                    <div className="pt-2.5 border-t border-[var(--border-subtle)] space-y-2 text-xs">
                      <input
                        type="text"
                        value={editDraft.title || ''}
                        onChange={(e) => setEditDraft((p) => ({ ...p, title: e.target.value }))}
                        className="glass-input w-full min-h-[38px] px-3 py-1.5"
                        placeholder="عنوان آیتم"
                      />
                      <input
                        type="text"
                        value={editDraft.description || ''}
                        onChange={(e) =>
                          setEditDraft((p) => ({ ...p, description: e.target.value }))
                        }
                        className="glass-input w-full min-h-[38px] px-3 py-1.5"
                        placeholder="توضیحات"
                      />
                      <div className="grid grid-cols-3 gap-2">
                        <input
                          type="number"
                          value={editDraft.cost ?? 500}
                          onChange={(e) =>
                            setEditDraft((p) => ({ ...p, cost: Number(e.target.value) || 100 }))
                          }
                          className="glass-input min-h-[38px] px-2.5 py-1.5 tabular-nums"
                          placeholder="سکه"
                        />
                        <input
                          type="number"
                          value={editDraft.stock ?? ''}
                          onChange={(e) =>
                            setEditDraft((p) => ({
                              ...p,
                              stock: e.target.value ? Number(e.target.value) : null,
                            }))
                          }
                          className="glass-input min-h-[38px] px-2.5 py-1.5 tabular-nums"
                          placeholder="موجودی (∞)"
                        />
                        <input
                          type="number"
                          min={1}
                          value={editDraft.maxPerUser || ''}
                          onChange={(e) =>
                            setEditDraft((p) => ({
                              ...p,
                              maxPerUser: Number(e.target.value) || 1,
                            }))
                          }
                          className="glass-input min-h-[38px] px-2.5 py-1.5 tabular-nums"
                          placeholder="سقف نفر"
                        />
                      </div>
                      <div className="flex gap-2">
                        <AmberButton
                          onClick={async () => {
                            if (!await updateShopItem(item.id, editDraft)) return;
                            setEditingItemId(null);
                          }}
                        >
                          <Check className="w-3.5 h-3.5" />
                          ذخیره
                        </AmberButton>
                        <button type="button" className="pb-btn-danger" onClick={() => deleteShopItem(item.id)}>
                          <Trash2 className="w-3.5 h-3.5" />
                          حذف
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="flex items-center justify-between pt-2 border-t border-[var(--border-subtle)] text-xs">
                    <span className="font-black text-[var(--accent-ink)] tabular-nums">
                      {formatFaNumber(item.cost)} سکه
                    </span>
                    {session.isDemo ? <GlassButton
                      onClick={() => redeemShopItemTest(item.id)}
                    >
                      تست خرید ({formatFaNumber(item.redemptions)})
                    </GlassButton> : <bdi>!خرید {item.id}</bdi>}
                  </div>
                </div>
              );
            })}
          </div>
        </GlassCard>
      </div>

      {/* Enlarged Fullscreen Leaderboard Modal */}
      {leaderboardModalOpen && (
        <div
          className="fixed inset-0 z-50 studio-backdrop flex items-center justify-center p-4"
          onClick={() => setLeaderboardModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="glass-card max-w-4xl w-full p-5 sm:p-6 space-y-4 max-h-[88vh] overflow-y-auto border border-[var(--accent-border)]"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--border-subtle)]">
              <div className="space-y-1">
                <div className="pb-card-head"><h3><Trophy className="w-4 h-4" />لیدربورد بینندگان کانال</h3></div>
                <p className="pb-card-sub">
                  رتبه‌بندی بر اساس سکه‌ی پاتوق، مدت تماشا، پیام‌ها و استریک حضور
                </p>
              </div>
              <div className="flex items-center gap-2">
                <div className="relative w-48 sm:w-64">
                  <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={leaderboardSearch}
                    onChange={(e) => setLeaderboardSearch(e.target.value)}
                    placeholder="جستجوی نام کاربر..."
                    className="glass-input w-full min-h-[38px] pr-8 pl-3 py-1.5 text-xs"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setLeaderboardModalOpen(false)}
                  className="pb-icon-btn"
                  aria-label="بستن لیدربورد"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Top 3 Podium */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {leaderboard.slice(0, 3).map((u) => (
                <div
                  key={u.username}
                  className={`glass-panel p-4 space-y-1.5 border ${
                    u.rank === 1 ? 'border-[var(--accent-border)]' : 'border-[var(--border-subtle)]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black text-[var(--accent-ink)]">
                      نفر {formatFaNumber(u.rank)}
                    </span>
                    <Crown className={`w-4 h-4 ${u.rank === 1 ? 'text-[#FFC966]' : 'text-[var(--text-muted)]'}`} />
                  </div>
                  <div className="text-sm font-extrabold text-[var(--text-primary)]">
                    <Bdi>{u.username}</Bdi>
                  </div>
                  <div className="text-lg font-black text-[var(--accent-ink)] tabular-nums">
                    {formatFaNumber(u.points)} سکه
                  </div>
                </div>
              ))}
            </div>

            {/* Full Leaderboard Table */}
            <div className="overflow-x-auto">
              <table>
                <thead>
                  <tr className="text-[var(--text-muted)] border-b border-[var(--border-subtle)] text-right">
                    <th className="py-2.5 px-2">رتبه</th>
                    <th className="py-2.5 px-2">نام کاربری</th>
                    <th className="py-2.5 px-2">موجودی سکه</th>
                    <th className="py-2.5 px-2">مدت تماشا</th>
                    <th className="py-2.5 px-2">تعداد پیام</th>
                    <th className="py-2.5 px-2">استریک</th>
                    <th className="py-2.5 px-2">نرخ سکه/ساعت</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {filteredLeaderboard.map((u) => {
                    const hours = Math.max(1, u.watchMinutes / 60);
                    const ratePerHour = Math.round(u.points / hours);
                    return (
                      <tr key={u.username} className="hover:bg-[var(--bg-elevated)]">
                        <td className="py-2.5 px-2 font-black text-[var(--accent-ink)] tabular-nums">
                          #{formatFaNumber(u.rank)}
                        </td>
                        <td className="py-2.5 px-2 font-bold">
                          <Bdi>{u.username}</Bdi>
                        </td>
                        <td className="py-2.5 px-2 font-black text-[var(--accent-ink)] tabular-nums">
                          {formatFaNumber(u.points)}
                        </td>
                        <td className="py-2.5 px-2 tabular-nums">
                          {formatFaNumber(u.watchMinutes)} دقیقه
                        </td>
                        <td className="py-2.5 px-2 tabular-nums">
                          {formatFaNumber(u.messagesCount)}
                        </td>
                        <td className="py-2.5 px-2 tabular-nums">
                          {formatFaNumber(u.streakDays)} روز
                        </td>
                        <td className="py-2.5 px-2 text-[var(--text-secondary)] tabular-nums">
                          {formatFaNumber(ratePerHour)} سکه/ساعت
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Viewer Preview Modal */}
      {viewerPreviewOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-md flex items-center justify-center p-4">
          <div className="glass-card max-w-3xl w-full p-5 sm:p-6 space-y-4 max-h-[88vh] overflow-y-auto border border-[var(--accent-border)]">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--border-subtle)]">
              <div className="space-y-1">
                <div className="pb-card-head"><h3><Eye className="w-4 h-4" />پیش‌نمایش فروشگاه از نگاه بیننده</h3></div>
                <p className="pb-card-sub">
                  این نما آزمایشی است. خرید واقعی از چت انجام می‌شود.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <StatusBadge tone="accent">موجودی نمونه: {formatFaNumber(viewerBalance)} سکه</StatusBadge>
                <button
                  type="button"
                  onClick={() => setViewerPreviewOpen(false)}
                  className="pb-icon-btn"
                  aria-label="بستن پیش‌نمایش بیننده"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {shopItems
                .filter((i) => i.enabled)
                .map((item) => {
                  const iconMeta = getShopIconMeta(item.iconKey);
                  const IconComp = iconMeta.Icon;
                  const canAfford =
                    viewerBalance >= item.cost && (item.stock === null || item.stock > 0);
                  return (
                    <div
                      key={item.id}
                      className="glass-panel p-4 flex flex-col justify-between gap-3"
                    >
                      <div className="flex items-start gap-3">
                        <div
                          className={`w-11 h-11 rounded-[14px] bg-gradient-to-br ${iconMeta.gradient} border border-white/15 flex items-center justify-center shrink-0`}
                        >
                          <IconComp className="w-5 h-5 text-[var(--accent-ink)]" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-[var(--text-primary)]">
                            {item.title}
                          </div>
                          <p className="text-xs text-[var(--text-secondary)] mt-0.5 leading-5">
                            {item.description}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center justify-between pt-2 border-t border-[var(--border-subtle)] text-xs">
                        <div className="space-y-0.5">
                          <div className="font-black text-[var(--accent-ink)] tabular-nums">
                            {formatFaNumber(item.cost)} سکه
                          </div>
                          <div className="text-[11px] text-[var(--text-muted)]">
                            {item.stock === null
                              ? 'موجودی نامحدود'
                              : `${formatFaNumber(item.stock)} عدد باقی‌مانده`}
                          </div>
                        </div>
                        <AmberButton
                          disabled={!canAfford}
                          onClick={() => {
                            if (!canAfford) return;
                            setViewerBalance((b) => b - item.cost);
                            redeemShopItemTest(item.id);
                          }}
                        >
                          {item.stock === 0 ? 'ناموجود' : canAfford ? 'دریافت پاداش' : 'سکه ناکافی'}
                        </AmberButton>
                      </div>
                    </div>
                  );
                })}
            </div>
          </div>
        </div>
      )}

      <div className="pb-section-head"><h2>بازی و پیش‌بینی</h2></div>
      {!session.isDemo && <GlassCard className="space-y-3 text-sm">
        <div className="pb-card-head">
          <h3>هم‌بازی امشب</h3>
          {gamesReady && !gameError && <StatusBadge tone={queueOpen ? 'success' : 'muted'}>{queueOpen ? 'صف باز است' : 'صف بسته است'}</StatusBadge>}
        </div>
        <p className="pb-card-sub">صف را باز کنید. هر بیننده با <bdi>!ورودصف</bdi> یک نوبت می‌گیرد. با انتخاب نفر بعد، ربات نامش را در چت صدا می‌زند.</p>
        {gameError ? <SurfaceState kind="error" title={gameError}/> : !gamesReady ? <SurfaceState compact kind="loading" title="دریافت وضعیت…"/> :
        <GlassButton onClick={()=>gameAction('/engagement/queue',{action:queueOpen?'close':'open'})}>{queueOpen?'بستن ورودی صف':'باز کردن صف بازی'}</GlassButton>}
      </GlassCard>}
      {(session.isDemo || gamesReady) && <>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5 items-start">
        <GlassCard className="space-y-4">
          <div className="pb-card-head">
            <h3><Sparkles className="w-4 h-4" />پیش‌بینی زنده‌ی بینندگان</h3>
            <StatusBadge tone={prediction.status === 'open' ? 'success' : 'muted'}>
              {prediction.status === 'open' ? 'باز برای شرط‌بندی' : 'پایان‌یافته'}
            </StatusBadge>
          </div>

          <div className="glass-panel p-4 space-y-2.5">
            <div className="text-xs sm:text-sm font-bold text-[var(--text-primary)]">
              {prediction.title}
            </div>
            {prediction.options.map((opt) => (
              <div
                key={opt.id}
                className="glass-panel flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
              >
                <div>
                  <span className="font-semibold text-[var(--text-primary)]">{opt.label}</span>
                  <span className="text-[11px] text-[var(--text-muted)] mr-2 tabular-nums">
                    ({formatFaNumber(opt.totalPoints)} سکه)
                  </span>
                </div>
                <GlassButton onClick={() => resolvePrediction(opt.id)}>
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
              className="glass-input min-h-[38px] px-3 py-2 text-xs sm:col-span-3"
            />
            <input
              type="text"
              value={predOptA}
              onChange={(e) => setPredOptA(e.target.value)}
              placeholder="گزینه‌ی اول"
              className="glass-input min-h-[38px] px-3 py-2 text-xs"
            />
            <input
              type="text"
              value={predOptB}
              onChange={(e) => setPredOptB(e.target.value)}
              placeholder="گزینه‌ی دوم"
              className="glass-input min-h-[38px] px-3 py-2 text-xs"
            />
            <AmberButton
              onClick={() => {
                createPrediction(predTitle, predOptA, predOptB);
                setPredTitle('');
                setPredOptA('');
                setPredOptB('');
              }}
            >
              شروع پیش‌بینی
            </AmberButton>
          </div>
        </GlassCard>

        <GlassCard className="space-y-4">
          <div className="pb-card-head">
            <h3><Users className="w-4 h-4" />صف بازی با بیننده‌ها</h3>
            <div className="flex items-center gap-2">
              <StatusBadge tone="accent">{formatFaNumber(viewerQueue.length)} نفر</StatusBadge>
              <AmberButton onClick={pickNextViewerFromQueue}>نفر بعدی</AmberButton>
              <button type="button" className="pb-btn-danger"
                onClick={()=>{if(confirm('صف بازی پاک شود؟'))clearViewerQueue()}}>
                پاک‌سازی
              </button>
            </div>
          </div>

          <div className="space-y-2 max-h-48 overflow-y-auto">
            {!viewerQueue.length && <SurfaceState compact title="صف بازی خالی است." />}
            {viewerQueue.map((vq, idx) => (
              <div
                key={vq.id}
                className="glass-panel px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-bold text-[var(--accent-ink)]">
                    #{formatFaNumber(idx + 1)}
                  </span>
                  <Bdi className="font-bold text-[var(--text-primary)]">{vq.username}</Bdi>
                  <span className="text-[var(--text-muted)] truncate">· {vq.note}</span>
                </div>
                <span className="text-[11px] text-[var(--text-muted)] shrink-0">{vq.joinedAt}</span>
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
              className="glass-input min-h-[38px] px-3 py-2 text-xs text-left flex-1 min-w-0"
            />
            <input
              type="text"
              value={queueNote}
              onChange={(e) => setQueueNote(e.target.value)}
              placeholder="توضیح (رنک یا مود)"
              className="glass-input min-h-[38px] px-3 py-2 text-xs flex-1 min-w-0"
            />
            <GlassButton
              onClick={() => {
                addViewerToQueue(queueUser, queueNote);
                setQueueUser('');
                setQueueNote('');
              }}
            >
              افزودن به صف
            </GlassButton>
          </div>
        </GlassCard>
      </div>
      </>}
    </div>
  );
}
