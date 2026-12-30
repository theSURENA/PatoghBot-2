import {miniSession} from './miniSession.ts';
import type { CommandRow, TimerRow, StudioList, StudioSave } from './studio';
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
  code?: string;
}

export function channelPost(path: string, body: object = {}) {
  const init = (window as any).Telegram?.WebApp?.initData;
  return requestApi<any>((init ? '/api/tg' : '/api') + path, {
    method: 'POST', headers: init ? { 'X-Telegram-Init-Data': init } : {}, body: JSON.stringify(body),
  });
}

let activeWebChannel = '';
export function bindWebChannel(id?:number) {
  activeWebChannel = id ? String(id) : '';
}

const pendingWrites = new Set<string>();

export async function requestApi<T>(path: string, options: RequestInit = {}): Promise<ApiResult<T>> {
  if (!options.method || options.method === 'GET') return performRequest<T>(path, options);
  if (pendingWrites.has(path)) return { ok: false, status: 409, data: null, error: 'درخواست قبلی هنوز در حال انجام است.' };
  pendingWrites.add(path);
  try {
    const result = await performRequest<T>(path, options);
    if (result.ok && (!result.data || (result.data as any).ok === false)) {
      return { ...result, ok: false, error: (result.data as any)?.message || 'سرور تغییر را تأیید نکرد.' };
    }
    return result;
  } finally {
    pendingWrites.delete(path);
  }
}

const commandRole = (role?: string) => role === 'mod' ? 'moderator' : role === 'sub' ? 'subscriber' : role === 'everyone' ? 'all' : role;
const commandBody = (payload: Partial<CustomCommand>) => JSON.stringify({
  name: payload.trigger?.replace(/^!/, ''), response: payload.response, enabled: payload.enabled,
  required_role: commandRole(payload.role), cooldown_sec: payload.cooldownSec, min_messages: payload.minMessages,
});
const timerBody = (timer: Partial<ChatTimer>) => JSON.stringify({
  live_only: timer.liveOnly, name: timer.name, message: timer.message, enabled: timer.enabled, min_messages: timer.minMessages,
  interval_sec: timer.intervalMinutes === undefined ? undefined : timer.intervalMinutes * 60,
});

async function performRequest<T>(
  path: string,
  options: RequestInit = {}
): Promise<ApiResult<T>> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.body instanceof Blob || path === '/api/channel-points/media' ? 180000 : 20000);

  try {
    const hasBody = options.body !== undefined && options.body !== null;
    const headers: Record<string, string> = {
      ...(hasBody ? { 'Content-Type': 'application/json' } : {}),
      ...((options.headers as Record<string, string>) || {}),
    };

    const mini=path.startsWith('/api/tg/');
    if (miniSession.init && !mini && !['/api/status','/api/yalda/status','/api/announcement'].includes(path))
      return {ok:false,data:null,status:403,error:'این گزینه در مینی‌اپ در دسترس نیست.'};
    if (!mini && activeWebChannel && path.startsWith('/api/') && !['GET','HEAD'].includes(options.method || 'GET'))
      headers['X-Patogh-Channel']=activeWebChannel;
    if(mini && miniSession.channel) headers['X-Channel-Id']=String(miniSession.channel);
    const res = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      credentials: mini || miniSession.init ? 'omit' : 'include',
      signal: controller.signal,
      headers,
    });

    if (!res.ok) {
      // Surface the server's own Persian message — a bare HTTP code hid
      // real save failures (e.g. Kick refusing a reward edit) behind a
      // generic toast while the UI claimed success.
      let message = `HTTP ${res.status}`;
      let code: string | undefined;
      try {
        const body = (await res.json()) as any;
        if (body?.message) message = String(body.message);
        else if (body?.error) message = String(body.error);
        if (body?.code) code = String(body.code);
      } catch { /* non-JSON error body */ }
      return { ok: false, data: null, status: res.status, error: message, code };
    }

    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      return { ok: true, data: null, status: res.status };
    }

    const json = (await res.json()) as T;
    return { ok: true, data: json, status: res.status };
  } catch (err) {
    return {
      ok: false,
      data: null,
      status: 0,
      error: controller.signal.aborted ? 'زمان پاسخ سرور تمام شد.' : 'ارتباط با سرور برقرار نشد.',
    };
  } finally {
    clearTimeout(timer);
  }
}

