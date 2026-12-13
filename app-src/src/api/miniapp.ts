import { API_BASE_URL, type ApiResult } from './client';
import type {
  BotSettings,
  ChatMessage,
  DonationGoal,
  DonationRecord,
  RaffleState,
  StreamEvent,
  StreamMeta,
} from '../types/patogh';

export interface MiniAppBootstrapPayload {
  channel?: string;
  stream?: Partial<StreamMeta>;
  messages?: ChatMessage[];
  events?: StreamEvent[];
  donationGoal?: Partial<DonationGoal>;
  donations?: DonationRecord[];
  raffle?: Partial<RaffleState>;
  settings?: Partial<BotSettings>;
}

async function requestMiniAppApi<T>(
  path: string,
  initData: string,
  options: RequestInit = {}
): Promise<ApiResult<T>> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);

  try {
    const hasBody = options.body !== undefined && options.body !== null;
    const headers: Record<string, string> = {
      ...(hasBody ? { 'Content-Type': 'application/json' } : {}),
      ...(initData ? { 'X-Telegram-Init-Data': initData } : {}),
      ...((options.headers as Record<string, string>) || {}),
    };

    const res = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      credentials: 'include',
      signal: controller.signal,
      headers,
    });

    clearTimeout(timer);

    if (!res.ok) {
      return {
        ok: false,
        data: null,
        status: res.status,
        error: `HTTP ${res.status}`,
      };
    }

    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      return { ok: true, data: null, status: res.status };
    }

    const json = (await res.json()) as T;
    return { ok: true, data: json, status: res.status };
  } catch (err) {
    clearTimeout(timer);
    return {
      ok: false,
      data: null,
      status: 0,
      error: err instanceof Error ? err.message : 'Network error',
    };
  }
}

export const miniAppApi = {
  getBootstrap: (initData: string) =>
    requestMiniAppApi<any>('/api/tg/cockpit', initData),

  sendChatMessage: (initData: string, text: string, replyToId?: string) =>
    requestMiniAppApi<any>('/api/tg/chat/say', initData, {
      method: 'POST',
      body: JSON.stringify({ text, reply_to_message_id: replyToId }),
    }),

  updateStream: async (initData: string, payload: { isLive?: boolean; title?: string; category?: string }) => {
    if (payload.title) await requestMiniAppApi<any>('/api/tg/stream/title', initData, {
      method: 'POST', body: JSON.stringify({ title: payload.title }),
    });
    if (payload.category) return requestMiniAppApi<any>('/api/tg/stream/category', initData, {
      method: 'POST', body: JSON.stringify({ name: payload.category }),
    });
    return { ok: true, data: null, status: 200 } as ApiResult<any>;
  },

  drawRaffle: (_initData: string) =>
    Promise.resolve({ ok: false, data: null, status: 501, error: 'قرعه‌کشی از پنل وب انجام می‌شود' } as ApiResult<any>),

  updateQuickSettings: (_initData: string, _payload: Partial<BotSettings>) =>
    Promise.resolve({ ok: false, data: null, status: 501, error: 'تنظیمات سریع از پنل وب انجام می‌شود' } as ApiResult<any>),
};
