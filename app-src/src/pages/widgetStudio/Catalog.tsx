import { requestApi } from '../../api/client';
import React,{useState,useRef,useEffect} from 'react';
import { LayoutGrid, Layers, Search, X, Play, Download, Upload } from 'lucide-react';
import { registry, alerts, ruleFields, options, chime, settings,digits,type Config } from './registry';
import type {useStudio} from './useStudio';
type Studio=ReturnType<typeof useStudio>;
const widgets=Array.from(registry.values()) as any[];
const norm=(s:string)=>s.replaceAll('ي','ی').replaceAll('ك','ک').replace(/[آأ]/g,'ا').replace(/\s|‌/g,'').replace('الات','الرت').toLowerCase();

export function Gallery({studio:s,select}:{studio:Studio,select:(id:string)=>void}){
 const modal=useRef<HTMLDialogElement>(null);
 const [query,find]=useState(''),[group,filter]=useState('');
 const groups=[...new Set(widgets.map(w=>w.category))];
 const shown=widgets.filter(w=>(!group||w.category===group)&&norm(w.id+w.title+w.category).includes(norm(query)));
 function go(id:string){
 if(!s.dirty||confirm('تغییرات ذخیره‌نشده کنار گذاشته شوند؟')){modal.current?.close();select(id);}
 }
 return <div className="ws-gallery">
 <button disabled={s.busy} className="ws-button" onClick={()=>modal.current.showModal()}><LayoutGrid/>کاتالوگ ویجت‌ها</button>
 <button disabled={s.busy} className="ws-link" onClick={()=>go('scene')}><Layers/>ویرایش صحنه</button>
 <dialog ref={modal} aria-label="کاتالوگ ویجت‌ها" className="ws-library">
 <div className="ws-line"><h2>انتخاب ویجت</h2><button className="ws-link" aria-label="بستن" onClick={()=>modal.current.close()}><X/></button></div>
 <label className="ws-search"><Search/><input value={query} onChange={e=>find(e.target.value)} placeholder="جست‌وجو در ویجت‌ها…" /></label>
 <div className="ws-chips">{['',...groups].map(g=><button key={g} className="ws-button" aria-pressed={group===g} onClick={()=>filter(g)}>{g||'همه'}</button>)}</div>
 <div className="ws-cards">{shown.map(w=><button key={w.id} data-widget={w.id} onClick={()=>go(w.id)}>
 <span className="ws-art" data-name={w.category}><bdi>{w.id==='scene'?'لایه‌ها':w.id}</bdi><i/><i/><i/></span>
 <strong>{w.title}</strong><small>{w.category} · <bdi dir="ltr">{digits(w.width)} × {digits(w.height)}</bdi></small></button>)}</div>
 {!shown.length&&<button className="ws-link" onClick={()=>{filter('');find('')}}>نتیجه‌ای پیدا نشد. همهٔ قالب‌ها را ببین</button>}
 </dialog></div>
}

