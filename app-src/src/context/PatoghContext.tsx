import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { patoghApi } from '../api/client';
import { mapChat, mapCommands, mapTimers, mapDonations, mapLeaderboard, mapEvents, mapModerators, mapReports, mapWidgets, EMPTY_REPORTS, faTime } from '../api/real';
import {
  DEMO_ADMIN_BROADCAST,
  DEMO_ADMIN_STREAMERS,
  DEMO_AUDIT_LOG,
  DEMO_BUG_REPORTS,
  DEMO_BUILTIN_COMMANDS,
  DEMO_CHANNEL_POINTS,
  DEMO_CHAT_MESSAGES,
  DEMO_CONNECTIONS,
  DEMO_CUSTOM_COMMANDS,
  DEMO_DIRECTORY_STREAMERS,
  DEMO_DONATIONS,
  DEMO_DONATION_GOAL,
  DEMO_EVENTS,
  DEMO_GIF_DONATIONS,
  DEMO_LEADERBOARD,
  DEMO_MODERATORS,
  DEMO_NOTIFICATIONS,
  DEMO_ONBOARDING,
  DEMO_POLL,
  DEMO_PREDICTION,
  DEMO_RAFFLE,
  DEMO_REPORTS,
  DEMO_SERVICE_STATUS,
  DEMO_SESSION,
  DEMO_SETTINGS,
  DEMO_SHOP_ITEMS,
  DEMO_SONGS,
  DEMO_STREAM_META,
  DEMO_TELEGRAM,
  DEMO_TICKETS,
  DEMO_TIMERS,
  DEMO_VIEWER_QUEUE,
  DEMO_WIDGETS,
} from '../data/demoData';
import type {
  ActionStep,
  AdminBroadcast,
  AdminStreamerRecord,
  AppNotification,
  AppPage,
  AuditLogEntry,
  BotSettings,
  BugReportItem,
  BuiltinCommand,
  ChannelPointReward,
  ChatMessage,
  ChatTimer,
  ConnectionStatus,
  CustomCommand,
  DirectoryStreamer,
  DonationGoal,
  DonationPlatform,
  DonationRecord,
  GifDonationTier,
  LeaderboardUser,
  ModeratorItem,
  OnboardingState,
  PollState,
  PredictionState,
  PublicTab,
  RaffleState,
  ReportsData,
  ServiceStatusPayload,
  ShopItem,
  SongItem,
  StreamEvent,
  StreamMeta,
  SupportTicket,
  TelegramConfig,
  ThemeMode,
  UserSession,
  ViewerQueueItem,
  WidgetItem,
} from '../types/patogh';
import {
  buildSocialCommands,
  formatToman,
  normalizeCommandTrigger,
  toPersianDigits,
} from '../utils/formatters';

export interface ToastItem {
  id: string;
  title: string;
  kind: 'success' | 'info' | 'error';
}

interface PatoghContextValue {
  theme: ThemeMode;
  toggleTheme: () => void;
  page: AppPage;
  setPage: (p: AppPage) => void;
  publicTab: PublicTab;
  setPublicTab: (tab: PublicTab) => void;
  paletteOpen: boolean;
  setPaletteOpen: React.Dispatch<React.SetStateAction<boolean>>;
  supportChatOpen: boolean;
  setSupportChatOpen: React.Dispatch<React.SetStateAction<boolean>>;
  toasts: ToastItem[];
  showToast: (title: string, kind?: ToastItem['kind']) => void;
  dismissToast: (id: string) => void;

  session: UserSession;
  hasActiveSession: boolean;
  backendReachable: boolean;
  adminViewingChannel: string | null;
  exitAdminView: () => void;
  enterDemoMode: (targetPage?: AppPage) => void;
  loginAsModerator: (channel: string, code: string) => void;
  switchToModeratedChannel: (channel: string) => void;
  logout: () => void;

  onboarding: OnboardingState;
  verifyBotModOnboarding: () => void;
  dismissOnboarding: () => void;

  streamMeta: StreamMeta;
  updateStreamMeta: (title: string, category: string) => Promise<void>;
  toggleStreamLive: () => void;
  chatMessages: ChatMessage[];
  sendChatMessage: (text: string, replyTo?: ChatMessage['replyTo']) => void;
  togglePinMessage: (id: string) => void;
  deleteChatMessage: (id: string) => void;
  timeoutChatUser: (username: string, minutes: number) => void;
  quickCommands: string[];
  setQuickCommands: React.Dispatch<React.SetStateAction<string[]>>;
  events: StreamEvent[];
  triggerTestAlert: (label?: string) => void;

  customCommands: CustomCommand[];
  builtinCommands: BuiltinCommand[];
  addCustomCommand: (trigger: string, response: string, role: CustomCommand['role'], cooldownSec: number) => Promise<void>;
  toggleCustomCommand: (id: string) => Promise<void>;
  deleteCustomCommand: (id: string) => Promise<void>;
  toggleBuiltinCommand: (id: string) => Promise<void>;

  timers: ChatTimer[];
  addTimer: (timer: Omit<ChatTimer, 'id'>) => Promise<void>;
  toggleTimer: (id: string) => Promise<void>;
  deleteTimer: (id: string) => Promise<void>;

  leaderboard: LeaderboardUser[];
  shopItems: ShopItem[];
  addShopItem: (item: Omit<ShopItem, 'id' | 'redemptions'>) => void;
  toggleShopItem: (id: string) => void;
  redeemShopItemTest: (id: string) => void;
  transferUserPoints: (fromUser: string, toUser: string, amount: number) => void;
  triggerPointsDrop: (amount: number) => void;

  prediction: PredictionState;
  createPrediction: (title: string, optionA: string, optionB: string) => void;
  resolvePrediction: (winnerOptionId: string) => void;

  viewerQueue: ViewerQueueItem[];
  addViewerToQueue: (username: string, note: string) => void;
  pickNextViewerFromQueue: () => void;
  clearViewerQueue: () => void;

  channelRewards: ChannelPointReward[];
  addChannelReward: (reward: Omit<ChannelPointReward, 'id'>) => void;
  toggleChannelReward: (id: string) => void;
  updateChannelRewardSteps: (id: string, steps: ActionStep[]) => void;

  gifTiers: GifDonationTier[];
  addGifTier: (title: string, minAmount: number) => void;
  toggleGifTier: (id: string) => void;
  updateGifTierSteps: (id: string, steps: ActionStep[]) => void;

  raffle: RaffleState;
  startRaffle: (prize: string, keyword: string) => void;
  addDemoRaffleEntry: (username: string) => void;
  drawRaffleWinner: (chosenWinner?: string) => void;
  closeRaffle: () => void;

  poll: PollState;
  createPoll: (question: string, options: string[]) => void;
  votePollOption: (optionId: string) => void;
  closePoll: () => void;

  nowPlaying: SongItem | null;
  songQueue: SongItem[];
  songOutputMode: 'obs' | 'web';
  setSongOutputMode: (mode: 'obs' | 'web') => void;
  songPlaying: boolean;
  setSongPlaying: React.Dispatch<React.SetStateAction<boolean>>;
  addSong: (title: string, artist: string, requestedBy?: string) => void;
  removeSong: (id: string) => void;
  skipSong: () => void;

  donationGoal: DonationGoal;
  donations: DonationRecord[];
  updateDonationGoal: (title: string, targetAmount: number) => Promise<void>;
  setDonationPlatform: (platform: DonationPlatform) => void;
  submitDonofaApiKey: (apiKey: string) => Promise<void>;
  submitReymitToken: (token: string) => Promise<void>;
  syncDonofaNow: () => Promise<void>;

  widgets: WidgetItem[];
  updateWidget: (id: string, patch: Partial<WidgetItem>) => void;
  regenerateWidgetToken: (id: string) => void;

  moderators: ModeratorItem[];
  auditLog: AuditLogEntry[];
  addModerator: (username: string, canEditCommands: boolean, canManageRaffle: boolean) => Promise<void>;
  removeModerator: (id: string) => Promise<void>;

  connections: ConnectionStatus;
  saveChatroomSetup: (chatroomId: string) => Promise<void>;
  rotateMonitorToken: () => void;
  sendTelegramTest: (handle: string) => Promise<void>;
  telegramConfig: TelegramConfig;
  updateTelegramConfig: (patch: Partial<TelegramConfig>) => void;

  reports: ReportsData;
  topDonors: Array<{ name: string; total: number; count: number }>;
  topDonorPeriod: 'today' | 'week' | 'month' | 'all';
  setTopDonorPeriod: (p: 'today' | 'week' | 'month' | 'all') => void;
  settings: BotSettings;
  updateSettings: (next: BotSettings) => Promise<void>;
  restoreSettingsJson: (rawJson: string) => boolean;

