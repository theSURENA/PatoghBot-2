import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultCondition, describeCondition } from '../src/pages/automations/FlowEditor';

test('condition summary reads as plain Persian if/then', () => {
  assert.equal(describeCondition(null), 'بدون شرط؛ همیشه اجرا می‌شود');
  assert.match(describeCondition({ op: 'role', role: 'moderator' }), /ماد و استریمر/);
  assert.match(
    describeCondition({ op: 'and', items: [
      { op: 'number', field: 'amount', compare: '>=', value: 50000 },
      { op: 'chance', value: 50 },
    ] }),
    /مبلغ حداقل .* و با احتمال/,
  );
  assert.match(describeCondition({ op: 'not', items: [{ op: 'member' }] }), /نقیضِ \(کاربر عضو فهرست/);
});

test('condition presets carry usable defaults', () => {
  assert.deepEqual(defaultCondition('chance'), { op: 'chance', value: 50 });
  assert.equal(defaultCondition('number').field, 'amount');
  assert.equal(defaultCondition('and').items[0].op, 'role');
});
