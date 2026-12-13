// Real-backend adapter: maps live PatoghBot API payloads onto the Studio
// UI state shapes. Demo data is never mixed into a real session.
import type {
  ChatMessage, CustomCommand, ChatTimer, DonationRecord, LeaderboardUser,
  ModeratorItem, StreamEvent,
} from '../types/patogh';

export const faTime = (ms: number) =>
  ms ? new Date(ms).toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' }) : '—';

export function mapChat(items: any[] = []): ChatMessage[] {
  return items.map((r) => ({
    id: String(r.id),
    username: r.username || '',
    displayName: r.username || '',
    nameColor: r.color || '#FFC966',
    avatarInitials: (r.username || '?').slice(0, 2).toUpperCase(),
    text: r.content || '',
    timestampMs: r.created_at || Date.now(),
    badges: (r.badges || []).map((b: any) => {
      const t = typeof b === 'string' ? b : b.type;
      return t === 'broadcaster' ? 'streamer' : t === 'moderator' ? 'mod' : t;
    }).filter((t: string) => ['streamer','mod','vip','sub','follower','bot'].includes(t)),
    pinned: !!r.pinned,
    replyTo: r.reply_to_username ? { username: r.reply_to_username, text: r.reply_to_content || '' } : undefined,
    isCommand: !!r.is_command,
    isSuspicious: !!r.flagged,
  }));
}

export function mapCommands(items: any[] = []): CustomCommand[] {
  return items.map((r) => ({
    id: String(r.id), trigger: '!' + r.name, response: r.response || '',
    enabled: !!r.enabled, cooldownSec: r.cooldown_sec || 0,
    role: r.required_role === 'mod' ? 'mod' : r.required_role === 'sub' ? 'sub' : 'everyone',
    usageCount: r.uses || 0,
  }));
}

export function mapTimers(items: any[] = []): ChatTimer[] {
  return items.map((r) => ({
    id: String(r.id), name: r.name || '', message: r.message || '',
    intervalMinutes: Math.max(1, Math.round((r.interval_sec || 900) / 60)),
    minMessages: 0, enabled: !!r.enabled,
  }));
}

export function mapDonations(items: any[] = []): DonationRecord[] {
  return items.map((d, i) => ({
    id: String(d.id ?? i), donorName: d.donor || d.donorName || 'ناشناس',
    amount: Number(d.amount) || 0, message: d.message || '',
    timestamp: d.created_at ? faTime(d.created_at) : '—',
    platform: d.source === 'reymit' ? 'reymit' : 'donofa',
  }));
}

export function mapLeaderboard(items: any[] = []): LeaderboardUser[] {
  return items.map((u, i) => ({
    rank: i + 1, username: u.username || '', points: u.points || 0,
    watchMinutes: u.watch_minutes || 0, messagesCount: 0, streakDays: u.streak_days || 0,
  }));
}

export function mapEvents(items: any[] = []): StreamEvent[] {
  const titles: Record<string, string> = { follow: 'فالو جدید', sub: 'اشتراک جدید', gift: 'گیفت‌ساب', raid: 'رید', donation: 'دونیت' };
  return items.map((e, i) => ({
    id: String(i), type: e.type === 'gift' ? 'sub' : (e.type || 'system'),
    title: titles[e.type] || 'رویداد', detail: e.username || '',
    timestamp: e.at ? faTime(e.at) : '—', amount: e.amount,
  }));
}

export function mapModerators(items: any[] = []): ModeratorItem[] {
  return items.map((m) => ({
    id: String(m.kick_user_id ?? m.id), username: m.username || '',
    displayName: m.username || '', addedAt: m.created_at ? faTime(m.created_at) : '—',
    canEditCommands: true, canManageRaffle: true, canViewDonations: true,
  } as unknown as ModeratorItem));
}
