import test from 'node:test';
import assert from 'node:assert/strict';
import { ALL_THEMES, applyThemeToConfig, settings, registry } from '../src/pages/widgetStudio/registry';
import { packDraft } from '../src/pages/widgetStudio/QuickSetup';
import { SCENE_PACKS } from '../src/pages/widgetStudio/scenePacks';
import { resolveLayer } from '../../public/widget-engine/registry.mjs';
import { timerText } from '../../public/widget-engine/timers.mjs';

test('every registered widget survives the editor, strict save and normalized reload',()=>{
  assert.ok(registry.size>=58);
  for(const id of registry.keys()) {
    const before=settings(id);
    const saved=settings(id,JSON.parse(JSON.stringify(before)),true);
    assert.deepEqual(settings(id,saved),before,id);
  }
});
test('quick previews and presets persist using the same contract as OBS',()=>{
  for(const id of ['W00','W01','W05','W09','W17a']) {
    for(const theme of ALL_THEMES) {
      const before=applyThemeToConfig(settings(id),theme);
      const saved=settings(id,JSON.parse(JSON.stringify(before)),true);
      assert.equal(saved.theme,theme.id,id+' / '+theme.id);
      assert.deepEqual(settings(id,saved),saved);
    }
  }
});
test('all scene packs survive saving, retain geometry and isolate child source data',()=>{
  assert.equal(SCENE_PACKS.length,16);
  for(const pack of SCENE_PACKS){
    const before={...settings('scene'),...packDraft(pack)};
    const saved=settings('scene',JSON.parse(JSON.stringify(before)),true);
    const reload=settings('scene',saved);
    assert.equal(reload.layers.length,pack.items.length);
    assert.ok(reload.layers.length>1);
    assert.ok(JSON.stringify(reload.layers).length<80000);
    for (const [i,l] of reload.layers.entries()) {
      assert.equal(l.x,pack.items[i].x);
      const child=settings(l.kind);
      const original=structuredClone(child);
      const live=resolveLayer(l,child);
      assert.equal(live.config.theme,pack.theme);
      assert.deepEqual(live.config.options,child.options);
      assert.deepEqual(live.config.rules,child.rules);
      assert.deepEqual(child,original);
    }
    reload.layers[0].preset='invalid';
    assert.throws(()=>settings('scene',reload,true));
  }
});
test('a preset countdown starts on OBS open, not while being designed',()=>{
  const c=settings('W17a');
  Object.assign(c.options,{seconds:300,trigger:'باز شدن منبع',start:0,elapsed:0});
  const saved=settings('W17a',c,true);
  assert.match(timerText(saved,10000,0,10000),/05:00$/);
  assert.match(timerText(saved,11000,0,10000),/04:59$/);
  assert.equal(timerText(saved,310000,0,10000),c.options.finish);
});

test('studio themes preserve widget data across the entire catalogue',()=>{
  const studio=ALL_THEMES.filter(t=>t.id.startsWith('studio-'));
  assert.equal(new Set(studio.map(t=>t.id)).size,18);
  for(const kind of registry.keys()){
    if(kind==='W17e')continue;
    const original=settings(kind);
    for(const preset of studio){
      const changed=applyThemeToConfig(structuredClone(original),preset);
      const saved=settings(kind,JSON.parse(JSON.stringify(changed)),true);
      const loaded=settings(kind,saved);
      assert.equal(loaded.theme,preset.id,kind);
      assert.deepEqual(loaded.options,original.options,kind);
      assert.deepEqual(loaded.rules,original.rules,kind);
      assert.deepEqual([loaded.width,loaded.height],[original.width,original.height],kind);
    }
  }
});
test('chat-specific controls round trip independently of other widgets',()=>{
  for(const kind of ['W09','W38']){
    const chat=settings(kind);
    const flags={hideAuthor:true,separateLine:true,newestFirst:true};
    Object.assign(chat.layout,flags);
    const saved=settings(kind,JSON.parse(JSON.stringify(chat)),true);
    for (const key of Object.keys(flags)){
      assert.equal(settings(kind,saved).layout[key],true);
      assert.ok(!settings('W00').layout[key]);
    }
  }
});

import { collectionFor, chooseDesign, SPECIALS, applySkinToConfig, ALL_SKINS } from '../src/pages/widgetStudio/design/themes.mjs';
import { artFor, finishFor, finishesFor } from '../../public/widget-engine/collection.mjs';
import { goal } from '../../public/widget-engine/goals.mjs';

