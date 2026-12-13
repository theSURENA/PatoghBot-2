import React, { useState } from 'react';
import { Flame, Mic, Music2, Plus, Sparkles, Zap } from 'lucide-react';
import { usePatogh } from '../context/PatoghContext';
import { formatFaNumber } from '../utils/formatters';
import { ActionChainEditor } from '../components/action-chain/ActionChainEditor';
import { AmberButton, GlassCard } from '../components/ui/GlassPrimitives';
import { SwitchToggle } from '../components/ui/SwitchToggle';

const REWARD_ICONS = {
  flame: Flame,
  music: Music2,
  sparkles: Sparkles,
  mic: Mic,
  zap: Zap,
};

export function ChannelPointsPage() {
  const { channelRewards, addChannelReward, toggleChannelReward, updateChannelRewardSteps } =
    usePatogh();

  const [selectedId, setSelectedId] = useState(channelRewards[0]?.id ?? '');
  const [title, setTitle] = useState('');
  const [cost, setCost] = useState(1000);
  const [desc, setDesc] = useState('');

  const selectedReward =
    channelRewards.find((r) => r.id === selectedId) ?? channelRewards[0] ?? null;

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    addChannelReward({
      title: title.trim(),
      iconKey: 'sparkles',
      cost,
      cooldownSec: 60,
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
    setTitle('');
    setDesc('');
  };

  return (
    <div className="space-y-6">
      {/* Top Rewards Selector + Quick Add */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <GlassCard className="lg:col-span-4 space-y-3.5">
          <div className="text-sm font-extrabold text-[var(--text-primary)] inline-flex items-center gap-2">
            <Plus className="w-4 h-4 text-[var(--accent-ink)]" />
            ساخت پاداش چنل‌پوینت
          </div>
          <form onSubmit={handleCreate} className="space-y-3">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="نام پاداش (مثلاً تغییر نور استریم)"
              className="glass-input w-full rounded-xl px-3.5 py-2 text-xs sm:text-sm"
            />
            <input
              type="text"
              value={desc}
              onChange={(e) => setDesc(e.target.value)}
              placeholder="توضیح کوتاه برای بیننده"
              className="glass-input w-full rounded-xl px-3.5 py-2 text-xs"
            />
            <input
              type="number"
              min={50}
              value={cost}
              onChange={(e) => setCost(Number(e.target.value) || 500)}
              placeholder="هزینه به امتیاز"
              className="glass-input w-full rounded-xl px-3.5 py-2 text-xs tabular-nums"
            />
            <AmberButton type="submit" className="w-full text-xs">
              افزودن پاداش جدید
            </AmberButton>
          </form>
        </GlassCard>

        <GlassCard className="lg:col-span-8 space-y-3">
          <div className="text-sm font-extrabold text-[var(--text-primary)]">
            پاداش‌های چنل‌پوینت کانال (برای ویرایش زنجیره روی هر کارت کلیک کنید)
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
                        checked={rw.enabled}
                        onChange={() => toggleChannelReward(rw.id)}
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
                      {formatFaNumber(rw.steps.length)} مرحله اکشن
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </GlassCard>
      </div>

      {/* Action Chain Editor for selected reward */}
      {selectedReward && (
        <GlassCard className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-extrabold text-[var(--text-primary)]">
                زنجیره‌ی اکشن برای «{selectedReward.title}»
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                مراحل را جابه‌جا کنید، موقعیت و انیمیشن هر بخش را تنظیم و روی صحنه آزمایش کنید.
              </p>
            </div>
          </div>

          <ActionChainEditor
            steps={selectedReward.steps}
            onChange={(nextSteps) => updateChannelRewardSteps(selectedReward.id, nextSteps)}
          />
        </GlassCard>
      )}
    </div>
  );
}
