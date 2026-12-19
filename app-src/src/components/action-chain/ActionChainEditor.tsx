import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Film,
  Image as ImageIcon,
  MessageSquare,
  Mic,
  Copy,
  Play,
  Plus,
  Square,
  Trash2,
  Type,
  Volume2,
  Webhook,
} from 'lucide-react';
import type { ActionStep, ActionStepKind, StageAnimation, StagePosition } from '../../types/patogh';
import { formatFaNumber, reorderActionSteps } from '../../utils/formatters';
import { AmberButton, GlassButton } from '../ui/GlassPrimitives';

const KIND_META: Record<
  ActionStepKind,
  { label: string; hint: string; icon: React.ComponentType<{ className?: string }> }
> = {
  audio: { label: 'پخش صدا', hint: 'صدای کوتاه روی استریم', icon: Volume2 },
  video: { label: 'پخش ویدیو', hint: 'ویدیو روی صحنه', icon: Film },
  image: { label: 'تصویر / گیف', hint: 'عکس یا گیف روی صحنه', icon: ImageIcon },
  text: { label: 'متن روی صحنه', hint: 'نوشتهٔ بزرگ روی پخش', icon: Type },
  tts: { label: 'خوانش صوتی (TTS)', hint: 'متن با صدا خوانده می‌شود', icon: Mic },
  chat: { label: 'پیام در چت', hint: 'ربات در چت می‌نویسد', icon: MessageSquare },
  webhook: { label: 'ارسال وب‌هوک', hint: 'خبر به سرویس بیرونی', icon: Webhook },
};
// Ready mixes: one click appends a sensible combination, then each
// step stays fully editable/reorderable like a hand-built chain.
const PRESETS: Array<{ label: string; kinds: ActionStepKind[] }> = [
  { label: 'متن + صدا', kinds: ['text', 'audio'] },
  { label: 'تصویر + متن', kinds: ['image', 'text'] },
  { label: 'خوانش + پیام چت', kinds: ['tts', 'chat'] },
  { label: 'ویدیو + متن + چت', kinds: ['video', 'text', 'chat'] },
];

const POSITIONS: Array<{ id: StagePosition; label: string; cls: string }> = [
  { id: 'top-right', label: 'بالا راست', cls: 'top-4 right-4' },
  { id: 'top-center', label: 'بالا وسط', cls: 'top-4 left-1/2 -translate-x-1/2' },
  { id: 'top-left', label: 'بالا چپ', cls: 'top-4 left-4' },
  { id: 'center', label: 'مرکز صحنه', cls: 'top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2' },
  { id: 'bottom-right', label: 'پایین راست', cls: 'bottom-4 right-4' },
  { id: 'bottom-center', label: 'پایین وسط', cls: 'bottom-4 left-1/2 -translate-x-1/2' },
  { id: 'bottom-left', label: 'پایین چپ', cls: 'bottom-4 left-4' },
];

const ANIMATIONS: Array<{ id: StageAnimation; label: string }> = [
  { id: 'glass-bloom', label: 'شکوفه‌ی شیشه‌ای' },
  { id: 'fade', label: 'محو نرم' },
  { id: 'slide', label: 'اسلاید ورود' },
  { id: 'pop', label: 'پاپ ناگهانی' },
];

interface ActionChainEditorProps {
  steps: ActionStep[];
  onChange: (next: ActionStep[]) => void;
  sampleVars?: Record<string, string>;
}

