import React, { useState } from 'react';
import { Check, Clock, Pencil, Plus, Sparkles, Trash2, X } from 'lucide-react';
import { usePatogh } from '../context/PatoghContext';
import type { ChatTimer } from '../types/patogh';
import { formatFaNumber } from '../utils/formatters';
import { AmberButton, EmptyState, GlassButton, GlassCard } from '../components/ui/GlassPrimitives';
import { SwitchToggle } from '../components/ui/SwitchToggle';

const SUGGESTED_TIMERS: Array<Omit<ChatTimer, 'id' | 'lastSent'>> = [
  {
    name: 'حمایت و دونیت',
    message: '{حمایت}',
    intervalMinutes: 18,
    minMessages: 8,
    enabled: true,
  },
  {
    name: 'یادآور فالو کانال',
    message: 'اگر تازه وارد پاتوق شدید، کانال رو دنبال کنید تا استریم‌های بعدی رو از دست ندید!',
    intervalMinutes: 14,
    minMessages: 6,
    enabled: true,
  },
  {
    name: 'شبکه‌های اجتماعی',
    message: '{شبکه‌ها}',
    intervalMinutes: 20,
    minMessages: 10,
    enabled: true,
  },
  {
    name: 'قوانین و احترام چت',
    message: 'به همدیگه احترام بذارید و از اسپم و تبلیغ لینک خودداری کنید. خوش بگذره!',
    intervalMinutes: 25,
    minMessages: 12,
    enabled: true,
  },
  {
    name: 'اطلاع‌رسانی قرعه‌کشی و سکه',
    message: 'با بودن در چت سکه جمع کنید و با دستور !فروشگاه یا !قرعه‌کشی جوایز استریم رو ببرید.',
    intervalMinutes: 22,
    minMessages: 9,
    enabled: true,
  },
];

