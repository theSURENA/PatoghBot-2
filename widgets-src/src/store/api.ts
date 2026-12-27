// Batch 15 part 1 — API client replacing the Studio localStorage store.
//
// Management calls ride the dashboard session cookie (/api/widgets,
// owner + moderator of the active channel). The raw Browser Source
// token comes back only from create/duplicate/rotate; list/get carry it
// masked (token_masked), so copy-link is only possible right after one
// of those actions — after a reload the honest path is rotating.
//
// The OBS renderer has no session: PollingWidgetEventSource long-polls
// the token-authenticated /api/widget-render/events endpoint (batch 18:
// ?wait=1 holds an empty answer up to 15s and wakes on the next real
// event, replacing the old fixed 2s poll) with an opaque cursor and
// fans WidgetEvents out to the renderer, exactly like the simulator
// bus does in preview.
import type { ChannelPointReward, WidgetConfig, WidgetEvent, WidgetEventSource } from '../contract/types';
import { reconnectDelayMs } from './reconnect';

export interface WidgetApiResult {
  widget: WidgetConfig;
  token?: string;
  url?: string;
}

async function apiJson<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    ...init,
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const message = typeof data.message === 'string' ? data.message : 'درخواست ناموفق بود';
    throw new Error(message);
  }
  return data as T;
}

export const isMaskedToken = (w: WidgetConfig): boolean =>
  Boolean((w as WidgetConfig & { token_masked?: boolean }).token_masked) || w.token.startsWith('•');

export const renderUrlOf = (w: WidgetConfig): string =>
  `${window.location.origin}/widget/${w.type}?token=${encodeURIComponent(w.token)}`;

export async function listWidgets(): Promise<WidgetConfig[]> {
  const data = await apiJson<{ widgets: WidgetConfig[] }>('/api/widgets');
  return data.widgets;
}

export function createWidget(config: WidgetConfig): Promise<WidgetApiResult> {
  return apiJson('/api/widgets', { method: 'POST', body: JSON.stringify({ config }) });
}

export async function updateWidget(config: WidgetConfig): Promise<WidgetConfig> {
  const data = await apiJson<{ widget: WidgetConfig }>(`/api/widgets/${encodeURIComponent(config.id)}`, {
    method: 'PATCH',
    body: JSON.stringify({ config }),
  });
  return data.widget;
}

