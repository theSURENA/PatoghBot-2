export type WidgetType =
  | 'alerts'
  | 'chat'
  | 'donation-goal'
  | 'follower-goal'
  | 'subscriber-goal'
  | 'kicks-goal'
  | 'event-labels'
  | 'activity-feed'
  | 'emote-wall'
  | 'emote-combo'
  | 'now-playing'
  | 'poll'
  | 'shoutout'
  | 'viewer-counter'
  | 'end-credits'
  | 'the-cup'
  | 'wheel-of-fortune'
  | 'hype-train'
  | 'subathon-timer'
  | 'pinned-message'
  | 'top-donators'
  | 'top-chatters'
  | 'points-streak-leaderboard'
  | 'countdown'
  | 'clock'
  | 'ticker'
  | 'recent-donations-marquee'
  | 'redeem-alert'
  | 'giveaway-winner';

export type WidgetCategory =
  | 'all'
  | 'goals'
  | 'alerts'
  | 'chat'
  | 'interactive'
  | 'audio'
  | 'events'
  | 'scene';

export type SkinId =
  | 'clean'
  | 'clean-radius'
  | 'minimal'
  | 'minimal-square'
  | 'glass'
  | 'glass-panel'
  | 'neon-rail'
  | 'orbit'
  | 'pulse-grid'
  | 'ticket'
  | 'ticket-rush'
  | 'slate'
  | 'sharp'
  | 'radius'
  | 'cute'
  | 'candy'
  | 'rainbow'
  | 'holo'
  | 'mech'
  | 'boss-aegis'
  | 'broadcast-deck'
  | 'badge-pop'
  | 'combo-spark'
  | 'halo-core'
  | 'moonwell'
  | 'prism'
  | 'stamina'
  | 'thermo'
  | 'xp-surge'
  | 'patogh-lime'
  | 'midnight'
  | 'paper';

export type AnimationType =
  | 'fade'
  | 'slide-right'
  | 'slide-left'
  | 'slide-up'
  | 'slide-down'
  | 'pop'
  | 'bounce'
  | 'flip'
  | 'zoom'
  | 'elastic'
  | 'swing'
  | 'typewriter'
  | 'letter-wave'
  | 'none';

export type EasingType = 'ease-out' | 'spring' | 'bounce' | 'linear' | 'custom';
export type IdleAnimationType = 'none' | 'float' | 'pulse' | 'shimmer';

export type PositionAnchor =
  | 'top-right'
  | 'top-center'
  | 'top-left'
  | 'center-right'
  | 'center'
  | 'center-left'
  | 'bottom-right'
  | 'bottom-center'
  | 'bottom-left';

export interface GradientStop {
  color: string;
  position: number; // 0-100
  opacity?: number; // 0-100, legacy stops default to 100
}

export interface GradientConfig {
  type: 'linear' | 'radial';
  angle: number;
  stops: GradientStop[];
}

export interface TextStylePart {
  fontSize?: number;
  fontWeight?: number;
  color?: string;
}

export interface TextOutlineConfig {
  color: string;
  width: number;
}

export interface TextShadowConfig {
  color: string;
  blur: number;
  x: number;
  y: number;
}

export interface TextBackgroundConfig {
  enabled: boolean;
  color: string;
  opacity: number;
  radius: number;
}

export interface BoxShadowConfig {
  enabled: boolean;
  color: string;
  blur: number;
  spread: number;
  x: number;
  y: number;
}

export interface WidgetDesign {
  skin: SkinId;
  customized?: boolean;
  colors: {
    background: string;
    backgroundOpacity?: number;
    text: string;
    muted: string;
    accent: string;
    border: string;
    progress?: string;
    shadow?: string;
  };
  gradient: GradientConfig | null;
  progressGradient?: GradientConfig | null;
  typography: {
    fontFamily: string;
    fontSize: number;
    fontWeight: number;
    letterSpacing: number;
    lineHeight: number;
    align: 'right' | 'center' | 'left';
    textTransform: 'none' | 'uppercase' | 'lowercase';
    outline: TextOutlineConfig | null;
    shadow: TextShadowConfig | null;
    textBackground?: TextBackgroundConfig | null;
    parts?: {
      title?: TextStylePart;
      name?: TextStylePart;
      amount?: TextStylePart;
      message?: TextStylePart;
    };
  };
  shape: {
    radius: number;
    pill?: boolean;
    borderWidth: number;
    opacity: number;
    padding: number;
    widthMode?: 'auto' | 'px' | 'percent';
    widthValue?: number;
    layoutDirection?: 'horizontal' | 'vertical';
    boxShadow?: BoxShadowConfig | null;
  };
  animation: {
    enter: AnimationType;
    exit: AnimationType;
    enterMs: number;
    exitMs: number;
    delayMs: number;
    holdMs: number;
    easing: EasingType;
    customBezier?: [number, number, number, number];
    queueMode?: 'sequential' | 'replace' | 'parallel';
    maxParallel?: number;
    idle: IdleAnimationType;
  };
  sound: {
    enabled: boolean;
    source: string; // e.g. 'builtin:coin' or 'custom'
    url: string | null;
    volume: number; // 0 to 1
  };
  customCss: string;
  customClass?: string;
}

