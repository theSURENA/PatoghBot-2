import { BUILTIN_EMOTES } from '../design-system/media';
import type { ChannelPointReward, ChatEmoteSpan, WidgetEvent } from '../contract/types';

export const SAMPLE_CHANNEL = {
  slug: 'patogh_game',
  displayName: 'پاتوق گیم',
};

export interface SampleViewer {
  username: string;
  displayName: string;
  color: string;
  badges: string[];
}

export const SAMPLE_VIEWERS: SampleViewer[] = [
  { username: 'sara_gamer', displayName: 'سارا_گیمر', color: '#B5F23D', badges: ['sub', 'vip'] },
  { username: 'amirreza_pro', displayName: 'امیررضا', color: '#4CC3FF', badges: ['mod', 'og'] },
  { username: 'night_owl_fa', displayName: 'night_owl_fa', color: '#FFC24B', badges: ['founder', 'sub'] },
  { username: 'maryam_play', displayName: 'مریم', color: '#FF7898', badges: ['sub'] },
  { username: 'kian_play', displayName: 'کیان‌پلی', color: '#3DDC84', badges: ['top_chatter', 'sub'] },
  { username: 'parham_gg', displayName: 'پرهام', color: '#A7B8FF', badges: ['guest'] },
  { username: 'niloofar_kick', displayName: 'نیلوفر', color: '#FF9E64', badges: ['verified', 'vip'] },
  { username: 'reza_tehran', displayName: 'رضا_تهران', color: '#7EE8FA', badges: [] },
];

export const SAMPLE_DONATION_MESSAGES = [
  'دمت گرم، ادامه بده! امشب استریم عالیه',
  'برای هدف امشب و کیفیت بهتر صدا',
  'از طرف بچه‌های چت، خسته نباشی!',
  'این یکی برای چای وسط بازی',
  'خیلی با استریم امشب حال کردم، موفق باشی',
];

export interface SampleChatEntry {
  text: string;
  emotes: ChatEmoteSpan[];
  replyTo?: { author: string; snippet: string };
  isCommand?: boolean;
  isBot?: boolean;
}

const eLove = BUILTIN_EMOTES[1];
const eFire = BUILTIN_EMOTES[2];
const eGG = BUILTIN_EMOTES[0];
const eKek = BUILTIN_EMOTES[3];
const eChai = BUILTIN_EMOTES[10];

export const SAMPLE_CHAT_MESSAGES: SampleChatEntry[] = [
  {
    text: 'سلام به همه بچه‌های پاتوق! امشب چه بازی داریم؟',
    emotes: [],
  },
  {
    text: 'این حرکت فوق‌العاده بود patoghGG patoghFire',
    emotes: [
      { id: eGG.id, name: eGG.name, url: eGG.svgDataUri, start: 27, end: 35 },
      { id: eFire.id, name: eFire.name, url: eFire.svgDataUri, start: 36, end: 46 },
    ],
  },
  {
    text: 'موافقم واقعاً عالی بازی کردی patoghLove',
    emotes: [{ id: eLove.id, name: eLove.name, url: eLove.svgDataUri, start: 30, end: 40 }],
    replyTo: { author: 'امیررضا', snippet: 'این حرکت فوق‌العاده بود' },
  },
  {
    text: 'چای بریزید بچه‌ها patoghChai استریم تازه گرم شده patoghKEK',
    emotes: [
      { id: eChai.id, name: eChai.name, url: eChai.svgDataUri, start: 18, end: 28 },
      { id: eKek.id, name: eKek.name, url: eKek.svgDataUri, start: 49, end: 58 },
    ],
  },
  {
    text: '!امتیاز من چقدره؟',
    emotes: [],
    isCommand: true,
  },
];

export interface SampleSong {
  title: string;
  artist: string;
  requester: string;
  durationSec: number;
  elapsedSec: number;
  nextTitle: string;
  accent: string;
}

export const SAMPLE_SONGS: SampleSong[] = [
  {
    title: 'شب‌های روشن (نسخه لو-فای)',
    artist: 'پدرام و گروه شب',
    requester: 'سارا_گیمر',
    durationSec: 214,
    elapsedSec: 92,
    nextTitle: 'Night Drive — Synthwave Mix',
    accent: '#B5F23D',
  },
  {
    title: 'Midnight Horizon',
    artist: 'Kian Beats',
    requester: 'night_owl_fa',
    durationSec: 185,
    elapsedSec: 48,
    nextTitle: 'پاییز تهران — آکوستیک',
    accent: '#4CC3FF',
  },
  {
    title: 'ریتم باران',
    artist: 'آرش و دوستان',
    requester: 'مریم',
    durationSec: 240,
    elapsedSec: 130,
    nextTitle: 'Focus Mode — Chillhop',
    accent: '#3DDC84',
  },
];

