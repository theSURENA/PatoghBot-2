// Exponential reconnect backoff with ±30% jitter. A VPN toggle or
// server/IP change kills every socket at once; jitter keeps widgets,
// dock and dashboard from retrying in lockstep against the origin.
export function reconnectDelayMs(attempt: number, capMs = 30_000, random: () => number = Math.random): number {
  const base = Math.min(capMs, 1000 * 2 ** Math.max(0, Math.floor(attempt)));
  return Math.round(base * (0.7 + random() * 0.6));
}
