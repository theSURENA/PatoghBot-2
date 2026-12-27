import type { CommandRow, TimerRow } from './studio';
// Real-backend adapter: maps live PatoghBot API payloads onto the Studio
// UI state shapes. Demo data is never mixed into a real session.
import type {
  ChatMessage, CustomCommand, ChatTimer, DonationRecord, LeaderboardUser,
  ModeratorItem, StreamEvent,
} from '../types/patogh';

export const faTime = (ms: number) =>
  ms ? new Date(ms).toLocaleString('fa-IR', { timeZone: 'Asia/Tehran', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—';

export function mapChat(items: any[] = []): ChatMessage[] {
  return items.map((r) => ({
    id: String(r.id), senderId: r.sender_id,
    username: r.username || '',
    displayName: r.username || '',
    nameColor: r.color || '#F3EBD6',
    avatarInitials: (r.username || '?').slice(0, 2).toUpperCase(),
    text: r.content || '',
    timestampMs: r.created_at || Date.now(),
    badges: [
      ...((r.badges || []).map((b: any) => {
        const t = typeof b === 'string' ? b : b.type;
        return t === 'broadcaster' ? 'streamer' : t === 'moderator' ? 'mod' : t === 'subscriber' ? 'sub' : t;
      }).filter((t: string) => ['streamer','mod','vip','sub','bot','og','founder','top_chatter','verified','staff','sub_gifter','level'].includes(t))),
      ...(r.guest_streamer ? ['guest'] : []),
    ].filter((t: string, i: number, a: string[]) => a.indexOf(t) === i && !(t === 'streamer' && r.guest_streamer)),
    guestEndorsed: r.guest_endorsed === true,
    level: Number.isSafeInteger(r.kick_level) && r.kick_level > 0 ? r.kick_level : null,
    pinned: !!r.pinned,
    replyTo: r.reply_to_username ? { username: r.reply_to_username, text: r.reply_to_content || '' } : undefined,
    isCommand: !!r.is_command,
  }));
}

export function mapCommands(items: CommandRow[] = []): CustomCommand[] {
  return items.map((r) => ({
    id: String(r.id), trigger: '!' + r.name, response: r.response || '',
    enabled: !!r.enabled, cooldownSec: r.cooldown_sec || 0,
    role: r.required_role === 'moderator' ? 'mod' : r.required_role === 'subscriber' ? 'sub'
      : r.required_role && r.required_role !== 'all' ? r.required_role : 'everyone',
    minMessages: r.min_messages ?? 0,
    usageCount: r.uses || 0,
  }));
}

export function mapTimers(items: TimerRow[] = []): ChatTimer[] {
  return items.map((r) => ({
    id: String(r.id), name: r.name || '', lastSent: faTime(r.last_sent ?? 0), ...(r.last_sent ? {lastSentAt:Number(r.last_sent)} : {}), message: r.message || '',
    liveOnly: r.live_only !== false,
    intervalMinutes: Math.max(1, Math.round((r.interval_sec || 900) / 60)),
    minMessages: r.min_messages || 0, enabled: !!r.enabled,
  }));
}

export function mapDonations(items: any[] = [], streamStartedAt?: number | null): DonationRecord[] {
  const ids = new Set<string>();
  const seenComposite = new Map<string, number>();
  return items.filter(d => {
    if (!d || typeof d !== "object") return false;
    if (d.id == null && !d.external_id) return true;
    const key = [d.source || 'donofa', d.id ?? d.external_id].join(':');
    if (ids.has(key)) return false;
    ids.add(key);
    return true;
  }).map((d, i) => {
    const stamp=Number(d.created_at);
    const ms = d.time_known === false || d.time_known === 0 || !Number.isFinite(stamp) || stamp<=0 ? 0 : stamp;
    const composite = [d.source || 'donofa', d.donor || '', d.amount || 0, ms, d.message || ''].join(':');
    const occurrence = seenComposite.get(composite) || 0;
    seenComposite.set(composite, occurrence + 1);
    return {
      id: String(d.id ?? d.external_id ?? `${composite}#${occurrence}`), donorName: d.donor || d.donorName || 'ناشناس',
      amount: Number(d.amount) || 0, message: d.message || '',
      timestamp: ms ? faTime(ms) : '—', createdAtMs: ms,
      currency:d.currency, original_amount:d.original_amount, rate_toman:d.rate_toman, rate_at:d.rate_at, rate_source:d.rate_source,
      platform: d.source === 'foreign' ? 'foreign' : d.source === 'reymit' ? 'reymit' : 'donofa',
      isCurrentStream: !!(streamStartedAt && ms >= streamStartedAt),
    };
  });
}

export function mapLeaderboard(items: any[] = []): LeaderboardUser[] {
  const seen = new Set<string>();
  return items
    .filter((u) => {
      const key = String(u.username || '').toLowerCase();
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .map((u) => ({
      rank: 0, username: u.username || '', points: Number(u.points) || 0,
      watchMinutes: u.watch_minutes || 0, messagesCount: u.message_count || 0, streakDays: u.streak_days || 0,
    }))
    .sort((a, b) => b.points - a.points || b.watchMinutes - a.watchMinutes || a.username.localeCompare(b.username))
    .map((u, i) => ({ ...u, rank: i + 1 }));
}

export function mapEvents(items: any[] = []): StreamEvent[] {
  const titles: Record<string, string> = { renew: 'تمدید اشتراک', follow: 'فالو جدید', sub: 'اشتراک جدید', gift: 'گیفت‌ساب', raid: 'رید', donation: 'دونیت' };
  return items.map((e, i) => ({
    at: e.at, id: [e.at, e.type, i].join('-'), type: ['gift','renew'].includes(e.type) ? 'sub' : (e.type || 'system'),
    title: titles[e.type] || 'رویداد', detail: e.username || '',
    timestamp: e.at ? faTime(e.at) : '—', amount: e.amount,
  }));
}

export function mapModerators(items: any[] = []): ModeratorItem[] {
  return items.map((m) => ({
    id: String(m.kick_user_id ?? m.id), username: m.username || '',
    displayName: m.username || '', addedAt: m.added_at ? faTime(m.added_at) : '—',
    canEditCommands: m.edit_commands !== 0, canManageRaffle: m.manage_raffle !== 0, permissions:m.permissions, canManagePoints:m.permissions?.points !== false,
  } as unknown as ModeratorItem));
}

// ---- Reports / top donors / widgets (real shapes) ----
import type { ReportsData, WidgetItem } from '../types/patogh';

export const EMPTY_REPORTS: ReportsData = {
  today: { messages: 0, messagesDelta: '—', activeChatters: 0, commandsRun: 0, commandsDelta: '—',
    donationsTotal: 0, donationsDelta: '—', followers: null, followersDelta: '—', watchHours: 0, watchDelta: '—' },
  week: { messages: 0, activeChatters: 0, commandsRun: 0, donationsTotal: 0 },
  month: { messages: 0, activeChatters: 0, commandsRun: 0, donationsTotal: 0 },
  dailySeries: [], monthlyDonations: [],
};

export function mapReports(stats: any): ReportsData {
  if (!stats) return EMPTY_REPORTS;
  return {
    currentWeekIndex: stats.currentWeekIndex,
    today: { ...EMPTY_REPORTS.today, ...(stats.today || {}),
      followers: stats.today?.followersKnown === false ? null : stats.today?.followers ?? null },
    week: { ...EMPTY_REPORTS.week, ...(stats.week || {}) },
    month: { ...EMPTY_REPORTS.month, ...(stats.month || {}) },
    dailySeries: Array.isArray(stats.dailySeries) ? stats.dailySeries : [],
    monthlyDonations: Array.isArray(stats.monthlyDonations) ? stats.monthlyDonations : [],
  };
}

type LiveCounters = {
  chat_today?: number; commands_today?: number; donations_today?: number; donations_source?: string;
  follows_today?: number; followers_count?: number | null; followers_updated_at?: number | null;
};

function delta(today: number, yesterday: number) {
  if (!yesterday) return today ? 'دیروز داده‌ای نبود' : 'بدون تغییر نسبت به دیروز';
  const percent = Math.round(100 * (today - yesterday) / yesterday);
  return (percent > 0 ? '+' : '') + percent.toLocaleString('fa-IR') + '٪ نسبت به دیروز';
}

// Apply one snapshot to the cards, comparisons and chart buckets together.
// Repeated WS and polling snapshots must never add a donation twice.
export function withLiveCounters(report: ReportsData, c: LiveCounters): ReportsData {
  const { today: prev, dailySeries } = report;
  const messages = c.chat_today ?? prev.messages;
  const commandsRun = c.commands_today ?? prev.commandsRun;
  const donationsTotal = c.donations_today ?? prev.donationsTotal;
  const latest = dailySeries.at(-1);
  const yesterday = dailySeries.at(-2);
  const follows = c.follows_today ?? latest?.newFollowers;
  const adjust = (period: ReportsData['week']) => ({
    ...period, messages: period.messages + messages - prev.messages,
    commandsRun: period.commandsRun + commandsRun - prev.commandsRun,
    donationsTotal: period.donationsTotal + donationsTotal - prev.donationsTotal,
  });
  return {
    ...report,
    followersUpdatedAt: c.followers_updated_at ?? report.followersUpdatedAt,
    donationSource: c.donations_source ?? report.donationSource,
    today: {
      ...prev, messages, commandsRun, donationsTotal,
      followers: c.followers_count === undefined ? prev.followers : c.followers_count,
      followersDelta: follows === undefined ? prev.followersDelta : follows ? '+' + follows.toLocaleString('fa-IR') + ' نفر امروز' : 'امروز فالو جدیدی ثبت نشده',
      messagesDelta: yesterday ? delta(messages, yesterday.messages) : prev.messagesDelta,
      commandsDelta: yesterday ? delta(commandsRun, yesterday.commands) : prev.commandsDelta,
      donationsDelta: yesterday ? delta(donationsTotal, yesterday.donationsTotal) : prev.donationsDelta,
    },
    week: adjust(report.week), month: adjust(report.month),
    dailySeries: latest ? [...dailySeries.slice(0,-1), { ...latest, messages, commands: commandsRun,
      newFollowers: follows ?? latest.newFollowers, donationsTotal }] : [],
    monthlyDonations: report.monthlyDonations.map((week,i) => i === report.currentWeekIndex
      ? { ...week, amount: week.amount + donationsTotal - prev.donationsTotal } : week),
  };
}

const WIDGET_KIND: Record<string, WidgetItem['kind']> = {
  chat: 'stream-chat', alerts: 'event-alerts', 'donation-goal': 'donation-goal',
  'follower-goal': 'follower-goal', 'subscriber-goal': 'follower-goal', 'kicks-goal': 'donation-goal',
  'event-labels': 'latest-donation', 'activity-feed': 'latest-donation', 'emote-wall': 'stream-chat',
  'emote-combo': 'stream-chat', 'now-playing': 'now-playing', poll: 'live-poll',
  shoutout: 'shoutout-card', 'viewer-counter': 'live-viewers', 'end-credits': 'static-text',
  'the-cup': 'game-counter', 'wheel-of-fortune': 'raffle-winner', 'hype-train': 'hype-train',
  'subathon-timer': 'countdown-timer', 'pinned-message': 'pinned-message',
  'top-donators': 'top-donors', 'top-chatters': 'points-leaderboard',
  'points-streak-leaderboard': 'points-leaderboard', countdown: 'countdown-timer',
  clock: 'jalali-clock', ticker: 'rotating-banner', 'recent-donations-marquee': 'latest-donation',
  'redeem-alert': 'channel-points-stage', 'giveaway-winner': 'raffle-winner',
};
const WIDGET_CATEGORY: Record<string, WidgetItem['category']> = {
  chat: 'چت و پیام', 'pinned-message': 'چت و پیام', 'emote-wall': 'چت و پیام', 'emote-combo': 'چت و پیام',
  alerts: 'دونیت و هدف', 'donation-goal': 'دونیت و هدف', 'follower-goal': 'دونیت و هدف',
  'subscriber-goal': 'دونیت و هدف', 'kicks-goal': 'دونیت و هدف', 'top-donators': 'دونیت و هدف',
  'recent-donations-marquee': 'دونیت و هدف', 'redeem-alert': 'دونیت و هدف',
  poll: 'تعامل و بازی', 'wheel-of-fortune': 'تعامل و بازی', 'hype-train': 'تعامل و بازی',
  'giveaway-winner': 'تعامل و بازی', 'the-cup': 'تعامل و بازی', shoutout: 'تعامل و بازی',
};
export function mapWidgets(items: any[] = []): WidgetItem[] {
  return items.map((w) => {
    const design = w.design || {};
    const scene = w.scene || {};
    return {
      id: String(w.id),
      kind: WIDGET_KIND[w.type] || 'static-text',
      serverType: w.type,
      name: w.name || w.type,
      category: WIDGET_CATEGORY[w.type] || 'اطلاعات و دکور',
      description: w.description || 'ویجت واقعی کانال شما — پیش‌نمایش و لینک OBS از همین‌جا مدیریت می‌شود.',
      recommendedWidth: scene.width || 520,
      recommendedHeight: scene.height || 320,
      themePack: 'amber-glass',
      accentColor: design.accentColor || design.accent || '#2A5C42',
      fontSize: design.fontSize || 14,
      radius: design.radius ?? design.borderRadius ?? 18,
      glassOpacity: design.glassOpacity ?? 62,
      blurPx: design.blurPx ?? 18,
      positionX: w.position?.x ?? 6,
      positionY: w.position?.y ?? 18,
      durationSec: w.settings?.durationSec ?? 0,
      soundEnabled: !!w.settings?.soundEnabled,
      gifEnabled: !!w.settings?.gifEnabled,
      obsToken: w.token && !w.token_masked ? w.token : '',
      tokenMasked: !!w.token_masked,
      enabled: w.enabled !== false,
    } as WidgetItem;
  });
}
