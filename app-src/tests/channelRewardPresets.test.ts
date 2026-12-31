import { test } from 'node:test';
import assert from 'node:assert/strict';
import { initialRewardChain, REWARD_PRESETS } from '../src/utils/channelRewardPresets';

test('editable reward suggestions are valid native reward drafts and viewer text needs approval', () => {
  for (const p of REWARD_PRESETS) {
    assert.ok(p.title.length <= 50 && p.description.length <= 200 && p.cost >= 1);
    assert.match(p.backgroundColor, /^#[0-9A-F]{6}$/);
    const chain = initialRewardChain(p.title, p.requiresInput, p.template, 'st-test');
    assert.equal(chain.actionTrigger, p.requiresInput ? 'accept' : 'arrival');
    assert.equal(chain.steps[0].kind, 'text');
    assert.equal(chain.steps[0].content.includes('{input}'), p.requiresInput);
  }
  assert.equal(initialRewardChain('سؤال', true, 'خوش آمدی').steps[0].content, '{user}: {input}');
  assert.ok(!initialRewardChain('جشن', false, '{input}').steps[0].content.includes('{input}'));
});
