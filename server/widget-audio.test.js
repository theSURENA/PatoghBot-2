const test=require('node:test');
const assert=require('node:assert/strict');

test('each persisted sound choice resolves to a different synthesizer cue',async()=>{
  const {sounds}=await import('../public/widget-engine/catalog.mjs');
  const {resolveSoundId,SOUND_DEFS}=await import('../public/widget-engine/audio.mjs');
  const ids=sounds.filter(name=>name!=='خاموش').map(resolveSoundId);
  assert.equal(new Set(ids).size,ids.length);
  for(const id of ids)assert.ok(SOUND_DEFS.some(s=>s.id===id)||id==='soft-tap',id);
});
test('zero-volume and silent audio never create an AudioContext',async()=>{
  const {playSound}=await import('../public/widget-engine/audio.mjs');
  let calls=0;
  const old=global.window;
  global.window={AudioContext:class{constructor(){calls++}}};
  try{
    playSound('قطره آرام',0);
    playSound('خاموش',1);
    assert.equal(calls,0);
    playSound('قطره آرام',0.5);
    assert.equal(calls,1);
  }finally{if(old===undefined)delete global.window;else global.window=old}
});
