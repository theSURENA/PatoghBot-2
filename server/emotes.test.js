// Bare-name emote rendering (2026-12-11, item 3): some Kick clients send
// the plain emote name ("KEKW") with no [emote:...] token. The name must
// render as an image only when it matches a loaded emote whole-word and
// case-sensitively; token matches always win. The main cockpit and the
// Telegram Mini App both render through this shared helper.
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { emoteSegments, buildEmoteNameMap, emoteUrl } = require('../public/js/emotes');

const LIST = [
  { id: '37226', name: 'KEKW' },
  { id: '12345', name: 'FeelsGoodMan' },
];
const map = buildEmoteNameMap(LIST);

test('buildEmoteNameMap keeps the first id per name and ignores bad ids', () => {
  const m = buildEmoteNameMap([
    { id: '1', name: 'KEKW' },
    { id: '2', name: 'KEKW' },
    { id: 'abc', name: 'Bad' },
    { id: '3', name: '' },
  ]);
  assert.equal(m.get('KEKW').id, '1');
  assert.equal(m.get('Bad'), undefined);
  assert.equal(m.size, 1);
});

test('bare emote names render whole-word and case-sensitively', () => {
  const segs = emoteSegments('KEKW hello', map);
  assert.deepEqual(segs, [{ emote: { id: '37226', name: 'KEKW' } }, { text: ' hello' }]);
  assert.deepEqual(emoteSegments('KEKWs stay text', map), [{ text: 'KEKWs stay text' }]);
  assert.deepEqual(emoteSegments('kekw stays text', map), [{ text: 'kekw stays text' }]);
  assert.deepEqual(emoteSegments('hi KEKW and FeelsGoodMan bye', map), [
    { text: 'hi ' },
    { emote: { id: '37226', name: 'KEKW' } },
    { text: ' and ' },
    { emote: { id: '12345', name: 'FeelsGoodMan' } },
    { text: ' bye' },
  ]);
});

test('tokens still win and mix with bare names', () => {
  const segs = emoteSegments('a [emote:99999:OK] b KEKW', map);
  assert.deepEqual(segs, [
    { text: 'a ' },
    { emote: { id: '99999', name: 'OK' } },
    { text: ' b ' },
    { emote: { id: '37226', name: 'KEKW' } },
  ]);
  assert.deepEqual(emoteSegments('plain text', map), [{ text: 'plain text' }]);
  assert.deepEqual(emoteSegments('', map), []);
});

test('emoteUrl points at Kick CDN with a numeric id', () => {
  assert.equal(emoteUrl('37226'), 'https://files.kick.com/emotes/37226/fullsize');
});
