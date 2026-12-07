// Persian text normalization for chat filters. Run it before any banned-word or spam check.
// Used by the live webhook word filter; matches only flag messages for manual review.
const ZERO_WIDTH = /[\u200B-\u200F\u202A-\u202E\u2060-\u2064\uFEFF]/g; // includes ZWNJ and ZWJ
const TATWEEL = /\u0640/g;
const DIACRITICS = /[\u064B-\u065F\u0670\u06D6-\u06DC\u06DF-\u06E4\u06E7\u06E8\u06EA-\u06ED]/g;
const BETWEEN_LETTERS = /(?<=\p{L})[\s.\-_*|/\\,\u060C\u066B\u066C]+(?=\p{L})/gu;

const DIGITS = {};
'۰۱۲۳۴۵۶۷۸۹'.split('').forEach((d, i) => { DIGITS[d] = String(i); });
'٠١٢٣٤٥٦٧٨٩'.split('').forEach((d, i) => { DIGITS[d] = String(i); });

function normalize(input) {
  let s = String(input ?? '').normalize('NFKC');
  s = s.replace(ZERO_WIDTH, '').replace(TATWEEL, '').replace(DIACRITICS, '');
  s = s.replace(/ك/g, 'ک').replace(/ي/g, 'ی').replace(/ى/g, 'ی').replace(/ة/g, 'ه');
  s = s.replace(/[۰-۹٠-٩]/g, (d) => DIGITS[d] ?? d);
  return s.toLowerCase();
}

// "ک ل ا س" and "ک.ل.ا.س" become "کلاس": separators between two letters are removed.
function squash(input) {
  return normalize(input).replace(BETWEEN_LETTERS, '');
}

function containsBanned(text, words) {
  const plain = normalize(text);
  const compact = squash(text);
  return (words || []).some((w) => {
    const word = normalize(w);
    if (!word) return false;
    return plain.includes(word) || compact.includes(word.replace(/\s+/g, ''));
  });
}

module.exports = { normalize, squash, containsBanned };
