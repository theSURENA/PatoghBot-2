import React, { useState } from 'react';
import { Check, Clock, Pencil, Plus, Trash2, X } from 'lucide-react';
import { usePatogh } from '../context/PatoghContext';
import type { ChatTimer } from '../types/patogh';
import { formatFaNumber } from '../utils/formatters';
import { AmberButton, EmptyState, GlassButton, GlassCard } from '../components/ui/GlassPrimitives';
import { SwitchToggle } from '../components/ui/SwitchToggle';

export function TimersPage() {
  const { timers, addTimer, updateTimer, toggleTimer, deleteTimer } = usePatogh();
  const [name, setName] = useState('');
  const [message, setMessage] = useState('');
  const [intervalMinutes, setIntervalMinutes] = useState(15);
  const [minMessages, setMinMessages] = useState(8);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<{
    name: string;
    message: string;
    intervalMinutes: number;
    minMessages: number;
  }>({ name: '', message: '', intervalMinutes: 15, minMessages: 8 });

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    await addTimer({
      name,
      message,
      intervalMinutes,
      minMessages,
      enabled: true,
    });
    setName('');
    setMessage('');
  };

  const startEdit = (tm: ChatTimer) => {
    setEditingId(tm.id);
    setEditDraft({
      name: tm.name,
      message: tm.message,
      intervalMinutes: tm.intervalMinutes,
      minMessages: tm.minMessages,
    });
  };

  const handleSaveEdit = async (id: string) => {
    if (!editDraft.name.trim() || !editDraft.message.trim()) return;
    await updateTimer(id, {
      name: editDraft.name.trim(),
      message: editDraft.message.trim(),
      intervalMinutes: Math.max(2, editDraft.intervalMinutes),
      minMessages: Math.max(0, editDraft.minMessages),
    });
    setEditingId(null);
  };

  return (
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
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="مثلاً یادآور دیسکورد"
              className="glass-input w-full rounded-xl px-3.5 py-2.5 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
              متن پیام دوره‌ای
            </label>
            <textarea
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
                min={2}
                max={180}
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
                max={100}
                value={minMessages}
                onChange={(e) => setMinMessages(Number(e.target.value) || 5)}
                className="glass-input w-full rounded-xl px-3 py-2 text-xs tabular-nums"
              />
            </div>
          </div>

          <AmberButton type="submit" className="w-full">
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
                        className="p-2 rounded-xl hover:bg-rose-500/15 text-[var(--text-muted)] hover:text-rose-400"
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
                          type="text"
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
                            min={2}
                            max={180}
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
                            max={100}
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
                      <textarea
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
  );
}
