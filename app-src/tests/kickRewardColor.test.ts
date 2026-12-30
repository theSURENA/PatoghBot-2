import { test } from 'node:test';
import assert from 'node:assert/strict';
import { KICK_REWARD_DEFAULT_COLOR, normalizeKickRewardColor, kickRewardPreviewForeground } from '../src/utils/kickRewardColor';

test('only native six-digit RGB hex is accepted and normalized without inventing an unknown color', () => {
  assert.equal(KICK_REWARD_DEFAULT_COLOR, '#00E701');
  assert.equal(normalizeKickRewardColor('#12aBcD'), '#12ABCD');
  for (const value of [null, undefined, '', 'red', '#123', '#12345678', '#GG1111', 'var(--bg)', ['#123456'], 123456]) {
    assert.equal(normalizeKickRewardColor(value), null);
  }
});

test('Kick swatch preview selects high-contrast foreground on dark and bright backgrounds', () => {
  assert.equal(kickRewardPreviewForeground('#000000'), '#FFFFFF');
  assert.equal(kickRewardPreviewForeground('#FFFFFF'), '#000000');
  assert.equal(kickRewardPreviewForeground('#00E701'), '#000000');
  assert.equal(kickRewardPreviewForeground('#112244'), '#FFFFFF');
});
