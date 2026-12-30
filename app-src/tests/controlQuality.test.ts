import {test} from 'node:test';
import assert from 'node:assert/strict';
import {quickOptionKeys,hasTimeZone,emptyVisible,emptyStatePatch,eventControls} from '../src/pages/widgetStudio/controlPolicy';
import {normalizeSearch,matchPaletteSearch} from '../src/components/ui/paletteSearch';
import {options} from '../src/pages/widgetStudio/registry';
test('quick setup owns only fields that exist in the actual widget schema',()=>{
  for(const id of ['W05','W05b','W05c','W05d','W05e','W09','W38','W17a']){
    const keys=quickOptionKeys(id);
    assert.equal(new Set(keys).size,keys.length);
    for(const k of keys)assert.ok(k in options(id),id+': '+k);
  }
  assert.deepEqual(quickOptionKeys('W00'),[]);
});
test('empty-state control resolves contradictory old values without silently altering saved data',()=>{
  for(const showEmptyState of [true,false])for(const autoHideWhenEmpty of [true,false]){
    assert.equal(emptyVisible({showEmptyState,autoHideWhenEmpty}),showEmptyState&&!autoHideWhenEmpty);
  }
  for(const value of [true,false])assert.equal(emptyVisible(emptyStatePatch(value)),value);
});
test('timezone is shown only when used by clock/countdown/chat timestamps',()=>{
  assert.equal(hasTimeZone('W00',undefined,undefined,false),false);
  assert.equal(hasTimeZone('W09',undefined,undefined,false),false);
  assert.equal(hasTimeZone('W09',undefined,undefined,true),true);
  assert.equal(hasTimeZone('W17a','شمارش معکوس','ساعت هدف',false),true);
  assert.equal(hasTimeZone('W17a','شمارش معکوس','دستی',false),false);
});
test('quick search handles Persian variants and English route aliases',()=>{
  const entry={id:'page-channel-points',label:'چنل‌پوینت',sublabel:'رفتن به بخش',group:'صفحه‌ها'};
  for(const input of ['چنل پوینت','چنل‌پوینت','چنل پوينت','channel points','CHANNEL-POINTS'])assert.ok(matchPaletteSearch(input,entry),input);
  assert.equal(matchPaletteSearch('ویجت',entry),false);
  assert.equal(normalizeSearch('كِيك'),'کیک');
});

test('default event sound and message filter only appear for event-driven widgets',()=>{
  assert.deepEqual(eventControls('W42',{}),{event:false,volume:true});
  assert.deepEqual(eventControls('W00',undefined),{event:false,volume:false});
  assert.deepEqual(eventControls('W12',{}),{event:false,volume:false});
  assert.deepEqual(eventControls('W09',{}),{event:true,volume:true});
  assert.deepEqual(eventControls('W05',{source:'دستی'}),{event:false,volume:true});
  assert.deepEqual(eventControls('W17a',{timer:'شمارش معکوس'}),{event:false,volume:true});
});

test('W10 exposes event controls only for live keyword matching', () => {
  assert.equal(eventControls('W10',{}).event,false);
  assert.equal(eventControls('W10',{keyword:'hello'}).event,true);
  assert.equal(eventControls('W10',{keyword:'hello',pin:'fixed'}).event,false);
});
