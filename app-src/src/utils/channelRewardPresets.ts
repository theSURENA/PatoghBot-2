import type { ActionStep, ChannelPointReward } from '../types/patogh';

export interface RewardPreset {
  title: string;
  description: string;
  cost: number;
  iconKey: ChannelPointReward['iconKey'];
  backgroundColor: string;
  requiresInput: boolean;
  template: string;
}

export const REWARD_PRESETS: readonly RewardPreset[] = [
  { title: 'وقت آب خوردن', description: 'یک لیوان آب بخور!', cost: 500, iconKey: 'sparkles', backgroundColor: '#35A7FF', requiresInput: false, template: '{user} یادآوری کرد آب بخور!' },
  { title: 'جشن روی صحنه', description: 'یک پیام جشن روی استریم ظاهر شود.', cost: 1200, iconKey: 'flame', backgroundColor: '#F89131', requiresInput: false, template: 'جشن به افتخار {user}!' },
  { title: 'پیام روی استریم', description: 'پیام کوتاه خود را بنویس؛ پس از تأیید روی صحنه می‌آید.', cost: 1500, iconKey: 'mic', backgroundColor: '#854DFF', requiresInput: true, template: '{user}: {input}' },
  { title: 'سؤال از استریمر', description: 'سؤالت را بنویس تا استریمر آن را بررسی کند.', cost: 900, iconKey: 'zap', backgroundColor: '#FFD23C', requiresInput: true, template: 'سؤال {user}: {input}' },
  { title: 'پیشنهاد آهنگ', description: 'نام آهنگ را برای بررسی استریمر بنویس؛ پخش خودکار نیست.', cost: 2000, iconKey: 'music', backgroundColor: '#12C8B1', requiresInput: true, template: 'پیشنهاد {user}: {input}' },
];

export function initialRewardChain(title: string, requiresInput: boolean, template?: string, id = 'st-' + Date.now()): {steps: ActionStep[]; actionTrigger: 'arrival' | 'accept'; actionGapMs: number} {
  return {
    actionTrigger: requiresInput ? 'accept' : 'arrival',
    actionGapMs: 800,
    steps: [{
      id, kind: 'text', title: requiresInput ? 'نمایش متن پس از تأیید' : 'نمایش پیام پاداش',
      content: requiresInput ? (template?.includes('{input}') ? template : '{user}: {input}')
        : (template && !template.includes('{input}') ? template : '{user} پاداش «' + title.trim() + '» را اجرا کرد!'),
      delaySec: 0, durationSec: 4, position: 'center', scalePercent: 100, animation: 'glass-bloom',
    }],
  };
}
