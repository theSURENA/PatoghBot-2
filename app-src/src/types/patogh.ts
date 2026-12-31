export type ThemeMode = 'dark' | 'light';

export type AppPage =
  | 'landing'
  | 'login'
  | 'public'
  | 'cockpit'
  | 'assistant'
  | 'dashboard'
  | 'obs'
  | 'commands'
  | 'automations'
  | 'raids'
  | 'timers'
  | 'points'
  | 'channel-points'
  | 'gif-donations'
  | 'raffle'
  | 'songs'
  | 'donations'
  | 'widgets'
  | 'moderators'
  | 'dock'
  | 'connections'
  | 'reports'
  | 'telegram'
  | 'settings'
  | 'billing'
  | 'support'
  | 'miniapp'
  | 'admin'
  | 'obs-monitor'
  | 'raffle-overlay'
  | 'not-found';

export type PublicTab =
  | 'blog'
  | 'calendar'
  | 'pricing'
  | 'docs'
  | 'status'
  | 'leaderboard'
  | 'guide'
  | 'privacy'
  | 'terms';

export type ChatBadge = 'streamer' | 'guest' | 'mod' | 'vip' | 'sub' | 'bot' | 'og' | 'founder' | 'top_chatter' | 'verified' | 'staff' | 'sub_gifter' | 'level';

export type ChatFilter = 'all' | 'commands' | 'donations' | 'mods';

export interface ChatMessage {
  senderId?: number;
  id: string;
  username: string;
  displayName: string;
  nameColor: string;
  avatarUrl?: string;
  avatarInitials: string;
  text: string;
  timestampMs: number;
  badges: ChatBadge[];
  guestEndorsed?: boolean;
  level?: number | null;
  pinned?: boolean;
  deleted?: boolean;
  timedOutUntil?: number;
  replyTo?: {
    id?: string;
    username: string;
    text: string;
  };
  isCommand?: boolean;
  isDonationNotice?: boolean;
}

export interface StreamEvent {
  at?: number;
  id: string;
  type: 'follow' | 'sub' | 'raid' | 'donation' | 'raffle' | 'mod' | 'system';
  title: string;
  detail: string;
  timestamp: string;
  amount?: number;
}

export interface CustomCommand {
  id: string;
  trigger: string;
  response: string;
  enabled: boolean;
  cooldownSec: number;
  minMessages?: number;
  role: string;
  usageCount: number;
}

export type BuiltinGroup = 'market' | 'stream' | 'points' | 'social' | 'fun';

export interface BuiltinCommand {
  role?: string;
  id: string;
  trigger: string;
  description: string;
  example: string;
  sampleReply: string;
  group: BuiltinGroup;
  enabled: boolean;
  cooldownSec?: number;
  minMessages?: number;
}

export interface ChatTimer {
  liveOnly?: boolean;
  id: string;
  name: string;
  message: string;
  intervalMinutes: number;
  minMessages: number;
  enabled: boolean;
  lastSent?: string;
  lastSentAt?: number;
}

export interface LeaderboardUser {
  rank: number;
  username: string;
  points: number;
  watchMinutes: number;
  messagesCount: number;
  streakDays: number;
}

export type ShopCategory = 'تعامل چت' | 'بازی و چالش' | 'موسیقی و صدا' | 'ویژه و VIP';
export type ShopIconKey = 'music' | 'pin' | 'swords' | 'map' | 'mic' | 'sparkles' | 'crown' | 'gift';

export interface ShopItem {
  id: string;
  title: string;
  description: string;
  cost: number;
  enabled: boolean;
  cooldownMinutes: number;
  redemptions: number;
  category: ShopCategory;
  iconKey: ShopIconKey;
  stock: number | null; // null = نامحدود
  maxPerUser: number;
}

export interface PredictionOption {
  id: string;
  label: string;
  totalPoints: number;
  votersCount: number;
}

export interface PredictionState {
  id: string;
  title: string;
  status: 'open' | 'locked' | 'resolved';
  winnerOptionId: string | null;
  options: PredictionOption[];
}

export interface ViewerQueueItem {
  id: string;
  username: string;
  note: string;
  joinedAt: string;
}

