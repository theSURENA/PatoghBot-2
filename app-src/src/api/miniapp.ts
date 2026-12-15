import { requestApi, type ApiResult } from './client';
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
  const result = await requestApi<T>(path, {
    ...options,
    headers: initData ? { 'X-Telegram-Init-Data': initData } : {},
  });
  const body = result.data as any;
  if (result.ok && (!body || body.ok === false)) {
    return { ...result, ok: false, error: body?.message || 'پاسخ سرور معتبر نیست' };
  }
  return result;
}

export const miniAppApi = {
  getBootstrap: (initData: string) =>
    requestMiniAppApi<any>('/api/tg/cockpit', initData),

  sendChatMessage: (initData: string, text: string, replyToId?: string) =>
    requestMiniAppApi<any>('/api/tg/chat/say', initData, {
      method: 'POST',
      body: JSON.stringify({ text, reply_to_message_id: replyToId }),
    }),

  updateStream: async (initData: string, title: string, category: string) => {
    const base = initData ? '/api/tg' : '/api';
    let match;
    if (category) {
      const search = await requestMiniAppApi<any>(base + '/categories/search?q=' + encodeURIComponent(category), initData);
      if (!search.ok) return { error: search.error };
      match = search.data.items?.find((item: any) => item.name?.toLowerCase() === category.toLowerCase());
      if (!match?.id) return { error: 'نام دقیق دسته‌بندی Kick را وارد کنید.' };
    }
    const post = (path: string, body: object) => requestMiniAppApi<any>(base + '/stream/' + path, initData,
      { method: 'POST', body: JSON.stringify(body) });
    let savedTitle;
    if (title) {
      const result = await post('title', { title });
      if (!result.ok || !result.data?.title) return { error: result.error || 'عنوان ذخیره نشد' };
      savedTitle = result.data.title;
    }
    if (match) {
      const result = await post('category', { category_id: match.id, name: match.name });
      if (!result.ok || !result.data?.ok) return { title: savedTitle,
        error: (savedTitle ? 'عنوان ذخیره شد، اما دسته‌بندی تغییر نکرد. ' : '') + (result.error || 'خطای دسته‌بندی') };
    }
    return { title: savedTitle, category: match?.name };
  },

  drawRaffle: (_initData: string) =>
    Promise.resolve({ ok: false, data: null, status: 501, error: 'قرعه‌کشی از پنل وب انجام می‌شود' } as ApiResult<any>),

  updateQuickSettings: (_initData: string, _payload: Partial<BotSettings>) =>
    Promise.resolve({ ok: false, data: null, status: 501, error: 'تنظیمات سریع از پنل وب انجام می‌شود' } as ApiResult<any>),
};
