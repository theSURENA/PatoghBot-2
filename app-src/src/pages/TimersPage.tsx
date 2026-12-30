import {TimerPreview} from '../components/Obsidian';
import React, { useState } from 'react';
import { Check, Clock, Pencil, Plus, Search, Sparkles, Trash2, X } from 'lucide-react';
import { usePatogh } from '../context/PatoghContext';
import type { ChatTimer } from '../types/patogh';
import { formatFaNumber } from '../utils/formatters';
import { AmberButton, EmptyState, GlassButton, GlassCard, SegmentedTabs, StatusBadge } from '../components/ui/GlassPrimitives';
import { SurfaceState } from '../components/ui/SurfaceState';
import { SwitchToggle } from '../components/ui/SwitchToggle';

type SuggestedTimer = Omit<ChatTimer, 'id' | 'lastSent'> & { hint: string };
const SUGGESTED_TIMERS: SuggestedTimer[] = [
  {
    name: 'حمایت دونفا و ریمیت',
    message: '{حمایت}',
    intervalMinutes: 18, minMessages: 8, enabled: true,
    hint: 'لینک‌های ثبت‌شدهٔ دونفا و ریمیت را می‌فرستد؛ هرکدام ثبت نشده باشد در پیام نمی‌آید و اگر هیچ‌کدام نباشد پیامی فرستاده نمی‌شود.',
  },
  {
    name: 'شبکه‌های اجتماعی (چرخشی)',
    message: '{شبکه‌ها}',
    intervalMinutes: 20, minMessages: 10, enabled: true,
    hint: 'هر نوبت فقط یکی از شبکه‌های ثبت‌شده فرستاده می‌شود و نوبت بعد سراغ شبکهٔ بعدی می‌رود؛ همهٔ لینک‌ها با هم اسپم نمی‌شوند.',
  },
  {
    name: 'یادآور فالو کانال',
    message: 'اگر تازه وارد پاتوق شدید، کانال رو دنبال کنید تا استریم‌های بعدی رو از دست ندید!',
    intervalMinutes: 14, minMessages: 6, enabled: true,
    hint: 'برای بیننده‌های تازه‌وارد؛ با حداقل پیام کم، در چت خلوت هم دیده می‌شود.',
  },
  {
    name: 'خوشامد به تازه‌واردها',
    message: 'درود و خوش آمدید به پاتوق! خودتون رو معرفی کنید و بگید از کجا اومدید.',
    intervalMinutes: 16, minMessages: 8, enabled: true,
    hint: 'چت را برای تازه‌واردها باز می‌کند و سکوت اول پخش را می‌شکند.',
  },
  {
    name: 'قوانین و احترام چت',
    message: 'به همدیگه احترام بذارید و از اسپم و تبلیغ لینک خودداری کنید. خوش بگذره!',
    intervalMinutes: 25, minMessages: 12, enabled: true,
    hint: 'یادآور آرام قوانین، بدون اینکه مادها مدام تذکر بدهند.',
  },
  {
    name: 'اطلاع‌رسانی قرعه‌کشی و سکه',
    message: 'با بودن در چت سکه جمع کنید و با دستور !فروشگاه یا !قرعه‌کشی جوایز استریم رو ببرید.',
    intervalMinutes: 22, minMessages: 9, enabled: true,
    hint: 'بیننده را به ماندن و شرکت در قرعه‌کشی تشویق می‌کند.',
  },
  {
    name: 'درخواست آهنگ',
    message: 'آهنگ دلخواهتون رو با دستور صف آهنگ درخواست بدید تا توی پخش شنیده بشه.',
    intervalMinutes: 21, minMessages: 9, enabled: true,
    hint: 'وقتی صف آهنگ باز است کاربرد دارد؛ در پخش‌های بدون موسیقی خاموشش کنید.',
  },
  {
    name: 'چنل‌پوینت و جایزه‌ها',
    message: 'با چنل‌پوینت می‌تونید جایزه‌های کانال رو فعال کنید؛ موجودی و جایزه‌ها رو از بخش پوینت ببینید.',
    intervalMinutes: 24, minMessages: 10, enabled: true,
    hint: 'جایزه‌های چنل‌پوینت را به بیننده یادآوری می‌کند تا پوینت‌ها خاک نخورند.',
  },
  {
    name: 'یادآور اشتراک کانال',
    message: 'اگر از پخش لذت می‌برید، اشتراک کانال بهترین راه حمایت از ادامهٔ استریم‌هاست.',
    intervalMinutes: 30, minMessages: 14, enabled: true,
    hint: 'فاصلهٔ زیاد دارد تا تبلیغاتی و خسته‌کننده نشود.',
  },
  {
    name: 'برنامهٔ پخش بعدی',
    message: 'برنامهٔ استریم بعدی رو از شبکه‌های اجتماعی کانال دنبال کنید تا از دستش ندید.',
    intervalMinutes: 28, minMessages: 12, enabled: true,
    hint: 'برای پایان پخش و نگه داشتن بیننده برای جلسهٔ بعد.',
  },
];