export function deleteWidget(id: string): Promise<{ ok: boolean }> {
  return apiJson(`/api/widgets/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export function duplicateWidget(id: string): Promise<WidgetApiResult> {
  return apiJson(`/api/widgets/${encodeURIComponent(id)}/duplicate`, { method: 'POST', body: '{}' });
}

export function rotateWidgetToken(id: string): Promise<WidgetApiResult> {
  return apiJson(`/api/widgets/${encodeURIComponent(id)}/rotate-token`, { method: 'POST', body: '{}' });
}

export function sendWidgetTest(id: string): Promise<{ ok: boolean }> {
  return apiJson(`/api/widgets/${encodeURIComponent(id)}/test`, { method: 'POST', body: '{}' });
}

// Real Kick channel-point rewards for the builder tab, when the channel
// has rewards scope. Edits inside the builder stay a local preview —
// reward management itself lives in the dashboard channel-points section.
export async function listChannelPointRewards(): Promise<ChannelPointReward[]> {
  try {
    const data = await apiJson<{
      rewards?: Array<{ id: string; title: string; cost: number; is_enabled?: boolean; is_paused?: boolean }>;
    }>('/api/channel-points');
    if (!Array.isArray(data.rewards)) return [];
    return data.rewards.map((r) => ({
      id: String(r.id),
      title: String(r.title || ''),
      cost: Number(r.cost) || 0,
      color: '#B5F23D',
      icon: 'sparkles',
      enabled: r.is_enabled !== false && !r.is_paused,
      inputRequirement: 'optional' as const,
      globalCooldownSec: 0,
      userCooldownSec: 0,
      maxPerStream: 0,
      allowedRoles: ['everyone' as const],
      requireManualApproval: false,
      actions: [],
    }));
  } catch {
    return [];
  }
}

// ---------- OBS renderer data ----------

export interface RenderConfigResult {
  widget: WidgetConfig;
  config_version: number;
}

export async function fetchRenderConfig(type: string, token: string): Promise<RenderConfigResult> {
  const qs = new URLSearchParams({ type, token });
  const res = await fetch(`/api/widget-render/config?${qs.toString()}`, { credentials: 'omit' });
  if (!res.ok) throw new Error('invalid_link');
  return (await res.json()) as RenderConfigResult;
}

interface RenderEventsResult {
  enabled: boolean;
  config_version: number;
  events: WidgetEvent[];
  cursor: string;
}

export class PollingWidgetEventSource implements WidgetEventSource {
  private listeners = new Set<(event: WidgetEvent) => void>();
  private cursor = '';
  private running = false;
  private generation = 0;
  private abort: AbortController | null = null;
  private failures = 0;
  private wakeSleep: (() => void) | null = null;
  private onlineInterrupted = false;
  // VPN toggle / IP change: the held long-poll can sit half-open in
  // OBS/CEF for minutes without resolving or erroring. Abort it (and
  // any backoff sleep) the moment the network reports back, then
  // resume from the same cursor — no missed or duplicated alerts.
  private onOnline = (): void => {
    this.failures = 0;
    this.onlineInterrupted = true;
    this.abort?.abort();
    this.wakeSleep?.();
  };
  configVersion = 0;
  onConfigVersion: ((version: number) => void) | null = null;
  onAuthError: (() => void) | null = null;

  constructor(
    private type: string,
    private token: string,
  ) {}

  subscribe(listener: (event: WidgetEvent) => void): () => void {
    this.listeners.add(listener);
    this.start();
    return () => {
      this.listeners.delete(listener);
      if (this.listeners.size === 0) this.stop();
    };
  }

  private start(): void {
    if (this.running) return;
    this.running = true;
    window.addEventListener('online', this.onOnline);
    void this.loop(++this.generation);
  }

  private stop(): void {
    this.running = false;
    window.removeEventListener('online', this.onOnline);
    this.wakeSleep?.();
    this.generation += 1; // any loop still unwinding is now stale
    // Abort the held long-poll at once; the loop sees running=false
    // (or the abort) and exits without scheduling anything.
    this.abort?.abort();
    this.abort = null;
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => {
      const done = () => { window.clearTimeout(timer); this.wakeSleep = null; resolve(); };
      const timer = window.setTimeout(done, ms);
      this.wakeSleep = done;
    });
  }

  private async loop(generation: number): Promise<void> {
    while (this.running && generation === this.generation) {
      const startedAt = Date.now();
      let hadEvents = false;
      try {
        const qs = new URLSearchParams({ type: this.type, token: this.token });
        if (this.cursor) {
          qs.set('cursor', this.cursor);
          qs.set('wait', '1'); // first poll never waits: history + snapshot now
        }
        const controller = new AbortController();
        this.abort = controller;
        // Server holds an empty long-poll up to 30s; abort at 35s so a
        // half-open connection after a VPN/IP change cannot freeze
        // the widget. The cursor is kept, so resume loses nothing.
        const timeout = window.setTimeout(() => controller.abort(), 35_000);
        let res: Response;
        let data: RenderEventsResult;
        try {
          res = await fetch(`/api/widget-render/events?${qs.toString()}`, {
            credentials: 'omit',
            signal: controller.signal,
          });
          if (!this.running || generation !== this.generation) return;
          if (res.status === 401) {
            this.stop();
            this.onAuthError?.();
            return;
          }
          if (!res.ok) throw new Error(`render_events_${res.status}`);
          data = (await res.json()) as RenderEventsResult;
        } finally {
          window.clearTimeout(timeout);
          if (this.abort === controller) this.abort = null;
        }
        if (!this.running || generation !== this.generation) return;
        this.failures = 0;
        this.cursor = data.cursor || this.cursor;
        if (data.config_version && data.config_version !== this.configVersion) {
          this.configVersion = data.config_version;
          this.onConfigVersion?.(data.config_version);
        }
        hadEvents = (data.events || []).length > 0;
        for (const event of data.events || []) {
          for (const listener of this.listeners) listener(event);
        }
      } catch (e) {
        if (!this.running || generation !== this.generation) return;
        // Timeout/online abort and network blips all land here: keep
        // the cursor, back off 1s→15s with jitter, retry. An 'online'
        // event wakes the sleep immediately.
        void e;
        if (this.onlineInterrupted) { this.onlineInterrupted = false; continue; }
        await this.sleep(reconnectDelayMs(this.failures++, 15_000));
        continue;
      }
      // Immediate next long-poll — except an instant empty answer
      // (waiter cap reached, widget disabled, older server) must not
      // spin into a busy loop, so pace those to ~2/s at most.
      const elapsed = Date.now() - startedAt;
      if (!hadEvents && elapsed < 400) await this.sleep(400 - elapsed);
    }
  }
}
