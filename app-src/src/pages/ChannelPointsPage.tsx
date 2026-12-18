import { RedeemSource } from '../components/RedeemSource';
import React, { useEffect, useState } from 'react';
import { Check, Flame, Mic, Music2, Pencil, Plus, Sparkles, Trash2, Zap } from 'lucide-react';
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

export function ChannelPointsPage() {
  const {
    rewardError, session, channelRewards,
    addChannelReward,
    updateChannelReward,
    deleteChannelReward,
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

  return (
    <div className="space-y-6">
      <RedeemSource reward={selectedReward?.id}/>
      {!session.isDemo && rewardError && <p role="alert" className="glass-panel p-4 text-sm rounded-xl">{rewardError}</p>}
      <p className="text-sm leading-7">هزینه از چنل‌پوینت بیننده در پلتفرم کم می‌شود. نشان کارت فقط برای شناسایی سریع جایزه در پاتوق است. برای نمایش روی استریم، مرحله‌های پخش را در زنجیره اضافه کنید.</p>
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
              <select
                disabled={isModerator} aria-label="نشان کارت در پاتوق" value={iconKey}
                onChange={(e) => setIconKey(e.target.value as ChannelPointReward['iconKey'])}
                className="glass-input w-full rounded-xl px-2 py-2"
              >
                <option value="sparkles">ستاره‌های درخشان ✨</option>
                <option value="flame">آتش</option>
                <option value="music">موسیقی</option>
                <option value="mic">میکروفون</option>
                <option value="zap">رعد</option>
              </select>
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
            پاداش‌های چنل‌پوینت کانال (برای ویرایش اطلاعات و زنجیره روی هر کارت کلیک کنید)
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {channelRewards.map((rw) => {
              const Icon = REWARD_ICONS[rw.iconKey] ?? Flame;
              const isSelected = rw.id === selectedReward?.id;
              return (
                <div
                  key={rw.id}
                  onClick={() => setSelectedId(rw.id)}
                  className={`cursor-pointer rounded-2xl p-3.5 space-y-2.5 border transition-colors ${
                    isSelected
                      ? 'bg-[var(--accent-soft)] border-[var(--accent-border)]'
                      : 'glass-panel border-[var(--border-subtle)]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <Icon className="w-4 h-4 text-[var(--accent-ink)] shrink-0" />
                      <span className="text-xs font-bold text-[var(--text-primary)] truncate">
                        {rw.title}
                      </span>
                    </div>
                    <div onClick={(e) => e.stopPropagation()}>
                      <SwitchToggle
                        checked={rw.enabled} disabled={rw.canManage === false}
                        onChange={() => { if (rw.canManage !== false) toggleChannelReward(rw.id); }}
                        label={`وضعیت ${rw.title}`}
                      />
                    </div>
                  </div>
                  <p className="text-[11px] text-[var(--text-secondary)] line-clamp-2">
                    {rw.description}
                  </p>
                  <div className="flex items-center justify-between text-[11px] pt-1 border-t border-[var(--border-subtle)]">
                    <span className="font-bold text-[var(--accent-ink)] tabular-nums">
                      {formatFaNumber(rw.cost)} سکه
                    </span>
                    <span className="text-[var(--text-muted)]">
                      {formatFaNumber(rw.steps.length)} اکشن{rw.canManage === false ? ' · ساخته‌شده در پنل کانال' : ''}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </GlassCard>
      </div>

      {/* Selected Reward Metadata Editor + Action Chain Editor */}
      {selectedReward && (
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
              <GlassButton
                type="button" disabled={isModerator || selectedReward.canManage === false || saving}
                onClick={() => { if (confirm("این پاداش و زنجیرهٔ آن حذف شود؟")) deleteChannelReward(selectedReward.id); }}
                className="min-h-[30px] px-3 py-1 text-[11px] text-[var(--danger)]"
              >
                <Trash2 className="w-3.5 h-3.5" />
                حذف این پاداش
              </GlassButton>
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
                <select
                  value={editIconKey}
                  onChange={e => {
                    const iconKey=e.target.value as ChannelPointReward['iconKey'];
                    setEditIconKey(iconKey);
                    if (isModerator || selectedReward.canManage===false) updateChannelReward(selectedReward.id,{iconKey});
                  }}
                  className="glass-input w-full rounded-xl px-3 py-2"
                >
                  <option value="flame">آتش</option>
                  <option value="sparkles">ستاره‌های درخشان ✨</option>
                  <option value="music">موسیقی</option>
                  <option value="mic">میکروفون</option>
                  <option value="zap">رعد</option>
                </select>
              </div>
            </div>

            {selectedReward.canManage === false && (
              <p className="rounded-xl px-3 py-2 bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[var(--accent-ink)] text-[11px] font-semibold">
                این پاداش را در پنل اصلی کانال ساخته‌اید. نام و هزینه را همان‌جا تغییر دهید. زنجیره‌ی اکشن پاتوق همچنان قابل ویرایش است.
              </p>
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
        </GlassCard>
      )}
    </div>
  );
}
