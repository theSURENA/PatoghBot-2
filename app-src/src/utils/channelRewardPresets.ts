import type { ActionStep, ChannelPointReward } from '../types/patogh';

export type BadgeKind = 'VIP' | 'OG';
export type RewardCategory = 'interaction' | 'show' | 'loyalty';

export interface RewardPreset {
  title: string;
  description: string;
  cost: number;
  iconKey: ChannelPointReward['iconKey'];
  backgroundColor: string;
  requiresInput: boolean;
  template: string;
  category: RewardCategory;
  manualBadge?: BadgeKind;
}

export const REWARD_PRESETS: readonly RewardPreset[] = [
  { category: 'interaction', title: 'وقت آب خوردن', description: 'یک لیوان آب بخور!', cost: 500, iconKey: 'sparkles', backgroundColor: '#35A7FF', requiresInput: false, template: '{user} یادآوری کرد آب بخور!' },
  { category: 'show', title: 'جشن روی صحنه', description: 'یک پیام جشن روی استریم ظاهر شود.', cost: 1200, iconKey: 'flame', backgroundColor: '#F89131', requiresInput: false, template: 'جشن به افتخار {user}!' },
  { category: 'show', title: 'پیام روی استریم', description: 'پیام کوتاه خود را بنویس؛ پس از تأیید روی صحنه می‌آید.', cost: 1500, iconKey: 'mic', backgroundColor: '#854DFF', requiresInput: true, template: '{user}: {input}' },
  { category: 'interaction', title: 'سؤال از استریمر', description: 'سؤالت را بنویس تا استریمر آن را بررسی کند.', cost: 900, iconKey: 'zap', backgroundColor: '#FFD23C', requiresInput: true, template: 'سؤال {user}: {input}' },
  { category: 'interaction', title: 'پیشنهاد آهنگ', description: 'نام آهنگ را برای بررسی استریمر بنویس؛ پخش خودکار نیست.', cost: 2000, iconKey: 'music', backgroundColor: '#12C8B1', requiresInput: true, template: 'پیشنهاد {user}: {input}' },
  { category: 'interaction', title: 'چالش استریمر', description: 'یک چالش کوتاه و مناسب استریم پیشنهاد بده؛ استریمر پس از بررسی انتخاب می‌کند.', cost: 3000, iconKey: 'zap', backgroundColor: '#E77C35', requiresInput: true, template: 'چالش پیشنهادی {user}: {input}' },
  { category: 'interaction', title: 'انتخاب بازی بعدی', description: 'بازی پیشنهادی خود را بنویس؛ انتخاب نهایی با استریمر است.', cost: 5000, iconKey: 'zap', backgroundColor: '#3D7AD8', requiresInput: true, template: 'پیشنهاد بازی از {user}: {input}' },
  { category: 'interaction', title: 'داستان یک دقیقه‌ای', description: 'موضوع یک داستان کوتاه را پیشنهاد بده؛ استریمر پس از بررسی درباره آن صحبت می‌کند.', cost: 1800, iconKey: 'mic', backgroundColor: '#A76DD4', requiresInput: true, template: 'موضوع داستان از {user}: {input}' },
  { category: 'show', title: 'لحظهٔ افتخار', description: 'نامت برای چند ثانیه روی استریم نمایش داده می‌شود.', cost: 2500, iconKey: 'sparkles', backgroundColor: '#D0A347', requiresInput: false, template: 'لحظهٔ افتخار: {user}' },
  { category: 'show', title: 'تغییر حس استریم', description: 'یک پیام برای تغییر حال‌وهوای استریم انتخاب کن؛ تغییر نور خودکار نیست.', cost: 1500, iconKey: 'flame', backgroundColor: '#ED6C83', requiresInput: true, template: 'حال‌وهوای پیشنهادی {user}: {input}' },
  { category: 'show', title: 'درود ویژه', description: 'یک درود ویژه با نام تو روی تصویر پخش می‌شود.', cost: 800, iconKey: 'sparkles', backgroundColor: '#35BCA2', requiresInput: false, template: 'درود ویژه به {user}!' },
  { category: 'loyalty', manualBadge: 'VIP', title: 'درخواست بج VIP', description: 'درخواست بج VIP در Kick؛ اعطا فقط به‌صورت دستی توسط صاحب کانال و پس از بررسی انجام می‌شود.', cost: 25000, iconKey: 'sparkles', backgroundColor: '#AB54E6', requiresInput: false, template: 'درخواست VIP از {user} بررسی شد.' },
  { category: 'loyalty', manualBadge: 'OG', title: 'درخواست بج OG', description: 'درخواست بج OG در Kick؛ ویژه اعضای قدیمی، فقط با بررسی و اعطای دستی صاحب کانال.', cost: 50000, iconKey: 'flame', backgroundColor: '#D39335', requiresInput: false, template: 'درخواست OG از {user} بررسی شد.' },
];

// Hints are derived from the native title/description so they survive reload.
// They do not grant permissions or claim a badge exists.
export function manualBadgeKind(title = '', description = ''): BadgeKind | null {
  const text = (title + ' ' + description).normalize('NFKC');
  const badge = /(?:بج|نشان|badge)\s*[-–:]*\s*(VIP|OG)\b/i.exec(text);
  return badge ? badge[1].toUpperCase() as BadgeKind : null;
}

// Only the redeemer's authoritative username is used, never their free text.
// A conservative grammar intentionally refuses unknown/unsupported usernames.
export function badgeCommand(kind: BadgeKind, username?: string): string | null {
  if (!username || !/^[A-Za-z0-9_]{1,25}$/.test(username)) return null;
  return '/' + kind.toLowerCase() + ' ' + username;
}

export function initialRewardChain(title: string, requiresInput: boolean, template?: string, id = 'st-' + Date.now(), manualBadge = false): {steps: ActionStep[]; actionTrigger: 'arrival' | 'accept'; actionGapMs: number} {
  return {
    actionTrigger: requiresInput || manualBadge ? 'accept' : 'arrival',
    actionGapMs: 800,
    steps: [{
      id, kind: 'text', title: requiresInput || manualBadge ? 'نمایش متن پس از تأیید' : 'نمایش پیام پاداش',
      content: requiresInput ? (template?.includes('{input}') ? template : '{user}: {input}')
        : (template && !template.includes('{input}') ? template : manualBadge ? 'درخواست {user} بررسی شد.' : '{user} پاداش «' + title.trim() + '» را اجرا کرد!'),
      delaySec: 0, durationSec: 4, position: 'center', scalePercent: 100, animation: 'glass-bloom',
    }],
  };
}
