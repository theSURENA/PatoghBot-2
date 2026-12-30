import test from 'node:test';
import assert from 'node:assert/strict';
import { donorStart } from '../src/data/donorPeriod';
test('Tehran midnight, Saturday and Persian month boundaries', () => {
  const t = Date.parse('2026-12-26T00:00:00+03:30');
  assert.equal(donorStart('today', t - 1), t - 86400000);
  assert.equal(donorStart('week', t), t);
  assert.equal(donorStart('week', t - 1), t - 7 * 86400000);
  assert.equal(donorStart('month', t), Date.parse('2026-12-22T00:00:00+03:30'));
  assert.equal(donorStart('all', t), 0);
});
