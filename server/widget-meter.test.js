const {test}=require('node:test');
const assert=require('node:assert/strict');
const {gameMeter,moveGoal,clearGoal,goalLabel}=require('../public/widget-goals/meters.mjs');
const {settings}=require('../public/widget-engine/registry.mjs');
const {gameEditions}=require('../public/widget-engine/collection.mjs');
const {instruments}=require('../public/widget-gaming/instruments.mjs');

test('each goal has a different profile, bounded progress and one active reveal surface',t=>{
  const original=global.document;
  global.document={createElementNS(){return {dataset:{},setAttribute(){}}}};
  t.after(()=>{global.document=original});
  const shapes=new Set();
  for(const key of [...gameEditions.map(t=>t.key),...Object.keys(instruments.W05)]){
    const layouts=[0,37,100,125].map(p=>{
      let el;
      assert.ok(gameMeter({append(v){el=v}},key,p,[30,60,100]));
      assert.equal(Number(el.dataset.progress),Math.min(100,p));
      assert.doesNotMatch(el.innerHTML,/undefined|NaN|Infinity/);
      assert.equal((el.innerHTML.match(/class="fund-(width|level|arc)"/g)||[]).length,1,key);
      return el.innerHTML;
    });
    assert.equal(new Set(layouts).size,3);
    shapes.add(layouts[1]);
  }
  assert.equal(shapes.size,38);
});
test('a new tip interrupts the current fill without resetting, and reduced motion settles immediately',t=>{
  const originals=[global.document,global.requestAnimationFrame,global.cancelAnimationFrame];
  t.after(()=>{[global.document,global.requestAnimationFrame,global.cancelAnimationFrame]=originals});
  global.document={hidden:false};
  const jobs=new Map();let sequence=0;
  global.requestAnimationFrame=cb=>{jobs.set(++sequence,cb);return sequence};
  global.cancelAnimationFrame=n=>jobs.delete(n);
  const c=settings('W05'),host={dataset:{}},stage={dataset:{power:'clean'},style:{setProperty(){}}};
  let width;
  const mask={setAttribute(k,v){if(k==='width')width=Number(v)}};
  const bar={isConnected:true,animate(){},querySelector(sel){return ['.fund-head','.fund-width'].includes(sel)?mask:null}};
  const set=(pct,reduced=false)=>moveGoal(stage,host,bar,'clutch',c,
    {amount:pct*10,target:1000,pct},[30,60],reduced,String,false);
  set(10,true);assert.equal(width,52);
  set(65);jobs.get(sequence)(performance.now()+165);jobs.delete(sequence-1);
  const mid=width;assert.ok(mid>52&&mid<316);
  set(99);assert.equal(width,mid);assert.equal(jobs.size,1);
  set(125,true);assert.equal(jobs.size,0);assert.equal(width,484);
  assert.equal(host.dataset.percent,'125٪');
  c.options.percent=false;
  set(20,true);assert.equal(host.dataset.percent,undefined);
  clearGoal(host);
});
test('rounding, hidden labels and extra donations keep the actual amounts',()=>{
  const o=settings('W05').options;
  assert.equal(goalLabel(o,1250,1000,125,String,true),'1250 از 1000 تومان · تکمیل شد');
  assert.match(goalLabel(o,1250,1000,125,String,false),/125٪/);
  assert.equal(goalLabel({...o,percent:false,remaining:false},255,1000,25,String,false),'255 از 1000 تومان');
});
