import React,{useEffect,useMemo,useRef,useState} from 'react';
import {Check,Play,Sparkles,Image as ImageIcon,Music2} from 'lucide-react';
import type {ActionStep,GifDonationTier} from '../types/patogh';
import {collectionFor,chooseDesign} from './widgetStudio/design/themes.mjs';
import {settings} from '../../../public/widget-engine/registry.mjs';
import {normalizeDonationAlert,donationAlertConfig} from '../../../public/js/donation-alert.mjs';
import {sounds} from '../../../public/widget-engine/catalog.mjs';
import {RedeemMediaInput} from '../components/action-chain/RedeemMediaInput';
import {AmberButton,GlassButton} from '../components/ui/GlassPrimitives';
import {RedeemPreview} from '../components/action-chain/RedeemPreview';

const themes=collectionFor('W01').filter(t=>t.family==='art'||t.family==='studio');
const preferred=['art-game-ember','art-game-blizzard','art-game-clutch','art-game-ronin','art-frost','art-slip','art-desktop','art-luna','studio-line','studio-ruby'];
const catalog=[...themes].sort((a,b)=>(preferred.indexOf(a.id)+1||99)-(preferred.indexOf(b.id)+1||99));
const makeAlert=(themeId:string,old?:any)=>{
  const t=catalog.find(t=>t.id===themeId)||catalog[0];
  const base=chooseDesign('W01',settings('W01'),t);
  const oldRule=old?.config?.rules?.donation;
  return normalizeDonationAlert({version:1,volume:old?.volume??.7,config:{...base, font:old?.config?.font||'Vazirmatn',width:720,height:280,
    rules:{donation:{line1:'{name} حمایت کرد',line2:'{amount} · {message}',nameSize:44,messageSize:25,
      // Preserve text, media and audio customizations when changing design.
      ...oldRule,line1Color:oldRule?.line1Color||'',line2Color:oldRule?.line2Color||'',sound:oldRule?.sound||'خاموش'}}}});
};