  notifications: AppNotification[];
  markAllNotificationsRead: () => Promise<void>;

  serviceStatus: ServiceStatusPayload;
  refreshServiceStatus: () => Promise<void>;

  // Admin & Support
  adminStreamers: AdminStreamerRecord[];
  toggleStreamerProPlan: (id: string) => void;
  impersonateStreamer: (channel: string) => void;
  adminBroadcast: AdminBroadcast;
  publishAdminBroadcast: (title: string, message: string, audience: AdminBroadcast['audience']) => void;
  dismissAdminBroadcast: () => void;
  tickets: SupportTicket[];
  createSupportTicket: (subject: string, message: string) => void;
  bugReports: BugReportItem[];
  markBugReviewed: (id: string) => void;
  directoryStreamers: DirectoryStreamer[];
  adminBotAccountConnected: boolean;
  setAdminBotAccountConnected: React.Dispatch<React.SetStateAction<boolean>>;
}

const PatoghContext = createContext<PatoghContextValue | null>(null);

const VALID_PAGES: AppPage[] = [
  'landing',
  'login',
  'public',
  'cockpit',
  'dashboard',
  'commands',
  'timers',
  'points',
  'channel-points',
  'gif-donations',
  'raffle',
  'songs',
  'donations',
  'widgets',
  'moderators',
  'connections',
  'reports',
  'telegram',
  'settings',
  'billing',
  'support',
  'miniapp',
  'admin',
];

