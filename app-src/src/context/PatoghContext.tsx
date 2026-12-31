import { publicResourceRoute, publicTabFor, publicTabUrl } from '../utils/publicResourceRoutes';
import {miniRoute,miniSession,signedLaunch} from '../api/miniSession';
import { discoverRoom, saveRoom } from '../api/chatroom';
import { useStudioCommands } from './useStudioCommands';
import { spaStepsToServer, serverStepsToSpa } from '../api/rewardSteps';
import { normalizeKickRewardColor } from '../utils/kickRewardColor';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { miniAppApi } from '../api/miniapp';
import { bindWebChannel, channelPost, patoghApi, requestApi } from '../api/client';
import { reconnectDelayMs } from '../lib/reconnect';
import { applyChatDelta, reconcileChat, type ChatDelta } from '../lib/chatSync';
import { mapChat, mapCommands, mapTimers, mapDonations, mapLeaderboard, mapEvents, mapModerators, mapReports, withLiveCounters, mapWidgets, EMPTY_REPORTS, faTime } from '../api/real';
import {
  adminApi,
  adminAuthApi, getAdminToken, setAdminToken,
  type AdminAuthStatusResponse,
  type AdminOverviewPayload,
} from '../api/admin';
import {
  DEMO_ADMIN_BROADCAST,
  DEMO_AUDIT_LOG,
  DEMO_CHANNEL_POINTS,
  DEMO_CHAT_MESSAGES,
  DEMO_CONNECTIONS,
  DEMO_DONATIONS,
  DEMO_DONATION_GOAL,
  DEMO_EVENTS,
  DEMO_GIF_DONATIONS,
  DEMO_LEADERBOARD,
  DEMO_MODERATORS,
  DEMO_NOTIFICATIONS,
  DEMO_OBS_DOCK_CONFIG,
  DEMO_ONBOARDING,
  DEMO_POLL,
  DEMO_PREDICTION,
  DEMO_RAFFLE,
  DEMO_REPORTS,
  DEMO_SESSION,
  DEMO_SETTINGS,
  DEMO_SHOP_ITEMS,
  DEMO_SONGS,
  DEMO_STREAM_META,
  DEMO_TELEGRAM,
  DEMO_VIEWER_QUEUE,
  DEMO_WIDGETS,
} from '../data/demoData';
import type {
  ActionStep,
  AdminBroadcast,
  AdminStreamerRecord,
  AdminSystemLog,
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
  GifRuleCriteria,
  LeaderboardUser,
  ModeratorItem,
  ObsDockConfig,
  OnboardingState,
  PollState,
  PredictionState,
  PublicTab,
  RaffleState,
  RaffleWinnerRecord,
  ReportsData,
  ServiceStatusPayload,
  ShopItem,
  SocialAccountStat,
  SocialLinks,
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
  parseDurationToSeconds,
  toPersianDigits,
} from '../utils/formatters';

export interface ToastItem {
  id: string;
  title: string;
  kind: 'success' | 'info' | 'error';
}

const telegramDefaults: TelegramConfig = {
  connected: false, handle: '', notifyStreamStart: false, notifyStreamOffline: true,
  notifyDonations: false, notifyWeeklyReport: false, notifyBugReports: true, allowBotQuickCommands: true, minDonationAlert: 20000,
};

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
  loadingSession: boolean;
  sessionUnavailable: boolean;
  reportsUnavailable: boolean;
  boardUnavailable: boolean;
  hasActiveSession: boolean;
  backendReachable: boolean;
  adminViewingChannel: string | null;
  exitAdminView: () => void;
  enterDemoMode: (targetPage?: AppPage) => void;
  switchToModeratedChannel: (channel: string) => void;
  logout: () => void;

  onboarding: OnboardingState;
  verifyBotModOnboarding: (mode?:'check'|'test'|'status') => Promise<string>;
  dismissOnboarding: () => void;

  streamMeta: StreamMeta;
  peakViewers: number;
  applyMiniAppStatus: (data: any) => void;
  refreshControlRoom: () => Promise<void>;
  updateStreamMeta: (title: string, category: string) => Promise<boolean>;
  toggleStreamLive: () => void;
  chatMessages: ChatMessage[];
  sendChatMessage: (text: string, replyTo?: ChatMessage['replyTo']) => Promise<boolean>;
  togglePinMessage: (id: string) => void;
  deleteChatMessage: (id: string) => void;
  timeoutChatUser: (username: string, minutes: number) => void;
  quickCommands: string[];
  setQuickCommands: React.Dispatch<React.SetStateAction<string[]>>;
  events: StreamEvent[];
  triggerTestAlert: (label?: string) => void;

  customCommands: CustomCommand[];
  builtinCommands: BuiltinCommand[];
  addCustomCommand: (
    trigger: string,
    response: string,
    role: CustomCommand['role'],
    cooldownSec: number,
    minMessages?: number
  ) => Promise<boolean>;
  updateCustomCommand: (id: string, patch: Partial<Omit<CustomCommand, 'id' | 'usageCount'>>) => Promise<boolean>;
  toggleCustomCommand: (id: string) => Promise<void>;
  deleteCustomCommand: (id: string) => Promise<void>;
  toggleBuiltinCommand: (id: string) => Promise<void>;
  updateBuiltinCommand: (
    id: string,
    patch: Partial<
      Pick<BuiltinCommand, 'role' | 'trigger' | 'description' | 'sampleReply' | 'enabled' | 'cooldownSec' | 'minMessages'>
    >
  ) => Promise<boolean>;

  timers: ChatTimer[];
  addTimer: (timer: Omit<ChatTimer, 'id'>) => Promise<boolean>;
  updateTimer: (id: string, patch: Partial<Omit<ChatTimer, 'id'>>) => Promise<boolean>;
  toggleTimer: (id: string) => Promise<void>;
  deleteTimer: (id: string) => Promise<void>;

  leaderboard: LeaderboardUser[];
  shopItems: ShopItem[];
  addShopItem: (
    item: Omit<ShopItem, 'id' | 'redemptions' | 'category' | 'iconKey' | 'stock' | 'maxPerUser'> &
      Partial<Pick<ShopItem, 'category' | 'iconKey' | 'stock' | 'maxPerUser'>>
  ) => Promise<boolean>;
  updateShopItem: (id: string, patch: Partial<Omit<ShopItem, 'id'>>) => Promise<boolean>;
  deleteShopItem: (id: string) => void;
  toggleShopItem: (id: string) => void;
  redeemShopItemTest: (id: string) => void;
  gameAction:(path:string,body:object)=>Promise<void>;
  gamesReady:boolean;
  gameError:string;
  queueOpen:boolean;
  transferUserPoints: (fromUser: string, toUser: string, amount: number) => void;
  triggerPointsDrop: (amount: number) => void;

  prediction: PredictionState;
  createPrediction: (title: string, optionA: string, optionB: string) => void;
  resolvePrediction: (winnerOptionId: string) => void;

  viewerQueue: ViewerQueueItem[];
  addViewerToQueue: (username: string, note: string) => void;
  pickNextViewerFromQueue: () => void;
  clearViewerQueue: () => void;

  rewardError: string;
  rewardLoading: boolean;
  retryRewards: () => void;
  channelRewards: ChannelPointReward[];
  addChannelReward: (reward: Omit<ChannelPointReward, 'id'>) => Promise<string>;
  updateChannelReward: (id: string, patch: Partial<Omit<ChannelPointReward, 'id'>>) => Promise<boolean>;
  deleteChannelReward: (id: string) => void;
  migrateChannelReward: (id: string, force?: boolean) => Promise<string>;
  toggleChannelReward: (id: string) => void;
  updateChannelRewardSteps: (id: string, steps: ActionStep[], options?: {trigger: 'arrival' | 'accept'; gap_ms: number}) => Promise<boolean>;

  gifTiers: GifDonationTier[];
  addGifTier: (title: string, minAmount: number, maxAmount?: number | null, criteria?:GifRuleCriteria, steps?:ActionStep[]) => Promise<boolean>;
  updateGifTier: (id: string, patch: Partial<Omit<GifDonationTier, 'id'>>) => Promise<boolean>;
  deleteGifTier: (id: string) => void;
  toggleGifTier: (id: string) => void;
  updateGifTierSteps: (id: string, steps: ActionStep[]) => void;
  commitGifTierSteps: (id:string, steps:ActionStep[])=>Promise<boolean>;

  raffle: RaffleState;
  startRaffle: (prize: string, keyword: string) => void;
  updateRaffleConfig: (patch: Partial<Pick<RaffleState, 'prize' | 'keyword' | 'excludePreviousWinners' | 'winnerCount' | 'weightingMode' | 'spinDurationSec'>>) => void;
  addDemoRaffleEntry: (username: string) => void;
  drawRaffleWinner: (chosenWinner?: string | string[]) => Promise<string | undefined>;
  closeRaffle: () => void;
  regenerateRaffleToken: () => void;
  clearRaffleHistory: () => void;

  poll: PollState;
  createPoll: (question: string, options: string[]) => Promise<boolean>;
  votePollOption: (optionId: string) => void;
  closePoll: () => void;

  nowPlaying: SongItem | null;
  songQueue: SongItem[];
  songOutputMode: 'obs' | 'web';
  setSongOutputMode: (mode: 'obs' | 'web') => void;
  songPlaying: boolean;
  setSongPlaying: React.Dispatch<React.SetStateAction<boolean>>;
  songElapsedSec: number;
  nowPlayingDurationSec: number;
  seekSong: (sec: number) => void;
  addSong: (title: string, artist: string, requestedBy?: string, url?: string) => void;
  playSongNow: (id: string) => void;
  moveSongInQueue: (id: string, direction: 'up' | 'down') => void;
  stopPlayback: () => void;
  removeSong: (id: string) => void;
  skipSong: () => void;

  donationGoal: DonationGoal;
  donations: DonationRecord[];
  updateDonationGoal: (title: string, targetAmount: number) => Promise<void>;
  setDonationPlatform: (platform: DonationPlatform) => void;
  submitDonofaApiKey: (apiKey: string) => Promise<boolean>;
  submitReymitToken: (token: string) => Promise<boolean>;
  syncDonofaNow: () => Promise<void>;
  resetCurrentStreamDonations: () => void;
  addDemoDonation: (donorName: string, amount: number, message: string, platform?: 'donofa' | 'reymit') => void;

  widgets: WidgetItem[];
  updateWidget: (id: string, patch: Partial<WidgetItem>) => void;
  regenerateWidgetToken: (id: string) => void;

  moderators: ModeratorItem[];
  auditLog: AuditLogEntry[];
  addModerator: (username: string, canEditCommands: boolean, canManageRaffle: boolean, permissions?:Record<string,boolean>, existingId?:string) => Promise<boolean>;
  removeModerator: (id: string) => Promise<void>;

  connections: ConnectionStatus;
  obsDockConfig: ObsDockConfig;
  updateObsDockConfig: (patch: Partial<ObsDockConfig>) => void;
  saveChatroomSetup: (chatroomId: string) => Promise<void>;
  rotateMonitorToken: () => void;
  sendTelegramTest: () => Promise<void>;
  telegramConfig: TelegramConfig;
  updateTelegramConfig: (patch: Partial<TelegramConfig>) => Promise<boolean>;
  confirmTelegramLink: (connected?: boolean) => void;

  reports: ReportsData;
  topDonors: Array<{ name: string; total: number; count: number }>;
  donorState: 'loading'|'error'|'ready';
  topDonorPeriod: 'today' | 'week' | 'month' | 'all';
  setTopDonorPeriod: (p: 'today' | 'week' | 'month' | 'all') => void;
  settings: BotSettings;
  updateSettings: (next: BotSettings) => Promise<boolean>;
  restoreSettingsJson: (rawJson: string) => Promise<boolean>;
  socialStats: SocialAccountStat[];
  refreshSocialStats: () => void;

  notifications: AppNotification[];
  markAllNotificationsRead: () => Promise<void>;

  serviceStatus: ServiceStatusPayload;
  refreshServiceStatus: () => Promise<void>;

  // Admin & Support & Seasonal Yalda
  adminSessionToken: string | null;
  adminAuthenticated: boolean;
  adminAuthStatus: AdminAuthStatusResponse | null;
  adminAuthError: string | null;
  adminAuthBusy: boolean;
  refreshAdminAuthStatus: () => Promise<void>;
  verifyAdminKey: (key: string, totpCode?: string) => Promise<boolean>;
  claimAdminKey: (key: string) => Promise<boolean>;
  logoutAdmin: () => Promise<void>;
  yaldaEnabled: boolean;
  toggleYaldaTheme: () => Promise<void>;
  adminOverview: AdminOverviewPayload;
  adminDataSource: 'live' | 'fallback';
  adminError: string | null;
  adminLoading: boolean;
  refreshAdminData: () => Promise<void>;
  adminLogin: (key: string) => Promise<boolean>;
  adminStreamers: AdminStreamerRecord[];
  toggleStreamerProPlan: (id: string) => Promise<void>;
  impersonateStreamer: (channel: string) => Promise<void>;
  adminBroadcast: AdminBroadcast;
  publishAdminBroadcast: (title: string, message: string, audience: AdminBroadcast['audience']) => Promise<void>;
  deactivateAdminBroadcast: () => Promise<void>;
  dismissAdminBroadcast: () => void;
  tickets: SupportTicket[];
  replyToTicket: (id: string, replyText: string, status?: SupportTicket['status']) => Promise<boolean>;
  bugReports: BugReportItem[];
  markBugReviewed: (id: string) => Promise<void>;
  directoryStreamers: DirectoryStreamer[];
  addDirectoryStreamer: (payload: Omit<DirectoryStreamer, 'id' | 'updatedAt'>) => Promise<void>;
  removeDirectoryStreamer: (id: string) => Promise<void>;
  adminLogs: AdminSystemLog[];
  adminBotAccountConnected: boolean;
  setAdminBotAccountConnected: React.Dispatch<React.SetStateAction<boolean>>;
  toggleAdminBotAccount: () => Promise<void>;
}

const PatoghContext = createContext<PatoghContextValue | null>(null);

const VALID_PAGES: AppPage[] = [
  'landing',
  'login',
  'public',
  'cockpit',
  'dashboard',
  'obs',
  'commands',
  'timers',
  'automations',
  'assistant',
  'raids',
  'points',
  'channel-points',
  'gif-donations',
  'raffle',
  'songs',
  'donations',
  'widgets',
  'moderators',
  'dock',
  'connections',
  'reports',
  'telegram',
  'settings',
  'billing',
  'support',
  'miniapp',
  'obs-monitor',
  'raffle-overlay',
  'not-found',
];

function gifFromServer(r: any): GifDonationTier {
  return { id: String(r.id), title: r.title || `قانون ${r.min_amount}`, minAmount: r.min_amount,
    maxAmount: r.max_amount, criteria:r.criteria, enabled: r.enabled, steps: serverStepsToSpa(r.config) };
}

function shopFromServer(r: any): ShopItem {
  return { id: String(r.id), title: r.name, description: r.description || '', cost: r.cost_points,
    stock: r.stock, enabled: r.enabled, category: r.category || 'تعامل چت', iconKey: r.iconKey || 'gift',
    maxPerUser: r.maxPerUser ?? 0, cooldownMinutes: 0, redemptions: 0 };
}

function settingsFromServer(data: any): BotSettings {
  const srv = data.settings;
  const socials = { instagram: '', x: '', telegram: '', youtube: '', discord: '', twitch: '' };
  for (const key of Object.keys(socials)) socials[key] = srv.social?.[key]?.[0]?.handle || '';
  return {
    botEnabled: srv.bot_enabled !== false, welcomeEnabled: srv.features?.greeting !== false,
    donationThanksEnabled: srv.features?.donofa_thanks !== false,
    welcomeMessage: srv.greeting || '', donationThanksTemplate: data.donation_thanks_text || '',
    presenceCoins: srv.presence_coins === 10 ? 10 : 5,
    presenceIntervalMin: srv.presence_interval_min === 10 ? 10 : 5,
    dailyBonusPoints: srv.daily_bonus ?? 0, socials,
  };
}

function mapBuiltins(items:any[]): BuiltinCommand[] {
  return items.map((b: any) => ({
          role: b.required_role, id: b.key, trigger: (b.prefix || '!') + b.name, description: b.description || '', enabled: b.enabled,
          example: b.example || '', group: b.key.startsWith('social_') ? 'social' : /سکه|وفاداری/.test(b.category) ? 'points'
            : /نرخ|بازار/.test(b.category) ? 'market' : /سرگرمی|بازی/.test(b.category) ? 'fun' : 'stream',
          cooldownSec: b.cooldown_sec,
          sampleReply: (b.aliases || []).map((a: string) => (b.prefix || '!') + a).join(' · '),
        }));
}

function mapNotifications(data: any): AppNotification[] | undefined {
  const items = data?.items || data?.notifications || data;
  if (!Array.isArray(items)) return;
  return items.map(n => ({
    id: String(n.id), title: n.title || '', body: n.body || n.message || '',
    timestamp: faTime(n.created_at), read: !!n.is_read, kind: n.kind || 'info',
  }));
}