test('gallery contracts survive a strict save, preserve data and refuse incompatible designs',()=>{
  const seen=new Set<string>();
  for (const kind of registry.keys()) {
    const choices=collectionFor(kind);
    assert.equal(choices.length===0,['W17e','scene','W31','W16'].includes(kind));
    assert.equal(new Set(choices.map(t=>t.id)).size,choices.length);
    const original=settings(kind);
    for(const t of choices){
      const draft=chooseDesign(kind,original,t);
      const saved=settings(kind,JSON.parse(JSON.stringify(draft)),true);
      assert.equal(saved.theme,t.id);
      assert.deepEqual(saved.options,original.options);
      assert.deepEqual(saved.rules,original.rules);
      assert.deepEqual(saved.sound,original.sound);
      assert.deepEqual([saved.width,saved.height],[original.width,original.height]);
      for (const key of finishesFor(t.id)) {
        const manual={...saved,accent:'#123456',radius:19};
        const styled=applySkinToConfig(manual,key);
        assert.equal(finishFor(styled),key);
        assert.deepEqual(styled,{...manual,skin:'finish-'+key});
        assert.equal(finishFor(settings(kind,styled,true)),key);
      }
      if(t.family==='art'){
        seen.add(t.id);
        assert.ok(artFor(kind,t.id));
      }
    }
    for (const t of SPECIALS)if(!artFor(kind,t.id))assert.equal(chooseDesign(kind,original,t),original);
    assert.deepEqual(settings(kind),original);
  }
  assert.equal(seen.size,SPECIALS.length);
});

test('legacy finishes and manual colors survive reload, optional palette retention and reset',()=>{
  for(const old of ALL_SKINS){
    const c=settings('W05',{skin:old.id,theme:'studio-tide',accent:'#998877',layout:{model:'ring'}});
    assert.deepEqual(settings('W05',JSON.parse(JSON.stringify(c)),true),c);
    assert.equal(finishFor(c),'original');
    assert.equal(applySkinToConfig(c,'invalid'),c);
    const fresh=chooseDesign('W05',c,collectionFor('W05')[0],true);
    assert.equal(fresh.accent,c.accent);
    assert.equal(fresh.layout.model,'');
    assert.equal(c.layout.model,'ring');
  }
});

test('progress reports the full amount independently of the bounded illustration',()=>{
  const c=settings('W05');
  for(const pct of [0,65,100,125]){
    const amount=c.options.target*pct/100;
    assert.equal(goal(c.options,amount).pct,pct);
    assert.deepEqual(goal({...c.options,count:amount},0),goal(c.options,amount));
  }
});

import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { PatoghProvider } from '../src/context/PatoghContext';
import { Hub } from '../src/pages/widgetStudio/Gallery';

test('widget hub separates tools from public outputs, marks W26 as coming soon and creates no account sources or frames on initial render',()=>{
  const html=renderToStaticMarkup(createElement(PatoghProvider,{
    children:createElement(Hub,{select:()=>assert.fail('automatic selection')})
  }));
  const ids=Array.from(html.matchAll(/data-widget="([^"]+)"/g),m=>m[1]).sort();
  assert.deepEqual(ids,Array.from(registry.keys()).filter(id=>!['scene','W24','W17e','W36','W39','W40','W41','W42','W43','W44','W45'].includes(id)).sort());
  assert.match(html,/<button[^>]*data-widget="W26"[^>]*disabled[^>]*>[^]*?به زودی/);
  assert.doesNotMatch(html,/data-widget="W17e"/); // retired direct URLs remain valid; no clutter in picker
  assert.match(html,/چت زنده/);
  assert.doesNotMatch(html,/<iframe|\/widget-engine\/#/);
});

import { options, alerts, ruleFields, validFields } from '../../public/widget-engine/catalog.mjs';
test('every scalar widget option and alert rule accepts its advertised schema values',()=>{
  let optionCount=0,probes=0;
  const candidates=(key:string,value:any,min:number,max:number):any[]=>{
    if(Array.isArray(value))return value;
    if(typeof value==='boolean')return [false,true];
    if(typeof value==='number')return [value,min,max];
    if(typeof value==='string'){
      if(key.endsWith('Color'))return ['', '#123456'];
      if(key==='media')return ['', 'image:'+'a'.repeat(32),'video:'+'b'.repeat(32)];
      if(key==='audio')return ['', 'c'.repeat(32)];
      if(key==='favorites')return ['', 'قطره آرام'];
      if(key==='qr')return ['', '0101'];
      if(['firstDay','lastDay'].includes(key))return [value]; // dates require pair-aware cases
      return ['',value,'ت'.repeat(min)];
    }
    return [];
  };
  for(const [id] of registry){
    if(id==='W00')continue;
    for(const [key,[,value,min,max]] of Object.entries(options(id)) as any){
      optionCount++;
      for(const v of new Set(candidates(key,value,min,max))){
        const before=settings(id);before.options[key]=v;
        const saved=settings(id,JSON.parse(JSON.stringify(before)),true);
        assert.deepEqual(settings(id,saved).options[key],v,id+' '+key);probes++;
      }
    }
  }
  for(const type of Object.keys(alerts)){
    const schema=ruleFields(type);
    for(const [key,[,value,min,max]] of Object.entries(schema) as any){
      for(const v of new Set(candidates(key,value,min,max))){
        const before=settings('W01');before.rules[type][key]=v;
        assert.ok(validFields(before.rules[type],schema),type+' '+key);
        assert.deepEqual(settings('W01',settings('W01',before,true)).rules[type][key],v);probes++;
      }
    }
  }
  assert.ok(optionCount>=517);assert.ok(probes>=3226);
});
