import { BASE_DESIGN, applySkinToDesign } from '../design-system/skins';
import { generateToken, generateWidgetId } from '../utils/format';
import type {
  FieldValidationError,
  PositionAnchor,
  SkinId,
  WidgetConfig,
  WidgetDesign,
  WidgetSettingsMap,
  WidgetType,
} from './types';

export const CURRENT_SCHEMA_VERSION = 1;

export const DEFAULT_SCENE = { width: 1920, height: 1080 };

export function createDefaultSettings<T extends WidgetType>(type: T): WidgetSettingsMap[T] {
  const map: WidgetSettingsMap = {
    alerts: {
      events: {
        follow: {
          enabled: true,
          titleTemplate: '{name} به پاتوق پیوست',
          subtitleTemplate: 'خوش آمدی به جمع بچه‌ها!',
          mediaSource: 'builtin:heart',
          mediaUrl: null,
          soundSource: 'builtin:gentle-bell',
          soundUrl: null,
          holdMs: 4500,
          enterAnimation: 'pop',
          minAmountOrCount: 1,
          compactBelowMin: false,
        },
        subscribe: {
          enabled: true,
          titleTemplate: '{name} ساب شد',
          subtitleTemplate: '{months} ماهه که با ماست',
          mediaSource: 'builtin:star',
          mediaUrl: null,
          soundSource: 'builtin:cheer',
          soundUrl: null,
          holdMs: 5500,
          enterAnimation: 'pop',
          minAmountOrCount: 1,
          compactBelowMin: false,
        },
        gift_sub: {
          enabled: true,
          titleTemplate: '{name} {count} ساب هدیه داد!',
          subtitleTemplate: 'دستت درد نکنه قهرمان پاتوق',
          mediaSource: 'builtin:confetti',
          mediaUrl: null,
          soundSource: 'builtin:victory',
          soundUrl: null,
          holdMs: 6000,
          enterAnimation: 'bounce',
          minAmountOrCount: 1,
          compactBelowMin: false,
        },
        raid: {
          enabled: true,
          titleTemplate: '{name} با {count} نفر رسید!',
          subtitleTemplate: 'خوش آمدید، صفا آوردید',
          mediaSource: 'builtin:rocket',
          mediaUrl: null,
          soundSource: 'builtin:horn',
          soundUrl: null,
          holdMs: 6500,
          enterAnimation: 'slide-right',
          minAmountOrCount: 5,
          compactBelowMin: true,
        },
        donation: {
          enabled: true,
          titleTemplate: '{name} مبلغ {amount} تومان دونیت کرد',
          subtitleTemplate: '{message}',
          mediaSource: 'builtin:coin',
          mediaUrl: null,
          soundSource: 'builtin:coin',
          soundUrl: null,
          holdMs: 6000,
          enterAnimation: 'pop',
          minAmountOrCount: 10000,
          compactBelowMin: true,
        },
        redeem: {
          enabled: true,
          titleTemplate: '{name} جایزه «{reward}» را گرفت',
          subtitleTemplate: '{message}',
          mediaSource: 'builtin:shield',
          mediaUrl: null,
          soundSource: 'builtin:spark',
          soundUrl: null,
          holdMs: 5000,
          enterAnimation: 'pop',
          minAmountOrCount: 1,
          compactBelowMin: false,
        },
        kicks: {
          enabled: true,
          titleTemplate: '{name} {count} هدیه فرستاد',
          subtitleTemplate: '{message}',
          mediaSource: 'builtin:flame',
          mediaUrl: null,
          soundSource: 'builtin:level-up',
          soundUrl: null,
          holdMs: 5000,
          enterAnimation: 'pop',
          minAmountOrCount: 100,
          compactBelowMin: true,
        },
      },
      tiers: [
        {
          id: 'tier_100k',
          minAmount: 100000,
          label: 'حمایت ویژه',
          mediaSource: 'builtin:flame',
          mediaUrl: null,
          soundSource: 'builtin:level-up',
          soundUrl: null,
          accentColor: '#FFC24B',
        },
        {
          id: 'tier_500k',
          minAmount: 500000,
          label: 'حمایت طلایی',
          mediaSource: 'builtin:trophy',
          mediaUrl: null,
          soundSource: 'builtin:cheer',
          soundUrl: null,
          accentColor: '#4CC3FF',
        },
        {
          id: 'tier_1m',
          minAmount: 1000000,
          label: 'انفجار میلیونی!',
          mediaSource: 'builtin:crown',
          mediaUrl: null,
          soundSource: 'builtin:victory',
          soundUrl: null,
          accentColor: '#B5F23D',
        },
      ],
      tts: {
        enabled: false,
        voiceLang: 'fa-IR',
        rate: 1,
        mode: 'name_and_message',
      },
      queuePriority: 'donation_amount',
      maxQueue: 10,
      mergeGiftSubs: true,
    },
    chat: {
      showBadges: true,
      allowedBadges: ['broadcaster', 'mod', 'sub', 'vip', 'og', 'founder', 'verified', 'guest', 'top_chatter'],
      showEmotes: true,
      emoteSize: 24,
      hideCommands: true,
      hideKnownBots: true,
      knownBots: ['PatoghBot', 'KickBot', 'BotRix'],
      messageLifetimeSec: 25,
      maxMessages: 8,
      growthDirection: 'up',
      align: 'right',
      messageGap: 8,
      backgroundScope: 'per-message',
      nameColorMode: 'user',
      showReplies: true,
      bannedWords: ['تبلیغ', 'لینک_بد'],
      bannedWordsMode: 'mask',
    },
    'donation-goal': {
      titleTemplate: 'هدف امشب: {goal} تومان',
      target: 5000000,
      current: 1850000,
      startValue: 0,
      period: 'today',
      autoReset: false,
      source: 'donofa',
      showSourceBadge: true,
      barStyle: 'capsule',
      showPercent: true,
      showRemaining: true,
      celebrateOnComplete: true,
      celebrateText: 'هدف کامل شد!',
      autoNextGoal: false,
      nextGoals: [{ id: 'ng1', title: 'هدف بعدی: ارتقای میکروفون', target: 8000000 }],
    },
    'follower-goal': {
      titleTemplate: 'هدف فالوور: {goal} نفر',
      target: 1000,
      current: 640,
      startValue: 0,
      period: 'month',
      autoReset: false,
      barStyle: 'linear',
      showPercent: true,
      showRemaining: true,
      celebrateOnComplete: true,
      celebrateText: 'به هدف فالوور رسیدیم!',
      autoNextGoal: false,
      nextGoals: [],
    },
    'subscriber-goal': {
      titleTemplate: 'هدف سابسکرایبر: {goal}',
      target: 100,
      current: 58,
      startValue: 0,
      period: 'month',
      autoReset: false,
      barStyle: 'segmented',
      showPercent: true,
      showRemaining: true,
      celebrateOnComplete: true,
      celebrateText: 'هدف ساب کامل شد!',
      autoNextGoal: false,
      nextGoals: [],
    },
    'kicks-goal': {
      titleTemplate: 'هدف هدیه: {goal}',
      target: 10000,
      current: 4200,
      startValue: 0,
      period: 'today',
      autoReset: false,
      barStyle: 'wave',
      showPercent: true,
      showRemaining: true,
      celebrateOnComplete: true,
      celebrateText: 'هدف هدیه کامل شد!',
      autoNextGoal: false,
      nextGoals: [],
      useKickBrandColor: true,
    },
    'event-labels': {
      selectedLabels: ['last_follower', 'last_donator', 'top_donation', 'last_subscriber'],
      templates: {
        last_follower: 'آخرین فالوور: {name}',
        last_subscriber: 'آخرین ساب: {name}',
        last_gift_sub: 'آخرین ساب هدیه‌ای: {name}',
        last_donator: 'آخرین دونیت: {name} · {amount} تومان',
        top_donation: 'بزرگ‌ترین دونیت: {name} · {amount} تومان',
        last_raid: 'آخرین رید: {name} ({count} نفر)',
        last_redeem: 'آخرین جایزه: {name} · {reward}',
        today_top_donator: 'تاپ دونیتور امروز: {name} · {amount} تومان',
      },
      rotateEnabled: true,
      rotateIntervalSec: 6,
      flashOnUpdate: true,
    },
    'activity-feed': {
      allowedTypes: ['follow', 'subscribe', 'gift_sub', 'raid', 'donation', 'redeem', 'kicks'],
      maxRows: 6,
      growthDirection: 'top',
      compactMode: false,
      showRelativeTime: true,
      showDockControlsInPreview: true,
    },
    'emote-wall': {
      emoteSize: 44,
      speed: 1,
      maxConcurrent: 45,
      motionStyle: 'float',
      randomRotation: true,
      fadeOut: true,
      sourceFilter: 'all',
    },
    'emote-combo': {
      threshold: 3,
      expirySec: 6,
      maxDisplayCount: 99,
      comboTemplate: 'کمبو ×{count}',
      showRecord: true,
      recordCount: 12,
      celebrateRecord: true,
    },
    'now-playing': {
      showCover: true,
      showRequester: true,
      showProgress: true,
      showNextSong: true,
      showEqualizer: true,
      hideWhenEmpty: false,
    },
    poll: {
      showVoteCount: true,
      showTimer: true,
      timerStyle: 'bar',
      highlightLeader: true,
      showFinalWinnerAnimation: true,
    },
    shoutout: {
      template: 'حتماً به {name} سر بزنید!',
      showCategory: true,
      showFollowers: true,
      holdSec: 8,
    },
    'viewer-counter': {
      label: 'بیننده',
      showIcon: true,
      changeAnimation: 'flash',
      hideBelowThreshold: 0,
    },
    'end-credits': {
      title: 'با تشکر از همراهان امشب پاتوق',
      introText: 'استریم امشب با انرژی شما ساخته شد',
      outroText: 'تا استریم بعدی مراقب خودتان باشید!',
      scrollSpeed: 42,
      includeSections: ['donations', 'subs', 'followers', 'raids'],
    },
    'the-cup': {
      containerShape: 'cup',
      fillPerEvent: { follow: 6, subscribe: 14, donation: 18, redeem: 10 },
      particleSize: 28,
      gravity: 0.45,
      bounciness: 0.52,
      autoResetOnFull: true,
      overflowCelebration: true,
    },
    'wheel-of-fortune': {
      slices: [
        { id: 's1', label: 'جایزه', color: '#B5F23D', weight: 1 },
        { id: 's2', label: 'دوباره بچرخان', color: '#4CC3FF', weight: 1 },
        { id: 's3', label: 'امتیاز ×۲', color: '#FFC24B', weight: 1 },
        { id: 's4', label: 'انتخاب آهنگ', color: '#3DDC84', weight: 1 },
        { id: 's5', label: 'هیچ‌چیز!', color: '#323D4D', weight: 1 },
        { id: 's6', label: 'سورپرایز', color: '#FF785A', weight: 1 },
      ],
      spinDurationMs: 4200,
      easing: 'cubic-out',
      tickSound: true,
      winSound: true,
      confettiOnWin: true,
      removeWinnerAfterSpin: false,
    },
    'hype-train': {
      durationSec: 300,
      pointsPerEvent: { follow: 25, subscribe: 100, donationPer50k: 100, kicksPer100: 50 },
      levelThresholds: [500, 1000, 1800, 3000, 5000],
      celebrateLevelUp: true,
    },
    'subathon-timer': {
      initialSeconds: 7200,
      maxSeconds: 43200,
      rules: {
        subSeconds: 300,
        giftSubSeconds: 300,
        donationPer100kSeconds: 120,
        followSeconds: 30,
      },
      lowTimeAlertSec: 600,
      endText: 'زمان ساباتون تمام شد!',
      paused: false,
    },
    'pinned-message': {
      text: 'به استریم امشب خوش آمدید؛ قوانین چت را رعایت کنید و خوش بگذرانید!',
      senderName: 'مادریتور پاتوق',
      holdSec: 0,
      pinStyle: 'ribbon',
    },
    'top-donators': {
      limit: 5,
      period: 'today',
      showMedals: true,
      highlightFirst: true,
    },
    'top-chatters': {
      limit: 5,
      period: 'today',
      showMedals: true,
      highlightFirst: true,
    },
    'points-streak-leaderboard': {
      limit: 5,
      period: 'week',
      showMedals: true,
      highlightFirst: true,
      rotateBetweenPointsAndStreak: true,
      rotateIntervalSec: 8,
    },
    countdown: {
      mode: 'starting',
      durationSec: 600,
      targetClockTime: '22:00',
      useTargetClockTime: false,
      texts: {
        starting: 'استریم به‌زودی شروع می‌شود؛ چای‌تان را بیاورید',
        brb: 'چند دقیقه برمی‌گردم…',
        ending: 'ممنون که امشب همراهم بودید',
      },
      subMessage: 'داریم صحنه را آماده می‌کنیم',
      animatedBackdrop: true,
      showCurrentClock: true,
    },
    clock: {
      style: 'digital',
      showPersianDate: true,
      showWeekday: true,
      use24Hour: true,
    },
    ticker: {
      items: ['usd', 'usdt', 'gold18', 'coin', 'btc', 'weather'],
      weatherCity: 'تهران',
      direction: 'rtl',
      speedPxPerSec: 65,
      separator: '•',
      showChangeColors: true,
    },
    'recent-donations-marquee': {
      count: 6,
      mode: 'marquee',
      showMessage: true,
      speedPxPerSec: 60,
    },
    'redeem-alert': {
      template: '{name} جایزه «{reward}» را فعال کرد!',
      showViewerMessage: true,
      linkToChannelPointBuilder: true,
      holdSec: 5,
    },
    'giveaway-winner': {
      prizeTitle: 'موس گیمینگ هدیه پاتوق',
      spinSpeed: 'normal',
      showParticipantsCount: true,
      confettiEnabled: true,
    },
  };

  return structuredClone(map[type]);
}

