import React, { useEffect, useRef, useState } from 'react';
import { Upload, Music2, Link2, FolderOpen } from 'lucide-react';
import type { ActionStep, RedeemMediaSource } from '../../types/patogh';
import { requestApi } from '../../api/client';
import { GlassButton } from '../ui/GlassPrimitives';

const FORMATS = {
  sound: { accept: '.mp3,.ogg,.wav,.m4a,.webm,audio/mpeg,audio/ogg,audio/wav,audio/mp4,audio/webm,audio/x-m4a,audio/x-wav', max: 2,
    extensions: { mp3:'audio/mpeg', ogg:'audio/ogg', wav:'audio/wav', m4a:'audio/mp4', webm:'audio/webm' }, label:'MP3، OGG، WAV، M4A، WebM' },
  image: { accept: '.png,.jpg,.jpeg,.gif,.webp,image/png,image/jpeg,image/gif,image/webp', max: 2,
    extensions: { png:'image/png', jpg:'image/jpeg', jpeg:'image/jpeg', gif:'image/gif', webp:'image/webp' }, label:'PNG، JPG، GIF، WebP' },
  video: { accept: '.mp4,.webm,video/mp4,video/webm', max: 8,
    extensions: { mp4:'video/mp4', webm:'video/webm' }, label:'MP4، WebM' },
};
const SOUNDS = {ding:'زنگ',pop:'پاپ',coin:'سکه',fanfare:'پیروزی',alert:'هشدار',chime:'آوای کوتاه'};
export type MediaRow = {id:string; kind:string; mime:string; name:string; size:number; url?:string};

