import type {
  AppNotification,
  BotSettings,
  ChatTimer,
  ConnectionStatus,
  CustomCommand,
  DonationGoal,
  DonationRecord,
  LeaderboardUser,
  ModeratorItem,
  ReportsData,
  ServiceStatusPayload,
  StreamEvent,
  StreamMeta,
  UserSession,
} from '../types/patogh';

export const API_BASE_URL = '';
export const KICK_OAUTH_START_URL = `${API_BASE_URL}/auth/kick/start?role=streamer`;

export interface ApiResult<T> {
  ok: boolean;
  data: T | null;
  status: number;
  error?: string;
}

async function requestApi<T>(
  path: string,
  options: RequestInit = {}
): Promise<ApiResult<T>> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);

  try {
    const hasBody = options.body !== undefined && options.body !== null;
    const headers: Record<string, string> = {
      ...(hasBody ? { 'Content-Type': 'application/json' } : {}),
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
      // Surface the server's own Persian message — a bare HTTP code hid
      // real save failures (e.g. Kick refusing a reward edit) behind a
      // generic toast while the UI claimed success.
      let message = `HTTP ${res.status}`;
      try {
        const body = (await res.json()) as any;
        if (body?.message) message = String(body.message);
        else if (body?.error) message = String(body.error);
      } catch { /* non-JSON error body */ }
      return { ok: false, data: null, status: res.status, error: message };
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

export interface DashboardPayload {
  stream?: Partial<StreamMeta>;
  events?: StreamEvent[];
  topChatters?: LeaderboardUser[];
  donationGoal?: Partial<DonationGoal>;
  donations?: DonationRecord[];
  settings?: Partial<BotSettings>;
}

export const patoghApi = {
  getMe: () => requestApi<any>('/api/me?optional=1'),
  getMeFull: () => requestApi<any>('/api/me'),
  getCockpit: () => requestApi<any>('/api/cockpit'),
  getChat: (filter = 'all') => requestApi<any>(`/api/chat?filter=${filter}`),
  sayChat: (text: string, replyTo?: string) => requestApi<any>('/api/chat/say', { method: 'POST', body: JSON.stringify({ text, reply_to_message_id: replyTo }) }),
  deleteChat: (id: string) => requestApi<any>(`/api/chat/${encodeURIComponent(id)}/delete`, { method: 'POST', body: '{}' }),
  pinChat: (id: string) => requestApi<any>(`/api/chat/${encodeURIComponent(id)}/pin`, { method: 'POST', body: '{}' }),
  getChannelPoints: () => requestApi<any>('/api/channel-points'),
  getDonationGif: () => requestApi<any>('/api/donation-gif/rules'),
  getRaffles: () => requestApi<any>('/api/raffles'),
  getPolls: () => requestApi<any>('/api/polls'),
  getSongs: () => requestApi<any>('/api/songs'),
  getEngagement: () => requestApi<any>('/api/engagement'),
  getWidgets: () => requestApi<any>('/api/widgets'),
  getHistory: () => requestApi<any>('/api/history'),
  getTelegram: () => requestApi<any>('/api/telegram'),
  getDonations: () => requestApi<any>('/api/donations'),
  getRewards: () => requestApi<any>('/api/rewards'),
  createReward: (payload: Record<string, unknown>) => requestApi<any>('/api/rewards', { method: 'POST', body: JSON.stringify(payload) }),
  updateReward: (id: string, payload: Record<string, unknown>) => requestApi<any>(`/api/rewards/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  deleteReward: (id: string) => requestApi<any>(`/api/rewards/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  createChannelReward: (payload: Record<string, unknown>) => requestApi<any>('/api/channel-points/rewards', { method: 'POST', body: JSON.stringify(payload) }),
  updateChannelReward: (id: string, payload: Record<string, unknown>) => requestApi<any>(`/api/channel-points/rewards/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  deleteChannelReward: (id: string) => requestApi<any>(`/api/channel-points/rewards/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  putChannelRewardActions: (id: string, steps: unknown[]) => requestApi<any>(`/api/channel-points/rewards/${encodeURIComponent(id)}/actions`, { method: 'PUT', body: JSON.stringify({ steps }) }),
  createGifRule: (payload: Record<string, unknown>) => requestApi<any>('/api/donation-gif/rules', { method: 'POST', body: JSON.stringify(payload) }),
  updateGifRule: (id: string, payload: Record<string, unknown>) => requestApi<any>(`/api/donation-gif/rules/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  deleteGifRule: (id: string) => requestApi<any>(`/api/donation-gif/rules/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  createRaffle: (payload: Record<string, unknown>) => requestApi<any>('/api/raffles', { method: 'POST', body: JSON.stringify(payload) }),
  drawRaffle: (id: string) => requestApi<any>(`/api/raffles/${encodeURIComponent(id)}/draw`, { method: 'POST', body: '{}' }),
  closeRaffle: (id: string) => requestApi<any>(`/api/raffles/${encodeURIComponent(id)}/close`, { method: 'POST', body: '{}' }),
  searchCategories: (q: string) => requestApi<any>(`/api/categories/search?q=${encodeURIComponent(q)}`),
  getSocialStats: (force = false) => requestApi<any>(`/api/social/stats${force ? '?force=1' : ''}`),
  getMonitorToken: () => requestApi<any>('/api/monitor/token'),
  rotateMonitorToken: () => requestApi<any>('/api/monitor/token', { method: 'POST', body: '{}' }),
  getOverlayToken: () => requestApi<any>('/api/overlay/token'),
  logout: () => requestApi<any>('/api/logout', { method: 'POST', body: '{}' }),

  getDashboard: () => requestApi<DashboardPayload>('/api/dashboard'),

  getCommands: () =>
    requestApi<any>('/api/commands'),

  createCommand: (payload: { trigger: string; response: string; cooldownSec?: number; role?: string; minMessages?: number }) =>
    requestApi<any>('/api/commands', { method: 'POST', body: JSON.stringify({ name: payload.trigger.replace(/^!/, ''), response: payload.response, cooldown_sec: payload.cooldownSec, required_role: payload.role, min_messages: payload.minMessages || 0 }) }),

  updateCommand: (id: string, payload: Partial<CustomCommand>) =>
    requestApi<CustomCommand>(`/api/commands/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  deleteCommand: (id: string) =>
    requestApi<void>(`/api/commands/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  getTimers: () => requestApi<any>('/api/timers'),

  createTimer: (payload: Omit<ChatTimer, 'id'>) =>
    requestApi<ChatTimer>('/api/timers', {
      method: 'POST',
      body: JSON.stringify({ name: (payload as any).name, message: (payload as any).message, interval_sec: ((payload as any).intervalMinutes || 15) * 60 }),
    }),

  updateTimer: (id: string, payload: Partial<ChatTimer>) =>
    requestApi<ChatTimer>(`/api/timers/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  deleteTimer: (id: string) =>
    requestApi<void>(`/api/timers/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  getModerators: () => requestApi<any>('/api/moderators'),

  addModerator: (payload: { username: string; canEditCommands?: boolean; canManageRaffle?: boolean }) =>
    requestApi<ModeratorItem>('/api/moderators', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  removeModerator: (id: string) =>
    requestApi<void>(`/api/moderators/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  getReports: () => requestApi<any>('/api/reports'),
  getTopDonors: (period: string, limit: number) =>
    requestApi<any>(`/api/donations/top?period=${encodeURIComponent(period)}&limit=${limit}`),
  rotateWidgetToken: (id: string) =>
    requestApi<any>(`/api/widgets/${encodeURIComponent(id)}/rotate-token`, { method: 'POST', body: '{}' }),
  patchWidget: (id: string, payload: Record<string, unknown>) =>
    requestApi<any>(`/api/widgets/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(payload) }),

  getSetup: () => requestApi<any>('/api/setup'),

  postSetup: (payload: Record<string, unknown>) =>
    requestApi<Partial<ConnectionStatus>>('/api/setup', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getStatus: () => requestApi<Partial<ServiceStatusPayload>>('/api/status'),

  getWatchLeaderboard: (channel: string) =>
    requestApi<{ channel?: string; users?: LeaderboardUser[] }>(
      `/api/watch/${encodeURIComponent(channel)}`
    ),

  getNotifications: () => requestApi<any>('/api/notifications'),

  markNotificationsRead: () =>
    requestApi<any>('/api/notifications/read-all', { method: 'POST', body: '{}' }),
};
