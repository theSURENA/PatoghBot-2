import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Film,
  Image as ImageIcon,
  MessageSquare,
  Mic,
  Copy,
  Plus,
  Trash2,
  Type,
  Volume2,
  Webhook,
} from 'lucide-react';
import type { ActionStep, ActionStepKind, StageAnimation, StagePosition } from '../../types/patogh';
import { formatFaNumber, reorderActionSteps } from '../../utils/formatters';
import { usePatogh } from '../../context/PatoghContext';
import { RedeemMediaInput, mediaKind } from './RedeemMediaInput';
import { RedeemPreview } from './RedeemPreview';
import { MediaDuration } from './MediaDuration';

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
  { label: 'صدای اختصاصی', kinds: ['audio'] },
  { label: 'گیف + صدا', kinds: ['image', 'audio'] },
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
  { id: 'glass-bloom', label: 'شکوفه (سازگار با نسخه قبل)' },
  { id: 'fade', label: 'محو نرم' },
  { id: 'slide', label: 'اسلاید ورود' },
  { id: 'pop', label: 'پاپ ناگهانی' },
  { id: 'bounce', label: 'جهش' },
  { id: 'none', label: 'بدون انیمیشن' },
];

interface ActionChainEditorProps {
  steps: ActionStep[];
  onChange: (next: ActionStep[]) => void;
  sampleVars?: Record<string, string>;
  onUploadBusy?: (busy:boolean)=>void;
  donationAmount?:number;
  onDesign?:()=>void;
}

