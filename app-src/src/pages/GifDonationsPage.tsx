import { DonationAlertStudio } from './DonationAlertStudio';
import { RedeemSource } from '../components/RedeemSource';
import React, { useMemo, useState } from 'react';
import { FlaskConical, HeartHandshake, Plus, Sparkles, Trash2, Copy, Play } from 'lucide-react';
import { usePatogh } from '../context/PatoghContext';
import { evaluateGifTiers, gifCriteria, formatFaNumber, formatToman } from '../utils/formatters';
import { ActionChainEditor } from '../components/action-chain/ActionChainEditor';
import { AmberButton, GlassCard, SegmentedTabs, StatusBadge } from '../components/ui/GlassPrimitives';
import { SurfaceState } from '../components/ui/SurfaceState';
import { SwitchToggle } from '../components/ui/SwitchToggle';
import { GifRuleForm, boundsLabel, modeLabels, providerLabels, messageLabels } from './GifRuleForm';
import { patoghApi } from '../api/client';
import type { GifDonationTier } from '../types/patogh';

const reasonLabels={disabled:'غیرفعال',invalidAmount:'مبلغ نامعتبر',amount:'مبلغ خارج از شرط',provider:'درگاه متفاوت',message:'متن پیام منطبق نیست',eligible:'شرط‌ها برقرار'};
export function GifDonationsPage() {
  const {session,donationGoal,setPage,gifTiers,addGifTier,updateGifTier,deleteGifTier,toggleGifTier,updateGifTierSteps,commitGifTierSteps}=usePatogh();
  const [selectedTierId,setSelectedTierId]=useState(gifTiers[0]?.id??'');
  const [simAmount,setSimAmount]=useState(250000),[simSource,setSimSource]=useState('donofa'),[simMessage,setSimMessage]=useState('استریم امشب عالیه!');
  const [mode,setMode]=useState<'design'|'advanced'>('design'),[testBusy,setTestBusy]=useState(false),[testText,setTestText]=useState('');
  const [copyBusy,setCopyBusy]=useState(false);
  const selectedTier=gifTiers.find(t=>t.id===selectedTierId)??gifTiers[0]??null;
  const simulation=useMemo(()=>evaluateGifTiers(gifTiers,{amount:simAmount,source:simSource,message:simMessage}),[gifTiers,simAmount,simSource,simMessage]);
  const matched=simulation.winner;
  const sorted=[...gifTiers].sort((a,b)=>{const ac=gifCriteria(a),bc=gifCriteria(b);return Number(ac.mode==='fallback')-Number(bc.mode==='fallback')||bc.priority-ac.priority||b.minAmount-a.minAmount;});
  const playSample=async()=>{
    if(!matched||session.isDemo||testBusy)return;
    setTestBusy(true);setTestText('');
    try {
      const result=await patoghApi.testGifRule(matched.id,{amount:simAmount,message:simMessage,source:simSource,verify_match:true});
      const status=result.data?.run?.status;
      setTestText(!result.ok?result.error||'تست ارسال نشد.':status==='queued'?'هشدار نمونه به صف OBS رفت (نه تضمین پخش).':status==='skipped_paused'?'ربات متوقف است؛ هشدار نمونه پخش نمی‌شود.':'هشدار نمونه در صف ثبت نشد.');
    }catch{setTestText('تست ارسال نشد.');}finally{setTestBusy(false);}
  };
  const duplicate=async(t:GifDonationTier)=>{
    setCopyBusy(true);
    try{await addGifTier((t.title+' (کپی)').slice(0,100),t.minAmount,t.maxAmount,gifCriteria(t),t.steps);}finally{setCopyBusy(false);}
  };
  return <div className="space-y-5">
    <div className="pb-card-head"><div><h2><Sparkles className="w-5 h-5"/>استودیو گیف دونیت</h2><p className="pb-card-sub">شرط اجرای آلرت را تعریف کنید، سپس ظاهر و زنجیرهٔ اکشن را بچینید.</p></div><StatusBadge tone={gifTiers.some(t=>t.enabled)?'success':'muted'}>{formatFaNumber(gifTiers.filter(t=>t.enabled).length)} قانون فعال</StatusBadge></div>
    <RedeemSource tier={selectedTier?.id||''}/>
    <div className="glass-panel flex flex-wrap gap-3 items-center p-3 text-xs">
      <HeartHandshake size={16}/><span>دونوفا · {donationGoal.hasApiKeyConfigured?'کلید ثبت شده':'ثبت نشده'}</span><span>ریمیت · {donationGoal.hasReymitTokenConfigured?'توکن ثبت شده':'ثبت نشده'}</span>
      {session.role!=='moderator'&&<button type="button" className="glass-btn px-3 py-2" onClick={()=>{sessionStorage.setItem('pb-open-keys','1');setPage('donations');}}>مدیریت درگاه‌ها و منبع دونیت</button>}
    </div>
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      <GlassCard className="lg:col-span-4 space-y-4">
        <details className="space-y-3" open={gifTiers.length===0?true:undefined}>
          <summary className="cursor-pointer font-bold text-sm"><Plus className="w-4 h-4 inline ml-1"/> ساخت قانون جدید</summary>
          <GifRuleForm tiers={gifTiers} label="ساخت قانون" onSave={addGifTier}/>
        </details>
        <div className="glass-panel p-3.5 space-y-2 text-xs">
          <div className="font-bold text-[var(--accent-ink)] inline-flex items-center gap-1.5"><FlaskConical className="w-3.5 h-3.5"/>شبیه‌ساز تطبیق قانون</div>
          <label className="block">مبلغ آزمون (تومان)<input type="number" min={1} max={1e12} step={1} value={simAmount||''} onChange={e=>{setSimAmount(Number(e.target.value)||0);setTestText('');}} className="glass-input w-full px-3 py-1.5 tabular-nums"/></label>
          <label className="block">منبع آزمون<select aria-label="منبع آزمون" value={simSource} onChange={e=>{setSimSource(e.target.value);setTestText('');}} className="glass-input w-full p-2">{Object.entries(providerLabels).filter(([v])=>v!=='any').map(([v,n])=><option key={v} value={v}>{n}</option>)}</select></label>
          <label className="block">پیام آزمون<input maxLength={300} value={simMessage} onChange={e=>{setSimMessage(e.target.value);setTestText('');}} className="glass-input w-full p-2"/></label>
          <div role="status" className="text-[11px] text-[var(--text-secondary)]">برای مبلغ <strong>{formatToman(simAmount)}</strong>: {matched?<strong className="text-[var(--success)]">«{matched.title}» انتخاب شد.</strong>:<strong className="text-[var(--danger)]">هیچ قانون فعالی منطبق نیست.</strong>}</div>
          {matched&&<><p>{simulation.ranked.length>1?`از میان ${formatFaNumber(simulation.ranked.length)} قانون منطبق، این قانون طبق اولویت و ترتیب برنده شد.`:'تنها قانون منطبق.'}</p>{!matched.steps.some(s=>s.enabled!==false)&&<p className="text-[var(--danger)]">این قانون اکشن فعال ندارد؛ هیچ هشداری پخش نمی‌شود.</p>}
            <button type="button" className="glass-btn px-3 py-2 w-full" onClick={()=>setSelectedTierId(matched.id)}>باز کردن قانون منطبق</button>
            {!session.isDemo&&<button type="button" disabled={testBusy||!matched.steps.some(s=>s.enabled!==false&&!['chat','webhook'].includes(s.kind))} className="glass-btn px-3 py-2 w-full" onClick={playSample}><Play className="w-3 h-3 inline ml-1"/> {testBusy?'در حال ارسال نمونه…':'پخش نمونه در OBS (بدون پیام چت و وب‌هوک)'}</button>}
            {testText&&<p role="status">{testText}</p>}
          </>}
          <details className="space-y-1"><summary className="cursor-pointer">دلیل انتخاب یا رد هر قانون</summary>{simulation.results.map(r=><p key={String(r.id)} className="break-words">{gifTiers.find(t=>t.id===r.id)?.title}: {r.id===matched?.id?'برنده':r.reason==='eligible'?'منطبق، اولویت پایین‌تر':reasonLabels[r.reason]}</p>)}</details>
        </div>
      </GlassCard>
      <GlassCard className="lg:col-span-8 space-y-3">
        <div className="pb-card-head"><h3><Sparkles className="w-4 h-4"/> قوانین حمایت</h3><span className="pb-card-sub">یک قانون در هر دونیت؛ پیش‌فرض فقط هنگام عدم تطبیق</span></div>
        {gifTiers.length===0&&<SurfaceState compact title="هنوز قانونی ساخته نشده">از فرم کنار صفحه اولین قانون گیف دونیت را بسازید.</SurfaceState>}
        <div className="space-y-2">
          {sorted.map(tier=>{
            const c=gifCriteria(tier),selected=tier.id===selectedTier?.id;
            return <div key={tier.id} role="group" aria-label={tier.title} className={'glass-panel p-3 space-y-2 border '+(selected?'border-[var(--accent-border)]':'border-transparent')}>
              <div className="flex items-start justify-between gap-2"><button type="button" aria-pressed={selected} className="font-bold text-sm text-start" onClick={()=>setSelectedTierId(tier.id)}>{tier.title}</button><SwitchToggle checked={tier.enabled} onChange={()=>toggleGifTier(tier.id)} label={`فعال‌سازی ${tier.title}`}/></div>
              <div className="text-xs font-bold text-[var(--accent-ink)]">{boundsLabel(tier)}</div>
              <div className="flex flex-wrap gap-2 text-[11px] text-[var(--text-secondary)]"><span>{modeLabels[c.mode]}</span><span>·</span><span>اولویت {formatFaNumber(c.priority)}</span><span>·</span><span>{providerLabels[c.provider]}</span>{c.messageMode!=='any'&&<><span>·</span><span>{messageLabels[c.messageMode]}{c.messageMode==='contains'?': '+c.messageText:''}</span></>}<span>·</span><span>{formatFaNumber(tier.steps.length)} اکشن</span></div>
              <div className="flex gap-2 items-center"><button type="button" className="glass-btn px-3 py-1.5 text-xs" onClick={()=>setSelectedTierId(tier.id)}>ویرایش قانون</button>{c.mode!=='fallback'&&<button type="button" className="glass-btn px-3 py-1.5 text-xs" disabled={copyBusy} onClick={()=>duplicate(tier)}><Copy className="w-3 h-3 inline ml-1"/>کپی</button>}</div>
            </div>;
          })}
        </div>
      </GlassCard>
    </div>
    {selectedTier&&<GlassCard className="space-y-5">
      <div className="pb-card-head"><h3>قانون «{selectedTier.title}»</h3><button type="button" className="pb-btn-danger" onClick={()=>{if(window.confirm('این قانون حذف شود؟'))deleteGifTier(selectedTier.id);}}><Trash2 className="w-3.5 h-3.5"/>حذف قانون</button></div>
      <details className="glass-panel p-3 space-y-3"><summary className="cursor-pointer font-bold text-sm">ویرایش شرط‌ها و اولویت</summary>
        <GifRuleForm key={selectedTier.id+JSON.stringify([selectedTier.title,selectedTier.minAmount,selectedTier.maxAmount,selectedTier.criteria])} initial={selectedTier} tiers={gifTiers} label="ذخیره شرط‌ها" onSave={(title,minAmount,maxAmount,criteria)=>updateGifTier(selectedTier.id,{title,minAmount,maxAmount,criteria})}/>
      </details>
      <SegmentedTabs layoutId="gif-design-mode" ariaLabel="حالت طراحی گیف دونیت" value={mode} onChange={(v:'design'|'advanced')=>setMode(v)} items={[{id:'design',label:'طراحی سریع با تم حمایت'},{id:'advanced',label:'ویرایش پیشرفته اکشن‌ها'}]}/>
      {mode==='design'?<DonationAlertStudio key={selectedTier.id} tier={selectedTier} amount={simAmount} demo={session.isDemo} onSave={steps=>commitGifTierSteps(selectedTier.id,steps)}/>:<div>
        <div className="pb-card-head mb-3"><h2>ویرایش زنجیره‌ی اکشن برای «{selectedTier.title}»</h2></div>
        <ActionChainEditor key={selectedTier.id} steps={selectedTier.steps} donationAmount={simAmount} onDesign={()=>setMode('design')} sampleVars={{'{name}':'حامی نمونه','{user}':'حامی نمونه','{amount}':formatFaNumber(simAmount),'{message}':simMessage}} onChange={steps=>updateGifTierSteps(selectedTier.id,steps)}/>
      </div>}
    </GlassCard>}
  </div>;
}