export function TimersPage() {
  const [saving, setSaving] = useState(false);
  const { streamMeta, timers, addTimer, updateTimer, toggleTimer, deleteTimer } = usePatogh();
  const [name, setName] = useState('');
  const [message, setMessage] = useState('');
  const [intervalMinutes, setIntervalMinutes] = useState(15);
  const [minMessages, setMinMessages] = useState(8);

  const [filter, setFilter] = useState<'all' | 'enabled' | 'disabled'>('all');
  const [search, setSearch] = useState('');
  const visibleTimers = timers.filter((t) =>
    (filter === 'all' || (filter === 'enabled') === t.enabled) &&
    (!search.trim() || `${t.name} ${t.message}`.toLowerCase().includes(search.trim().toLowerCase())));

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
    try {
      const saved = await addTimer({name, message, intervalMinutes, minMessages, enabled: true});
      if (!saved) return;
      setName('');
      setMessage('');
    } finally {
      setSaving(false);
    }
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
    if(saving)return;
    setSaving(true);
    try {
    if (!await updateTimer(id, {
      liveOnly: editDraft.liveOnly, name: editDraft.name.trim(),
      message: editDraft.message.trim(),
      intervalMinutes: editDraft.intervalMinutes,
      minMessages: Math.max(0, editDraft.minMessages),
    })) return;
    setEditingId(null);
    } finally {setSaving(false)}
  };

  return (
    <div className="ob-timers space-y-5">
      <TimerPreview timers={timers} live={streamMeta.isLive}/>
      <div className="pb-toolbar">
        <SegmentedTabs layoutId="timers-filter" ariaLabel="فیلتر تایمرها" value={filter} onChange={setFilter}
          items={[
            { id: 'all', label: 'همه', count: timers.length },
            { id: 'enabled', label: 'فعال', count: timers.filter((t) => t.enabled).length },
            { id: 'disabled', label: 'خاموش', count: timers.filter((t) => !t.enabled).length },
          ]} />
        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-[var(--text-muted)] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input type="search" value={search} onChange={(e) => setSearch(e.target.value)}
            aria-label="جستجو در تایمرها..." placeholder="جستجو در تایمرها..."
            className="glass-input w-full rounded-full pr-9 pl-4 py-1.5 text-xs" />
        </div>
      </div>
      <p className="pb-intro">پیام‌های دوره‌ای چت؛ با نشانه‌های {'{شبکه‌ها}'} و {'{حمایت}'} لینک‌های ثبت‌شده خودکار در متن می‌آیند.</p>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      <GlassCard className="lg:col-span-7 space-y-3">
        <div className="pb-card-head">
          <h3><Clock className="w-4 h-4" /> تایمرهای شما</h3>
          <span className="pb-card-sub tabular-nums">
            {formatFaNumber(timers.filter((t) => t.enabled).length)} فعال · {formatFaNumber(timers.filter((t) => !t.enabled).length)} خاموش
          </span>
        </div>

        {timers.length === 0 ? (
          <EmptyState
            icon={Clock}
            title="تایمری ثبت نشده است"
            description="از فرم کنار صفحه تایمر بسازید یا از پیشنهادهای پایین صفحه یکی را با یک کلیک فعال کنید."
          />
        ) : visibleTimers.length === 0 ? (
          <SurfaceState compact title="تایمری با این مشخصات پیدا نشد"
            action="نمایش همهٔ تایمرها" onAction={() => { setFilter('all'); setSearch(''); }} />
        ) : (
          <div className="space-y-2.5">
            {visibleTimers.map((tm) => {
              const isEditing = editingId === tm.id;
              return (
                <div
                  key={tm.id} data-picked={isEditing}
                  className="ob-timer-row glass-panel p-3.5 space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <Clock aria-hidden size={20}/><div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-[var(--text-primary)]">{tm.name}</span>
                        <StatusBadge tone="accent">هر {formatFaNumber(tm.intervalMinutes)} دقیقه</StatusBadge>
                        <span className="text-[10px] text-[var(--text-muted)]">
                          حداقل {formatFaNumber(tm.minMessages)} پیام · آخرین ارسال: {tm.lastSent || '—'}
                        </span>
                      </div>
                      <p className="text-xs text-[var(--text-secondary)] leading-6">{tm.message}</p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={saving} onClick={() => (isEditing ? setEditingId(null) : startEdit(tm))}
                        className="pb-icon-btn"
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
                        type="button" disabled={saving}
                        onClick={() => void deleteTimer(tm.id)}
                        className="pb-icon-btn" data-tone="danger" aria-label={`حذف ${tm.name}`}
                        title="حذف تایمر"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </GlassCard>
      <GlassCard className="ob-inspector lg:col-span-5 space-y-4">
        {editingId && timers.some(t=>t.id===editingId)?<>
          <div className="pb-card-head"><h3><Pencil size={18}/>ویرایش تایمر</h3></div>
          <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2.5 text-xs">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="text" maxLength={80}
                          key={editingId} autoFocus aria-label="عنوان تایمر" value={editDraft.name}
                          onChange={(e) =>
                            setEditDraft((p) => ({ ...p, name: e.target.value }))
                          }
                          placeholder="عنوان تایمر"
                          className="glass-input px-3 py-1.5 sm:col-span-2"
                        />
                        <div className="flex items-center gap-1.5">
                          <span className="text-[11px] text-[var(--text-muted)] shrink-0">بازه:</span>
                          <input
                            type="number"
                            min={1}
                            max={1440}
                            aria-label="بازه به دقیقه" value={editDraft.intervalMinutes}
                            onChange={(e) =>
                              setEditDraft((p) => ({
                                ...p,
                                intervalMinutes: Number(e.target.value) || 15,
                              }))
                            }
                            className="glass-input w-full px-3 py-1.5 tabular-nums"
                          />
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span className="text-[11px] text-[var(--text-muted)] shrink-0">حداقل پیام:</span>
                          <input
                            type="number"
                            min={0}
                            max={10000}
                            aria-label="حداقل پیام" value={editDraft.minMessages}
                            onChange={(e) =>
                              setEditDraft((p) => ({
                                ...p,
                                minMessages: Number(e.target.value) || 0,
                              }))
                            }
                            className="glass-input w-full px-3 py-1.5 tabular-nums"
                          />
                        </div>
                      </div>
                      <label className="flex gap-2"><input type="checkbox" checked={editDraft.liveOnly}
                        onChange={e => setEditDraft({...editDraft,liveOnly:e.target.checked})}/>فقط هنگام پخش زنده</label>
                      <textarea maxLength={500}
                        rows={2}
                        aria-label="متن تایمر" value={editDraft.message}
                        onChange={(e) =>
                          setEditDraft((p) => ({ ...p, message: e.target.value }))
                        }
                        className="glass-input w-full px-3 py-1.5"
                      />
                      <div className="flex gap-2">
                        <AmberButton disabled={saving} aria-busy={saving}
                          onClick={() => void handleSaveEdit(editingId)}
                          className="text-xs"
                        >
                          <Check className="w-3.5 h-3.5" />
                          ذخیره‌ی تغییرات تایمر
                        </AmberButton>
                        <GlassButton
                          disabled={saving} onClick={() => setEditingId(null)}
                          className="text-xs"
                        >
                          انصراف
                        </GlassButton>
                      </div>
                    </div>
        </>:<>
        <div className="pb-card-head">
          <h3><Plus className="w-4 h-4" /> افزودن تایمر خودکار چت</h3>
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
              aria-label="مثلاً یادآور دیسکورد" placeholder="مثلاً یادآور دیسکورد"
              className="glass-input w-full px-3.5 py-2.5 text-sm"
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
              aria-label="درود! برای هم‌بازی شدن به سرور دیسکورد ما سر بزنید..." placeholder="درود! برای هم‌بازی شدن به سرور دیسکورد ما سر بزنید..."
              className="glass-input w-full px-3.5 py-2.5 text-xs sm:text-sm"
            />
            <div className="flex flex-wrap gap-1.5 mt-2">
              <button type="button" className="glass-btn px-2.5 py-1 rounded-full text-[11px]"
                onClick={() => setMessage((m) => `${m}${m && !m.endsWith(' ') ? ' ' : ''}{شبکه‌ها}`)}>
                درج {'{شبکه‌ها}'} · هر بار یکی به نوبت
              </button>
              <button type="button" className="glass-btn px-2.5 py-1 rounded-full text-[11px]"
                onClick={() => setMessage((m) => `${m}${m && !m.endsWith(' ') ? ' ' : ''}{حمایت}`)}>
                درج {'{حمایت}'} · دونفا و ریمیت
              </button>
            </div>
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
                className="glass-input w-full px-3 py-2 text-xs tabular-nums"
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
                className="glass-input w-full px-3 py-2 text-xs tabular-nums"
              />
            </div>
          </div>

          <AmberButton type="submit" disabled={saving} aria-busy={saving} className="w-full">
            ایجاد تایمر جدید
          </AmberButton>
        </form>
        </>}
      </GlassCard>

      </div>
      <details className="glass-panel px-4 py-3">
        <summary className="cursor-pointer text-sm font-bold text-[var(--text-primary)]">نشانه‌های {'{شبکه‌ها}'} و {'{حمایت}'} چطور کار می‌کنند؟</summary>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 text-[13px] leading-7">
          <p className="text-[var(--text-secondary)]"><strong className="text-[var(--text-primary)]">«{'{شبکه‌ها}'}»</strong> — هر نوبت فقط <b>یکی</b> از شبکه‌های ثبت‌شده فرستاده می‌شود و نوبت بعد شبکهٔ بعدی می‌آید؛ یعنی لینک‌ها به نوبت می‌چرخند و همه با هم در چت نمی‌ریزند. اگر شبکه‌ای ثبت نشده باشد، آن نوبت پیامی فرستاده نمی‌شود.</p>
          <p className="text-[var(--text-secondary)]"><strong className="text-[var(--text-primary)]">«{'{حمایت}'}»</strong> — لینک‌های ثبت‌شدهٔ <b>دونفا و ریمیت</b> را می‌فرستد؛ هرکدام ثبت نشده باشد حذف می‌شود و اگر هیچ‌کدام نباشد پیامی فرستاده نمی‌شود. متن تایمر را می‌توانید دور این دو نشانه به سلیقهٔ خودتان بنویسید.</p>
        </div>
      </details>
      {/* Suggested 1-click preset timers */}
      <GlassCard className="space-y-3">
        <div className="pb-card-head">
          <h3><Sparkles className="w-4 h-4" /> تایمرهای پیشنهادی آماده</h3>
          <span className="pb-card-sub">فعال‌سازی با یک کلیک؛ پس از افزودن متن و زمان هرکدام قابل ویرایش است</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {SUGGESTED_TIMERS.map((preset) => {
            const exists = timers.some(
              (t) => t.name.trim() === preset.name.trim() || t.message.trim() === preset.message.trim()
            );
            return (
              <div
                key={preset.name}
                className="glass-panel p-3.5 flex flex-col justify-between gap-2.5"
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
                  <p className="text-[11px] text-[var(--text-muted)] leading-5">{preset.hint}</p>
                </div>

                {exists ? (
                  <StatusBadge tone="success">
                    <Check className="w-3.5 h-3.5" />
                    در فهرست تایمرهای شماست
                  </StatusBadge>
                ) : (
                  <GlassButton
                    onClick={() => void handleEnableSuggested(preset)}
                    className="w-full text-xs"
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

    </div>
  );
}
