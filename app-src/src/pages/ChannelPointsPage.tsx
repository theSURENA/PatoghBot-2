import { RedeemSource } from '../components/RedeemSource';
import React, { useEffect, useRef, useState } from 'react';
import { Check, CopyPlus, Flame, Lock, Mic, Music2, Pencil, Plus, Sparkles, Trash2, X, Zap, Search, Volume2, Layers, CircleCheck, MessageSquare, Settings2 } from 'lucide-react';
import { usePatogh } from '../context/PatoghContext';
import type { ChannelPointReward } from '../types/patogh';
import { formatFaNumber } from '../utils/formatters';
import { ActionChainEditor } from '../components/action-chain/ActionChainEditor';
import { AmberButton, GlassButton, GlassCard, StatusBadge, SegmentedTabs } from '../components/ui/GlassPrimitives';
import { SurfaceState } from '../components/ui/SurfaceState';
import { SwitchToggle } from '../components/ui/SwitchToggle';
import { ChannelPointRequests } from '../components/ChannelPointRequests';
import { initialRewardChain, REWARD_PRESETS, type RewardPreset, type RewardCategory, manualBadgeKind } from '../utils/channelRewardPresets';
import { KickRewardColorPicker } from '../components/KickRewardColorPicker';
import { KICK_REWARD_DEFAULT_COLOR, normalizeKickRewardColor } from '../utils/kickRewardColor';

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
  return <div className="pb-segmented max-w-full flex-wrap" role="radiogroup" aria-label="نشان کارت در پاتوق">
    {(Object.keys(REWARD_ICONS) as Array<ChannelPointReward['iconKey']>).map((key) => {
      const Icon = REWARD_ICONS[key];
      const active = value === key;
      return <button key={key} type="button" role="radio" aria-checked={active} data-active={active} disabled={disabled}
        title={ICON_LABELS[key]} aria-label={ICON_LABELS[key]} onClick={() => onChange(key)} className="disabled:opacity-40 !px-2.5 min-h-9">
        <Icon className="w-4 h-4" aria-hidden="true" />
      </button>;
    })}
  </div>;
}

