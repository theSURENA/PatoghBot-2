// One primary collection per design. Substyles are derived only from the chosen collection.
export const themeCollections = [
  ['all','همهٔ تم‌ها'], ['gaming','گیمینگ'],
  ['minimal','ساده و مینیمال'], ['illustrated','تصویری و کاراکتری'],
  ['studio','استودیو و هنری'], ['personal','تم‌های من'], ['legacy','آرشیو'],
] as const;
export type ThemeCollection = typeof themeCollections[number][0];
export function themeCollection(t:any):ThemeCollection {
  if(t.isCustom)return 'personal';
  if(t.group==='پالت‌های قدیمی')return 'legacy';
  if(t.gaming)return 'gaming';
  if(t.companion)return 'illustrated';
  if(['ساده','مینیمال'].includes(t.group))return 'minimal';
  return 'studio';
}
export function collectionThemes(themes:any[],collection:ThemeCollection):any[] {
  const unique=[...new Map(themes.map(t=>[t.id,t])).values()];
  return collection==='all'?unique:unique.filter(t=>themeCollection(t)===collection);
}