export function createWidgetConfig<T extends WidgetType>(params: {
  type: T;
  name: string;
  skin?: SkinId;
  position?: WidgetConfig['position'];
  designOverrides?: Partial<WidgetDesign>;
  settingsOverrides?: Partial<WidgetSettingsMap[T]>;
}): WidgetConfig<T> {
  const now = new Date().toISOString();
  let design = applySkinToDesign(structuredClone(BASE_DESIGN), params.skin ?? 'patogh-lime');
  if (params.designOverrides) {
    design = {
      ...design,
      ...params.designOverrides,
      colors: { ...design.colors, ...(params.designOverrides.colors ?? {}) },
      typography: { ...design.typography, ...(params.designOverrides.typography ?? {}) },
      shape: { ...design.shape, ...(params.designOverrides.shape ?? {}) },
      animation: { ...design.animation, ...(params.designOverrides.animation ?? {}) },
      sound: { ...design.sound, ...(params.designOverrides.sound ?? {}) },
    };
  }
  const defaultSettings = createDefaultSettings(params.type);
  const settings = params.settingsOverrides
    ? { ...defaultSettings, ...params.settingsOverrides }
    : defaultSettings;

  // Special KICKs goal accent option
  if (params.type === 'kicks-goal' && (settings as WidgetSettingsMap['kicks-goal']).useKickBrandColor) {
    design.colors.accent = '#53FC18';
    design.colors.progress = '#53FC18';
    design.colors.border = '#53FC18';
  }

  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    id: generateWidgetId(),
    type: params.type,
    name: params.name,
    enabled: true,
    token: generateToken(24),
    createdAt: now,
    updatedAt: now,
    scene: { ...DEFAULT_SCENE },
    position: params.position ?? { xPercent: 50, yPercent: 50, anchor: 'center', scale: 1 },
    design,
    settings,
  };
}