export type ActionStepKind = 'audio' | 'video' | 'image' | 'text' | 'tts' | 'chat' | 'webhook';

export type StagePosition =
  | 'top-right'
  | 'top-center'
  | 'top-left'
  | 'center'
  | 'bottom-right'
  | 'bottom-center'
  | 'bottom-left';

export type StageAnimation = 'fade' | 'slide' | 'pop' | 'bounce' | 'none' | 'glass-bloom';
export type RedeemMediaSource = { kind: 'builtin' | 'url' | 'upload'; value: string };
export type RedeemTextStyle = { font_size?: number; color?: string; outline_color?: string; outline_width?: number; bg?: string; font?: string; weight?: number; line_height?: number; align?: string; transparent?: boolean; alert?: {version: number; volume?:number; config: Record<string, any>} };

export type RedeemMediaLayout = { x: number; y: number; width: number; height: number; fit: 'contain' | 'cover' };

export interface ActionStep {
  original?: Record<string, any>;
  enabled?: boolean;
  id: string;
  kind: ActionStepKind;
  title: string;
  content: string;
  delaySec: number;
  durationSec: number;
  durationMode?: 'auto' | 'manual';
  mediaLayout?: RedeemMediaLayout | null;
  position: StagePosition;
  scalePercent: number;
  animation: StageAnimation;
  animationOut?: Exclude<StageAnimation, 'glass-bloom'>;
  source?: RedeemMediaSource;
  volume?: number;
  size?: 'sm' | 'md' | 'lg' | 'full';
  style?: RedeemTextStyle;
  // Only for the offline demo, never sent to the server.
  previewUrl?: string;
}

export interface ChannelPointReward {
  id: string;
  title: string;
  iconKey: 'flame' | 'music' | 'sparkles' | 'mic' | 'zap';
  // Native Kick reward color, confirmed by the upstream reward list.
  backgroundColor?: string | null;
  // Native Kick viewer input and approval-queue flags; never inferred from action templates.
  requiresInput?: boolean;
  skipRequestQueue?: boolean;
  cost: number;
  cooldownSec: number;
  enabled: boolean;
  description: string;
  steps: ActionStep[];
  actionTrigger?: 'arrival' | 'accept';
  actionGapMs?: number;
  // false = created in Kick's own dashboard; Kick refuses edits via API.
  canManage?: boolean | null;
  migratedToId?: string | null;
}

export type DonationPlatform = 'donofa' | 'reymit' | 'both';

export type GifRuleMode = 'exact' | 'between' | 'minimum' | 'maximum' | 'any' | 'fallback';
export interface GifRuleCriteria {
  mode: GifRuleMode;
  priority: number;
  provider: 'any' | 'donofa' | 'reymit' | 'foreign';
  messageMode: 'any' | 'present' | 'absent' | 'contains';
  messageText: string;
}
export interface GifDonationTier {
  id: string;
  title: string;
  minAmount: number;
  maxAmount?: number | null;
  criteria?: GifRuleCriteria;
  enabled: boolean;
  steps: ActionStep[];
}

export type RaffleWeightMode = 'equal' | 'sub-2x' | 'points';

export interface RaffleWinnerRecord {
  id: string;
  username: string;
  prize: string;
  drawnAt: string;
  weightMode: RaffleWeightMode;
}

export interface RaffleState {
  active: boolean;
  keyword: string;
  prize: string;
  entries: string[];
  spinDurationSec: number;
  excludedEntries?: string[];
  entryWeights?: Record<string, number>;
  winner: string | null;
  lastWinners: string[];
  excludePreviousWinners: boolean;
  winnerCount: number;
  weightingMode: RaffleWeightMode;
  winnerHistory: RaffleWinnerRecord[];
  obsOverlayToken: string;
  serverId?: string | null;
}

export interface PollOption {
  id: string;
  label: string;
  votes: number;
}

export interface PollState {
  serverId?: string;
  active: boolean;
  question: string;
  command: string;
  options: PollOption[];
}

export interface SongItem {
  id: string;
  title: string;
  artist: string;
  requestedBy: string;
  duration: string;
  durationSec?: number;
  url?: string;
  coverTone: string;
}

