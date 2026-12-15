import React, { useMemo, useState } from 'react';
import { Check, Pencil, Plus, Search, Sparkles, Terminal, Trash2, X } from 'lucide-react';
import { usePatogh } from '../context/PatoghContext';
import type { BuiltinCommand, BuiltinGroup, CustomCommand } from '../types/patogh';
import { formatFaNumber } from '../utils/formatters';
import { Bdi } from '../components/ui/Bdi';
import { AmberButton, EmptyState, GlassButton, GlassCard } from '../components/ui/GlassPrimitives';
import { SwitchToggle } from '../components/ui/SwitchToggle';

const GROUP_LABELS: Record<BuiltinGroup, string> = {
  market: 'بازار، ارز و ساعت',
  stream: 'اطلاعات و مدیریت استریم',
  social: 'شبکه‌های اجتماعی',
  points: 'امتیاز و رتبه‌بندی',
  fun: 'سرگرمی و چت',
};

const VARIABLE_CHIPS = [
  { code: '$(sender)', label: 'نام کاربر' },
  { code: '$(count)', label: 'شمارشگر اجرا' },
  { code: '$(randomuser)', label: 'کاربر تصادفی' },
  { code: '$(tehran_time)', label: 'ساعت تهران' },
];

export function CommandsPage() {
  const [saving, setSaving] = useState(false);
  const {
    session, customCommands,
    builtinCommands,
    addCustomCommand,
    updateCustomCommand,
    toggleCustomCommand,
    deleteCustomCommand,
    toggleBuiltinCommand,
    updateBuiltinCommand,
  } = usePatogh();

  const [tab, setTab] = useState<'custom' | 'builtin'>('custom');
  const [search, setSearch] = useState('');
  const [trigger, setTrigger] = useState('');
  const [response, setResponse] = useState('');
  const [role, setRole] = useState<CustomCommand['role']>('everyone');
  const [cooldown, setCooldown] = useState(15);
  const [minMessages, setMinMessages] = useState(0);

  const [editingCustomId, setEditingCustomId] = useState<string | null>(null);
  const [editCustomDraft, setEditCustomDraft] = useState<{
    trigger: string;
    response: string;
    role: CustomCommand['role'];
    cooldownSec: number;
    minMessages: number;
  }>({ trigger: '', response: '', role: 'everyone', cooldownSec: 15, minMessages: 0 });

  const [editingBuiltinId, setEditingBuiltinId] = useState<string | null>(null);
  const [editBuiltinDraft, setEditBuiltinDraft] = useState<{
    trigger: string;
    description: string;
    sampleReply: string;
    cooldownSec: number;
    minMessages: number;
  }>({ trigger: '', description: '', sampleReply: '', cooldownSec: 10, minMessages: 0 });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    const saved = await addCustomCommand(trigger, response, role, cooldown, minMessages);
    setSaving(false);
    if (!saved) return;
    setTrigger('');
    setResponse('');
    setMinMessages(0);
  };

  const startEditCustom = (cmd: CustomCommand) => {
    setEditingCustomId(cmd.id);
    setEditCustomDraft({
      trigger: cmd.trigger,
      response: cmd.response,
      role: cmd.role,
      cooldownSec: cmd.cooldownSec,
      minMessages: cmd.minMessages ?? 0,
    });
  };

  const saveEditCustom = async (id: string) => {
    if (!await updateCustomCommand(id, editCustomDraft)) return;
    setEditingCustomId(null);
  };

  const startEditBuiltin = (cmd: BuiltinCommand) => {
    setEditingBuiltinId(cmd.id);
    setEditBuiltinDraft({
      trigger: cmd.trigger,
      description: cmd.description,
      sampleReply: cmd.sampleReply,
      cooldownSec: cmd.cooldownSec ?? 10,
      minMessages: cmd.minMessages ?? 0,
    });
  };

  const saveEditBuiltin = async (id: string) => {
    await updateBuiltinCommand(id, editBuiltinDraft);
    setEditingBuiltinId(null);
  };

  const filteredCustom = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return customCommands;
    return customCommands.filter(
      (c) => c.trigger.toLowerCase().includes(q) || c.response.toLowerCase().includes(q)
    );
  }, [customCommands, search]);

  const filteredBuiltin = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return builtinCommands;
    return builtinCommands.filter(
      (b) =>
        b.trigger.toLowerCase().includes(q) ||
        b.description.toLowerCase().includes(q) ||
        b.sampleReply.toLowerCase().includes(q)
    );
  }, [builtinCommands, search]);

  const groupedBuiltin = useMemo(() => {
    const groups: Record<BuiltinGroup, typeof builtinCommands> = {
      market: [],
      stream: [],
      social: [],
      points: [],
      fun: [],
    };
    for (const cmd of filteredBuiltin) {
      groups[cmd.group].push(cmd);
    }
    return groups;
  }, [filteredBuiltin]);

  return (
    <div className="space-y-6">
      {/* Top tab & search bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="glass-panel rounded-full p-1 inline-flex items-center gap-1 self-start">
          <button
            type="button"
            onClick={() => setTab('custom')}
            className={`px-4 py-2 rounded-full text-xs font-semibold transition-colors ${
              tab === 'custom' ? 'amber-cta' : 'text-[var(--text-secondary)]'
            }`}
          >
            دستورهای سفارشی ({formatFaNumber(customCommands.length)})
          </button>
          <button
            type="button"
            onClick={() => setTab('builtin')}
            className={`px-4 py-2 rounded-full text-xs font-semibold transition-colors ${
              tab === 'builtin' ? 'amber-cta' : 'text-[var(--text-secondary)]'
            }`}
          >
            دستورهای بومی فارسی ({formatFaNumber(builtinCommands.length)})
          </button>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-[var(--text-muted)] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="جستجو بر اساس نام یا متن..."
            className="glass-input w-full rounded-full pr-10 pl-4 py-2 text-xs"
          />
        </div>
      </div>

      {tab === 'custom' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Create form */}
          <GlassCard className="lg:col-span-5 space-y-4">
            <div className="flex items-center gap-2 text-sm font-extrabold text-[var(--text-primary)]">
              <Plus className="w-4 h-4 text-[var(--accent-ink)]" />
              ساخت دستور سفارشی جدید
            </div>

            <form onSubmit={handleSubmit} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                  نام دستور (با یا بدون علامت تعجب)
                </label>
                <input
                  type="text"
                  value={trigger}
                  onChange={(e) => setTrigger(e.target.value)}
                  placeholder="مثلاً !سیستم"
                  className="glass-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                  متن پاسخ ربات
                </label>
                <textarea
                  rows={3}
                  value={response}
                  onChange={(e) => setResponse(e.target.value)}
                  placeholder="درود $(sender)! لینک سرور دیسکورد ما..."
                  className="glass-input w-full rounded-xl px-3.5 py-2.5 text-xs sm:text-sm"
                />
                {/* Variable chips */}
                <div className="flex flex-wrap items-center gap-1.5 mt-2">
                  {VARIABLE_CHIPS.map((chip) => (
                    <button
                      key={chip.code}
                      type="button"
                      onClick={() => setResponse((prev) => `${prev ? `${prev} ` : ''}${chip.code}`)}
                      className="glass-btn px-2.5 py-1 rounded-full text-[11px] hover:text-[var(--accent-ink)]"
                    >
                      <Bdi mono>{chip.code}</Bdi> · {chip.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                    سطح دسترسی
                  </label>
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value as CustomCommand['role'])}
                    className="glass-input w-full rounded-xl px-3 py-2 text-xs"
                  >
                    <option value="vip">VIP</option><option value="broadcaster">استریمر</option><option value="everyone">همه‌ی بینندگان</option>
                    <option value="sub">فقط ساب‌ها</option>
                    <option value="mod">فقط مادها</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                    کول‌داون (ثانیه)
                  </label>
                  <input
                    type="number"
                    min={3}
                    max={600}
                    value={cooldown}
                    onChange={(e) => setCooldown(Number(e.target.value) || 15)}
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
                    onChange={(e) => setMinMessages(Math.max(0, Number(e.target.value) || 0))}
                    className="glass-input w-full rounded-xl px-3 py-2 text-xs tabular-nums"
                  />
                </div>
              </div>

              <AmberButton disabled={saving} aria-busy={saving} type="submit" className="w-full">
                ذخیره و فعال‌سازی دستور
              </AmberButton>
            </form>

            {/* !addcom explanation */}
            <div className="glass-panel rounded-2xl p-3.5 space-y-1 text-xs">
              <div className="font-bold text-[var(--accent-ink)] inline-flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                ساخت سریع از داخل چت
              </div>
              <p className="text-[11px] text-[var(--text-secondary)] leading-6">
                مادها و استریمر می‌توانند در چت بنویسند:{' '}
                <Bdi mono className="text-[var(--text-primary)] font-semibold">
                  !addcom !لینک متن_پاسخ
                </Bdi>
              </p>
            </div>
          </GlassCard>

          {/* List of custom commands */}
          <GlassCard className="lg:col-span-7 space-y-3">
            <div className="text-sm font-extrabold text-[var(--text-primary)]">
              فهرست دستورهای سفارشی کانال
            </div>

            {filteredCustom.length === 0 ? (
              <EmptyState
                icon={Terminal}
                title="دستور سفارشی مطابق جستجو یافت نشد"
                description="از فرم کنار دستور تازه بسازید یا عبارت جستجو را تغییر دهید."
              />
            ) : (
              <div className="space-y-2.5">
                {filteredCustom.map((cmd) => {
                  const isEditing = editingCustomId === cmd.id;
                  return (
                    <div
                      key={cmd.id}
                      className="glass-panel rounded-2xl p-3.5 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <Bdi mono className="text-sm font-bold text-[var(--accent-ink)]">
                              {cmd.trigger}
                            </Bdi>
                            <span className="px-2 py-0.5 rounded-full bg-[var(--bg-elevated)] text-[10px] text-[var(--text-muted)]">
                              {cmd.role === 'mod'
                                ? 'فقط مادها'
                                : cmd.role === 'sub'
                                ? 'ساب‌ها'
                                : 'همه'}
                            </span>
                            <span className="text-[10px] text-[var(--text-muted)] tabular-nums">
                              کول‌داون: {formatFaNumber(cmd.cooldownSec)} ثانیه · حداقل {formatFaNumber(cmd.minMessages ?? 0)} پیام · {formatFaNumber(cmd.usageCount)} اجرا
                            </span>
                          </div>
                          <p className="text-xs text-[var(--text-primary)] leading-6 break-words">
                            {cmd.response}
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => (isEditing ? setEditingCustomId(null) : startEditCustom(cmd))}
                            className="p-2 rounded-xl hover:bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--accent-ink)]"
                            title="ویرایش دستور"
                            aria-label={`ویرایش ${cmd.trigger}`}
                          >
                            {isEditing ? <X className="w-4 h-4" /> : <Pencil className="w-4 h-4" />}
                          </button>
                          <SwitchToggle
                            checked={cmd.enabled}
                            onChange={() => void toggleCustomCommand(cmd.id)}
                            label={`تغییر وضعیت ${cmd.trigger}`}
                          />
                          <button
                            type="button"
                            onClick={() => void deleteCustomCommand(cmd.id)}
                            className="p-2 rounded-xl hover:bg-rose-500/15 text-[var(--text-muted)] hover:text-rose-400"
                            title="حذف دستور"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      {isEditing && (
                        <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2.5 text-xs">
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                            <input
                              type="text"
                              value={editCustomDraft.trigger}
                              onChange={(e) =>
                                setEditCustomDraft((p) => ({ ...p, trigger: e.target.value }))
                              }
                              placeholder="نام دستور"
                              className="glass-input rounded-xl px-3 py-1.5"
                            />
                            <select
                              value={editCustomDraft.role}
                              onChange={(e) =>
                                setEditCustomDraft((p) => ({
                                  ...p,
                                  role: e.target.value as CustomCommand['role'],
                                }))
                              }
                              className="glass-input rounded-xl px-3 py-1.5"
                            >
                              <option value="vip">VIP</option><option value="broadcaster">استریمر</option><option value="everyone">همه‌ی بینندگان</option>
                              <option value="sub">فقط ساب‌ها</option>
                              <option value="mod">فقط مادها</option>
                            </select>
                            <div className="flex items-center gap-1.5">
                              <span className="text-[10px] text-[var(--text-muted)] shrink-0">کول‌داون:</span>
                              <input
                                type="number"
                                min={3}
                                value={editCustomDraft.cooldownSec}
                                onChange={(e) =>
                                  setEditCustomDraft((p) => ({
                                    ...p,
                                    cooldownSec: Number(e.target.value) || 10,
                                  }))
                                }
                                className="glass-input w-full rounded-xl px-3 py-1.5 tabular-nums"
                              />
                            </div>
                            <div className="flex items-center gap-1.5">
                              <span className="text-[10px] text-[var(--text-muted)] shrink-0">حداقل پیام:</span>
                              <input
                                type="number"
                                min={0}
                                max={100}
                                value={editCustomDraft.minMessages}
                                onChange={(e) =>
                                  setEditCustomDraft((p) => ({
                                    ...p,
                                    minMessages: Math.max(0, Number(e.target.value) || 0),
                                  }))
                                }
                                className="glass-input w-full rounded-xl px-3 py-1.5 tabular-nums"
                              />
                            </div>
                          </div>
                          <textarea
                            rows={2}
                            value={editCustomDraft.response}
                            onChange={(e) =>
                              setEditCustomDraft((p) => ({ ...p, response: e.target.value }))
                            }
                            className="glass-input w-full rounded-xl px-3 py-1.5"
                          />
                          <div className="flex gap-2">
                            <AmberButton
                              onClick={() => void saveEditCustom(cmd.id)}
                              className="min-h-[32px] px-3.5 py-1 text-[11px]"
                            >
                              <Check className="w-3.5 h-3.5" />
                              ذخیره‌ی تغییرات
                            </AmberButton>
                            <GlassButton
                              onClick={() => setEditingCustomId(null)}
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
      ) : (
        <div className="space-y-5">
          {(Object.keys(GROUP_LABELS) as BuiltinGroup[]).map((groupKey) => {
            const list = groupedBuiltin[groupKey];
            if (list.length === 0) return null;
            return (
              <GlassCard key={groupKey} className="space-y-3.5">
                <h2 className="text-sm font-extrabold text-[var(--accent-ink)]">
                  {GROUP_LABELS[groupKey]}
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {list.map((cmd) => {
                    const isEditing = editingBuiltinId === cmd.id;
                    return (
                      <div
                        key={cmd.id}
                        className="glass-panel rounded-2xl p-3.5 space-y-2.5"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <Bdi mono className="text-sm font-bold text-[var(--text-primary)]">
                                {cmd.trigger}
                              </Bdi>
                              <span className="text-[10px] text-[var(--text-muted)]">
                                نمونه: <Bdi mono>{cmd.example}</Bdi>
                              </span>
                            </div>
                            <p className="text-xs text-[var(--text-secondary)] leading-5">
                              {cmd.description}
                            </p>
                            <div className="rounded-xl bg-[var(--bg-elevated)] px-2.5 py-1.5 text-[11px] text-[var(--text-primary)]">
                              {cmd.sampleReply}
                            </div>
                            <div className="text-[10px] text-[var(--text-muted)] tabular-nums">
                              کول‌داون: {formatFaNumber(cmd.cooldownSec ?? 10)} ثانیه · حداقل {formatFaNumber(cmd.minMessages ?? 0)} پیام
                            </div>
                          </div>

                          {cmd.id.startsWith('social_') ? <span className="text-xs">مدیریت از تنظیمات</span> : (
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => (isEditing ? setEditingBuiltinId(null) : startEditBuiltin(cmd))}
                              className="p-1.5 rounded-xl hover:bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--accent-ink)]"
                              title="ویرایش دستور"
                              aria-label={`ویرایش ${cmd.trigger}`}
                            >
                              {isEditing ? <X className="w-3.5 h-3.5" /> : <Pencil className="w-3.5 h-3.5" />}
                            </button>
                            <SwitchToggle
                              checked={cmd.enabled}
                              onChange={() => void toggleBuiltinCommand(cmd.id)}
                              label={`فعال‌سازی ${cmd.trigger}`}
                            />
                          </div>
                          )}
                        </div>

                        {isEditing && (
                          <div className="pt-2.5 border-t border-[var(--border-subtle)] space-y-2 text-xs">
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                              <input
                                type="text"
                                disabled={!session.isDemo} value={editBuiltinDraft.trigger}
                                onChange={(e) =>
                                  setEditBuiltinDraft((p) => ({ ...p, trigger: e.target.value }))
                                }
                                placeholder="کلید دستور"
                                className="glass-input rounded-xl px-3 py-1.5"
                              />
                              <div className="flex items-center gap-1.5">
                                <span className="text-[10px] text-[var(--text-muted)] shrink-0">کول‌داون:</span>
                                <input
                                  type="number"
                                  min={3}
                                  value={editBuiltinDraft.cooldownSec}
                                  onChange={(e) =>
                                    setEditBuiltinDraft((p) => ({
                                      ...p,
                                      cooldownSec: Number(e.target.value) || 10,
                                    }))
                                  }
                                  className="glass-input w-full rounded-xl px-3 py-1.5 tabular-nums"
                                />
                              </div>
                              <div className="flex items-center gap-1.5">
                                <span className="text-[10px] text-[var(--text-muted)] shrink-0">حداقل پیام:</span>
                                <input
                                  type="number"
                                  min={0}
                                  max={100}
                                  disabled={!session.isDemo} value={editBuiltinDraft.minMessages}
                                  onChange={(e) =>
                                    setEditBuiltinDraft((p) => ({
                                      ...p,
                                      minMessages: Math.max(0, Number(e.target.value) || 0),
                                    }))
                                  }
                                  className="glass-input w-full rounded-xl px-3 py-1.5 tabular-nums"
                                />
                              </div>
                            </div>
                            <input
                              type="text"
                              disabled={!session.isDemo} value={editBuiltinDraft.description}
                              onChange={(e) =>
                                setEditBuiltinDraft((p) => ({ ...p, description: e.target.value }))
                              }
                              placeholder="توضیح دستور"
                              className="glass-input w-full rounded-xl px-3 py-1.5"
                            />
                            <input
                              type="text"
                              disabled={!session.isDemo} value={editBuiltinDraft.sampleReply}
                              onChange={(e) =>
                                setEditBuiltinDraft((p) => ({ ...p, sampleReply: e.target.value }))
                              }
                              placeholder="نمونه پاسخ ربات"
                              className="glass-input w-full rounded-xl px-3 py-1.5"
                            />
                            <div className="flex gap-2">
                              <AmberButton
                                onClick={() => void saveEditBuiltin(cmd.id)}
                                className="min-h-[30px] px-3 py-1 text-[11px]"
                              >
                                <Check className="w-3.5 h-3.5" />
                                ذخیره
                              </AmberButton>
                              <GlassButton
                                onClick={() => setEditingBuiltinId(null)}
                                className="min-h-[30px] px-3 py-1 text-[11px]"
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
              </GlassCard>
            );
          })}
        </div>
      )}
    </div>
  );
}
