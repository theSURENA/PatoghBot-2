import { API_BASE_URL, type ApiResult } from './client';
import type {
  AdminBroadcast,
  AdminStreamerRecord,
  AdminSystemLog,
  BugReportItem,
  DirectoryStreamer,
  ServiceStatusPayload,
  SupportTicket,
} from '../types/patogh';

// Real admin API (server/admin-routes.js, mounted at /admin/api/*).
// Auth: POST /admin/api/login {admin_key} -> session token, sent as
// Bearer on every call. Token lives in sessionStorage only.
const TOKEN_KEY = 'patogh_admin_token';

export function getAdminToken(): string {
  try { return window.sessionStorage.getItem(TOKEN_KEY) || ''; } catch { return ''; }
}
export function setAdminToken(token: string) {
  try {
    if (token) window.sessionStorage.setItem(TOKEN_KEY, token);
    else window.sessionStorage.removeItem(TOKEN_KEY);
  } catch { /* ignore */ }
}

export interface AdminOverviewPayload {
  totalStreamers: number | null;
  liveChannels: number | null;
  proChannels: number | null;
  messagesToday: number | null;
  commandsToday: number | null;
  openTickets: number | null;
  newBugs: number | null;
  botAccountConnected: boolean;
  checkedAt: string;
}

const faWhen = (ms: number) => (ms ? new Date(ms).toLocaleString('fa-IR') : '—');

async function requestAdmin<T>(path: string, options: RequestInit = {}): Promise<ApiResult<T>> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const hasBody = options.body !== undefined && options.body !== null;
    const token = getAdminToken();
    const res = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      credentials: 'include',
      signal: controller.signal,
      headers: {
        ...(hasBody ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...((options.headers as Record<string, string>) || {}),
      },
    });
    clearTimeout(timer);
    const json = await res.json().catch(() => null);
    if (!res.ok) return { ok: false, data: null, status: res.status, error: json?.message || `HTTP ${res.status}` };
    return { ok: true, data: json as T, status: res.status };
  } catch (err) {
    clearTimeout(timer);
    return { ok: false, data: null, status: 0, error: err instanceof Error ? err.message : 'Network error' };
  }
}

const mapStreamer = (r: any): AdminStreamerRecord => ({
  id: String(r.id),
  channel: r.slug || r.username || '',
  displayName: r.username || r.slug || '',
  plan: r.plan === 'pro' || r.plan === 'ultra' ? 'pro' : 'free',
  botConnected: !!r.kick_connected,
  isMod: !!r.kick_connected,
  isLive: !!r.is_live,
  lastActive: r.created_at ? faWhen(r.created_at) : '—',
  messagesToday: typeof r.messages_today === 'number' ? r.messages_today : null,
});

