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
