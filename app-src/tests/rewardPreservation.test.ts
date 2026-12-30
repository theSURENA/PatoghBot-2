import test from 'node:test';
import assert from 'node:assert/strict';
import { serverStepsToSpa, spaStepsToServer } from '../src/api/rewardSteps';
test('editing an old step retains uploaded media, timing, styling and disabled state',()=>{
  const step={type:'sound',id:'sample-step',source:{kind:'upload',value:'a'.repeat(32)},delay_ms:135,duration_ms:550,volume:0.25,animation_in:'bounce',animation_out:'none',style:{color:'#999999'},enabled:false};
  const [editor] = serverStepsToSpa({steps:[step]});
  const [result]=spaStepsToServer([{...editor,title:'عنوان'}]);
  for(const [key,value] of Object.entries(step)) assert.deepEqual(result[key],value);
  assert.equal(result.title,'عنوان');
});
test('new local media, dynamics and text styling survive canonical mapping',()=>{
  const stepped={type:'sound',id:'local-audio',source:{kind:'upload',value:'b'.repeat(32)},volume:.5,duration_ms:8200,delay_ms:1500,animation_in:'none',animation_out:'none',size:'lg'};
  const [editor]=serverStepsToSpa({steps:[stepped]});
  const [result]=spaStepsToServer([{...editor,volume:.15,durationSec:7,animationOut:'fade'}]);
  assert.deepEqual(result.source,stepped.source);
  assert.equal(result.volume,.15);
  assert.equal(result.duration_ms,7000);
  assert.equal(result.animation_out,'fade');
  assert.equal(result.size,'lg');
  assert.equal(result.animation_in,'none');
});

test('media canvas and auto duration survive mapping; resetting the canvas removes old geometry',()=>{
  const layout={x:10,y:20,width:44,height:35,fit:'contain'};
  const original={id:'clip',type:'video',source:{kind:'upload',value:'a'.repeat(32)},duration_mode:'auto',duration_ms:7234,media_layout:layout};
  const [step]=serverStepsToSpa({steps:[original]});
  assert.equal(step.durationSec,7.234);assert.equal(step.durationMode,'auto');assert.deepEqual(step.mediaLayout,layout);
  const [roundtrip]=spaStepsToServer([step]);
  assert.equal(roundtrip.duration_ms,7234);assert.equal(roundtrip.duration_mode,'auto');assert.deepEqual(roundtrip.media_layout,layout);
  const [reset]=spaStepsToServer([{...step,mediaLayout:null,durationMode:'manual',durationSec:9}]);
  assert.equal(reset.media_layout,undefined);assert.equal(reset.duration_mode,'manual');assert.equal(reset.duration_ms,9000);
});