export interface AlertEventRule {
  enabled: boolean;
  titleTemplate: string;
  subtitleTemplate: string;
  mediaSource: string; // 'builtin:heart' | 'custom'
  mediaUrl: string | null;
  soundSource: string;
  soundUrl: string | null;
  holdMs: number;
  enterAnimation: AnimationType;
  minAmountOrCount: number;
  compactBelowMin: boolean;
}

export interface DonationTierRule {
  id: string;
  minAmount: number;
  label: string;
  mediaSource: string;
  mediaUrl: string | null;
  soundSource: string;
  soundUrl: string | null;
  accentColor: string;
}

export interface AlertsSettings {
  events: {
    follow: AlertEventRule;
    subscribe: AlertEventRule;
    gift_sub: AlertEventRule;
    raid: AlertEventRule;
    donation: AlertEventRule;
    redeem: AlertEventRule;
    kicks: AlertEventRule;
  };
  tiers: DonationTierRule[];
  tts: {
    enabled: boolean;
    voiceLang: 'fa-IR' | 'en-US';
    rate: number;
    mode: 'message_only' | 'name_and_message';
  };
  queuePriority: 'donation_amount' | 'fifo';
  maxQueue: number;
  mergeGiftSubs: boolean;
}

export interface ChatSettings {
  showBadges: boolean;
  allowedBadges: string[];
  showEmotes: boolean;
  emoteSize: number;
  hideCommands: boolean;
  hideKnownBots: boolean;
  knownBots: string[];
  messageLifetimeSec: number; // 0 = forever
  maxMessages: number;
  growthDirection: 'up' | 'down';
  align: 'right' | 'left';
  messageGap: number;
  backgroundScope: 'per-message' | 'container' | 'none';
  nameColorMode: 'user' | 'palette';
  showReplies: boolean;
  bannedWords: string[];
  bannedWordsMode: 'hide' | 'mask';
}

export interface GoalSettings {
  titleTemplate: string;
  target: number;
  current: number;
  startValue: number;
  period: 'today' | 'week' | 'month' | 'all';
  autoReset: boolean;
  source?: 'donofa' | 'reymit' | 'manual';
  showSourceBadge?: boolean;
  barStyle: 'linear' | 'capsule' | 'wave' | 'segmented';
  showPercent: boolean;
  showRemaining: boolean;
  celebrateOnComplete: boolean;
  celebrateText: string;
  autoNextGoal: boolean;
  nextGoals: Array<{ id: string; title: string; target: number }>;
  useKickBrandColor?: boolean;
}

export type LabelMetricKey =
  | 'last_follower'
  | 'last_subscriber'
  | 'last_gift_sub'
  | 'last_donator'
  | 'top_donation'
  | 'last_raid'
  | 'last_redeem'
  | 'today_top_donator';

export interface EventLabelsSettings {
  selectedLabels: LabelMetricKey[];
  templates: Record<LabelMetricKey, string>;
  rotateEnabled: boolean;
  rotateIntervalSec: number;
  flashOnUpdate: boolean;
}

export interface ActivityFeedSettings {
  allowedTypes: Array<'follow' | 'subscribe' | 'gift_sub' | 'raid' | 'donation' | 'redeem' | 'kicks'>;
  maxRows: number;
  growthDirection: 'top' | 'bottom';
  compactMode: boolean;
  showRelativeTime: boolean;
  showDockControlsInPreview: boolean;
}

export interface EmoteWallSettings {
  emoteSize: number;
  speed: number;
  maxConcurrent: number;
  motionStyle: 'float' | 'rain' | 'bounce' | 'spiral';
  randomRotation: boolean;
  fadeOut: boolean;
  sourceFilter: 'channel' | 'all';
}

export interface EmoteComboSettings {
  threshold: number;
  expirySec: number;
  maxDisplayCount: number;
  comboTemplate: string;
  showRecord: boolean;
  recordCount: number;
  celebrateRecord: boolean;
}

export interface NowPlayingSettings {
  showCover: boolean;
  showRequester: boolean;
  showProgress: boolean;
  showNextSong: boolean;
  showEqualizer: boolean;
  hideWhenEmpty: boolean;
}

