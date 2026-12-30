const styles = [
  [100,'Thin'],[200,'ExtraLight'],[300,'Light'],[400,'Regular'],[500,'Medium'],
  [600,'SemiBold'],[700,'Bold'],[800,'ExtraBold'],[900,'Black'],
];
export const FONT_GROUPS = [{id:'persian',nameFa:'قلم‌های فارسی نصب‌شده'}];
export const FONTS = [
  {id:'inherit',nameFa:'دست‌خط',family:'Patogh Dastkhat',group:'persian',styles,faces:[['100 900','Dastkhat-widget.woff2']]},
  {id:'Vazirmatn',nameFa:'وزیرمتن',family:'Patogh Vazirmatn',group:'persian',styles:[styles[3],styles[8]],faces:[['400','Vazirmatn-Regular.woff2'],['900','Vazirmatn-Black.woff2']]},
  {id:'Estedad',nameFa:'استعداد',family:'Patogh Estedad',group:'persian',styles,faces:[['100 900','Estedad-Variable.woff2']]},
  {id:'Lalezar',nameFa:'لاله‌زار',family:'Patogh Lalezar',group:'persian',styles:[styles[3]],faces:[['400','Lalezar-Regular.woff2']]},
  {id:'Noto Sans Arabic',nameFa:'نوتو عربی',family:'Patogh Noto Sans Arabic',group:'persian',styles,faces:[['100 900','NotoSansArabic-Variable.woff2']]},
];
// Saved source IDs stay valid, but unavailable/Latin-only choices never appear or fetch remotely.
export const FONT_IDS = [...FONTS.map(f=>f.id),'Dastkhat','Baloo Bhaijaan 2','Rubik','Press Start 2P','Silkscreen','VT323','Bebas Neue','Bungee','Anton','Oswald','Rubik Glitch','Orbitron','Audiowide','Chakra Petch','Space Mono','Fredoka','Righteous','Playfair Display','Inter'];
export function getFontDef(id='inherit') {
  return FONTS.find(f=>f.id===id) || (id==='Dastkhat'?FONTS[0]:FONTS[1]);
}
export function fontWeight(id,weight=700) {
  const target=Number.isFinite(+weight)&&+weight>0?+weight:700;
  return Number(getFontDef(id).styles.reduce((a,b)=>Math.abs(+b[0]-target)<Math.abs(+a[0]-target)?b:a)[0]);
}
export function cssFontStack(id='inherit') {
  const family=getFontDef(id).family;
  return "'"+family+"', 'Dastkhat', 'Vazirmatn', sans-serif";
}
const prepared=new WeakMap();
export function ensureFont(id,targetDoc=globalThis.document,weight=400) {
  const def=getFontDef(id), fonts=targetDoc?.fonts, win=targetDoc?.defaultView;
  if(!fonts||!win?.FontFace||!win.fetch)return Promise.resolve(false);
  const w=fontWeight(id,weight);
  const [descriptor,file]=def.faces.find(([range])=>range==='100 900'||+range===w);
  let pending=prepared.get(targetDoc);
  if(!pending){pending=new Map();prepared.set(targetDoc,pending);}
  const key=def.family+file;
  if(!pending.has(key))pending.set(key,(async()=>{
    try{
      const response=await win.fetch('/fonts/'+file);
      if(!response.ok)throw Error('font not available');
      const face=new win.FontFace(def.family,await response.arrayBuffer(),{weight:descriptor,display:'swap'});
      await face.load();
      fonts.add(face);
      return face.status==='loaded';
    }catch{pending.delete(key);return false;}
  })());
  return pending.get(key);
}
