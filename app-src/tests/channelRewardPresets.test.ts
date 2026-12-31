import { test } from 'node:test';
import assert from 'node:assert/strict';
import { badgeCommand, initialRewardChain, manualBadgeKind, REWARD_PRESETS } from '../src/utils/channelRewardPresets';

test('editable reward suggestions are valid native reward drafts and viewer text needs approval', () => {
  for (const p of REWARD_PRESETS) {
    assert.ok(p.title.length <= 50 && p.description.length <= 200 && p.cost >= 1);
    assert.match(p.backgroundColor, /^#[0-9A-F]{6}$/);
    const chain = initialRewardChain(p.title, p.requiresInput, p.template, 'st-test', !!p.manualBadge);
    assert.equal(chain.actionTrigger, p.requiresInput || p.manualBadge ? 'accept' : 'arrival');
    assert.equal(chain.steps[0].kind, 'text');
    assert.equal(chain.steps[0].content.includes('{input}'), p.requiresInput);
  }
  assert.equal(initialRewardChain('سؤال', true, 'خوش آمدی').steps[0].content, '{user}: {input}');
  assert.ok(!initialRewardChain('جشن', false, '{input}').steps[0].content.includes('{input}'));
});

test('badge presets are manual native requests, never automatic permissions', () => {
  const badges = REWARD_PRESETS.filter(p => p.manualBadge);
  assert.deepEqual(badges.map(p => p.manualBadge), ['VIP', 'OG']);
  assert.equal(new Set(REWARD_PRESETS.map(p => p.title)).size, REWARD_PRESETS.length);
  for (const badge of badges) {
    assert.equal(manualBadgeKind(badge.title, badge.description), badge.manualBadge);
    assert.equal(manualBadgeKind('نام سفارشی', badge.description), badge.manualBadge);
    assert.equal(initialRewardChain(badge.title, false, badge.template, 'st-test', true).actionTrigger, 'accept');
  }
  assert.equal(manualBadgeKind('پیشنهاد بازی بعدی'), null);
  assert.equal(badgeCommand('VIP', 'Fixture_01'), '/vip Fixture_01');
  assert.equal(badgeCommand('OG', 'Fixture_02'), '/og Fixture_02');
  for (const invalid of ['x\n/mod another', 'x; /mod y', 'کاربر #123', '@fixture', '', 'x y', 'https://example.com']) {
    assert.equal(badgeCommand('VIP', invalid), null);
  }
});
