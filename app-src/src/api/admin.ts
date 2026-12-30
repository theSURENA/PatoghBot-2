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

// Real admin API only (server/admin-routes.js, mounted at /admin/api/*).
// Auth: POST /admin/api/login {admin_key} -> session token, sent as Bearer
// on every call. Token lives in sessionStorage only. The Studio-invented
// invented admin routes do not exist on the server; every Studio call site
// (adminAuthApi + token-passing adminApi methods) is mapped onto the real
// routes below.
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
  donationsTodayCount?: number | null;
  donationsTodayTotal?: number | null;
  openTickets: number | null;
  newBugs: number | null;
  botAccountConnected: boolean;
  checkedAt: string;
}

// Studio auth-gate shapes. The server has no claim/unclaimed flow and no
// public auth-status route: the key is ADMIN_KEY on the server ('env'
// mode), verified only by POST /admin/api/login.
export interface AdminAuthStatusResponse {
  configured: boolean;
  mode: 'env' | 'claimed' | 'unclaimed';
}

export interface AdminAuthTokenResponse {
  ok: boolean;
  token?: string;
  mode?: 'env' | 'claimed';
  error?: string;
}

const faWhen = (ms: number) => (ms ? new Date(ms).toLocaleString('fa-IR') : '—');

export async function requestAdmin<T>(
  path: string,
  options: RequestInit = {},
  token?: string | null
): Promise<ApiResult<T>> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), path === '/admin/api/directory' ? 22000 : 8000);
  try {
    const hasBody = options.body !== undefined && options.body !== null;
    const bearer = token || getAdminToken();
    const res = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      credentials: 'include',
      signal: controller.signal,
      headers: {
        ...(hasBody ? { 'Content-Type': 'application/json' } : {}),
        ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}),
        ...((options.headers as Record<string, string>) || {}),
      },
    });
    clearTimeout(timer);
    const json = await res.json().catch(() => null);
    if (!res.ok) {
      return {
        ok: false,
        data: null,
        status: res.status,
        error: json?.message || json?.error || `HTTP ${res.status}`,
      };
    }
    return { ok: true, data: json as T, status: res.status };
  } catch (err) {
    clearTimeout(timer);
    return { ok: false, data: null, status: 0, error: err instanceof Error ? err.message : 'Network error' };
  }
}

const loginWithKey = async (key: string, totpCode = ''): Promise<ApiResult<AdminAuthTokenResponse>> => {
  const res = await requestAdmin<{ ok: boolean; token: string }>('/admin/api/login', {
    method: 'POST',
    body: JSON.stringify({ admin_key: key.trim(), totp_code: totpCode.trim(), remember_device: !!key.trim() && !!totpCode.trim() }),
  });
  if (res.ok && res.data?.token) {
    setAdminToken(res.data.token);
    return { ok: true, status: res.status, data: { ok: true, token: res.data.token, mode: 'env' } };
  }
  return { ok: false, data: null, status: res.status, error: res.error || 'کلید ادمین معتبر نیست.' };
};

export const adminAuthApi = {
  // No public status route exists; the gate is always ADMIN_KEY ('env').
  // A wrong/unset key surfaces as the login 403, never as a claim form.
  getStatus: async (): Promise<ApiResult<AdminAuthStatusResponse>> => ({
    ok: true,
    status: 200,
    data: { configured: true, mode: 'env' },
  }),
  verifyKey: (key: string, totpCode = '') => loginWithKey(key, totpCode),
  // No server-side claim exists; kept for the Studio call site and behaves
  // exactly like verify (mode is never 'unclaimed', so it is not reached).
  claimKey: (key: string) => loginWithKey(key),
  checkSession: (token: string) =>
    requestAdmin<{ items: unknown[] }>('/admin/api/flags', {}, token).then((res) => ({
      ...res,
      data: res.ok ? { ok: true } : null,
    })),
  logout: async (token?: string | null) => {
    const res = await requestAdmin<{ ok: boolean }>('/admin/api/logout', { method: 'POST', body: '{}' }, token);
    setAdminToken('');
    return res;
  },
  // Yalda: public read GET /api/yalda (flag + auto-off after Yalda night);
  // admin write via real global-flags API key 'yalda_theme'.
  getYaldaStatus: async (): Promise<ApiResult<{ enabled: boolean }>> => {
    try {
      const r = await fetch('/api/yalda');
      if (!r.ok) return { ok: false, data: null, status: r.status, error: 'وضعیت تم یلدا خوانده نشد' };
      const data = await r.json();
      return { ok: true, status: r.status, data: { enabled: !!data.enabled } };
    } catch {
      return { ok: false, data: null, status: 0, error: 'وضعیت تم یلدا خوانده نشد' };
    }
  },
  setYaldaStatus: async (
    enabled: boolean,
    token?: string | null
  ): Promise<ApiResult<{ ok: boolean; enabled: boolean }>> => {
    const res = await requestAdmin<any>('/admin/api/flags/yalda_theme', {
      method: 'PATCH',
      body: JSON.stringify({ enabled }),
    }, token);
    if (!res.ok) {
      return { ...res, data: null, error: 'تغییر تم یلدا ثبت نشد' };
    }
    return { ok: true, status: res.status, data: { ok: true, enabled } };
  },
};

