import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildObsMonitorUrl,
  buildObsOverlayUrl,
  buildRaffleOverlayUrl,
  buildReportCsv,
  buildSocialCommands,
  calculatePollPercentages,
  detectSuspiciousChatMessage,
  filterChatMessages,
  findMatchingGifTier,
  formatJalaliDate,
  formatRelativeTimeFa,
  formatSecondsToClock,
  formatToman,
  normalizeCommandTrigger,
  parseDurationToSeconds,
  reorderActionSteps,
  toPersianDigits,
} from './formatters';
import type { ActionStep, ChatMessage, GifDonationTier } from '../types/patogh';

test('toPersianDigits and formatToman format numbers in Persian', () => {
  assert.equal(toPersianDigits('21:08'), '۲۱:۰۸');
  assert.equal(formatToman(250000), '۲۵۰٬۰۰۰ تومان');
});

test('formatRelativeTimeFa returns clear Persian relative durations', () => {
  const now = 1_700_000_000_000;
  assert.equal(formatRelativeTimeFa(now - 15_000, now), 'هم‌اکنون');
  assert.equal(formatRelativeTimeFa(now - 5 * 60_000, now), '۵ دقیقه پیش');
  assert.equal(formatRelativeTimeFa(now - 2 * 3600_000, now), '۲ ساعت پیش');
});

test('filterChatMessages excludes pinned/deleted and filters by category and query', () => {
  const sample: ChatMessage[] = [
    {
      id: '1',
      username: 'mod_a',
      displayName: 'رضا',
      nameColor: '#F5B544',
      avatarInitials: 'ر',
      text: 'درود',
      timestampMs: 1700000000000,
      badges: ['mod'],
      pinned: true,
    },
    {
      id: '2',
      username: 'u1',
      displayName: 'پارسا',
      nameColor: '#A79F92',
      avatarInitials: 'پ',
      text: '!دلار',
      timestampMs: 1700000010000,
      badges: ['sub'],
      isCommand: true,
    },
    {
      id: '3',
      username: 'u2',
      displayName: 'سارا',
      nameColor: '#8B7CF6',
      avatarInitials: 'س',
      text: 'دونیت دونوفا',
      timestampMs: 1700000020000,
      badges: [],
      isDonationNotice: true,
    },
    {
      id: '4',
      username: 'u3',
      displayName: 'ناشناس',
      nameColor: '#A79F92',
      avatarInitials: 'ن',
      text: 'حذف شده',
      timestampMs: 1700000030000,
      badges: [],
      deleted: true,
    },
  ];
  assert.equal(filterChatMessages(sample, 'all').length, 2);
  assert.equal(filterChatMessages(sample, 'commands').length, 1);
  assert.equal(filterChatMessages(sample, 'donations').length, 1);
  assert.equal(filterChatMessages(sample, 'all', 'سارا').length, 1);
});

test('calculatePollPercentages totals cleanly', () => {
  const res = calculatePollPercentages([
    { id: 'a', label: '۱', votes: 75 },
    { id: 'b', label: '۲', votes: 25 },
  ]);
  assert.deepEqual(
    res.map((r) => r.percent),
    [75, 25]
  );
});

test('OBS overlay, raffle overlay, and private monitor URLs keep display tokens separate', () => {
  const ovUrl = buildObsOverlayUrl('https://patoghbot-2.fly.dev/', 'donation-goal', 'obs_ro_123');
  assert.equal(ovUrl, 'https://patoghbot-2.fly.dev/overlay/donation-goal?token=obs_ro_123');

  const monUrl = buildObsMonitorUrl('https://patoghbot-2.fly.dev/', 'mon_priv_99');
  assert.equal(monUrl, 'https://patoghbot-2.fly.dev/obs-monitor?dock_token=mon_priv_99');

  const customMonUrl = buildObsMonitorUrl('https://patoghbot-2.fly.dev/', 'mon_priv_99', {
    theme: 'purple-glass',
    fontSize: 15,
    showGoal: false,
  });
  assert.ok(customMonUrl.includes('theme=purple-glass'));
  assert.ok(customMonUrl.includes('font=15'));
  assert.ok(customMonUrl.includes('hide=goal'));

  const rafUrl = buildRaffleOverlayUrl('https://patoghbot-2.fly.dev/', 'raf_123');
  assert.equal(rafUrl, 'https://patoghbot-2.fly.dev/raffle-overlay?token=raf_123&theme=amber-glass');
});

