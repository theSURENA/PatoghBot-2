// Pure stream-status derivation for the live control room.
//
// Honesty rules (no fake numbers):
// - Live state, viewers and start time come from the platform (Kick) data
//   the server already polls/webhooks into live_state. Kick's public API
//   exposes no bitrate or ingest lag, so those are NEVER derived from it.
// - Bitrate is shown only when the streamer's own OBS bridge measured it
//   (server computes kbps from OBS outputBytes deltas). Without OBS it is
//   null with an explicit reason, not an estimate dressed as a measurement.
// - Lag is the median chat-webhook arrival delay: a rough estimate of how
//   far behind chat is, labelled as an estimate wherever it is shown.

export interface PlatformStatus {
  is_live?: boolean | number;
  viewers?: number | null;
  started_at?: number | null;
  updated_at?: number | null;
}

export interface ObsMetrics {
  live?: boolean;
  kbps?: number | null;
  dropped?: number | null;
  fps?: number | null;
  duration?: number | null;
  reconnecting?: boolean;
}

export interface StreamStatusInput {
  connected?: boolean;
  browser?: boolean;
  metrics?: ObsMetrics | null;
  chatMs?: number | null;
  platform?: PlatformStatus | null;
  warning?: string | null;
}

export interface StreamStatus {
  known: boolean; // platform state known at all
  live: boolean;
  viewers: number | null; // null when offline/unknown, never invented
  uptimeSec: number | null;
  startedAt: number | null;
  platformAgeSec: number | null; // how old the platform snapshot is
  stale: boolean; // platform snapshot older than STALE_MS
  bitrateKbps: number | null; // measured by OBS only
  bitrateReason: string | null; // why bitrate is unavailable
  lagMs: number | null; // estimate: median chat arrival delay
  obsConnected: boolean;
  obsLive: boolean | null; // OBS output state, null when OBS not connected
  mismatch: string | null; // OBS vs platform disagree (e.g. OBS live, platform offline)
  warning: string | null;
}

export const STALE_MS = 90_000;

const finite = (v: unknown): number | null =>
  typeof v === 'number' && Number.isFinite(v) ? v : null;

export function deriveStreamStatus(input: StreamStatusInput | null | undefined, now: number): StreamStatus {
  const platform = input?.platform ?? null;
  const metrics = input?.metrics ?? null;
  const obsConnected = !!input?.connected && !!input?.browser;
  const known = !!platform;
  const live = !!platform?.is_live;
  const startedAt = live ? finite(platform?.started_at) : null;
  const updatedAt = finite(platform?.updated_at);
  const platformAgeSec = updatedAt == null ? null : Math.max(0, Math.floor((now - updatedAt) / 1000));

  const kbps = finite(metrics?.kbps);
  const bitrateKbps = obsConnected && metrics?.live && kbps != null && kbps > 0 ? Math.round(kbps) : null;
  const bitrateReason = bitrateKbps != null ? null
    : !obsConnected ? 'OBS متصل نیست؛ Kick بیت‌ریت نمی‌دهد'
    : !metrics ? 'دادهٔ سلامت OBS هنوز نرسیده'
    : !metrics.live ? 'پخش OBS خاموش است'
    : 'در حال اندازه‌گیری از OBS…';

  const chatMs = finite(input?.chatMs);
  const obsLive = obsConnected && metrics ? !!metrics.live : null;

  let mismatch: string | null = null;
  if (known && obsLive === true && !live) mismatch = 'OBS در حال پخش است ولی Kick هنوز آفلاین نشان می‌دهد؛ ممکن است تازه شروع شده باشد یا کلید پخش اشتباه باشد.';
  else if (known && obsLive === false && live) mismatch = 'Kick زنده نشان می‌دهد ولی خروجی OBS خاموش است؛ ممکن است پخش از جای دیگری باشد یا وضعیت Kick قدیمی باشد.';

  return {
    known,
    live,
    viewers: live ? Math.max(0, Math.round(finite(platform?.viewers) ?? 0)) : null,
    uptimeSec: startedAt == null ? null : Math.max(0, Math.floor((now - startedAt) / 1000)),
    startedAt,
    platformAgeSec,
    stale: updatedAt != null && now - updatedAt > STALE_MS,
    bitrateKbps,
    bitrateReason,
    lagMs: chatMs != null && chatMs >= 0 ? Math.round(chatMs) : null,
    obsConnected,
    obsLive,
    mismatch,
    warning: input?.warning || null,
  };
}

// HH:MM:SS (hours may exceed 24 for marathon streams); null-safe.
export function formatUptime(totalSec: number | null | undefined): string | null {
  if (totalSec == null || !Number.isFinite(totalSec) || totalSec < 0) return null;
  const s = Math.floor(totalSec);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(Math.floor(s / 3600))}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}`;
}

// Backoff for reconnecting the browser bridge's cloud socket (the OBS
// socket itself is never auto-reconnected: the password is cleared after
// Identify, so re-authenticating would require keeping it around).
export function reconnectDelayMs(attempt: number): number {
  if (!Number.isFinite(attempt) || attempt < 0) return 2000;
  return Math.min(30_000, 2000 * 2 ** Math.floor(attempt));
}
export const MAX_CLOUD_RECONNECTS = 12;