const mapStreamer = (r: any): AdminStreamerRecord => ({
  id: String(r.id),
  channel: r.slug || r.username || '',
  displayName: r.username || r.slug || '',
  plan: r.plan === 'pro' || r.plan === 'ultra' ? 'pro' : 'free',
  botConnected: !!r.kick_connected && !!r.bot_enabled,
  isMod: !!r.moderator_verified,
  isLive: !!r.is_live,
  isBot: !!r.is_bot,
  lastActive: r.created_at ? faWhen(r.created_at) : '—',
  messagesToday: typeof r.messages_today === 'number' ? r.messages_today : null,
});

export const adminApi = {
  login: (key: string) => loginWithKey(key),
  logout: (token?: string | null) => adminAuthApi.logout(token),
  fetchOverview: async (token?: string | null): Promise<ApiResult<AdminOverviewPayload>> => {
    const res = await requestAdmin<any>('/admin/api/overview', {}, token);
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
      donationsTodayCount: d.activity_today?.donations_count ?? null,
      donationsTodayTotal: d.activity_today?.donations_amount ?? null,
      openTickets: d.support_open ?? null,
      newBugs: d.bug_reports_open ?? null,
      // Filled by context from getBotAccountStatus (/admin/api/health).
      botAccountConnected: false,
      checkedAt: d.fetched_at ? faWhen(d.fetched_at) : 'هم‌اکنون',
    } };
  },
  listStreamers: async (query = '', token?: string | null): Promise<ApiResult<AdminStreamerRecord[]>> => {
    const q = query ? `&q=${encodeURIComponent(query)}` : '';
    const res = await requestAdmin<any>(`/admin/api/streamers?limit=50${q}`, {}, token);
    if (!res.ok) return { ...res, data: null };
    const items = res.data?.items || [];
    return { ok: true, status: res.status, data: (Array.isArray(items) ? items : []).map(mapStreamer) };
  },
  setStreamerPlan: (id: string, plan: 'free' | 'pro', token?: string | null) =>
    requestAdmin(`/admin/api/streamers/${encodeURIComponent(id)}/plan`, {
      method: 'PATCH', body: JSON.stringify({ plan }),
    }, token),
  impersonateStreamer: async (channel: string, token?: string | null) => {
    // view-as needs the numeric channel id; resolve from the streamer list
    const list = await adminApi.listStreamers('', token);
    const found = list.data?.find((s) => s.channel === channel);
    if (!found) return { ok: false, data: null, status: 404, error: 'کانال پیدا نشد' } as ApiResult<any>;
    return requestAdmin(`/admin/api/streamers/${encodeURIComponent(found.id)}/view-as`, {
      method: 'POST', body: '{}',
    }, token);
  },
  // Site header announcement (batch 28): persisted server-side, editable
  // from the admin panel; public read at GET /api/announcement.
  getAnnouncement: async (): Promise<ApiResult<AdminBroadcast>> => {
    try {
      const r = await fetch('/api/announcement');
      if (!r.ok) return { ok: false, data: null, status: r.status, error: 'اعلان هدر خوانده نشد' };
      const data = await r.json();
      const item = data?.item || {};
      return {
        ok: true, status: r.status,
        data: {
          id: 'site-announcement',
          title: item.title || '',
          message: item.message || '',
          audience: item.audience || 'all',
          active: !!item.active,
          createdAt: '',
        },
      };
    } catch {
      return { ok: false, data: null, status: 0, error: 'اعلان هدر خوانده نشد' };
    }
  },
  publishBroadcast: (
    payload: { title?: string; message: string; audience?: AdminBroadcast['audience']; active?: boolean },
    token?: string | null
  ) =>
    requestAdmin('/admin/api/site-announcement', {
      method: 'PUT',
      body: JSON.stringify({
        title: payload.title || '',
        message: payload.message,
        audience: payload.audience || 'all',
        active: payload.active !== false,
      }),
    }, token),
  listTickets: async (token?: string | null): Promise<ApiResult<SupportTicket[]>> => {
    const res = await requestAdmin<any>('/admin/api/support?limit=50', {}, token);
    if (!res.ok) return { ...res, data: null };
    const items = res.data?.questions?.items || [];
    return { ok: true, status: res.status, data: (Array.isArray(items) ? items : []).map((q: any) => ({
      id: String(q.id),
      channel: q.asker_name || '',
      subject: q.question || '',
      status: q.status === 'answered' ? 'answered' : q.status === 'dismissed' ? 'closed' : 'open',
      priority: 'normal',
      createdAt: faWhen(q.created_at),
      lastMessage: q.admin_answer || q.question || '',
    })) };
  },
  updateTicketStatus: async (id: string, status: SupportTicket['status'], reply?: string, token?: string | null) => {
    const closing = status === 'closed';
    if (!closing && (status !== 'answered' || !reply?.trim())) {
      return { ok: false, error: 'متن پاسخ را وارد کنید.' };
    }
    const result = await requestAdmin<{ok:boolean; item:{id:number;status:string;admin_answer?:string}}>(
      '/admin/api/support/questions/' + encodeURIComponent(id) + (closing ? '/dismiss' : '/answer'),
      {method:'POST', body:JSON.stringify(closing ? {} : {answer:reply})}, token);
    const item=result.data?.item;
    // Both routes return the row re-read after the update.
    if (!result.ok || !result.data?.ok || String(item?.id)!==id ||
        (closing ? item?.status!=='dismissed' : item?.status!=='answered'||item.admin_answer!==reply)) {
      return {ok:false,error:result.error||'تغییر تیکت تأیید نشد. فهرست را تازه کنید.'};
    }
    return {ok:true,error:''};
  },
  listBugReports: async (token?: string | null): Promise<ApiResult<BugReportItem[]>> => {
    const res = await requestAdmin<any>('/admin/api/bug-reports?limit=50', {}, token);
    if (!res.ok) return { ...res, data: null };
    const items = res.data?.items || [];
    return { ok: true, status: res.status, data: items.map((b: any) => ({
      id: String(b.id),
      channel: b.channel_slug || '',
      reporter: b.sender_username || '',
      message: b.note || '',
      chatContext: Array.isArray(b.context)
        ? b.context.map((c: any) => (typeof c === 'string' ? c : c?.text || c?.message || '')).filter(Boolean).join('\n')
        : '',
      createdAt: faWhen(b.created_at),
      status: b.status === 'resolved' ? 'reviewed' : 'new',
    })) };
  },
  markBugReviewed: (id: string, token?: string | null) =>
    requestAdmin(`/admin/api/bug-reports/${encodeURIComponent(id)}/resolve`, { method: 'POST', body: '{}' }, token),
  listDirectory: async (token?: string | null, query = ''): Promise<ApiResult<DirectoryStreamer[]>> => {
    const res = await requestAdmin<any>('/admin/api/directory?limit=200&q='+encodeURIComponent(query), {}, token);
    if (!res.ok) return { ...res, data: null };
    const items = res.data?.items || [];
    return { ok: true, status: res.status, data: (Array.isArray(items) ? items : []).map((d: any) => ({
      id: String(d.slug ?? ''),
      manualBadge: !!d.manual_badge,
      handle: d.slug || '',
      displayName: d.display_name || d.slug || '',
      platform: 'kick',
      category: '',
      isLive: !!d.is_live,
      updatedAt: faWhen(d.last_seen_live || d.live_checked_at || d.first_seen || 0),
    })) };
  },
  addDirectoryStreamer: (payload: Pick<DirectoryStreamer, 'handle'>, token?: string | null) =>
    requestAdmin<{ok:boolean;item:{slug:string}}>('/admin/api/directory', {
      method: 'POST', body: JSON.stringify({slug:payload.handle}),
    }, token),
  removeDirectoryStreamer: (_id: string, _token?: string | null) =>
    Promise.resolve({ ok: false, data: null, status: 501, error: 'حذف دستی از دایرکتوری پشتیبانی نمی‌شود؛ با سینک هفتگی به‌روز می‌شود' } as ApiResult<any>),
  listLogs: async (token?: string | null): Promise<ApiResult<AdminSystemLog[]>> => {
    const res = await requestAdmin<any>('/admin/api/logs?limit=50', {}, token);
    if (!res.ok) return { ...res, data: null };
    return { ok: true, status: res.status, data: (res.data?.items || []).map((l: any) => ({
      id: String(l.id),
      level: ['info', 'warn', 'error'].includes(l.level) ? l.level : 'info',
      service: l.source || '',
      message: l.message || '',
      timestamp: faWhen(l.created_at),
    })) };
  },
  getBotAccountStatus: async (token?: string | null) => {
    const res = await requestAdmin<any>('/admin/api/health', {}, token);
    if (!res.ok || !res.data) return { ...res, data: null };
    const bot = res.data.kick?.bot_account || {};
    return { ok: true, status: res.status, data: {
      connected: !!bot.configured,
      username: bot.username || 'PATOGHbot',
      relayStatus: res.data.database?.ok === false ? 'خطای دیتابیس' : 'سالم',
    } };
  },
  // Connecting PATOGHbot is a Kick OAuth flow (POST
  // /admin/api/bot-connect/start returns a one-time ticket URL); there is
  // no connect/disconnect toggle on the server.
  startBotConnect: (token?: string | null) =>
    requestAdmin<{ok:boolean;url:string}>('/admin/api/bot-connect/start', {
      method: 'POST', body: JSON.stringify({}),
    }, token),
};

export type { AdminBroadcast, ServiceStatusPayload };
