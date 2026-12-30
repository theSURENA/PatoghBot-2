import React,{useEffect,useRef,useState} from 'react';
import type {ActionStep} from '../../types/patogh';
import {stepSource} from './RedeemMediaInput';
import {BUILTIN_DURATIONS,suggestedDuration} from './mediaLayout';
import {formatFaNumber} from '../../utils/formatters';

export function MediaDuration({step,onPatch,onPending}:{step:ActionStep;onPatch:(patch:Partial<ActionStep>)=>void;onPending:(pending:boolean)=>void}) {
  const source=stepSource(step);
  const url=step.previewUrl || (source.kind==='upload'?'/api/redeem-media/'+source.value:source.kind==='url'&&/^https:\/\//i.test(source.value)?source.value:'');
  const key=source.kind+':'+source.value+':'+(step.previewUrl||'');
  const [metadata,setMetadata]=useState<{key:string;seconds:number|null;loading:boolean}>({key:'',seconds:null,loading:false});
  const current=useRef({step,key,onPatch});current.current={step,key,onPatch};
  useEffect(()=>{
    let active=true;
    const finish=(seconds:number|null)=>{
      if(!active||current.current.key!==key)return;
      setMetadata({key,seconds,loading:false});
      const suggestion=seconds===null?null:suggestedDuration(seconds);
      const c=current.current;
      if(suggestion!==null&&c.step.durationMode==='auto'&&c.step.durationSec!==suggestion)c.onPatch({durationSec:suggestion});
    };
    if(source.kind==='builtin'&&!step.previewUrl){finish(BUILTIN_DURATIONS[source.value]??null);return}
    if(!url){finish(null);return}
    setMetadata({key,seconds:null,loading:true});
    let media:HTMLMediaElement|undefined;
    const timeout=window.setTimeout(()=>{finish(null);cleanupMedia()},9500);
    const start=window.setTimeout(()=>{
      media=document.createElement(step.kind==='video'?'video':'audio');
      media.preload='metadata';
      media.onloadedmetadata=()=>{const d=media!.duration;finish(Number.isFinite(d)&&d>0?d:null);cleanupMedia();clearTimeout(timeout)};
      media.onerror=()=>{finish(null);cleanupMedia();clearTimeout(timeout)};
      media.src=url;
    },450);
    function cleanupMedia(){if(media){media.onloadedmetadata=null;media.onerror=null;media.removeAttribute('src');media.load();media=undefined}}
    return()=>{active=false;clearTimeout(start);clearTimeout(timeout);cleanupMedia()};
  },[key,step.kind,url]);
  const seconds=metadata.key===key?metadata.seconds:null;
  const loading=metadata.key===key&&metadata.loading;
  const suggestion=seconds===null?null:suggestedDuration(seconds);
  const automatic=step.durationMode==='auto';
  useEffect(()=>{onPending(automatic&&!!url&&(metadata.key!==key||loading));return()=>onPending(false)},[automatic,url,metadata.key,key,loading,onPending]);
  return <div className="sm:col-span-2 glass-panel p-3 space-y-2">
    <label className="block font-bold">مدت پخش (ثانیه)</label>
    <div className="pb-segmented flex-wrap" role="group" aria-label="روش تعیین مدت پخش">
      <button type="button" data-active={automatic} onClick={()=>onPatch({durationMode:'auto',...(suggestion!==null?{durationSec:suggestion}:{})})}>خودکار (پیشنهاد فایل)</button>
      <button type="button" data-active={!automatic} onClick={()=>onPatch({durationMode:'manual'})}>دستی</button>
    </div>
    <p className="text-[11px] text-[var(--text-secondary)]" role="status">{loading?'در حال تشخیص مدت رسانه…':suggestion!==null?'مدت رسانه: '+formatFaNumber(Number(seconds!.toFixed(2)))+' ثانیه'+(seconds!>60?' · سقف پخش فعلی ۶۰ ثانیه است.':''):'مدت فایل تشخیص داده نشد؛ زمان فعلی را می‌توانید دستی تنظیم کنید.'}</p>
    {suggestion!==null&&!automatic&&<button type="button" className="glass-btn px-2 py-1" onClick={()=>onPatch({durationMode:'auto',durationSec:suggestion})}>اعمال زمان پیشنهادی: {formatFaNumber(suggestion)} ثانیه</button>}
    <label className="flex items-center gap-2">زمان اجرا <input type="number" dir="ltr" aria-label="مدت پخش به ثانیه" className="glass-input p-2 w-24" min={.5} max={60} step="any" value={step.durationSec} onChange={e=>{const n=Number(e.target.value);if(Number.isFinite(n)&&n>=.5&&n<=60)onPatch({durationSec:n,durationMode:'manual'})}}/> ثانیه</label>
    <input type="range" aria-label="مدت پخش دستی" min={.5} max={60} step={.5} value={step.durationSec} onChange={e=>onPatch({durationSec:Number(e.target.value),durationMode:'manual'})} className="w-full accent-[var(--accent-ink)]"/>
    <p className="text-[11px] text-[var(--text-muted)]">زمان پیشنهادی همراه زنجیره ذخیره می‌شود و ترتیب اکشن‌های بعدی را حفظ می‌کند.</p>
  </div>;
}