export interface SamplePollData {
  question: string;
  remainingSec: number;
  totalSec: number;
  finished: boolean;
  options: Array<{ id: string; label: string; votes: number }>;
}

export const INITIAL_SAMPLE_POLL: SamplePollData = {
  question: 'بازی بعدی امشب چی باشه؟',
  remainingSec: 45,
  totalSec: 60,
  finished: false,
  options: [
    { id: 'opt1', label: 'کانتر ۲ رقابتی با چت', votes: 42 },
    { id: 'opt2', label: 'ماینکرفت سرور پاتوق', votes: 31 },
    { id: 'opt3', label: 'بازی ترسناک جدید', votes: 19 },
  ],
};

export interface SampleLeaderboardRow {
  name: string;
  amount?: number;
  messages?: number;
  points?: number;
  streakDays?: number;
}

export const SAMPLE_TOP_DONATORS: SampleLeaderboardRow[] = [
  { name: 'امیررضا', amount: 1200000 },
  { name: 'سارا_گیمر', amount: 650000 },
  { name: 'night_owl_fa', amount: 420000 },
  { name: 'مریم', amount: 250000 },
  { name: 'کیان‌پلی', amount: 150000 },
  { name: 'نیلوفر', amount: 120000 },
  { name: 'پرهام', amount: 90000 },
  { name: 'رضا_تهران', amount: 50000 },
  { name: 'آرمان', amount: 35000 },
  { name: 'سپهر', amount: 20000 },
];

export const SAMPLE_TOP_CHATTERS: SampleLeaderboardRow[] = [
  { name: 'کیان‌پلی', messages: 482, points: 9420, streakDays: 28 },
  { name: 'سارا_گیمر', messages: 419, points: 8650, streakDays: 21 },
  { name: 'مریم', messages: 365, points: 7120, streakDays: 17 },
  { name: 'night_owl_fa', messages: 298, points: 6340, streakDays: 14 },
  { name: 'امیررضا', messages: 254, points: 5890, streakDays: 12 },
  { name: 'پرهام', messages: 190, points: 4210, streakDays: 9 },
  { name: 'نیلوفر', messages: 154, points: 3600, streakDays: 6 },
];

export const SAMPLE_TICKER_RATES = [
  { key: 'usd' as const, label: 'دلار آزاد', value: '۶۹٬۴۰۰ تومان', delta: '+۱٫۲٪', up: true },
  { key: 'usdt' as const, label: 'تتر (USDT)', value: '۶۹٬۸۵۰ تومان', delta: '+۰٫۸٪', up: true },
  { key: 'gold18' as const, label: 'طلای ۱۸ عیار', value: '۴٬۵۶۰٬۰۰۰ تومان', delta: '-۰٫۴٪', up: false },
  { key: 'coin' as const, label: 'سکه امامی', value: '۵۲٬۳۰۰٬۰۰۰ تومان', delta: '+۰٫۶٪', up: true },
  { key: 'btc' as const, label: 'بیت‌کوین', value: '۹۷٬۴۲۰ دلار', delta: '+۲٫۵٪', up: true },
];

export const SAMPLE_WEATHER_BY_CITY: Record<string, { temp: string; cond: string }> = {
  تهران: { temp: '۱۶°', cond: 'آفتابی خنک' },
  شیراز: { temp: '۱۹°', cond: 'صاف و ملایم' },
  اصفهان: { temp: '۱۵°', cond: 'نیمه‌ابری' },
  مشهد: { temp: '۱۲°', cond: 'نسیم خنک' },
  تبریز: { temp: '۹°', cond: 'ابری' },
  رشت: { temp: '۱۷°', cond: 'بارانی سبک' },
};

