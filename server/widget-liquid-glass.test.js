const test=require('node:test');
const assert=require('node:assert/strict');
test('liquid glass validation preserves old decor and rejects out-of-bounds input',async()=>{
  const {settings,validateConfig}=await import('../public/widget-engine/registry.mjs');
  const {liquidCompatible}=await import('../public/widget-engine/collection.mjs');
  const old=settings('W00',{decor:{backdropBlur:8,pattern:'grain'}});
  assert.equal(old.decor.liquidGlass.enabled,false);assert.equal(old.decor.backdropBlur,8);
  const liquidGlass={enabled:true,opacity:88,edge:65,blur:6,sheen:true};
  const newer=settings('W00',{...old,decor:{...old.decor,liquidGlass}},true);
  assert.deepEqual(newer.decor.liquidGlass,liquidGlass);assert.equal(newer.skin,old.skin);
  for(const patch of [{opacity:83},{opacity:101},{blur:9},{edge:101},{enabled:'yes'},{sheen:2}]){
    const input={decor:{liquidGlass:{...liquidGlass,...patch}}};
    assert.equal(validateConfig(input).ok,false);
    assert.throws(()=>settings('W00',input,true));
    assert.equal(settings('W00',input).decor.liquidGlass.enabled,false);
  }
  assert.equal(liquidCompatible('W00',old),true);
  assert.equal(liquidCompatible('W00',{...old,style:'bare'}),false);
  assert.equal(liquidCompatible('W09',{...old,theme:'art-game-mirage'}),false);
  assert.equal(liquidCompatible('W09',{...old,layout:{...old.layout,noBubble:true}}),false);
});
