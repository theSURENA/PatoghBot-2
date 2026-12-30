import { DEMO_COMMAND_TEMPLATES } from '../data/demoData';
import { CommandRoles, roleText } from '../components/CommandRoles';
import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, Pencil, Plus, Search, Sparkles, Terminal, Trash2, X } from 'lucide-react';
import { usePatogh } from '../context/PatoghContext';
import type { BuiltinCommand, BuiltinGroup, CustomCommand } from '../types/patogh';
import { formatFaNumber } from '../utils/formatters';
import { Bdi } from '../components/ui/Bdi';
import { AmberButton, EmptyState, GlassButton, GlassCard, SegmentedTabs } from '../components/ui/GlassPrimitives';
import { SwitchToggle } from '../components/ui/SwitchToggle';

const GROUP_LABELS: Record<BuiltinGroup, string> = {
  market: 'بازار و ساعت',
  stream: 'استریم',
  social: 'شبکه‌های اجتماعی',
  points: 'سکه و رتبه',
  fun: 'سرگرمی',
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

  const [tab, setTab] = useState<'builtin' | 'custom'>('builtin');
  React.useEffect(() => {
    if (sessionStorage.getItem('pb-open-command-templates') === '1') {
      sessionStorage.removeItem('pb-open-command-templates');
      setTab('custom');
    }
  }, []);
  const [builtinGroup, setBuiltinGroup] = useState<'all' | BuiltinGroup>('all');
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
    role: string;
    sampleReply: string;
    cooldownSec: number;
    minMessages: number;
  }>({ trigger: '', description: '', role: 'all', sampleReply: '', cooldownSec: 10, minMessages: 0 });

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
      role: cmd.role || 'all', sampleReply: cmd.sampleReply,
      cooldownSec: cmd.cooldownSec ?? 10,
      minMessages: cmd.minMessages ?? 0,
    });
  };

  const saveEditBuiltin = async (id: string) => {
    if (!await updateBuiltinCommand(id, editBuiltinDraft)) return;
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
    <div className="space-y-4">
      {/* Unified segmented tab bar & compact search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <SegmentedTabs
          layoutId="commands-main-tabs"
          ariaLabel="دسته‌بندی دستورها"
          value={tab}
          onChange={setTab}
          items={[
            { id: 'builtin', label: 'دستورهای بومی', count: builtinCommands.length },
            { id: 'custom', label: 'دستورهای سفارشی', count: customCommands.length },
          ]}
        />

        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-[var(--text-muted)] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="جستجو بر اساس نام یا متن..." placeholder="جستجو بر اساس نام یا متن..."
            className="glass-input w-full rounded-full pr-9 pl-4 py-1.5 text-xs"
          />
        </div>
      </div>

      <AnimatePresence mode="wait" initial={false}>
      {tab === 'custom' ? (
        <motion.div
          key="custom"
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
          className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start"
        >
          {/* Create form */}
          <GlassCard className="lg:col-span-5 space-y-4">
            <div className="flex items-center gap-2 text-sm font-extrabold text-[var(--text-primary)]">
              <Plus className="w-4 h-4 text-[var(--accent-ink)]" />
              ساخت دستور سفارشی جدید
            </div>

            <div className="space-y-2">
              <p className="pb-card-sub">انتخاب قالب فقط فرم را پر می‌کند. پیش از ثبت، متن و دسترسی را بررسی کنید.</p>
              <div className="flex flex-wrap gap-2">
                {DEMO_COMMAND_TEMPLATES.map(t => <GlassButton key={t.id} type="button" title={t.description}
                  disabled={saving} onClick={() => {
                    if ((trigger || response) && !confirm('قالب جایگزین پیش‌نویس فعلی شود؟')) return;
                    setTrigger(t.trigger);
                    setResponse(t.response);
                  }}><Bdi>{t.trigger}</Bdi></GlassButton>)}
              </div>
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
                  aria-label="مثلاً !سیستم" placeholder="مثلاً !سیستم"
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
                  aria-label="درود $(sender)! لینک سرور دیسکورد ما..." placeholder="درود $(sender)! لینک سرور دیسکورد ما..."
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
                  <CommandRoles value={role} change={setRole}/>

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
                              {roleText(cmd.role)}</span>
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
                            className="p-2 rounded-xl hover:bg-[var(--danger-soft)] text-[var(--text-muted)] hover:text-[var(--danger)]"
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
                              aria-label="نام دستور" placeholder="نام دستور"
                              className="glass-input rounded-xl px-3 py-1.5"
                            />
                            <CommandRoles value={editCustomDraft.role} change={role => setEditCustomDraft(p => ({...p,role}))}/>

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
        </motion.div>
      ) : (
        <motion.div
          key="builtin"
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
          className="space-y-4"
        >
          <SegmentedTabs
            layoutId="commands-builtin-groups"
            ariaLabel="گروه دستورهای بومی"
            value={builtinGroup}
            onChange={setBuiltinGroup}
            items={[
              { id: 'all', label: 'همه', count: filteredBuiltin.length },
              ...(Object.keys(GROUP_LABELS) as BuiltinGroup[]).map((g) => ({
                id: g,
                label: GROUP_LABELS[g],
                count: groupedBuiltin[g].length,
              })),
            ]}
          />
          {(Object.keys(GROUP_LABELS) as BuiltinGroup[])
            .filter((g) => builtinGroup === 'all' || builtinGroup === g)
            .map((groupKey) => {
              const list = groupedBuiltin[groupKey];
              if (list.length === 0) return null;
              return (
                <GlassCard key={groupKey} className="space-y-3">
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
                        </div>

                        {isEditing && (
                          <div className="pt-2.5 border-t border-[var(--border-subtle)] space-y-2 text-xs">
                            <CommandRoles value={editBuiltinDraft.role} change={role => setEditBuiltinDraft(p => ({...p,role}))}/>
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                              <input
                                type="text"
                                disabled={!session.isDemo} value={editBuiltinDraft.trigger}
                                onChange={(e) =>
                                  setEditBuiltinDraft((p) => ({ ...p, trigger: e.target.value }))
                                }
                                aria-label="کلید دستور" placeholder="کلید دستور"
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
                              aria-label="توضیح دستور" placeholder="توضیح دستور"
                              className="glass-input w-full rounded-xl px-3 py-1.5"
                            />
                            <input
                              type="text"
                              disabled={!session.isDemo} value={editBuiltinDraft.sampleReply}
                              onChange={(e) =>
                                setEditBuiltinDraft((p) => ({ ...p, sampleReply: e.target.value }))
                              }
                              aria-label="نمونه پاسخ ربات" placeholder="نمونه پاسخ ربات"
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
        </motion.div>
      )}
      </AnimatePresence>
    </div>
  );
}
