import { RedeemSource } from '../components/RedeemSource';
import React, { useEffect, useState } from 'react';
import { Check, CopyPlus, Flame, Lock, Mic, Music2, Pencil, Plus, Sparkles, Trash2, X, Zap } from 'lucide-react';
import { usePatogh } from '../context/PatoghContext';
import type { ChannelPointReward } from '../types/patogh';
import { formatFaNumber } from '../utils/formatters';
import { ActionChainEditor } from '../components/action-chain/ActionChainEditor';
import { AmberButton, GlassButton, GlassCard } from '../components/ui/GlassPrimitives';
import { SwitchToggle } from '../components/ui/SwitchToggle';

const REWARD_ICONS = {
  flame: Flame,
  music: Music2,
  sparkles: Sparkles,
  mic: Mic,
  zap: Zap,
};
// The icon is only a quick-recognition badge inside Patogh: it does
// not change the cost, the stream overlay, or what the reward does.
const ICON_LABELS: Record<ChannelPointReward['iconKey'], string> = {
  sparkles: 'ستاره‌های درخشان',
  flame: 'آتش',
  music: 'موسیقی',
  mic: 'میکروفون',
  zap: 'رعد',
};
function IconPicker({ value, onChange, disabled }: {
  value: ChannelPointReward['iconKey'];
  onChange: (key: ChannelPointReward['iconKey']) => void;
  disabled?: boolean;
}) {
  return <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="نشان کارت در پاتوق">
    {(Object.keys(REWARD_ICONS) as Array<ChannelPointReward['iconKey']>).map((key) => {
      const Icon = REWARD_ICONS[key];
      const active = value === key;
      return <button key={key} type="button" role="radio" aria-checked={active} disabled={disabled}
        title={ICON_LABELS[key]} onClick={() => onChange(key)}
        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[11px] font-bold border disabled:opacity-40 ${
          active ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--accent-ink)]'
                 : 'glass-panel border-[var(--border-subtle)] text-[var(--text-secondary)]'}`}>
        <Icon className="w-3.5 h-3.5" />{ICON_LABELS[key]}
      </button>;
    })}
  </div>;
}

export function ChannelPointsPage() {
  const {
    rewardError, session, channelRewards,
    addChannelReward,
    updateChannelReward,
    deleteChannelReward,
    migrateChannelReward,
    toggleChannelReward,
    updateChannelRewardSteps,
  } = usePatogh();
  // Server: create/edit-fields/delete are owner-only; moderators toggle
  // and edit action chains. The form used to look fully editable for a
  // moderator and every save 403'd («اعمال نمیشه»).
  const isModerator = session.role === 'moderator' && !session.isDemo;

  const [selectedId, setSelectedId] = useState(channelRewards[0]?.id ?? '');
  const [title, setTitle] = useState('');
  const [cost, setCost] = useState(1000);
  const [cooldownSec, setCooldownSec] = useState(60);
  const [iconKey, setIconKey] = useState<ChannelPointReward['iconKey']>('sparkles');
  const [desc, setDesc] = useState('');

  const selectedReward =
    channelRewards.find((r) => r.id === selectedId) ?? channelRewards[0] ?? null;

  const [editTitle, setEditTitle] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editCost, setEditCost] = useState(1000);
  const [editCooldown, setEditCooldown] = useState(60);
  const [editIconKey, setEditIconKey] = useState<ChannelPointReward['iconKey']>('flame');

  const selectedIdRef = selectedReward?.id;
  useEffect(() => {
    if (!selectedReward) return;
    setEditTitle(selectedReward.title);
    setEditDesc(selectedReward.description);
    setEditCost(selectedReward.cost);
    setEditCooldown(selectedReward.cooldownSec);
    setEditIconKey(selectedReward.iconKey);
    // Only on selection change: depending on the whole object reset the
    // form mid-typing whenever context refreshed the rewards array.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedIdRef]);

  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState(false);
  useEffect(() => {
    if (!editing) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setEditing(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [editing]);
  const [saving, setSaving] = useState(false);
  const [drafts, setDrafts] = useState<Record<string,ChannelPointReward['steps']>>({});
  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    if (creating) return;
    setCreating(true);
    const id = await addChannelReward({
      title: title.trim(),
      iconKey,
      cost,
      cooldownSec: Math.max(5, cooldownSec),
      enabled: true,
      description: desc.trim() || 'پاداش اختصاصی چنل‌پوینت پاتوق',
      steps: [
        {
          id: `st-${Date.now()}`,
          kind: 'text',
          title: 'نمایش پیام پاداش',
          content: '{user} پاداش «' + title.trim() + '» را اجرا کرد!',
          delaySec: 0,
          durationSec: 4,
          position: 'center',
          scalePercent: 100,
          animation: 'glass-bloom',
        },
      ],
    });
    setCreating(false);
    if (!id) return;
    setSelectedId(id);
    setTitle('');
    setDesc('');
  };

  const handleSaveSelectedDetails = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedReward || !editTitle.trim()) return;
    updateChannelReward(selectedReward.id, {
      title: editTitle.trim(),
      description: editDesc.trim(),
      cost: Math.max(1, editCost),
      cooldownSec: Math.max(5, editCooldown),
      iconKey: editIconKey,
    });
  };

  const [cloning, setCloning] = useState(false);
  const handleCloneExternal = async () => {
    if (!selectedReward || cloning || isModerator) return;
    if (selectedReward.migratedToId) {
      setSelectedId(selectedReward.migratedToId);
      setEditing(true);
      return;
    }
    const unknown = selectedReward.canManage !== false;
    if (!confirm(unknown
      ? 'اگر این جایزه را خمسه، داشبورد Kick یا اپ دیگری ساخته است، یک نسخه‌ی تازه با همان مشخصات و اکشن‌ها در پاتوق ساخته شود؟ نسخه‌ی قدیمی تا وقتی در داشبورد Kick خاموش یا حذفش نکنید، کنار نسخه‌ی تازه می‌ماند.'
      : 'یک نسخه‌ی تازه از همین جایزه در پاتوق ساخته شود؟ نسخه‌ی قدیمی تا وقتی در داشبورد Kick خاموش یا حذفش نکنید، کنار نسخه‌ی تازه می‌ماند.')) return;
    setCloning(true);
    const id = await migrateChannelReward(selectedReward.id, unknown);
    setCloning(false);
    if (id) { setSelectedId(id); setEditing(true); }
  };

  return (
    <div className="space-y-6">
      <RedeemSource reward={selectedReward?.id}/>
      {!session.isDemo && rewardError && <p role="alert" className="glass-panel p-4 text-sm rounded-xl">{rewardError}</p>}
      <div className="glass-panel rounded-2xl p-4 space-y-2 text-sm leading-7">
        <p>هزینه از چنل‌پوینت بیننده کم می‌شود. نشان روی هر ردیف (ستاره‌های درخشان، آتش، موسیقی، میکروفون، رعد) فقط برای پیدا کردن سریع پاداش در پاتوق است و روی هزینه یا پخش اثری ندارد؛ چیزی که روی استریم دیده می‌شود را زنجیرهٔ اکشن تعیین می‌کند. روی «ویرایش» هر ردیف بزنید تا مشخصات و زنجیره‌اش در پنجره باز شود. جایزه‌هایی که در داشبورد Kick یا اپ دیگری ساخته شده‌اند برچسب «ساخته‌شده بیرون پاتوق» دارند؛ Kick اجازه‌ی تغییر مشخصاتشان را به پاتوق نمی‌دهد، ولی زنجیره‌ی اکشنشان اینجا قابل ویرایش است.</p>
        <div className="flex flex-wrap gap-3 text-[11px] text-[var(--text-secondary)]">
          {(Object.keys(REWARD_ICONS) as Array<ChannelPointReward['iconKey']>).map((key) => {
            const Icon = REWARD_ICONS[key];
            return <span key={key} className="inline-flex items-center gap-1"><Icon className="w-3.5 h-3.5 text-[var(--accent-ink)]" />{ICON_LABELS[key]}</span>;
          })}
        </div>
      </div>
      {/* Top Rewards Selector + Quick Add */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <GlassCard className="lg:col-span-4 space-y-3.5">
          <div className="text-sm font-extrabold text-[var(--text-primary)] inline-flex items-center gap-2">
            <Plus className="w-4 h-4 text-[var(--accent-ink)]" />
            ساخت پاداش چنل‌پوینت
          </div>
          <form onSubmit={handleCreate} className="space-y-3 text-xs">
            <input
              type="text"
              maxLength={50}
              disabled={isModerator}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="نام پاداش (مثلاً تغییر نور استریم)"
              className="glass-input w-full rounded-xl px-3.5 py-2 text-xs sm:text-sm"
            />
            <input
              type="text"
              maxLength={200}
              disabled={isModerator}
              value={desc}
              onChange={(e) => setDesc(e.target.value)}
              placeholder="توضیح کوتاه برای بیننده"
              className="glass-input w-full rounded-xl px-3.5 py-2"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                min={1}
                value={cost}
                onChange={(e) => setCost(Number(e.target.value) || 500)}
                placeholder="هزینه"
                className="glass-input w-full rounded-xl px-2.5 py-2 tabular-nums"
              />
              <div className="col-span-2 space-y-1.5">
                <span className="block text-[10px] text-[var(--text-muted)]">نشان کارت در پاتوق (فقط برای شناسایی سریع)</span>
                <IconPicker value={iconKey} onChange={setIconKey} disabled={isModerator} />
              </div>
            </div>
            <AmberButton type="submit" disabled={isModerator || creating} className="w-full text-xs disabled:opacity-40">
              افزودن پاداش جدید
            </AmberButton>
            {isModerator && (
              <p className="text-[11px] text-[var(--text-muted)]">ساخت و ویرایش مشخصات پاداش فقط برای صاحب کانال است؛ شما می‌توانید پاداش‌ها را روشن/خاموش کنید و زنجیره‌ی اکشن را ویرایش کنید.</p>
            )}
          </form>
        </GlassCard>

        <GlassCard className="lg:col-span-8 space-y-3">
          <div className="text-sm font-extrabold text-[var(--text-primary)]">
            پاداش‌های چنل‌پوینت کانال
          </div>
          <div className="space-y-2">
            {channelRewards.map((rw) => {
              const Icon = REWARD_ICONS[rw.iconKey] ?? Flame;
              const isSelected = rw.id === selectedReward?.id;
              return (
                <div key={rw.id}
                  className={`rounded-2xl px-3.5 py-2.5 flex flex-wrap items-center gap-3 border transition-colors ${
                    isSelected ? 'bg-[var(--accent-soft)] border-[var(--accent-border)]'
                               : 'glass-panel border-[var(--border-subtle)]'}`}>
                  <span className="w-9 h-9 rounded-xl bg-[var(--bg-elevated)] grid place-items-center shrink-0" title={ICON_LABELS[rw.iconKey]}>
                    <Icon className="w-4.5 h-4.5 text-[var(--accent-ink)]" />
                  </span>
                  <div className="min-w-0 flex-1 basis-40">
                    <div className="text-xs font-bold text-[var(--text-primary)] truncate">{rw.title}</div>
                    <p className="text-[11px] text-[var(--text-secondary)] truncate">{rw.description}</p>
                  </div>
                  <span className="text-[11px] font-bold text-[var(--accent-ink)] tabular-nums whitespace-nowrap">
                    {formatFaNumber(rw.cost)} پوینت
                  </span>
                  <span className="text-[11px] text-[var(--text-muted)] whitespace-nowrap">
                    {formatFaNumber(rw.steps.length)} اکشن{rw.canManage === false ? (rw.migratedToId ? ' · نسخه پاتوقی ساخته شده' : ' · ساخته‌شده بیرون پاتوق') : ''}
                  </span>
                  <SwitchToggle checked={rw.enabled} disabled={rw.canManage === false}
                    onChange={() => { if (rw.canManage !== false) toggleChannelReward(rw.id); }}
                    label={`وضعیت ${rw.title}`} />
                  <GlassButton type="button" className="min-h-[32px] px-3 py-1 text-[11px]"
                    onClick={() => { setSelectedId(rw.id); setEditing(true); }}>
                    {rw.canManage === false ? <Lock className="w-3.5 h-3.5" /> : <Pencil className="w-3.5 h-3.5" />}
                    {rw.canManage === false ? 'اکشن‌ها' : 'ویرایش'}
                  </GlassButton>
                </div>
              );
            })}
            {!channelRewards.length && <p className="text-xs text-[var(--text-secondary)]">هنوز پاداشی نیست؛ از فرم کنار، اولین پاداش را بسازید.</p>}
          </div>
        </GlassCard>
      </div>

      {/* Reward editor popup: metadata + action chain */}
      {selectedReward && editing && (
        <div className="fixed inset-0 z-50 grid place-items-center p-3 sm:p-6 bg-black/60 backdrop-blur-sm"
          role="dialog" aria-modal="true" aria-label={`ویرایش پاداش ${selectedReward.title}`}
          onClick={() => setEditing(false)}>
        <div className="w-full max-w-5xl max-h-[92dvh] overflow-y-auto overscroll-contain rounded-3xl"
          onClick={(e) => e.stopPropagation()}>
        <GlassCard className="space-y-5">
          <form
            onSubmit={handleSaveSelectedDetails}
            className="glass-panel rounded-2xl p-4 space-y-3 border border-[var(--border-subtle)]"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-sm font-extrabold text-[var(--text-primary)] inline-flex items-center gap-2">
                <Pencil className="w-4 h-4 text-[var(--accent-ink)]" />
                ویرایش مشخصات پاداش «{selectedReward.title}»
              </div>
              <span className="inline-flex gap-2">
              <GlassButton type="button" onClick={() => setEditing(false)} className="min-h-[30px] px-3 py-1 text-[11px]">
                <X className="w-3.5 h-3.5" /> بستن
              </GlassButton>
              <GlassButton
                type="button" disabled={isModerator || selectedReward.canManage === false || saving}
                onClick={() => { if (confirm("این پاداش و زنجیرهٔ آن حذف شود؟")) deleteChannelReward(selectedReward.id); }}
                className="min-h-[30px] px-3 py-1 text-[11px] text-[var(--danger)]"
              >
                <Trash2 className="w-3.5 h-3.5" />
                حذف این پاداش
              </GlassButton>
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 text-xs">
              <div className="lg:col-span-2">
                <label className="block text-[10px] text-[var(--text-muted)] mb-1">نام ریوارد</label>
                <input
                  type="text"
                  maxLength={50}
                  disabled={isModerator || selectedReward.canManage === false}
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="glass-input w-full rounded-xl px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-[10px] text-[var(--text-muted)] mb-1">هزینه (چنل‌پوینت)</label>
                <input
                  type="number"
                  min={1}
                  disabled={isModerator || selectedReward.canManage === false} value={editCost}
                  onChange={(e) => setEditCost(Number(e.target.value) || 100)}
                  className="glass-input w-full rounded-xl px-3 py-2 tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[10px] text-[var(--text-muted)] mb-1">فاصلهٔ بین استفاده‌ها</label>
                <p className="rounded-xl px-3 py-2 text-[11px] text-[var(--text-muted)] border border-[var(--border-subtle)]" title="پاداش‌های کانال زمان انتظار ندارند">
                  زمان انتظار ندارد
                </p>
              </div>
              <div>
                <label className="block text-[10px] text-[var(--text-muted)] mb-1">نشان کارت در پاتوق (روی پخش اثری ندارد)</label>
                <IconPicker value={editIconKey} onChange={(key) => {
                  setEditIconKey(key);
                  if (isModerator || selectedReward.canManage === false) updateChannelReward(selectedReward.id, { iconKey: key });
                }} />
              </div>
            </div>

            {selectedReward.canManage == null && !isModerator && (
              <div className="rounded-xl px-3 py-2.5 glass-panel border border-[var(--border-subtle)] text-[11px] space-y-2">
                <p>اگر این جایزه را خمسه، داشبورد Kick یا اپ دیگری ساخته باشد، Kick اجازه‌ی ویرایش مشخصاتش را به پاتوق نمی‌دهد. می‌توانید با همان مشخصات و اکشن‌ها نسخه‌ی پاتوقی بسازید.</p>
                <GlassButton type="button" disabled={cloning} onClick={handleCloneExternal} className="min-h-[32px] px-3 py-1 text-[11px]">
                  <CopyPlus className="w-3.5 h-3.5" />
                  {cloning ? 'در حال مهاجرت…' : 'مهاجرت این جایزه به پاتوق'}
                </GlassButton>
              </div>
            )}
            {selectedReward.canManage === false && (
              <div className="rounded-xl px-3 py-2.5 bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[var(--accent-ink)] text-[11px] font-semibold space-y-2">
                <p>این جایزه ساخته‌ی پاتوق نیست؛ در داشبورد Kick یا با اپ دیگری ساخته شده است. Kick فقط به اپ سازنده اجازه‌ی ویرایش، روشن/خاموش‌کردن و حذف می‌دهد؛ ورود دوباره این را حل نمی‌کند. نام و هزینه را در داشبورد Kick تغییر دهید. زنجیره‌ی اکشن و نشان کارت در پاتوق همچنان قابل ویرایش است.</p>
                {!isModerator && (
                  <GlassButton type="button" disabled={cloning} onClick={handleCloneExternal} className="min-h-[32px] px-3 py-1 text-[11px]">
                    <CopyPlus className="w-3.5 h-3.5" />
                    {selectedReward.migratedToId ? 'بازکردن نسخه‌ی پاتوقی' : cloning ? 'در حال ساخت نسخه‌ی پاتوقی…' : 'ساخت نسخه‌ی پاتوقی با همین مشخصات و اکشن‌ها'}
                  </GlassButton>
                )}
                <p className="font-normal">بعد از ساخت نسخه‌ی تازه، نسخه‌ی قدیمی را در داشبورد Kick خاموش یا حذف کنید تا دو جایزه‌ی تکراری نماند.</p>
              </div>
            )}
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                maxLength={200}
                disabled={isModerator || selectedReward.canManage === false}
                value={editDesc}
                onChange={(e) => setEditDesc(e.target.value)}
                placeholder="توضیح پاداش"
                className="glass-input flex-1 rounded-xl px-3 py-2 text-xs"
              />
              <AmberButton type="submit" disabled={selectedReward.canManage === false || isModerator} className="min-h-[36px] px-4 py-1.5 text-xs shrink-0 disabled:opacity-40">
                <Check className="w-3.5 h-3.5" />
                ذخیره مشخصات ریوارد
              </AmberButton>
            </div>
          </form>

          <div>
            <div className="mb-3">
              <h2 className="text-base font-extrabold text-[var(--text-primary)]">
                زنجیره‌ی اکشن برای «{selectedReward.title}»
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                مراحل را جابه‌جا کنید، موقعیت و انیمیشن هر بخش را تنظیم و روی صحنه آزمایش کنید.
              </p>
            </div>

            <fieldset disabled={saving}>
              <ActionChainEditor key={selectedReward.id}
                steps={drafts[selectedReward.id] ?? selectedReward.steps}
                onChange={next => setDrafts(prev => ({...prev,[selectedReward.id]:next}))}
              />
              {drafts[selectedReward.id] && <div className="mt-3 flex items-center flex-wrap gap-3 text-xs">
                <span role="status">{saving ? 'در حال تأیید' : 'تغییر ذخیره‌نشده'}</span>
                <AmberButton onClick={async () => {
                  const id=selectedReward.id;
                  const draft=drafts[id];
                  setSaving(true);
                  const ok=await updateChannelRewardSteps(id,draft);
                  setSaving(false);
                  if(ok) setDrafts(prev => {
                    if(prev[id]!==draft) return prev;
                    const next={...prev}; delete next[id]; return next;
                  });
                }}>ذخیره زنجیره</AmberButton>
                <GlassButton onClick={() => setDrafts(prev=>{const next={...prev};delete next[selectedReward.id];return next;})}>لغو تغییرات</GlassButton>
              </div>}
            </fieldset>
          </div>
          <div className="flex justify-end">
            <GlassButton type="button" onClick={() => setEditing(false)}>بستن پنجره</GlassButton>
          </div>
        </GlassCard>
        </div>
        </div>
      )}
    </div>
  );
}
