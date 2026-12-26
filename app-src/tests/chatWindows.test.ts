import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chatWindows } from '../src/utils/chatWindows';

const msg = (iso: string) => ({ timestampMs: Date.parse(iso) });
const now = Date.parse('2026-12-26T16:00:00Z');

test('empty or invalid chat has no invented peak', () => {
  assert.deepEqual(chatWindows([], 7, now), []);
  assert.deepEqual(chatWindows([msg('invalid'), { timestampMs: now, deleted: true },
    { timestampMs: now + 1 }], 7, now), []);
});

test('counts each message once and uses Tehran midnight for range and hour', () => {
  const chat = [msg('2026-12-25T20:29:59Z'), msg('2026-12-25T20:30:00Z'),
    msg('2026-12-26T08:10:00Z'), msg('2026-12-26T08:25:00Z')];
  const today = [{ start: 10, count: 2 }, { start: 0, count: 1 }];
  assert.deepEqual(chatWindows(chat, 1, now), today);
  assert.deepEqual(chatWindows(chat, 3, now), [...today, { start: 22, count: 1 }]);
});
