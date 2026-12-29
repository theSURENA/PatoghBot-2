// Display choices are independent of palette, chat moderation and OBS source dimensions.
export const flows = {
  reply:['گفت‌وگو','حباب از دو طرف'],
  rail:['خط زمان','رشد شاخه از نقطهٔ اتصال'],
  strip:['افقی','ورود از کنار و عقب رفتن صف'],
  code:['کنسول','نمایان شدن واژه‌ها از راست'],
  focus:['پیام آخر','تمرکز روی تازه‌ترین پیام'],
  comic:['کمیک','فرود ضربه‌ای و جهش کوتاه'],
  label:['برچسب','اول نام، بعد متن'],
  clear:['بدون قاب','محو نرم روی تصویر'],
  ticket:['برگه','باز شدن از لبهٔ بالا'],
};
const families={
  reply:'post duel abyss spirit bloom orbit kawaii-pastel pastel-cloud',
  rail:'beacon zone rune rank tide neon-purple cyber-owl',
  strip:'pit lan broadcast spectrum',
  code:'ops lab desktop console arcade-terminal',
  focus:'vault solar noir moon star-dream',
  comic:'impact shonen ember pixel neobrutal retro-90s',
  label:'clutch protocol blizzard guild vector rpm',
  clear:'voice line mirage santur',
  ticket:'obsidian zur ronin storm folio paper ticket tape',
};
const byKey=Object.fromEntries(Object.entries(families).flatMap(([flow,keys])=>keys.split(' ').map(k=>[k,flow])));
export function flowFor(theme,choice){
  if(choice==='original')return '';
  if(Object.hasOwn(flows,choice))return choice;
  return byKey[String(theme).replace(/^(art-game-|art-|studio-)/,'')]||'';
}
export const simpleBars = {
  slim:['خط باریک','عنوان و مبلغ بالای خط','73EAC0'],
  capsule:['کپسول','پیشرفت پیوسته با دو سر گرد','9ABFFF'],
  flat:['تخت','نوار یک‌دست و گوشه‌های صاف','71E989'],
  ribbonbar:['راه‌راه','نوار با بافت مورب آرام','F8BD73'],
  splitbar:['دو خط','دو مسیر باریک با فاصله','F4ACD7'],
};
