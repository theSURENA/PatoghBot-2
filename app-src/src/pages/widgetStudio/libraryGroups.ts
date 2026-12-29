// One primary collection per design. Substyles are derived only from the chosen collection.
export const themeCollections = [
  ['recommended','پیشنهادی'], ['all','همهٔ تم‌ها'], ['gaming','گیمینگ'],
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
const recommendations:Record<string,string[]> = {
  W09:['art-post','art-game-clutch','art-voice','studio-line','art-game-ops','art-game-ember','art-game-ronin','studio-broadcast','art-cherry'],
  W38:['art-post','art-game-beacon','art-voice','studio-line','art-game-pit','art-game-blizzard','art-game-ronin','studio-broadcast','art-ribbon'],
  W05:['art-slim','art-capsule','art-arcgoal','art-game-ember','art-flat','art-wavegoal','art-game-solar','art-splitbar','studio-line'],
  W01:['art-game-clutch','studio-broadcast','art-game-ember','art-cherry','art-game-ronin','studio-line','art-game-blizzard','studio-ruby','art-luna'],
};
export function recommendedThemes(kind:string,themes:any[]):any[] {
  const suitable=themes.filter(t=>!['legacy','personal'].includes(themeCollection(t)));
  const ids=recommendations[kind.startsWith('W05')?'W05':kind]||[];
  const result=ids.map(id=>suitable.find(t=>t.id===id)).filter(Boolean);
  for(const key of ['minimal','studio','gaming','illustrated'] as const){
    const t=suitable.find(t=>themeCollection(t)===key&&!result.some(v=>v.id===t.id));
    if(t&&result.length<9)result.push(t);
  }
  for(const t of suitable){if(result.length>=9)break;if(!result.some(v=>v.id===t.id))result.push(t)}
  return result;
}
export function collectionThemes(kind:string,themes:any[],collection:ThemeCollection,searching:boolean):any[] {
  if(collection==='recommended'&&!searching)return recommendedThemes(kind,themes);
  if(collection==='recommended'&&searching)return themes;
  if(collection==='all')return themes.filter(t=>themeCollection(t)!=='legacy');
  return themes.filter(t=>themeCollection(t)===collection);
}
