const {test}=require('node:test');
const assert=require('node:assert/strict');
const {collectionFor,chooseDesign}=require('../app-src/src/pages/widgetStudio/design/themes.mjs');
const {settings}=require('../public/widget-engine/registry.mjs');
const {flowFor,flows,simpleBars}=require('../public/widget-flow/presets.mjs');
const {setupFlow}=require('../public/widget-flow/motion.mjs');
const {instrument}=require('../public/widget-gaming/instruments.mjs');

test('the first chat gallery page covers distinct layouts and remembers independent choices',()=>{
  for(const kind of ['W09','W38']){
    const designs=collectionFor(kind);
    assert.deepEqual(new Set(designs.slice(0,9).map(t=>flowFor(t.id))),new Set(Object.keys(flows)));
    const c=chooseDesign(kind,settings(kind),designs[0]);
    const stage={dataset:{},style:{setProperty(){}}};
    for(const choice of [...Object.keys(flows),'original']){
      c.layout.chatFlow=choice;
      c.layout.hideLinks=true;
      const saved=settings(kind,JSON.parse(JSON.stringify(c)),true);
      setupFlow(stage,kind,saved);
      assert.equal(stage.dataset.chatFlow,choice==='original'?'':choice);
      const next=chooseDesign(kind,saved,designs[1]);
      assert.equal(next.layout.chatFlow,undefined);
      assert.equal(next.layout.hideLinks,true);
      assert.deepEqual(next.options,c.options);
    }
    setupFlow(stage,'W01',settings('W01'));
    assert.equal(stage.dataset.chatFlow,'');
    assert.equal(stage.dataset.motion,'');
  }
});
test('all five goal sources expose simple bars first and preserve target, starting value and source',()=>{
  for(const kind of ['W05','W05b','W05c','W05d','W05e']){
    const before=settings(kind);
    Object.assign(before.options,{target:2800000,count:230000,percent:false});
    const picks=collectionFor(kind).slice(0,5);
    assert.deepEqual(picks.map(t=>t.key),Object.keys(simpleBars));
    for(const t of picks){
      const c=chooseDesign(kind,before,t);
      const saved=settings(kind,JSON.parse(JSON.stringify(c)),true);
      assert.equal(instrument(kind,saved,t.key),t.key);
      assert.deepEqual(saved.options,before.options);
    }
  }
});
