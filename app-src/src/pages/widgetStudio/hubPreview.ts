// The catalogue is a showroom, not a saved source. Only supported built-in
// designs are sampled, using a stable, heterogeneous deck for each widget.
type PreviewTheme = {id:string;nameFa?:string;group?:string;family?:string;gaming?:boolean;companion?:boolean;isCustom?:boolean};
const seedOf = (kind:string) => Array.from(kind).reduce((n,c)=>Math.imul(n^c.charCodeAt(0),16777619)>>>0,2166136261);
export const hubInterval = (kind:string) => 5000+seedOf(kind)%3001;
export function hubThemeDeck<T extends PreviewTheme>(kind:string, themes:T[], preferred?:string):T[] {
  const available=[...new Map(themes.filter(t=>!t.isCustom).map(t=>[t.id,t])).values()];
  if(!available.length)return [];
  const seed=seedOf(kind);
  const rotate=(a:T[],n:number)=>a.length?a[n%a.length]:undefined;
  const modern=available.filter(t=>t.group!=='پالت‌های قدیمی');
  const pool=modern.length?modern:available;
  const art=pool.filter(t=>t.family==='art');
  const first=available.find(t=>t.id===preferred)||rotate(art.length?art:pool,seed);
  const picks:T[]=first?[first]:[];
  // Keep the silhouettes and materials different, not merely alternate hues.
  const key=(t:T)=>[t.gaming?'gaming':t.companion?'illustrated':t.family||'',t.group].join(':');
  const take=(list:T[],n:number)=>{
    const remaining=list.filter(t=>!picks.some(p=>p.id===t.id));
    const diverse=remaining.filter(t=>!picks.some(p=>key(p)===key(t)));
    const next=rotate(diverse.length?diverse:remaining,n);
    if(next)picks.push(next);
  };
  take(art,seed+7);
  take(pool.filter(t=>t.gaming||t.companion),seed+11);
  take(pool.filter(t=>t.family!=='art'),seed+13);
  take(pool,seed+19);
  return picks.slice(0,5);
}
export const hubPreviewKindsWithoutTheme=['W16','W31'];