export function getInitialPage(): AppPage {
  if (typeof window === 'undefined') return 'landing';
  const cleanPath = window.location.pathname.replace(/\/+$/, '') || '/';
  if (cleanPath === '/obs-monitor' || cleanPath === '/monitor.html') return 'obs-monitor';
  if (cleanPath === '/raffle-overlay') return 'raffle-overlay';
  if (miniRoute()) return 'miniapp';
  if (cleanPath === '/miniapp' || cleanPath === '/tg' || cleanPath === '/cockpit-tg.html') return 'miniapp';
  if (document.documentElement.dataset.management === 'true') {
    return 'admin';
  }
  if (publicResourceRoute(cleanPath)) return 'public';
  if (cleanPath !== '/' && cleanPath !== '/index.html' && cleanPath !== '/app') {
    return 'not-found';
  }
  const rawHash = window.location.hash.replace(/^#\/?/, '').split('?')[0];
  if (!rawHash) {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') return 'cockpit';
    return 'landing';
  }
  if (VALID_PAGES.includes(rawHash as AppPage)) return rawHash as AppPage;
  return 'not-found';
}


export function PatoghProvider({ children }: { children: React.ReactNode }) {
  const [theme, setTheme] = useState<ThemeMode>(() => {
    if (typeof window === 'undefined') return 'dark';
    const saved = window.localStorage.getItem('patogh_theme');
    return saved === 'light' ? 'light' : 'dark';
  });

  const [webChannel, setWebChannel] = useState<{ id: number; slug: string; owner: boolean } | null>(null);
  const [page, setPageState] = useState<AppPage>(getInitialPage);
  const [publicTab, setPublicTab] = useState<PublicTab>(() => {
    return typeof location === 'undefined' ? 'pricing' : publicTabFor(location.pathname, location.hash);
  });
  useEffect(() => {
    if (page !== 'public') return;
    history.replaceState(null, '', publicTabUrl(publicTab, location.pathname, location.search));
    window.scrollTo(0,0);
  }, [page,publicTab]);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [supportChatOpen, setSupportChatOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const [session, setSession] = useState<UserSession>(DEMO_SESSION);
  useEffect(()=>{
    const update = (e:CustomEvent) => setSession(s=>s.channel===e.detail.slug ? {...s,avatarUrl:e.detail.avatar_url} : s);
    window.addEventListener('patogh:avatar',update);
    return ()=>window.removeEventListener('patogh:avatar',update);
  },[]);
  const activeRevision = useRef(0);
  const [revision, reloadChannel] = useState(0);
  const [reportsUnavailable, setReportsUnavailable] = useState(false);
  const [boardUnavailable, setBoardUnavailable] = useState(false);
  const [sessionUnavailable, setSessionUnavailable] = useState(false);
  const [loadingSession, setLoadingSession] = useState(true);
  const [hasActiveSession, setHasActiveSession] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.localStorage.getItem('patogh_demo_session') === '1';
  });
  const [backendReachable, setBackendReachable] = useState(false);
  const [adminViewingChannel, setAdminViewingChannel] = useState<string | null>(null);

  const [onboarding, setOnboarding] = useState<OnboardingState>(DEMO_ONBOARDING);
  const [streamMeta, setStreamMeta] = useState<StreamMeta>(DEMO_STREAM_META);
  const [peakViewers, setPeakViewers] = useState<number>(DEMO_STREAM_META.viewers);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>(DEMO_CHAT_MESSAGES);
  const [quickCommands, setQuickCommands] = useState<string[]>(['!دلار', '!تایم', 'شرکت', '!رای', '!دیسکورد']);
  const [events, setEvents] = useState<StreamEvent[]>(DEMO_EVENTS);


  const [leaderboard, setLeaderboard] = useState<LeaderboardUser[]>(DEMO_LEADERBOARD);
  const [shopItems, setShopItems] = useState<ShopItem[]>(DEMO_SHOP_ITEMS);
  const [socialApiStats, setSocialApiStats] = useState<any[]>([]);
  const [prediction, setPrediction] = useState<PredictionState>(DEMO_PREDICTION);
  const [viewerQueue, setViewerQueue] = useState<ViewerQueueItem[]>(DEMO_VIEWER_QUEUE);

  const [rewardError, setRewardError] = useState('');
  const [rewardLoadedScope, setRewardLoadedScope] = useState('');
  const [rewardAttempt, setRewardAttempt] = useState(0);
  const rewardScope = `${revision}:${session.channel}`;
  const rewardLoading = !session.isDemo && rewardLoadedScope !== rewardScope;
  const retryRewards = useCallback(() => {
    setRewardLoadedScope('');
    setRewardAttempt(n=>n+1);
  }, []);

  const [channelRewards, setChannelRewards] = useState<ChannelPointReward[]>(DEMO_CHANNEL_POINTS);
  const [gifTiers, setGifTiers] = useState<GifDonationTier[]>(DEMO_GIF_DONATIONS);

  const [raffle, setRaffle] = useState<RaffleState>(DEMO_RAFFLE);
  const [poll, setPoll] = useState<PollState>(DEMO_POLL);

  const [nowPlaying, setNowPlaying] = useState<SongItem | null>(DEMO_SONGS.nowPlaying);
  const [songQueue, setSongQueue] = useState<SongItem[]>(DEMO_SONGS.queue);
  const [songOutputMode, setSongOutputModeState] = useState<'obs' | 'web'>('obs');
  const [songPlaying, setSongPlaying] = useState(true);
  const [songElapsedSec, setSongElapsedSec] = useState(42);

  const [donationGoal, setDonationGoal] = useState<DonationGoal>(DEMO_DONATION_GOAL);
  const [donations, setDonations] = useState<DonationRecord[]>(DEMO_DONATIONS);
  const [widgets, setWidgets] = useState<WidgetItem[]>(DEMO_WIDGETS);

  const [moderators, setModerators] = useState<ModeratorItem[]>(DEMO_MODERATORS);
  const [auditLog, setAuditLog] = useState<AuditLogEntry[]>(DEMO_AUDIT_LOG);
  const [connections, setConnections] = useState<ConnectionStatus>(DEMO_CONNECTIONS);
  const [telegramConfig, setTelegramConfig] = useState<TelegramConfig>(DEMO_TELEGRAM);
  const [reports, setReports] = useState<ReportsData>(DEMO_REPORTS);
  const liveCounters = useRef<Parameters<typeof withLiveCounters>[1]>({});
  const [topDonors, setTopDonors] = useState<Array<{ name: string; total: number; count: number }>>([]);
  const [topDonorPeriod, setTopDonorPeriodState] = useState<'today' | 'week' | 'month' | 'all'>('month');
  const [settings, setSettings] = useState<BotSettings>(DEMO_SETTINGS);
  const [notifications, setNotifications] = useState<AppNotification[]>(DEMO_NOTIFICATIONS);
  const [serviceStatus, setServiceStatus] = useState<ServiceStatusPayload>({overall:'offline',checkedAt:'—',services:[],source:'demo'});

  const [adminSessionToken, setAdminSessionToken] = useState<string | null>(null);
  useEffect(() => {
    if (page !== 'admin') return;
    const saved = getAdminToken();
    if (!saved) return;
    let active = true;
    void adminAuthApi.checkSession(saved).then(result => {
      if (!active || getAdminToken() !== saved) return;
      if (result.ok && result.data?.ok) setAdminSessionToken(saved);
      else if ([401,403].includes(result.status)) setAdminToken('');
    });
    return () => { active = false };
  }, [page]);
  const [adminAuthStatus, setAdminAuthStatus] = useState<AdminAuthStatusResponse | null>(null);
  const [adminAuthError, setAdminAuthError] = useState<string | null>(null);
  const [adminAuthBusy, setAdminAuthBusy] = useState(false);
  const [yaldaEnabled, setYaldaEnabled] = useState(false);
  useEffect(()=>{
    if (!yaldaEnabled) return;
    const timer=setInterval(async()=>{
      const status=await adminAuthApi.getYaldaStatus();
      if (status.ok && status.data && !status.data.enabled) setYaldaEnabled(false);
    },60000);
    return ()=>clearInterval(timer);
  },[yaldaEnabled]);

  const [adminStreamers, setAdminStreamers] = useState<AdminStreamerRecord[]>([]);
  const [adminBroadcast, setAdminBroadcast] = useState<AdminBroadcast>(DEMO_ADMIN_BROADCAST);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [bugReports, setBugReports] = useState<BugReportItem[]>([]);
  const [directoryStreamers, setDirectoryStreamers] = useState<DirectoryStreamer[]>([]);
  const [adminBotAccountConnected, setAdminBotAccountConnected] = useState(false);
  const [adminLogs, setAdminLogs] = useState<AdminSystemLog[]>([]);
  const [adminDataSource, setAdminDataSource] = useState<'live' | 'fallback'>('fallback');
  const [adminOverviewApi, setAdminOverviewApi] = useState<AdminOverviewPayload | null>(null);
  const [adminError, setAdminError] = useState<string | null>(null);
  const [adminLoading, setAdminLoading] = useState(false);
  const [obsDockConfig, setObsDockConfig] = useState<ObsDockConfig>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = window.localStorage.getItem('patogh_obs_dock_config');
        if (saved) return { ...DEMO_OBS_DOCK_CONFIG, ...JSON.parse(saved) };
      } catch {
        // ignore invalid json
      }
    }
    return DEMO_OBS_DOCK_CONFIG;
  });

  const showToast = useCallback((title: string, kind: ToastItem['kind'] = 'info') => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, title, kind }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  const realCall = useCallback((fn: () => Promise<{ ok: boolean; data?: any; error?: string; status?: number; code?: string }>, onOk?: (data: any) => void, onFail?: (error?: string, code?: string) => void, opts?: { retry?: boolean }) => {
    if (session.isDemo) return; // demo mode is local-only by design
    if (!hasActiveSession) {
      // Was a silent return: the UI kept the optimistic change, showed no
      // error, and the save simply never happened («اعمال نمیشه»).
      showToast('ذخیره انجام نشد: نشست فعال نیست؛ صفحه را تازه‌سازی کنید و دوباره وارد شوید.', 'error');
      if (onFail) onFail('no-session');
      return;
    }
    const attempt = (triesLeft: number): void => {
      if (activeRevision.current!==revision) return;
      void fn().then((res) => {
        if (activeRevision.current!==revision) return;
        if (res.ok) { if (onOk) onOk(res.data); }
        else if (opts?.retry && res.status === 0 && triesLeft > 0) {
          // Network died mid-save (e.g. server restart): idempotent saves
          // retry instead of rolling back a change the user just made.
          window.setTimeout(() => attempt(triesLeft - 1), 3000);
        } else {
          showToast(res.error ? `ذخیره انجام نشد: ${res.error}` : 'ذخیره روی سرور انجام نشد؛ صفحه را تازه‌سازی کنید.', 'error');
          if (onFail) onFail(res.error, res.code);
        }
      }).catch(() => {
        if (opts?.retry && triesLeft > 0) {
          window.setTimeout(() => attempt(triesLeft - 1), 3000);
          return;
        }
        showToast('ذخیره روی سرور انجام نشد.', 'error');
        if (onFail) onFail(undefined);
      });
    };
    attempt(opts?.retry ? 2 : 0);
  }, [revision, hasActiveSession, session.isDemo, showToast]);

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

  const {
    customCommands, setCustomCommands, builtinCommands, setBuiltinCommands, timers, setTimers,
    addCustomCommand,
    updateCustomCommand,
    toggleCustomCommand,
    deleteCustomCommand,
    toggleBuiltinCommand,
    updateBuiltinCommand,
    addTimer,
    updateTimer,
    toggleTimer,
    deleteTimer,
  } = useStudioCommands(session, showToast, appendAudit);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    document.documentElement.dataset.palette = 'studio';
    window.localStorage.removeItem('patogh_palette');
    window.localStorage.setItem('patogh_theme', theme);
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const setPage = useCallback((p: AppPage) => {
    if (miniRoute()) return;
    if (p === 'miniapp') {
      if (session.isDemo) {
        window.location.assign('/app/#/miniapp?preview=1');
        return;
      }
      // A browser session has no Telegram launch signature. The Telegram
      // page offers the bot's deep link for the signed, native entry.
      p = 'telegram';
    }
    if (document.documentElement.dataset.management === 'true' && p !== 'admin') {
      window.location.assign(p === 'landing' ? '/' : '/app/#/' + p);
      return;
    }
    setPageState(p);
    if (typeof window !== 'undefined') {
      // One canonical ordinary dashboard path. Legacy root hashes still
      // parse in getInitialPage; existing OBS/Telegram routes stay isolated.
      if (p === 'obs-monitor' || p === 'raffle-overlay') {
        window.location.assign('/' + p);
        return;
      }
      const next = p === 'landing' ? '/' : p === 'public' ? '/#/public' : '/app/#/' + p;
      const current = location.pathname + location.search + location.hash;
      if (current !== next) window.history.pushState(null, '', next);
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [session.isDemo]);

  useEffect(() => {
    const onRouteChange = () => {
      if((getInitialPage()==='miniapp')!==(page==='miniapp')){location.reload();return}
      const next = getInitialPage();
      if (next === 'public') setPublicTab(publicTabFor(location.pathname, location.hash));
      setPageState(next);
    };
    window.addEventListener('hashchange', onRouteChange);
    window.addEventListener('popstate', onRouteChange);
    return () => {
      window.removeEventListener('hashchange', onRouteChange);
      window.removeEventListener('popstate', onRouteChange);
    };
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
            : [],
      });
    } else {
      setServiceStatus({overall:'offline',checkedAt:'—',services:[],source:'demo'});
    }
  }, []);

  const [donorState,setDonorState] = useState<'loading'|'error'|'ready'>('loading');
  const setTopDonorPeriod = useCallback((period: 'today' | 'week' | 'month' | 'all') => {
    setTopDonorPeriodState(period);
  }, []);
  useEffect(() => {
    if (page==="miniapp" || session.isDemo || !session.authenticated) return;
    let cancelled = false;
    setDonorState('loading');
    patoghApi.getTopDonors(topDonorPeriod, 10).then((res) => {
      if(!cancelled) setDonorState(Array.isArray(res.data?.items)?'ready':'error');
      if (!cancelled && Array.isArray(res.data?.items)) {
        setTopDonors(res.data.items.map((d: any) => ({ name: d.donor, total: d.total, count: d.count })));
      }
    });
    return () => { cancelled = true; };
  }, [topDonorPeriod, session.channel, session.isDemo, session.authenticated, donations[0]?.id, donations[0]?.platform]);

  useEffect(() => {
    let cancelled = false;
    let hasAnnouncement = false;
    function resetPreview() {
      if (!hasAnnouncement) setAdminBroadcast(prev => ({ ...prev, active: false }));
      setRaffle({ ...DEMO_RAFFLE, active: false, entries: [], prize: '', winnerHistory: [], obsOverlayToken: '', excludePreviousWinners: false });
      setPoll({ active: false, question: '', options: [], command: '!رای' });
      setPrediction({ id: '', title: '', status: 'resolved', winnerOptionId: null, options: [] });
      setSettings(prev => ({ ...prev, socials: { instagram: '', x: '', telegram: '', youtube: '', discord: '', twitch: '' },
        welcomeMessage: '', donationThanksTemplate: '', presenceCoins: 5, presenceIntervalMin: 5, dailyBonusPoints: 0 }));
      setCustomCommands([]); setTimers([]); setBuiltinCommands([]); setModerators([]); setWidgets([]);
      setViewerQueue([]); setPeakViewers(0); setLeaderboard([]); setTopDonors([]); setReports(EMPTY_REPORTS);
      setNowPlaying(null); setSongQueue([]); setSongPlaying(false); setNotifications([]); setAuditLog([]);
      setChannelRewards([]); setGifTiers([]); setShopItems([]); setTickets([]); setBugReports([]);
      setOnboarding(prev => ({ ...prev, donationConnected: false, modVerified: false }));
      setConnections({ kickConnected: false, botIsMod: false, chatroomId: '', telegramConnected: false,
        telegramHandle: '', donofaConnected: false, reymitConnected: false, obsDisplayToken: '', obsMonitorToken: '' });
      setDonationGoal({ title: 'هدف دونیت', currentAmount: 0, targetAmount: 0, lastSyncedAt: '',
        hasApiKeyConfigured: false, hasReymitTokenConfigured: false, platform: 'donofa', donofaStatus: 'pending' });
    }
    async function bootstrap() {
      setSessionUnavailable(false);
      // A private OBS dock already authenticates with its monitor token.
      // Never bootstrap a browser cookie's unrelated channel, notifications,
      // chat socket, rewards, or 19 dashboard APIs in this standalone view.
      if (page==='obs-monitor' && new URLSearchParams(location.search).get('token')) {
        setHasActiveSession(false);
        return;
      }
      if (page==='miniapp') {
        setHasActiveSession(false);
        const init=signedLaunch();
        Object.assign(miniSession, {init,channel:0,links:[],grants:{},error:''});
        window.Telegram?.WebApp?.ready?.();
        if(!init)return;
        let result=await miniAppApi.getBootstrap(init);
        if(cancelled)return;
        let requested=0;
        try{
          requested=Number(sessionStorage.getItem('patogh-mini-next'));
          sessionStorage.removeItem('patogh-mini-next');
        }catch{/* open the server-selected channel when storage is disabled */}
        if(requested && result.data?.channels?.some((c:any)=>c.channel_id===requested)){
          miniSession.channel=requested;
          result=await miniAppApi.getBootstrap(init);
          if(cancelled)return;
        }
        const cock=result.data;
        if(!result.ok || !cock?.status || !cock.channel?.slug || !cock.channel.id || !['owner','moderator'].includes(cock.role)){
          miniSession.error=result.error || 'دریافت اتاق کنترل تأیید نشد.';
          return;
        }
        miniSession.channel=cock.channel.id;
        miniSession.links=cock.channels;
        miniSession.grants=cock.permissions || {};
        resetPreview();
        applyMiniAppStatus(cock);
        setBackendReachable(true); setHasActiveSession(true);
        setSettings(prev => ({ ...prev, ...cock.quick_settings }));
        setTelegramConfig({ ...telegramDefaults, ...cock.telegram_preferences, connected: !!cock.permissions?.is_owner });
        if (!cock.chat) setChatMessages([]);
        setEvents(mapEvents(cock.events || []));
        setDonations(mapDonations(cock.donations || [], cock.status?.started_at || null));
        if (cock.goal) setDonationGoal((prev) => ({ ...prev, title: cock.goal.title || prev.title,
          currentAmount: cock.goal.current ?? cock.goal.current_amount ?? 0,
          targetAmount: cock.goal.target ?? cock.goal.target_amount ?? prev.targetAmount }));
        setStreamMeta((prev) => ({ ...prev, isLive: !!cock.status?.is_live,
          viewers: cock.status?.viewers ?? cock.counters?.viewers ?? 0,
          title: cock.status?.title || '', category: cock.status?.category_name || '' }));
        const slug=cock.channel.slug;
        setSession({authenticated:true,isDemo:false,role:cock.role==='moderator'?'moderator':'streamer',
          channel:slug,displayName:slug,avatarInitials:slug.slice(0,2),plan:'free'} as UserSession);
        return;
      }
      void Promise.all([
        patoghApi.getStatus(),
        adminAuthApi.getYaldaStatus(),
        adminApi.getAnnouncement(),
      ]).then(([statusRes, yaldaRes, announcementRes]) => {
      if (cancelled) return;
      if (yaldaRes.ok && yaldaRes.data) {
        setYaldaEnabled(Boolean(yaldaRes.data.enabled));
      }
      // Site header announcement comes from the server (admin-editable);
      // demo seed is only a fallback when the backend is unreachable.
      if (announcementRes.ok && announcementRes.data) {
        hasAnnouncement = true;
        setAdminBroadcast(announcementRes.data);
      }

      if (statusRes.ok && statusRes.data) {
        setBackendReachable(true);
        setServiceStatus({
          overall: statusRes.data.overall ?? 'operational',
          checkedAt: statusRes.data.checkedAt ?? 'هم‌اکنون',
          source: 'live',
          services:
            statusRes.data.services && statusRes.data.services.length > 0
              ? statusRes.data.services
              : [],
        });
      }

      }).catch(() => {});
      const meRes = await patoghApi.getMe();
      if (cancelled) return;
      // Management never needs a streamer bootstrap or its preview slices.
      if (page === 'admin') return;

      if (!meRes.ok || typeof meRes.data?.authenticated !== 'boolean') {
        setSessionUnavailable(true);
        return;
      }
      if (meRes.data.authenticated) {
        resetPreview();
        const slug = meRes.data.channel?.slug || meRes.data.own_channel?.slug || 'streamer';
        setBackendReachable(true);
        window.localStorage.removeItem('patogh_demo_session');
        // Real session: clear every demo slice first — demo data must never
        // masquerade as this streamer's real data.
        setChatMessages([]); setEvents([]); setCustomCommands([]); setTimers([]);
        setLeaderboard([]); setDonations([]); setModerators([]); setNotifications([]);
        setAuditLog([]); setWidgets([]); setChannelRewards([]); setGifTiers([]);
        setSongQueue([]); setNowPlaying(null); setPeakViewers(0); setSongElapsedSec(0); setSongPlaying(false);
        setReports(EMPTY_REPORTS); setTopDonors([]); setShopItems([]);
        setAdminStreamers([]); setTickets([]); setBugReports([]);
        setBuiltinCommands((prev) => prev.map((b) => ({ ...b })));
        setStreamMeta({ isLive: false, viewers: 0, title: '', category: '', viewersDelta: '', uptimeMinutes: 0 } as StreamMeta);
        setDonationGoal({ title: 'هدف دونیت', currentAmount: 0, targetAmount: 0, lastSyncedAt: '', hasApiKeyConfigured: false, hasReymitTokenConfigured: false, platform: 'donofa', donofaStatus: 'pending' });
        setTelegramConfig(telegramDefaults);
        setBuiltinCommands([]);
        const full = await patoghApi.getMeFull();
        if (cancelled) return;
        // Never combine an earlier identity with another tab's new account.
        if (!full.ok || !full.data?.channel || full.data.channel.slug !== slug ||
            (meRes.data.channel?.id && full.data.channel.id !== meRes.data.channel.id) ||
            (meRes.data.role && full.data.role && meRes.data.role !== full.data.role)) {
          setSessionUnavailable(true);
          return;
        }
        setHasActiveSession(true);
        bindWebChannel(full.data.channel.id);
        setAdminViewingChannel(full.data.role === 'admin' ? slug : null);
        void requestApi<any>('/api/commands/builtins').then(builtin => {
          if (!cancelled && Array.isArray(builtin.data?.items)) setBuiltinCommands(mapBuiltins(builtin.data.items));
        });
        const planId = full.data?.plan?.id || meRes.data.channel?.plan || 'free';
        setSession({
          authenticated: true,
          isDemo: false,
          role: full.data.role === 'moderator' ? 'moderator' : full.data.role === 'admin' ? 'admin' : 'streamer',
          permissions: full.data.permissions,
          channel: slug,
          displayName: meRes.data.own_channel?.slug || slug,
          missingScopes: full.data?.scopes_complete === false,
          avatarUrl: (meRes.data.channel as any)?.avatar_url,
          avatarInitials: slug.slice(0, 2).toUpperCase(),
          plan: planId === 'pro' ? 'pro' : 'free',
        } as UserSession);
        if (full.ok && full.data?.channel?.id && full.data.settings && !full.data.settings_error && full.data.channel.slug === slug) {
          setWebChannel({ id: full.data.channel.id, slug, owner: full.data.role === 'owner' });
        }
        if (full.data?.settings && !full.data.settings_error) {
          // Server settings use snake_case + social account lists; map them
          // onto BotSettings so the settings page shows this streamer's real
          // saved values (it used to keep the demo placeholders, and saving
          // them back would have wiped the real socials).
          setSettings(settingsFromServer(full.data));
        }
        setConnections((prev) => ({ ...prev, kickConnected: !!full.data?.account_connected, botIsMod: full.data?.settings?.bot_mod_status === 'verified',
          chatroomId: String(full.data?.chatroom_id || ''), telegramConnected: false, telegramHandle: '', reymitConnected: false,
          donofaConnected: !!full.data?.donofa_ready, botConnected: !!full.data?.bot_connected } as ConnectionStatus));

        const [cockRes, dashRes] = await Promise.all([patoghApi.getCockpit(), patoghApi.getDashboard()]);
        if (cancelled) return;
        const dash: any = dashRes.data; const cock: any = cockRes.data;
        setBoardUnavailable(!dashRes.ok || !dash);
        setReportsUnavailable(false);
        setBackendReachable(Boolean(cock?.status));
        if (cock?.status) applyMiniAppStatus(cock);
        if (!cock && !dash) showToast('دریافت داده‌های زنده ناموفق بود. اتصال را بررسی کنید.', 'error');
        if (dash?.events || cock?.events) setEvents(mapEvents(dash?.events || cock?.events));
        if (dash?.leaderboard) setLeaderboard(mapLeaderboard(dash.leaderboard));
        if (dash?.stats) setReports(mapReports(dash.stats));
        if (dash?.donations || cock?.donations) setDonations(mapDonations(dash?.donations || cock?.donations, cock?.status?.started_at));
        const synced = dash?.donofa_status || full.data?.donofa_status;
        setConnections(prev => ({ ...prev, reymitConnected: !!dash?.reymit_status?.configured,
          card: Array.isArray(dash?.connection_card) ? dash.connection_card : prev.card }));
        setDonationGoal(prev => ({ ...prev, platform: dash?.donation_platform || 'donofa',
          hasReymitTokenConfigured: !!dash?.reymit_status?.configured,
          hasApiKeyConfigured: !!full.data?.donofa_ready,
          lastSyncedAt: synced?.last_sync_at ? faTime(synced.last_sync_at) : '',
          donofaStatus: synced?.status === 'connected' ? 'connected' : 'pending' }));
        const goal = dash?.goal || cock?.goal;
        if (goal) setDonationGoal((prev) => ({ ...prev, title: goal.title || prev.title,
          currentAmount: goal.current ?? goal.current_amount ?? goal.amount ?? 0,
          targetAmount: goal.target ?? goal.target_amount ?? prev.targetAmount,
          hasApiKeyConfigured: !!full.data?.donofa_ready }));
        const counters = (cock?.fetched_at > dash?.fetched_at ? cock?.counters : dash?.counters) || cock?.counters;
        if (counters) {
          liveCounters.current = counters;
          setReports(prev => withLiveCounters(prev, counters));
        }
        const status = cock?.status;
        setStreamMeta((prev) => ({ ...prev, isLive: !!(counters?.live ?? status?.is_live),
          viewers: counters?.viewers ?? status?.viewers ?? 0,

          title: status?.title || prev.title, category: status?.category_name || status?.category || prev.category }));
        setOnboarding(prev => ({ ...prev,
          modVerified: (cock?.bot_mod_status ?? full.data?.settings?.bot_mod_status) === 'verified',
          donationConnected: !!full.data?.donofa_ready || !!dash?.reymit_status?.configured }));
        setLoadingSession(false);
        // Settle independent modules separately so one timeout cannot stall another.
        const load = <T,>(request: Promise<T>, apply: (result: T) => void) => {
          void request.then(result => { if (!cancelled) apply(result); }).catch(() => {
            if (!cancelled) showToast('بارگیری بخشی از اطلاعات ناموفق بود.', 'error');
          });
        };
        load(patoghApi.getReports(), result => {
          setReportsUnavailable(!result.ok && !dash?.stats);
          if (result.data?.stats) {
            setReports(withLiveCounters(mapReports(result.data.stats), liveCounters.current));
          }
        });
        load(patoghApi.getSetup(), setupRes => {
          const status = setupRes.data?.steps?.find((step: any) => step.id === 'bot_mod')?.mod_status;
          if (!cock?.bot_mod_status && status) setOnboarding(prev => ({ ...prev, modVerified: status === 'verified' }));
        });
        load(patoghApi.getCommands(), cmdRes => {
          if (cmdRes.data?.items) setCustomCommands(mapCommands(cmdRes.data.items));
        });
        load(patoghApi.getModerators(), modRes => {
          const mods = modRes.data?.items || modRes.data?.moderators || modRes.data;
          if (Array.isArray(mods)) setModerators(mapModerators(mods));
        });
        load(patoghApi.getNotifications(), notifRes => {
          const notifs = mapNotifications(notifRes.data);
          if (notifs) setNotifications(notifs);
        });
        load(patoghApi.getHistory(), histRes => {
          if (histRes.data?.items) setAuditLog(histRes.data.items.map((h: any) => ({
            id: String(h.id), actor: h.actor || '', actorRole: h.actor_role || h.role || 'streamer',
            action: h.details || h.action || '', timestamp: h.created_at ? faTime(h.created_at) : '' })));
        });
        load(patoghApi.getWidgets(), widRes => {
          if (widRes.data?.widgets) setWidgets(mapWidgets(widRes.data.widgets));
          setOnboarding(prev => ({ ...prev, firstWidgetCreated: !!widRes.data?.widgets?.length }));
        });
        load(patoghApi.getDonationGif(), gifRes => {
          const rules = gifRes.data?.rules || gifRes.data?.items || [];
          if (Array.isArray(rules)) setGifTiers(rules.map(gifFromServer));
        });
        load(patoghApi.getSongs(), songRes => {
          const songs = songRes.data;
          if (songs) {
            const q = songs.queue || songs.items || [];
            setSongQueue(q.map((s: any) => ({ id: String(s.id), title: s.title || '', artist: s.channel || '',
              requestedBy: s.requested_by || '', duration: s.duration || '', url: s.url, coverTone: '#2A5C42' })));
            if (songs.now_playing || songs.current) { const s = songs.now_playing || songs.current;
              setNowPlaying({ id: String(s.id), title: s.title || '', artist: s.channel || '',
                requestedBy: s.requested_by || '', duration: s.duration || '', url: s.url, coverTone: '#2A5C42' }); }
          }
        });
        load(patoghApi.getTelegram(), tgRes => {
          if (tgRes.data) setTelegramConfig((prev) => ({ ...prev, ...tgRes.data.preferences, connected: !!tgRes.data.linked }));
          setConnections(prev => ({ ...prev, telegramConnected: !!tgRes.data?.linked }));
        });
        load(patoghApi.getDonations(), donRes => {
          if (Array.isArray(donRes.data?.items)) setDonations(mapDonations(donRes.data.items, (donRes.data as any)?.stream?.started_at || null));
        });
        load(patoghApi.getRewards(), rewRes => {
          if (Array.isArray(rewRes.data?.items)) setShopItems(rewRes.data.items.map(shopFromServer));
        });
        load(patoghApi.getRaffles(), rafRes => {
          if (rafRes.data?.items) setRaffle(prev => ({ ...prev, winnerHistory: rafRes.data.items
            .filter((a: any) => a.winner_username).flatMap((a: any) => (a.winners?.length ? a.winners : [{username:a.winner_username}]).map((w:any) => ({ id: a.id+'-'+w.username, username: w.username,
              prize: a.title, drawnAt: faTime(a.ended_at), weightMode: a.weightingMode || 'equal' }))) }));
          if (rafRes.data?.active) { const a = rafRes.data.active;
            setRaffle((prev) => ({ ...prev, active: true, serverId: String(a.id),
              winnerCount: a.winnerCount || 1, weightingMode: a.weightingMode || 'equal', excludePreviousWinners: !!a.excludePreviousWinners, spinDurationSec: a.spinDurationSec || prev.spinDurationSec || 5, prize: a.title || prev.prize, keyword: a.keyword ? String(a.keyword).replace(/^!/, '') : prev.keyword,
              excludedEntries: (a.entries || []).filter((e:any) => e.eligible === false).map((e:any) => e.username),
              entries: (a.entries || []).map((e: any) => e.username || e), winner: a.winner_username || null })); }

        });
        load(patoghApi.getMonitorToken(), monRes => {
          setConnections((prev) => ({ ...prev,
            obsMonitorToken: monRes.data?.token || (monRes.data?.url ? String(monRes.data.url).split('token=')[1] : '') || '' } as ConnectionStatus));
        });
        load(patoghApi.getOverlayToken(), ovlRes => {
          if (ovlRes.data?.token) setRaffle((prev) => ({ ...prev, obsOverlayToken: ovlRes.data.token }));
        });
      }
    }
    void bootstrap().catch(() => {
      if (!cancelled) {
        setBoardUnavailable(true);
        setReportsUnavailable(true);
        showToast('دریافت اطلاعات کانال کامل نشد. صفحه را تازه کنید.', 'error');
      }
    }).finally(() => { if (!cancelled) setLoadingSession(false); });
    return () => {
      cancelled = true;
    };
  }, [revision]);

  // Kick rewards may require a slow external API. They belong only to
  // Channel Points; fetching them on every dashboard startup blocks even
  // unrelated chat/dock navigation. Scope the result to this session.
  useEffect(() => {
    if (page !== 'timers' || loadingSession || session.isDemo || !session.authenticated) return;
    let active = true;
    void patoghApi.getTimers().then(result => {
      if (!active) return;
      if (result.data?.items) setTimers(mapTimers(result.data.items));
      else showToast('دریافت تایمرها ناموفق بود.', 'error');
    });
    return () => { active = false; };
  }, [page, loadingSession, session.channel, session.isDemo, session.authenticated]);

  useEffect(() => {
    if (page !== 'channel-points' || loadingSession || session.isDemo || !session.authenticated ||
        rewardLoadedScope === rewardScope) return;
    let cancelled = false;
    setRewardError('');
    void patoghApi.getChannelPoints().then(cpRes => {
      if (cancelled) return;
        setRewardError(cpRes.error || cpRes.data?.error || cpRes.data?.guidance || '');
        const rewards = cpRes.data?.rewards || cpRes.data?.items || [];
        if (Array.isArray(rewards)) setChannelRewards(rewards.map((r: any) => ({
          id: String(r.id), title: r.title || '', iconKey: (['flame', 'music', 'sparkles', 'mic', 'zap'].includes(r.icon_key) ? r.icon_key : 'sparkles'), cost: r.cost || 0,
          cooldownSec: r.cooldown_sec || 0, enabled: r.enabled !== false,
          backgroundColor: normalizeKickRewardColor(r.background_color),
          requiresInput: typeof r.is_user_input_required === 'boolean' ? r.is_user_input_required : undefined,
          skipRequestQueue: typeof r.should_redemptions_skip_request_queue === 'boolean' ? r.should_redemptions_skip_request_queue : undefined,
          description: r.description || '', canManage: r.can_manage ?? null, migratedToId: r.migrated_to_id ?? null,
          actionTrigger: cpRes.data?.actions?.[String(r.id)]?.trigger || 'arrival',
          actionGapMs: cpRes.data?.actions?.[String(r.id)]?.gap_ms ?? 800,
          steps: serverStepsToSpa(cpRes.data?.actions?.[String(r.id)]) })));
      setRewardLoadedScope(rewardScope);
    });
    return () => { cancelled = true; };
  },[page,loadingSession,session.isDemo,session.authenticated,rewardScope,rewardLoadedScope,rewardAttempt]);

  const pendingChat = useRef<{ channel: string; deltas: ChatDelta[] }>({channel:'',deltas:[]});
  const applyMiniAppStatus = useCallback((data: any) => {
    if (data.telegram_preferences && miniSession.channel && data.channel?.id===miniSession.channel) {
      setTelegramConfig(prev=>({...prev,...data.telegram_preferences}));
    }
    if ('active_raffle' in data) {
      const a = data.active_raffle;
      setRaffle(prev => a ? { ...prev, active: true, serverId: String(a.id),
        winner: prev.serverId === String(a.id) ? prev.winner : null,
        lastWinners: prev.serverId === String(a.id) ? prev.lastWinners : [],
        prize: a.title, keyword: String(a.keyword || '').replace(/^!/, ''),
        spinDurationSec: a.spinDurationSec || prev.spinDurationSec || 5,
        winnerCount: a.winnerCount || prev.winnerCount,
        weightingMode: a.weightingMode || prev.weightingMode,
        excludePreviousWinners: typeof a.excludePreviousWinners === 'boolean' ? a.excludePreviousWinners : prev.excludePreviousWinners,
        excludedEntries: (a.entries || []).filter((e:any) => e.eligible === false).map((e:any) => e.username),
              entries: (a.entries || []).map((e: any) => e.username),
        entryWeights: Object.fromEntries((a.entries || []).map((e: any) => [e.username,
          a.weightingMode === 'sub-2x' ? (e.boosted ? 2 : 1)
          : a.weightingMode === 'points' ? Math.max(1, Math.round((Number(e.points) || 0) / 3000)) : 1])) }
        : prev.active ? { ...prev, active: false, serverId: undefined } : prev);
    }
    if ('active_poll' in data) {
      const poll = data.active_poll;
      setPoll(prev => poll ? { active: true, question: poll.question, command: '!رای', serverId: String(poll.id),
        options: poll.options.map((o: any) => ({ ...o, id: String(o.index) })) }
        : prev.active ? { ...prev, active: false } : prev);
    }
    if (data.bot_mod_status) {
      const verified = data.bot_mod_status === 'verified';
      setConnections(prev => ({ ...prev, botIsMod: verified, botConnected: !!data.bot_connected,
        lastChecked: faTime(data.fetched_at) }));
      setOnboarding(prev => ({...prev, modVerified: verified}));
    }
    if (data.counters) {
      const c = data.counters;
      liveCounters.current = c;
      setReports(prev => withLiveCounters(prev, c));
      setPeakViewers(c.peak_viewers ?? data.status.viewers ?? 0);
    }
    if (data.goal) setDonationGoal(prev => ({ ...prev, title: data.goal.title, currentAmount: data.goal.current,
      targetAmount: data.goal.target }));
    const status = data.status;
    setStreamMeta(prev => ({ ...prev, isLive: !!status.is_live, viewers: status.viewers ?? 0,
      uptimeMinutes: status.is_live && status.started_at ? Math.max(0, Math.floor((Date.now()-status.started_at)/60000)) : 0,
      title: status.title || '', category: status.category_name || '' }));
    if (data.songs && 'current' in data.songs) {
      const song = data.songs.current;
      setNowPlaying(prev => !song ? null : prev?.id === String(song.id) ? prev : {
        id: String(song.id), title: song.title, artist: song.channel_title || '', durationSec: song.duration_sec,
        requestedBy: song.requested_by || '', duration: '', coverTone: '#2A5C42',
      });
    }
    if (data.chat) {
      const rows = data.pinned && !data.chat.some((m: any) => m.id === data.pinned.id)
        ? [data.pinned, ...data.chat] : data.chat;
      const pending=pendingChat.current.channel===data.channel?.slug ? pendingChat.current.deltas : [];
      setChatMessages(reconcileChat(mapChat(rows), Number(data.chat_snapshot_at), pending));
      if(Number.isFinite(data.chat_snapshot_at) && pendingChat.current.channel===data.channel?.slug)
        pendingChat.current.deltas=pending.filter(delta=>delta.at>=data.chat_snapshot_at);
    }
    if (data.donations) {
      const start=status.is_live ? status.started_at : null;
      const recent = mapDonations(data.donations, start);
      setDonations(prev => {
        if (data.donations_source === 'public' || data.donations_source==='unconfigured') return recent;
        const seen = new Set(recent.map(d => d.platform + ':' + d.id));
        const older = prev.filter(d => !seen.has(d.platform + ':' + d.id))
          .map(d => ({ ...d, isCurrentStream: !!start && (d.createdAtMs || 0) >= start }));
        return [...recent, ...older].slice(0, 100);
      });
    }
    if (data.events) setEvents(mapEvents(data.events));
  }, []);

  useEffect(() => {
    if (loadingSession || session.isDemo || !session.authenticated) return;
    let stopped = false;
    pendingChat.current={channel:session.channel,deltas:[]};
    const receiveChat=(delta:ChatDelta)=>{
      const pending=pendingChat.current;
      if(stopped || pending.channel!==session.channel)return;
      pending.deltas=[...pending.deltas.slice(-499),delta];
      setChatMessages(prev=>applyChatDelta(prev,delta));
    };
    let refreshTimer: number | undefined;
    const tgInit = (window as any).Telegram?.WebApp?.initData;
    let refreshInFlight = false;
    let lastRefreshAt = 0;
    const refresh = async () => {
      // One refresh at a time, at most every 2s: during a busy live chat
      // every WS frame used to fire a full cockpit+dashboard fetch and
      // re-render, which froze the page until a manual reload.
      if (refreshInFlight || Date.now() - lastRefreshAt < 2000) return;
      refreshInFlight = true;
      lastRefreshAt = Date.now();
      try {
      if (tgInit) {
        const { data,status,error } = await miniAppApi.getBootstrap(tgInit);
        if(stopped)return;
        if(status===401 || status===403 || (data && data.channel?.id!==miniSession.channel)){
          miniSession.error=error || 'دسترسی کانال تغییر کرد.';
          setHasActiveSession(false);
          setSession(prev=>({...prev,authenticated:false,channel:''}));
          setChatMessages([]);setDonations([]);setEvents([]);
          return;
        }
        if(!data?.status){setBackendReachable(false);return}
        setBackendReachable(true);
        applyMiniAppStatus(data);
        return;
      }
      const cock = await patoghApi.getCockpit();
      if (stopped) return;
      setBackendReachable(Boolean(cock.data?.status));
      if (cock.status === 401 || (cock.data?.channel?.slug && cock.data.channel.slug !== session.channel)) {
        location.reload();
        return;
      }
      if (cock.data?.role === 'moderator' && cock.data.permissions) {
        const permissions=cock.data.permissions;
        setSession(s=>s.role==='moderator' && s.channel===session.channel &&
          JSON.stringify(s.permissions)!==JSON.stringify(permissions) ? {...s,permissions} : s);
      }
      if (cock.data?.status) applyMiniAppStatus(cock.data);
      } finally { refreshInFlight = false; }
    };
    const refreshSoon = () => {
      if (refreshTimer !== undefined || document.hidden || stopped) return;
      refreshTimer = window.setTimeout(() => {
        refreshTimer = undefined;
        if (refreshInFlight) refreshSoon();
        else void refresh();
      }, Math.max(250, 2005 - (Date.now() - lastRefreshAt)));
    };
    // Batch 30: live push over the existing /ws channel — chat, viewers,
    // donations and events land instantly instead of waiting for the poll.
    // Poll remains as a 5s safety net; focus/visibility refreshes at once.
    let ws: WebSocket | null = null;
    let wsRetry: number | undefined;
    let wsFailures = 0;
    let wsLastFrameAt = 0;
    let wsPing: number | undefined;
    let wsWatchdog: number | undefined;
    const clearWsTimers = () => {
      window.clearInterval(wsPing); wsPing = undefined;
      window.clearInterval(wsWatchdog); wsWatchdog = undefined;
    };
    const scheduleWsReconnect = () => {
      if (stopped || wsRetry !== undefined) return;
      wsRetry = window.setTimeout(() => {
        wsRetry = undefined;
        connectWs();
      }, reconnectDelayMs(wsFailures++, 30_000));
    };
    const connectWs = () => {
      if (stopped || tgInit) return;
      if (ws && (ws.readyState === WebSocket.CONNECTING || ws.readyState === WebSocket.OPEN)) return;
      window.clearTimeout(wsRetry); wsRetry = undefined;
      let socket: WebSocket;
      try {
        socket = new WebSocket(`${window.location.protocol === 'https:' ? 'wss:' : 'ws:'}//${window.location.host}/ws`);
      } catch { scheduleWsReconnect(); return; }
      ws = socket;
      socket.onopen = () => {
        if(stopped || ws!==socket)return;
        wsFailures = 0;
        wsLastFrameAt = Date.now();
        clearWsTimers();
        // Application ping + watchdog: a VPN/IP change can leave a
        // half-open socket that looks OPEN for ~60s. If no frame
        // (pong included) arrives for 40s, force a fresh socket.
        wsPing = window.setInterval(() => {
          if (socket.readyState === WebSocket.OPEN) {
            try { socket.send(JSON.stringify({ type: 'ping' })); } catch { /* watchdog closes it */ }
          }
        }, 25_000);
        wsWatchdog = window.setInterval(() => {
          if (socket.readyState === WebSocket.OPEN && Date.now() - wsLastFrameAt > 40_000) {
            try { socket.close(); } catch { /* onclose reconnects */ }
          }
        }, 5_000);
        refreshSoon();
      };
      socket.onmessage = (ev) => {
        if(stopped || ws!==socket)return;
        wsLastFrameAt = Date.now();
        try {
          const msg = JSON.parse(String(ev.data || '{}'));
          if (msg.type === 'pong') return;
          if (msg.type === 'chat' && msg.data?.id && !document.hidden) {
            const incoming = mapChat([msg.data])[0];
            receiveChat({ at:Number(msg.at)||Date.now(), message:incoming });
            refreshSoon();
          } else if(msg.type==='chat_update' && msg.data?.id && !document.hidden) {
            receiveChat({ at:Number(msg.at)||Date.now(),id:String(msg.data.id),deleted:msg.data.deleted===true,pinned:typeof msg.data.pinned==='boolean'?msg.data.pinned:undefined });
            refreshSoon();
          } else if (msg.type === 'viewers' && typeof msg.data?.viewers === 'number') {
            setStreamMeta(prev => ({ ...prev, viewers: msg.data.viewers }));
            refreshSoon();
          } else if (['mod_state', 'settings', 'chat', 'chat_update', 'donation', 'event', 'counters', 'pinned', 'songs', 'goal', 'poll', 'raffle', 'stream', 'status'].includes(msg.type)) {
            refreshSoon();
          }
        } catch { /* ignore malformed frames */ }
      };
      socket.onclose = () => {
        if(stopped || ws!==socket)return;
        clearWsTimers();
        ws = null;
        scheduleWsReconnect();
      };
      socket.onerror = () => { try { socket.close(); } catch { /* noop */ } };
    };
    if (!tgInit) connectWs();
    const id = setInterval(() => { if (!document.hidden) void refresh(); }, 5000);
    const reviveWs = () => {
      if (stopped || tgInit) return;
      if (!ws || ws.readyState === WebSocket.CLOSED || ws.readyState === WebSocket.CLOSING) {
        wsFailures = 0;
        window.clearTimeout(wsRetry); wsRetry = undefined;
        clearWsTimers();
        ws = null;
        connectWs();
      } else if (ws.readyState === WebSocket.OPEN && Date.now() - wsLastFrameAt > 40_000) {
        try { ws.close(); } catch { /* onclose reconnects */ }
      }
    };
    const onVis = () => { if (!document.hidden) { reviveWs(); void refresh(); } };
    const onOnline = () => { reviveWs(); void refresh(); };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('focus', onVis);
    window.addEventListener('online', onOnline);
    return () => {
      stopped = true;
      clearInterval(id);
      window.clearTimeout(refreshTimer);
      window.clearTimeout(wsRetry);
      clearWsTimers();
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('focus', onVis);
      window.removeEventListener('online', onOnline);
      const last=ws;
      ws=null;
      if(last)last.onopen=last.onmessage=last.onclose=last.onerror=null;
      try { last?.close(); } catch { /* noop */ }
    };
  }, [loadingSession, session.isDemo, session.authenticated, session.channel, applyMiniAppStatus]);

  const enterDemoMode = useCallback(
    (targetPage: AppPage = 'cockpit') => {
      setSessionUnavailable(false);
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

  const switchToModeratedChannel = useCallback(async (slug: string) => {
    if (session.isDemo) return;
    if (Object.values(stepsSaveRef.current).some(s=>s.timer) || gifTimers.current.size || gifWrites.current.size)
      return showToast('ذخیرهٔ زنجیره تمام نشده است. چند لحظه دیگر تلاش کنید.','info');
    const result = await requestApi<{role: string}>('/api/moderator/switch', {
      method: 'POST', body: JSON.stringify({ slug }),
    });
    if (!result.ok || !result.data?.role) return showToast(result.error || 'تغییر کانال انجام نشد.', 'error');
    setLoadingSession(true);
    setHasActiveSession(false);
    bindWebChannel();
    setWebChannel(null);
    setSession({ ...DEMO_SESSION, authenticated: false, isDemo: false, channel: '' });
    setPage(result.data.role === 'owner' ? 'dashboard' : 'cockpit');
    activeRevision.current++;
    stepsSaveRef.current=new Set();
    reloadChannel(n => n + 1);
    showToast(result.data.role === 'owner' ? 'به کانال خودتان برگشتید.' : 'وارد حالت مادریتوری شدید.', 'info');
  }, [session.isDemo, showToast, setPage]);

  const logout = useCallback(async () => {
    if (!session.isDemo) {
      const result = await patoghApi.logout();
      if (!result.ok) return showToast(result.error || 'خروج انجام نشد.', 'error');
    }
    if (!session.isDemo) { window.location.replace('/app/'); window.location.reload(); return; }
    setSession(DEMO_SESSION);
    setHasActiveSession(false);
    setAdminViewingChannel(null);
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem('patogh_demo_session');
    }
    setPage('landing');
    showToast('از حساب کاربری خارج شدید.', 'info');
  }, [session.isDemo, setPage, showToast]);

  const verifyBotModOnboarding = useCallback(async (mode:'check'|'test'|'status'='check') => {
    const id=webChannel?.id;
    if (session.isDemo || !id || !webChannel?.owner) return 'بررسی دسترسی فقط از حساب صاحب کانال انجام می‌شود.';
    let hint = '';
    if (mode!=='status') {
      const result = await channelPost(mode==='test'?'/chat/test':'/connection/verify',{channel_id:id,force:true});
      if (!result.ok) return result.error || 'بررسی انجام نشد. دوباره تلاش کن.';
      if (result.data?.channel_id !== id || activeRevision.current !== revision) return 'کانال عوض شده. صفحه را تازه کن.';
      if(result.data.bot_identity_ok===false) hint='اتصال حساب ربات در پاتوق نیاز به بررسی دارد. با پشتیبانی تماس بگیر.';
      else if (mode==='test') hint='پیام آزمایشی فرستاده شد. منتظر دریافت نشان مدیریت از چت هستیم.';
      else if (!result.data.fresh) hint='فهرست مدیران از سرویس پخش دریافت نشد. چند لحظه بعد دوباره بررسی کن یا پیام آزمایشی بفرست.';
    }
    const read=await requestApi<any>('/api/chat/status',{cache:'no-store'});
    if (activeRevision.current!==revision || !read.ok || read.data?.channel_id!==id)
      return read.error || 'وضعیت این کانال تأیید نشد. صفحه را تازه کن.';
    const verified=read.data.mod_status==='verified';
    setConnections(prev=>({...prev,botIsMod:verified,botConnected:!!read.data.bot_connected, chatroomId:String(read.data.chatroom_id || prev.chatroomId || '')}));
    setOnboarding(prev=>({...prev,modVerified:verified}));
    if (verified) return hint || 'مدیریت پاتوق‌بات تأیید شد.';
    return hint || (read.data.mod_status==='not_mod'?'پاتوق‌بات هنوز در فهرست مدیران نیست. دستور را در چت همین کانال بفرست.':'هنوز تأیید نگرفتیم. بعد از اجرای دستور، دوباره بررسی کن.');
  },[webChannel,session.isDemo,revision]);

  const dismissOnboarding = useCallback(() => {
    setOnboarding((prev) => ({ ...prev, dismissed: true }));
  }, []);

  useEffect(() => {
    setPeakViewers((prev) => Math.max(prev, streamMeta.viewers));
  }, [streamMeta.viewers]);

  const refreshControlRoom = useCallback(async () => {
    await refreshServiceStatus();
    if (session.isDemo) {
      setStreamMeta((prev) => ({ ...prev, uptimeMinutes: prev.uptimeMinutes + 1 }));
      showToast('اطلاعات اتاق کنترل و آمار بینندگان به‌روزرسانی شد.', 'success');
      return;
    }
    const [cockRes, dashRes] = await Promise.all([patoghApi.getCockpit(), patoghApi.getDashboard()]);
    const cock: any = cockRes.data; const dash: any = dashRes.data;
    if (!cock && !dash) {
      showToast('به‌روزرسانی اتاق کنترل انجام نشد؛ سرور پاسخ نداد.', 'error');
      return;
    }
    if (cock?.status) applyMiniAppStatus(cock);
    if (dash?.events || cock?.events) setEvents(mapEvents(dash?.events || cock?.events));
    if (dash?.donations || cock?.donations) setDonations(mapDonations(dash?.donations || cock?.donations, cock?.status?.started_at));
    const goal = dash?.goal || cock?.goal;
    if (goal) setDonationGoal((prev) => ({ ...prev, title: goal.title || prev.title,
      currentAmount: goal.current ?? goal.current_amount ?? goal.amount ?? 0,
      targetAmount: goal.target ?? goal.target_amount ?? prev.targetAmount }));
    const counters = dash?.counters || cock?.counters;
    const status = cock?.status;
    setStreamMeta((prev) => ({ ...prev,
      isLive: !!(counters?.live ?? status?.is_live ?? prev.isLive),
      viewers: counters?.viewers ?? status?.viewers ?? prev.viewers,
      title: status?.title || prev.title, category: status?.category_name || status?.category || prev.category }));
    showToast('اطلاعات اتاق کنترل و آمار بینندگان به‌روزرسانی شد.', 'success');
  }, [refreshServiceStatus, session.isDemo, showToast]);

  const updateStreamMeta = useCallback(async (title: string, category: string) => {
    title = title.trim();
    category = category.trim();
    if (!title) {
      showToast('عنوان استریم نمی‌تواند خالی باشد.', 'error');
      return false;
    }
    const result = session.isDemo ? { title, category, error: '' }
      : await miniAppApi.updateStream((window as any).Telegram?.WebApp?.initData || '',
          title === streamMeta.title ? '' : title, category === streamMeta.category ? '' : category);
    setStreamMeta(prev => ({ ...prev, title: result.title || prev.title, category: result.category || prev.category }));
    if (result.error) {
      showToast(result.error, 'error');
      return false;
    }
    if (!result.title && !result.category) {
      showToast('تغییری برای ذخیره وجود ندارد.', 'info');
      return false;
    }
    appendAudit('مشخصات استریم را تغییر داد');
    showToast('مشخصات استریم به‌روزرسانی شد.', 'success');
    return true;
  }, [appendAudit, session.isDemo, showToast, streamMeta.title, streamMeta.category]);

  const toggleStreamLive = useCallback(() => {
    if (!session.isDemo) return;
    setStreamMeta((prev) => ({ ...prev, isLive: !prev.isLive }));
    showToast('وضعیت پخش زنده به‌روزرسانی شد.', 'info');
  }, [session.isDemo, showToast]);

  const sendChatMessage = useCallback(
    async (text: string, replyTo?: ChatMessage['replyTo']) => {
      const trimmed = text.trim();
      if (!trimmed) return false;
      if (!session.isDemo) {
        const result = await channelPost('/chat/say', { text: trimmed, reply_to_message_id: replyTo?.id });
        if (!result.ok || !result.data?.ok) {
          showToast(result.error || 'ارسال پیام انجام نشد.', 'error');
          return false;
        }
        return true;
      }
      const msg: ChatMessage = {
        id: `m-${Date.now()}`,
        username: session.channel,
        displayName: session.isDemo ? 'استریمر نمایشی' : session.displayName,
        nameColor: '#F3EBD6',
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
        } else if (
          raffle.active &&
          (cmdWord.replace(/^!/, '') === raffle.keyword.replace(/^!/, '') || cmdWord === '!شرکت' || cmdWord === 'شرکت')
        ) {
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
                nameColor: '#2A5C42',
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
      return true;
    },
    [showToast, builtinCommands, customCommands, raffle.active, raffle.keyword, raffle.prize, session]
  );

  const togglePinMessage = useCallback(
    async (id: string) => {
      let pinned: boolean | undefined;
      if (!session.isDemo) {
        const result = await channelPost('/chat/' + encodeURIComponent(id) + '/pin');
        pinned = result.data?.pinned;
        if (!result.ok) return showToast(result.error || 'تغییر پیام انجام نشد.', 'error');
      }
      setChatMessages((prev) =>
        prev.map((m) => (m.id === id ? { ...m, pinned: pinned ?? !m.pinned } : { ...m, pinned: false }))
      );
      showToast('وضعیت پین پیام به‌روزرسانی شد.', 'info');
    },
    [session.isDemo, showToast]
  );


  const deleteChatMessage = useCallback(
    async (id: string) => {
      if (!session.isDemo) {
        const result = await channelPost('/chat/' + encodeURIComponent(id) + '/delete');
        if (!result.ok) return showToast(result.error || 'تغییر پیام انجام نشد.', 'error');
      }
      setChatMessages((prev) =>
        prev.map((m) => (m.id === id ? { ...m, deleted: true, pinned: false } : m))
      );
      appendAudit('یک پیام چت را حذف کرد');
      showToast('پیام از چت حذف شد.', 'info');
    },
    [appendAudit, session.isDemo, showToast]
  );

  const timeoutChatUser = useCallback(
    async (username: string, minutes: number) => {
      if (!session.isDemo) {
        const user_id = chatMessages.find(m => m.username === username)?.senderId;
        if (!user_id) return showToast('شناسه کاربر در دسترس نیست.', 'error');
        const res = await channelPost('/moderation/bans', { user_id, duration: minutes });
        if (!res.ok) return showToast(res.error || 'محدودیت اعمال نشد.', 'error');
      }
      setChatMessages((prev) =>
        prev.map((m) =>
          m.username === username ? { ...m, deleted: true, pinned: false } : m
        )
      );
      appendAudit(`کاربر ${username} را به مدت ${toPersianDigits(minutes)} دقیقه تایم‌اوت کرد`);
      showToast(`کاربر ${username} به مدت ${toPersianDigits(minutes)} دقیقه محدود شد.`, 'info');
    },
    [session.isDemo, chatMessages, appendAudit, showToast]
  );

  const triggerTestAlert = useCallback(
    (label = 'آلرت آزمایشی روی صحنه') => {
      if (!session.isDemo) {
        const alert = widgets.find(w => w.enabled && w.kind === 'event-alerts');
        if (!alert) return showToast('ابتدا در بخش ویجت‌ها یک هشدار فعال بسازید.', 'error');
        void channelPost('/widgets/' + alert.id + '/test').then(r =>
          showToast(r.ok ? 'هشدار آزمایشی ارسال شد.' : r.error || 'ارسال ناموفق بود.', r.ok ? 'success' : 'error'));
        return;
      }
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
    [session.isDemo, widgets, showToast]
  );

  const saveShop = useCallback(async (id: string | null, item: Partial<ShopItem>, disable = false) => {
    const body = { name: item.title, description: item.description, cost_points: item.cost, stock: item.stock,
      category: item.category, iconKey: item.iconKey, maxPerUser: item.maxPerUser || undefined, enabled: item.enabled };
    if (session.isDemo) {
      setShopItems(prev => id ? prev.map(row => row.id === id ? { ...row, ...item } : row)
        : [{ ...item, id: String(Date.now()), redemptions: 0 } as ShopItem, ...prev]);
      return true;
    }
    const res = !id ? await patoghApi.createReward(body) : disable ? await patoghApi.deleteReward(id) : await patoghApi.updateReward(id, body);
    if (!res.ok || !res.data?.ok) { showToast(res.error || 'ذخیرهٔ جایزه انجام نشد.', 'error'); return false; }
    const read = await patoghApi.getRewards();
    const key = id || String(res.data.id);
    const saved = read.data?.items?.find((r: any) => String(r.id) === key);
    if (!read.ok || !saved || Object.entries(body).some(([k, v]) =>
      v !== undefined && saved[k] !== (typeof v === 'string' ? v.trim() : v))) {
      showToast('بازخوانی جایزه تأیید نشد. صفحه را تازه کنید.', 'error');
      return false;
    }
    setShopItems(prev => [shopFromServer(saved), ...prev.filter(r => r.id !== key)]);
    showToast(disable ? 'فروش این جایزه بسته شد.' : 'جایزه ذخیره شد.', 'success');
    return true;
  }, [session.isDemo, showToast]);
  const addShopItem = useCallback((item: Partial<ShopItem>) => saveShop(null, item), [saveShop]);
  const updateShopItem = useCallback((id: string, patch: Partial<ShopItem>) => saveShop(id, patch), [saveShop]);
  const deleteShopItem = useCallback((id: string) => saveShop(id, { enabled: false }, true), [saveShop]);
  const toggleShopItem = useCallback((id: string) => {
    const item = shopItems.find(r => r.id === id);
    if (item) void saveShop(id, { enabled: !item.enabled });
  }, [saveShop, shopItems]);

  const redeemShopItemTest = useCallback(
    (id: string) => {
      if (!session.isDemo) return showToast('این عملیات فقط در حالت نمایشی فعال است و روی کانال اجرا نشد.', 'error');
      const target = shopItems.find((i) => i.id === id);
      if (!target) return;
      if (target.stock !== null && target.stock <= 0) {
        showToast('موجودی این آیتم به پایان رسیده است.', 'error');
        return;
      }
      setShopItems((prev) =>
        prev.map((item) =>
          item.id === id
            ? {
                ...item,
                redemptions: item.redemptions + 1,
                stock: item.stock !== null ? Math.max(0, item.stock - 1) : null,
              }
            : item
        )
      );
      showToast(`تست خرید «${target.title}» ثبت شد.`, 'success');
    },
    [session.isDemo, shopItems, showToast]
  );

  const [queueOpen,setQueueOpen] = useState(false);
  const [gameError,setGameError] = useState('');
  const [gamesReady,setGamesReady] = useState(false);
  const gameRevision = useRef(0);
  const loadGames = useCallback(async () => {
    const version=++gameRevision.current;
    const res=await requestApi<any>('/api/engagement',{cache:'no-store'});
    if(version!==gameRevision.current) return;
    if (!res.ok || !res.data?.queue) return setGameError(res.error || 'دریافت صف و پیش‌بینی انجام نشد.');
    const {prediction:p,queue}=res.data;
    setQueueOpen(queue.is_open);
    setViewerQueue(queue.entries.map((e:any)=>({id:String(e.id),username:e.username,note:e.note,joinedAt:faTime(e.created_at)})));
    setPrediction(p ? {id:String(p.id),title:p.title,status:p.status,winnerOptionId:null,
      options:p.options.map((label:string,i:number)=>({id:String(i),label,totalPoints:p.pools[i],votersCount:p.bets.filter((b:any)=>b.option_index===i).length}))}
      : {id:'',title:'',status:'resolved',winnerOptionId:null,options:[]});
    setGamesReady(true);
    setGameError('');
  },[]);
  useEffect(()=>{
    if (page!=='points' || loadingSession || session.isDemo || !session.authenticated) return;
    void loadGames();
    const timer=setInterval(()=>{if(!document.hidden) void loadGames()},8000);
    return ()=>{gameRevision.current++;clearInterval(timer);setGamesReady(false)};
  },[page,loadingSession,session.channel,session.isDemo,session.authenticated,loadGames]);
  const gameAction=useCallback(async(path:string,body:object)=>{
    if(session.isDemo) return;
    const res=await channelPost(path,body);
    if(!res.ok || !res.data?.ok) return showToast(res.error || 'تغییر انجام نشد.','error');
    await loadGames();
    if(path.startsWith('/points/') || path.endsWith('/resolve')){
      const board=await patoghApi.getDashboard();
      if(!board.data?.leaderboard) return showToast('ثبت شد ولی بازخوانی لیدربورد ناموفق بود.','error');
      setLeaderboard(mapLeaderboard(board.data.leaderboard));
    }
    showToast('درخواست اجرا شد.','success');
  },[session.isDemo,showToast,loadGames]);

  const transferUserPoints = useCallback(
    (fromUser: string, toUser: string, amount: number) => {
      if (!session.isDemo) return gameAction(fromUser.trim() ? '/points/transfer' : '/points/adjust', fromUser.trim() ? {from:fromUser,to:toUser,amount} : {username:toUser,delta:amount});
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
    [gameAction, session.isDemo, showToast]
  );

  const triggerPointsDrop = useCallback(
    (amount: number) => {
      if (!session.isDemo) return gameAction('/engagement/drop',{amount});
      if (amount <= 0) return;
      setLeaderboard((prev) => prev.map((u) => ({ ...u, points: u.points + amount })));
      showToast(`دراپ ${toPersianDigits(amount)} سکه بین بینندگان فعال پخش شد!`, 'success');
    },
    [gameAction, session.isDemo, showToast]
  );

  const createPrediction = useCallback(
    (title: string, optionA: string, optionB: string) => {
      if (!session.isDemo) return gameAction('/engagement/prediction',{title,options:[optionA,optionB]});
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
    [gameAction, session.isDemo, showToast]
  );

  const resolvePrediction = useCallback(
    (winnerOptionId: string) => {
      if (!session.isDemo) return gameAction('/engagement/prediction/resolve',{winning_option:Number(winnerOptionId)});
      setPrediction((prev) => ({
        ...prev,
        status: 'resolved',
        winnerOptionId,
      }));
      showToast('نتیجه‌ی پیش‌بینی اعلام و جوایز سکه توزیع شد.', 'success');
    },
    [gameAction, session.isDemo, showToast]
  );

  const addViewerToQueue = useCallback(
    (username: string, note: string) => {
      if (!session.isDemo) return gameAction('/engagement/queue',{action:'join',username,note});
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
    [gameAction, session.isDemo, showToast]
  );

  const pickNextViewerFromQueue = useCallback(() => {
      if (!session.isDemo) return gameAction('/engagement/queue',{action:'next'});
    if (viewerQueue.length === 0) return;
    const [next, ...rest] = viewerQueue;
    setViewerQueue(rest);
    showToast(`نوبت بازی به ${next.username} رسید!`, 'success');
  }, [gameAction, session.isDemo, showToast, viewerQueue]);

  const clearViewerQueue = useCallback(() => {
      if (!session.isDemo) return gameAction('/engagement/queue',{action:'clear'});
    setViewerQueue([]);
    showToast('صف بیننده‌ها پاک‌سازی شد.', 'info');
  }, [gameAction, session.isDemo, showToast]);

  const stepsSaveRef = useRef(new Set<string>());
  const persistChain = useCallback(async (id: string, steps: ActionStep[], options?: {trigger: 'arrival' | 'accept'; gap_ms: number}) => {
    if (session.isDemo) return steps;
    if (stepsSaveRef.current.has(id)) return null;
    stepsSaveRef.current.add(id);
    try {
      const saved = await patoghApi.putChannelRewardActions(id, spaStepsToServer(steps), options);
      if (!saved.ok) throw Error(saved.error);
      const read = await requestApi<any>('/api/channel-points/rewards/'+encodeURIComponent(id)+'/actions',{cache:'no-store'});
      if (!read.ok || !read.data || JSON.stringify(saved.data?.action?.steps)!==JSON.stringify(read.data.action?.steps ?? []) ||
          (options && steps.length > 0 && (read.data.action?.trigger !== options.trigger || read.data.action?.gap_ms !== options.gap_ms)))
        throw Error(read.error || 'بازخوانی زنجیره با ذخیره مطابقت ندارد.');
      return serverStepsToSpa(read.data.action);
    } catch (error) {
      if (activeRevision.current===revision) showToast((error as Error).message || 'ذخیره زنجیره تأیید نشد.', 'error');
      return null;
    } finally { stepsSaveRef.current.delete(id); }
  }, [session.isDemo, revision, showToast]);

  const addChannelReward = useCallback(async (reward: Omit<ChannelPointReward, 'id'>) => {
    if (session.isDemo) {
      const id = 'cp-'+Date.now();
      setChannelRewards(prev => [{...reward,id},...prev]);
      return id;
    }
    const result = await patoghApi.createChannelReward({ title: reward.title, cost: reward.cost, description: reward.description, enabled: reward.enabled, icon_key: reward.iconKey, background_color: normalizeKickRewardColor(reward.backgroundColor) ?? undefined, is_user_input_required: reward.requiresInput, should_redemptions_skip_request_queue: reward.skipRequestQueue });
    if (activeRevision.current!==revision) return '';
    const real = result.data?.reward;
    if (!result.ok || !real?.id) {
      showToast(result.error || 'ساخت پاداش تأیید نشد.', 'error');
      return '';
    }
    // Adopt Kick's real id before writing any local actions.
    const id = String(real.id);
    const steps = await persistChain(id, reward.steps, { trigger: reward.actionTrigger ?? 'arrival', gap_ms: reward.actionGapMs ?? 800 });
    if (activeRevision.current!==revision) return '';
    setChannelRewards(prev => [{...reward, id, title:real.title, enabled:real.enabled, canManage:real.can_manage, backgroundColor:normalizeKickRewardColor(real.background_color), requiresInput: typeof real.is_user_input_required === 'boolean' ? real.is_user_input_required : undefined, skipRequestQueue: typeof real.should_redemptions_skip_request_queue === 'boolean' ? real.should_redemptions_skip_request_queue : undefined, steps:steps || []}, ...prev.filter(r=>r.id!==id)]);
    if (steps) showToast('ساخت پاداش و زنجیره تأیید شد.', 'success');
    else showToast('پاداش ساخته شد اما زنجیره ثبت نشد. مرحله‌ها را ویرایش کنید.', 'error');
    return id;
  }, [session.isDemo, revision, persistChain, showToast]);

  // Reward fields (including Kick's background color) appear in the list
  // only after the backend confirms them against the upstream reward list.
  const rewardDetailsSaveRef = useRef(new Set<string>());
  const updateChannelReward = useCallback(async (
    id: string, patch: Partial<Omit<ChannelPointReward, 'id'>>,
  ): Promise<boolean> => {
    if (session.isDemo) {
      setChannelRewards(prev => prev.map(r => r.id === id ? {...r, ...patch} : r));
      return true;
    }
    if (!hasActiveSession) {
      showToast('ذخیره انجام نشد: نشست فعال نیست؛ صفحه را تازه‌سازی کنید و دوباره وارد شوید.', 'error');
      return false;
    }
    const key = revision + ':' + id;
    if (rewardDetailsSaveRef.current.has(key)) return false;
    rewardDetailsSaveRef.current.add(key);
    try {
      const result = await patoghApi.updateChannelReward(id, {
        title: patch.title, cost: patch.cost, description: patch.description,
        enabled: patch.enabled, icon_key: patch.iconKey,
        background_color: normalizeKickRewardColor(patch.backgroundColor) ?? undefined,
        is_user_input_required: patch.requiresInput, should_redemptions_skip_request_queue: patch.skipRequestQueue,
      });
      if (activeRevision.current !== revision) return false;
      if (!result.ok || !result.data?.reward) {
        if (result.code === 'reward_not_owned') setChannelRewards(prev => prev.map(r => r.id === id
          ? {...r, canManage: false, iconKey: patch.iconKey ?? r.iconKey} : r));
        showToast(result.error || 'تغییر مشخصات پاداش در Kick تأیید نشد؛ فهرست را تازه کنید.', 'error');
        return false;
      }
      const real = result.data.reward;
      setChannelRewards(prev => prev.map(r => r.id === id ? {
        ...r, title: real.title ?? r.title, cost: real.cost ?? r.cost,
        description: real.description ?? r.description,
        enabled: typeof real.enabled === 'boolean' ? real.enabled : r.enabled,
        iconKey: real.icon_key ?? r.iconKey,
        backgroundColor: Object.prototype.hasOwnProperty.call(real, 'background_color')
          ? normalizeKickRewardColor(real.background_color) : r.backgroundColor,
        requiresInput: typeof real.is_user_input_required === 'boolean' ? real.is_user_input_required : r.requiresInput,
        skipRequestQueue: typeof real.should_redemptions_skip_request_queue === 'boolean' ? real.should_redemptions_skip_request_queue : r.skipRequestQueue,
        canManage: typeof real.can_manage === 'boolean' ? real.can_manage : r.canManage,
      } : r));
      showToast('مشخصات پاداش چنل‌پوینت ذخیره شد.', 'success');
      return true;
    } catch {
      if (activeRevision.current === revision) showToast('ذخیره روی سرور تأیید نشد؛ قبل از تکرار فهرست را تازه کنید.', 'error');
      return false;
    } finally { rewardDetailsSaveRef.current.delete(key); }
  }, [session.isDemo, hasActiveSession, revision, showToast]);

  const deleteChannelReward = useCallback(
    (id: string) => {
      const removed = channelRewards.find(r => r.id === id);
      setChannelRewards((prev) => prev.filter((r) => {
        return r.id !== id;
      }));
      realCall(
        () => patoghApi.deleteChannelReward(id),
        () => showToast('پاداش چنل‌پوینت حذف شد.', 'info'),
        (_error, code) => { if (removed) setChannelRewards((prev) => [{ ...removed!, ...(code === 'reward_not_owned' ? { canManage: false } : {}) }, ...prev.filter((r) => r.id !== id)]); },
        { retry: true }
      );
    },
    [channelRewards, showToast, realCall]
  );

  const migrateChannelReward = useCallback(async (id: string, force = false) => {
    const source = channelRewards.find((r) => r.id === id);
    if (!source) return '';
    if (session.isDemo) return id;
    const result = await patoghApi.migrateChannelReward(id, force);
    if (activeRevision.current !== revision) return '';
    const real = result.data?.reward;
    if (!result.ok || !real?.id) {
      showToast(result.error || 'مهاجرت جایزه تأیید نشد.', 'error');
      if (result.code === 'reward_not_owned' || result.code === 'reward_ownership_unknown') {
        setChannelRewards((prev) => prev.map((r) => (r.id === id && result.code === 'reward_not_owned' ? { ...r, canManage: false } : r)));
      }
      return '';
    }
    const cloneId = String(real.id);
    setChannelRewards((prev) => {
      const clone: ChannelPointReward = {
        ...source,
        id: cloneId,
        title: real.title ?? source.title,
        cost: real.cost ?? source.cost,
        description: real.description ?? source.description,
        enabled: typeof real.enabled === 'boolean' ? real.enabled : source.enabled,
        iconKey: real.icon_key ?? source.iconKey,
        backgroundColor: normalizeKickRewardColor(real.background_color),
        requiresInput: typeof real.is_user_input_required === 'boolean' ? real.is_user_input_required : source.requiresInput,
        skipRequestQueue: typeof real.should_redemptions_skip_request_queue === 'boolean' ? real.should_redemptions_skip_request_queue : source.skipRequestQueue,
        canManage: true,
        migratedToId: null,
      };
      return [clone, ...prev
        .filter((r) => r.id !== cloneId)
        .map((r) => (r.id === id ? { ...r, canManage: false, migratedToId: cloneId } : r))];
    });
    showToast(result.data?.already_migrated
      ? 'نسخه‌ی پاتوقی این جایزه قبلاً ساخته شده بود؛ همان را باز کردم.'
      : 'نسخه‌ی پاتوقی ساخته شد. نسخه‌ی قدیمی را در داشبورد Kick خاموش یا حذف کنید.', 'success');
    return cloneId;
  }, [channelRewards, revision, session.isDemo, showToast]);

  const toggleChannelReward = useCallback((id: string) => {
    const target = channelRewards.find(r => r.id === id);
    if (!target) return;
    const nextEnabled = !target.enabled;
    setChannelRewards((prev) =>
      prev.map((r) => {
        if (r.id === id) { return { ...r, enabled: nextEnabled }; }
        return r;
      })
    );
    // Was local-only: the switch flipped in UI but Kick never heard it.
    if (nextEnabled !== undefined) {
      realCall(
        () => patoghApi.updateChannelReward(id, { enabled: nextEnabled }),
        (data) => {
          const real = data?.reward;
          if (real && typeof real.enabled === 'boolean') {
            setChannelRewards((prev) => prev.map((r) => (r.id === id ? { ...r, enabled: real.enabled, canManage: typeof real.can_manage === 'boolean' ? real.can_manage : r.canManage } : r)));
          }
        },
        (_error, code) => setChannelRewards((prev) => prev.map((r) => (r.id === id ? { ...r, enabled: !nextEnabled, ...(code === 'reward_not_owned' ? { canManage: false } : {}) } : r))),
        { retry: true }
      );
    }
  }, [channelRewards, realCall]);

  const updateChannelRewardSteps = useCallback(async (id: string, steps: ActionStep[], options?: {trigger: 'arrival' | 'accept'; gap_ms: number}) => {
    const checked = await persistChain(id, steps, options);
    if (!checked || activeRevision.current!==revision) return false;
    setChannelRewards(prev => prev.map(r => r.id===id ? {...r,steps:checked, ...(options ? {actionTrigger: options.trigger, actionGapMs: options.gap_ms} : {})} : r));
    if (!session.isDemo) showToast('زنجیره پس از ذخیره بازخوانی و تأیید شد.', 'success');
    return true;
  }, [persistChain, revision, session.isDemo, showToast]);

  // Serialize edits per rule. A slow acknowledgment must never replace
  // newer typing, and a failed save must leave the draft editable.
  const gifTimers = useRef(new Map<string, number>());
  const gifWrites = useRef(new Map<string, Promise<boolean>>());
  const saveGif = useCallback((id: string, patch: Partial<GifDonationTier>, remove = false, verifiedSteps = false) => {
    const apply = (row?: GifDonationTier) => setGifTiers(prev => !row ? prev.filter(r => r.id !== id)
      : id ? prev.map(r => r.id === id ? { ...row, steps: verifiedSteps&&!gifTimers.current.has(id)?row.steps:r.steps } : r) : [...prev, row]);
    if (session.isDemo) {
      if (remove) apply();
      else if (!id) apply({ ...patch, id: String(Date.now()) } as GifDonationTier);
      else setGifTiers(prev => prev.map(r => r.id === id ? { ...r, ...patch } : r));
      return Promise.resolve(true);
    }
    const run = async () => {
      const body = { title: patch.title, min_amount: patch.minAmount, max_amount: patch.maxAmount,
        enabled: patch.enabled, criteria:patch.criteria, steps: patch.steps && spaStepsToServer(patch.steps) };
      const res = remove ? await patoghApi.deleteGifRule(id) : id ? await patoghApi.updateGifRule(id, body) : await patoghApi.createGifRule(body);
      if (!res.ok || !res.data?.ok || (!remove && !res.data.rule)) {
        showToast(res.error || 'ذخیرهٔ قانون دونیت انجام نشد.', 'error');
        return false;
      }
      const read = await patoghApi.getDonationGif();
      const rule = read.data?.rules?.find((r: any) => String(r.id) === (id || String(res.data.rule.id)));
      if (!read.ok || !Array.isArray(read.data?.rules) || (remove ? !!rule : JSON.stringify(rule) !== JSON.stringify(res.data.rule))) {
        showToast('بازخوانی قانون دونیت تأیید نشد. صفحه را تازه کنید.', 'error');
        return false;
      }
      apply(remove ? undefined : gifFromServer(rule));
      if (!gifTimers.current.has(id) && gifWrites.current.get(id) === pending) showToast(remove ? 'قانون حذف شد.' : 'قانون دونیت ذخیره شد.', 'success');
      return true;
    };
    const pending = (gifWrites.current.get(id) || Promise.resolve(true)).then(run).catch(() => {
      showToast('ذخیرهٔ قانون دونیت انجام نشد.', 'error');
      return false;
    });
    gifWrites.current.set(id, pending);
    void pending.finally(() => { if (gifWrites.current.get(id) === pending) gifWrites.current.delete(id); });
    return pending;
  }, [session.isDemo, showToast]);

  const addGifTier = useCallback((title: string, minAmount: number, maxAmount?: number | null, criteria?:GifRuleCriteria, steps?:ActionStep[]) => {
    if (!title.trim() || !Number.isSafeInteger(minAmount) || minAmount < 0 || minAmount > 1e12 || (maxAmount != null && (!Number.isSafeInteger(maxAmount) || maxAmount < minAmount || maxAmount > 1e12))) {
      showToast('عنوان و بازهٔ مبلغ معتبر وارد کنید.', 'error');
      return Promise.resolve(false);
    }
    return saveGif('', { title: title.trim(), minAmount, maxAmount: maxAmount ?? null, criteria, enabled: true,
      steps: steps ?? [{ id: `gt-new-${Date.now()}`, kind: 'text', title: 'نمایش پیام روی استریم',
        content: '{name} مبلغ {amount} تومان حمایت کرد — {message}', delaySec: 0, durationSec: 5,
        position: 'center', scalePercent: 100, animation: 'glass-bloom' }] });
  }, [saveGif, showToast]);
  const updateGifTier = useCallback((id: string, patch: Partial<GifDonationTier>) => saveGif(id, patch), [saveGif]);
  const deleteGifTier = useCallback((id: string) => {
    clearTimeout(gifTimers.current.get(id));
    gifTimers.current.delete(id);
    return saveGif(id, {}, true);
  }, [saveGif]);
  const toggleGifTier = useCallback((id: string) => {
    const tier = gifTiers.find(r => r.id === id);
    if (tier) void saveGif(id, { enabled: !tier.enabled });
  }, [gifTiers, saveGif]);

  const updateGifTierSteps = useCallback((id: string, steps: ActionStep[]) => {
    setGifTiers(prev => prev.map(r => r.id === id ? { ...r, steps } : r));
    if (session.isDemo) return;
    clearTimeout(gifTimers.current.get(id));
    gifTimers.current.set(id, window.setTimeout(() => {
      gifTimers.current.delete(id);
      void saveGif(id, { steps });
    }, 450));
  }, [saveGif, session.isDemo]);

  const commitGifTierSteps = useCallback((id:string,steps:ActionStep[])=>{
    clearTimeout(gifTimers.current.get(id));gifTimers.current.delete(id);
    return saveGif(id,{steps},false,true);
  },[saveGif]);

  const startRaffle = useCallback(
    async (prize: string, keyword: string) => {
      const cleanPrize = prize.trim() || 'جایزه‌ی ویژه‌ی استریم';
      const cleanKeyword = String(keyword || 'شرکت').trim().replace(/^[!؟?]/, '').trim() || 'شرکت';
      let serverId;
      if (!session.isDemo) {
        const res = await channelPost('/raffles', { title: cleanPrize, winnerCount: raffle.winnerCount, weightingMode: raffle.weightingMode, excludePreviousWinners: raffle.excludePreviousWinners, spinDurationSec: raffle.spinDurationSec, keyword: cleanKeyword });
        if (!res.ok || !res.data?.item?.id) return showToast(res.error || 'قرعه‌کشی شروع نشد.', 'error');
        serverId = String(res.data.item.id);
      }
      setRaffle((prev) => ({
        ...prev,
        active: true,
        prize: cleanPrize,
        keyword: cleanKeyword,
        serverId, entries: !session.isDemo ? [] : ['pb_demo_01', 'pb_demo_02', 'pb_demo_05', 'pb_demo_03', 'pb_demo_06'],
        winner: null,
        lastWinners: [],
      }));
      setEvents((prev) => [
        {
          id: `ev-${Date.now()}`,
          type: 'raffle',
          title: `قرعه‌کشی جدید: ${cleanPrize}`,
          detail: `با نوشتن «${cleanKeyword}» در چت شرکت کنید`,
          timestamp: 'هم‌اکنون',
        },
        ...prev,
      ]);
      showToast(`قرعه‌کشی «${cleanPrize}» باز شد.`, 'success');
    },
    [showToast, session.isDemo, raffle.winnerCount, raffle.weightingMode, raffle.excludePreviousWinners, raffle.spinDurationSec]
  );

  const updateRaffleConfig = useCallback(
    (
      patch: Partial<
        Pick<RaffleState, 'prize' | 'keyword' | 'excludePreviousWinners' | 'winnerCount' | 'weightingMode' | 'spinDurationSec'>
      >
    ) => {
      setRaffle((prev) => ({
        ...prev,
        ...patch,
        ...(patch.keyword ? { keyword: patch.keyword.trim().replace(/^[!؟?]/, '').trim() || 'شرکت' } : {}),
        ...(patch.spinDurationSec ? { spinDurationSec: Math.min(15, Math.max(2, Math.round(patch.spinDurationSec))) } : {}),
      }));
    },
    []
  );

  const addDemoRaffleEntry = useCallback(
    (username: string) => {
      if (!session.isDemo) return showToast('این عملیات فقط در حالت نمایشی فعال است و روی کانال اجرا نشد.', 'error');
      const clean = username.trim();
      if (!clean) return;
      setRaffle((prev) => {
        if (prev.entries.includes(clean)) return prev;
        return { ...prev, entries: [...prev.entries, clean] };
      });
      showToast(`${clean} به قرعه‌کشی اضافه شد.`, 'info');
    },
    [session.isDemo, showToast]
  );

  const drawRaffleWinner = useCallback(
    async (chosenWinner?: string | string[]) => {
      if (!session.isDemo) {
        if (!raffle.active || !raffle.serverId) return;
        const res = await channelPost('/raffles/' + raffle.serverId + '/draw');
        if (!res.ok || !res.data?.item?.winner_username) {
          showToast(res.error || 'انتخاب برنده انجام نشد.', 'error');
          return;
        }
        chosenWinner = res.data.item.winners?.map((w:any) => w.username) || res.data.item.winner_username;
      }
      if (raffle.entries.length === 0) {
        showToast('هنوز شرکت‌کننده‌ای ثبت نشده است.', 'error');
        return;
      }

      const previouslyWonSet = new Set(raffle.winnerHistory.map((h) => h.username));
      let pool = raffle.excludePreviousWinners
        ? raffle.entries.filter((entry) => !previouslyWonSet.has(entry))
        : [...raffle.entries];

      const explicitList = Array.isArray(chosenWinner)
        ? chosenWinner.filter(Boolean)
        : chosenWinner
          ? [chosenWinner]
          : [];

      if (pool.length === 0 && explicitList.length === 0) {
        showToast('همهٔ شرکت‌کننده‌ها قبلاً برنده شده‌اند.', 'error');
        return;
      }
      const targetCount =
        explicitList.length > 0
          ? explicitList.length
          : Math.min(Math.max(1, raffle.winnerCount), pool.length);
      const picked: string[] = [];

      if (explicitList.length > 0) {
        picked.push(...explicitList);
      } else {
        const remaining = [...pool];
        for (let i = 0; i < targetCount && remaining.length > 0; i += 1) {
          const weights = remaining.map((user) => {
            if (raffle.weightingMode === 'sub-2x') {
              return raffle.entryWeights?.[user] || 1;
            }
            if (raffle.weightingMode === 'points') {
              const found = leaderboard.find((l) => l.username === user);
              return found ? Math.max(1, Math.round(found.points / 3000)) : 1;
            }
            return 1;
          });
          const totalWeight = weights.reduce((a, b) => a + b, 0);
          let roll = Math.random() * totalWeight;
          let idx = 0;
          for (let j = 0; j < remaining.length; j += 1) {
            roll -= weights[j];
            if (roll <= 0) {
              idx = j;
              break;
            }
          }
          picked.push(remaining[idx]);
          remaining.splice(idx, 1);
        }
      }

      const primaryWinner = picked[0];
      const historyRecords: RaffleWinnerRecord[] = picked.map((username, idx) => ({
        id: `rw-${Date.now()}-${idx}`,
        username,
        prize: raffle.prize,
        drawnAt: 'هم‌اکنون',
        weightMode: raffle.weightingMode,
      }));

      setRaffle((prev) => ({
        ...prev,
        winner: primaryWinner,
        lastWinners: picked,
        active: false,
        entries: prev.excludePreviousWinners
          ? prev.entries.filter((e) => !picked.includes(e))
          : prev.entries,
        winnerHistory: [...historyRecords, ...prev.winnerHistory].slice(0, 20),
      }));

      setEvents((prev) => [
        {
          id: `ev-${Date.now()}`,
          type: 'raffle',
          title:
            picked.length > 1
              ? `برندگان قرعه‌کشی: ${picked.join('، ')}`
              : `برنده‌ی قرعه‌کشی: ${primaryWinner}`,
          detail: `جایزه: ${raffle.prize}`,
          timestamp: 'هم‌اکنون',
        },
        ...prev,
      ]);

      showToast(
        picked.length > 1
          ? `${toPersianDigits(picked.length)} برنده انتخاب شد: ${picked.join('، ')}`
          : `برنده‌ی قرعه‌کشی: ${primaryWinner}`,
        'success'
      );
      return primaryWinner;
    },
    [
      session.isDemo, raffle.serverId, raffle.active, leaderboard,
      raffle.entries,
      raffle.excludePreviousWinners,
      raffle.prize,
      raffle.weightingMode,
      raffle.winnerCount,
      raffle.winnerHistory,
      showToast,
    ]
  );

  const closeRaffle = useCallback(async () => {
    if (!session.isDemo) {
      if (!raffle.serverId) return;
      const res = await channelPost('/raffles/' + raffle.serverId + '/close');
      if (!res.ok) return showToast(res.error || 'قرعه‌کشی بسته نشد.', 'error');
    }
    setRaffle((prev) => ({ ...prev, active: false }));
    showToast('قرعه‌کشی بسته شد.', 'info');
  }, [session.isDemo, raffle.serverId, showToast]);

  const regenerateRaffleToken = useCallback(() => {
      if (!session.isDemo) return showToast('این عملیات فقط در حالت نمایشی فعال است و روی کانال اجرا نشد.', 'error');
    const token = `raf_obs_${Math.random().toString(36).slice(2, 10)}`;
    setRaffle((prev) => ({ ...prev, obsOverlayToken: token }));
    showToast('لینک OBS گردونه بازتولید شد.', 'info');
  }, [session.isDemo, showToast]);

  const clearRaffleHistory = useCallback(() => {
      if (!session.isDemo) return showToast('این عملیات فقط در حالت نمایشی فعال است و روی کانال اجرا نشد.', 'error');
    setRaffle((prev) => ({ ...prev, winnerHistory: [] }));
    showToast('تاریخچه‌ی برنده‌های قرعه‌کشی پاک شد.', 'info');
  }, [session.isDemo, showToast]);

  const createPoll = useCallback(
    async (question: string, options: string[]) => {
      const validOpts = options.map((o) => o.trim()).filter(Boolean);
      if (!question.trim() || validOpts.length < 2) {
        showToast('سوال نظرسنجی و حداقل ۲ گزینه وارد کنید.', 'error');
        return false;
      }
      let serverId;
      if (!session.isDemo) {
        const res = await channelPost('/polls', { question, options: validOpts });
        if (!res.ok || !res.data?.item?.id) {
          showToast(res.error || 'نظرسنجی شروع نشد.', 'error');
          return false;
        }
        serverId = String(res.data.item.id);
      }
      setPoll({
        serverId, active: true,
        question: question.trim(),
        command: '!رای',
        options: validOpts.map((label, idx) => ({
          id: `opt-${Date.now()}-${idx}`,
          label,
          votes: 0,
        })),
      });
      showToast('نظرسنجی جدید در چت فعال شد.', 'success');
      return true;
    },
    [session.isDemo, showToast]
  );

  const votePollOption = useCallback((optionId: string) => {
      if (!session.isDemo) return showToast('این عملیات فقط در حالت نمایشی فعال است و روی کانال اجرا نشد.', 'error');
    setPoll((prev) => ({
      ...prev,
      options: prev.options.map((o) =>
        o.id === optionId ? { ...o, votes: o.votes + 1 } : o
      ),
    }));
  }, [session.isDemo, showToast]);

  const closePoll = useCallback(async () => {
    if (!session.isDemo) {
      if (!poll.serverId) return;
      const res = await channelPost('/polls/' + poll.serverId + '/close');
      if (!res.ok) return showToast(res.error || 'نظرسنجی بسته نشد.', 'error');
      if (res.data?.item?.options) setPoll(prev => ({ ...prev, options: res.data.item.options.map((o: any) => ({ ...o, id: String(o.index) })) }));
    }
    setPoll((prev) => ({ ...prev, active: false }));
    showToast('نظرسنجی پایان یافت.', 'info');
  }, [poll.serverId, session.isDemo, showToast]);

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

  const nowPlayingDurationSec = useMemo(() => {
    if (!nowPlaying) return 0;
    return nowPlaying.durationSec ?? parseDurationToSeconds(nowPlaying.duration);
  }, [nowPlaying]);

  const skipSong = useCallback(async () => {
    if (!session.isDemo) {
      const result = await channelPost('/songs/control', { action: 'skip' });
      if (!result.ok || !result.data?.view) return showToast(result.error || 'تغییر آهنگ انجام نشد.', 'error');
      const current = result.data.view.current;
      setNowPlaying(current ? { id: String(current.id), title: current.title, artist: current.channel_title || '',
        requestedBy: current.requested_by || '', duration: '', durationSec: current.duration_sec, coverTone: '#2A5C42' } : null);
      return;
    }
    setSongQueue((prev) => {
      const [nextUp, ...rest] = prev;
      setNowPlaying(nextUp ?? null);
      setSongElapsedSec(0);
      setSongPlaying(Boolean(nextUp));
      return rest;
    });
    showToast('آهنگ بعدی در حال پخش است.', 'info');
  }, [session.isDemo, showToast]);

  useEffect(() => {
    // The preview clock is not the real SongPlayer. Don't wake the whole
    // context each second on public pages or token-only browser docks.
    if (!session.isDemo || !hasActiveSession || page !== 'songs' ||
        !nowPlaying || !songPlaying || nowPlayingDurationSec <= 0) return;
    const timer = window.setInterval(() => {
      if (document.hidden) return;
      setSongElapsedSec((prev) => {
        if (prev + 1 >= nowPlayingDurationSec) {
          window.setTimeout(() => {
            setSongQueue((qPrev) => {
              const [nextUp, ...rest] = qPrev;
              setNowPlaying(nextUp ?? null);
              setSongPlaying(Boolean(nextUp));
              return rest;
            });
          }, 0);
          return 0;
        }
        return prev + 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [nowPlaying, nowPlayingDurationSec, songPlaying, session.isDemo, hasActiveSession, page]);

  const seekSong = useCallback(
    (sec: number) => {
      const clamped = Math.max(0, Math.min(nowPlayingDurationSec || 1, Math.round(sec)));
      setSongElapsedSec(clamped);
    },
    [nowPlayingDurationSec]
  );

  const addSong = useCallback(
    (titleRaw: string, artistRaw: string, requestedBy = 'استریمر', urlRaw?: string) => {
      const trimmed = titleRaw.trim();
      if (!trimmed) {
        showToast('نام آهنگ یا لینک یوتیوب را وارد کنید.', 'error');
        return;
      }
      let derivedTitle = trimmed;
      let derivedUrl = urlRaw?.trim();
      if (/^https?:\/\//i.test(trimmed)) {
        derivedUrl = trimmed;
        try {
          const parsed = new URL(trimmed);
          const v = parsed.searchParams.get('v');
          derivedTitle = v ? `آهنگ یوتیوب (${v})` : parsed.hostname.replace(/^www\./, '');
        } catch {
          derivedTitle = 'لینک آهنگ درخواستی';
        }
      }
      const next: SongItem = {
        id: `song-${Date.now()}`,
        title: derivedTitle,
        artist: artistRaw.trim() || 'درخواستی چت',
        requestedBy,
        duration: '۰۳:۲۴',
        durationSec: 204,
        url: derivedUrl,
        coverTone: 'from-[#2A5C42]/35 to-[#8B7CF6]/30',
      };
      if (!nowPlaying) {
        setNowPlaying(next);
        setSongElapsedSec(0);
        setSongPlaying(true);
      } else {
        setSongQueue((prev) => [...prev, next]);
      }
      showToast(`«${next.title}» به صف پخش اضافه شد.`, 'success');
    },
    [nowPlaying, showToast]
  );

  const playSongNow = useCallback(
    (id: string) => {
      const target = songQueue.find((s) => s.id === id);
      if (!target) return;
      setSongQueue((prev) => {
        const rest = prev.filter((s) => s.id !== id);
        return nowPlaying ? [nowPlaying, ...rest] : rest;
      });
      setNowPlaying(target);
      setSongElapsedSec(0);
      setSongPlaying(true);
      showToast(`پخش «${target.title}» شروع شد.`, 'success');
    },
    [nowPlaying, showToast, songQueue]
  );

  const moveSongInQueue = useCallback((id: string, direction: 'up' | 'down') => {
    setSongQueue((prev) => {
      const idx = prev.findIndex((s) => s.id === id);
      if (idx === -1) return prev;
      const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (targetIdx < 0 || targetIdx >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(idx, 1);
      copy.splice(targetIdx, 0, moved);
      return copy;
    });
  }, []);

  const stopPlayback = useCallback(() => {
    setNowPlaying(null);
    setSongPlaying(false);
    setSongElapsedSec(0);
    showToast('پخش آهنگ متوقف و ویجت پخش بسته شد.', 'info');
  }, [showToast]);

  const removeSong = useCallback(
    (id: string) => {
      if (nowPlaying?.id === id) {
        skipSong();
        return;
      }
      setSongQueue((prev) => prev.filter((s) => s.id !== id));
      showToast('آهنگ از صف حذف شد.', 'info');
    },
    [nowPlaying?.id, showToast, skipSong]
  );

  const updateDonationGoal = useCallback(
    async (title: string, targetAmount: number) => {
      if (!title.trim() || targetAmount <= 0) {
        showToast('عنوان و مبلغ هدف معتبر وارد کنید.', 'error');
        return;
      }
      title = title.trim();
      if (!session.isDemo) {
        const res = await patoghApi.postSetup({ donofaGoalTitle: title, donofaGoalTarget: targetAmount });
        const saved = res.data?.donation_settings;
        if (!res.ok || !res.data?.ok || !saved?.goal_target) {
          showToast(res.error || 'هدف ذخیره نشد.', 'error');
          return;
        }
        title = saved.goal_title;
        targetAmount = saved.goal_target;
      }
      setDonationGoal(prev => ({ ...prev, title, targetAmount }));
      appendAudit(`هدف دونیت را به «${title.trim()}» تغییر داد`);
      showToast('هدف دونیت به‌روزرسانی شد.', 'success');
    },
    [appendAudit, session.isDemo, showToast]
  );

  const setDonationPlatform = useCallback(
    async (platform: DonationPlatform) => {
      if (!session.isDemo) {
        const res = await requestApi<any>('/api/donations/settings', { method: 'PUT', body: JSON.stringify({ platform }) });
        if (!res.ok || res.data?.platform !== platform) {
          showToast(res.error || 'درگاه ذخیره نشد.', 'error');
          return;
        }
      }
      setDonationGoal((prev) => ({ ...prev, platform }));
      showToast('درگاه فعال دونیت تغییر کرد.', 'info');
    },
    [session.isDemo, showToast]
  );

  const submitDonofaApiKey = useCallback(
    async (apiKey: string) => {
      const trimmed = apiKey.trim().replace(/^Api\s+/i, '');
      if (!trimmed) {
        showToast('کلید خام دونوفا نمی‌تواند خالی باشد.', 'error');
        return false;
      }
      let status: DonationGoal['donofaStatus'] = 'connected';
      if (!session.isDemo) {
        const res = await patoghApi.postSetup({ donofaApiKey: trimmed });
        if (!res.ok || !res.data?.ok || !res.data.has_key) {
          showToast(res.error || 'کلید ذخیره نشد.', 'error');
          return false;
        }
        if (res.data.donofa_status?.status !== 'connected') status = 'pending';
        if (res.data.warning) {
          status = 'goal_not_found';
          showToast(res.data.warning, 'info');
        }
      }
      setDonationGoal((prev) => ({
        ...prev,
        hasApiKeyConfigured: true,
        donofaStatus: status,
      }));
      setConnections((prev) => ({ ...prev, donofaConnected: true }));
      setOnboarding((prev) => ({ ...prev, donationConnected: true }));
      showToast('کلید دونوفا ثبت شد.', 'success');
      return true;
    },
    [session.isDemo, showToast]
  );

  const submitReymitToken = useCallback(
    async (token: string) => {
      const trimmed = token.trim();
      if (!trimmed) {
        showToast('توکن ریمیت نمی‌تواند خالی باشد.', 'error');
        return false;
      }
      if (!session.isDemo) {
        const res = await patoghApi.postSetup({ reymitToken: trimmed });
        if (!res.ok || !res.data?.ok || !res.data.has_token) {
          showToast(res.error || 'توکن ریمیت ذخیره نشد.', 'error');
          return false;
        }
      }
      setDonationGoal((prev) => ({ ...prev, hasReymitTokenConfigured: true }));
      setConnections((prev) => ({ ...prev, reymitConnected: true }));
      setOnboarding((prev) => ({ ...prev, donationConnected: true }));
      showToast('کلید ریمیت ثبت شد.', 'success');
      return true;
    },
    [session.isDemo, showToast]
  );

  const syncDonofaNow = useCallback(async () => {
    if (!session.isDemo) {
      const init = (window as any).Telegram?.WebApp?.initData;
      if (!init && donationGoal.platform !== 'donofa') {
        const result = await channelPost('/reymit/sync');
        if (!result.ok || !result.data?.reymit_status?.configured || result.data.reymit_status.error) {
          return showToast(result.error || 'همگام‌سازی ریمیت تأیید نشد.', 'error');
        }
        const g = result.data.goal;
        if (donationGoal.platform === 'reymit') {
          const snapshot=await patoghApi.getDonations();
          if(!snapshot.ok||!Array.isArray(snapshot.data?.items))return showToast('فهرست ریمیت پس از همگام‌سازی خوانده نشد.', 'error');
          setDonations(mapDonations(snapshot.data.items,snapshot.data.stream?.started_at));
          setDonationGoal(prev=>({...prev, lastSyncedAt:faTime(result.data.synced_at), ...(g ? {title:g.title || prev.title,currentAmount:g.current,targetAmount:g.target} : {})}));
          return showToast('اطلاعات ریمیت به‌روز شد.','success');
        }
      }
      const res = init ? await requestApi<any>('/api/tg/donofa/sync', {
        method: 'POST', headers: { 'X-Telegram-Init-Data': init },
      }) : await patoghApi.postSetup({ action: 'sync_donofa' });
      const goal = res.data?.goal;
      if (!res.ok || !res.data?.ok || !goal || !res.data.synced_at) {
        showToast(res.error || 'همگام‌سازی انجام نشد.', 'error');
        return;
      }
      setDonationGoal(prev => ({ ...prev, title: goal.title, targetAmount: goal.target,
        currentAmount: goal.current, lastSyncedAt: faTime(res.data.synced_at), donofaStatus: 'connected' }));
      if (init) {
        const snapshot = await miniAppApi.getBootstrap(init);
        if (snapshot.data?.status) applyMiniAppStatus(snapshot.data);
      } else {
        const snapshot = await patoghApi.getDonations();
        if (snapshot.data?.items) setDonations(mapDonations(snapshot.data.items, snapshot.data.stream?.started_at));
      }
    } else {
      const boost = 50000;
      const nowMs = Date.now();
      setDonationGoal((prev) => ({
        ...prev,
        currentAmount: prev.currentAmount + boost,
        lastSyncedAt: 'هم‌اکنون',
      }));
      setDonations((prev) => [
        {
          id: `don-${nowMs}`,
          donorName: 'کاربر_پاتوق',
          amount: boost,
          message: 'همگام‌سازی آزمایشی دونوفا',
          timestamp: 'هم‌اکنون',
          createdAtMs: nowMs,
          platform: 'donofa',
          isCurrentStream: true,
        },
        ...prev,
      ]);
      setEvents((prev) => [
        {
          id: `ev-${nowMs}`,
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
  }, [session.isDemo, showToast, donationGoal.platform, applyMiniAppStatus]);

  const resetCurrentStreamDonations = useCallback(() => {
    setDonations((prev) => prev.map((d) => ({ ...d, isCurrentStream: false })));
    showToast('لیست دونیت‌های این استریم برای شروع استریم جدید صفر شد.', 'info');
  }, [showToast]);

  const addDemoDonation = useCallback(
    (
      donorName: string,
      amount: number,
      message: string,
      platform: 'donofa' | 'reymit' = 'donofa'
    ) => {
      if (!donorName.trim() || amount <= 0) return;
      const nowMs = Date.now();
      setDonations((prev) => [
        {
          id: `don-${nowMs}`,
          donorName: donorName.trim(),
          amount,
          message: message.trim() || 'حمایت از استریم پاتوق',
          timestamp: 'هم‌اکنون',
          createdAtMs: nowMs,
          platform,
          isCurrentStream: true,
        },
        ...prev,
      ]);
      setDonationGoal((prev) => ({
        ...prev,
        currentAmount: prev.currentAmount + amount,
        lastSyncedAt: 'هم‌اکنون',
      }));
      showToast(`دونیت ${formatToman(amount)} از ${donorName.trim()} ثبت شد.`, 'success');
    },
    [showToast]
  );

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
    async (username: string, canEditCommands: boolean, canManageRaffle: boolean, permissions?:Record<string,boolean>, existingId?:string) => {
      const clean = username.trim().replace(/^@/, '');
      if (!clean) {
        showToast('نام کاربری مدیر را وارد کنید.', 'error');
        return false;
      }
      if (!existingId && session.isDemo && moderators.some((m) => m.username.toLowerCase() === clean.toLowerCase())) {
        showToast('این کاربر از قبل مدیر است.', 'error');
        return false;
      }
      const nextMod: ModeratorItem = {
        id: existingId || `mod-${Date.now()}`, permissions,
        username: clean,
        addedAt: 'امروز',
        canEditCommands,
        canManageRaffle,
        canManagePoints: true,
      };
      if (!session.isDemo) {
        const res = existingId
          ? await requestApi<any>('/api/moderators/'+encodeURIComponent(existingId)+'/access',{method:'POST',body:JSON.stringify({permissions})})
          : await patoghApi.addModerator({ username: clean, canEditCommands, canManageRaffle, permissions });
        if (!res.ok || (!existingId && !res.data?.kick_user_id)) {
          showToast(res.error || 'ثبت مدیر تأیید نشد.', 'error');
          return false;
        }
        const read = await patoghApi.getModerators();
        if (!read.ok || !read.data?.items?.some((m: any) => String(m.kick_user_id) === String(existingId || res.data?.kick_user_id) && Object.entries(permissions||{}).every(([key,val])=>m.permissions?.[key]===val) && !!m.edit_commands === canEditCommands && !!m.manage_raffle === canManageRaffle)) {
          showToast('بازخوانی فهرست مدیران تأیید نشد.', 'error');
          return false;
        }
        setModerators(mapModerators(read.data.items));
      } else setModerators((prev) => [nextMod, ...prev.filter(m=>m.id!==existingId)]);
      appendAudit(`${clean} را به عنوان مادریتور اضافه کرد`);
      showToast(`${clean} با مجوزهای انتخابی ثبت شد.`, 'success');
      return true;
    },
    [appendAudit, moderators, session.isDemo, showToast]
  );

  const removeModerator = useCallback(
    async (id: string) => {
      if (!session.isDemo) {
        const res = await patoghApi.removeModerator(id);
        if (!res.ok) return showToast(res.error || 'حذف مدیر انجام نشد.', 'error');
        const read = await patoghApi.getModerators();
        if (!read.ok || !Array.isArray(read.data?.items) || read.data.items.some((m: any) => String(m.kick_user_id) === id))
          return showToast('حذف مدیر تأیید نشد.', 'error');
        setModerators(mapModerators(read.data.items));
      } else setModerators((prev) => prev.filter((m) => m.id !== id));
      appendAudit('یک مادریتور را از لیست حذف کرد');
      showToast('دسترسی مدیر حذف شد.', 'info');
    },
    [appendAudit, session.isDemo, showToast]
  );

  const liveWeb = !loadingSession && session.authenticated && !session.isDemo &&
    webChannel?.slug === session.channel && !['admin', 'obs-monitor', 'raffle-overlay', 'miniapp'].includes(page);
  useEffect(() => {
    if (!liveWeb || page !== 'dashboard') return;
    let stopped = false;
    let busy = false;
    const refresh = async () => {
      if (busy || document.hidden) return;
      busy = true;
      const result = await requestApi<Pick<ConnectionStatus, 'card'>>('/api/dashboard/connections', { cache: 'no-store' });
      busy = false;
      const card = result.data?.card;
      if (!stopped && result.ok && Array.isArray(card)) setConnections(prev => ({ ...prev, card }));
    };
    void refresh();
    const timer = window.setInterval(refresh, 30000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      stopped = true;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [liveWeb, page, session.channel]);
  // These views include data outside the cockpit stream. Keep the live
  // counters when refreshing historical charts and skip hidden tabs.
  useEffect(() => {
    if (!liveWeb) return;
    let stopped = false;
    const timer = setInterval(async () => {
      if (document.hidden) return;
      const board = page === 'points' || (page === 'public' && publicTab === 'leaderboard' && !new URLSearchParams(location.search).has('channel'));
      const [notes, report, dash] = await Promise.all([
        patoghApi.getNotifications(),
        page === 'reports' || page === 'dashboard' ? patoghApi.getReports() : null,
        board ? patoghApi.getDashboard() : null,
      ]);
      if (stopped) return;
      const items = mapNotifications(notes.data);
      if (items) setNotifications(items);
      if (dash) setBoardUnavailable(!dash.ok || !dash.data);
      if (dash?.data?.leaderboard) setLeaderboard(mapLeaderboard(dash.data.leaderboard));
      if (report) setReportsUnavailable(!report.ok);
      if (report?.data?.stats) {
        setReports(withLiveCounters(mapReports(report.data.stats), liveCounters.current));
      }
    }, 30000);
    return () => { stopped = true; clearInterval(timer); };
  }, [liveWeb, page, publicTab]);
  useEffect(() => {
    if (!liveWeb || !webChannel?.owner || connections.chatroomId) return;
    const controller = new AbortController();
    let retry: ReturnType<typeof setTimeout>;
    async function connect(channel: NonNullable<typeof webChannel>, first: boolean) {
      try {
        const chatroomId = await discoverRoom(channel, controller.signal);
        if (!controller.signal.aborted) setConnections(prev => ({ ...prev, chatroomId }));
      } catch {
        if (controller.signal.aborted) return;
        if (first) retry = setTimeout(() => void connect(channel, false), 13000);
        else showToast('اتصال خودکار چت تأیید نشد. در بخش اتصالات، شناسهٔ اتاق را دستی ثبت کنید.', 'error');
      }
    }
    void connect(webChannel, true);
    return () => { controller.abort(); clearTimeout(retry); };
  }, [liveWeb, webChannel, connections.chatroomId, showToast]);

  // Public counts can be unavailable from the server region even with
  // a connected room. Retry from the broadcaster's browser on a slow cadence.
  useEffect(() => {
    if (!liveWeb || !webChannel?.owner || !connections.chatroomId) return;
    const controller = new AbortController();
    const refresh = () => {
      if (!document.hidden) void discoverRoom(webChannel, controller.signal, true).catch(() => {});
    };
    const first = window.setTimeout(refresh, 12000);
    const timer = window.setInterval(refresh, 310000);
    return () => {controller.abort(); clearTimeout(first); clearInterval(timer);};
  }, [liveWeb, webChannel, connections.chatroomId]);

  const saveChatroomSetup = useCallback(
    async (chatroomId: string) => {
      const clean = chatroomId.trim();
      if (!clean) return showToast('شناسهٔ اتاق چت را وارد کنید.', 'error');
      if (!session.isDemo) {
        if (!liveWeb || !webChannel) return showToast('اطلاعات کانال در دسترس نیست. صفحه را تازه کنید.', 'error');
        try { await saveRoom(webChannel, clean); }
        catch (error) { return showToast((error as Error).message, 'error'); }
      }
      setConnections(prev => ({ ...prev, chatroomId: clean }));
      showToast('شناسهٔ اتاق چت ذخیره شد.', 'success');
    },
    [session.isDemo, liveWeb, webChannel, showToast]
  );

  const rotateMonitorToken = useCallback(async () => {
    if (session.isDemo) {
      const nextToken = `mon_priv_${Math.random().toString(36).slice(2, 12)}`;
      setConnections((prev) => ({ ...prev, obsMonitorToken: nextToken }));
      showToast('لینک مانیتور خصوصی چرخانده شد و لینک قبلی از کار افتاد.', 'info');
      return;
    }
    // Real rotate on the server (batch 28): the old local-only fake token
    // never existed server-side, so the dock hung on «در حال بارگذاری».
    const res = await patoghApi.rotateMonitorToken();
    const token = res.data?.token || (res.data?.url ? String(res.data.url).split('token=')[1] : '');
    if (res.ok && token) {
      setConnections((prev) => ({ ...prev, obsMonitorToken: token }));
      showToast('لینک مانیتور خصوصی چرخانده شد و لینک قبلی از کار افتاد.', 'success');
    } else {
      showToast('چرخاندن لینک داک ناموفق بود؛ دوباره تلاش کنید.', 'error');
    }
  }, [session.isDemo, showToast]);

  const sendTelegramTest = useCallback(
    async () => {
      if (!session.isDemo) {
        const res = await patoghApi.postSetup({ action: 'test_telegram' });
        if (!res.ok || !res.data?.ok || !res.data.sent_at) {
          showToast(res.error || 'ارسال پیام آزمایشی ناموفق بود.', 'error');
          return;
        }
        setConnections(prev => ({ ...prev, telegramConnected: true }));
        setTelegramConfig(prev => ({ ...prev, connected: true }));
        showToast('پیام آزمایشی به چت متصل ارسال شد.', 'success');
        return;
      }
      showToast('در پیش‌نمایش، پیامی به تلگرام فرستاده نمی‌شود.', 'info');
    },
    [session.isDemo, showToast]
  );

  const confirmTelegramLink = useCallback((connected = true) => {
    setConnections(prev => ({ ...prev, telegramConnected: connected }));
    setTelegramConfig(prev => ({ ...prev, connected }));
  }, []);

  const updateTelegramConfig = useCallback(
    async (patch: Partial<TelegramConfig>) => {
      if (!session.isDemo) {
        const init = (window as any).Telegram?.WebApp?.initData;
        const res = await requestApi<any>((init ? '/api/tg' : '/api') + '/telegram/preferences', {
          method: 'PUT', headers: init ? { 'X-Telegram-Init-Data': init } : {}, body: JSON.stringify(patch),
        });
        if (!res.ok || !res.data?.ok || !res.data.preferences) {
          showToast(res.error || 'تنظیمات تلگرام ذخیره نشد.', 'error');
          return false;
        }
        const read = init ? await miniAppApi.getBootstrap(init) : await patoghApi.getTelegram();
        const saved = init ? read.data?.telegram_preferences : read.data?.preferences;
        if (!read.ok || (init && read.data?.channel?.id !== miniSession.channel) ||
            !saved || !Object.entries(patch).every(([key, value]) => saved[key] === value)) {
          showToast(read.error || 'ذخیرهٔ تنظیمات تلگرام تأیید نشد. دوباره تلاش کنید.', 'error');
          return false;
        }
        patch = saved;
      }
      setTelegramConfig(prev => ({ ...prev, ...patch }));
      showToast(session.isDemo ? 'تنظیمات پیش‌نمایش تغییر کرد.' : 'تنظیمات تلگرام ذخیره شد.', 'success');
      return true;
    }, [session.isDemo, showToast]
  );

  const updateSettings = useCallback(
    async (next: BotSettings) => {
      const fail = (message: string) => { showToast(message, 'error'); return false; };
      if (!session.isDemo && (window as any).Telegram?.WebApp?.initData) {
        const key = (['botEnabled', 'donationThanksEnabled', 'welcomeEnabled'] as const)
          .find(k => next[k] !== settings[k]);
        if (!key) return fail('گزینهٔ معتبری برای تغییر انتخاب نشد.');
        const result = await channelPost('/quick-settings', { [key]: next[key] });
        if (!result.ok || result.data?.settings?.[key] !== next[key])
          return fail(result.error || 'ذخیرهٔ تنظیمات سریع تأیید نشد.');
        setSettings(prev => ({ ...prev, ...result.data.settings }));
        return true;
      }
      if (!session.isDemo) {
        if (!webChannel || !liveWeb) return fail('اطلاعات کانال بارگذاری نشده است. صفحه را تازه کنید.');
        const res = await patoghApi.postSetup({ channel_id: webChannel.id, settings: next });
        if (!res.ok || !res.data?.ok || !res.data.settings)
          return fail(res.error || 'ذخیرهٔ تنظیمات تأیید نشد.');
        const read = await requestApi<any>('/api/me', { cache: 'no-store' });
        if (!read.ok || read.data?.channel?.id !== webChannel.id || !read.data?.settings ||
            read.data.settings_error || JSON.stringify(settingsFromServer(read.data)) !== JSON.stringify(settingsFromServer(res.data)))
          return fail(read.error || 'بازخوانی تنظیمات با ذخیره مطابقت ندارد. صفحه را تازه کنید.');
        next = settingsFromServer(read.data);
      }
      if (!session.isDemo) {
        setSettings(next);
        const catalog = await requestApi<any>('/api/commands/builtins');
        if (Array.isArray(catalog.data?.items)) setBuiltinCommands(mapBuiltins(catalog.data.items));
        else showToast('فهرست دستورهای شبکه‌های اجتماعی به‌روز نشد.', 'error');
        showToast('تنظیمات ذخیره و بازخوانی شد.', 'success');
        return true;
      }
      const generatedSocials = buildSocialCommands(next.socials);
      setSettings(next);
      setCustomCommands((prev) => {
        const withoutOldSocials = prev.filter((c) => !c.id.startsWith('social-'));
        return [...generatedSocials, ...withoutOldSocials];
      });
      appendAudit('تنظیمات عمومی پاتوق‌بات و شبکه‌های اجتماعی را ذخیره کرد');
      showToast(
        generatedSocials.length > 0
          ? `تنظیمات ذخیره شد و ${toPersianDigits(generatedSocials.length)} دستور شبکه اجتماعی ساخته شد.`
          : 'تنظیمات ربات ذخیره شد.',
        'success'
      );
      return true;
    },
    [appendAudit, session.isDemo, showToast, webChannel, liveWeb, settings]
  );

  const restoreSettingsJson = useCallback(
    async (rawJson: string): Promise<boolean> => {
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
        return await updateSettings(merged);
      } catch {
        showToast('خطا در خواندن فایل JSON پشتیبان.', 'error');
        return false;
      }
    },
    [settings, showToast, updateSettings]
  );

  const markAllNotificationsRead = useCallback(async () => {
    if (!session.isDemo) {
      const res = await patoghApi.markNotificationsRead();
      if (!res.ok || !res.data?.ok) return showToast(res.error || 'وضعیت اعلان‌ها ذخیره نشد.', 'error');
    }
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  }, [session.isDemo, showToast]);

  const updateObsDockConfig = useCallback((patch: Partial<ObsDockConfig>) => {
    setObsDockConfig((prev) => {
      const next = { ...prev, ...patch };
      if (typeof window !== 'undefined') {
        try {
          const raw=JSON.stringify(next);
          window.localStorage.setItem('patogh_obs_dock_config',raw);
          if(window.localStorage.getItem('patogh_obs_dock_config')!==raw)throw Error();
        } catch {
          showToast('تنظیمات داک در مرورگر ذخیره نشد.', 'error');
        }
      }
      return next;
    });
  }, []);

  const socialStats = useMemo<SocialAccountStat[]>(() => {
    const platformDefs: Array<{ key: keyof SocialLinks; label: string }> = [
      { key: 'instagram', label: 'اینستاگرام' },
      { key: 'telegram', label: 'تلگرام' },
      { key: 'youtube', label: 'یوتیوب' },
      { key: 'x', label: 'ایکس (توییتر)' },
      { key: 'discord', label: 'دیسکورد' },
      { key: 'twitch', label: 'توییچ' },
    ];

    const kickStat: SocialAccountStat = {
      id: 'soc-kick',
      platform: 'kick',
      label: 'کانال استریم',
      handleOrUrl: session.channel,
      followersCount: backendReachable && reports.today.followers != null ? reports.today.followers : null,
      recentDelta: backendReachable && reports.today.followersDelta ? reports.today.followersDelta : null,
      updatedAt: reports.followersUpdatedAt ? faTime(reports.followersUpdatedAt) : null,
      status: backendReachable && reports.today.followers != null ? 'synced' : 'unavailable',
    };

    const configuredPlatforms: SocialAccountStat[] = platformDefs.map((def) => {
      const raw = settings.socials[def.key].trim();
      if (!raw) {
        return {
          id: `soc-${def.key}`,
          platform: def.key,
          label: def.label,
          handleOrUrl: '',
          followersCount: null,
          recentDelta: null,
          updatedAt: null,
          status: 'not_configured',
        };
      }
      const apiItem = socialApiStats.find((n: any) => n.key === def.key);
      if (apiItem && apiItem.stats_available && typeof apiItem.followers === 'number') {
        return {
          id: `soc-${def.key}`, platform: def.key, label: def.label, handleOrUrl: raw,
          followersCount: apiItem.followers, recentDelta: apiItem.stats_text || null,
          updatedAt: apiItem.fetched_at ? faTime(apiItem.fetched_at) : null, status: 'synced' as const,
        };
      }
      // Honest availability: never fabricate external social follower counts
      return {
        id: `soc-${def.key}`,
        platform: def.key,
        label: def.label,
        handleOrUrl: raw,
        followersCount: null,
        recentDelta: null,
        updatedAt: null,
        status: 'unavailable',
      };
    });

    return [kickStat, ...configuredPlatforms];
  }, [backendReachable, reports.followersUpdatedAt, reports.today.followers, reports.today.followersDelta, session.channel, settings.socials, socialApiStats]);

  useEffect(() => {
    if (!liveWeb) return;
    let stopped = false;
    async function sync() {
      if (document.hidden) return;
      const res = await patoghApi.getSocialStats();
      if (!stopped) setSocialApiStats(res.data?.items || []);
    }
    void sync();
    const timer = window.setInterval(sync, 60000);
    document.addEventListener('visibilitychange', sync);
    return () => { stopped = true; clearInterval(timer); document.removeEventListener('visibilitychange', sync); };
  }, [liveWeb, settings.socials]);

  const refreshSocialStats = useCallback(async () => {
    const res = await patoghApi.getSocialStats(true);
    if (res.ok && Array.isArray(res.data?.items)) {
      setSocialApiStats(res.data.items);
      showToast('آمار شبکه‌های اجتماعی از سرور به‌روزرسانی شد.', 'success');
    } else {
      showToast('به‌روزرسانی آمار ممکن نشد؛ پلتفرم‌های بدون آمار صادقانه «در دسترس نیست» می‌مانند.', 'info');
    }
  }, [showToast]);

  const refreshAdminAuthStatus = useCallback(async () => {
    const res = await adminAuthApi.getStatus();
    if (res.ok && res.data) {
      setAdminAuthStatus(res.data);
    }
  }, []);

  const verifyAdminKey = useCallback(
    async (key: string, totpCode = ''): Promise<boolean> => {
      setAdminAuthBusy(true);
      setAdminAuthError(null);
      const res = await adminAuthApi.verifyKey(key, totpCode);
      setAdminAuthBusy(false);
      if (res.ok && res.data?.token) {
        setAdminSessionToken(res.data.token);
        await refreshAdminAuthStatus();
        showToast('ورود به پنل محرمانه‌ی ادمین تایید شد.', 'success');
        return true;
      }
      const msg = res.error || 'کلید ادمین معتبر نیست.';
      setAdminAuthError(msg);
      showToast(msg, 'error');
      return false;
    },
    [refreshAdminAuthStatus, showToast]
  );

  const claimAdminKey = useCallback(
    async (key: string): Promise<boolean> => {
      setAdminAuthBusy(true);
      setAdminAuthError(null);
      const res = await adminAuthApi.claimKey(key);
      setAdminAuthBusy(false);
      if (res.ok && res.data?.token) {
        setAdminSessionToken(res.data.token);
        await refreshAdminAuthStatus();
        showToast('کلید ادمین با موفقیت ثبت و ورود انجام شد.', 'success');
        return true;
      }
      const msg = res.error || 'امکان ثبت کلید ادمین وجود نداشت.';
      setAdminAuthError(msg);
      showToast(msg, 'error');
      return false;
    },
    [refreshAdminAuthStatus, showToast]
  );

  const logoutAdmin = useCallback(async () => {
    await adminAuthApi.logout(adminSessionToken);
    setAdminSessionToken(null);
    setAdminDataSource('fallback');
    setAdminOverviewApi(null);
    setAdminStreamers([]);
    setDirectoryStreamers([]);
    setAdminLogs([]);
    setTickets([]);
    setBugReports([]);
    setAdminBotAccountConnected(false);
    setAdminViewingChannel(null);
    showToast('از پنل محرمانه‌ی ادمین خارج شدید.', 'info');
  }, [adminSessionToken, showToast]);

  const toggleYaldaTheme = useCallback(async () => {
    const next = !yaldaEnabled;
    // Server flag yalda_theme via /admin/api/flags; flip only on server OK.
    if (!adminSessionToken) {
      showToast('برای تغییر تم یلدا ابتدا با کلید ادمین وارد شوید.', 'error');
      return;
    }
    const res = await adminAuthApi.setYaldaStatus(next, adminSessionToken);
    if (!res.ok) {
      showToast(res.error || 'تغییر وضعیت تم یلدا تایید نشد.', 'error');
      return;
    }
    const check=await adminAuthApi.getYaldaStatus();
    if (!check.ok || check.data?.enabled!==next) {
      showToast(check.error||'وضعیت فعلی تم با درخواست شما مطابقت ندارد. بازهٔ نمایش یلدا را بررسی کنید.', 'error');
      return;
    }
    setYaldaEnabled(check.data.enabled);
    showToast(
      next ? 'تم موقت شب یلدا در سراسر سایت فعال شد.' : 'تم موقت شب یلدا کاملاً غیرفعال شد.',
      next ? 'success' : 'info'
    );
  }, [adminSessionToken, showToast, yaldaEnabled]);

  const adminOverview = useMemo<AdminOverviewPayload>(() => {
    if (adminDataSource !== 'live' || !adminOverviewApi) {
      return { totalStreamers: null, liveChannels: null, proChannels: null,
        messagesToday: null, commandsToday: null,
        donationsTodayCount: null, donationsTodayTotal: null,
        openTickets: null, newBugs: null,
        botAccountConnected: adminBotAccountConnected, checkedAt: '—' };
    }
    return {
      ...adminOverviewApi,
      donationsTodayCount: adminOverviewApi.donationsTodayCount ?? null,
      donationsTodayTotal: adminOverviewApi.donationsTodayTotal ?? null,
      botAccountConnected: adminBotAccountConnected,
    };
  }, [adminBotAccountConnected, adminDataSource, adminOverviewApi]);

  const refreshAdminData = useCallback(async () => {
    if (!adminSessionToken) return;
    setAdminLoading(true);
    setAdminError(null);
    const [ovRes, strRes, tkRes, bugRes, dirRes, logRes, botRes, yaldaRes] = await Promise.all([
      adminApi.fetchOverview(adminSessionToken),
      adminApi.listStreamers('', adminSessionToken),
      adminApi.listTickets(adminSessionToken),
      adminApi.listBugReports(adminSessionToken),
      adminApi.listDirectory(adminSessionToken),
      adminApi.listLogs(adminSessionToken),
      adminApi.getBotAccountStatus(adminSessionToken),
      adminAuthApi.getYaldaStatus(),
    ]);

    if (yaldaRes.ok && yaldaRes.data) {
      setYaldaEnabled(Boolean(yaldaRes.data.enabled));
    }

    const anyLive =
      ovRes.ok || strRes.ok || tkRes.ok || bugRes.ok || dirRes.ok || logRes.ok || botRes.ok;

    if (anyLive) {
      setAdminDataSource('live');
      if (ovRes.ok && ovRes.data) setAdminOverviewApi(ovRes.data);
      if (strRes.ok && Array.isArray(strRes.data)) setAdminStreamers(strRes.data);
      if (tkRes.ok && Array.isArray(tkRes.data)) setTickets(tkRes.data);
      if (bugRes.ok && Array.isArray(bugRes.data)) setBugReports(bugRes.data);
      if (dirRes.ok && Array.isArray(dirRes.data)) setDirectoryStreamers(dirRes.data);
      if (logRes.ok && Array.isArray(logRes.data)) setAdminLogs(logRes.data);
      if (botRes.ok && botRes.data) setAdminBotAccountConnected(botRes.data.connected);
      if ([ovRes,strRes,tkRes,bugRes,dirRes,logRes,botRes].some(r=>!r.ok))
        setAdminError('بخشی از اطلاعات پنل خوانده نشد. موارد قبلی ممکن است به‌روز نباشند.');
    } else {
      setAdminDataSource('fallback');
      setAdminStreamers([]); setTickets([]); setBugReports([]);
      setDirectoryStreamers([]); setAdminLogs([]);
      setAdminError(ovRes.error || strRes.error || 'برای دیدن داده‌ی واقعی، با کلید ادمین وارد شوید.');
    }
    setAdminLoading(false);
  }, [adminSessionToken, showToast]);

  const adminLogin = useCallback(async (key: string) => {
    const res = await adminApi.login(key.trim());
    if (res.ok) { await refreshAdminData(); return true; }
    showToast('کلید ادمین درست نیست.', 'error');
    return false;
  }, [refreshAdminData, showToast]);

  const toggleStreamerProPlan = useCallback(
    async (id: string) => {
      const target = adminStreamers.find((s) => s.id === id);
      if (!target) return;
      const nextPlan: 'free' | 'pro' = target.plan === 'pro' ? 'free' : 'pro';
      const response = await adminApi.setStreamerPlan(id, nextPlan, adminSessionToken);
      if (!response.ok) return showToast(response.error || 'سرور درخواست را تأیید نکرد.', 'error');
      setAdminStreamers((prev) =>
        prev.map((s) => (s.id === id ? { ...s, plan: nextPlan } : s))
      );
      showToast(
        nextPlan === 'pro'
          ? `اشتراک Pro برای ${target.channel} فعال شد.`
          : `اشتراک Pro برای ${target.channel} لغو شد.`,
        'success'
      );
    },
    [adminSessionToken, adminStreamers, showToast]
  );

  const impersonateStreamer = useCallback(
    async (channel: string) => {
      const response = await adminApi.impersonateStreamer(channel, adminSessionToken);
      if (!response.ok) return showToast(response.error || 'سرور درخواست را تأیید نکرد.', 'error');
      // Reload all channel slices from the confirmed server session.
      window.history.replaceState(null, '', '/app/#/dashboard');
      window.location.reload();
    },
    [adminSessionToken, showToast]
  );

  const exitAdminView = useCallback(async () => {
    const result = await requestApi('/api/view-as/exit', {method:'POST', body:'{}'});
    if (!result.ok) return showToast(result.error || 'خروج از نمای کانال انجام نشد.', 'error');
    window.history.replaceState(null, '', '/app/#/dashboard');
    window.location.reload();
  }, [showToast]);

  const publishAdminBroadcast = useCallback(
    async (title: string, message: string, audience: AdminBroadcast['audience']) => {
      if (!title.trim() || !message.trim()) {
        showToast('عنوان و متن اعلان سراسری را بنویسید.', 'error');
        return;
      }
      const response = await adminApi.publishBroadcast(
        {
          title: title.trim(),
          message: message.trim(),
          audience,
          active: true,
        },
        adminSessionToken
      );
      if (!response.ok) return showToast(response.error || 'تغییر اعلان تأیید نشد.', 'error');
      setAdminBroadcast({
        id: `bc-${Date.now()}`,
        title: title.trim(),
        message: message.trim(),
        audience,
        active: true,
        createdAt: 'هم‌اکنون',
      });
      showToast('متن هدر سایت به‌روزرسانی شد.', 'success');
    },
    [adminSessionToken, showToast]
  );

  const deactivateAdminBroadcast = useCallback(async () => {
    const response = await adminApi.publishBroadcast(
      {
        title: adminBroadcast.title,
        message: adminBroadcast.message,
        audience: adminBroadcast.audience,
        active: false,
      },
      adminSessionToken
    );
    if (!response.ok) return showToast(response.error || 'تغییر اعلان تأیید نشد.', 'error');
    setAdminBroadcast((prev) => ({ ...prev, active: false }));
    showToast('اعلان سراسری غیرفعال شد.', 'info');
  }, [adminBroadcast.audience, adminBroadcast.message, adminBroadcast.title, adminSessionToken, showToast]);

  const dismissAdminBroadcast = useCallback(() => {
    setAdminBroadcast((prev) => ({ ...prev, active: false }));
  }, []);

  const replyToTicket = useCallback(
    async (id: string, replyText: string, status: SupportTicket['status'] = 'answered') => {
      const clean = replyText.trim();
      const response = await adminApi.updateTicketStatus(id, status, clean || undefined, adminSessionToken);
      if (!response.ok) {
        showToast(response.error, 'error');
        return false;
      }
      await refreshAdminData();
      showToast('وضعیت تیکت پشتیبانی به‌روزرسانی شد.', 'success');
      return true;
    },
    [adminSessionToken, showToast, refreshAdminData]
  );

  const markBugReviewed = useCallback(
    async (id: string) => {
      const response = await adminApi.markBugReviewed(id, adminSessionToken);
      if (!response.ok) return showToast(response.error || 'سرور درخواست را تأیید نکرد.', 'error');
      await refreshAdminData();
      showToast('گزارش باگ بررسی‌شده علامت خورد.', 'info');
    },
    [adminSessionToken, showToast, refreshAdminData]
  );

  const addDirectoryStreamer = useCallback(
    async (payload: Omit<DirectoryStreamer, 'id' | 'updatedAt'>) => {
      if (!payload.handle.trim() || !payload.displayName.trim()) {
        showToast('شناسه و نام استریمر برای دایرکتوری الزامی است.', 'error');
        return;
      }
      const result = await adminApi.addDirectoryStreamer(payload, adminSessionToken);
      if (!result.ok) return showToast(result.error || 'کانال تأیید نشد.', 'error');
      await refreshAdminData();
    },
    [adminSessionToken, showToast, refreshAdminData]
  );

  const removeDirectoryStreamer = useCallback(
    async (id: string) => {
      const response = await adminApi.removeDirectoryStreamer(id, adminSessionToken);
      if (!response.ok) return showToast(response.error || 'سرور درخواست را تأیید نکرد.', 'error');
      setDirectoryStreamers((prev) => prev.filter((d) => d.id !== id));
      showToast('استریمر از دایرکتوری حذف شد.', 'info');
    },
    [adminSessionToken, showToast]
  );

  const toggleAdminBotAccount = useCallback(async () => {
    const response = await adminApi.startBotConnect(adminSessionToken);
    if (!response.ok || !response.data?.url) return showToast(response.error || 'شروع اتصال ربات انجام نشد.', 'error');
    window.location.href = response.data.url;
  }, [adminSessionToken, showToast]);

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
      loadingSession, sessionUnavailable, hasActiveSession, reportsUnavailable, boardUnavailable,
      backendReachable,
      adminViewingChannel,
      exitAdminView,
      enterDemoMode,
      switchToModeratedChannel,
      logout,
      onboarding,
      verifyBotModOnboarding,
      dismissOnboarding,
      streamMeta,
      peakViewers,
      applyMiniAppStatus,
      refreshControlRoom,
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
      updateCustomCommand,
      toggleCustomCommand,
      deleteCustomCommand,
      toggleBuiltinCommand,
      updateBuiltinCommand,
      timers,
      addTimer,
      updateTimer,
      toggleTimer,
      deleteTimer,
      leaderboard,
      shopItems,
      addShopItem,
      updateShopItem,
      deleteShopItem,
      toggleShopItem,
      redeemShopItemTest,
      gamesReady, gameError, gameAction, queueOpen, transferUserPoints,
      triggerPointsDrop,
      prediction,
      createPrediction,
      resolvePrediction,
      viewerQueue,
      addViewerToQueue,
      pickNextViewerFromQueue,
      clearViewerQueue,
      rewardError, rewardLoading, retryRewards, channelRewards,
      addChannelReward,
      updateChannelReward,
      deleteChannelReward,
      migrateChannelReward,
      toggleChannelReward,
      updateChannelRewardSteps,
      gifTiers,
      addGifTier,
      updateGifTier,
      deleteGifTier,
      toggleGifTier,
      updateGifTierSteps,
      commitGifTierSteps,
      raffle,
      startRaffle,
      updateRaffleConfig,
      addDemoRaffleEntry,
      drawRaffleWinner,
      closeRaffle,
      regenerateRaffleToken,
      clearRaffleHistory,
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
      songElapsedSec,
      nowPlayingDurationSec,
      seekSong,
      addSong,
      playSongNow,
      moveSongInQueue,
      stopPlayback,
      removeSong,
      skipSong,
      donationGoal,
      donations,
      updateDonationGoal,
      setDonationPlatform,
      submitDonofaApiKey,
      submitReymitToken,
      syncDonofaNow,
      resetCurrentStreamDonations,
      addDemoDonation,
      widgets,
      updateWidget,
      regenerateWidgetToken,
      moderators,
      auditLog,
      addModerator,
      removeModerator,
      connections,
      obsDockConfig,
      updateObsDockConfig,
      saveChatroomSetup,
      rotateMonitorToken,
      sendTelegramTest,
      telegramConfig,
      confirmTelegramLink,
      updateTelegramConfig,
      reports,
      topDonors,
      donorState, topDonorPeriod,
      setTopDonorPeriod,
      settings,
      updateSettings,
      restoreSettingsJson,
      socialStats,
      refreshSocialStats,
      notifications,
      markAllNotificationsRead,
      serviceStatus,
      refreshServiceStatus,
      adminSessionToken,
      adminAuthenticated: Boolean(adminSessionToken),
      adminAuthStatus,
      adminAuthError,
      adminAuthBusy,
      refreshAdminAuthStatus,
      verifyAdminKey,
      claimAdminKey,
      logoutAdmin,
      yaldaEnabled,
      toggleYaldaTheme,
      adminOverview,
      adminDataSource,
      adminError,
      adminLoading,
      refreshAdminData,
      adminLogin,
      adminStreamers,
      toggleStreamerProPlan,
      impersonateStreamer,
      adminBroadcast,
      publishAdminBroadcast,
      deactivateAdminBroadcast,
      dismissAdminBroadcast,
      tickets,
      replyToTicket,
      bugReports,
      markBugReviewed,
      directoryStreamers,
      addDirectoryStreamer,
      removeDirectoryStreamer,
      adminLogs,
      adminBotAccountConnected,
      setAdminBotAccountConnected,
      toggleAdminBotAccount,
    }),
    [
      addChannelReward,
      addCustomCommand,
      addDemoDonation,
      addDemoRaffleEntry,
      addDirectoryStreamer,
      addGifTier,
      addModerator,
      addShopItem,
      addSong,
      addTimer,
      addViewerToQueue,
      adminAuthBusy,
      adminAuthError,
      adminAuthStatus,
      adminBotAccountConnected,
      adminBroadcast,
      adminDataSource,
      adminError,
      adminLoading,
      adminLogs,
      adminOverview,
      adminSessionToken,
      adminStreamers,
      adminViewingChannel,
      auditLog,
      backendReachable,
      bugReports,
      builtinCommands,
      rewardError, rewardLoading, retryRewards, channelRewards,
      chatMessages,
      claimAdminKey,
      clearRaffleHistory,
      clearViewerQueue,
      closePoll,
      closeRaffle,
      connections,
      createPoll,
      createPrediction,
      customCommands,
      deactivateAdminBroadcast,
      deleteChannelReward,
      deleteChatMessage,
      deleteCustomCommand,
      deleteGifTier,
      deleteShopItem,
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
      loadingSession, sessionUnavailable, hasActiveSession, reportsUnavailable, boardUnavailable,
      impersonateStreamer,
      leaderboard,
      logout,
      logoutAdmin,
      markAllNotificationsRead,
      markBugReviewed,
      migrateChannelReward,
      moderators,
      moveSongInQueue,
      notifications,
      nowPlaying,
      nowPlayingDurationSec,
      obsDockConfig,
      onboarding,
      page,
      paletteOpen,
      peakViewers,
      pickNextViewerFromQueue,
      playSongNow,
      poll,
      prediction,
      publicTab,
      publishAdminBroadcast,
      quickCommands,
      raffle,
      redeemShopItemTest,
      refreshAdminAuthStatus,
      refreshAdminData,
      adminLogin,
      applyMiniAppStatus,
      refreshControlRoom,
      refreshServiceStatus,
      refreshSocialStats,
      regenerateRaffleToken,
      regenerateWidgetToken,
      removeDirectoryStreamer,
      removeModerator,
      removeSong,
      replyToTicket,
      reports,
      resetCurrentStreamDonations,
      resolvePrediction,
      restoreSettingsJson,
      rotateMonitorToken,
      saveChatroomSetup,
      seekSong,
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
      socialStats,
      songElapsedSec,
      songOutputMode,
      songPlaying,
      songQueue,
      startRaffle,
      stopPlayback,
      streamMeta,
      submitDonofaApiKey,
      submitReymitToken,
      supportChatOpen,
      switchToModeratedChannel,
      syncDonofaNow,
      telegramConfig,
      theme,
      topDonors,
      donorState, topDonorPeriod,
      setTopDonorPeriod,
      tickets,
      timeoutChatUser,
      timers,
      toasts,
      toggleAdminBotAccount,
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
      toggleYaldaTheme,
      gamesReady, gameError, gameAction, queueOpen, transferUserPoints,
      triggerPointsDrop,
      triggerTestAlert,
      updateBuiltinCommand,
      updateChannelReward,
      updateChannelRewardSteps,
      updateCustomCommand,
      updateDonationGoal,
      updateGifTier,
      updateGifTierSteps,
      commitGifTierSteps,
      updateObsDockConfig,
      updateRaffleConfig,
      updateSettings,
      updateShopItem,
      updateStreamMeta,
      confirmTelegramLink,
      updateTelegramConfig,
      updateTimer,
      updateWidget,
      verifyAdminKey,
      verifyBotModOnboarding,
      viewerQueue,
      votePollOption,
      widgets,
      yaldaEnabled,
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
