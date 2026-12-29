// A render-only W01 snapshot. Never import source URLs, account settings,
// subscriptions, custom scripts, or other event rules from Widget Studio.
import { settings } from '../widget-engine/registry.mjs';
import { artFor } from '../widget-engine/collection.mjs';
import { families } from '../widget-engine/themes.mjs';

const visual = ['theme','skin','mode','style','font','textSize','textColor','bgColor','bgOpacity','radius','padding','shadow','accent','colors','frame','texture','decor','backgroundGradient','progressGradient','typography','shape','animation','animIn','animOut','animSpeed','reducedMotion','width','height','layout'];
const ruleKeys = ['line1','line2','line1Color','line2Color','nameSize','messageSize','layout','position','mediaScale','icon','sound'];
const select = (obj, keys) => Object.fromEntries(keys.filter(k=>Object.hasOwn(obj||{},k)).map(k=>[k,obj[k]]));
const file = (v, pattern) => typeof v==='string' && pattern.test(v) ? v : '';
const allowedTheme = id => id==='inherit'||id==='patogh-amber'||families.some(t=>t.slug===id)||/^studio-(moon|camp|tide|bloom|vector|rpm|broadcast|pixel|tape|console|ruby|tile|folio|paper|ticket|line|spectrum|orbit)$/.test(id)||!!artFor('W01',id);

export function normalizeDonationAlert(raw) {
  if(!raw || typeof raw!=='object' || raw.version!==1) return null;
  const input = select(raw.config,visual);
  if(!allowedTheme(input.theme)) input.theme='inherit';
  const original=raw.config?.rules?.donation||{};
  const rule=select(original,ruleKeys);
  rule.media=file(original.media,/^(image|video):[a-f0-9]{32}$/);
  rule.audio=file(original.audio,/^[a-f0-9]{32}$/);
  // Message is an explicit template token (no duplicate message appended).
  rule.hideMessage=true;
  const clean=settings('W01',{...input,rules:{donation:rule}});
  return {version:1,volume:Number.isFinite(raw.volume)?Math.max(0,Math.min(1,raw.volume)):.7,config:{...select(clean,visual),rules:{donation:select(clean.rules.donation,[...ruleKeys,'media','audio','hideMessage'])}}};
}

export function donationAlertConfig(snapshot,durationMs) {
  const clean=normalizeDonationAlert(snapshot);
  if(!clean)return null;
  const input=clean.config;
  return settings('W01',{...input,enabled:true,customCss:'',customJs:'',
    rules:{donation:{...input.rules.donation,enabled:true,hideMessage:true,
      duration:Math.max(2,Math.min(60,Math.ceil(durationMs/1000))),delay:0}},
    options:{offline:false,sound:'خاموش',volume:clean.volume}});
}
