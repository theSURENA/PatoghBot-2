import React,{useEffect,useState} from 'react';
import {contrastRatio,gradientCss,type GradientConfig} from './registry';
import {hexToRgb,normalizeHex} from '../../../../public/widget-engine/format.mjs';
import './gradient-controls.css';

const sixHex=/^#?[0-9a-f]{6}$/i;
const toHex=(value:string,fallback='#2A5C42')=>normalizeHex(value,fallback);
const asHex=(value:string)=>('#'+value.replace(/^#/,'')).toUpperCase();

export function HexColorControl({label,displayLabel,value,onChange}:{label:string;displayLabel?:string;value:string;onChange:(color:string)=>void}){
  const normalized=toHex(value);
  const [input,setInput]=useState(normalized);
  useEffect(()=>setInput(normalized),[normalized]);
  const invalid=!sixHex.test(input.trim());
  function commit(){
    if(invalid){setInput(normalized);return;}
    const next=asHex(input.trim());setInput(next);
    if(next!==normalized)onChange(next);
  }
  return <div className="ws-hex-color">
    <label className="ws-hex-swatch">
      <span>{displayLabel||label}</span>
      <input type="color" aria-label={label+' انتخاب رنگ'} value={normalized} onChange={e=>{const color=e.target.value.toUpperCase();setInput(color);onChange(color);}}/>
    </label>
    <input aria-label={label+' کد HEX'} dir="ltr" className="ws-hex-code" value={input} spellCheck={false} maxLength={7}
      aria-invalid={invalid} title={invalid?'کد شش‌رقمی HEX معتبر وارد کنید.':'کد HEX؛ Enter برای ثبت'}
      onChange={e=>setInput(e.target.value)} onBlur={commit}
      onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();e.currentTarget.blur();}if(e.key==='Escape'){setInput(normalized);}}}/>
  </div>;
}

export function stops(grad:GradientConfig|null|undefined,fallback:string){
  return grad?.enabled ? [grad.from,grad.middle,grad.to].filter((v):v is string=>!!v) : [fallback];
}
// Sample intermediate shades, not just endpoints. For transparent backgrounds
// the real camera/game underneath still affects contrast; that's explained in the UI.
function samples(values:string[]){
  if(values.length<2)return values;
  const result:string[]=[];
  for(let i=1;i<values.length;i++){
    const a=hexToRgb(values[i-1]),b=hexToRgb(values[i]);
    for(let step=0;step<=8;step++){
      const mix=(x:number,y:number)=>Math.round(x+(y-x)*step/8).toString(16).padStart(2,'0');
      result.push('#'+mix(a.r,b.r)+mix(a.g,b.g)+mix(a.b,b.b));
    }
  }
  return result;
}
export function minimumContrast(backgrounds:string[],foregrounds:string[]){
  return Math.min(...samples(backgrounds).flatMap(bg=>samples(foregrounds).map(fg=>contrastRatio(bg,fg))));
}
export function readableText(backgrounds:string[]){
  return ['#101018','#FFFFFF'].sort((a,b)=>minimumContrast(backgrounds,[b])-minimumContrast(backgrounds,[a]))[0];
}

const directionPresets=[{angle:90,label:'افقی'},{angle:180,label:'عمودی'},{angle:135,label:'مورب'}];

export function GradientControls({label,value,onChange,palette,solid,note}:{label:string;value:GradientConfig;onChange:(value:GradientConfig)=>void;palette:[string,string,string?];solid:string;note?:string}){
  const current={...value,angle:((value.angle%360)+360)%360};
  const patch=(next:Partial<GradientConfig>)=>onChange({...current,...next});
  const [from,to,third]=palette;
  const resetPalette=()=>patch({from:toHex(from),to:toHex(to),middle:third?toHex(third):null,fromOpacity:100,middleOpacity:100,toOpacity:100});
  const alpha=(key:'fromOpacity'|'middleOpacity'|'toOpacity',name:string)=>{
    const transparency=100-(value[key]??100);
    return <label className="ws-gradient-alpha"><span>{name}<b dir="ltr">{transparency}%</b></span><input type="range" min={0} max={100} step={1} value={transparency} aria-label={label+' شفافیت '+name} onChange={e=>patch({[key]:100-Number(e.target.value)})}/></label>;
  };
  return <section className="ws-gradient-control" aria-label={label}>
    <div className="ws-gradient-heading">
      <strong>{label}</strong>
      <div className="ws-gradient-modes" role="group" aria-label={label+' نوع'}>
        <button type="button" aria-pressed={!value.enabled} onClick={()=>patch({enabled:false})}>تک‌رنگ</button>
        <button type="button" aria-pressed={value.enabled} onClick={()=>patch({enabled:true})}>گرادیان</button>
      </div>
    </div>
    <div className="ws-gradient-preview" aria-label={label+' پیش‌نمایش'}><div style={{background:gradientCss(value)||toHex(solid)}}/></div>
    {value.enabled&&<>
      <div className="ws-gradient-stops">
        <HexColorControl label={label+' شروع'} displayLabel="شروع" value={value.from} onChange={from=>patch({from})}/>
        {value.middle&&<HexColorControl label={label+' میانی'} displayLabel="میانی" value={value.middle} onChange={middle=>patch({middle})}/>}
        <HexColorControl label={label+' پایان'} displayLabel="پایان" value={value.to} onChange={to=>patch({to})}/>
      </div>
      <div className="ws-gradient-alpha-group"><strong>شفافیت رنگ‌ها</strong><small>۰٪ مات · ۱۰۰٪ کاملاً شفاف</small>{alpha('fromOpacity','شروع')}{value.middle&&alpha('middleOpacity','میانی')}{alpha('toOpacity','پایان')}</div>
      <div className="ws-gradient-actions">
        <button type="button" className="ws-button" onClick={()=>patch({middle:value.middle?null:toHex(third||value.to),...(value.middleOpacity!==undefined?{middleOpacity:100}:{})})}>{value.middle?'حذف رنگ میانی':'+ رنگ میانی'}</button>
        <button type="button" className="ws-button" onClick={()=>patch({from:value.to,to:value.from,fromOpacity:value.toOpacity??100,toOpacity:value.fromOpacity??100})}>⇄ جابه‌جایی</button>
        <button type="button" className="ws-button" onClick={resetPalette}>پالت فعلی</button>
      </div>
      <label className="ws-gradient-angle">
        <span>زاویهٔ گرادیان <b dir="ltr">{current.angle}°</b></span>
        <input type="range" min={0} max={359} step={1} value={current.angle} onChange={e=>patch({angle:Number(e.target.value)})} aria-label={label+' زاویه'}/>
      </label>
      <div className="ws-gradient-directions" role="group" aria-label={label+' جهت‌های سریع'}>
        {directionPresets.map(item=><button type="button" key={item.angle} className="ws-chip" aria-pressed={current.angle===item.angle} onClick={()=>patch({angle:item.angle})}>{item.label}</button>)}
      </div>
    </>}
    {note&&<small className="ws-gradient-note">{note}</small>}
  </section>;
}
