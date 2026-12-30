import { evaluateRules, legacyCriteria } from '../../../public/js/donation-rule.mjs';
import type {
  ActionStep,
  ActivityDay,
  ChatFilter,
  ChatMessage,
  CustomCommand,
  GifDonationTier,
  ObsDockConfig,
  PollOption,
  SocialLinks,
} from '../types/patogh';

const PERSIAN_NUMBER_FORMATTER = new Intl.NumberFormat('fa-IR');
const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

export function toPersianDigits(input: string | number): string {
  return String(input).replace(/\d/g, (digit) => PERSIAN_DIGITS[Number(digit)] ?? digit);
}

export function formatFaNumber(value: number): string {
  if (!Number.isFinite(value)) return '۰';
  return PERSIAN_NUMBER_FORMATTER.format(Math.round(value));
}

export function formatToman(amount: number): string {
  return `${formatFaNumber(amount)} تومان`;
}

export function formatDurationMinutes(totalMinutes: number): string {
  const safe = Math.max(0, Math.floor(totalMinutes));
  const hours = Math.floor(safe / 60);
  const mins = safe % 60;
  if (hours === 0) return `${formatFaNumber(mins)} دقیقه`;
  if (mins === 0) return `${formatFaNumber(hours)} ساعت`;
  return `${formatFaNumber(hours)} ساعت و ${formatFaNumber(mins)} دقیقه`;
}

export function formatLocalTimeFa(timestampMs: number): string {
  try {
    return new Intl.DateTimeFormat('fa-IR', {
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(timestampMs));
  } catch {
    const d = new Date(timestampMs);
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    return toPersianDigits(`${hh}:${mm}`);
  }
}

export function formatJalaliDate(date: Date = new Date()): string {
  try {
    return new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date);
  } catch {
    return '۱۴۰۳/۱۲/۲۵';
  }
}

export function formatRelativeTimeFa(timestampMs: number, nowMs: number = Date.now()): string {
  const diffSec = Math.max(0, Math.floor((nowMs - timestampMs) / 1000));
  if (diffSec < 45) return 'هم‌اکنون';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${formatFaNumber(diffMin)} دقیقه پیش`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${formatFaNumber(diffHour)} ساعت پیش`;
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay === 1) return 'دیروز';
  return `${formatFaNumber(diffDay)} روز پیش`;
}

export function formatJalaliDateTimeFa(timestampMs: number): string {
  const d = new Date(timestampMs);
  return `${formatJalaliDate(d)} · ${formatLocalTimeFa(timestampMs)}`;
}

export function formatJalaliMonth(date: Date = new Date()): string {
  try {
    return new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
      month: 'long',
      year: 'numeric',
    }).format(date);
  } catch {
    return 'اسفند ۱۴۰۳';
  }
}