export const INITIAL_CHANNEL_POINT_REWARDS: ChannelPointReward[] = [
  {
    id: 'rw_horn',
    title: 'پخش صدای بوق',
    cost: 500,
    color: '#B5F23D',
    icon: 'volume',
    enabled: true,
    inputRequirement: 'none',
    globalCooldownSec: 15,
    userCooldownSec: 30,
    maxPerStream: 0,
    allowedRoles: ['everyone'],
    requireManualApproval: false,
    actions: [
      {
        id: 'act_1',
        type: 'play_sound',
        delayMs: 0,
        durationMs: 1200,
        config: { soundSource: 'builtin:horn', volume: 0.9, trimStartSec: 0, trimEndSec: 1.2 },
      },
      {
        id: 'act_2',
        type: 'text_alert',
        delayMs: 150,
        durationMs: 3500,
        config: { template: '{name} بوق صحنه را زد!' },
      },
    ],
  },
  {
    id: 'rw_cat',
    title: 'نمایش عکس گربه',
    cost: 1000,
    color: '#FFC24B',
    icon: 'image',
    enabled: true,
    inputRequirement: 'optional',
    globalCooldownSec: 30,
    userCooldownSec: 60,
    maxPerStream: 10,
    allowedRoles: ['everyone'],
    requireManualApproval: false,
    actions: [
      {
        id: 'act_3',
        type: 'show_image',
        delayMs: 0,
        durationMs: 4000,
        config: { mediaSource: 'builtin:heart', mediaSizePx: 140, mediaPosition: 'center', enterAnim: 'bounce', exitAnim: 'fade' },
      },
      {
        id: 'act_4',
        type: 'play_sound',
        delayMs: 0,
        durationMs: 800,
        config: { soundSource: 'builtin:pop', volume: 0.85 },
      },
    ],
  },
  {
    id: 'rw_hydrate',
    title: 'هایدرات',
    cost: 300,
    color: '#4CC3FF',
    icon: 'droplet',
    enabled: true,
    inputRequirement: 'none',
    globalCooldownSec: 120,
    userCooldownSec: 300,
    maxPerStream: 0,
    allowedRoles: ['everyone'],
    requireManualApproval: false,
    actions: [
      {
        id: 'act_5',
        type: 'text_alert',
        delayMs: 0,
        durationMs: 4000,
        config: { template: '{name} یادآوری کرد یک لیوان آب بخوری!' },
      },
      {
        id: 'act_6',
        type: 'play_sound',
        delayMs: 0,
        durationMs: 900,
        config: { soundSource: 'builtin:fresh-air', volume: 0.75 },
      },
    ],
  },
  {
    id: 'rw_pick_game',
    title: 'انتخاب بازی',
    cost: 2500,
    color: '#3DDC84',
    icon: 'gamepad',
    enabled: true,
    inputRequirement: 'required',
    globalCooldownSec: 300,
    userCooldownSec: 600,
    maxPerStream: 3,
    allowedRoles: ['sub', 'vip', 'mod'],
    requireManualApproval: true,
    actions: [
      {
        id: 'act_7',
        type: 'text_alert',
        delayMs: 0,
        durationMs: 5500,
        config: { template: '{name} بازی «{message}» را پیشنهاد داد!' },
      },
      {
        id: 'act_8',
        type: 'chat_message',
        delayMs: 300,
        durationMs: 1000,
        config: { template: 'درخواست انتخاب بازی از {name} ثبت شد: {message}' },
      },
    ],
  },
  {
    id: 'rw_msg_stream',
    title: 'پیام روی استریم',
    cost: 750,
    color: '#FF5C7A',
    icon: 'message',
    enabled: true,
    inputRequirement: 'required',
    globalCooldownSec: 20,
    userCooldownSec: 45,
    maxPerStream: 0,
    allowedRoles: ['everyone'],
    requireManualApproval: false,
    actions: [
      {
        id: 'act_9',
        type: 'text_alert',
        delayMs: 0,
        durationMs: 5000,
        config: { template: 'پیام {name}: {message}' },
      },
      {
        id: 'act_10',
        type: 'tts',
        delayMs: 250,
        durationMs: 3000,
        config: { template: '{name} گفت: {message}', ttsVoice: 'fa-IR', ttsRate: 1 },
      },
    ],
  },
];

export function pickRandom<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function createInitialSeededFeedEvents(): WidgetEvent[] {
  const now = Date.now();
  return [
    {
      id: 'ev_seed_1',
      type: 'donation',
      at: new Date(now - 90_000).toISOString(),
      channel: SAMPLE_CHANNEL,
      actor: SAMPLE_VIEWERS[0],
      data: { amount: 200000, currency: 'IRT', message: SAMPLE_DONATION_MESSAGES[0], source: 'donofa' },
    },
    {
      id: 'ev_seed_2',
      type: 'subscribe',
      at: new Date(now - 180_000).toISOString(),
      channel: SAMPLE_CHANNEL,
      actor: SAMPLE_VIEWERS[2],
      data: { months: 4, tier: '1' },
    },
    {
      id: 'ev_seed_3',
      type: 'follow',
      at: new Date(now - 260_000).toISOString(),
      channel: SAMPLE_CHANNEL,
      actor: SAMPLE_VIEWERS[3],
      data: {},
    },
    {
      id: 'ev_seed_4',
      type: 'raid',
      at: new Date(now - 420_000).toISOString(),
      channel: SAMPLE_CHANNEL,
      actor: SAMPLE_VIEWERS[6],
      data: { viewers: 34 },
    },
  ];
}