export interface PollSettings {
  showVoteCount: boolean;
  showTimer: boolean;
  timerStyle: 'ring' | 'bar';
  highlightLeader: boolean;
  showFinalWinnerAnimation: boolean;
}

export interface ShoutoutSettings {
  template: string;
  showCategory: boolean;
  showFollowers: boolean;
  holdSec: number;
}

export interface ViewerCounterSettings {
  label: string;
  showIcon: boolean;
  changeAnimation: 'roll' | 'flash' | 'none';
  hideBelowThreshold: number;
}

export interface EndCreditsSettings {
  title: string;
  introText: string;
  outroText: string;
  scrollSpeed: number;
  includeSections: Array<'donations' | 'subs' | 'followers' | 'raids'>;
}

export interface TheCupSettings {
  containerShape: 'cup' | 'trophy' | 'basket' | 'heart';
  fillPerEvent: {
    follow: number;
    subscribe: number;
    donation: number;
    redeem: number;
  };
  particleSize: number;
  gravity: number;
  bounciness: number;
  autoResetOnFull: boolean;
  overflowCelebration: boolean;
}

export interface WheelSlice {
  id: string;
  label: string;
  color: string;
  weight: number;
}

export interface WheelOfFortuneSettings {
  slices: WheelSlice[];
  spinDurationMs: number;
  easing: 'cubic-out' | 'quart-out' | 'expo-out';
  tickSound: boolean;
  winSound: boolean;
  confettiOnWin: boolean;
  removeWinnerAfterSpin: boolean;
}

export interface HypeTrainSettings {
  durationSec: number;
  pointsPerEvent: {
    follow: number;
    subscribe: number;
    donationPer50k: number;
    kicksPer100: number;
  };
  levelThresholds: [number, number, number, number, number];
  celebrateLevelUp: boolean;
}

export interface SubathonTimerSettings {
  initialSeconds: number;
  maxSeconds: number;
  rules: {
    subSeconds: number;
    giftSubSeconds: number;
    donationPer100kSeconds: number;
    followSeconds: number;
  };
  lowTimeAlertSec: number;
  endText: string;
  paused: boolean;
}

export interface PinnedMessageSettings {
  text: string;
  senderName: string;
  holdSec: number; // 0 = stay until dismissed
  pinStyle: 'ribbon' | 'badge' | 'frame';
}

export interface LeaderboardSettings {
  limit: 3 | 5 | 10;
  period: 'today' | 'week' | 'month' | 'all';
  showMedals: boolean;
  highlightFirst: boolean;
  rotateBetweenPointsAndStreak?: boolean;
  rotateIntervalSec?: number;
}

export interface CountdownSettings {
  mode: 'starting' | 'brb' | 'ending';
  durationSec: number;
  targetClockTime: string; // HH:MM optional
  useTargetClockTime: boolean;
  texts: {
    starting: string;
    brb: string;
    ending: string;
  };
  subMessage: string;
  animatedBackdrop: boolean;
  showCurrentClock: boolean;
}

export interface ClockSettings {
  style: 'digital' | 'analog';
  showPersianDate: boolean;
  showWeekday: boolean;
  use24Hour: boolean;
}

export type TickerItemKey = 'usd' | 'usdt' | 'gold18' | 'coin' | 'btc' | 'weather';

export interface TickerSettings {
  items: TickerItemKey[];
  weatherCity: string;
  direction: 'rtl' | 'ltr';
  speedPxPerSec: number;
  separator: string;
  showChangeColors: boolean;
}

export interface RecentDonationsMarqueeSettings {
  count: number;
  mode: 'marquee' | 'cards';
  showMessage: boolean;
  speedPxPerSec: number;
}

export interface RedeemAlertSettings {
  template: string;
  showViewerMessage: boolean;
  linkToChannelPointBuilder: boolean;
  holdSec: number;
}

export interface GiveawayWinnerSettings {
  prizeTitle: string;
  spinSpeed: 'slow' | 'normal' | 'fast';
  showParticipantsCount: boolean;
  confettiEnabled: boolean;
}

