export const voteStart = Date.parse('2026-12-31T21:00:00+03:30');
export const voteEnd = Date.parse('2027-01-14T21:00:00+03:30');

export function getVoteClock(now: number) {
  if (now >= voteEnd) return null;
  const open = now >= voteStart;
  const seconds = Math.ceil(((open ? voteEnd : voteStart) - now) / 1000);
  return {
    open,
    digits: [
      Math.floor(seconds / 86400),
      Math.floor(seconds / 3600) % 24,
      Math.floor(seconds / 60) % 60,
      seconds % 60,
    ],
  };
}
