import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reconnectDelayMs } from '../src/lib/reconnect.ts';

test('reconnect backoff doubles, caps, and jitters ±30%', () => {
  const mid = () => 0.5;
  assert.equal(reconnectDelayMs(0, 30_000, mid), 1000);
  assert.equal(reconnectDelayMs(1, 30_000, mid), 2000);
  assert.equal(reconnectDelayMs(4, 30_000, mid), 16_000);
  assert.equal(reconnectDelayMs(99, 30_000, mid), 30_000);
  assert.equal(reconnectDelayMs(99, 15_000, mid), 15_000);
  assert.equal(reconnectDelayMs(0, 30_000, () => 0), 700);
  assert.equal(reconnectDelayMs(0, 30_000, () => 1), 1300);
  assert.equal(reconnectDelayMs(-3, 30_000, mid), 1000);
});
