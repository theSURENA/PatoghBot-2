import {test} from 'node:test';
import assert from 'node:assert/strict';
import {counterValueAt} from '../src/components/ui/counterValue';
test('counter reaches the exact new number and never overshoots',()=>{
  for(const [from,to] of [[0,100],[45000,1],[9,9],[-30,20],[20,-30]]) {
    assert.equal(counterValueAt(from,to,0),from);
    assert.equal(counterValueAt(from,to,650),to);
    for(let i=10;i<650;i+=10) {
      const current=counterValueAt(from,to,i);
      assert.ok(current>=Math.min(from,to)&&current<=Math.max(from,to));
      assert.ok(from<=to?current>=counterValueAt(from,to,i-10):current<=counterValueAt(from,to,i-10));
    }
  }
});