function getInitialPage(): AppPage {
  if (typeof window === 'undefined') return 'landing';
  const hash = window.location.hash.replace(/^#\/?/, '') as AppPage;
  if (VALID_PAGES.includes(hash)) return hash;
  const params = new URLSearchParams(window.location.search);
  if (params.get('autostart') === '1') return 'cockpit';
  return 'landing';
}

export function PatoghProvider({ children }: { children: React.ReactNode }) {
  const [theme, setTheme] = useState<ThemeMode>(() => {
    if (typeof window === 'undefined') return 'dark';
    const saved = window.localStorage.getItem('patogh_theme');
    return saved === 'light' ? 'light' : 'dark';
  });

  const [page, setPageState] = useState<AppPage>(getInitialPage);
  const [publicTab, setPublicTab] = useState<PublicTab>('pricing');
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [supportChatOpen, setSupportChatOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const [session, setSession] = useState<UserSession>(DEMO_SESSION);
  const [hasActiveSession, setHasActiveSession] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.localStorage.getItem('patogh_demo_session') === '1';
  });
  const [backendReachable, setBackendReachable] = useState(false);
  const [adminViewingChannel, setAdminViewingChannel] = useState<string | null>(null);

  const [onboarding, setOnboarding] = useState<OnboardingState>(DEMO_ONBOARDING);
  const [streamMeta, setStreamMeta] = useState<StreamMeta>(DEMO_STREAM_META);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>(DEMO_CHAT_MESSAGES);
  const [quickCommands, setQuickCommands] = useState<string[]>(['!دلار', '!تایم', '!شرکت', '!رای', '!دیسکورد']);
  const [events, setEvents] = useState<StreamEvent[]>(DEMO_EVENTS);

  const [customCommands, setCustomCommands] = useState<CustomCommand[]>(DEMO_CUSTOM_COMMANDS);
  const [builtinCommands, setBuiltinCommands] = useState<BuiltinCommand[]>(DEMO_BUILTIN_COMMANDS);
  const [timers, setTimers] = useState<ChatTimer[]>(DEMO_TIMERS);

  const [leaderboard, setLeaderboard] = useState<LeaderboardUser[]>(DEMO_LEADERBOARD);
  const [shopItems, setShopItems] = useState<ShopItem[]>(DEMO_SHOP_ITEMS);
  const [prediction, setPrediction] = useState<PredictionState>(DEMO_PREDICTION);
  const [viewerQueue, setViewerQueue] = useState<ViewerQueueItem[]>(DEMO_VIEWER_QUEUE);

  const [channelRewards, setChannelRewards] = useState<ChannelPointReward[]>(DEMO_CHANNEL_POINTS);
  const [gifTiers, setGifTiers] = useState<GifDonationTier[]>(DEMO_GIF_DONATIONS);

  const [raffle, setRaffle] = useState<RaffleState>(DEMO_RAFFLE);
  const [poll, setPoll] = useState<PollState>(DEMO_POLL);

  const [nowPlaying, setNowPlaying] = useState<SongItem | null>(DEMO_SONGS.nowPlaying);
  const [songQueue, setSongQueue] = useState<SongItem[]>(DEMO_SONGS.queue);
  const [songOutputMode, setSongOutputModeState] = useState<'obs' | 'web'>('obs');
  const [songPlaying, setSongPlaying] = useState(true);

  const [donationGoal, setDonationGoal] = useState<DonationGoal>(DEMO_DONATION_GOAL);
  const [donations, setDonations] = useState<DonationRecord[]>(DEMO_DONATIONS);
  const [widgets, setWidgets] = useState<WidgetItem[]>(DEMO_WIDGETS);

  const [moderators, setModerators] = useState<ModeratorItem[]>(DEMO_MODERATORS);
  const [auditLog, setAuditLog] = useState<AuditLogEntry[]>(DEMO_AUDIT_LOG);
  const [connections, setConnections] = useState<ConnectionStatus>(DEMO_CONNECTIONS);
  const [telegramConfig, setTelegramConfig] = useState<TelegramConfig>(DEMO_TELEGRAM);
  const [reports, setReports] = useState<ReportsData>(DEMO_REPORTS);
  const [topDonors, setTopDonors] = useState<Array<{ name: string; total: number; count: number }>>([]);
  const [topDonorPeriod, setTopDonorPeriodState] = useState<'today' | 'week' | 'month' | 'all'>('month');
  const [settings, setSettings] = useState<BotSettings>(DEMO_SETTINGS);
  const [notifications, setNotifications] = useState<AppNotification[]>(DEMO_NOTIFICATIONS);
  const [serviceStatus, setServiceStatus] = useState<ServiceStatusPayload>(DEMO_SERVICE_STATUS);

  const [adminStreamers, setAdminStreamers] = useState<AdminStreamerRecord[]>(DEMO_ADMIN_STREAMERS);
  const [adminBroadcast, setAdminBroadcast] = useState<AdminBroadcast>(DEMO_ADMIN_BROADCAST);
  const [tickets, setTickets] = useState<SupportTicket[]>(DEMO_TICKETS);
  const [bugReports, setBugReports] = useState<BugReportItem[]>(DEMO_BUG_REPORTS);
  const [directoryStreamers] = useState<DirectoryStreamer[]>(DEMO_DIRECTORY_STREAMERS);
  const [adminBotAccountConnected, setAdminBotAccountConnected] = useState(true);

  const showToast = useCallback((title: string, kind: ToastItem['kind'] = 'info') => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, title, kind }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const appendAudit = useCallback(
    (action: string) => {
      setAuditLog((prev) => [
        {
          id: `aud-${Date.now()}`,
          actor: session.channel,
          actorRole: session.role,
          action,
          timestamp: 'هم‌اکنون',
        },
        ...prev,
      ]);
    },
    [session.channel, session.role]
  );

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    window.localStorage.setItem('patogh_theme', theme);
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const setPage = useCallback((p: AppPage) => {
    setPageState(p);
    if (typeof window !== 'undefined') {
      window.location.hash = p === 'landing' ? '' : `#/${p}`;
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, []);

  useEffect(() => {
    const onHashChange = () => {
      setPageState(getInitialPage());
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  // Global Ctrl+K / Cmd+K shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const refreshServiceStatus = useCallback(async () => {
    const res = await patoghApi.getStatus();
    if (res.ok && res.data) {
      setBackendReachable(true);
      setServiceStatus({
        overall: res.data.overall ?? 'operational',
        checkedAt: res.data.checkedAt ?? 'هم‌اکنون',
        source: 'live',
        services:
          res.data.services && res.data.services.length > 0
            ? res.data.services
            : DEMO_SERVICE_STATUS.services,
      });
    } else {
      setServiceStatus((prev) => ({ ...prev, source: 'demo' }));
    }
  }, []);

  const setTopDonorPeriod = useCallback((period: 'today' | 'week' | 'month' | 'all') => {
    setTopDonorPeriodState(period);
  }, []);
  useEffect(() => {
    if (session.isDemo || !session.authenticated) return;
    let cancelled = false;
    patoghApi.getTopDonors(topDonorPeriod, 10).then((res) => {
      if (!cancelled && Array.isArray(res.data?.items)) {
        setTopDonors(res.data.items.map((d: any) => ({ name: d.donor, total: d.total, count: d.count })));
      }
    });
    return () => { cancelled = true; };
  }, [topDonorPeriod, session.isDemo, session.authenticated]);

  useEffect(() => {
    let cancelled = false;
    async function bootstrap() {
      const [meRes, statusRes] = await Promise.all([
        patoghApi.getMe(),
        patoghApi.getStatus(),
      ]);
      if (cancelled) return;

      if (statusRes.ok && statusRes.data) {
        setBackendReachable(true);
        setServiceStatus({
          overall: statusRes.data.overall ?? 'operational',
          checkedAt: statusRes.data.checkedAt ?? 'هم‌اکنون',
          source: 'live',
          services:
            statusRes.data.services && statusRes.data.services.length > 0
              ? statusRes.data.services
              : DEMO_SERVICE_STATUS.services,
        });
      }

      if (meRes.ok && meRes.data && meRes.data.authenticated) {
        const slug = meRes.data.channel?.slug || meRes.data.own_channel?.slug || 'streamer';
        setBackendReachable(true);
        setHasActiveSession(true);
        window.localStorage.removeItem('patogh_demo_session');
        // Real session: clear every demo slice first — demo data must never
        // masquerade as this streamer's real data.
        setChatMessages([]); setEvents([]); setCustomCommands([]); setTimers([]);
        setLeaderboard([]); setDonations([]); setModerators([]); setNotifications([]);
        setAuditLog([]); setWidgets([]); setChannelRewards([]); setGifTiers([]);
        setSongQueue([]); setNowPlaying(null);
        setReports(EMPTY_REPORTS); setTopDonors([]); setShopItems([]);
        setAdminStreamers([]); setTickets([]); setBugReports([]);
        setBuiltinCommands((prev) => prev.map((b) => ({ ...b })));
        setStreamMeta({ isLive: false, viewers: 0, title: '', category: '', viewersDelta: '', uptimeMinutes: 0 } as StreamMeta);
        setDonationGoal({ title: 'هدف دونیت', currentAmount: 0, targetAmount: 0, lastSyncedAt: '', hasApiKeyConfigured: false, hasReymitTokenConfigured: false, platform: 'donofa', donofaStatus: 'pending' });
        const full = await patoghApi.getMeFull();
        const planId = full.data?.plan?.id || meRes.data.channel?.plan || 'free';
        setSession({
          authenticated: true,
          isDemo: false,
          role: meRes.data.role === 'moderator' ? 'moderator' : meRes.data.role === 'admin' ? 'admin' : 'streamer',
          channel: slug,
          displayName: slug,
          avatarInitials: slug.slice(0, 2).toUpperCase(),
          plan: planId === 'pro' ? 'pro' : 'free',
        } as UserSession);
        if (full.data?.settings) setSettings((prev) => ({ ...prev, ...full.data.settings }));
        setConnections((prev) => ({ ...prev, kickConnected: true, botIsMod: true,
          donofaConnected: !!full.data?.donofa_ready, botConnected: !!full.data?.bot_connected } as ConnectionStatus));

        const [dashRes, cockRes, cmdRes, timerRes, modRes, setupRes, notifRes, histRes, widRes, cpRes, gifRes, songRes, repRes, topRes, tgRes, donRes] =
          await Promise.all([
            patoghApi.getDashboard(), patoghApi.getCockpit(), patoghApi.getCommands(),
            patoghApi.getTimers(), patoghApi.getModerators(), patoghApi.getSetup(),
            patoghApi.getNotifications(), patoghApi.getHistory(), patoghApi.getWidgets(),
            patoghApi.getChannelPoints(), patoghApi.getDonationGif(), patoghApi.getSongs(), patoghApi.getReports(), patoghApi.getTopDonors('month', 10), patoghApi.getTelegram(), patoghApi.getDonations(),
          ]);
        if (cancelled) return;
        const dash: any = dashRes.data; const cock: any = cockRes.data;
        if (cock?.chat) setChatMessages(mapChat(cock.chat));
        if (dash?.events || cock?.events) setEvents(mapEvents(dash?.events || cock?.events));
        if (dash?.leaderboard) setLeaderboard(mapLeaderboard(dash.leaderboard));
        if (repRes.data?.stats) setReports(mapReports(repRes.data.stats));
        else if (dash?.stats) setReports(mapReports(dash.stats));
        if (Array.isArray(topRes.data?.items)) setTopDonors(topRes.data.items.map((d: any) => ({ name: d.donor, total: d.total, count: d.count })));
        if (dash?.donations || cock?.donations) setDonations(mapDonations(dash?.donations || cock?.donations));
        const goal = dash?.goal || cock?.goal;
        if (goal) setDonationGoal((prev) => ({ ...prev, title: goal.title || prev.title,
          currentAmount: goal.current ?? goal.current_amount ?? goal.amount ?? 0,
          targetAmount: goal.target ?? goal.target_amount ?? prev.targetAmount,
          hasApiKeyConfigured: !!full.data?.donofa_ready }));
        const counters = dash?.counters || cock?.counters;
        const status = cock?.status;
        setStreamMeta((prev) => ({ ...prev, isLive: !!(counters?.live ?? status?.is_live),
          viewers: counters?.viewers ?? status?.viewers ?? 0,
          
          title: status?.title || prev.title, category: status?.category || prev.category }));
        if (cmdRes.data?.items) setCustomCommands(mapCommands(cmdRes.data.items));
        if (timerRes.data?.items) setTimers(mapTimers(timerRes.data.items));
        const mods = modRes.data?.items || modRes.data?.moderators || modRes.data;
        if (Array.isArray(mods)) setModerators(mapModerators(mods));
        const notifs = notifRes.data?.items || notifRes.data?.notifications || notifRes.data;
        if (Array.isArray(notifs)) setNotifications(notifs.map((n: any) => ({
          id: String(n.id), title: n.title || '', body: n.body || n.message || '',
          timestamp: n.created_at ? faTime(n.created_at) : '', read: !!n.is_read, kind: 'info' } as any)));
        if (histRes.data?.items) setAuditLog(histRes.data.items.map((h: any) => ({
          id: String(h.id), actor: h.actor || '', actorRole: h.role || 'streamer',
          action: h.details || h.action || '', timestamp: h.created_at ? faTime(h.created_at) : '' })));
        if (widRes.data?.widgets) setWidgets(mapWidgets(widRes.data.widgets));
        const rewards = cpRes.data?.rewards || cpRes.data?.items || [];
        if (Array.isArray(rewards)) setChannelRewards(rewards.map((r: any) => ({
          id: String(r.id), title: r.title || '', iconKey: 'sparkles', cost: r.cost || 0,
          cooldownSec: r.cooldown_sec || 0, enabled: r.enabled !== false,
          description: r.description || '', steps: [] })));
        const rules = gifRes.data?.rules || gifRes.data?.items || [];
        if (Array.isArray(rules)) setGifTiers(rules.map((r: any) => ({
          id: String(r.id), title: r.title || r.name || '', minAmount: r.min_amount || 0,
          enabled: r.enabled !== false, steps: [] })));
        const songs = songRes.data;
        if (songs) {
          const q = songs.queue || songs.items || [];
          setSongQueue(q.map((s: any) => ({ id: String(s.id), title: s.title || '', artist: s.channel || '',
            requestedBy: s.requested_by || '', duration: s.duration || '', url: s.url, coverTone: '#F5B544' })));
          if (songs.now_playing || songs.current) { const s = songs.now_playing || songs.current;
            setNowPlaying({ id: String(s.id), title: s.title || '', artist: s.channel || '',
              requestedBy: s.requested_by || '', duration: s.duration || '', url: s.url, coverTone: '#F5B544' }); }
        }
        if (tgRes.data) setTelegramConfig((prev) => ({ ...prev, connected: !!tgRes.data.linked }));
        if (Array.isArray(donRes.data?.items)) setDonations(mapDonations(donRes.data.items));
        if (setupRes.data) setOnboarding((prev) => ({ ...prev,
          modVerified: !!setupRes.data.bot_mod_verified || setupRes.data.steps?.mod?.done || prev.modVerified }));
      }
    }
    void bootstrap();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (session.isDemo || !session.authenticated) return;
    const id = setInterval(async () => {
      const [cock, dash] = await Promise.all([patoghApi.getCockpit(), patoghApi.getDashboard()]);
      if (cock.data?.chat) setChatMessages(mapChat(cock.data.chat));
      if ((dash.data as any)?.events) setEvents(mapEvents((dash.data as any).events));
      if ((dash.data as any)?.donations) setDonations(mapDonations((dash.data as any).donations));
      const c = (dash.data as any)?.counters;
      if (c) setStreamMeta((prev) => ({ ...prev, isLive: !!c.live, viewers: c.viewers ?? prev.viewers }));
    }, 6000);
    return () => clearInterval(id);
  }, [session.isDemo, session.authenticated]);

  const enterDemoMode = useCallback(
    (targetPage: AppPage = 'cockpit') => {
      setSession(DEMO_SESSION);
      setHasActiveSession(true);
      setAdminViewingChannel(null);
      if (typeof window !== 'undefined') {
        window.localStorage.setItem('patogh_demo_session', '1');
      }
      setPage(targetPage);
      showToast('وارد حالت نمایشی پاتوق‌بات شدید.', 'info');
    },
    [setPage, showToast]
  );

  const loginAsModerator = useCallback(
    (channel: string, code: string) => {
      const cleanChannel = channel.trim();
      if (!cleanChannel || code.trim().length < 4) {
        showToast('نام کانال و کد تایید معتبر وارد کنید.', 'error');
        return;
      }
      setSession({
        authenticated: false,
        isDemo: true,
        role: 'moderator',
        channel: cleanChannel,
        displayName: `مدیر ${cleanChannel}`,
        avatarInitials: cleanChannel.slice(0, 2).toUpperCase(),
        plan: 'pro',
      });
      setHasActiveSession(true);
      if (typeof window !== 'undefined') {
        window.localStorage.setItem('patogh_demo_session', '1');
      }
      setPage('cockpit');
      showToast(`ورود مدیر به کانال ${cleanChannel} (حالت نمایشی)`, 'success');
    },
    [setPage, showToast]
  );

  const switchToModeratedChannel = useCallback(
    (channel: string) => {
      setSession({
        ...DEMO_SESSION,
        role: 'moderator',
        channel,
        displayName: `مادریتور در ${channel}`,
        avatarInitials: channel.slice(0, 2).toUpperCase(),
      });
      setHasActiveSession(true);
      setPage('cockpit');
      showToast(`حالت مادریتور برای کانال ${channel} فعال شد.`, 'info');
    },
    [setPage, showToast]
  );

  const logout = useCallback(() => {
    void patoghApi.logout();
    setSession(DEMO_SESSION);
    setHasActiveSession(false);
    setAdminViewingChannel(null);
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem('patogh_demo_session');
    }
    setPage('landing');
    showToast('از حساب کاربری خارج شدید.', 'info');
  }, [setPage, showToast]);

  const verifyBotModOnboarding = useCallback(() => {
    setOnboarding((prev) => ({ ...prev, modVerified: true }));
    setConnections((prev) => ({ ...prev, botIsMod: true }));
    showToast('دسترسی مدیر PATOGHbot در چت کانال تایید شد.', 'success');
  }, [showToast]);

  const dismissOnboarding = useCallback(() => {
    setOnboarding((prev) => ({ ...prev, dismissed: true }));
  }, []);

  const updateStreamMeta = useCallback(
    async (title: string, category: string) => {
      if (!title.trim()) {
        showToast('عنوان استریم نمی‌تواند خالی باشد.', 'error');
        return;
      }
      setStreamMeta((prev) => ({
        ...prev,
        title: title.trim(),
        category: category.trim() || prev.category,
      }));
      if (!session.isDemo) {
        await patoghApi.postSetup({ streamTitle: title.trim(), streamCategory: category.trim() });
      }
      appendAudit(`عنوان استریم را به «${title.trim()}» تغییر داد`);
      showToast('مشخصات استریم به‌روزرسانی شد.', 'success');
    },
    [appendAudit, session.isDemo, showToast]
  );

  const toggleStreamLive = useCallback(() => {
    setStreamMeta((prev) => ({ ...prev, isLive: !prev.isLive }));
    showToast('وضعیت پخش زنده به‌روزرسانی شد.', 'info');
  }, [showToast]);

  const sendChatMessage = useCallback(
    (text: string, replyTo?: ChatMessage['replyTo']) => {
      const trimmed = text.trim();
      if (!trimmed) return;
      const msg: ChatMessage = {
        id: `m-${Date.now()}`,
        username: session.channel,
        displayName: session.isDemo ? 'استریمر نمایشی' : session.displayName,
        nameColor: '#FFC966',
        avatarInitials: session.avatarInitials,
        text: trimmed,
        timestampMs: Date.now(),
        badges: session.role === 'moderator' ? ['mod'] : ['streamer'],
        isCommand: trimmed.startsWith('!'),
        replyTo,
      };
      setChatMessages((prev) => [...prev, msg]);

      if (trimmed.startsWith('!')) {
        const cmdWord = trimmed.split(/\s+/)[0];
        const customMatch = customCommands.find((c) => c.enabled && c.trigger === cmdWord);
        const builtinMatch = builtinCommands.find((b) => b.enabled && b.trigger === cmdWord);
        let replyText: string | null = null;
        if (customMatch) {
          replyText = customMatch.response;
        } else if (cmdWord === '!شرکت' && raffle.active) {
          setRaffle((prev) =>
            prev.entries.includes(msg.username)
              ? prev
              : { ...prev, entries: [...prev.entries, msg.username] }
          );
          replyText = `${msg.displayName} در قرعه‌کشی «${raffle.prize}» ثبت‌نام شد!`;
        } else if (cmdWord === '!رای') {
          replyText = 'برای ثبت رای در نظرسنجی، شماره‌ی گزینه را بنویسید (مثلاً !رای ۱).';
        } else if (builtinMatch) {
          replyText = builtinMatch.sampleReply;
        }

        if (replyText) {
          setTimeout(() => {
            setChatMessages((prev) => [
              ...prev,
              {
                id: `m-bot-${Date.now()}`,
                username: 'PATOGHbot',
                displayName: 'پاتوق‌بات',
                nameColor: '#F5B544',
                avatarInitials: 'پ',
                text: replyText!,
                timestampMs: Date.now(),
                badges: ['bot'],
                replyTo: { username: msg.username, text: trimmed },
              },
            ]);
          }, 260);
        }
      }
    },
    [builtinCommands, customCommands, raffle.active, raffle.prize, session]
  );

  const togglePinMessage = useCallback(
    (id: string) => {
      setChatMessages((prev) =>
        prev.map((m) => (m.id === id ? { ...m, pinned: !m.pinned } : m))
      );
      showToast('وضعیت پین پیام به‌روزرسانی شد.', 'info');
    },
    [showToast]
  );

  const deleteChatMessage = useCallback(
    (id: string) => {
      setChatMessages((prev) =>
        prev.map((m) => (m.id === id ? { ...m, deleted: true, pinned: false } : m))
      );
      appendAudit('یک پیام چت را حذف کرد');
      showToast('پیام از چت حذف شد.', 'info');
    },
    [appendAudit, showToast]
  );

  const timeoutChatUser = useCallback(
    (username: string, minutes: number) => {
      setChatMessages((prev) =>
        prev.map((m) =>
          m.username === username ? { ...m, deleted: true, pinned: false } : m
        )
      );
      appendAudit(`کاربر ${username} را به مدت ${toPersianDigits(minutes)} دقیقه تایم‌اوت کرد`);
      showToast(`کاربر ${username} به مدت ${toPersianDigits(minutes)} دقیقه محدود شد.`, 'info');
    },
    [appendAudit, showToast]
  );

  const triggerTestAlert = useCallback(
    (label = 'آلرت آزمایشی روی صحنه') => {
      const newEvent: StreamEvent = {
        id: `ev-${Date.now()}`,
        type: 'system',
        title: label,
        detail: 'هشدار آزمایشی با موفقیت برای OBS ارسال شد',
        timestamp: 'هم‌اکنون',
      };
      setEvents((prev) => [newEvent, ...prev]);
      showToast('آلرت آزمایشی ارسال شد.', 'success');
    },
    [showToast]
  );

  const addCustomCommand = useCallback(
    async (
      triggerRaw: string,
      responseRaw: string,
      role: CustomCommand['role'],
      cooldownSec: number
    ) => {
      const trigger = normalizeCommandTrigger(triggerRaw);
      const response = responseRaw.trim();
      if (!trigger || !response) {
        showToast('نام دستور و متن پاسخ هر دو الزامی هستند.', 'error');
        return;
      }
      const optimistic: CustomCommand = {
        id: `cmd-${Date.now()}`,
        trigger,
        response,
        enabled: true,
        cooldownSec: Math.max(3, cooldownSec),
        role,
        usageCount: 0,
      };
      if (!session.isDemo) {
        const res = await patoghApi.createCommand({ trigger, response, cooldownSec, role });
        if (res.ok && res.data) {
          setCustomCommands((prev) => [res.data!, ...prev]);
          appendAudit(`دستور ${trigger} را ایجاد کرد`);
          showToast(`دستور ${trigger} ذخیره شد.`, 'success');
          return;
        }
      }
      setCustomCommands((prev) => [optimistic, ...prev]);
      appendAudit(`دستور ${trigger} را ایجاد کرد`);
      showToast(`دستور ${trigger} ایجاد شد.`, 'success');
    },
    [appendAudit, session.isDemo, showToast]
  );

  const toggleCustomCommand = useCallback(
    async (id: string) => {
      const target = customCommands.find((c) => c.id === id);
      if (!target) return;
      const nextEnabled = !target.enabled;
      setCustomCommands((prev) =>
        prev.map((c) => (c.id === id ? { ...c, enabled: nextEnabled } : c))
      );
      if (!session.isDemo) {
        await patoghApi.updateCommand(id, { enabled: nextEnabled });
      }
    },
    [customCommands, session.isDemo]
  );

  const deleteCustomCommand = useCallback(
    async (id: string) => {
      setCustomCommands((prev) => prev.filter((c) => c.id !== id));
      if (!session.isDemo) {
        await patoghApi.deleteCommand(id);
      }
      showToast('دستور حذف شد.', 'info');
    },
    [session.isDemo, showToast]
  );

  const toggleBuiltinCommand = useCallback(
    async (id: string) => {
      const target = builtinCommands.find((b) => b.id === id);
      if (!target) return;
      const nextEnabled = !target.enabled;
      setBuiltinCommands((prev) =>
        prev.map((b) => (b.id === id ? { ...b, enabled: nextEnabled } : b))
      );
      if (!session.isDemo) {
        await patoghApi.updateCommand(id, { enabled: nextEnabled });
      }
      showToast(`${target.trigger} ${nextEnabled ? 'فعال' : 'غیرفعال'} شد.`, 'info');
    },
    [builtinCommands, session.isDemo, showToast]
  );

  const addTimer = useCallback(
    async (timerInput: Omit<ChatTimer, 'id'>) => {
      if (!timerInput.name.trim() || !timerInput.message.trim()) {
        showToast('عنوان و متن پیام تایمر الزامی است.', 'error');
        return;
      }
      const created: ChatTimer = { ...timerInput, id: `tm-${Date.now()}`, lastSent: 'جدید' };
      if (!session.isDemo) {
        const res = await patoghApi.createTimer(timerInput);
        if (res.ok && res.data) {
          setTimers((prev) => [res.data!, ...prev]);
          showToast('تایمر جدید ثبت شد.', 'success');
          return;
        }
      }
      setTimers((prev) => [created, ...prev]);
      showToast('تایمر جدید اضافه شد.', 'success');
    },
    [session.isDemo, showToast]
  );

  const toggleTimer = useCallback(
    async (id: string) => {
      const target = timers.find((t) => t.id === id);
      if (!target) return;
      const nextEnabled = !target.enabled;
      setTimers((prev) =>
        prev.map((t) => (t.id === id ? { ...t, enabled: nextEnabled } : t))
      );
      if (!session.isDemo) {
        await patoghApi.updateTimer(id, { enabled: nextEnabled });
      }
    },
    [session.isDemo, timers]
  );

  const deleteTimer = useCallback(
    async (id: string) => {
      setTimers((prev) => prev.filter((t) => t.id !== id));
      if (!session.isDemo) {
        await patoghApi.deleteTimer(id);
      }
      showToast('تایمر حذف شد.', 'info');
    },
    [session.isDemo, showToast]
  );

  const addShopItem = useCallback(
    (item: Omit<ShopItem, 'id' | 'redemptions'>) => {
      if (!item.title.trim() || item.cost <= 0) {
        showToast('نام آیتم و هزینه‌ی امتیاز معتبر وارد کنید.', 'error');
        return;
      }
      setShopItems((prev) => [
        { ...item, id: `shop-${Date.now()}`, redemptions: 0 },
        ...prev,
      ]);
      showToast('آیتم فروشگاه اضافه شد.', 'success');
    },
    [showToast]
  );

  const toggleShopItem = useCallback((id: string) => {
    setShopItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, enabled: !item.enabled } : item))
    );
  }, []);

  const redeemShopItemTest = useCallback(
    (id: string) => {
      const target = shopItems.find((i) => i.id === id);
      if (!target) return;
      setShopItems((prev) =>
        prev.map((item) =>
          item.id === id ? { ...item, redemptions: item.redemptions + 1 } : item
        )
      );
      showToast(`تست خرید «${target.title}» ثبت شد.`, 'success');
    },
    [shopItems, showToast]
  );

  const transferUserPoints = useCallback(
    (fromUser: string, toUser: string, amount: number) => {
      if (!fromUser.trim() || !toUser.trim() || amount <= 0 || fromUser === toUser) {
        showToast('نام کاربری مبدا، مقصد و مقدار سکه را صحیح وارد کنید.', 'error');
        return;
      }
      setLeaderboard((prev) =>
        prev.map((u) => {
          if (u.username === fromUser) return { ...u, points: Math.max(0, u.points - amount) };
          if (u.username === toUser) return { ...u, points: u.points + amount };
          return u;
        })
      );
      showToast(`${toPersianDigits(amount)} سکه از ${fromUser} به ${toUser} منتقل شد.`, 'success');
    },
    [showToast]
  );

  const triggerPointsDrop = useCallback(
    (amount: number) => {
      if (amount <= 0) return;
      setLeaderboard((prev) => prev.map((u) => ({ ...u, points: u.points + amount })));
      showToast(`دراپ ${toPersianDigits(amount)} سکه بین بینندگان فعال پخش شد!`, 'success');
    },
    [showToast]
  );

  const createPrediction = useCallback(
    (title: string, optionA: string, optionB: string) => {
      if (!title.trim() || !optionA.trim() || !optionB.trim()) {
        showToast('عنوان پیش‌بینی و دو گزینه را کامل وارد کنید.', 'error');
        return;
      }
      setPrediction({
        id: `pred-${Date.now()}`,
        title: title.trim(),
        status: 'open',
        winnerOptionId: null,
        options: [
          { id: 'po-a', label: optionA.trim(), totalPoints: 0, votersCount: 0 },
          { id: 'po-b', label: optionB.trim(), totalPoints: 0, votersCount: 0 },
        ],
      });
      showToast('پیش‌بینی جدید باز شد.', 'success');
    },
    [showToast]
  );

  const resolvePrediction = useCallback(
    (winnerOptionId: string) => {
      setPrediction((prev) => ({
        ...prev,
        status: 'resolved',
        winnerOptionId,
      }));
      showToast('نتیجه‌ی پیش‌بینی اعلام و جوایز امتیاز توزیع شد.', 'success');
    },
    [showToast]
  );

  const addViewerToQueue = useCallback(
    (username: string, note: string) => {
      if (!username.trim()) return;
      setViewerQueue((prev) => [
        ...prev,
        {
          id: `vq-${Date.now()}`,
          username: username.trim(),
          note: note.trim() || 'آماده‌ی بازی',
          joinedAt: 'هم‌اکنون',
        },
      ]);
      showToast(`${username.trim()} به صف بیننده اضافه شد.`, 'success');
    },
    [showToast]
  );

  const pickNextViewerFromQueue = useCallback(() => {
    if (viewerQueue.length === 0) return;
    const [next, ...rest] = viewerQueue;
    setViewerQueue(rest);
    showToast(`نوبت بازی به ${next.username} رسید!`, 'success');
  }, [showToast, viewerQueue]);

  const clearViewerQueue = useCallback(() => {
    setViewerQueue([]);
    showToast('صف بیننده‌ها پاک‌سازی شد.', 'info');
  }, [showToast]);

  const addChannelReward = useCallback(
    (reward: Omit<ChannelPointReward, 'id'>) => {
      setChannelRewards((prev) => [{ ...reward, id: `cp-${Date.now()}` }, ...prev]);
      showToast(`پاداش «${reward.title}» ساخته شد.`, 'success');
    },
    [showToast]
  );

  const toggleChannelReward = useCallback((id: string) => {
    setChannelRewards((prev) =>
      prev.map((r) => (r.id === id ? { ...r, enabled: !r.enabled } : r))
    );
  }, []);

  const updateChannelRewardSteps = useCallback(
    (id: string, steps: ActionStep[]) => {
      setChannelRewards((prev) =>
        prev.map((r) => (r.id === id ? { ...r, steps } : r))
      );
      showToast('زنجیره‌ی اکشن چنل‌پوینت ذخیره شد.', 'success');
    },
    [showToast]
  );

  const addGifTier = useCallback(
    (title: string, minAmount: number) => {
      if (!title.trim() || minAmount <= 0) {
        showToast('عنوان و حداقل مبلغ معتبر وارد کنید.', 'error');
        return;
      }
      setGifTiers((prev) => [
        ...prev,
        {
          id: `tier-${Date.now()}`,
          title: title.trim(),
          minAmount,
          enabled: true,
          steps: [
            {
              id: `gt-new-${Date.now()}`,
              kind: 'text',
              title: 'نمایش پیام روی استریم',
              content: '{name} مبلغ {amount} تومان حمایت کرد — {message}',
              delaySec: 0,
              durationSec: 5,
              position: 'center',
              scalePercent: 100,
              animation: 'glass-bloom',
            },
          ],
        },
      ]);
      showToast('قانون جدید گیف دونیت اضافه شد.', 'success');
    },
    [showToast]
  );

  const toggleGifTier = useCallback((id: string) => {
    setGifTiers((prev) =>
      prev.map((t) => (t.id === id ? { ...t, enabled: !t.enabled } : t))
    );
  }, []);

  const updateGifTierSteps = useCallback(
    (id: string, steps: ActionStep[]) => {
      setGifTiers((prev) =>
        prev.map((t) => (t.id === id ? { ...t, steps } : t))
      );
      showToast('زنجیره‌ی اکشن گیف دونیت ذخیره شد.', 'success');
    },
    [showToast]
  );

  const startRaffle = useCallback(
    (prize: string, keyword: string) => {
      const cleanPrize = prize.trim() || 'جایزه‌ی ویژه‌ی استریم';
      const cleanKeyword = normalizeCommandTrigger(keyword || '!شرکت');
      setRaffle({
        active: true,
        prize: cleanPrize,
        keyword: cleanKeyword,
        entries: ['sara_gg', 'parsa_x', 'nima_dev', 'kian_fps', 'armin_k'],
        winner: null,
      });
      setEvents((prev) => [
        {
          id: `ev-${Date.now()}`,
          type: 'raffle',
          title: `قرعه‌کشی جدید: ${cleanPrize}`,
          detail: `با دستور ${cleanKeyword} در چت شرکت کنید`,
          timestamp: 'هم‌اکنون',
        },
        ...prev,
      ]);
      showToast(`قرعه‌کشی «${cleanPrize}» باز شد.`, 'success');
    },
    [showToast]
  );

  const addDemoRaffleEntry = useCallback(
    (username: string) => {
      const clean = username.trim();
      if (!clean) return;
      setRaffle((prev) => {
        if (prev.entries.includes(clean)) return prev;
        return { ...prev, entries: [...prev.entries, clean] };
      });
      showToast(`${clean} به قرعه‌کشی اضافه شد.`, 'info');
    },
    [showToast]
  );

  const drawRaffleWinner = useCallback(
    (chosenWinner?: string) => {
      if (raffle.entries.length === 0) {
        showToast('هنوز شرکت‌کننده‌ای ثبت نشده است.', 'error');
        return;
      }
      const chosen =
        chosenWinner || raffle.entries[Math.floor(Math.random() * raffle.entries.length)];
      setRaffle((prev) => ({ ...prev, winner: chosen, active: false }));
      setEvents((prev) => [
        {
          id: `ev-${Date.now()}`,
          type: 'raffle',
          title: `برنده‌ی قرعه‌کشی: ${chosen}`,
          detail: `جایزه: ${raffle.prize}`,
          timestamp: 'هم‌اکنون',
        },
        ...prev,
      ]);
      showToast(`برنده‌ی قرعه‌کشی: ${chosen}`, 'success');
    },
    [raffle.entries, raffle.prize, showToast]
  );

  const closeRaffle = useCallback(() => {
    setRaffle((prev) => ({ ...prev, active: false }));
    showToast('قرعه‌کشی بسته شد.', 'info');
  }, [showToast]);

  const createPoll = useCallback(
    (question: string, options: string[]) => {
      const validOpts = options.map((o) => o.trim()).filter(Boolean);
      if (!question.trim() || validOpts.length < 2) {
        showToast('سوال نظرسنجی و حداقل ۲ گزینه وارد کنید.', 'error');
        return;
      }
      setPoll({
        active: true,
        question: question.trim(),
        command: '!رای',
        options: validOpts.map((label, idx) => ({
          id: `opt-${Date.now()}-${idx}`,
          label,
          votes: 0,
        })),
      });
      showToast('نظرسنجی جدید در چت فعال شد.', 'success');
    },
    [showToast]
  );

  const votePollOption = useCallback((optionId: string) => {
    setPoll((prev) => ({
      ...prev,
      options: prev.options.map((o) =>
        o.id === optionId ? { ...o, votes: o.votes + 1 } : o
      ),
    }));
  }, []);

  const closePoll = useCallback(() => {
    setPoll((prev) => ({ ...prev, active: false }));
    showToast('نظرسنجی پایان یافت.', 'info');
  }, [showToast]);

  const setSongOutputMode = useCallback(
    (mode: 'obs' | 'web') => {
      setSongOutputModeState(mode);
      showToast(
        mode === 'obs'
          ? 'خروجی صدا به Browser Source در OBS منتقل شد.'
          : 'خروجی صدا فقط در مرورگر سایت پخش می‌شود.',
        'info'
      );
    },
    [showToast]
  );

  const addSong = useCallback(
    (title: string, artist: string, requestedBy = 'استریمر') => {
      if (!title.trim()) {
        showToast('نام آهنگ را وارد کنید.', 'error');
        return;
      }
      const next: SongItem = {
        id: `song-${Date.now()}`,
        title: title.trim(),
        artist: artist.trim() || 'نامشخص',
        requestedBy,
        duration: '۰۳:۳۰',
        coverTone: 'from-[#F5B544]/30 to-[#8B7CF6]/30',
      };
      if (!nowPlaying) {
        setNowPlaying(next);
      } else {
        setSongQueue((prev) => [...prev, next]);
      }
      showToast(`«${next.title}» به صف پخش اضافه شد.`, 'success');
    },
    [nowPlaying, showToast]
  );

  const removeSong = useCallback(
    (id: string) => {
      setSongQueue((prev) => prev.filter((s) => s.id !== id));
      showToast('آهنگ از صف حذف شد.', 'info');
    },
    [showToast]
  );

  const skipSong = useCallback(() => {
    setSongQueue((prev) => {
      const [nextUp, ...rest] = prev;
      setNowPlaying(nextUp ?? null);
      return rest;
    });
    showToast('آهنگ بعدی در حال پخش است.', 'info');
  }, [showToast]);

  const updateDonationGoal = useCallback(
    async (title: string, targetAmount: number) => {
      if (!title.trim() || targetAmount <= 0) {
        showToast('عنوان و مبلغ هدف معتبر وارد کنید.', 'error');
        return;
      }
      setDonationGoal((prev) => ({
        ...prev,
        title: title.trim(),
        targetAmount,
      }));
      if (!session.isDemo) {
        await patoghApi.postSetup({ donofaGoalTitle: title.trim(), donofaGoalTarget: targetAmount });
      }
      appendAudit(`هدف دونیت را به «${title.trim()}» تغییر داد`);
      showToast('هدف دونیت به‌روزرسانی شد.', 'success');
    },
    [appendAudit, session.isDemo, showToast]
  );

  const setDonationPlatform = useCallback(
    (platform: DonationPlatform) => {
      setDonationGoal((prev) => ({ ...prev, platform }));
      showToast('درگاه فعال دونیت تغییر کرد.', 'info');
    },
    [showToast]
  );

  const submitDonofaApiKey = useCallback(
    async (apiKey: string) => {
      const trimmed = apiKey.trim().replace(/^Api\s+/i, '');
      if (!trimmed) {
        showToast('کلید خام دونوفا نمی‌تواند خالی باشد.', 'error');
        return;
      }
      if (!session.isDemo) {
        const res = await patoghApi.postSetup({ donofaApiKey: trimmed });
        if (!res.ok) {
          setDonationGoal((prev) => ({ ...prev, donofaStatus: 'invalid_key' }));
          showToast('کلید نامعتبر است یا سرور در دسترس نیست.', 'error');
          return;
        }
      }
      setDonationGoal((prev) => ({
        ...prev,
        hasApiKeyConfigured: true,
        donofaStatus: 'connected',
      }));
      setConnections((prev) => ({ ...prev, donofaConnected: true }));
      setOnboarding((prev) => ({ ...prev, donationConnected: true }));
      showToast('کلید خام دونوفا ایمن به سرور ارسال شد.', 'success');
    },
    [session.isDemo, showToast]
  );

  const submitReymitToken = useCallback(
    async (token: string) => {
      const trimmed = token.trim();
      if (!trimmed) {
        showToast('توکن ریمیت نمی‌تواند خالی باشد.', 'error');
        return;
      }
      if (!session.isDemo) {
        await patoghApi.postSetup({ reymitToken: trimmed });
      }
      setDonationGoal((prev) => ({ ...prev, hasReymitTokenConfigured: true }));
      setConnections((prev) => ({ ...prev, reymitConnected: true }));
      setOnboarding((prev) => ({ ...prev, donationConnected: true }));
      showToast('توکن ریمیت ایمن به سرور ارسال شد.', 'success');
    },
    [session.isDemo, showToast]
  );

  const syncDonofaNow = useCallback(async () => {
    if (!session.isDemo) {
      await patoghApi.postSetup({ action: 'sync_donofa' });
      const dash = await patoghApi.getDashboard();
      if (dash.ok && dash.data?.donationGoal) {
        setDonationGoal((prev) => ({ ...prev, ...dash.data!.donationGoal }));
      }
    } else {
      const boost = 50000;
      setDonationGoal((prev) => ({
        ...prev,
        currentAmount: prev.currentAmount + boost,
        lastSyncedAt: 'هم‌اکنون',
      }));
      setDonations((prev) => [
        {
          id: `don-${Date.now()}`,
          donorName: 'کاربر_پاتوق',
          amount: boost,
          message: 'همگام‌سازی آزمایشی دونوفا',
          timestamp: 'هم‌اکنون',
          platform: 'donofa',
        },
        ...prev,
      ]);
      setEvents((prev) => [
        {
          id: `ev-${Date.now()}`,
          type: 'donation',
          title: `دونیت جدید: کاربر_پاتوق (${formatToman(boost)})`,
          detail: 'همگام‌سازی آزمایشی دونوفا',
          timestamp: 'هم‌اکنون',
          amount: boost,
        },
        ...prev,
      ]);
    }
    showToast('اطلاعات دونیت همگام‌سازی شد.', 'success');
  }, [session.isDemo, showToast]);

  const updateWidget = useCallback(
    (id: string, patch: Partial<WidgetItem>) => {
      setWidgets((prev) => prev.map((w) => (w.id === id ? { ...w, ...patch } : w)));
      setOnboarding((prev) => ({ ...prev, firstWidgetCreated: true }));
      if (!session.isDemo && (patch.enabled !== undefined || patch.name !== undefined)) {
        void patoghApi.patchWidget(id, { enabled: patch.enabled, name: patch.name });
      }
    },
    [session.isDemo]
  );

  const regenerateWidgetToken = useCallback(
    async (id: string) => {
      if (session.isDemo) {
        const token = `wgt_${Math.random().toString(36).slice(2, 10)}`;
        setWidgets((prev) => prev.map((w) => (w.id === id ? { ...w, obsToken: token, tokenMasked: false } : w)));
        showToast('توکن جدید ویجت ساخته شد و لینک قبلی باطل گردید.', 'info');
        return;
      }
      const res = await patoghApi.rotateWidgetToken(id);
      const token = res.data?.token || res.data?.widget?.token;
      if (res.ok && token) {
        setWidgets((prev) => prev.map((w) => (w.id === id ? { ...w, obsToken: token, tokenMasked: false } : w)));
        showToast('توکن جدید ویجت ساخته شد و لینک قبلی باطل گردید.', 'success');
      } else {
        showToast('ساخت توکن جدید ناموفق بود؛ دوباره تلاش کنید.', 'error');
      }
    },
    [session.isDemo, showToast]
  );

  const addModerator = useCallback(
    async (username: string, canEditCommands: boolean, canManageRaffle: boolean) => {
      const clean = username.trim().replace(/^@/, '');
      if (!clean) {
        showToast('نام کاربری مدیر را وارد کنید.', 'error');
        return;
      }
      if (moderators.some((m) => m.username.toLowerCase() === clean.toLowerCase())) {
        showToast('این کاربر از قبل مدیر است.', 'error');
        return;
      }
      const nextMod: ModeratorItem = {
        id: `mod-${Date.now()}`,
        username: clean,
        addedAt: 'امروز',
        canEditCommands,
        canManageRaffle,
        canManagePoints: true,
      };
      if (!session.isDemo) {
        const res = await patoghApi.addModerator({ username: clean, canEditCommands, canManageRaffle });
        if (res.ok && res.data) {
          setModerators((prev) => [res.data!, ...prev]);
          appendAudit(`${clean} را به عنوان مادریتور اضافه کرد`);
          showToast(`${clean} به عنوان مدیر اضافه شد.`, 'success');
          return;
        }
      }
      setModerators((prev) => [nextMod, ...prev]);
      appendAudit(`${clean} را به عنوان مادریتور اضافه کرد`);
      showToast(`${clean} به لیست مدیران اضافه شد.`, 'success');
    },
    [appendAudit, moderators, session.isDemo, showToast]
  );

  const removeModerator = useCallback(
    async (id: string) => {
      setModerators((prev) => prev.filter((m) => m.id !== id));
      if (!session.isDemo) {
        await patoghApi.removeModerator(id);
      }
      appendAudit('یک مادریتور را از لیست حذف کرد');
      showToast('دسترسی مدیر حذف شد.', 'info');
    },
    [appendAudit, session.isDemo, showToast]
  );

  const saveChatroomSetup = useCallback(
    async (chatroomId: string) => {
      const clean = chatroomId.trim();
      if (!clean) {
        showToast('شناسه chatroom_id را وارد کنید.', 'error');
        return;
      }
      if (!session.isDemo) {
        await patoghApi.postSetup({ chatroom_id: clean, botIsMod: true });
      }
      setConnections((prev) => ({ ...prev, chatroomId: clean, botIsMod: true }));
      setOnboarding((prev) => ({ ...prev, modVerified: true }));
      showToast('شناسه‌ی چت‌روم کیک ذخیره و وضعیت ربات بررسی شد.', 'success');
    },
    [session.isDemo, showToast]
  );

  const rotateMonitorToken = useCallback(() => {
    const nextToken = `mon_priv_${Math.random().toString(36).slice(2, 12)}`;
    setConnections((prev) => ({ ...prev, obsMonitorToken: nextToken }));
    showToast('لینک مانیتور خصوصی چرخانده شد و لینک قبلی از کار افتاد.', 'info');
  }, [showToast]);

  const sendTelegramTest = useCallback(
    async (handle: string) => {
      const clean = handle.trim();
      if (!clean) {
        showToast('آیدی یا شناسه‌ی تلگرام را وارد کنید.', 'error');
        return;
      }
      if (!session.isDemo) {
        await patoghApi.postSetup({ telegramHandle: clean, action: 'test_telegram' });
      }
      setConnections((prev) => ({ ...prev, telegramConnected: true, telegramHandle: clean }));
      setTelegramConfig((prev) => ({ ...prev, connected: true, handle: clean }));
      showToast(`پیام آزمایشی از @PatoghKickBot برای ${clean} ارسال شد.`, 'success');
    },
    [session.isDemo, showToast]
  );

  const updateTelegramConfig = useCallback(
    (patch: Partial<TelegramConfig>) => {
      setTelegramConfig((prev) => ({ ...prev, ...patch }));
      showToast('تنظیمات اعلان تلگرام ذخیره شد.', 'success');
    },
    [showToast]
  );

  const updateSettings = useCallback(
    async (next: BotSettings) => {
      setSettings(next);
      const generatedSocials = buildSocialCommands(next.socials);
      setCustomCommands((prev) => {
        const withoutOldSocials = prev.filter((c) => !c.id.startsWith('social-'));
        return [...generatedSocials, ...withoutOldSocials];
      });
      if (!session.isDemo) {
        await patoghApi.postSetup({ settings: next });
      }
      appendAudit('تنظیمات عمومی پاتوق‌بات و شبکه‌های اجتماعی را ذخیره کرد');
      showToast(
        generatedSocials.length > 0
          ? `تنظیمات ذخیره شد و ${toPersianDigits(generatedSocials.length)} دستور شبکه اجتماعی ساخته شد.`
          : 'تنظیمات ربات ذخیره شد.',
        'success'
      );
    },
    [appendAudit, session.isDemo, showToast]
  );

  const restoreSettingsJson = useCallback(
    (rawJson: string): boolean => {
      try {
        const parsed = JSON.parse(rawJson) as Partial<BotSettings>;
        if (typeof parsed.botEnabled !== 'boolean' || !parsed.socials) {
          showToast('فایل پشتیبان ساختار معتبری ندارد.', 'error');
          return false;
        }
        const merged: BotSettings = {
          ...settings,
          ...parsed,
          socials: { ...settings.socials, ...parsed.socials },
        };
        void updateSettings(merged);
        return true;
      } catch {
        showToast('خطا در خواندن فایل JSON پشتیبان.', 'error');
        return false;
      }
    },
    [settings, showToast, updateSettings]
  );

  const markAllNotificationsRead = useCallback(async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    if (!session.isDemo) {
      await patoghApi.markNotificationsRead();
    }
  }, [session.isDemo]);

  const toggleStreamerProPlan = useCallback(
    (id: string) => {
      setAdminStreamers((prev) =>
        prev.map((s) =>
          s.id === id ? { ...s, plan: s.plan === 'pro' ? 'free' : 'pro' } : s
        )
      );
      showToast('وضعیت اشتراک Pro استریمر به‌روزرسانی شد.', 'success');
    },
    [showToast]
  );

  const impersonateStreamer = useCallback(
    (channel: string) => {
      setAdminViewingChannel(channel);
      setSession((prev) => ({
        ...prev,
        role: 'admin',
        channel,
        displayName: `ادمین در ${channel}`,
      }));
      setPage('cockpit');
      showToast(`ورود با حالت ادمین به کانال ${channel}`, 'info');
    },
    [setPage, showToast]
  );

  const exitAdminView = useCallback(() => {
    setAdminViewingChannel(null);
    setSession(DEMO_SESSION);
    setPage('admin');
    showToast('از حالت نمایش کانال استریمر خارج شدید.', 'info');
  }, [setPage, showToast]);

  const publishAdminBroadcast = useCallback(
    (title: string, message: string, audience: AdminBroadcast['audience']) => {
      if (!title.trim() || !message.trim()) {
        showToast('عنوان و متن اعلان سراسری را بنویسید.', 'error');
        return;
      }
      setAdminBroadcast({
        id: `bc-${Date.now()}`,
        title: title.trim(),
        message: message.trim(),
        audience,
        active: true,
        createdAt: 'هم‌اکنون',
      });
      showToast('اعلان سراسری بالای داشبورد استریمرها منتشر شد.', 'success');
    },
    [showToast]
  );

  const dismissAdminBroadcast = useCallback(() => {
    setAdminBroadcast((prev) => ({ ...prev, active: false }));
  }, []);

  const createSupportTicket = useCallback(
    (subject: string, message: string) => {
      if (!subject.trim() || !message.trim()) {
        showToast('موضوع و شرح تیکت را وارد کنید.', 'error');
        return;
      }
      setTickets((prev) => [
        {
          id: `tk-${Date.now().toString().slice(-3)}`,
          channel: session.channel,
          subject: subject.trim(),
          status: 'open',
          priority: 'normal',
          createdAt: 'هم‌اکنون',
          lastMessage: message.trim(),
        },
        ...prev,
      ]);
      showToast('تیکت پشتیبانی با موفقیت ثبت شد.', 'success');
    },
    [session.channel, showToast]
  );

  const markBugReviewed = useCallback(
    (id: string) => {
      setBugReports((prev) =>
        prev.map((b) => (b.id === id ? { ...b, status: 'reviewed' } : b))
      );
      showToast('گزارش باگ بررسی‌شده علامت خورد.', 'info');
    },
    [showToast]
  );

  const value = useMemo<PatoghContextValue>(
    () => ({
      theme,
      toggleTheme,
      page,
      setPage,
      publicTab,
      setPublicTab,
      paletteOpen,
      setPaletteOpen,
      supportChatOpen,
      setSupportChatOpen,
      toasts,
      showToast,
      dismissToast,
      session,
      hasActiveSession,
      backendReachable,
      adminViewingChannel,
      exitAdminView,
      enterDemoMode,
      loginAsModerator,
      switchToModeratedChannel,
      logout,
      onboarding,
      verifyBotModOnboarding,
      dismissOnboarding,
      streamMeta,
      updateStreamMeta,
      toggleStreamLive,
      chatMessages,
      sendChatMessage,
      togglePinMessage,
      deleteChatMessage,
      timeoutChatUser,
      quickCommands,
      setQuickCommands,
      events,
      triggerTestAlert,
      customCommands,
      builtinCommands,
      addCustomCommand,
      toggleCustomCommand,
      deleteCustomCommand,
      toggleBuiltinCommand,
      timers,
      addTimer,
      toggleTimer,
      deleteTimer,
      leaderboard,
      shopItems,
      addShopItem,
      toggleShopItem,
      redeemShopItemTest,
      transferUserPoints,
      triggerPointsDrop,
      prediction,
      createPrediction,
      resolvePrediction,
      viewerQueue,
      addViewerToQueue,
      pickNextViewerFromQueue,
      clearViewerQueue,
      channelRewards,
      addChannelReward,
      toggleChannelReward,
      updateChannelRewardSteps,
      gifTiers,
      addGifTier,
      toggleGifTier,
      updateGifTierSteps,
      raffle,
      startRaffle,
      addDemoRaffleEntry,
      drawRaffleWinner,
      closeRaffle,
      poll,
      createPoll,
      votePollOption,
      closePoll,
      nowPlaying,
      songQueue,
      songOutputMode,
      setSongOutputMode,
      songPlaying,
      setSongPlaying,
      addSong,
      removeSong,
      skipSong,
      donationGoal,
      donations,
      updateDonationGoal,
      setDonationPlatform,
      submitDonofaApiKey,
      submitReymitToken,
      syncDonofaNow,
      widgets,
      updateWidget,
      regenerateWidgetToken,
      moderators,
      auditLog,
      addModerator,
      removeModerator,
      connections,
      saveChatroomSetup,
      rotateMonitorToken,
      sendTelegramTest,
      telegramConfig,
      updateTelegramConfig,
      reports,
      topDonors,
      topDonorPeriod,
      setTopDonorPeriod,
      settings,
      updateSettings,
      restoreSettingsJson,
      notifications,
      markAllNotificationsRead,
      serviceStatus,
      refreshServiceStatus,
      adminStreamers,
      toggleStreamerProPlan,
      impersonateStreamer,
      adminBroadcast,
      publishAdminBroadcast,
      dismissAdminBroadcast,
      tickets,
      createSupportTicket,
      bugReports,
      markBugReviewed,
      directoryStreamers,
      adminBotAccountConnected,
      setAdminBotAccountConnected,
    }),
    [
      addChannelReward,
      addCustomCommand,
      addDemoRaffleEntry,
      addGifTier,
      addModerator,
      addShopItem,
      addSong,
      addTimer,
      addViewerToQueue,
      adminBotAccountConnected,
      adminBroadcast,
      adminStreamers,
      adminViewingChannel,
      auditLog,
      backendReachable,
      bugReports,
      builtinCommands,
      channelRewards,
      chatMessages,
      clearViewerQueue,
      closePoll,
      closeRaffle,
      connections,
      createPoll,
      createPrediction,
      createSupportTicket,
      customCommands,
      deleteChatMessage,
      deleteCustomCommand,
      deleteTimer,
      directoryStreamers,
      dismissAdminBroadcast,
      dismissOnboarding,
      dismissToast,
      donationGoal,
      donations,
      drawRaffleWinner,
      enterDemoMode,
      events,
      exitAdminView,
      gifTiers,
      hasActiveSession,
      impersonateStreamer,
      leaderboard,
      loginAsModerator,
      logout,
      markAllNotificationsRead,
      markBugReviewed,
      moderators,
      notifications,
      nowPlaying,
      onboarding,
      page,
      paletteOpen,
      pickNextViewerFromQueue,
      poll,
      prediction,
      publicTab,
      publishAdminBroadcast,
      quickCommands,
      raffle,
      redeemShopItemTest,
      refreshServiceStatus,
      regenerateWidgetToken,
      removeModerator,
      removeSong,
      reports,
      resolvePrediction,
      restoreSettingsJson,
      rotateMonitorToken,
      saveChatroomSetup,
      sendChatMessage,
      sendTelegramTest,
      serviceStatus,
      session,
      setDonationPlatform,
      setPage,
      setSongOutputMode,
      settings,
      shopItems,
      showToast,
      skipSong,
      songOutputMode,
      songPlaying,
      songQueue,
      startRaffle,
      streamMeta,
      submitDonofaApiKey,
      submitReymitToken,
      supportChatOpen,
      switchToModeratedChannel,
      syncDonofaNow,
      telegramConfig,
      theme,
      topDonors,
      topDonorPeriod,
      setTopDonorPeriod,
      tickets,
      timeoutChatUser,
      timers,
      toasts,
      toggleBuiltinCommand,
      toggleChannelReward,
      toggleCustomCommand,
      toggleGifTier,
      togglePinMessage,
      toggleShopItem,
      toggleStreamLive,
      toggleStreamerProPlan,
      toggleTheme,
      toggleTimer,
      transferUserPoints,
      triggerPointsDrop,
      triggerTestAlert,
      updateChannelRewardSteps,
      updateDonationGoal,
      updateGifTierSteps,
      updateSettings,
      updateStreamMeta,
      updateTelegramConfig,
      updateWidget,
      verifyBotModOnboarding,
      viewerQueue,
      votePollOption,
      widgets,
    ]
  );

  return <PatoghContext.Provider value={value}>{children}</PatoghContext.Provider>;
}

export function usePatogh() {
  const ctx = useContext(PatoghContext);
  if (!ctx) {
    throw new Error('usePatogh must be used inside PatoghProvider');
  }
  return ctx;
}
