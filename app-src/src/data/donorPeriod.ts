// Matches server/reports.periodStart, including the Iranian Saturday week.
export function donorStart(period: 'today' | 'week' | 'month' | 'all', now = Date.now()) {
  if (period === 'all') return 0;
  const day = 86400000;
  const offset = 3.5 * 3600000;
  const start = Math.floor((now + offset) / day) * day - offset;
  if (period === 'week') return start - ((new Date(now + offset).getUTCDay() + 1) % 7) * day;
  if (period === 'month') {
    const date = new Intl.DateTimeFormat('en-u-ca-persian', { day: 'numeric', timeZone: 'Asia/Tehran' });
    return start - (Number(date.format(now)) - 1) * day;
  }
  return start;
}