export function TimersPage() {
  const [saving, setSaving] = useState(false);
  const { timers, addTimer, updateTimer, toggleTimer, deleteTimer } = usePatogh();
  const [name, setName] = useState('');
  const [message, setMessage] = useState('');
  const [intervalMinutes, setIntervalMinutes] = useState(15);
  const [minMessages, setMinMessages] = useState(8);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<{
    liveOnly: boolean;
    name: string;
    message: string;
    intervalMinutes: number;
    minMessages: number;
  }>({ liveOnly: true, name: '', message: '', intervalMinutes: 15, minMessages: 8 });

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    const saved = await addTimer({
      name,
      message,
      intervalMinutes,
      minMessages,
      enabled: true,
    });
    setSaving(false);
    if (!saved) return;
    setName('');
    setMessage('');
  };

  const handleEnableSuggested = async (preset: (typeof SUGGESTED_TIMERS)[number]) => {
    await addTimer({
      name: preset.name,
      message: preset.message,
      intervalMinutes: preset.intervalMinutes,
      minMessages: preset.minMessages,
      enabled: true,
    });
  };

  const startEdit = (tm: ChatTimer) => {
    setEditingId(tm.id);
    setEditDraft({
      liveOnly: tm.liveOnly !== false, name: tm.name,
      message: tm.message,
      intervalMinutes: tm.intervalMinutes,
      minMessages: tm.minMessages,
    });
  };

  const handleSaveEdit = async (id: string) => {
    if (!await updateTimer(id, {
      liveOnly: editDraft.liveOnly, name: editDraft.name.trim(),
      message: editDraft.message.trim(),
      intervalMinutes: editDraft.intervalMinutes,
      minMessages: Math.max(0, editDraft.minMessages),
    })) return;
    setEditingId(null);
  };

  return (
    <div className="space-y-5">
      <p className="text-sm leading-7">در متن تایمر از «{'{حمایت}'}» برای لینک‌های بخش دونیت و «{'{شبکه‌ها}'}» برای شبکه‌های ثبت‌شده استفاده کنید. در هر نوبتِ تایمر فقط یک شبکه به ترتیب فرستاده می‌شود. اگر لینکی ثبت نشده باشد پیامی فرستاده نمی‌شود.</p>
      {/* Suggested 1-click preset timers */}
      <GlassCard className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-sm font-extrabold text-[var(--text-primary)] inline-flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[var(--accent-ink)]" />
            تایمرهای پیشنهادی آماده (فعال‌سازی با یک کلیک)
          </div>
          <span className="text-[11px] text-[var(--text-muted)]">
            پس از افزودن می‌توانید متن و زمان هرکدام را ویرایش کنید
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {SUGGESTED_TIMERS.map((preset) => {
            const exists = timers.some(
              (t) => t.name.trim() === preset.name.trim() || t.message.trim() === preset.message.trim()
            );
            return (
              <div
                key={preset.name}
                className="glass-panel rounded-2xl p-3 flex flex-col justify-between gap-2.5"
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[var(--text-primary)]">{preset.name}</span>
                    <span className="text-[10px] text-[var(--text-muted)] tabular-nums">
                      هر {formatFaNumber(preset.intervalMinutes)} دقیقه · {formatFaNumber(preset.minMessages)} پیام
                    </span>
                  </div>
                  <p className="text-[11px] text-[var(--text-secondary)] leading-5 line-clamp-2">
                    {preset.message}
                  </p>
                </div>

                {exists ? (
                  <div className="text-[11px] text-[var(--success)] font-semibold inline-flex items-center gap-1">
                    <Check className="w-3.5 h-3.5" />
                    در فهرست تایمرهای شماست
                  </div>
                ) : (
                  <GlassButton
                    onClick={() => void handleEnableSuggested(preset)}
                    className="w-full min-h-[32px] py-1 text-[11px]"
                  >
                    <Plus className="w-3.5 h-3.5 text-[var(--accent-ink)]" />
                    افزودن و فعال‌سازی با یک کلیک
                  </GlassButton>
                )}
              </div>
            );
          })}
        </div>
      </GlassCard>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      <GlassCard className="lg:col-span-5 space-y-4">
        <div className="flex items-center gap-2 text-sm font-extrabold text-[var(--text-primary)]">
          <Plus className="w-4 h-4 text-[var(--accent-ink)]" />
          افزودن تایمر خودکار چت
        </div>

        <form onSubmit={handleCreate} className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
              عنوان تایمر
            </label>
            <input
              type="text" maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="مثلاً یادآور دیسکورد"
              className="glass-input w-full rounded-xl px-3.5 py-2.5 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
              متن پیام دوره‌ای · از «{'{حمایت}'}» و «{'{شبکه‌ها}'}» برای لینک‌های ثبت‌شده استفاده کنید.
            </label>
            <textarea maxLength={500}
              rows={3}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="درود! برای هم‌بازی شدن به سرور دیسکورد ما سر بزنید..."
              className="glass-input w-full rounded-xl px-3.5 py-2.5 text-xs sm:text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                فاصله‌ی زمانی (دقیقه)
              </label>
              <input
                type="number"
                min={1}
                max={1440}
                value={intervalMinutes}
                onChange={(e) => setIntervalMinutes(Number(e.target.value) || 15)}
                className="glass-input w-full rounded-xl px-3 py-2 text-xs tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                حداقل پیام بین هر ارسال
              </label>
              <input
                type="number"
                min={0}
                max={10000}
                value={minMessages}
                onChange={(e) => setMinMessages(Math.max(0, Number(e.target.value) || 0))}
                className="glass-input w-full rounded-xl px-3 py-2 text-xs tabular-nums"
              />
            </div>
          </div>

          <AmberButton type="submit" disabled={saving} aria-busy={saving} className="w-full">
            ایجاد تایمر جدید
          </AmberButton>
        </form>
      </GlassCard>

      <GlassCard className="lg:col-span-7 space-y-3">
        <div className="text-sm font-extrabold text-[var(--text-primary)]">
          تایمرهای فعال چت ({formatFaNumber(timers.length)})
        </div>

        {timers.length === 0 ? (
          <EmptyState
            icon={Clock}
            title="تایمری ثبت نشده است"
            description="برای ارسال خودکار یادآور دونیت، قوانین یا دیسکورد در چت یک تایمر بسازید."
          />
        ) : (
          <div className="space-y-2.5">
            {timers.map((tm) => {
              const isEditing = editingId === tm.id;
              return (
                <div
                  key={tm.id}
                  className="glass-panel rounded-2xl p-3.5 space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-[var(--text-primary)]">{tm.name}</span>
                        <span className="px-2 py-0.5 rounded-full bg-[var(--accent-soft)] text-[var(--accent-ink)] text-[10px] font-semibold">
                          هر {formatFaNumber(tm.intervalMinutes)} دقیقه
                        </span>
                        <span className="text-[10px] text-[var(--text-muted)]">
                          حداقل {formatFaNumber(tm.minMessages)} پیام · آخرین ارسال: {tm.lastSent || '—'}
                        </span>
                      </div>
                      <p className="text-xs text-[var(--text-secondary)] leading-6">{tm.message}</p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => (isEditing ? setEditingId(null) : startEdit(tm))}
                        className="p-2 rounded-xl hover:bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--accent-ink)]"
                        title="ویرایش تایمر"
                        aria-label={`ویرایش ${tm.name}`}
                      >
                        {isEditing ? <X className="w-4 h-4" /> : <Pencil className="w-4 h-4" />}
                      </button>
                      <SwitchToggle
                        checked={tm.enabled}
                        onChange={() => void toggleTimer(tm.id)}
                        label={`تغییر وضعیت ${tm.name}`}
                      />
                      <button
                        type="button"
                        onClick={() => void deleteTimer(tm.id)}
                        className="p-2 rounded-xl hover:bg-[var(--danger-soft)] text-[var(--text-muted)] hover:text-[var(--danger)]"
                        title="حذف تایمر"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {isEditing && (
                    <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2.5 text-xs">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <input
                          type="text" maxLength={80}
                          value={editDraft.name}
                          onChange={(e) =>
                            setEditDraft((p) => ({ ...p, name: e.target.value }))
                          }
                          placeholder="عنوان تایمر"
                          className="glass-input rounded-xl px-3 py-1.5 sm:col-span-1"
                        />
                        <div className="flex items-center gap-1.5">
                          <span className="text-[11px] text-[var(--text-muted)] shrink-0">بازه:</span>
                          <input
                            type="number"
                            min={1}
                            max={1440}
                            value={editDraft.intervalMinutes}
                            onChange={(e) =>
                              setEditDraft((p) => ({
                                ...p,
                                intervalMinutes: Number(e.target.value) || 15,
                              }))
                            }
                            className="glass-input w-full rounded-xl px-3 py-1.5 tabular-nums"
                          />
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span className="text-[11px] text-[var(--text-muted)] shrink-0">حداقل پیام:</span>
                          <input
                            type="number"
                            min={0}
                            max={10000}
                            value={editDraft.minMessages}
                            onChange={(e) =>
                              setEditDraft((p) => ({
                                ...p,
                                minMessages: Number(e.target.value) || 0,
                              }))
                            }
                            className="glass-input w-full rounded-xl px-3 py-1.5 tabular-nums"
                          />
                        </div>
                      </div>
                      <label className="flex gap-2"><input type="checkbox" checked={editDraft.liveOnly}
                        onChange={e => setEditDraft({...editDraft,liveOnly:e.target.checked})}/>فقط هنگام پخش زنده</label>
                      <textarea maxLength={500}
                        rows={2}
                        value={editDraft.message}
                        onChange={(e) =>
                          setEditDraft((p) => ({ ...p, message: e.target.value }))
                        }
                        className="glass-input w-full rounded-xl px-3 py-1.5"
                      />
                      <div className="flex gap-2">
                        <AmberButton
                          onClick={() => void handleSaveEdit(tm.id)}
                          className="min-h-[32px] px-3.5 py-1 text-[11px]"
                        >
                          <Check className="w-3.5 h-3.5" />
                          ذخیره‌ی تغییرات تایمر
                        </AmberButton>
                        <GlassButton
                          onClick={() => setEditingId(null)}
                          className="min-h-[32px] px-3 py-1 text-[11px]"
                        >
                          انصراف
                        </GlassButton>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </GlassCard>
      </div>
    </div>
  );
}
