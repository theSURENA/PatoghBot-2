'use strict';
// Persian categorisation + grouping for the owner-panel log viewer.
// Raw log sources stay untouched in the DB; this layer only labels and
// folds repeats so «همان خطا ۴۰ بار» reads as one row with a count.

const CATEGORIES = {
  chat: { label: 'چت و مادریشن', sources: ['kick-chat', 'webhook', 'bot', 'moderation'] },
  connection: { label: 'اتصال و ورود', sources: ['connection', 'kick', 'kick-oauth', 'heartbeat', 'qr'] },
  donation: { label: 'دونیشن', sources: ['donofa', 'donofa-ws', 'reymit'] },
  telegram: { label: 'تلگرام', sources: ['telegram'] },
  directory: { label: 'دایرکتوری استریمرها', sources: ['directory'] },
  support: { label: 'پشتیبانی', sources: ['support', 'support-chat'] },
  points: { label: 'امتیاز و رویدادها', sources: ['channel-points', 'poll', 'poll-followers', 'timer', 'redeem-action', 'categories', 'stream'] },
  system: { label: 'سیستم', sources: ['server', 'social-stats', 'foreign', 'admin'] },
  other: { label: 'سایر', sources: [] },
};

const SOURCE_TO_CATEGORY = {};
for (const [key, cat] of Object.entries(CATEGORIES)) {
  for (const source of cat.sources) SOURCE_TO_CATEGORY[source] = key;
}

const LEVEL_LABELS = { error: 'خطا', warn: 'هشدار', info: 'اطلاعات' };
const SOURCE_LABELS = {
  'kick-chat': 'شنود چت',
  webhook: 'وب‌هوک',
  bot: 'ربات چت',
  moderation: 'مادریشن',
  connection: 'اتصال کانال',
  kick: 'سرویس پخش',
  'kick-oauth': 'ورود استریمر',
  heartbeat: 'بررسی دوره‌ای',
  qr: 'ورود با QR',
  donofa: 'دونوفا',
  'donofa-ws': 'دونوفا (زنده)',
  reymit: 'ریمیت',
  telegram: 'تلگرام',
  directory: 'دایرکتوری',
  support: 'پشتیبانی',
  'support-chat': 'چت پشتیبانی',
  'channel-points': 'امتیاز کانال',
  poll: 'نظرسنجی',
  'poll-followers': 'پایش فالوئر',
  timer: 'تایمر',
  'redeem-action': 'جایزه',
  categories: 'کتگوری',
  stream: 'استریم',
  server: 'سرور',
  'social-stats': 'آمار شبکه‌ها',
  foreign: 'سرویس خارجی',
  admin: 'پنل مالک',
};

function categoryOf(source) {
  return SOURCE_TO_CATEGORY[String(source || '')] || 'other';
}

function sourcesOf(category) {
  return CATEGORIES[category] ? [...CATEGORIES[category].sources] : null;
}

function decorate(row) {
  const category = categoryOf(row.source);
  return {
    ...row,
    category,
    category_label: CATEGORIES[category].label,
    source_label: SOURCE_LABELS[row.source] || row.source,
    level_label: LEVEL_LABELS[row.level] || row.level,
  };
}

// Fold key: same level+source+message with volatile parts (numbers,
// ids, urls) masked, so repeats of one failure group together while
// genuinely different messages stay apart.
function groupKey(row) {
  const masked = String(row.message || '')
    .replace(/https?:\/\/\S+/g, '<url>')
    .replace(/[0-9۰-۹]+/g, '#')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 300);
  return `${row.level}|${row.source}|${masked}`;
}

// Rows arrive newest-first. Each group keeps the newest row as its
// face, plus count and first/last timestamps.
function groupLogs(rows) {
  const groups = new Map();
  for (const raw of rows || []) {
    const row = decorate(raw);
    const key = groupKey(row);
    const existing = groups.get(key);
    if (!existing) {
      groups.set(key, { ...row, count: 1, first_at: row.created_at, last_at: row.created_at });
    } else {
      existing.count += 1;
      existing.first_at = Math.min(existing.first_at, row.created_at);
      existing.last_at = Math.max(existing.last_at, row.created_at);
    }
  }
  return [...groups.values()];
}

module.exports = { CATEGORIES, LEVEL_LABELS, SOURCE_LABELS, categoryOf, sourcesOf, decorate, groupKey, groupLogs };