const VALID_TYPES: WidgetType[] = [
  'alerts', 'chat', 'donation-goal', 'follower-goal', 'subscriber-goal', 'kicks-goal',
  'event-labels', 'activity-feed', 'emote-wall', 'emote-combo', 'now-playing', 'poll',
  'shoutout', 'viewer-counter', 'end-credits', 'the-cup', 'wheel-of-fortune', 'hype-train',
  'subathon-timer', 'pinned-message', 'top-donators', 'top-chatters',
  'points-streak-leaderboard', 'countdown', 'clock', 'ticker', 'recent-donations-marquee',
  'redeem-alert', 'giveaway-winner',
];

export function migrateWidgetConfig(raw: unknown): WidgetConfig {
  if (!raw || typeof raw !== 'object') {
    throw new Error('داده نامعتبر است');
  }
  const obj = raw as Record<string, unknown>;
  const type = obj.type as WidgetType;
  if (!VALID_TYPES.includes(type)) {
    throw new Error('نوع ویجت معتبر نیست');
  }
  const base = createWidgetConfig({
    type,
    name: typeof obj.name === 'string' && obj.name.trim() ? obj.name.trim() : 'ویجت واردشده',
  });
  const rawDesign = (obj.design && typeof obj.design === 'object' ? obj.design : {}) as Partial<WidgetDesign>;
  const rawSettings = (obj.settings && typeof obj.settings === 'object' ? obj.settings : {}) as Record<string, unknown>;
  const rawScene = (obj.scene && typeof obj.scene === 'object' ? obj.scene : {}) as Partial<WidgetConfig['scene']>;
  const rawPos = (obj.position && typeof obj.position === 'object' ? obj.position : {}) as Partial<WidgetConfig['position']>;

  return {
    ...base,
    schemaVersion: CURRENT_SCHEMA_VERSION,
    enabled: typeof obj.enabled === 'boolean' ? obj.enabled : true,
    scene: {
      width: typeof rawScene.width === 'number' && rawScene.width >= 200 ? rawScene.width : base.scene.width,
      height: typeof rawScene.height === 'number' && rawScene.height >= 200 ? rawScene.height : base.scene.height,
    },
    position: {
      xPercent: typeof rawPos.xPercent === 'number' ? Math.max(0, Math.min(100, rawPos.xPercent)) : base.position.xPercent,
      yPercent: typeof rawPos.yPercent === 'number' ? Math.max(0, Math.min(100, rawPos.yPercent)) : base.position.yPercent,
      anchor: (rawPos.anchor as PositionAnchor) || base.position.anchor,
      scale: typeof rawPos.scale === 'number' ? Math.max(0.5, Math.min(2, rawPos.scale)) : base.position.scale,
    },
    design: {
      ...base.design,
      ...rawDesign,
      colors: { ...base.design.colors, ...(rawDesign.colors ?? {}) },
      typography: { ...base.design.typography, ...(rawDesign.typography ?? {}) },
      shape: { ...base.design.shape, ...(rawDesign.shape ?? {}) },
      animation: { ...base.design.animation, ...(rawDesign.animation ?? {}) },
      sound: { ...base.design.sound, ...(rawDesign.sound ?? {}) },
    },
    settings: {
      ...(base.settings as unknown as Record<string, unknown>),
      ...rawSettings,
    } as unknown as WidgetSettingsMap[typeof type],
  };
}

