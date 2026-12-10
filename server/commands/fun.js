// Fun content store: riddles (with answers), jokes, trivia and
// magic-8-ball answers. Ported from Khamseh (arhamepa-bot lib/fun.js):
// same cycle-without-repeats behaviour and the same word-boundary
// answer matching — but DATA ONLY. Khamseh's persisted cycle state
// (data/fun-state.json) was NOT ported: PatoghBot is multi-channel, so
// each channel gets its own in-memory FunStore instance (see bot.js
// funFor()); a process restart reshuffles the cycles. No API calls —
// instant and free, so !معما / !جوک / !8ball / !تریویا never touch any
// external service. Channel-specific jokes (mentioning Parham or
// Khamseh by name) were dropped from the data file when porting, since
// this bot serves many channels.

function shuffledOrder(n) {
  const order = Array.from({ length: n }, (_, i) => i);
  for (let i = order.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

function normalizeAnswer(s, zwnjToSpace = false) {
  // zwnjToSpace=false drops the half-space (ZWNJ), so «می‌شود» and
  // «میشود» match; zwnjToSpace=true turns it into a word break, so
  // «حوله‌ست» still contains the word «حوله». answerMatches tries
  // both, because both spellings are common on phone keyboards.
  const z = zwnjToSpace ? ' ' : '';
  return String(s || '')
    .trim()
    .toLowerCase()
    // Arabic-keyboard letters -> Persian: phones type ي ك where the
    // stored answer uses ی ک — without this, correct answers typed on
    // a phone never match.
    .replace(/[ي]/g, 'ی')
    .replace(/[ك]/g, 'ک')
    .replace(/[ة]/g, 'ه')
    .replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d))
    .replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))
    .replace(/[؟?!.،,]/g, '')
    .replace(/[‌‍​]/g, z)
    .replace(/\s+/g, ' ');
}

// Word-boundary-aware match: the answer matches when it appears as a
// whole word or phrase in the message («جواب برج ایفل بود» matches
// «برج ایفل»; «پاریسی» does NOT match «پاریس»; «111» does NOT match
// «11»). Both sides are normalized first, in both ZWNJ forms.
function answerMatches(msg, ans) {
  if (!msg || !ans) return false;
  const m1 = normalizeAnswer(msg);
  const a1 = normalizeAnswer(ans);
  if ((` ${m1} `).includes(` ${a1} `)) return true;
  const m2 = normalizeAnswer(msg, true);
  const a2 = normalizeAnswer(ans, true);
  return (` ${m2} `).includes(` ${a2} `);
}

class FunStore {
  constructor(data = {}) {
    this.riddles = Array.isArray(data.riddles) ? data.riddles : [];
    this.jokes = Array.isArray(data.jokes) ? data.jokes : [];
    this.eightBall = Array.isArray(data.eightBall) ? data.eightBall : [];
    this.trivia = Array.isArray(data.trivia) ? data.trivia : [];
    this._riddleOrder = shuffledOrder(this.riddles.length);
    this._riddleIdx = 0;
    this._jokeOrder = shuffledOrder(this.jokes.length);
    this._jokeIdx = 0;
    this._triviaOrder = shuffledOrder(this.trivia.length);
    this._triviaIdx = 0;
    this.currentRiddle = null; // { q, a } — the last riddle asked, for !جواب
    this.currentTrivia = null; // { q, a } — the active trivia question
  }

  riddle() {
    if (!this.riddles.length) return null;
    if (this._riddleIdx >= this._riddleOrder.length) {
      this._riddleOrder = shuffledOrder(this.riddles.length);
      this._riddleIdx = 0;
    }
    const r = this.riddles[this._riddleOrder[this._riddleIdx]];
    this._riddleIdx += 1;
    this.currentRiddle = r;
    return r;
  }

  riddleAnswer() {
    return this.currentRiddle ? this.currentRiddle.a : null;
  }

  joke() {
    if (!this.jokes.length) return null;
    if (this._jokeIdx >= this._jokeOrder.length) {
      this._jokeOrder = shuffledOrder(this.jokes.length);
      this._jokeIdx = 0;
    }
    const j = this.jokes[this._jokeOrder[this._jokeIdx]];
    this._jokeIdx += 1;
    return j;
  }

  eightBallAnswer() {
    if (!this.eightBall.length) return null;
    return this.eightBall[Math.floor(Math.random() * this.eightBall.length)];
  }

  // Trivia: ask a question, then check chatters' answers. The first
  // correct answer wins (the dispatcher awards the points).
  triviaQuestion() {
    if (!this.trivia.length) return null;
    if (this._triviaIdx >= this._triviaOrder.length) {
      this._triviaOrder = shuffledOrder(this.trivia.length);
      this._triviaIdx = 0;
    }
    const q = this.trivia[this._triviaOrder[this._triviaIdx]];
    this._triviaIdx += 1;
    this.currentTrivia = q;
    return q;
  }

  checkTriviaAnswer(text) {
    if (!this.currentTrivia) return false;
    return answerMatches(text, this.currentTrivia.a);
  }

  // Riddles: same matching as trivia — a chatter answering with
  // !معما <جواب> wins, not just !معما جواب.
  checkRiddleAnswer(text) {
    if (!this.currentRiddle) return false;
    return answerMatches(text, this.currentRiddle.a);
  }

  clearTrivia() { this.currentTrivia = null; }

  clearRiddle() { this.currentRiddle = null; }
}

module.exports = { FunStore, normalizeAnswer, answerMatches };