test('buildSocialCommands auto-generates 6 social triggers including Discord and Twitch', () => {
  const cmds = buildSocialCommands({
    instagram: 'https://instagram.com/demo_streamer',
    x: '',
    telegram: 'https://t.me/demo_streamer',
    youtube: '',
    discord: 'https://discord.gg/demo_streamer',
    twitch: 'https://twitch.tv/demo_streamer',
  });
  assert.deepEqual(
    cmds.map((c) => c.trigger),
    ['!اینستا', '!تلگرام', '!دیسکورد', '!توییچ']
  );
});

test('findMatchingGifTier selects highest eligible bounded or open-ended amount tier', () => {
  const tiers: GifDonationTier[] = [
    { id: 't1', title: '۵۰ تا ۱۹۹ هزار', minAmount: 50000, maxAmount: 199999, enabled: true, steps: [] },
    { id: 't2', title: '۲۰۰ تا ۹۹۹ هزار', minAmount: 200000, maxAmount: 999999, enabled: true, steps: [] },
    { id: 't3', title: '۱ میلیون به بالا', minAmount: 1000000, maxAmount: null, enabled: false, steps: [] },
  ];
  assert.equal(findMatchingGifTier(tiers, 150000)?.id, 't1');
  assert.equal(findMatchingGifTier(tiers, 350000)?.id, 't2');
  assert.equal(findMatchingGifTier(tiers, 1500000), null);
  assert.equal(findMatchingGifTier(tiers, 20000), null);
});

test('reorderActionSteps moves step cleanly and preserves length', () => {
  const base: ActionStep[] = [
    {
      id: 's1',
      kind: 'audio',
      title: 'صدا',
      content: 'ding.mp3',
      delaySec: 0,
      durationSec: 3,
      position: 'top-center',
      scalePercent: 100,
      animation: 'fade',
    },
    {
      id: 's2',
      kind: 'image',
      title: 'گیف',
      content: 'cheer.gif',
      delaySec: 1,
      durationSec: 4,
      position: 'center',
      scalePercent: 100,
      animation: 'pop',
    },
  ];
  const reordered = reorderActionSteps(base, 0, 1);
  assert.deepEqual(
    reordered.map((s) => s.id),
    ['s2', 's1']
  );
});

test('buildReportCsv starts with UTF-8 BOM and Jalali column and formatJalaliDate outputs Persian numerals', () => {
  const csv = buildReportCsv([
    { label: 'شنبه', jalaliDate: '۱۴۰۳/۱۲/۱۹', messages: 120, commands: 20, newFollowers: 4, donationsTotal: 500000 },
  ]);
  assert.ok(csv.startsWith('\uFEFF'));
  assert.ok(csv.includes('۱۴۰۳/۱۲/۱۹'));
  assert.ok(/[۰-۹]/.test(formatJalaliDate()));
  assert.equal(normalizeCommandTrigger('دلار'), '!دلار');
});

test('parseDurationToSeconds and formatSecondsToClock convert mm:ss cleanly', () => {
  assert.equal(parseDurationToSeconds('03:45'), 225);
  assert.equal(parseDurationToSeconds('01:02:10'), 3730);
  assert.equal(formatSecondsToClock(225), '۰۳:۴۵');
  assert.equal(formatSecondsToClock(65), '۰۱:۰۵');
});

test('detectSuspiciousChatMessage flags links, spam, and excessive caps/repeats', () => {
  assert.equal(detectSuspiciousChatMessage('سلام بچه‌ها چخبر؟'), false);
  assert.equal(detectSuspiciousChatMessage('بیاین اینجا https://spam.example.com'), true);
  assert.equal(detectSuspiciousChatMessage('FREE FOLLOWERS CLICK NOW'), true);
  assert.equal(detectSuspiciousChatMessage('سلامممممممممم'), true);
});