function UploadFile({audio,chosen,update}){
 const [message,setMessage]=useState(''),[uploading,setUploading]=useState(false);
 async function upload(f:File){
 if(!f)return;
 const kind=audio?'sound':f.type.startsWith('video/')?'video':'image';
 if(f.size>(kind==='video'?8:2)*1024*1024)return setMessage('حجم فایل بیش از حد مجاز است.');
 setUploading(true);
 try{
 const reader=new FileReader();
 const data=await new Promise<string>((resolve,reject)=>{reader.onerror=reject;reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.readAsDataURL(f)});
 const result=await requestApi<any>('/api/channel-points/media',{method:'POST',body:JSON.stringify({kind,mime:f.type,name:'رسانهٔ ویجت',data_base64:data})});
 if(!result.data?.media?.id)throw Error();
 update((audio?'':kind+':')+result.data.media.id);setMessage('فایل آماده است. تنظیمات را ذخیره کنید.');
 }catch{setMessage('بارگذاری ممکن نشد. نوع و اندازهٔ فایل را بررسی کنید.');}
 finally{setUploading(false)}
 }
 return <div><label>{audio?'صدای شخصی تا ۲ مگابایت':'تصویر تا ۲ یا ویدئو تا ۸ مگابایت'}<input disabled={uploading} type="file" accept={audio?'audio/mpeg,audio/ogg,audio/wav':'image/png,image/jpeg,image/gif,image/webp,video/mp4,video/webm'} onChange={e=>upload(e.target.files[0])}/></label>
 {chosen&&<button className="ws-link" onClick={()=>update('')}>برداشتن فایل</button>}<small>{uploading?'در حال بارگذاری…':message}</small></div>;
}
export function Fields({schema,values,patch}){
 return <>{Object.entries(schema).map(([key,spec]:[string,any])=>{
 const [label,value,min,max]=spec;
 const update=v=>patch({[key]:v});
 if(key==='media'||key==='audio')return <UploadFile key={key} audio={key==='audio'} chosen={values[key]} update={update}/>;
 if(key.endsWith('Color'))return <label key={key}>{label}<input type="color" value={values[key]||'#ffffff'} onChange={e=>update(e.target.value)}/><button className="ws-link" onClick={()=>update('')}>رنگ تم</button></label>;
 const prop={value:values[key],onChange:e=>update(e.target.value)};
 if(typeof value==='boolean')return <button key={key} className="ws-button" role="switch" aria-checked={values[key]} onClick={()=>update(!values[key])}>{label} · {values[key]?'روشن':'خاموش'}</button>;
 return <label key={key}>{label}
 {Array.isArray(value)?<select {...prop}>{value.map(v=><option key={v}>{v}</option>)}</select>:typeof value==='number'?
 <input type="number" dir="ltr" min={min} max={max} step={Number.isInteger(value)&&Number.isInteger(min)?1:.05} value={values[key]} onChange={e=>update(Number(e.target.value))} onBlur={()=>update(Math.min(max,Math.max(min,values[key])))}/>:
 min>300?<textarea {...prop} maxLength={min}/>:<input {...prop} maxLength={min}/>}
 </label>
 })}</>
}
export function Transfer({studio:s}:{studio:Studio}){
 const [error,setError]=useState('');
 const file=useRef<HTMLInputElement>(null);
 function download(){
 const link=document.createElement('a');
 const url=URL.createObjectURL(new Blob([JSON.stringify({kind:s.widget.id,config:s.draft},(k,v)=>k==='media'||k==='audio'?'':v,2)],{type:'application/json'}));
 link.href=url;link.download='patogh-'+s.widget.id+'.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),5000);
 }
 async function read(f:File){
 if(!f)return;
 try{
 if(f.size>120000)throw Error();
 const data=JSON.parse(await f.text());
 if(data.kind!==s.widget.id||!data.config)throw Error();
 const merged=settings(data.kind,{...s.draft,...data.config},true);
 if(!confirm('تنظیمات فایل و کد سفارشی احتمالی آن در پیش‌نمایش باز شود؟ فقط فایل مطمئن را وارد کنید.'))return;
 s.edit(merged);setError('');
 }catch{setError('فایل معتبر این ویجت را انتخاب کنید.')}
 }
 return <details><summary>انتقال تنظیمات</summary><p>فایل شامل متن و کد تنظیمات است. لینک خصوصی در فایل قرار نمی‌گیرد. قبل از ذخیره پیش‌نمایش را بررسی کنید.</p>
 <div className="ws-pair"><button className="ws-button" onClick={download}><Download/>خروجی</button><button className="ws-button" onClick={()=>file.current.click()}><Upload/>ورودی</button></div>
 <input ref={file} hidden type="file" accept=".json" onChange={e=>{read(e.target.files[0]);e.target.value=''}}/>{error&&<p role="alert">{error}</p>}</details>
}