export function DonationAlertStudio({tier,amount,demo,onSave}:{tier:GifDonationTier;amount:number;demo:boolean;onSave:(steps:ActionStep[])=>Promise<boolean>}) {
  const existing=tier.steps.find(s=>s.kind==='text'&&s.style?.alert);
  const legacy=tier.steps.find(s=>s.kind==='text');
  const [draft,setDraft]=useState<any>(()=>existing?.style?.alert||makeAlert(preferred[0]));
  const [search,setSearch]=useState(''),[limit,setLimit]=useState(12),[mediaBusy,setMediaBusy]=useState(false),[audioBusy,setAudioBusy]=useState(false),[saving,setSaving]=useState(false),[saveState,setSaveState]=useState('');
  const busy=mediaBusy||audioBusy||saving;
  const [mediaType,setMediaType]=useState<'image'|'video'>(()=>String(existing?.style?.alert?.config?.rules?.donation?.media||'').startsWith('video:')?'video':'image');
  const [seconds,setSeconds]=useState(existing?.durationSec||legacy?.durationSec||5);
  const [position,setPosition]=useState<ActionStep['position']>(existing?.position||legacy?.position||'center');
  const [size,setSize]=useState<ActionStep['size']>(existing?.size||'md');
  const [previewBg,setPreviewBg]=useState('dark'),[loaded,setLoaded]=useState(false);
  const frame=useRef<HTMLIFrameElement>(null);
  const c=draft.config,rule=c.rules.donation;
  const [name,setName]=useState('حامی نمونه'),[message,setMessage]=useState('استریم امشب عالیه!');
  const currentTheme=catalog.find(t=>t.id===c.theme);
  const sampleAmount=Number.isFinite(amount)&&amount>0?amount:tier.minAmount;
  const sampleEvent=useMemo(()=>({kind:'donation',source:'donation-gif',at:Date.now(),actor:{displayName:name},amount:{value:sampleAmount,currency:'IRT'},message}),[name,message,sampleAmount]);
  const postSample=()=>{
    if(!loaded||!frame.current?.contentWindow)return;
    const target=frame.current.contentWindow;
    target.postMessage({kind:'W01',config:donationAlertConfig(draft,60000),scenario:'empty',muted:true,eventType:'donation'},location.origin);
    target.postMessage({kind:'W01',relay:true,muted:true,event:sampleEvent},location.origin);
  };
  useEffect(postSample,[draft,loaded,sampleEvent]);
  useEffect(()=>setSaveState(''),[draft,seconds,size,position]);
  useEffect(()=>{setLimit(12)},[search]);
  const patchConfig=(patch:any)=>setDraft((d:any)=>({...d,config:{...d.config,...patch}}));
  const patchRule=(patch:any)=>setDraft((d:any)=>({...d,config:{...d.config,rules:{donation:{...d.config.rules.donation,...patch}}}}));
  const alertStep:ActionStep={...(existing||legacy||{}),id:existing?.id||legacy?.id||'new-donation-alert',kind:'text',title:'آلرت حمایت · '+(currentTheme?.nameFa||'تم انتخابی'),content:'{name} مبلغ {amount} تومان حمایت کرد — {message}',delaySec:existing?.delaySec??legacy?.delaySec??0,durationSec:seconds,position,scalePercent:100,animation:'none',animationOut:'fade',size,enabled:existing?.enabled??legacy?.enabled??true,style:{...(existing||legacy)?.style,alert:draft}};
  const target=existing||legacy;
  const buildSteps=()=>target?tier.steps.map(s=>s.id===target.id?alertStep:s):[...tier.steps,{...alertStep,id:'st-'+crypto.randomUUID().slice(0,32)}];
  const candidates=catalog.filter(t=>[t.nameFa,t.id,t.group,t.descriptionFa].join(' ').toLowerCase().includes(search.toLowerCase()));
  const media=String(rule.media||'').split(':');
  const mediaStep=(kind:'image'|'video'|'audio',id:string):ActionStep=>({id:'donation-media-'+kind,kind,title:'رسانهٔ آلرت',source:{kind:'upload',value:id},content:id,delaySec:0,durationSec:seconds,position:'center',scalePercent:100,animation:'none'});
  return <section className="space-y-4" aria-label="استودیو طراحی حمایت">
    <div className="pb-card-head">
      <div><h2><Sparkles className="w-4 h-4"/>طراحی سریع آلرت حمایت</h2><p className="pb-card-sub">تم‌های واقعی ویجت‌ها روی همان لینک OBS · نه ویجت و اتصال جدید</p></div>

    </div>
    {!existing&&legacy&&<p className="text-xs text-[var(--text-secondary)]">با ثبت این طرح، فقط اولین اکشن متن همین قانون به آلرت تبدیل می‌شود. اکشن‌های دیگر و لینک OBS بدون تغییر می‌مانند.</p>}
    <div className="grid gap-4 xl:grid-cols-12 items-start">
      <div className="xl:col-span-6 min-w-0 space-y-3">
        <div className="glass-panel p-3 space-y-3">
          <div className="flex items-center justify-between gap-2"><strong className="text-sm">کتابخانه تم حمایت</strong><span className="text-xs text-[var(--text-muted)]">{candidates.length.toLocaleString('fa')} تم</span></div>
          <input aria-label="جستجوی تم حمایت" className="glass-input w-full p-2 text-sm" placeholder="جستجو: آتش، یخ، مینیمال، رقابتی…" value={search} onChange={e=>setSearch(e.target.value)}/>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {candidates.slice(0,limit).map(t=><button type="button" key={t.id} title={t.descriptionFa} aria-pressed={c.theme===t.id} className={'rounded-xl border p-2 text-start min-w-0 '+(c.theme===t.id?'border-[var(--accent-border)] bg-[var(--accent-soft)]':'border-[var(--border-subtle)] glass-panel')} onClick={()=>setDraft((old:any)=>makeAlert(t.id,old))}>
              <span className="flex items-center justify-center h-10 rounded-lg mb-2 overflow-hidden text-sm font-bold" style={{background:t.dark?.bg||'#161522',color:t.dark?.text||'#fff',border:'1px solid '+(t.dark?.accent||'#c9a34b')}}><span style={{color:t.dark?.accent||'#f5b544'}}>✦</span><span className="mx-1">حمایت</span></span>
              <span className="flex gap-1 items-center text-xs font-bold">{c.theme===t.id&&<Check className="w-3 h-3 shrink-0 text-[var(--accent-ink)]"/>}{t.nameFa}</span>
              <small className="text-[var(--text-muted)]">{t.group||'استودیو'}</small>
            </button>)}
          </div>
          {candidates.length>limit&&<GlassButton type="button" className="w-full" onClick={()=>setLimit(n=>n+12)}>تم‌های بیشتر</GlassButton>}
          {!candidates.length&&<p className="text-xs">تمی با این عبارت پیدا نشد.</p>}
        </div>
        <div className="glass-panel p-3 grid grid-cols-2 gap-3 text-xs">
          <strong className="col-span-2 text-sm">متن و تایپوگرافی</strong>
          <label className="col-span-2">عنوان حمایت<input maxLength={120} className="glass-input w-full p-2" value={rule.line1} onChange={e=>patchRule({line1:e.target.value})}/></label>
          <label className="col-span-2">مبلغ و پیام<input maxLength={180} className="glass-input w-full p-2" value={rule.line2} onChange={e=>patchRule({line2:e.target.value})}/></label>
          <p className="col-span-2 text-[var(--text-muted)]" dir="rtl">متغیرها: <bdi>{'{name} · {amount} · {message}'}</bdi> · مبلغ همراه واحد پول نمایش داده می‌شود.</p>
          <label>قلم<select className="glass-input w-full p-2" value={c.font} onChange={e=>patchConfig({font:e.target.value})}>{[['Vazirmatn','وزیرمتن'],['inherit','دست‌خط پاتوق'],['Anton','آنتون (لاتین + فارسی)']].map(([v,n])=><option key={v} value={v}>{n}</option>)}</select></label>
          <label>وزن<select className="glass-input w-full p-2" value={c.typography?.weight||700} onChange={e=>patchConfig({typography:{...c.typography,weight:Number(e.target.value)}})}>{[400,700,900].map(v=><option key={v} value={v}>{v}</option>)}</select></label>
          <label>اندازه عنوان {rule.nameSize}<input aria-label="اندازه عنوان" type="range" min={12} max={72} value={rule.nameSize} className="w-full accent-[var(--accent-ink)]" onChange={e=>patchRule({nameSize:Number(e.target.value)})}/></label>
          <label>اندازه پیام {rule.messageSize}<input aria-label="اندازه پیام" type="range" min={10} max={60} value={rule.messageSize} className="w-full accent-[var(--accent-ink)]" onChange={e=>patchRule({messageSize:Number(e.target.value)})}/></label>
          <label>رنگ عنوان <input type="color" value={rule.line1Color||c.textColor||'#FFFFFF'} onChange={e=>patchRule({line1Color:e.target.value})}/></label>
          <label>رنگ پیام <input type="color" value={rule.line2Color||c.textColor||'#FFFFFF'} onChange={e=>patchRule({line2Color:e.target.value})}/></label>
          <label>رنگ تأکید <input type="color" value={c.accent||'#F5B544'} onChange={e=>patchConfig({accent:e.target.value,colors:{...c.colors,accent:e.target.value}})}/></label>
          <label>زمینه <input type="color" value={c.bgColor||'#14101C'} onChange={e=>patchConfig({bgColor:e.target.value,colors:{...c.colors,background:e.target.value}})}/></label>
          <label>مدت نمایش (ثانیه)<input className="glass-input w-full p-2" type="number" min={2} max={60} value={seconds} onChange={e=>setSeconds(Math.min(60,Math.max(2,Number(e.target.value)||2)))}/></label>
          <label>اندازه صحنه<select className="glass-input w-full p-2" value={size} onChange={e=>setSize(e.target.value as ActionStep['size'])}>{[['sm','کوچک'],['md','متوسط'],['lg','بزرگ'],['full','تمام‌صفحه']].map(([v,n])=><option key={v} value={v}>{n}</option>)}</select></label>
          <label>جای آلرت<select className="glass-input w-full p-2" value={position} onChange={e=>setPosition(e.target.value as ActionStep['position'])}>{[['center','مرکز'],['top-center','بالا وسط'],['top-right','بالا راست'],['top-left','بالا چپ'],['bottom-center','پایین وسط'],['bottom-right','پایین راست'],['bottom-left','پایین چپ']].map(([v,n])=><option key={v} value={v}>{n}</option>)}</select></label>
          <label>موشن ورود<select className="glass-input w-full p-2" value={c.animIn} onChange={e=>patchConfig({animIn:e.target.value})}>{Array.from(new Set([c.animIn,'fade','pop','slide-up','slide-left','slide-right','zoom','bounce','none'])).map(v=><option key={v} value={v}>{v}</option>)}</select></label>
          <label>موشن خروج<select className="glass-input w-full p-2" value={c.animOut} onChange={e=>patchConfig({animOut:e.target.value})}>{Array.from(new Set([c.animOut,'fade','slide-up','slide-left','zoom','none'])).map(v=><option key={v} value={v}>{v}</option>)}</select></label>
          <label>سرعت موشن<input type="range" min={.5} max={2.5} step={.25} value={c.animSpeed} className="w-full accent-[var(--accent-ink)]" onChange={e=>patchConfig({animSpeed:Number(e.target.value)})}/></label>
          <label>تراز متن<select className="glass-input w-full p-2" value={c.typography?.align||'start'} onChange={e=>patchConfig({typography:{...c.typography,align:e.target.value}})}>{[['start','راست'],['center','مرکز'],['end','چپ']].map(([v,n])=><option key={v} value={v}>{n}</option>)}</select></label>
          <label>فاصله خطوط<input type="range" min={1} max={2.5} step={.1} value={c.typography?.lineHeight||1.5} className="w-full accent-[var(--accent-ink)]" onChange={e=>patchConfig({typography:{...c.typography,lineHeight:Number(e.target.value)}})}/></label>
        </div>
        <details className="glass-panel p-3 text-xs space-y-3"><summary className="cursor-pointer font-bold text-sm"><ImageIcon className="inline w-4 h-4 ml-1"/>گیف، تصویر و صدا (هم‌زمان با آلرت)</summary>
          <label className="block">بلندی صدا: {Math.round((draft.volume??.7)*100)}٪<input type="range" min={0} max={1} step={.05} value={draft.volume??.7} className="w-full accent-[var(--accent-ink)]" onChange={e=>setDraft((d:any)=>({...d,volume:Number(e.target.value)}))}/></label>
          <label className="block">صدای آماده<select className="glass-input w-full p-2" value={rule.sound||'خاموش'} onChange={e=>patchRule({sound:e.target.value,audio:''})}>{sounds.map(v=><option key={v}>{v}</option>)}</select></label>
          {demo?<p>در نسخه آزمایشی، رسانهٔ شخصی را از زنجیره پیشرفته تست کنید. آپلود در حساب واقعی در دسترس است.</p>:<>
            <label className="block">نوع رسانه<select className="glass-input w-full p-2" value={mediaType} onChange={e=>{setMediaType(e.target.value as 'image'|'video');patchRule({media:''})}}><option value="image">تصویر / GIF</option><option value="video">ویدیو</option></select></label>
            <RedeemMediaInput key={mediaType} step={mediaStep(mediaType,media[1]||'')} demo={false} uploadOnly onBusy={setMediaBusy} onPatch={p=>{if(p.source?.kind==='upload')patchRule({media:mediaType+':'+p.source.value})}}/>
            {rule.media&&<GlassButton type="button" onClick={()=>patchRule({media:''})} disabled={busy}>حذف تصویر / گیف</GlassButton>}
            <label className="block">جای رسانه<select className="glass-input w-full p-2" value={rule.position} onChange={e=>patchRule({position:e.target.value})}>{['راست','چپ','بالا','پس‌زمینه'].map(v=><option key={v}>{v}</option>)}</select></label>
            <label className="block">اندازه رسانه<input type="range" min={.25} max={3} step={.25} value={rule.mediaScale} className="w-full accent-[var(--accent-ink)]" onChange={e=>patchRule({mediaScale:Number(e.target.value)})}/></label>
            <strong><Music2 className="inline w-4 h-4 ml-1"/>صدای اختصاصی</strong>
            <RedeemMediaInput step={mediaStep('audio',rule.audio||'')} demo={false} uploadOnly onBusy={setAudioBusy} onPatch={p=>{if(p.source?.kind==='upload')patchRule({audio:p.source.value,sound:'خاموش'})}}/>
            {rule.audio&&<GlassButton type="button" onClick={()=>patchRule({audio:''})} disabled={busy}>حذف صدای اختصاصی</GlassButton>}
          </>}
        </details>
      </div>
      <div className="xl:col-span-6 min-w-0 xl:sticky xl:top-3 space-y-3">
        <div className="glass-panel p-3 space-y-3">
          <div className="flex justify-between gap-2 items-center"><strong className="text-sm">پیش‌نمایش زنده تم</strong><span className="text-xs text-[var(--text-muted)]">نمونه محلی، بدون ارسال دونیت</span></div>
          <div className="pb-segmented" role="group" aria-label="پس‌زمینه تست تم">{[['dark','تیره'],['light','روشن'],['transparent','شفاف']].map(([v,n])=><button type="button" key={v} data-active={previewBg===v} onClick={()=>setPreviewBg(v)}>{n}</button>)}</div>
          <div className={'cp-preview-box cp-preview-'+previewBg} style={{aspectRatio:'2/1'}}>
            <iframe ref={frame} src="/widget-engine/?sandbox=demo" title="پیش‌نمایش تم حمایت" onLoad={()=>setLoaded(true)} className="w-full h-full absolute inset-0 border-0" style={{colorScheme:'normal',background:'transparent'}} />
          </div>
          <div className="grid grid-cols-2 gap-2 text-xs"><label>نام نمونه<input className="glass-input w-full p-2" maxLength={120} value={name} onChange={e=>setName(e.target.value)}/></label><label>پیام نمونه<input className="glass-input w-full p-2" maxLength={300} value={message} onChange={e=>setMessage(e.target.value)}/></label></div>
          <AmberButton type="button" className="w-full" disabled={busy||(!target&&tier.steps.length>=12)} onClick={async()=>{setSaving(true);setSaveState('');try{const ok=await onSave(buildSteps());setSaveState(ok?(demo?'طرح آزمایشی ثبت شد.':'طرح ذخیره و بازخوانی شد.'):'ذخیره تأیید نشد؛ خطای نمایش‌داده‌شده را بررسی کنید.')}finally{setSaving(false)}}}><Check className="w-4 h-4"/>{saving?'در حال ثبت و بازخوانی…':'ثبت طرح روی قانون'}</AmberButton>
          {saveState&&<p role="status" className="text-xs text-[var(--text-secondary)]">{saveState}</p>}
          <p className="text-[11px] text-[var(--text-muted)]">تغییرات طرح فقط با ثبت اعمال می‌شوند؛ سایر مراحل زنجیره حفظ خواهند شد.</p>
        </div>
        <details className="glass-panel p-3 space-y-3"><summary className="cursor-pointer font-bold text-sm"><Play className="inline w-4 h-4 ml-1"/>تست روی قاب واقعی OBS و پخش صدا</summary>
          <RedeemPreview key={name+'\n'+message} steps={[alertStep]} selectedStep={alertStep} sampleVars={{'{name}':name,'{user}':name,'{amount}':sampleAmount.toLocaleString('fa'),'{message}':message}} donationAmount={sampleAmount} onRunning={()=>{}}/>
        </details>
      </div>
    </div>
  </section>;
}
