import React,{useRef} from 'react';
import type {ActionStep,RedeemMediaLayout} from '../../types/patogh';
import {stepSource} from './RedeemMediaInput';
import {boundMediaLayout,defaultMediaLayout} from './mediaLayout';

export function MediaCanvas({step,box,running,onLayout}:{step:ActionStep;box:React.RefObject<HTMLDivElement|null>;running:boolean;onLayout:(layout:RedeemMediaLayout|null)=>void}) {
  const rect=step.mediaLayout??defaultMediaLayout(step);
  const gesture=useRef<{pointer:number;startX:number;startY:number;w:number;h:number;rect:RedeemMediaLayout;resize:boolean}|null>(null);
  const source=stepSource(step);
  const url=step.previewUrl||(source.kind==='upload'&&source.value?'/api/redeem-media/'+source.value:source.kind==='url'&&/^https:\/\//i.test(source.value)?source.value:'');
  const apply=(next:RedeemMediaLayout)=>onLayout(boundMediaLayout(next));
  function begin(e:React.PointerEvent<HTMLElement>,resize:boolean){
    if(running||e.button!==0||!box.current)return;
    const bounds=box.current.getBoundingClientRect();
    if(!bounds.width||!bounds.height)return;
    e.preventDefault();e.stopPropagation();e.currentTarget.setPointerCapture(e.pointerId);
    gesture.current={pointer:e.pointerId,startX:e.clientX,startY:e.clientY,w:bounds.width,h:bounds.height,rect:{...rect},resize};
  }
  function move(e:React.PointerEvent<HTMLElement>){
    const g=gesture.current;if(!g||g.pointer!==e.pointerId)return;
    const dx=(e.clientX-g.startX)/g.w*100,dy=(e.clientY-g.startY)/g.h*100;
    if(!g.resize){apply({...g.rect,x:g.rect.x+dx,y:g.rect.y+dy});return}
    {
      const sw=(g.rect.width+dx)/g.rect.width,sh=(g.rect.height+dy)/g.rect.height;
      const factor=Math.min((100-g.rect.x)/g.rect.width,(100-g.rect.y)/g.rect.height,Math.max(2/g.rect.width,2/g.rect.height,Math.abs(sw-1)>Math.abs(sh-1)?sw:sh));
      apply({...g.rect,width:g.rect.width*factor,height:g.rect.height*factor});
    }
  }
  function end(){gesture.current=null}
  const handlers={onPointerMove:move,onPointerUp:end,onPointerCancel:end,onLostPointerCapture:end};
  const style:React.CSSProperties={left:rect.x+'%',top:rect.y+'%',width:rect.width+'%',height:rect.height+'%'};
  return <>
    {!running&&<div className="cp-media-box" style={style} role="group" aria-label="موقعیت رسانه روی بوم" onPointerDown={e=>begin(e,false)} {...handlers}>
      {url?(step.kind==='video'?<video key={url} src={url} muted playsInline preload="metadata" style={{objectFit:rect.fit}}/>:<img key={url} src={url} alt="" style={{objectFit:rect.fit}}/>):<span className="cp-media-placeholder">رسانه</span>}
      {!step.mediaLayout&&<span className="cp-media-suggested">قاب پیشنهادی</span>}
      <button type="button" className="cp-media-resize" aria-label="تغییر اندازه رسانه" onPointerDown={e=>begin(e,true)} {...handlers}/>
    </div>}
  </>;
}

export function MediaCanvasControls({step,running,onLayout}:{step:ActionStep;running:boolean;onLayout:(layout:RedeemMediaLayout|null)=>void}){
  const rect=step.mediaLayout??defaultMediaLayout(step);
  const apply=(next:RedeemMediaLayout)=>onLayout(boundMediaLayout(next));
  return <fieldset disabled={running} className="glass-panel p-3 text-xs space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-2"><strong>چیدمان آزاد روی بوم</strong><button type="button" className="glass-btn p-2" onClick={()=>onLayout(null)}>بازگشت به اندازهٔ پیش‌فرض</button></div>
    {!step.mediaLayout&&<p className="text-[11px] text-[var(--text-secondary)]">قاب پیشنهادی است؛ برای استفاده از آن، اعمال کنید یا رسانه را روی بوم بکشید. <button type="button" className="glass-btn px-2 py-1" onClick={()=>apply(rect)}>اعمال قاب پیشنهادی</button></p>}
    <div className="grid grid-cols-2 gap-2">
      {([['x','از چپ',1920],['y','از بالا',1080],['width','عرض',1920],['height','ارتفاع',1080]] as const).map(([field,label,base])=><label key={field}>{label} (px)<input aria-label={label+' رسانه'} dir="ltr" type="number" className="glass-input w-full p-2" min={field==='width'||field==='height'?Math.ceil(base*.02):0} max={base} step={1} value={Math.round(rect[field]*base/100)} onChange={e=>{if(e.target.value==='')return;const value=Number(e.target.value);if(Number.isFinite(value))apply({...rect,[field]:value/base*100})}}/></label>)}
    </div>
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" className="glass-btn p-2" onClick={()=>apply({...rect,x:(100-rect.width)/2,y:(100-rect.height)/2})}>وسط بوم</button>
      <button type="button" className="glass-btn p-2" onClick={()=>apply({x:0,y:0,width:100,height:100,fit:rect.fit})}>تمام بوم</button>
      <label>نحوهٔ نمایش<select aria-label="نحوه نمایش رسانه" className="glass-input p-2 mx-1" value={rect.fit} onChange={e=>apply({...rect,fit:e.target.value as RedeemMediaLayout['fit']})}><option value="contain">حفظ نسبت تصویر</option><option value="cover">پر کردن قاب (برش)</option></select></label>
    </div>
    <p className="text-[11px] text-[var(--text-secondary)]">گوشهٔ قاب را برای تغییر اندازه با حفظ نسبت بکشید. برای عرض و ارتفاع مستقل از ورودی‌ها استفاده کنید. در OBS ابعاد منبع مرورگر را ۱۹۲۰ × ۱۰۸۰ و موقعیت را صفر بگذارید.</p>
  </fieldset>
}
