import type { ChatMessage } from '../types/patogh';

const tehran = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Tehran', hourCycle: 'h23',
  year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit',
});

function localTime(time: number) {
  const parts = Object.fromEntries(tehran.formatToParts(time).map(p => [p.type, Number(p.value)]));
  return { day: Date.UTC(parts.year, parts.month - 1, parts.day), hour: parts.hour };
}

// This window is bounded by the available chat buffer, not a channel-wide history.
export function chatWindows(messages: readonly Pick<ChatMessage, 'timestampMs' | 'deleted'>[],
                            days: number, now = Date.now()) {
  const oldest = localTime(now).day - (days - 1) * 86400000;
  const counts = Array<number>(12).fill(0);
  for (const { timestampMs, deleted } of messages) {
    if (deleted || !Number.isFinite(timestampMs) || timestampMs <= 0 || timestampMs > now) continue;
    const { day, hour } = localTime(timestampMs);
    if (day >= oldest) counts[Math.floor(hour / 2)]++;
  }
  return counts.map((count, i) => ({ count, start: i * 2 }))
    .filter(s => s.count > 0).sort((a, b) => b.count - a.count || a.start - b.start).slice(0, 6);
}
