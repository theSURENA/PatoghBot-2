import React, { useEffect, useRef, useState } from 'react';
import { Play, Square, MonitorPlay, Eye } from 'lucide-react';
import type { ActionStep, RedeemMediaLayout } from '../../types/patogh';
import { spaStepsToServer } from '../../api/rewardSteps';
import { AmberButton, GlassButton } from '../ui/GlassPrimitives';
import {MediaCanvas,MediaCanvasControls} from './MediaCanvas';

type Renderer = {playChain: (stage: HTMLElement, payload: any, options: {signal:AbortSignal;onStep:(i:number)=>void;onError:(s:string)=>void})=>Promise<void>};
export function RedeemPreview({steps,selectedStep,sampleVars,onRunning,donationAmount,onLayout,pending=false}:{
  steps:ActionStep[];selectedStep:ActionStep|null;sampleVars:Record<string,string>;donationAmount?:number;onRunning:(id:string|null)=>void;onLayout?:(layout:RedeemMediaLayout|null)=>void;pending?:boolean
}) {
  const box=useRef<HTMLDivElement>(null),stage=useRef<HTMLDivElement>(null);
  const controller=useRef<AbortController|null>(null);
  const [scale,setScale]=useState(0.25),[running,setRunning]=useState(false),[error,setError]=useState(''),[note,setNote]=useState('');
  const [background,setBackground]=useState('dark');
  const [who,setWho]=useState((donationAmount!==undefined?sampleVars['{name}']:sampleVars['{user}']) || 'بینندهٔ نمونه');
  const [input,setInput]=useState(donationAmount!==undefined?sampleVars['{message}'] || 'پیام نمونه':sampleVars['{input}'] || 'درخواست نمونه');
  const [reward,setReward]=useState(sampleVars['{reward}'] || 'پاداش نمونه');
  useEffect(()=>{
    const target=box.current;if(!target)return;
    const update=()=>setScale(target.clientWidth/1920);
    update(); const ro=new ResizeObserver(update);ro.observe(target);
    return()=>{ro.disconnect();controller.current?.abort();controller.current=null};
  },[]);
  const stop=()=>{controller.current?.abort();controller.current=null;stage.current?.replaceChildren();setRunning(false);onRunning(null)};
  async function play(list:ActionStep[]) {
    stop();setError('');setNote('');
    const enabled=list.filter(s=>s.enabled!==false);
    const visible=enabled.filter(s=>!['chat','webhook'].includes(s.kind));
    if(enabled.length!==visible.length)setNote('پیام چت و وب‌هوک فقط در اجرای ذخیره‌شده ارسال می‌شوند؛ پیش‌نمایش چیزی ارسال نمی‌کند.');
    if(!visible.length){if(!enabled.length)setNote('اکشن فعالی برای اجرا نیست.');return}
    const renderer=(window as any).PBRedeem as Renderer;
    if(!renderer||!stage.current){setError('موتور پیش‌نمایش بارگیری نشد.');return}
    const c=new AbortController();controller.current=c;setRunning(true);
    const vars={...sampleVars,'{user}':who,'{name}':donationAmount!==undefined?who:sampleVars['{name}']||who,'{reward}':reward,'{input}':input,...(donationAmount!==undefined?{'{message}':input}:{}),'{cost}':sampleVars['{cost}']||'۱۰۰۰'};
    const payload={username:who,reward_title:reward,input,cost:1000,...(donationAmount!==undefined?{donor:who,amount:donationAmount,message:input}:{}),steps:spaStepsToServer(visible).map((st,i)=>{
      const result={...st};
      if(['text','tts'].includes(st.type)) result.text=Object.entries(vars).reduce((str,[key,v])=>str.split(key).join(v),String(st.template||''));
      if(visible[i].previewUrl) result.media_url=visible[i].previewUrl;
      return result;
    })};
    try{await renderer.playChain(stage.current,payload,{signal:c.signal,onStep:i=>{if(controller.current===c)onRunning(visible[i]?.id||null)},onError:msg=>{if(controller.current===c)setError(msg)}})}
    catch{if(controller.current===c)setError('اجرای پیش‌نمایش انجام نشد.')}
    finally{if(controller.current===c){controller.current=null;setRunning(false);onRunning(null);stage.current?.replaceChildren()}}
  }
  const editable=onLayout&&selectedStep&&['video','image'].includes(selectedStep.kind);
  return <section className="space-y-3">
    <div className="flex items-center justify-between gap-2 flex-wrap">
      <div><h3 className="font-bold flex items-center gap-2"><MonitorPlay className="w-4 h-4 text-[var(--accent-ink)]"/>پیش‌نمایش واقعی صحنه</h3><span className="text-[11px] text-[var(--text-muted)]">موتور مشترک با OBS · فقط روی این صفحه</span></div>
      <span className="text-[11px] text-[var(--text-muted)]" dir="ltr">1920 × 1080</span>
    </div>
    <div className="pb-segmented flex-wrap" role="group" aria-label="پس‌زمینه پیش‌نمایش">
      {[['dark','تیره'],['light','روشن'],['transparent','شفاف'],['scene','صحنه آزمایشی']].map(([key,title])=><button type="button" key={key} data-active={background===key} onClick={()=>setBackground(key)}>{title}</button>)}
    </div>
    <div ref={box} className={'cp-preview-box cp-preview-'+background+(editable?' cp-media-editable':'')}>
      {background==='scene'&&<div className="cp-preview-art" aria-hidden="true"><div/><div/><div/><span>صحنهٔ نمونه</span></div>}
      <div ref={stage} className="redeem-stage cp-preview-stage" style={{width:1920,height:1080,transform:'scale('+scale+')',transformOrigin:'top left'}} aria-label="خروجی آزمایشی"/>
      {editable&&selectedStep&&onLayout&&<MediaCanvas key={selectedStep.id} step={selectedStep} box={box} running={running} onLayout={onLayout}/>}
      {!running&&!editable&&<div className="cp-preview-idle"><Eye className="w-6 h-6"/><span>برای دیدن و شنیدن خروجی واقعی، پخش را بزنید.</span></div>}
    </div>
    <div className="flex flex-wrap gap-2">
      {running?<GlassButton type="button" onClick={stop}><Square className="w-4 h-4"/>توقف پخش</GlassButton>:<>
      <AmberButton type="button" disabled={pending||!steps.some(s=>s.enabled!==false)} onClick={()=>void play(steps)}><Play className="w-4 h-4"/>پخش کل زنجیره</AmberButton>
      <GlassButton type="button" disabled={pending||!selectedStep||selectedStep.enabled===false} onClick={()=>selectedStep&&void play([selectedStep])}>تست همین اکشن</GlassButton></>}
    </div>
    {editable&&selectedStep&&onLayout&&<MediaCanvasControls step={selectedStep} running={running} onLayout={onLayout}/>}
    <details className="glass-panel p-3 space-y-2 text-xs">
      <summary className="cursor-pointer">{donationAmount===undefined?'داده‌های آزمون (بدون خرج امتیاز)':'داده‌های آزمون (فقط محلی)'}</summary>
      <label className="block">نام بیننده<input className="glass-input w-full p-2" value={who} onChange={e=>setWho(e.target.value)}/></label>
      {donationAmount===undefined&&<label className="block">نام پاداش<input className="glass-input w-full p-2" value={reward} onChange={e=>setReward(e.target.value)}/></label>}
      <label className="block">{donationAmount===undefined?'متن درخواست':'پیام حمایت'}<input className="glass-input w-full p-2" value={input} onChange={e=>setInput(e.target.value)}/></label>
    </details>
    {note&&<p role="status" className="text-xs text-[var(--text-secondary)]">{note}</p>}
    {error&&<p role="alert" className="text-xs text-[var(--danger)]">{error}</p>}
  </section>;
}
