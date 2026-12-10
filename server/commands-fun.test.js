const test = require('node:test');
const assert = require('node:assert/strict');
const { FunStore, normalizeAnswer, answerMatches } = require('./commands/fun');
const funData = require('./data/fun.json');

test('fun.json data ports cleanly: no channel-specific names, pools non-empty', () => {
  assert.equal(funData.jokes.length, 166);
  assert.equal(funData.riddles.length, 14);
  assert.equal(funData.trivia.length, 10);
  assert.equal(funData.eightBall.length, 12);
  for (const joke of funData.jokes) {
    assert.doesNotMatch(joke, /پرهام|خمسه/);
  }
  for (const item of funData.trivia) {
    assert.doesNotMatch(item.q, /پرهام|خمسه/);
    assert.doesNotMatch(item.a, /پرهام|خمسه/);
  }
});

test('joke cycle has no repeats until the whole pool is told', () => {
  const store = new FunStore({ jokes: ['a', 'b', 'c', 'd', 'e'] });
  const seen = new Set();
  for (let i = 0; i < 5; i += 1) seen.add(store.joke());
  assert.equal(seen.size, 5);
  assert.ok(store.joke(), 'a new cycle starts after exhaustion');
});

test('riddle and trivia flows: ask, match, reveal, clear', () => {
  const store = new FunStore({
    riddles: [{ q: 'Q1', a: 'حوله' }, { q: 'Q2', a: 'ابر' }],
    trivia: [{ q: 'T1', a: 'پاریس' }],
    eightBall: ['آره'],
  });
  assert.equal(store.riddleAnswer(), null);
  const r = store.riddle();
  assert.equal(store.riddleAnswer(), r.a);
  assert.equal(store.checkRiddleAnswer(`جواب ${r.a} بود`), true);
  assert.equal(store.checkRiddleAnswer('یک جواب کاملاً نامربوط'), false);
  store.clearRiddle();
  assert.equal(store.riddleAnswer(), null);

  const q = store.triviaQuestion();
  assert.equal(q.q, 'T1');
  assert.equal(store.checkTriviaAnswer('پاریس'), true);
  assert.equal(store.checkTriviaAnswer('لندن'), false);
  store.clearTrivia();
  assert.equal(store.checkTriviaAnswer('پاریس'), false);
  assert.equal(store.eightBallAnswer(), 'آره');
});

test('answerMatches: word boundaries, ZWNJ and Arabic-keyboard letters', () => {
  assert.equal(answerMatches('جواب برج ایفل بود', 'برج ایفل'), true);
  assert.equal(answerMatches('پاریسی', 'پاریس'), false);
  assert.equal(answerMatches('111', '11'), false);
  assert.equal(answerMatches('می‌شود', 'میشود'), true);
  assert.equal(answerMatches('حوله‌ست', 'حوله'), true);
  assert.equal(answerMatches('ميشود', 'می‌شود'), true);
  assert.equal(answerMatches('عدد ۱۱ است', '11'), true);
  assert.equal(answerMatches('', 'پاریس'), false);
  assert.equal(normalizeAnswer('می‌شود'), 'میشود');
});