export interface DonationRecord {
  id: string;
  donorName: string;
  amount: number;
  message: string;
  timestamp: string;
  createdAtMs: number;
  platform: 'donofa' | 'reymit' | 'foreign';
  currency?: string;
  original_amount?: string;
  rate_toman?: number;
  rate_at?: number;
  rate_source?: string;
  isCurrentStream?: boolean;
}

export interface DonationGoal {
  title: string;
  currentAmount: number;
  targetAmount: number;
  lastSyncedAt: string;
  hasApiKeyConfigured: boolean;
  hasReymitTokenConfigured: boolean;
  platform: DonationPlatform;
  donofaStatus: 'connected' | 'invalid_key' | 'rate_limited' | 'goal_not_found' | 'pending';
}

export type WidgetThemePack = 'amber-glass' | 'purple-glass' | 'minimal-dark' | 'warm-light';

export type WidgetKind =
  | 'stream-chat'
  | 'event-alerts'
  | 'donation-goal'
  | 'follower-goal'
  | 'latest-donation'
  | 'top-donors'
  | 'points-leaderboard'
  | 'now-playing'
  | 'countdown-timer'
  | 'hype-train'
  | 'raffle-winner'
  | 'pinned-message'
  | 'live-viewers'
  | 'jalali-clock'
  | 'static-text'
  | 'rotating-banner'
  | 'live-poll'
  | 'viewer-queue'
  | 'shoutout-card'
  | 'game-counter'
  | 'active-prediction'
  | 'channel-points-stage'
  | 'gif-donation-stage'
  | 'socials-bar';

export interface WidgetItem {
  id: string;
  kind: WidgetKind;
  name: string;
  category: 'چت و پیام' | 'دونیت و هدف' | 'تعامل و بازی' | 'اطلاعات و دکور';
  description: string;
  recommendedWidth: number;
  recommendedHeight: number;
  themePack: WidgetThemePack;
  accentColor: string;
  fontSize: number;
  radius: number;
  glassOpacity: number;
  blurPx: number;
  positionX: number;
  positionY: number;
  durationSec: number;
  soundEnabled: boolean;
  gifEnabled: boolean;
  obsToken: string;
  serverType?: string;
  enabled?: boolean;
  tokenMasked?: boolean;
}

export type ObsDockLayout = 'chat-top' | 'goal-top' | 'chat-only' | 'compact-split';

export interface ObsDockConfig {
  family?: 'dastkhat'|'system'|'serif';
  lineHeight?: number;
  bold?: boolean;
  hiddenBadges?: ChatBadge[];
  theme: WidgetThemePack | 'ocean' | 'forest' | 'sakura' | 'contrast' | 'paper' | 'terminal' | 'telegram-night' | 'graphite-warm' | 'sage-matte';
  accentColor: string;
  fontSize: number;
  layout: ObsDockLayout;
  showHeader: boolean;
  showPinned: boolean;
  showGoal: boolean;
  showEvents: boolean;
  showComposer: boolean;
  showBadges: boolean;
}

export interface ModeratorItem {
  permissions?: Record<string,boolean>;
  id: string;
  username: string;
  addedAt: string;
  canEditCommands: boolean;
  canManageRaffle: boolean;
  canManagePoints: boolean;
}

export interface AuditLogEntry {
  id: string;
  actor: string;
  actorRole: 'streamer' | 'moderator' | 'admin';
  action: string;
  timestamp: string;
}

export interface ConnectionCardItem { id: string; title: string; state: 'ok'|'warn'|'down'|'off'; detail: string; last_sync_at: number|null; href: string }
export interface ConnectionStatus {
  card?: ConnectionCardItem[];
  lastChecked?: string;
  botConnected?: boolean;
  kickConnected: boolean;
  botIsMod: boolean;
  chatroomId: string;
  telegramConnected: boolean;
  telegramHandle: string;
  donofaConnected: boolean;
  reymitConnected: boolean;
  obsDisplayToken: string;
  obsMonitorToken: string;
}

export interface ActivityDay {
  label: string;
  jalaliDate: string;
  messages: number;
  commands: number;
  newFollowers: number;
  donationsTotal: number;
}

