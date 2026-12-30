// Canonical, side-effect-free donation rule matcher. Both the server and SPA use this.
export const MAX_DONATION_AMOUNT = 1e12;
export const modes = ['exact','between','minimum','maximum','any','fallback'];
export const providers = ['any','donofa','reymit','foreign'];
export const messageModes = ['any','present','absent','contains'];
export function inferredMode(min, max) {
  return max == null ? (min === 0 ? 'any' : 'minimum') :
    min === max ? 'exact' : min === 0 ? 'maximum' : 'between';
}
export function legacyCriteria(min, max) {
  return { mode: inferredMode(min,max), priority: 0, provider: 'any', messageMode: 'any', messageText: '' };
}
export function criteriaOf(rule) {
  return rule.criteria ?? legacyCriteria(rule.min_amount, rule.max_amount);
}
export function normalizedMessage(value) {
  return typeof value === 'string' ? value.normalize('NFKC').replaceAll('ي','ی').replaceAll('ك','ک')
    .replace(/[\u200c\u200d\s]+/g,' ').trim().toLowerCase() : '';
}
export function explainRule(rule, event) {
  const criteria = criteriaOf(rule);
  const amount = event?.amount;
  if (!rule.enabled) return 'disabled';
  if (!Number.isSafeInteger(amount) || amount <= 0 || amount > MAX_DONATION_AMOUNT) return 'invalidAmount';
  if (amount < rule.min_amount || (rule.max_amount != null && amount > rule.max_amount)) return 'amount';
  if (criteria.provider !== 'any' && criteria.provider !== event.source) return 'provider';
  const msg = normalizedMessage(event.message);
  if (criteria.messageMode === 'present' && !msg || criteria.messageMode === 'absent' && !!msg ||
      criteria.messageMode === 'contains' && (!normalizedMessage(criteria.messageText) || !msg.includes(normalizedMessage(criteria.messageText)))) return 'message';
  return 'eligible';
}
export function compareRules(a,b) {
  const ac=criteriaOf(a),bc=criteriaOf(b);
  // Fallback never supersedes a matching regular rule. Explicit priority then
  // legacy highest threshold + oldest ID keeps all existing winners unchanged.
  if ((ac.mode==='fallback') !== (bc.mode==='fallback')) return ac.mode==='fallback'?1:-1;
  if (ac.priority !== bc.priority) return bc.priority-ac.priority;
  if (a.min_amount !== b.min_amount) return b.min_amount-a.min_amount;
  const ai=Number(a.id),bi=Number(b.id);
  if(Number.isSafeInteger(ai)&&Number.isSafeInteger(bi)) return ai-bi;
  return String(a.id).localeCompare(String(b.id),'en',{numeric:true});
}
export function evaluateRules(rules, event) {
  const ranked=rules.filter(r=>explainRule(r,event)==='eligible').sort(compareRules);
  return {winner:ranked[0]??null,ranked,results:rules.map(r=>({id:r.id,reason:explainRule(r,event)}))};
}