export function ActionChainEditor({
  steps,
  onChange,
  onUploadBusy,
  donationAmount,onDesign,
  sampleVars = {
    '{user}': 'pb_demo_01',
    '{name}': 'بیننده',
    '{amount}': '۲۵۰٬۰۰۰',
    '{message}': 'درود! استریم امشب عالیه',
    '{reward}': 'پاداش نمونه', '{input}':'درخواست نمونه', '{cost}':'۱۰۰۰',
  },
}: ActionChainEditorProps) {
  const [selectedId, setSelectedId] = useState<string>(steps[0]?.id ?? '');
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const {session} = usePatogh();
  const [runningId,setRunningId] = useState<string|null>(null);
  const [uploading,setUploading] = useState(false);
  const stepsRef=useRef(steps);stepsRef.current=steps;
  const [durationPending,setDurationPending]=useState(false);
  useEffect(()=>{onUploadBusy?.(uploading||durationPending)},[uploading,durationPending,onUploadBusy]);
  function uploadBusy(busy:boolean){setUploading(busy)}

  useEffect(() => {
    if (!steps.some((s) => s.id === selectedId)) {
      setSelectedId(steps[0]?.id ?? '');
    }
  }, [selectedId, steps]);

  const selectedStep = steps.find((s) => s.id === selectedId) ?? steps[0] ?? null;

  const updateStep = (id: string, patch: Partial<ActionStep>) => {
    onChange(stepsRef.current.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  };

  const makeStep = (kind: ActionStepKind): ActionStep => ({
      id: 'st-' + crypto.randomUUID().slice(0,32),
      kind,
      title: KIND_META[kind].label,
      content:
        kind === 'text' || kind === 'tts'
          ? '{name} عزیز ممنون از حمایتت!'
          : kind === 'chat'
          ? 'عملیات روی صحنه برای {user} اجرا شد!'
          : kind === 'audio' ? 'ding' : '',
      delaySec: 0,
      durationSec: kind==='audio' && donationAmount===undefined ? .5 : 4,
      ...(donationAmount===undefined&&['audio','video'].includes(kind)?{durationMode:'auto' as const}:{}),
      position: 'center',
      scalePercent: 100,
      animation: 'pop', animationOut:'fade', volume:.9, size:'md',
      ...(['text','tts'].includes(kind)?{style:{font_size:64}}:{}),
  });
  const addStep = (kind: ActionStepKind) => {
    if(steps.length>=12||uploading)return;
    const newStep = makeStep(kind);
    onChange([...steps, newStep]);
    setSelectedId(newStep.id);
  };
  const addPreset = (kinds: ActionStepKind[]) => {
    if(steps.length+kinds.length>12||uploading)return;
    const added = kinds.map(kind => makeStep(kind));
    onChange([...steps, ...added]);
    setSelectedId(added[0].id);
  };
  const duplicateStep = (step: ActionStep) => {
    if(steps.length>=12||uploading)return;
    const copy = { ...step, id: 'st-' + crypto.randomUUID().slice(0,32), title: step.title + ' (کپی)' };
    const at = steps.findIndex((s) => s.id === step.id);
    onChange([...steps.slice(0, at + 1), copy, ...steps.slice(at + 1)]);
    setSelectedId(copy.id);
  };

  const removeStep = (id: string) => {
    onChange(steps.filter((s) => s.id !== id));
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* Left: Step Sequence + Inspector */}
      <div className="lg:col-span-6 space-y-4 min-w-0">
        <div className="space-y-2">
          <p className="text-[11px] text-[var(--text-secondary)]">ترکیب آماده را با یک کلیک اضافه کنید، یا اکشن‌ها را یکی‌یکی بچینید؛ ترتیب اجرا از بالا به پایین است و با کشیدن یا فلش‌ها عوض می‌شود.</p>
          <div className="flex flex-wrap items-center gap-1.5">
            {PRESETS.map((preset) => (
              <button key={preset.label} type="button" disabled={uploading||steps.length+preset.kinds.length>12} onClick={() => addPreset(preset.kinds)}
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
                disabled={uploading||steps.length>=12} onClick={() => addStep(kind)}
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
            const isRunning = runningId === step.id;
            return (
              <div
                key={step.id}
                draggable={!uploading}
                onDragStart={() => setDragIndex(idx)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (dragIndex !== null && dragIndex !== idx) {
                    onChange(reorderActionSteps(steps, dragIndex, idx));
                  }
                  setDragIndex(null);
                }}
                onClick={() => {if(!uploading)setSelectedId(step.id)}}
                tabIndex={0} role="group" aria-label={step.title} onKeyDown={e=>{if(e.target===e.currentTarget&&(e.key==='Enter'||e.key===' ')){e.preventDefault();if(!uploading)setSelectedId(step.id)}}}
                className={`cursor-pointer rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-2 transition-colors border ${
                  isRunning
                    ? 'bg-[#2A5C42]/20 border-[#F3EBD6]'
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
                      {step.enabled===false?'(غیرفعال) ':''}{step.title}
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
                    disabled={uploading||idx === 0}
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
                    disabled={uploading||idx === steps.length - 1}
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
                    disabled={uploading||steps.length>=12} title="تکثیر مرحله"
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
                    disabled={uploading} title="حذف مرحله"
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
              {mediaKind(selectedStep) ? <RedeemMediaInput key={'source-'+selectedStep.id} step={selectedStep} demo={session.isDemo} autoDuration={donationAmount===undefined} onPatch={patch=>updateStep(selectedStep.id,patch)} onBusy={uploadBusy}/> : <div className="sm:col-span-2">
                <label className="block text-[11px] text-[var(--text-muted)] mb-1">{selectedStep.kind==='webhook'?'آدرس HTTPS وب‌هوک':'متن اکشن'}
                <input type="text" maxLength={selectedStep.kind==='webhook'?600:300} value={selectedStep.content} dir={selectedStep.kind==='webhook'?'ltr':undefined}
                  onChange={e=>updateStep(selectedStep.id,{content:e.target.value})} className="glass-input w-full rounded-xl px-3 py-2 text-xs"/></label>
                {selectedStep.kind!=='webhook'&&<div className="flex flex-wrap gap-1 mt-2">{['{user}','{reward}','{input}','{cost}','{name}','{amount}','{message}'].map(v=><button type="button" className="glass-btn px-2 py-1 text-[10px]" key={v} onClick={()=>updateStep(selectedStep.id,{content:(selectedStep.content+' '+v).trim().slice(0,300)})}>{v}</button>)}</div>}
              </div>}
              {['audio','video','tts'].includes(selectedStep.kind)&&<label className="sm:col-span-2">بلندی صدا: {formatFaNumber(Math.round((selectedStep.volume??.9)*100))}٪
                <input type="range" min={0} max={100} step={5} value={Math.round((selectedStep.volume??.9)*100)} onChange={e=>updateStep(selectedStep.id,{volume:Number(e.target.value)/100})} className="w-full accent-[var(--accent-ink)]"/></label>}
              {(['video','image'].includes(selectedStep.kind)||selectedStep.style?.alert)&&<label>اندازه روی صحنه<select className="glass-input w-full p-2" value={selectedStep.size??'md'} onChange={e=>updateStep(selectedStep.id,{size:e.target.value as ActionStep['size'],mediaLayout:null})}>{[['sm','کوچک'],['md','متوسط'],['lg','بزرگ'],['full','تمام‌صفحه']].map(([v,n])=><option key={v} value={v}>{n}</option>)}</select></label>}
              {selectedStep.style?.alert && donationAmount!==undefined&&<div className="sm:col-span-2 glass-panel p-3"><p>این اکشن با تم حمایت اجرا می‌شود. رنگ، قلم، گیف و صدای هم‌زمان در طراحی سریع تنظیم می‌شوند.</p><button className="glass-btn mt-2 p-2" type="button" onClick={onDesign}>ویرایش طرح حمایت</button><button className="glass-btn mt-2 mx-2 p-2" type="button" onClick={()=>updateStep(selectedStep.id,{style:{...selectedStep.style,alert:undefined},original:{...selectedStep.original,style:undefined}})}>بازگشت به متن ساده</button></div>}
              {['text','tts'].includes(selectedStep.kind)&&!selectedStep.style?.alert&&<div className="sm:col-span-2 grid grid-cols-2 gap-3 glass-panel p-3">
                <label>اندازه نوشته<input type="range" min={14} max={120} value={selectedStep.style?.font_size??40} onChange={e=>updateStep(selectedStep.id,{style:{...selectedStep.style,font_size:Number(e.target.value)}})} className="w-full accent-[var(--accent-ink)]"/><span>{formatFaNumber(selectedStep.style?.font_size??40)} px</span></label>
                <label>قلم<select className="glass-input w-full p-2" value={selectedStep.style?.font||'Vazirmatn'} onChange={e=>updateStep(selectedStep.id,{style:{...selectedStep.style,font:e.target.value}})}>{[['Vazirmatn','وزیرمتن'],['Dastkhat','دست‌خط'],['Anton','آنتون'],['Tahoma','تاهوما']].map(([v,n])=><option key={v} value={v}>{n}</option>)}</select></label>
                <label>وزن<select className="glass-input w-full p-2" value={selectedStep.style?.weight||900} onChange={e=>updateStep(selectedStep.id,{style:{...selectedStep.style,weight:Number(e.target.value)}})}>{[400,700,900].map(v=><option key={v} value={v}>{v}</option>)}</select></label>
                <label>فاصله خطوط<input type="range" min={1} max={2.5} step={.1} value={selectedStep.style?.line_height||1.5} onChange={e=>updateStep(selectedStep.id,{style:{...selectedStep.style,line_height:Number(e.target.value)}})} className="w-full accent-[var(--accent-ink)]"/></label>
                <label>تراز<select className="glass-input w-full p-2" value={selectedStep.style?.align||'center'} onChange={e=>updateStep(selectedStep.id,{style:{...selectedStep.style,align:e.target.value}})}>{[['start','راست'],['center','مرکز'],['end','چپ']].map(([v,n])=><option key={v} value={v}>{n}</option>)}</select></label>
                <label><input type="checkbox" checked={selectedStep.style?.transparent===true} onChange={e=>updateStep(selectedStep.id,{style:{...selectedStep.style,transparent:e.target.checked}})}/> پس‌زمینه شفاف</label>
                <label>ضخامت حاشیه<input type="range" min={0} max={12} value={selectedStep.style?.outline_width??3} onChange={e=>updateStep(selectedStep.id,{style:{...selectedStep.style,outline_width:Number(e.target.value)}})} className="w-full accent-[var(--accent-ink)]"/></label>
                {([['color','رنگ نوشته','#FFFFFF'],['outline_color','رنگ حاشیه','#0B0D10'],['bg','پس‌زمینه نوشته','#0B0D10']] as const).map(([field,label,dflt])=><label key={field} className="flex items-center justify-between gap-2">{label}<input type="color" value={selectedStep.style?.[field]??dflt} onChange={e=>updateStep(selectedStep.id,{style:{...selectedStep.style,[field]:e.target.value}})}/></label>)}
              </div>}
              {['text','tts','video','image'].includes(selectedStep.kind)&&<>
              <div>
                <label className="block text-[11px] text-[var(--text-muted)] mb-1">
                  موقعیت روی صحنه
                </label>
                <select
                  value={selectedStep.position}
                  onChange={(e) =>
                    updateStep(selectedStep.id, { position: e.target.value as StagePosition, mediaLayout:null })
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

              <label>انیمیشن خروج<select className="glass-input w-full rounded-xl p-2" value={selectedStep.animationOut??'fade'} onChange={e=>updateStep(selectedStep.id,{animationOut:e.target.value as ActionStep['animationOut']})}>{ANIMATIONS.filter(a=>a.id!=='glass-bloom').map(a=><option key={a.id} value={a.id}>{a.label}</option>)}</select></label>
              </>}
              <div>
                <label className="block text-[11px] text-[var(--text-muted)] mb-1">
                  تاخیر شروع (ثانیه): {formatFaNumber(selectedStep.delaySec)}
                </label>
                <input
                  type="range"
                  min={0}
                  max={30}
                  step={0.5}
                  value={selectedStep.delaySec}
                  onChange={(e) =>
                    updateStep(selectedStep.id, { delaySec: Number(e.target.value) })
                  }
                  className="w-full accent-[var(--accent-ink)]"
                />
              </div>

              {donationAmount===undefined&&['audio','video'].includes(selectedStep.kind)?<MediaDuration key={'duration-'+selectedStep.id} step={selectedStep} onPatch={patch=>updateStep(selectedStep.id,patch)} onPending={setDurationPending}/>:<div>
                <label className="block text-[11px] text-[var(--text-muted)] mb-1">
                  مدت نمایش (ثانیه): {formatFaNumber(selectedStep.durationSec)}
                </label>
                <input
                  type="range"
                  min={0.5}
                  max={60}
                  step={0.5}
                  value={selectedStep.durationSec}
                  onChange={(e) =>
                    updateStep(selectedStep.id, { durationSec: Number(e.target.value) })
                  }
                  className="w-full accent-[var(--accent-ink)]"
                />
              </div>}
            </div>
          </div>
        )}
      </div>

      <div className="lg:col-span-6 space-y-3 min-w-0 lg:sticky lg:top-3">
        <RedeemPreview steps={steps} selectedStep={selectedStep} sampleVars={sampleVars} donationAmount={donationAmount} onRunning={setRunningId} pending={uploading||durationPending} onLayout={donationAmount===undefined&&selectedStep?layout=>updateStep(selectedStep.id,{mediaLayout:layout}):undefined}/>
        <div className="glass-panel p-3 text-xs flex items-center justify-between"><span>اکشن‌های فعال</span><strong>{formatFaNumber(steps.filter(s=>s.enabled!==false).length)} / {formatFaNumber(12)}</strong></div>
      </div>
    </div>
  );
}
