// Match Persian input with or without half-spaces, Arabic letter variants and English page IDs.
export function normalizeSearch(value:string):string {
  return value.normalize('NFKC').toLowerCase().replace(/[يى]/g,'ی').replace(/ك/g,'ک')
    .replace(/[\u064b-\u065f\u0670]/g,'').replace(/[\s\u200c\u200d_\-]+/g,'');
}
export function matchPaletteSearch(query:string,item:{id:string;label:string;sublabel:string;group:string}):boolean {
  const q=normalizeSearch(query);
  return [item.label,item.sublabel,item.group,item.id.replace(/^page-/, '')].some(v=>normalizeSearch(v).includes(q));
}
