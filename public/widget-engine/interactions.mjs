import { digits } from './format.mjs';

const winning = ['012', '345', '678', '036', '147', '258', '048', '246'];
export function winner(board) {
  const line = winning.find(
    ([a, b, c]) => board[a] !== '-' && board[a] === board[b] && board[a] === board[c],
  );
  return line ? board[line[0]] : board.includes('-') ? '' : 'مساوی';
}
export function turn(board, i) {
  if (!Number.isInteger(i) || board[i] !== '-' || winner(board)) return board;
  const b = Array.from(board);
  b[i] = '×';
  if (!winner(b)) {
    const free = [4, 0, 8, 2, 6, 1, 3, 5, 7].filter((j) => b[j] === '-');
    const finish = (v) => free.find((j) => winner(b.map((t, k) => (k === j ? v : t))) === v);
    b[finish('○') ?? finish('×') ?? free[0]] = '○';
  }
  return b.join('');
}
export function chatMove(board, message) {
  const input = digits(message.trim().toLowerCase(), 'en');
  if (input === '!play' && winner(board)) return '---------';
  const move = /^!move ([a-c])([1-3])$/.exec(input);
  return move ? turn(board, (move[1].charCodeAt(0) - 97) * 3 + Number(move[2]) - 1) : board;
}
export function wordResult(word, guess) {
  const target = Array.from(word);
  const letters = Array.from(guess);
  letters.forEach((v, i) => {
    if (v === target[i]) target[i] = null;
  });
  return letters.map((v, i) => {
    if (v === word[i]) return 'hit';
    const j = target.indexOf(v);
    if (j === -1) return 'miss';
    target[j] = null;
    return 'near';
  });
}