export function ChannelPointsPage() {
  const {
    rewardError, rewardLoading, retryRewards, session, channelRewards,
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
  const [requiresInput, setRequiresInput] = useState(false);
  const [preset, setPreset] = useState<RewardPreset|null>(null);
  const [presetCategory, setPresetCategory] = useState<RewardCategory | 'all'>('all');
  const badgeDraft = manualBadgeKind(title, desc);
  const [editorTab, setEditorTab] = useState<'details'|'chain'>('details');
  const editorScroll = useRef<HTMLDivElement>(null);
  const [backgroundColor, setBackgroundColor] = useState(KICK_REWARD_DEFAULT_COLOR);
  const [editing, setEditing] = useState(false);
  const [savingDetails, setSavingDetails] = useState(false);

  const selectedReward =
    channelRewards.find((r) => r.id === selectedId) ?? channelRewards[0] ?? null;

  const [editTitle, setEditTitle] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editRequiresInput, setEditRequiresInput] = useState(false);
  const [editSkipQueue, setEditSkipQueue] = useState(false);
  const editBadge = manualBadgeKind(editTitle, editDesc);
  const [editCost, setEditCost] = useState(1000);
  const [editCooldown, setEditCooldown] = useState(60);
  const [editBackgroundColor, setEditBackgroundColor] = useState('');
  const [editIconKey, setEditIconKey] = useState<ChannelPointReward['iconKey']>('flame');

  const selectedIdRef = selectedReward?.id;
  useEffect(() => {
    if (!selectedReward) return;
    setEditTitle(selectedReward.title);
    setEditDesc(selectedReward.description);
    setEditRequiresInput(selectedReward.requiresInput === true);
    setEditSkipQueue(selectedReward.skipRequestQueue === true);
    setEditCost(selectedReward.cost);
    setEditCooldown(selectedReward.cooldownSec);
    setEditIconKey(selectedReward.iconKey);
    setEditBackgroundColor(normalizeKickRewardColor(selectedReward.backgroundColor) ?? '');
    // Reset on selection/open, not every context refresh; the draft must
    // not disappear mid-typing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedIdRef, editing]);

  const [query,setQuery]=useState('');
  const [filter,setFilter]=useState<'all'|'enabled'|'disabled'|'locked'>('all');
  const filtered=channelRewards.filter(r=>(r.title+' '+r.description).toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()) && (filter==='all'||filter==='enabled'&&r.enabled||filter==='disabled'&&!r.enabled||filter==='locked'&&r.canManage===false));
  const [uploading,setUploading]=useState(false);
  const [chainOptions,setChainOptions]=useState<Record<string,{trigger:'arrival'|'accept';gap_ms:number}>>({});
  const options=selectedReward ? chainOptions[selectedReward.id] ?? {trigger:selectedReward.actionTrigger??'arrival',gap_ms:selectedReward.actionGapMs??800} : {trigger:'arrival' as const,gap_ms:800};
  const [creating, setCreating] = useState(false);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (!editing) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !uploading && !savingDetails && !saving) setEditing(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [editing,uploading,savingDetails,saving]);
  const openEditor = (id: string) => { setSelectedId(id); setEditorTab('details'); setEditing(true); };
  const fillPreset = (p: RewardPreset) => {
    setPreset(p);setTitle(p.title);setDesc(p.description);setCost(p.cost);setIconKey(p.iconKey);setBackgroundColor(p.backgroundColor);setRequiresInput(p.requiresInput);
  };
  const [drafts, setDrafts] = useState<Record<string,ChannelPointReward['steps']>>({});
  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const color = normalizeKickRewardColor(backgroundColor);
    if (!title.trim() || !color || isModerator) return;
    if (creating) return;
    setCreating(true);
    const id = await addChannelReward({
      title: title.trim(),
      iconKey,
      backgroundColor: color,
      cost,
      cooldownSec: Math.max(5, cooldownSec),
      enabled: true,
      description: desc.trim() || 'پاداش اختصاصی چنل‌پوینت پاتوق',
      requiresInput, skipRequestQueue: false,
      ...initialRewardChain(title, requiresInput, preset?.template, undefined, !!badgeDraft),
    });
    setCreating(false);
    if (!id) return;
    openEditor(id);
    setPreset(null);setRequiresInput(false);
    setTitle('');
    setDesc('');
    setBackgroundColor(KICK_REWARD_DEFAULT_COLOR);
  };

  const handleSaveSelectedDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedReward || !editTitle.trim() || isModerator || selectedReward.canManage === false || savingDetails) return;
    const color = normalizeKickRewardColor(editBackgroundColor);
    if (!color && (editBackgroundColor.trim() || normalizeKickRewardColor(selectedReward.backgroundColor))) return;
    const colorChanged = !!color && color !== normalizeKickRewardColor(selectedReward.backgroundColor);
    setSavingDetails(true);
    await updateChannelReward(selectedReward.id, {
      title: editTitle.trim(),
      description: editDesc.trim(),
      cost: Math.max(1, editCost),
      cooldownSec: Math.max(5, editCooldown),
      iconKey: editIconKey,
      ...(editRequiresInput !== (selectedReward.requiresInput === true) ? {requiresInput:editRequiresInput} : {}),
      ...((editBadge ? false : editSkipQueue) !== (selectedReward.skipRequestQueue === true) ? {skipRequestQueue:editBadge ? false : editSkipQueue} : {}),
      ...(colorChanged ? {backgroundColor: color} : {}),
    });
    setSavingDetails(false);
  };

  const [cloning, setCloning] = useState(false);
  const handleCloneExternal = async () => {
    if (!selectedReward || cloning || isModerator) return;
    if (selectedReward.migratedToId) {
      openEditor(selectedReward.migratedToId);
      return;
    }
    const unknown = selectedReward.canManage !== false;
    if (!confirm(unknown
      ? 'هنوز معلوم نیست Kick اجازه‌ی ویرایش این جایزه را به پاتوق می‌دهد یا نه. یک نسخه‌ی تازه با همان مشخصات و اکشن‌ها در پاتوق ساخته شود؟ نسخه‌ی قدیمی تا وقتی در داشبورد Kick خاموش یا حذفش نکنید، کنار نسخه‌ی تازه می‌ماند.'
      : 'یک نسخه‌ی تازه از همین جایزه در پاتوق ساخته شود؟ نسخه‌ی قدیمی تا وقتی در داشبورد Kick خاموش یا حذفش نکنید، کنار نسخه‌ی تازه می‌ماند.')) return;
    setCloning(true);
    const id = await migrateChannelReward(selectedReward.id, unknown);
    setCloning(false);
    if (id) openEditor(id);
  };

  return (
    <div className="space-y-4 channel-points-page">

      {!session.isDemo && rewardError && <SurfaceState kind="error" title={rewardError} onAction={retryRewards} />}
      <div className="space-y-2">
        <GlassCard className="space-y-4">
          <div className="flex flex-wrap justify-between items-center gap-3"><div className="space-y-1"><h2 className="text-xl font-bold">ایستگاه پاداش‌های استریم</h2><p className="pb-intro">صدا، تصویر، ویدیو و پیام را برای هر پاداش تنظیم و بدون مصرف امتیاز آزمایش کنید.</p></div><StatusBadge tone="accent">چنل‌پوینت</StatusBadge></div>
          <div className="grid grid-cols-3 gap-2 sm:gap-3">
            {[[Layers,'همه پاداش‌ها',channelRewards.length],[CircleCheck,'فعال',channelRewards.filter(r=>r.enabled).length],[Volume2,'دارای اکشن',channelRewards.filter(r=>r.steps.some(s=>s.enabled!==false)).length]].map(([Icon,label,count])=>{const Glyph=Icon as typeof Layers;return <div key={String(label)} className="glass-panel p-3 min-w-0"><Glyph className="w-4 h-4 text-[var(--accent-ink)]"/><strong className="block text-2xl tabular-nums mt-1">{rewardLoading?'—':formatFaNumber(Number(count))}</strong><span className="text-xs text-[var(--text-secondary)]">{String(label)}</span></div>})}
          </div>
        </GlassCard>
        <RedeemSource reward={rewardLoading?undefined:selectedReward?.id}/>
        <ChannelPointRequests key={session.channel+":"+session.role} demo={session.isDemo} isModerator={isModerator} rewards={channelRewards}/>
        <details className="glass-panel px-4 py-3 text-sm leading-7 text-[var(--text-secondary)]">
          <summary className="cursor-pointer font-bold text-[var(--text-primary)]">نشان کارت و جایزه‌های قفل‌شده یعنی چه؟</summary>
          <p className="pt-2">نشان روی هر ردیف (ستاره‌های درخشان، آتش، موسیقی، میکروفون، رعد) فقط برای پیدا کردن سریع پاداش در پاتوق است و روی هزینه یا پخش اثری ندارد. جایزه‌هایی که Kick اجازه‌ی تغییر مشخصاتشان را به پاتوق نمی‌دهد برچسب «قفل‌شده از طرف Kick» دارند؛ زنجیره‌ی اکشنشان اینجا قابل ویرایش است و می‌توانید نسخه‌ی پاتوقی‌شان را بسازید.</p>
          <div className="flex flex-wrap gap-3 pt-2 text-[11px]">
            {(Object.keys(REWARD_ICONS) as Array<ChannelPointReward['iconKey']>).map((key) => {
              const Icon = REWARD_ICONS[key];
              return <span key={key} className="inline-flex items-center gap-1"><Icon className="w-3.5 h-3.5 text-[var(--accent-ink)]" />{ICON_LABELS[key]}</span>;
            })}
          </div>
        </details>
      </div>
      {rewardLoading ? <SurfaceState kind="loading" title="در حال دریافت پاداش‌های چنل‌پوینت از Kick…"/> : <>
      {/* Top Rewards Selector + Quick Add */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-start">
        <GlassCard className="lg:col-span-4 space-y-3" padding="p-3 sm:p-4">
          <div className="pb-card-head">
            <h2><Plus className="w-4 h-4" />ساخت پاداش چنل‌پوینت</h2>
          </div>
          {!isModerator&&<div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2"><strong className="text-xs">پیشنهادهای آماده</strong><span className="text-[11px] text-[var(--text-muted)]">قابل ویرایش پیش از ساخت</span></div>
            <div className="pb-segmented flex-wrap" role="group" aria-label="دسته پیشنهادهای پاداش">
              {([['all','همه'],['interaction','تعامل'],['show','نمایش'],['loyalty','وفاداری']] as const).map(([key,label])=><button key={key} type="button" data-active={presetCategory===key} aria-pressed={presetCategory===key} onClick={()=>setPresetCategory(key)} className="!px-2 !py-1 text-[11px]">{label}</button>)}
            </div>
            <div className="grid grid-cols-2 gap-1.5 max-h-56 overflow-y-auto pr-0.5">
              {REWARD_PRESETS.filter(p=>presetCategory==='all'||p.category===presetCategory).map(p=>{const Icon=REWARD_ICONS[p.iconKey];return <button key={p.title} type="button" disabled={creating}
                className="glass-panel border border-[var(--border-subtle)] rounded-xl p-2 text-start text-xs flex items-center gap-1.5 min-w-0"
                title={p.description} aria-label={'پر کردن فرم با پیشنهاد '+p.title} onClick={()=>fillPreset(p)}>
                <Icon className="w-3.5 h-3.5 shrink-0 text-[var(--accent-ink)]" aria-hidden="true"/><span className="min-w-0">{p.title}{p.manualBadge&&<small className="block text-[10px] text-[var(--text-muted)]">اعطای دستی</small>}</span>
              </button>})}
            </div>
          </div>}
          <form onSubmit={handleCreate} className="space-y-2.5 text-xs">
            <label className="block text-[var(--text-secondary)]">نام پاداش<input
              type="text"
              maxLength={50}
              disabled={isModerator}
              value={title}
              onChange={(e) => {setTitle(e.target.value);setPreset(null);}}
              aria-label="نام پاداش (مثلاً تغییر نور استریم)" placeholder="نام پاداش (مثلاً تغییر نور استریم)"
              className="glass-input w-full min-h-[38px] px-3.5 py-2 text-xs sm:text-sm"
            /></label>
            <label className="block text-[var(--text-secondary)]">توضیح برای بیننده<input
              type="text"
              maxLength={200}
              disabled={isModerator}
              value={desc}
              onChange={(e) => setDesc(e.target.value)}
              aria-label="توضیح کوتاه برای بیننده" placeholder="توضیح کوتاه برای بیننده"
              className="glass-input w-full min-h-[38px] px-3.5 py-2"
            /></label>
            <div className="grid grid-cols-2 gap-2">
              <label className="col-span-2 block text-[var(--text-secondary)]">هزینهٔ پاداش<input
                type="number"
                disabled={isModerator} min={1}
                value={cost}
                onChange={(e) => setCost(Number(e.target.value) || 500)}
                aria-label="هزینه" placeholder="هزینه"
                className="glass-input w-full min-h-[38px] px-2.5 py-2 tabular-nums"
              /></label>
              <div className="col-span-2 space-y-1">
                <span className="block text-[11px] text-[var(--text-muted)]">نشان کارت در پاتوق</span>
                <IconPicker value={iconKey} onChange={setIconKey} disabled={isModerator} />
              </div>
            </div>
            <div className="glass-panel p-2.5 flex items-center gap-2">
              <div className="flex-1 min-w-0"><strong>متن بیننده در Kick</strong><p className="text-[11px] text-[var(--text-muted)]">بیننده هنگام مصرف پاداش متن می‌نویسد.</p></div>
              <SwitchToggle checked={requiresInput} disabled={isModerator||creating} label="دریافت متن بیننده هنگام ساخت" onChange={()=>setRequiresInput(!requiresInput)}/>
            </div>
            {badgeDraft&&<p className="glass-panel px-2.5 py-2 text-[11px] text-[var(--text-secondary)]">بج {badgeDraft} را فقط صاحب کانال در Kick اعطا می‌کند. درخواست در صف می‌ماند؛ بعد از اعطای واقعی آن را تأیید کنید. پاتوق بج را خودکار نمی‌دهد.</p>}
            {requiresInput&&<p className="text-[11px] text-[var(--text-secondary)]">پیام تنها پس از تأیید درخواست جایی که اکشن تنظیم شده پخش می‌شود.</p>}
            <KickRewardColorPicker compact context="ساخت" value={backgroundColor} onChange={setBackgroundColor} disabled={isModerator || creating} title={title} cost={cost}/>
            <AmberButton type="submit" disabled={isModerator || creating || !normalizeKickRewardColor(backgroundColor)} className="w-full">
              افزودن پاداش جدید
            </AmberButton>
            {isModerator && (
              <p className="text-[11px] text-[var(--text-muted)]">ساخت و ویرایش مشخصات پاداش فقط برای صاحب کانال است؛ شما می‌توانید پاداش‌ها را روشن/خاموش کنید و زنجیره‌ی اکشن را ویرایش کنید.</p>
            )}
          </form>
        </GlassCard>

        <GlassCard className="lg:col-span-8 space-y-3">
          <div className="pb-card-head">
            <h2>پاداش‌های چنل‌پوینت کانال</h2>
            <StatusBadge tone="accent">{formatFaNumber(channelRewards.length)} پاداش</StatusBadge>
          </div>
          <div className="flex flex-wrap gap-2 items-center">
            <label className="flex items-center gap-2 glass-panel px-3 py-1 flex-1 min-w-[180px]"><Search className="w-4 h-4 text-[var(--text-muted)]"/><input aria-label="جستجوی پاداش" className="glass-input w-full px-2 py-2" value={query} onChange={e=>setQuery(e.target.value)} placeholder="جستجوی نام یا توضیح پاداش"/></label>
            <select aria-label="فیلتر پاداش" className="glass-input px-3 py-2" value={filter} onChange={e=>setFilter(e.target.value as typeof filter)}><option value="all">همه</option><option value="enabled">فعال</option><option value="disabled">غیرفعال</option><option value="locked">قفل‌شده</option></select>
          </div>
          <div className="space-y-2">
            {filtered.map((rw) => {
              const Icon = REWARD_ICONS[rw.iconKey] ?? Flame;
              const isSelected = rw.id === selectedReward?.id;
              return (
                <div key={rw.id}
                  className={`glass-panel px-3.5 py-2.5 flex flex-wrap items-center gap-3 border transition-colors ${
                    isSelected ? 'border-[var(--accent-border)]' : 'border-[var(--border-subtle)]'}`}>
                  <span className="w-9 h-9 rounded-xl bg-[var(--bg-elevated)] grid place-items-center shrink-0" title={ICON_LABELS[rw.iconKey]}>
                    <Icon className="w-4.5 h-4.5 text-[var(--accent-ink)]" />
                  </span>
                  <div className="min-w-0 flex-1 basis-40">
                    <div className="text-xs font-bold text-[var(--text-primary)] truncate">{rw.title}</div>
                    <p className="text-[11px] text-[var(--text-secondary)] truncate">{rw.description}</p>
                  </div>
                  {normalizeKickRewardColor(rw.backgroundColor) && <span className="inline-flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]" title="رنگ تأییدشدهٔ پاداش در Kick">
                    <span aria-hidden="true" className="w-4 h-4 rounded-md border border-[var(--border-subtle)]" style={{backgroundColor: normalizeKickRewardColor(rw.backgroundColor)!}}/>
                    <bdi className="font-mono" dir="ltr">{normalizeKickRewardColor(rw.backgroundColor)}</bdi>
                  </span>}
                  <span className="text-[11px] font-bold text-[var(--accent-ink)] tabular-nums whitespace-nowrap">
                    {formatFaNumber(rw.cost)} پوینت
                  </span>
                  {rw.requiresInput&&<MessageSquare className="w-4 h-4 shrink-0 text-[var(--accent-ink)]" aria-label="دارای متن بیننده" />}
                  <span className="text-[11px] text-[var(--text-muted)] whitespace-nowrap">
                    {formatFaNumber(rw.steps.length)} اکشن
                  </span>
                  {rw.canManage === false && (
                    <StatusBadge tone={rw.migratedToId ? 'success' : 'danger'}>
                      {rw.migratedToId ? 'نسخه پاتوقی ساخته شده' : 'قفل‌شده از طرف Kick'}
                    </StatusBadge>
                  )}
                  <SwitchToggle checked={rw.enabled} disabled={rw.canManage === false}
                    onChange={() => { if (rw.canManage !== false) toggleChannelReward(rw.id); }}
                    label={`وضعیت ${rw.title}`} />
                  <GlassButton type="button"
                    aria-label={rw.canManage === false ? 'اکشن‌ها' : 'ویرایش'} title={rw.canManage === false ? 'اکشن‌ها' : 'ویرایش'}
                    onClick={() => openEditor(rw.id)}>
                    {rw.canManage === false ? <Lock className="w-3.5 h-3.5" /> : <Pencil className="w-3.5 h-3.5" />}

                  </GlassButton>
                </div>
              );
            })}
            {!filtered.length && <SurfaceState compact title={channelRewards.length?"پاداش منطبق پیدا نشد.":"هنوز پاداشی نیست."}>{channelRewards.length?"فیلتر یا عبارت جستجو را تغییر دهید.":"از فرم کنار، اولین پاداش را بسازید."}</SurfaceState>}
          </div>
        </GlassCard>
      </div>

      {/* Reward editor popup: metadata + action chain */}
      {selectedReward && editing && (
        <div className="fixed inset-0 z-50 grid place-items-center p-3 sm:p-6 bg-black/60 backdrop-blur-sm"
          role="dialog" aria-modal="true" aria-label={`ویرایش پاداش ${selectedReward.title}`}
          onClick={() => {if(!uploading&&!savingDetails&&!saving)setEditing(false)}}>
        <div ref={editorScroll} className={`w-full ${editorTab==='details'?'max-w-3xl':'max-w-5xl'} max-h-[88dvh] overflow-y-auto overscroll-contain rounded-[22px]`}
          onClick={(e) => e.stopPropagation()}>
        <GlassCard className="space-y-3" padding="p-3 sm:p-4">
          <div className="sticky top-0 z-20 space-y-2 pb-2" style={{background:"var(--ob-card, #141617)"}}>
          <div className="flex items-center justify-between gap-2">
            <h3 className="min-w-0 truncate"><Pencil className="w-4 h-4" />ویرایش مشخصات پاداش «{selectedReward.title}»</h3>
            <span className="inline-flex shrink-0 gap-1.5">
              <GlassButton type="button" aria-label="بستن پنجره" title="بستن پنجره" disabled={uploading||savingDetails||saving} onClick={()=>setEditing(false)}><X className="w-4 h-4" aria-hidden="true"/></GlassButton>
              <button type="button" className="pb-btn-danger !px-3" title="حذف این پاداش" aria-label="حذف این پاداش" disabled={isModerator || selectedReward.canManage === false || saving || uploading || savingDetails}
                onClick={() => { if (confirm("این پاداش و زنجیرهٔ آن حذف شود؟")) {deleteChannelReward(selectedReward.id);setEditing(false);} }}><Trash2 className="w-4 h-4" aria-hidden="true"/></button>
            </span>
          </div>
          <SegmentedTabs ariaLabel="تنظیمات پاداش" layoutId="cpRewardEditor" value={editorTab} onChange={tab=>{setEditorTab(tab);editorScroll.current?.scrollTo({top:0});}}
            items={[{id:'details',label:'مشخصات پاداش',icon:Settings2,disabled:uploading||saving},{id:'chain',label:'اکشن و پیش‌نمایش',icon:Zap,disabled:savingDetails}]} />
          </div>
          <form hidden={editorTab!=='details'} onSubmit={handleSaveSelectedDetails} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs">
              <div className="lg:col-span-2">
                <label className="block text-[11px] text-[var(--text-muted)] mb-1">نام ریوارد</label>
                <input
                  type="text"
                  maxLength={50}
                  aria-label="نام پاداش هنگام ویرایش"
                  disabled={isModerator || selectedReward.canManage === false || savingDetails}
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="glass-input w-full min-h-[38px] px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[var(--text-muted)] mb-1">هزینه (چنل‌پوینت)</label>
                <input
                  type="number"
                  min={1}
                  aria-label="هزینه پاداش هنگام ویرایش"
                  disabled={isModerator || selectedReward.canManage === false || savingDetails} value={editCost}
                  onChange={(e) => setEditCost(Number(e.target.value) || 100)}
                  className="glass-input w-full min-h-[38px] px-3 py-2 tabular-nums"
                />
              </div>
              <small className="sm:col-span-2 lg:col-span-3 text-[11px] text-[var(--text-muted)]">پاداش کانال در Kick زمان انتظار ندارد.</small>
              <div className="sm:col-span-2 lg:col-span-3">
                <label className="block text-[11px] text-[var(--text-muted)] mb-1">نشان کارت در پاتوق</label>
                <IconPicker value={editIconKey} disabled={savingDetails} onChange={(key) => {
                  setEditIconKey(key);
                  if (isModerator || selectedReward.canManage === false) updateChannelReward(selectedReward.id, { iconKey: key });
                }} />
              </div>
            </div>

            <div className="glass-panel p-2.5 flex items-center gap-3">
              <div className="flex-1 min-w-0"><strong className="text-sm">دریافت متن بیننده در Kick</strong><p className="text-[11px] text-[var(--text-muted)]">متن نوشته‌شده در متغیر <bdi>{'{input}'}</bdi> در اکشن‌های متن، گفتار و چت در دسترس است.</p></div>
              <SwitchToggle checked={editRequiresInput} label="دریافت متن بیننده هنگام ویرایش" disabled={isModerator||selectedReward.canManage===false||savingDetails} onChange={()=>setEditRequiresInput(!editRequiresInput)}/>
            </div>
            {(editRequiresInput||editBadge)&&<div className="glass-panel p-2.5 flex items-center gap-3">
              <div className="flex-1 min-w-0"><strong className="text-sm">بررسی درخواست‌ها در صف Kick</strong><p className="text-[11px] text-[var(--text-muted)]">{editBadge?'اعطای بج دستی است؛ موقع ذخیره صف بررسی فعال می‌ماند.':'برای نمایش امن‌تر متن، صف را فعال نگه دارید.'}</p></div>
              <SwitchToggle checked={!!editBadge||!editSkipQueue} label="بررسی دستی در صف Kick" disabled={!!editBadge||isModerator||selectedReward.canManage===false||savingDetails} onChange={()=>setEditSkipQueue(!editSkipQueue)}/>
            </div>}
            <KickRewardColorPicker compact context="ویرایش" value={editBackgroundColor} onChange={setEditBackgroundColor}
              disabled={isModerator || selectedReward.canManage === false || savingDetails}
              title={editTitle} cost={editCost} allowEmpty={!normalizeKickRewardColor(selectedReward.backgroundColor)}/>
            <p className="text-[11px] text-[var(--text-muted)]">
              رنگ تأییدشده از Kick: <bdi dir="ltr" className="font-mono">{normalizeKickRewardColor(selectedReward.backgroundColor) ?? '—'}</bdi>
            </p>
            {selectedReward.canManage == null && !isModerator && (
              <div className="glass-panel px-3.5 py-3 border border-[var(--border-subtle)] text-xs leading-6 space-y-2">
                <p>هنوز معلوم نیست Kick اجازه‌ی ویرایش مشخصات این جایزه را به پاتوق می‌دهد یا نه. می‌توانید با همان مشخصات و اکشن‌ها نسخه‌ی پاتوقی بسازید.</p>
                <GlassButton type="button" disabled={cloning} onClick={handleCloneExternal}>
                  <CopyPlus className="w-3.5 h-3.5" />
                  {cloning ? 'در حال مهاجرت…' : 'مهاجرت این جایزه به پاتوق'}
                </GlassButton>
              </div>
            )}
            {selectedReward.canManage === false && (
              <div className="glass-panel px-3.5 py-3 border border-[var(--accent-border)] text-[var(--accent-ink)] text-xs leading-6 font-semibold space-y-2">
                <p>Kick اجازه‌ی ویرایش، روشن/خاموش‌کردن و حذف این جایزه را به پاتوق نمی‌دهد؛ ورود دوباره این را حل نمی‌کند. نام، هزینه و رنگ را در داشبورد Kick تغییر دهید، یا نسخه‌ی پاتوقی‌اش را با همین مشخصات و اکشن‌ها بسازید. زنجیره‌ی اکشن و نشان کارت در پاتوق همچنان قابل ویرایش است.</p>
                {!isModerator && (
                  <GlassButton type="button" disabled={cloning} onClick={handleCloneExternal}>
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
                disabled={isModerator || selectedReward.canManage === false || savingDetails}
                value={editDesc}
                onChange={(e) => setEditDesc(e.target.value)}
                aria-label="توضیح پاداش" placeholder="توضیح پاداش"
                className="glass-input flex-1 min-w-0 min-h-[38px] px-3 py-2 text-xs"
              />
              <AmberButton type="submit" disabled={selectedReward.canManage === false || isModerator || savingDetails || (!normalizeKickRewardColor(editBackgroundColor) && (!!editBackgroundColor.trim() || !!normalizeKickRewardColor(selectedReward.backgroundColor)))} aria-busy={savingDetails} className="shrink-0">
                <Check className="w-3.5 h-3.5" />
                {savingDetails ? 'در حال تأیید از Kick…' : 'ذخیره مشخصات ریوارد'}
              </AmberButton>
            </div>
          </form>

          {editorTab==='chain'&&<div>
            <div className="mb-3 space-y-1">
              <div className="pb-section-head"><h2>زنجیره‌ی اکشن برای «{selectedReward.title}»</h2></div>
              <p className="pb-card-sub">
                مراحل را جابه‌جا کنید، موقعیت و انیمیشن هر بخش را تنظیم و روی صحنه آزمایش کنید.
              </p>
            </div>

            {selectedReward.requiresInput&&<p className="glass-panel px-3 py-2 mb-2 text-xs text-[var(--text-secondary)]">برای استفاده از پیام درج‌شده، <bdi>{'{input}'}</bdi> را در متن اکشن قرار دهید. {options.trigger==='arrival'?'برای جلوگیری از نمایش متن بررسی‌نشده، زمان شروع را روی «بعد از تأیید ریدیم» بگذارید.':''}{selectedReward.skipRequestQueue?' صف بررسی در Kick غیرفعال است؛ از تب مشخصات آن را فعال کنید.':''}</p>}
            <fieldset disabled={saving}>
              <div className="glass-panel p-3 mb-4 grid sm:grid-cols-2 gap-3 text-xs">
                <label>زمان شروع اکشن<select className="glass-input w-full p-2" aria-label="زمان شروع اکشن" value={options.trigger} onChange={e=>setChainOptions(prev=>({...prev,[selectedReward.id]:{...options,trigger:e.target.value as 'arrival'|'accept'}}))}><option value="arrival">به محض دریافت ریدیم</option><option value="accept">بعد از تأیید ریدیم</option></select></label>
                <label>فاصلهٔ بین دو ریدیم: {formatFaNumber(options.gap_ms/1000)} ثانیه<input aria-label="فاصله بین دو ریدیم" type="range" min={0} max={10000} step={200} value={options.gap_ms} onChange={e=>setChainOptions(prev=>({...prev,[selectedReward.id]:{...options,gap_ms:Number(e.target.value)}}))} className="w-full accent-[var(--accent-ink)]"/></label>
              </div>
              <ActionChainEditor key={selectedReward.id}
                steps={drafts[selectedReward.id] ?? selectedReward.steps}
                onChange={next => setDrafts(prev => ({...prev,[selectedReward.id]:next}))}
                onUploadBusy={setUploading}
                sampleVars={{"{user}":"بینندهٔ نمونه","{name}":"بینندهٔ نمونه","{reward}":editTitle || selectedReward.title,"{input}":"درخواست نمونه","{cost}":String(editCost),"{amount}":String(editCost),"{message}":"درخواست نمونه"}}
              />
              {(drafts[selectedReward.id]||chainOptions[selectedReward.id]) && <div className="sticky bottom-0 z-10 mt-3 flex items-center flex-wrap gap-3 text-xs glass-panel p-3" style={{background:"var(--ob-card, #141617)"}}>
                <span role="status">{saving ? 'در حال تأیید' : 'تغییر ذخیره‌نشده'}</span>
                <AmberButton disabled={uploading||saving} aria-busy={saving} onClick={async () => {
                  const id=selectedReward.id;
                  const draft=drafts[id] ?? selectedReward.steps;
                  setSaving(true);
                  const ok=await updateChannelRewardSteps(id,draft,options);
                  setSaving(false);
                  if(ok) { setChainOptions(prev=>{const next={...prev};delete next[id];return next;});setDrafts(prev => {
                    if(prev[id]&&prev[id]!==draft) return prev;
                    const next={...prev}; delete next[id]; return next;
                  }); }
                }}>ذخیره زنجیره</AmberButton>
                <GlassButton disabled={uploading||saving} onClick={() => {setDrafts(prev=>{const next={...prev};delete next[selectedReward.id];return next;});setChainOptions(prev=>{const next={...prev};delete next[selectedReward.id];return next;})}}>لغو تغییرات</GlassButton>
              </div>}
            </fieldset>
          </div>}

        </GlassCard>
        </div>
        </div>
      )}
      </>}
    </div>
  );
}
