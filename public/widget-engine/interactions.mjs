// Restored minimal ES module stub (original file truncated during GitHub import)
export function winner(board = '---------') {
  const lines = [
    [0, 1, 2], [3, 4, 5], [6, 7, 8],
    [0, 3, 6], [1, 4, 7], [2, 5, 8],
    [0, 4, 8], [2, 4, 6],
  ];
  for (const [a, b, c] of lines) {
    if (board[a] !== '-' && board[a] === board[b] && board[b] === board[c]) {
      return board[a];
    }
  }
  return board.includes('-') ? '' : 'مساوی';
}

export function turn(board = '---------', index = 0) {
  const arr = [...board.padEnd(9, '-').slice(0, 9)];
  if (arr[index] !== '-' || winner(arr.join(''))) return arr.join('');
  const xCount = arr.filter((v) => v === 'X').length;
  const oCount = arr.filter((v) => v === 'O').length;
  arr[index] = xCount <= oCount ? 'X' : 'O';
  return arr.join('');
}
