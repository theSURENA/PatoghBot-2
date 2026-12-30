const {test}=require('node:test');
const assert=require('node:assert/strict');
const {collectionFor,chooseDesign}=require('../app-src/src/pages/widgetStudio/design/themes.mjs');
const {settings}=require('../public/widget-engine/registry.mjs');
const {flowFor,simpleBars}=require('../public/widget-flow/presets.mjs');
const {flows,themeFlows,flowSizes}=require('../app-src/src/pages/widgetStudio/chatFlowCatalog.mjs');
const {setupFlow}=require('../public/widget-flow/motion.mjs');
const {instrument}=require('../public/widget-gaming/instruments.mjs');

test('the first chat gallery page covers distinct layouts and remembers independent choices',()=>{
  for(const kind of ['W09','W38']){
    const designs=collectionFor(kind);
    assert.deepEqual(new Set(designs.slice(0,9).map(t=>flowFor(t.id))),new Set(Object.keys(themeFlows)));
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
test('manual portrait, mosaic and split-card layouts persist with their optional dimensions without altering automatic theme mappings',()=>{
  for (const kind of ['W09','W38']) for (const choice of ['stack','tiles','splitcard']) {
    const c=settings(kind);c.layout.chatFlow=choice;c.layout.direction='ltr';c.layout.timestamps=true;
    c.width=flowSizes[choice].width;c.height=flowSizes[choice].height;
    const stored=settings(kind,JSON.parse(JSON.stringify(c)),true);
    const stage={dataset:{},style:{setProperty(){}}};
    setupFlow(stage,kind,stored);
    assert.equal(stage.dataset.chatFlow,choice);
    assert.equal(stage.dataset.motion,choice);
    assert.equal(stage.dataset.flowDirection,'ltr');
    assert.equal(stored.layout.timestamps,true);
    assert.equal(stored.width,c.width);
    assert.equal(stored.height,c.height);
    stored.width=150;setupFlow(stage,kind,stored);
    assert.equal(stage.dataset.flowCompact,'true');
    assert.equal(flowFor('art-post'),'reply');
    assert.equal(flowFor('art-game-pit'),'strip');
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
