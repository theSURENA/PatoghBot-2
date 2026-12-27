import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getVoteClock } from '../src/components/landing/vote';

test('Tehran voting clock switches targets without showing an early zero', () => {
  const start = Date.parse('2026-12-31T17:30:00Z');
  const end = Date.parse('2027-01-14T17:30:00Z');
  assert.deepEqual(getVoteClock(start - 90061000), { open: false, digits: [1, 1, 1, 1] });
  assert.deepEqual(getVoteClock(start - 1), { open: false, digits: [0, 0, 0, 1] });
  assert.deepEqual(getVoteClock(start), { open: true, digits: [14, 0, 0, 0] });
  assert.deepEqual(getVoteClock(end - 1), { open: true, digits: [0, 0, 0, 1] });
  assert.equal(getVoteClock(end), null);
  assert.equal(getVoteClock(end + 86400000), null);
});