export type WidgetSettingsMap = {
  alerts: AlertsSettings;
  chat: ChatSettings;
  'donation-goal': GoalSettings;
  'follower-goal': GoalSettings;
  'subscriber-goal': GoalSettings;
  'kicks-goal': GoalSettings;
  'event-labels': EventLabelsSettings;
  'activity-feed': ActivityFeedSettings;
  'emote-wall': EmoteWallSettings;
  'emote-combo': EmoteComboSettings;
  'now-playing': NowPlayingSettings;
  poll: PollSettings;
  shoutout: ShoutoutSettings;
  'viewer-counter': ViewerCounterSettings;
  'end-credits': EndCreditsSettings;
  'the-cup': TheCupSettings;
  'wheel-of-fortune': WheelOfFortuneSettings;
  'hype-train': HypeTrainSettings;
  'subathon-timer': SubathonTimerSettings;
  'pinned-message': PinnedMessageSettings;
  'top-donators': LeaderboardSettings;
  'top-chatters': LeaderboardSettings;
  'points-streak-leaderboard': LeaderboardSettings;
  countdown: CountdownSettings;
  clock: ClockSettings;
  ticker: TickerSettings;
  'recent-donations-marquee': RecentDonationsMarqueeSettings;
  'redeem-alert': RedeemAlertSettings;
  'giveaway-winner': GiveawayWinnerSettings;
};

export interface WidgetConfig<T extends WidgetType = WidgetType> {
  schemaVersion: number;
  id: string;
  type: T;
  name: string;
  enabled: boolean;
  token: string;
  createdAt: string;
  updatedAt: string;
  scene: {
    width: number;
    height: number;
  };
  position: {
    xPercent: number;
    yPercent: number;
    anchor: PositionAnchor;
    scale: number;
  };
  design: WidgetDesign;
  settings: WidgetSettingsMap[T];
}

// Section 11.2 Event Contract
export type WidgetEventType =
  | 'follow'
  | 'subscribe'
  | 'gift_sub'
  | 'raid'
  | 'donation'
  | 'redeem'
  | 'kicks'
  | 'chat_message'
  | 'emote'
  | 'poll_update'
  | 'song_update'
  | 'goal_update'
  | 'viewer_count'
  | 'hype_train_update'
  | 'giveaway_winner'
  | 'pinned_message'
  | 'shoutout'
  | 'wheel_spin'
  | 'control_signal';

export interface WidgetEventActor {
  username: string;
  displayName: string;
  avatarUrl?: string;
  color?: string;
  badges: string[];
}

export interface ChatEmoteSpan {
  id: string;
  name: string;
  url: string;
  start: number;
  end: number;
}

export interface WidgetEvent<TData = Record<string, unknown>> {
  id: string;
  type: WidgetEventType;
  at: string;
  channel: {
    slug: string;
    displayName: string;
  };
  actor: WidgetEventActor;
  data: TData;
}

export interface WidgetEventSource {
  subscribe(listener: (event: WidgetEvent) => void): () => void;
  getRecentEvents?(): WidgetEvent[];
}

// Section 7 Channel Points Action Builder Contract
export type RewardActionType =
  | 'play_sound'
  | 'show_video'
  | 'show_image'
  | 'text_alert'
  | 'tts'
  | 'chat_message'
  | 'webhook';

export interface RewardAction {
  id: string;
  type: RewardActionType;
  delayMs: number;
  durationMs: number;
  config: {
    soundSource?: string;
    soundUrl?: string;
    volume?: number;
    trimStartSec?: number;
    trimEndSec?: number;
    mediaSource?: string;
    mediaUrl?: string;
    videoPlacement?: 'fullscreen' | 'corner';
    videoMuted?: boolean;
    mediaSizePx?: number;
    mediaPosition?: PositionAnchor;
    enterAnim?: AnimationType;
    exitAnim?: AnimationType;
    template?: string;
    ttsVoice?: 'fa-IR' | 'en-US';
    ttsRate?: number;
    webhookUrl?: string;
    webhookBody?: string;
  };
}

export interface ChannelPointReward {
  id: string;
  title: string;
  cost: number;
  color: string;
  icon: string;
  enabled: boolean;
  inputRequirement: 'required' | 'optional' | 'none';
  globalCooldownSec: number;
  userCooldownSec: number;
  maxPerStream: number; // 0 = unlimited
  allowedRoles: Array<'everyone' | 'sub' | 'vip' | 'mod'>;
  requireManualApproval: boolean;
  actions: RewardAction[];
}

export interface WidgetPreset {
  id: string;
  nameFa: string;
  descriptionFa: string;
  skin: SkinId;
  position?: Partial<WidgetConfig['position']>;
  designOverrides?: Partial<WidgetDesign>;
  settingsOverrides?: Record<string, unknown>;
}

export interface WidgetCatalogItem {
  type: WidgetType;
  nameFa: string;
  nameEn: string;
  descriptionFa: string;
  category: Exclude<WidgetCategory, 'all'>;
  featured?: boolean;
  defaultPosition: WidgetConfig['position'];
  presets: WidgetPreset[];
}

export interface FieldValidationError {
  field: string;
  messageFa: string;
}
