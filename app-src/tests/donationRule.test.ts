import test from 'node:test';
import assert from 'node:assert/strict';
import {evaluateGifTiers} from '../src/utils/formatters';
import {evaluateRules} from '../../public/js/donation-rule.mjs';
import type {GifDonationTier,GifRuleCriteria} from '../src/types/patogh';
const c=(mode:GifRuleCriteria['mode'],patch:Partial<GifRuleCriteria>={}):GifRuleCriteria=>({mode,priority:0,provider:'any',messageMode:'any',messageText:'',...patch});
const t=(id:string,minAmount:number,maxAmount:number|null,criteria?:GifRuleCriteria):GifDonationTier=>({id,title:id,minAmount,maxAmount,criteria,enabled:true,steps:[]});
test('SPA simulator agrees with server matcher including legacy ID tie and fallback',()=>{
 const tiers=[t('10',100,null),t('11',100,125),t('12',100,100,c('exact',{priority:5})),t('13',0,null,c('fallback',{priority:999})),t('14',50,100,c('between',{messageMode:'contains',messageText:'كيک',provider:'reymit',priority:10}))];
 for(const event of [{amount:100,source:'reymit',message:'کیک'},{amount:100,source:'reymit',message:''},{amount:101,source:'donofa'},{amount:1,source:'donofa'},{amount:0,source:'donofa'}]){
   const actual=evaluateGifTiers(tiers,event);
   const canonical=evaluateRules(tiers.map(r=>({...r,min_amount:r.minAmount,max_amount:r.maxAmount})),event);
   assert.equal(actual.winner?.id,canonical.winner?.id);
 }
 assert.equal(evaluateGifTiers(tiers,{amount:101}).winner?.id,'10');
 assert.equal(evaluateGifTiers(tiers,{amount:100,source:'reymit',message:'کیک'}).winner?.id,'14');
 assert.equal(evaluateGifTiers(tiers,{amount:100,source:'donofa'}).winner?.id,'12');
 assert.equal(evaluateGifTiers(tiers,{amount:1}).winner?.id,'13');
 assert.equal(evaluateGifTiers(tiers,{amount:0}).winner,null);
});