function Dictation({onText}){
 const [active,setActive]=useState(false),ref=useRef<any>(null);
 const Speech=(window as any).SpeechRecognition||(window as any).webkitSpeechRecognition;
 useEffect(()=>()=>ref.current?.abort(),[]);
 if(!Speech?.available)return <p>تشخیص محلی گفتار در دسترس نیست. زیرنویس را دستی وارد کنید.</p>;
 return <button className="ws-button" onClick={async()=>{
 if(active){ref.current?.stop();return;}
 try{if(await Speech.available({langs:['fa-IR'],processLocally:true})!=='available')throw Error();
 const mic=ref.current=new Speech();mic.lang='fa-IR';mic.processLocally=true;mic.continuous=true;
 mic.onresult=e=>onText(e.results[e.results.length-1][0].transcript.slice(0,500));
 mic.onend=()=>setActive(false);mic.start();setActive(true);
 }catch{alert('بستهٔ گفتار فارسی روی دستگاه در دسترس نیست.')}
 }}>{active?'پایان شنیدن':'گفتار محلی با میکروفن'}</button>
}
export function Special({studio:s}:{studio:Studio}){
 const c=s.draft,o=c.options,k=s.widget.id;
 const patch=p=>s.edit({options:{...o,...p}});
 const type=s.eventType,rule=c.rules?.[type];
 const {sound,volume,filter,...specific}=options(k);
 delete specific.pixels;delete specific.board;delete specific.start;
 const step=(n:number)=>patch({count:Math.max(k==='W05'?-1e12:0,Math.min(1e12,o.count+n*(o.step||1)))});
 return <>
 {k==='W01'&&<>
 <label>رویداد آلرت<select value={type} onChange={e=>s.setEventType(e.target.value)}>{Object.keys(alerts).map(key=><option key={key} value={key}>{alerts[key][0]}</option>)}</select></label>
 <button className="ws-button" disabled={s.demo} onClick={()=>s.copy(false,true)}>کپی لینک فقط برای {alerts[type][0]}</button>
 <button className="ws-link" disabled={s.demo} onClick={()=>{if(confirm('لینک تکی این رویداد لغو شود؟')&&confirm('لینک قدیمی دیگر کار نخواهد کرد. لینک جدید بگیریم؟'))s.copy(true,true)}}>چرخش لینک تکی این رویداد</button>
 <details><summary>تنظیمات {alerts[type][0]}</summary><Fields schema={ruleFields(type)} values={rule} patch={p=>s.edit({rules:{...c.rules,[type]:{...rule,...p}}})}/></details>
 </>}
 <Fields schema={specific} values={o} patch={patch}/>
 {o.count!=null&&<div className="ws-pair"><button className="ws-button" onClick={()=>step(1)}>افزایش</button><button className="ws-button" onClick={()=>step(-1)}>کاهش</button></div>}
 {o.draw!=null&&<button className="ws-button" onClick={()=>patch({draw:Math.floor(Math.random()*1e9)})}>قرعهٔ تازه</button>}
 {o.start!=null&&<button className="ws-button" onClick={()=>patch({start:o.start?0:Date.now()})}>{o.start?'توقف و بازنشانی':'شروع زمان‌سنج'}</button>}
 {k==='W30'&&<Dictation onText={caption=>patch({caption})}/>}
 {o.pixels!=null&&<><div className="ws-pixels" dir="ltr">{Array.from({length:256},(_,i)=><button key={i} aria-label={'خانه '+i} aria-pressed={o.pixels[i]==='1'} onClick={()=>{const p=o.pixels.padEnd(256,'0').split('');p[i]=p[i]==='1'?'0':'1';patch({pixels:p.join('')});}}/>)}</div><button className="ws-link" onClick={()=>patch({pixels:''})}>پاک کردن بوم</button></>}
 {o.game==='دوز'&&<Board board={o.board} play={board=>patch({board})}/>}
 {k==='W32'&&<p>کد و سبک سفارشی را در زبانهٔ رفتار وارد کنید.</p>}
 {k==='W44'&&<p>{s.offline?'دسترسی به سرور قطع است':s.status?.connected?'منبع متصل است':'لینک را در منبع مرورگر باز کنید'} · {s.status?.queue?.stale?'صف را بررسی کنید':'رویداد منقضی ندارید'}</p>}
 {k==='W45'&&<p>از بخش انتقال تنظیمات در زبانهٔ دادهٔ هر ویجت، فایل آن را بگیرید و در همان ویجت روی پروفایل مقصد وارد کنید.</p>}
 <details open={k==='W42'}><summary>صدا و پالایش پیام</summary><Fields schema={{sound,volume,filter}} values={o} patch={patch}/><button className="ws-button" disabled={o.sound==='خاموش'} onClick={()=>chime(o.sound,o.volume)}><Play/>پیش‌شنیدن</button></details>
 </>
}
function Board({board,play}){
 const lines=['012','345','678','036','147','258','048','246'];
 const win=(b:string)=>lines.some(l=>b[l[0]]!=='-'&&b[l[0]]===b[l[1]]&&b[l[1]]===b[l[2]]);
 const move=(i:number)=>{
 const b=board.split('');b[i]='×';
 if(!win(b)){
 const empty=b.map((v,j)=>v==='-'?j:-1).filter(j=>j>=0);
 const at=empty.find(j=>win(b.map((v,k)=>k===j?'○':v)) )??empty.find(j=>win(b.map((v,k)=>k===j?'×':v)))??(empty.includes(4)?4:empty[0]);
 if(at!=null)b[at]='○';
 }
 play(b.join(''));
 };
 return <><div className="ws-board">{[...board].map((v,i)=><button key={i} className="ws-button" disabled={v!=='-'||win(board)} onClick={()=>move(i)}>{v==='-'?'·':v}</button>)}</div><button className="ws-link" onClick={()=>play('---------')}>{win(board)?'بازی تمام شد · ':''}شروع دوباره</button></>
}