export function filterChatMessages(
  messages: ChatMessage[],
  filter: ChatFilter,
  searchQuery = ''
): ChatMessage[] {
  const q = searchQuery.trim().toLowerCase();
  return messages.filter((msg) => {
    if (msg.deleted) return false;
    // Pinned message is rendered separately at the top of Cockpit and not duplicated in the main feed
    if (msg.pinned) return false;
    if (filter === 'commands' && !msg.isCommand && !msg.text.startsWith('!')) return false;
    if (filter === 'donations' && !msg.isDonationNotice) return false;
    if (filter === 'mods' && !msg.badges.includes('mod') && !msg.badges.includes('streamer')) {
      return false;
    }
    if (q) {
      const hay = `${msg.displayName} ${msg.username} ${msg.text}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export function calculatePollPercentages(
  options: PollOption[]
): Array<PollOption & { percent: number }> {
  const total = options.reduce((acc, opt) => acc + Math.max(0, opt.votes), 0);
  if (total === 0) {
    return options.map((opt) => ({ ...opt, percent: 0 }));
  }
  const raw = options.map((opt) => (Math.max(0, opt.votes) / total) * 100);
  const pct = raw.map(Math.floor);
  let rest = 100 - pct.reduce((a, b) => a + b, 0);
  const order = raw.map((v, idx) => [v - pct[idx], idx] as const).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  for (const [, idx] of order) { if (rest <= 0) break; pct[idx] += 1; rest -= 1; }
  return options.map((opt, idx) => ({ ...opt, percent: pct[idx] }));
}

export function buildObsOverlayUrl(
  baseOrigin: string,
  overlayKind: string,
  displayToken: string
): string {
  const cleanOrigin = baseOrigin.replace(/\/+$/, '');
  const cleanToken = encodeURIComponent(displayToken.trim());
  return `${cleanOrigin}/widget/${encodeURIComponent(overlayKind)}?token=${cleanToken}`;
}

export function buildRaffleOverlayUrl(
  baseOrigin: string,
  raffleToken: string,
  theme = 'amber-glass'
): string {
  const cleanOrigin = baseOrigin.replace(/\/+$/, '');
  const params = new URLSearchParams({
    token: raffleToken.trim(),
    theme,
  });
  return `${cleanOrigin}/raffle-overlay?${params.toString()}`;
}

export function buildObsMonitorUrl(
  baseOrigin: string,
  monitorToken: string,
  dockConfig?: Partial<ObsDockConfig>
): string {
  const cleanOrigin = baseOrigin.replace(/\/+$/, '');
  const params = new URLSearchParams({
    token: monitorToken.trim(),
  });
  if (dockConfig) {
    if (dockConfig.family) params.set('family',dockConfig.family);
    if (dockConfig.lineHeight) params.set('spacing',String(dockConfig.lineHeight));
    if (dockConfig.bold) params.set('bold','1');
    if (dockConfig.theme) params.set('theme', dockConfig.theme);
    if (dockConfig.accentColor) params.set('accent', dockConfig.accentColor);
    if (typeof dockConfig.fontSize === 'number') params.set('font', String(dockConfig.fontSize));
    if (dockConfig.layout) params.set('layout', dockConfig.layout);
    const hidden: string[] = [];
    if (dockConfig.showHeader === false) hidden.push('header');
    if (dockConfig.showPinned === false) hidden.push('pinned');
    if (dockConfig.showGoal === false) hidden.push('goal');
    if (dockConfig.showEvents === false) hidden.push('events');
    if (dockConfig.showComposer === false) hidden.push('composer');
    if (dockConfig.showBadges === false) hidden.push('badges');
    for (const badge of dockConfig.hiddenBadges || []) hidden.push('badge-' + badge);
    if (hidden.length > 0) params.set('hide', hidden.join(','));
  }
  return `${cleanOrigin}/monitor.html?${params.toString()}`;
}

export function buildSocialCommands(socials: SocialLinks): CustomCommand[] {
  const entries: Array<{
    key: keyof SocialLinks;
    trigger: string;
    label: string;
  }> = [
    { key: 'instagram', trigger: '!اینستا', label: 'اینستاگرام' },
    { key: 'x', trigger: '!توییتر', label: 'ایکس (توییتر)' },
    { key: 'telegram', trigger: '!تلگرام', label: 'کانال تلگرام' },
    { key: 'youtube', trigger: '!یوتیوب', label: 'یوتیوب' },
    { key: 'discord', trigger: '!دیسکورد', label: 'سرور دیسکورد' },
    { key: 'twitch', trigger: '!توییچ', label: 'کانال توییچ' },
  ];

  const created: CustomCommand[] = [];
  for (const item of entries) {
    const raw = socials[item.key].trim();
    if (!raw) continue;
    created.push({
      id: `social-${item.key}`,
      trigger: item.trigger,
      response: `${item.label}: ${raw}`,
      enabled: true,
      cooldownSec: 15,
      role: 'everyone',
      usageCount: 0,
    });
  }
  return created;
}

export function buildReportCsv(days: ActivityDay[], scope?: {range:string; exportedAt:string}): string {
  const header = 'تاریخ جلالی,روز,تعداد پیام,اجرای دستور,دنبال‌کننده جدید,مجموع دونیت (تومان)' + (scope ? ',بازه,منطقه زمانی,زمان تهیه UTC' : '');
  const rows = days.map((d) => {
    const safeDate = `"${d.jalaliDate.replace(/"/g, '""')}"`;
    const safeLabel = `"${d.label.replace(/"/g, '""')}"`;
    return `${safeDate},${safeLabel},${d.messages},${d.commands},${d.newFollowers},${d.donationsTotal}` + (scope ? `,${scope.range},Asia/Tehran,${scope.exportedAt}` : '');
  });
  return `\uFEFF${[header, ...rows].join('\n')}`;
}

export function normalizeCommandTrigger(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  return trimmed.startsWith('!') ? trimmed : `!${trimmed}`;
}

export function gifCriteria(tier: GifDonationTier) {
  return tier.criteria ?? legacyCriteria(tier.minAmount,tier.maxAmount ?? null);
}
export function evaluateGifTiers(tiers:GifDonationTier[], event:{amount:number;source?:string;message?:string}) {
  const match=evaluateRules(tiers.map(t=>({...t,min_amount:t.minAmount,max_amount:t.maxAmount??null,criteria:gifCriteria(t)})),event);
  return {winner: tiers.find(t=>t.id===match.winner?.id)??null, ranked:match.ranked.map(r=>r.id as string),results:match.results};
}
export function findMatchingGifTier(tiers:GifDonationTier[],amount:number):GifDonationTier|null {
  return evaluateGifTiers(tiers,{amount}).winner;
}

export function reorderActionSteps(
  steps: ActionStep[],
  fromIndex: number,
  toIndex: number
): ActionStep[] {
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= steps.length ||
    toIndex >= steps.length ||
    fromIndex === toIndex
  ) {
    return steps;
  }
  const next = [...steps];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

const PERSIAN_TO_LATIN_MAP: Record<string, string> = {
  '۰': '0',
  '۱': '1',
  '۲': '2',
  '۳': '3',
  '۴': '4',
  '۵': '5',
  '۶': '6',
  '۷': '7',
  '۸': '8',
  '۹': '9',
};

export function parseDurationToSeconds(duration: string): number {
  const normalized = duration
    .trim()
    .replace(/[۰-۹]/g, (ch) => PERSIAN_TO_LATIN_MAP[ch] ?? ch);
  const parts = normalized.split(':').map((p) => Number(p));
  if (parts.length === 2 && parts.every((n) => Number.isFinite(n) && n >= 0)) {
    return Math.max(10, parts[0] * 60 + parts[1]);
  }
  if (parts.length === 3 && parts.every((n) => Number.isFinite(n) && n >= 0)) {
    return Math.max(10, parts[0] * 3600 + parts[1] * 60 + parts[2]);
  }
  return 210;
}

export function formatSecondsToClock(totalSec: number): string {
  const safe = Math.max(0, Math.floor(totalSec));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return toPersianDigits(`${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`);
}