export function validateWidgetImport(raw: unknown): {
  valid: boolean;
  errors: FieldValidationError[];
  configs: WidgetConfig[];
} {
  const errors: FieldValidationError[] = [];
  if (!raw || typeof raw !== 'object') {
    return {
      valid: false,
      errors: [{ field: 'root', messageFa: 'ساختار فایل JSON باید یک آبجکت یا آرایه‌ای از ویجت‌ها باشد.' }],
      configs: [],
    };
  }

  const list = Array.isArray(raw) ? raw : [raw];
  if (list.length === 0) {
    return {
      valid: false,
      errors: [{ field: 'root', messageFa: 'فهرست ویجت‌ها خالی است.' }],
      configs: [],
    };
  }

  const configs: WidgetConfig[] = [];
  list.forEach((item, idx) => {
    const prefix = list.length > 1 ? `آیتم ${idx + 1}.` : '';
    if (!item || typeof item !== 'object') {
      errors.push({ field: `${prefix}root`, messageFa: 'هر آیتم باید یک آبجکت تنظیمات ویجت باشد.' });
      return;
    }
    const obj = item as Record<string, unknown>;
    if (typeof obj.schemaVersion !== 'number' || obj.schemaVersion < 1) {
      errors.push({ field: `${prefix}schemaVersion`, messageFa: 'فیلد schemaVersion باید یک عدد معتبر (مثلاً 1) باشد.' });
    }
    if (typeof obj.type !== 'string' || !VALID_TYPES.includes(obj.type as WidgetType)) {
      errors.push({ field: `${prefix}type`, messageFa: 'فیلد type نامعتبر است یا با هیچ‌کدام از ۲۹ نوع ویجت پاتوق‌بات هم‌خوانی ندارد.' });
    }
    if (typeof obj.name !== 'string' || !obj.name.trim()) {
      errors.push({ field: `${prefix}name`, messageFa: 'فیلد name (نام ویجت) الزامی است و نباید خالی باشد.' });
    }
    if (!obj.design || typeof obj.design !== 'object') {
      errors.push({ field: `${prefix}design`, messageFa: 'بخش design در فایل یافت نشد یا ساختار آبجکت ندارد.' });
    }
    if (!obj.settings || typeof obj.settings !== 'object') {
      errors.push({ field: `${prefix}settings`, messageFa: 'بخش settings مخصوص ویجت در فایل یافت نشد.' });
    }
    if (obj.scene && typeof obj.scene === 'object') {
      const s = obj.scene as Record<string, unknown>;
      if (typeof s.width !== 'number' || typeof s.height !== 'number' || s.width < 200 || s.height < 200) {
        errors.push({ field: `${prefix}scene`, messageFa: 'ابعاد scene.width و scene.height باید عدد بزرگ‌تر از ۲۰۰ باشند.' });
      }
    }
  });

  if (errors.length > 0) {
    return { valid: false, errors, configs: [] };
  }

  for (const item of list) {
    configs.push(migrateWidgetConfig(item));
  }
  return { valid: true, errors: [], configs };
}