export const adminApi = {
  login: async (key: string) => {
    const res = await requestAdmin<{ ok: boolean; token: string }>('/admin/api/login', {
      method: 'POST', body: JSON.stringify({ admin_key: key }),
    });
    if (res.ok && res.data?.token) setAdminToken(res.data.token);
    return res;
  },
  logout: async () => {
    const res = await requestAdmin('/admin/api/logout', { method: 'POST', body: '{}' });
    setAdminToken('');
    return res;
  },
  fetchOverview: async (): Promise<ApiResult<AdminOverviewPayload>> => {
    const res = await requestAdmin<any>('/admin/api/overview');
    if (!res.ok || !res.data) return { ...res, data: null };
    const d = res.data;
    const byPlan = Array.isArray(d.streamers?.by_plan) ? d.streamers.by_plan : [];
    const pro = byPlan.filter((p: any) => p.plan === 'pro' || p.plan === 'ultra')
      .reduce((a: number, p: any) => a + (p.n || 0), 0);
    return { ok: true, status: res.status, data: {
      totalStreamers: d.streamers?.total ?? null,
      liveChannels: d.streamers?.live_now ?? null,
      proChannels: pro,
      messagesToday: d.activity_today?.chat_messages ?? null,
      commandsToday: d.activity_today?.bot_messages ?? null,
      openTickets: d.support_open ?? null,
      newBugs: d.bug_reports_open ?? null,
      botAccountConnected: false,
      checkedAt: d.fetched_at ? faWhen(d.fetched_at) : 'هم‌اکنون',
    } };
  },
  listStreamers: async (): Promise<ApiResult<AdminStreamerRecord[]>> => {
    const res = await requestAdmin<any>('/admin/api/streamers?limit=50');
    if (!res.ok) return { ...res, data: null };
    const items = res.data?.items || res.data?.streamers || res.data || [];
    return { ok: true, status: res.status, data: (Array.isArray(items) ? items : []).map(mapStreamer) };
  },
  setStreamerPlan: (id: string, plan: 'free' | 'pro') =>
    requestAdmin(`/admin/api/streamers/${encodeURIComponent(id)}/plan`, {
      method: 'PATCH', body: JSON.stringify({ plan }),
    }),
  impersonateStreamer: async (channel: string) => {
    // view-as needs the numeric channel id; resolve from the streamer list
    const list = await adminApi.listStreamers();
    const found = list.data?.find((s) => s.channel === channel);
    if (!found) return { ok: false, data: null, status: 404, error: 'کانال پیدا نشد' } as ApiResult<any>;
    return requestAdmin(`/admin/api/streamers/${encodeURIComponent(found.id)}/view-as`, {
      method: 'POST', body: '{}',
    });
  },
  publishBroadcast: (payload: { title?: string; message: string; audience?: string; active?: boolean }) =>
    requestAdmin('/admin/api/broadcast', {
      method: 'POST',
      body: JSON.stringify({ message: payload.message, plan_filter: payload.audience || 'all', confirm: true }),
    }),
  listTickets: async (): Promise<ApiResult<SupportTicket[]>> => {
    const res = await requestAdmin<any>('/admin/api/support');
    if (!res.ok) return { ...res, data: null };
    const items = res.data?.questions?.items || res.data?.questions || [];
    return { ok: true, status: res.status, data: (Array.isArray(items) ? items : []).map((q: any) => ({
      id: String(q.id), channel: q.channel_slug || q.slug || '',
      subject: q.question || q.title || '', status: q.status === 'answered' ? 'answered' : q.status === 'closed' ? 'closed' : 'open',
      priority: 'normal', createdAt: faWhen(q.created_at), lastMessage: q.answer || q.question || '',
    })) };
  },
  updateTicketStatus: (id: string, status: string, reply?: string) =>
    reply
      ? requestAdmin(`/admin/api/support/questions/${encodeURIComponent(id)}/answer`, {
          method: 'POST', body: JSON.stringify({ answer: reply }),
        })
      : requestAdmin(`/admin/api/support/questions/${encodeURIComponent(id)}/dismiss`, {
          method: 'POST', body: '{}',
        }),
  listBugReports: async (): Promise<ApiResult<BugReportItem[]>> => {
    const res = await requestAdmin<any>('/admin/api/bug-reports');
    if (!res.ok) return { ...res, data: null };
    const items = res.data?.items || [];
    return { ok: true, status: res.status, data: items.map((b: any) => ({
      id: String(b.id), channel: b.channel_slug || b.slug || '',
      reporter: b.username || b.reporter || '', message: b.message || b.text || '',
      chatContext: b.context || '', createdAt: faWhen(b.created_at),
      status: b.status === 'resolved' ? 'reviewed' : 'new',
    })) };
  },
  markBugReviewed: (id: string) =>
    requestAdmin(`/admin/api/bug-reports/${encodeURIComponent(id)}/resolve`, { method: 'POST', body: '{}' }),
  listDirectory: async (): Promise<ApiResult<DirectoryStreamer[]>> => {
    const res = await requestAdmin<any>('/admin/api/directory?limit=200');
    if (!res.ok) return { ...res, data: null };
    const items = res.data?.items || res.data?.streamers || [];
    return { ok: true, status: res.status, data: (Array.isArray(items) ? items : []).map((d: any) => ({
      id: String(d.id ?? d.slug ?? d.handle ?? ''),
      handle: d.slug || d.handle || d.tf_slug || '',
      displayName: d.display_name || d.username || d.slug || '',
      platform: d.source === 'twitchfarsi' || d.platform === 'twitch' ? 'twitch' : 'kick',
      category: d.category_name || d.category || '',
      isLive: !!(d.is_live ?? d.live),
      updatedAt: faWhen(d.updated_at || d.last_seen_at || 0),
    })) };
  },
  addDirectoryStreamer: (_payload: unknown) =>
    requestAdmin('/admin/api/directory/refresh', { method: 'POST', body: JSON.stringify({ source: 'all' }) }),
  removeDirectoryStreamer: (_id: string) =>
    Promise.resolve({ ok: false, data: null, status: 501, error: 'حذف دستی از دایرکتوری پشتیبانی نمی‌شود؛ با سینک هفتگی به‌روز می‌شود' } as ApiResult<any>),
  listLogs: async (): Promise<ApiResult<AdminSystemLog[]>> => {
    const res = await requestAdmin<any>('/admin/api/logs?limit=50');
    if (!res.ok) return { ...res, data: null };
    return { ok: true, status: res.status, data: (res.data?.items || []).map((l: any) => ({
      id: String(l.id), level: l.level || 'info', service: l.source || '',
      message: l.message || '', timestamp: faWhen(l.created_at),
    })) };
  },
  getBotAccountStatus: async () => {
    const res = await requestAdmin<any>('/admin/api/health');
    if (!res.ok || !res.data) return { ...res, data: null };
    const bot = res.data.kick?.bot_account || {};
    return { ok: true, status: res.status, data: {
      connected: !!bot.configured, username: bot.username || 'PATOGHbot',
      relayStatus: res.data.database?.ok === false ? 'خطای دیتابیس' : 'سالم',
    } };
  },
  setBotAccountConnection: (_next: boolean) =>
    Promise.resolve({ ok: false, data: null, status: 501, error: 'اتصال اکانت بات از همین پنل با ورود Kick انجام می‌شود' } as ApiResult<any>),
};

export type { AdminBroadcast, ServiceStatusPayload };