export interface DashboardPayload {
  leaderboard?: { username: string; points: number; watch_minutes: number; streak_days: number }[];
  stream?: Partial<StreamMeta>;
  events?: StreamEvent[];
  topChatters?: LeaderboardUser[];
  donationGoal?: Partial<DonationGoal>;
  donations?: DonationRecord[];
  settings?: Partial<BotSettings>;
}

export const patoghApi = {
  getMe: () => requestApi<any>('/api/me?optional=1', {cache: 'no-store'}),
  getMeFull: () => requestApi<any>('/api/me', {cache: 'no-store'}),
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
  migrateChannelReward: (id: string, force = false) => requestApi<any>(`/api/channel-points/rewards/${encodeURIComponent(id)}/migrate`, { method: 'POST', body: JSON.stringify({ force }) }),
  putChannelRewardActions: (id: string, steps: unknown[], options?: {trigger?: 'arrival' | 'accept'; gap_ms?: number}) => requestApi<any>(`/api/channel-points/rewards/${encodeURIComponent(id)}/actions`, { method: 'PUT', body: JSON.stringify({ steps, ...options }) }),
  createGifRule: (payload: Record<string, unknown>) => requestApi<any>('/api/donation-gif/rules', { method: 'POST', body: JSON.stringify(payload) }),
  updateGifRule: (id: string, payload: Record<string, unknown>) => requestApi<any>(`/api/donation-gif/rules/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  testGifRule: (id: string, sample: {amount:number;message:string;source:string;verify_match:boolean}) => requestApi<any>(`/api/donation-gif/rules/${encodeURIComponent(id)}/test`, { method: 'POST', body: JSON.stringify(sample) }),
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
    requestApi<StudioList<CommandRow>>('/api/commands'),

  createCommand: (payload: { trigger: string; response: string; cooldownSec?: number; role?: CustomCommand['role']; minMessages?: number }) =>
    requestApi<StudioSave<CommandRow>>('/api/commands', { method: 'POST', body: commandBody(payload) }),

  updateCommand: (id: string, payload: Partial<CustomCommand>) =>
    requestApi<StudioSave<CommandRow>>(`/api/commands/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: commandBody(payload),
    }),

  deleteCommand: (id: string) =>
    requestApi<void>(`/api/commands/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  getTimers: () => requestApi<StudioList<TimerRow>>('/api/timers'),

  createTimer: (payload: Omit<ChatTimer, 'id'>) =>
    requestApi<StudioSave<TimerRow>>('/api/timers', {
      method: 'POST',
      body: timerBody(payload),
    }),

  updateTimer: (id: string, payload: Partial<ChatTimer>) =>
    requestApi<StudioSave<TimerRow>>(`/api/timers/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: timerBody(payload),
    }),

  deleteTimer: (id: string) =>
    requestApi<void>(`/api/timers/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  getModerators: () => requestApi<any>('/api/moderators'),

  addModerator: (payload: { username: string; canEditCommands?: boolean; canManageRaffle?: boolean; permissions?:Record<string,boolean> }) =>
    requestApi<{ ok: boolean; kick_user_id: number; username: string }>('/api/moderators', {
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
    requestApi<any>('/api/setup', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getStatus: () => requestApi<Partial<ServiceStatusPayload>>('/api/status'),

  getWatchLeaderboard: (channel: string) =>
    requestApi<{ channel: string; top: {username: string; minutes: number; points: number; streak: number}[] }>(
      `/api/watch/${encodeURIComponent(channel)}`
    ),

  getNotifications: () => requestApi<any>('/api/notifications'),

  markNotificationsRead: () =>
    requestApi<any>('/api/notifications/read-all', { method: 'POST', body: '{}' }),
};
