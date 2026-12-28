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