export function mediaKind(step: ActionStep) {
  return step.kind === 'audio' ? 'sound' : step.kind === 'image' || step.kind === 'video' ? step.kind : null;
}
export function stepSource(step: ActionStep): RedeemMediaSource {
  if (step.source) return step.source;
  if (step.original?.source?.value === step.content) return step.original.source;
  return { kind: step.kind === 'audio' && !/^https:\/\//.test(step.content) ? 'builtin' : 'url', value: step.content };
}
export function mediaInfo(kind: 'sound'|'image'|'video', file: Pick<File,'name'|'type'|'size'>) {
  const format = FORMATS[kind];
  const ext = file.name.split('.').at(-1)?.toLowerCase() || '';
  const fallback = (format.extensions as Record<string,string>)[ext];
  // For voice notes, some browsers report application/octet-stream or
  // video/webm even though the file is a WebM audio container.
  let mime = !file.type || file.type === 'application/octet-stream' ||
    (kind === 'sound' && file.type === 'video/webm') ? fallback : file.type.toLowerCase();
  if(kind==='sound'&&mime==='audio/m4a')mime='audio/mp4';
  if (!mime || !format.accept.split(',').includes(mime)) throw Error('فرمت فایل با نوع اکشن سازگار نیست.');
  if (file.size <= 0) throw Error('فایل خالی است.');
  if (file.size > format.max * 1024 * 1024) throw Error('حجم فایل از سقف ' + format.max.toLocaleString('fa') + ' مگابایت بیشتر است.');
  return mime;
}
function readData(file:File):Promise<string> {
  return new Promise((resolve,reject) => {
    const reader=new FileReader();
    reader.onerror=()=>reject(Error('خواندن فایل انجام نشد.'));
    reader.onload=()=>resolve(String(reader.result).split(',')[1] || '');
    reader.readAsDataURL(file);
  });
}
export function RedeemMediaInput({step,demo,onPatch,onBusy,uploadOnly=false,autoDuration=false}:{
  step:ActionStep; demo:boolean; onPatch:(p:Partial<ActionStep>)=>void; onBusy?:(busy:boolean)=>void;uploadOnly?:boolean;autoDuration?:boolean
}) {
  const kind=mediaKind(step)!;
  const format=FORMATS[kind];
  const source=stepSource(step);
  const [mode,setMode]=useState(uploadOnly || step.previewUrl ? 'upload' : source.kind);
  const [library,setLibrary]=useState<MediaRow[]>([]);
  const [busy,setBusy]=useState(false), [error,setError]=useState(''), [notice,setNotice]=useState('');
  const [refresh,setRefresh]=useState(0);
  const [libraryOpen,setLibraryOpen]=useState(false);
  const [libraryError,setLibraryError]=useState('');
  const fileRef=useRef<HTMLInputElement>(null);
  const mounted=useRef(true);
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false}},[]);
  useEffect(()=>{
    if (demo || !libraryOpen && source.kind !== 'upload') return;
    let active=true;
    void requestApi<{items:MediaRow[]}>('/api/channel-points/media',{cache:'no-store'}).then(r=>{
      if(!active)return;
      if(r.ok && Array.isArray(r.data?.items)){setLibrary(r.data.items.filter(x=>x.kind===kind));setLibraryError('')}
      else setLibraryError(r.error || 'دریافت فایل‌های کانال انجام نشد.');
    });
    return()=>{active=false};
  },[kind,demo,libraryOpen,refresh,source.kind]);
  function choose(next:RedeemMediaSource,previewUrl?:string) {
    onPatch({source:next,content:next.value,previewUrl,...(autoDuration&&kind!=='image'&&step.durationMode!=='manual'?{durationMode:'auto' as const}:{})});setMode(next.kind);setError('');setNotice('');
  }
  async function upload(file?:File) {
    if (!file || busy) return;
    setError('');setNotice('');
    let mime:string;
    try{mime=mediaInfo(kind,file)}catch(e){setError((e as Error).message);return}
    setBusy(true);onBusy?.(true);
    try {
      const data=await readData(file);
      if(demo) {
        if(mounted.current){choose({kind:'url',value:''},'data:'+mime+';base64,'+data);setMode('upload');setNotice('فایل فقط برای پیش‌نمایش این محیط آزمایشی آماده است.')}
        return;
      }
      const result=await requestApi<{media:MediaRow}>('/api/channel-points/media',{method:'POST',
        body:JSON.stringify({kind,mime,name:file.name,data_base64:data})});
      if(!result.ok || !result.data?.media?.id || !/^[0-9a-f]{32}$/.test(result.data.media.id)) throw Error(result.error || 'بارگذاری فایل تأیید نشد.');
      // Verify the channel's own library can read the newly persisted file.
      const saved=await requestApi<{items:MediaRow[]}>('/api/channel-points/media',{cache:'no-store'});
      const row=saved.data?.items?.find(x=>x.id===result.data!.media.id && x.kind===kind && x.size===file.size);
      if(!saved.ok || !row) throw Error(saved.error || 'فایل بارگذاری شد اما بازخوانی آن تأیید نشد.');
      if(mounted.current){choose({kind:'upload',value:row.id});setLibrary(saved.data!.items.filter(x=>x.kind===kind));setNotice('فایل آماده است؛ زنجیره را ذخیره کنید.');setRefresh(n=>n+1)}
    }catch(e){if(mounted.current)setError((e as Error).message || 'بارگذاری انجام نشد.')}
    finally{if(mounted.current){setBusy(false);if(fileRef.current)fileRef.current.value=''}onBusy?.(false)}
  }
  const picked=library.find(x=>x.id===source.value);
  return <section className="space-y-2 sm:col-span-2" aria-label="منبع رسانه">
    <div className="pb-segmented flex-wrap" role="group" aria-label="روش انتخاب رسانه">
      {kind==='sound'&&!uploadOnly&&<button type="button" data-active={mode==='builtin'} disabled={busy} onClick={()=>choose({kind:'builtin',value:'ding'})}><Music2 className="w-4 h-4"/>صداهای آماده</button>}
      <button type="button" data-active={mode==='upload'} disabled={busy} onClick={()=>{setMode('upload');setLibraryOpen(true)}}><Upload className="w-4 h-4"/>فایل از دستگاه</button>
      {!uploadOnly&&<button type="button" data-active={mode==='url'} disabled={busy} onClick={()=>{if(source.kind!=='url'||step.previewUrl)choose({kind:'url',value:''});else setMode('url')}}><Link2 className="w-4 h-4"/>لینک مستقیم</button>}
    </div>
    {mode==='builtin' && kind==='sound' && <label className="block">صدای آماده<select aria-label="صدای آماده" className="glass-input w-full px-3 py-2" value={source.kind==='builtin'?source.value:'ding'} onChange={e=>choose({kind:'builtin',value:e.target.value})}>{Object.entries(SOUNDS).map(([v,n])=><option key={v} value={v}>{n}</option>)}</select></label>}
    {mode==='url'&&<label className="block">لینک مستقیم HTTPS<input dir="ltr" type="url" aria-label="لینک مستقیم رسانه" className="glass-input w-full px-3 py-2" value={source.kind==='url'?source.value:''} placeholder="https://…" onChange={e=>choose({kind:'url',value:e.target.value})}/></label>}
    {mode==='upload'&&<div className="glass-panel p-3 space-y-3">
      <label className="glass-btn inline-flex items-center gap-2 font-bold cursor-pointer px-4 py-2 rounded-xl focus-within:ring-2" aria-disabled={busy}><Upload className="w-4 h-4"/>انتخاب فایل محلی
        <input ref={fileRef} disabled={busy} type="file" accept={format.accept} className="sr-only" onChange={e=>void upload(e.target.files?.[0])}/>
      </label>
      <p className="text-[var(--text-muted)]">{format.label} · حداکثر {format.max.toLocaleString('fa')} مگابایت. {demo?'در پیش‌نمایش آزمایشی فایل ارسال نمی‌شود.':'فایل برای پخش روی OBS ذخیره می‌شود؛ هر کسی که لینک فایل را داشته باشد می‌تواند آن را ببیند؛ فایل خصوصی انتخاب نکنید.'}</p>
      {!demo&&<><GlassButton type="button" disabled={busy} onClick={()=>{setLibraryOpen(v=>!v);setRefresh(n=>n+1)}}><FolderOpen className="w-4 h-4"/>کتابخانهٔ فایل‌های کانال</GlassButton>
      {libraryOpen&&<div className="max-h-40 overflow-auto grid gap-1">
        {libraryError?<p role="alert">{libraryError}</p>:library.length?library.map(row=><button key={row.id} type="button" className="glass-panel p-2 text-start break-words" disabled={busy} onClick={()=>choose({kind:'upload',value:row.id})}>{row.name || 'فایل بدون نام'} · {Math.ceil(row.size/1024).toLocaleString('fa')} کیلوبایت</button>):<small>فایلی از این نوع پیدا نشد.</small>}
      </div>}</>}
    </div>}
    {((source.kind==='upload'&&source.value)||step.previewUrl)&&<p className="text-[var(--accent-ink)] break-all">{picked?.name || (step.previewUrl?'فایل آزمایشی محلی':'فایل انتخاب‌شدهٔ کانال')}</p>}
    {busy&&<p role="status">در حال بارگذاری و بررسی فایل…</p>}{notice&&<p role="status">{notice}</p>}{error&&<p role="alert" className="text-[var(--danger)]">{error}</p>}
  </section>;
}
