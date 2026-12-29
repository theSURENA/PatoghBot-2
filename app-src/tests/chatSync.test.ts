import {test} from 'node:test';
import assert from 'node:assert/strict';
import {applyChatDelta,reconcileChat} from '../src/lib/chatSync';
import type {ChatMessage} from '../src/types/patogh';

const msg=(id:string,timestampMs=1,pinned=false):ChatMessage=>({id,timestampMs,pinned,username:'fixture',displayName:'fixture',nameColor:'#fff',avatarInitials:'f',text:id,badges:[]});
test('a slower cockpit snapshot never erases newer websocket messages or resurrects deleted messages',()=>{
  const first=msg('first'),last=msg('latest',3);
  const merged=reconcileChat([first],100,[{at:101,message:last},{at:102,id:'first',deleted:true},{at:103,message:last}]);
  assert.deepEqual(merged.map(m=>m.id),['latest']);
});
test('chat replay is bounded, deduplicated and preserves an older pinned row',()=>{
  const pin=msg('pin',0,true);
  const history=Array.from({length:150},(_,i)=>msg(String(i),i+1));
  assert.equal(applyChatDelta([pin,...history],{at:200,message:msg('150',151)}).length,151);
  assert.deepEqual(reconcileChat([pin,...history],200,[{at:201,message:history[149]}]).map(m=>m.id),[pin,...history].map(m=>m.id));
  assert.deepEqual(applyChatDelta([pin,...history],{at:201,id:'149',pinned:true}).filter(m=>m.pinned).map(m=>m.id),['149']);
});