export interface ReportsData {
  currentWeekIndex?: number;
  followersUpdatedAt?: number | null;
  donationSource?: string;
  today: {
    messages: number;
    messagesDelta: string;
    activeChatters: number;
    commandsRun: number;
    commandsDelta: string;
    donationsTotal: number;
    donationsDelta: string;
    followers: number;
    followersDelta: string;
    watchHours: number;
    watchDelta: string;
  };
  week: {
    messages: number;
    activeChatters: number;
    commandsRun: number;
    donationsTotal: number;
  };
  month: {
    messages: number;
    activeChatters: number;
    commandsRun: number;
    donationsTotal: number;
  };
  dailySeries: ActivityDay[];
  monthlyDonations: Array<{ label: string; amount: number }>;
}

export interface SocialLinks {
  instagram: string;
  x: string;
  telegram: string;
  youtube: string;
  discord: string;
  twitch: string;
}

export interface SocialAccountStat {
  id: string;
  platform: 'kick' | keyof SocialLinks;
  label: string;
  handleOrUrl: string;
  followersCount: number | null;
  recentDelta: string | null;
  updatedAt: string | null;
  status: 'synced' | 'unavailable' | 'not_configured';
}

export interface BotSettings {
  botEnabled: boolean;
  welcomeEnabled: boolean;
  welcomeMessage: string;
  donationThanksEnabled: boolean;
  donationThanksTemplate: string;
  presenceCoins: 5 | 10;
  presenceIntervalMin: 5 | 10;
  dailyBonusPoints: number;
  socials: SocialLinks;
}

export interface TelegramConfig {
  connected: boolean;
  handle: string;
  notifyStreamStart: boolean;
  notifyStreamOffline?: boolean;
  notifyDonations: boolean;
  notifyBugReports?: boolean;
  minDonationAlert?: number;
  notifyWeeklyReport: boolean;
  weeklyReportDay?: string;
  allowBotQuickCommands?: boolean;
}

export interface AppNotification {
  id: string;
  title: string;
  body: string;
  timestamp: string;
  read: boolean;
  kind: 'info' | 'warning' | 'success';
}

export interface ServiceStatusPayload {
  overall: 'operational' | 'degraded' | 'offline';
  checkedAt: string;
  source: 'live' | 'demo';
  services: Array<{
    name: string;
    status: 'operational' | 'degraded' | 'offline';
    latencyMs?: number;
  }>;
}

export interface UserSession {
  permissions?: Record<string,boolean>;
  missingScopes?: boolean;
  authenticated: boolean;
  isDemo: boolean;
  role: 'streamer' | 'moderator' | 'admin';
  channel: string;
  displayName: string;
  avatarUrl?: string;
  avatarInitials: string;
  plan: 'free' | 'pro';
}

export interface StreamMeta {
  isLive: boolean;
  title: string;
  category: string;
  viewers: number;
  viewersDelta: string;
  uptimeMinutes: number;
}

export interface OnboardingState {
  modVerified: boolean;
  donationConnected: boolean;
  firstWidgetCreated: boolean;
  dismissed: boolean;
}

export interface AdminStreamerRecord {
  id: string;
  channel: string;
  displayName: string;
  plan: 'free' | 'pro';
  botConnected: boolean;
  isMod: boolean;
  isLive: boolean;
  isBot?: boolean;
  lastActive: string;
  messagesToday?: number | null;
}

export interface AdminBroadcast {
  id: string;
  title: string;
  message: string;
  audience: 'all' | 'pro' | 'free';
  active: boolean;
  createdAt: string;
}

export interface SupportTicket {
  id: string;
  channel: string;
  subject: string;
  status: 'open' | 'answered' | 'closed';
  priority: 'normal' | 'high';
  createdAt: string;
  lastMessage: string;
}

export interface BugReportItem {
  id: string;
  channel: string;
  reporter: string;
  message: string;
  chatContext: string;
  createdAt: string;
  status: 'new' | 'reviewed';
}

export interface DirectoryStreamer {
  manualBadge?: boolean;
  id: string;
  handle: string;
  displayName: string;
  platform: 'kick' | 'twitch';
  category: string;
  isLive: boolean;
  updatedAt: string;
}

export interface AdminSystemLog {
  id: string;
  level: 'info' | 'warn' | 'error';
  service: string;
  message: string;
  timestamp: string;
}