export function ActionChainEditor({
  steps,
  onChange,
  sampleVars = {
    '{user}': 'pb_demo_01',
    '{name}': 'بیننده',
    '{amount}': '۲۵۰٬۰۰۰',
    '{message}': 'درود! استریم امشب عالیه',
  },
}: ActionChainEditorProps) {
  const [selectedId, setSelectedId] = useState<string>(steps[0]?.id ?? '');
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [runningStepIndex, setRunningStepIndex] = useState<number | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!steps.some((s) => s.id === selectedId)) {
      setSelectedId(steps[0]?.id ?? '');
    }
  }, [selectedId, steps]);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  const selectedStep = steps.find((s) => s.id === selectedId) ?? steps[0] ?? null;

  const updateStep = (id: string, patch: Partial<ActionStep>) => {
    onChange(steps.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  };

  const makeStep = (kind: ActionStepKind, offset = 0): ActionStep => ({
      id: `st-${Date.now()}-${offset}`,
      kind,
      title: KIND_META[kind].label,
      content:
        kind === 'text' || kind === 'tts'
          ? '{name} عزیز ممنون از حمایتت!'
          : kind === 'chat'
          ? 'عملیات روی صحنه برای {user} اجرا شد!'
          : kind === 'audio' ? 'ding' : '',
      delaySec: 0,
      durationSec: 4,
      position: 'center',
      scalePercent: 100,
      animation: 'glass-bloom',
  });
  const addStep = (kind: ActionStepKind) => {
    const newStep = makeStep(kind);
    onChange([...steps, newStep]);
    setSelectedId(newStep.id);
  };
  const addPreset = (kinds: ActionStepKind[]) => {
    const added = kinds.map((kind, i) => makeStep(kind, i));
    onChange([...steps, ...added]);
    setSelectedId(added[0].id);
  };
  const duplicateStep = (step: ActionStep) => {
    const copy = { ...step, id: `st-${Date.now()}`, title: step.title + ' (کپی)' };
    const at = steps.findIndex((s) => s.id === step.id);
    onChange([...steps.slice(0, at + 1), copy, ...steps.slice(at + 1)]);
    setSelectedId(copy.id);
  };

  const removeStep = (id: string) => {
    onChange(steps.filter((s) => s.id !== id));
  };

  const stopQueueTest = () => {
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setRunningStepIndex(null);
  };

  // Sequential non-overlapping step queue simulation
  const runQueueTest = () => {
    stopQueueTest();
    if (steps.length === 0) return;
    let index = 0;
    const advance = () => {
      if (index >= steps.length) {
        setRunningStepIndex(null);
        return;
      }
      setRunningStepIndex(index);
      const step = steps[index];
      const holdMs = Math.max(900, Math.min(2400, Math.round((step.delaySec + step.durationSec) * 320)));
      index += 1;
      timerRef.current = window.setTimeout(advance, holdMs);
    };
    advance();
  };

  const activePreviewStep =
    runningStepIndex !== null ? steps[runningStepIndex] ?? selectedStep : selectedStep;

  const resolvedPreviewText = activePreviewStep
    ? Object.entries(sampleVars).reduce(
        (acc, [k, v]) => acc.split(k).join(v),
        activePreviewStep.content
      )
    : '';

  const posCls =
    POSITIONS.find((p) => p.id === activePreviewStep?.position)?.cls ?? POSITIONS[3].cls;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* Left: Step Sequence + Inspector */}
      <div className="lg:col-span-6 space-y-4">
        <div className="space-y-2">
          <p className="text-[11px] text-[var(--text-secondary)]">ترکیب آماده را با یک کلیک اضافه کنید، یا اکشن‌ها را یکی‌یکی بچینید؛ ترتیب اجرا از بالا به پایین است و با کشیدن یا فلش‌ها عوض می‌شود.</p>
          <div className="flex flex-wrap items-center gap-1.5">
            {PRESETS.map((preset) => (
              <button key={preset.label} type="button" onClick={() => addPreset(preset.kinds)}
                className="px-2.5 py-1.5 rounded-full text-[11px] font-bold bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[var(--accent-ink)] inline-flex items-center gap-1">
                <Plus className="w-3 h-3" />{preset.label}
              </button>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {(Object.keys(KIND_META) as ActionStepKind[]).map((kind) => {
            const Icon = KIND_META[kind].icon;
            return (
              <button
                key={kind}
                type="button"
                onClick={() => addStep(kind)}
                title={KIND_META[kind].hint}
                className="glass-btn px-2.5 py-1.5 rounded-full text-[11px] font-semibold inline-flex items-center gap-1"
              >
                <Plus className="w-3 h-3 text-[var(--accent-ink)]" />
                <Icon className="w-3 h-3" />
                {KIND_META[kind].label}
              </button>
            );
          })}
        </div>

        {/* Draggable Steps List */}
        <div className="space-y-2">
          {steps.map((step, idx) => {
            const Icon = KIND_META[step.kind].icon;
            const isSelected = step.id === selectedStep?.id;
            const isRunning = runningStepIndex === idx;
            return (
              <div
                key={step.id}
                draggable
                onDragStart={() => setDragIndex(idx)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (dragIndex !== null && dragIndex !== idx) {
                    onChange(reorderActionSteps(steps, dragIndex, idx));
                  }
                  setDragIndex(null);
                }}
                onClick={() => setSelectedId(step.id)}
                className={`cursor-pointer rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-2 transition-colors border ${
                  isRunning
                    ? 'bg-[#F5B544]/20 border-[#FFC966]'
                    : isSelected
                    ? 'bg-[var(--accent-soft)] border-[var(--accent-border)]'
                    : 'glass-panel border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-6 h-6 rounded-lg bg-[var(--bg-elevated)] text-[var(--accent-ink)] text-xs font-bold flex items-center justify-center shrink-0">
                    {formatFaNumber(idx + 1)}
                  </span>
                  <Icon className="w-4 h-4 text-[var(--accent-ink)] shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[var(--text-primary)] truncate">
                      {step.title}
                    </div>
                    <div className="text-[10px] text-[var(--text-muted)] truncate">
                      {KIND_META[step.kind].label} · تاخیر {formatFaNumber(step.delaySec)}ث · مدت{' '}
                      {formatFaNumber(step.durationSec)}ث
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onChange(reorderActionSteps(steps, idx, idx - 1));
                    }}
                    disabled={idx === 0}
                    className="p-1 rounded-lg hover:bg-[var(--bg-elevated)] disabled:opacity-30"
                    title="انتقال به بالا"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onChange(reorderActionSteps(steps, idx, idx + 1));
                    }}
                    disabled={idx === steps.length - 1}
                    className="p-1 rounded-lg hover:bg-[var(--bg-elevated)] disabled:opacity-30"
                    title="انتقال به پایین"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      duplicateStep(step);
                    }}
                    className="p-1 rounded-lg hover:bg-[var(--bg-elevated)]"
                    title="تکثیر مرحله"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      removeStep(step.id);
                    }}
                    className="p-1 rounded-lg hover:bg-[var(--danger-soft)] text-[var(--text-muted)] hover:text-[var(--danger)]"
                    title="حذف مرحله"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Selected Step Inspector */}
        {selectedStep && (
          <div className="glass-panel rounded-2xl p-4 space-y-3 text-xs">
            <div className="font-bold text-[var(--text-primary)]">
              تنظیمات مرحله‌ی انتخاب‌شده ({KIND_META[selectedStep.kind].label})
              <label className="mx-3"><input type="checkbox" checked={selectedStep.enabled !== false} onChange={e => updateStep(selectedStep.id,{ enabled:e.target.checked })}/> فعال</label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] text-[var(--text-muted)] mb-1">عنوان</label>
                <input
                  type="text"
                  maxLength={120} value={selectedStep.title}
                  onChange={(e) => updateStep(selectedStep.id, { title: e.target.value })}
                  className="glass-input w-full rounded-xl px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[var(--text-muted)] mb-1">
                  محتوا / آدرس فایل یا متن
                  {selectedStep.kind === 'audio' && ' · ding / pop / coin / fanfare / alert / chime یا HTTPS'}
                </label>
                <input
                  type="text"
                  value={selectedStep.content}
                  onChange={(e) => updateStep(selectedStep.id, { content: e.target.value })}
                  className="glass-input w-full rounded-xl px-3 py-2 text-xs"
                />
              </div>

              <div>
                <label className="block text-[11px] text-[var(--text-muted)] mb-1">
                  موقعیت روی صحنه
                </label>
                <select
                  value={selectedStep.position}
                  onChange={(e) =>
                    updateStep(selectedStep.id, { position: e.target.value as StagePosition })
                  }
                  className="glass-input w-full rounded-xl px-3 py-2 text-xs"
                >
                  {POSITIONS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] text-[var(--text-muted)] mb-1">
                  انیمیشن ورود
                </label>
                <select
                  value={selectedStep.animation}
                  onChange={(e) =>
                    updateStep(selectedStep.id, { animation: e.target.value as StageAnimation })
                  }
                  className="glass-input w-full rounded-xl px-3 py-2 text-xs"
                >
                  {ANIMATIONS.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] text-[var(--text-muted)] mb-1">
                  تاخیر شروع (ثانیه): {formatFaNumber(selectedStep.delaySec)}
                </label>
                <input
                  type="range"
                  min={0}
                  max={5}
                  step={0.5}
                  value={selectedStep.delaySec}
                  onChange={(e) =>
                    updateStep(selectedStep.id, { delaySec: Number(e.target.value) })
                  }
                  className="w-full accent-[#F5B544]"
                />
              </div>

              <div>
                <label className="block text-[11px] text-[var(--text-muted)] mb-1">
                  مدت نمایش (ثانیه): {formatFaNumber(selectedStep.durationSec)}
                </label>
                <input
                  type="range"
                  min={1}
                  max={15}
                  step={1}
                  value={selectedStep.durationSec}
                  onChange={(e) =>
                    updateStep(selectedStep.id, { durationSec: Number(e.target.value) })
                  }
                  className="w-full accent-[#F5B544]"
                />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Right: Live 16:9 Stage Preview & Queue Tester */}
      <div className="lg:col-span-6 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="text-xs font-bold text-[var(--text-primary)]">
            پیش‌نمایش صحنه‌ی زنده (صف اجرای بدون تداخل)
          </div>
          {runningStepIndex !== null ? (
            <GlassButton onClick={stopQueueTest} className="min-h-[34px] px-3 py-1 text-xs">
              <Square className="w-3.5 h-3.5" />
              توقف تست
            </GlassButton>
          ) : (
            <AmberButton onClick={runQueueTest} className="min-h-[34px] px-3.5 py-1 text-xs">
              <Play className="w-3.5 h-3.5" />
              تست نوبتی کل زنجیره
            </AmberButton>
          )}
        </div>

        <div
          className="relative aspect-video rounded-[22px] overflow-hidden border border-[var(--border-strong)]"
          style={{
            background:
              'radial-gradient(circle at 25% 25%, rgba(245,181,68,0.16), transparent 48%), radial-gradient(circle at 80% 80%, rgba(139,124,246,0.18), transparent 50%), #100D18',
          }}
        >
          <div className="absolute top-3 left-3 text-[10px] text-white/45 font-mono" dir="ltr">
            1920 × 1080 OBS STAGE
          </div>

          {activePreviewStep ? (
            <div
              className={`absolute ${posCls} max-w-[82%] glass-card px-4 py-3 text-xs text-[#F4F1EA] border-[#F5B544]/50 transition-all`}
              style={{
                transform: `${
                  activePreviewStep.position === 'center'
                    ? 'translate(-50%, -50%) '
                    : activePreviewStep.position.includes('center')
                    ? 'translateX(-50%) '
                    : ''
                }scale(${activePreviewStep.scalePercent / 100})`,
              }}
            >
              <div className="flex items-center gap-2 text-[11px] text-[#FFC966] font-bold mb-1">
                {React.createElement(KIND_META[activePreviewStep.kind].icon, {
                  className: 'w-3.5 h-3.5',
                })}
                <span>{activePreviewStep.title}</span>
                {runningStepIndex !== null && (
                  <span className="px-1.5 py-0.5 rounded bg-[#F5B544] text-[#1A1206] text-[10px]">
                    در حال اجرا
                  </span>
                )}
              </div>
              <div className="text-xs leading-6">{resolvedPreviewText}</div>
            </div>
          ) : (
            <div className="h-full flex items-center justify-center text-xs text-white/50">
              یک مرحله به زنجیره اضافه کنید تا پیش‌نمایش نمایش داده شود.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
