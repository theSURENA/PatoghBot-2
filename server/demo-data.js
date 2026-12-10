// Round-4 §15 — ONE shared demo dataset for every page.
//
// The cockpit, the dashboard and the connections page used to invent their
// own demo numbers, so the same stream showed different viewers, goals and
// donations on each page. Every demo/preview mode must read from here and
// nowhere else, and every page must label it «نمایشی» and never show a
// green «متصل» tick for Kick/Telegram/Donofa while demo data is on screen.
//
// Values are fixed (the same on every load); only the timestamps are
// relative to the `now` passed in, so the dataset is deterministic in
// tests and stable across pages in the browser.
function buildDemoData(now = Date.now()) {
  return {
    status: {
      is_live: true,
      title: 'استریم شبانه فارسی + بازی با چت و چالش‌های زنده',
      started_at: now - (52 * 60 + 18) * 1000,
      viewers: 348,
      category_id: 15,
      category_name: 'Just Chatting',
      category_thumb: '',
    },
    counters: {
      live: true,
      viewers: 348,
      peak_viewers: 412,
      known_viewers: 1890,
      chat_today: 1245,
      follows: 1420,
      subs: 68,
      gifted_subs: 19,
      donations_count: 14,
      donations_total: 2450000,
      points_total: 0,
      watch_tickets: 642,
      returning_24h: 84,
      absent_3d: 29,
    },
    goal: { title: 'ارتقای میکروفون استودیویی', target: 4000000, current: 2450000, source: 'demo' },
    self: { points: 1280, streak_days: 6 },
    quota: { used: 18, limit: 1000 },
    settings: {
      prefix: '!',
      muted: false,
      stream_safe: false,
      cockpit_layout: { hidden: [], chat_wide: false },
    },
    donations: [
      { donor: 'AmirHossein', amount: 350000, message: 'خسته نباشی سلطان، استریم امشب عالیه!', created_at: now - 4 * 60e3 },
      { donor: 'Niloofar', amount: 200000, message: 'به عشق بچه‌های چت', created_at: now - 19 * 60e3 },
    ],
    events: [
      { type: 'donation', username: 'AmirHossein', amount: 350000, created_at: now - 4 * 60e3 },
      { type: 'sub', username: 'Aria_GG', amount: 1, created_at: now - 7 * 60e3 },
      { type: 'follow', username: 'Parsa77', amount: 1, created_at: now - 10 * 60e3 },
      { type: 'gift', username: 'Kiarash', amount: 3, created_at: now - 14 * 60e3 },
    ],
    samples: [262, 275, 290, 284, 305, 318, 312, 330, 326, 339, 344, 348].map((v, i, arr) => ({
      at: now - (arr.length - 1 - i) * 150e3,
      viewers: v,
    })),
    chat: [
      { id: 'd1', sender_id: 101, username: 'Mahan', color: '#F97316', badges: [{ type: 'moderator' }], content: 'سلام به همگی! قوانین چت رو رعایت کنید و خوش بگذرونید.', created_at: now - 210e3, is_command: false, flagged: false, pinned: true },
      { id: 'd2', sender_id: 102, username: 'Sara', color: '#C084FC', badges: [{ type: 'vip' }, { type: 'subscriber', count: 6 }], content: 'امشب کیفیت تصویر و صدا خیلی خفنه!', created_at: now - 160e3, is_command: false, flagged: false, pinned: false },
      { id: 'd3', sender_id: 103, username: 'AmirHossein', color: '#38BDF8', badges: [{ type: 'subscriber', count: 3 }], content: '!امتیاز', created_at: now - 125e3, is_command: true, flagged: false, pinned: false },
      { id: 'd4', sender_id: 999, username: 'PatoghBot', color: '#4ADE80', badges: [{ type: 'bot' }], content: 'AmirHossein — امتیاز: ۱٬۲۸۰ | سطح: ۱۳ | استریک: ۶ شب', created_at: now - 123e3, is_command: false, flagged: false, pinned: false, reply_to_username: 'AmirHossein', reply_to_content: '!امتیاز' },
      { id: 'd5', sender_id: 104, username: 'Ali_Playz', color: '#34D399', badges: [{ type: 'og' }], content: 'بریم سراغ چالش بعدی؟ همه آماده‌ان 🔥', created_at: now - 75e3, is_command: false, flagged: false, pinned: false },
      { id: 'd6', sender_id: 105, username: 'Guest99', color: '#FBBF24', badges: [], content: 'بیایید این لینک رو ببینید https://example-promo.test', created_at: now - 35e3, is_command: false, flagged: true, flag_reason: 'پیوند خارج از فهرست مجاز', pinned: false },
    ],
    timers: [
      { id: 1, name: 'دیسکورد', message: 'برای شرکت در بازی‌ها به سرور دیسکورد ما سر بزنید!', interval_sec: 900, enabled: true },
      { id: 2, name: 'حمایت', message: 'برای حمایت از استریم می‌توانید از پنل دونوفا استفاده کنید.', interval_sec: 1200, enabled: true },
    ],
    commands: [
      { id: 1, name: 'دیسکورد', response: 'لینک سرور دیسکورد: discord.gg/patogh', enabled: true },
      { id: 2, name: 'سیستم', response: 'RTX 4070 Super · Ryzen 7 7800X3D · 32GB DDR5', enabled: true },
      { id: 3, name: 'برنامه', response: 'هر شب ساعت ۲۱ تا ۱ بامداد استریم داریم!', enabled: true },
      { id: 4, name: 'قوانین', response: 'احترام متقابل، بدون اسپم و بدون تبلیغ لینک.', enabled: true },
    ],
    songs: [
      { id: 1, title: 'Yas — Behet Ghol Midam', requested_by: 'Sara', status: 'playing' },
      { id: 2, title: 'Daft Punk — Instant Crush', requested_by: 'Mahan', status: 'queued' },
    ],
    categories: [
      { id: 15, name: 'Just Chatting', viewers: 48200, thumbnail: '', favorite: true, use_count: 8 },
      { id: 3, name: 'Grand Theft Auto V', viewers: 31400, thumbnail: '', favorite: false, use_count: 5 },
      { id: 18, name: 'VALORANT', viewers: 27900, thumbnail: '', favorite: false, use_count: 3 },
      { id: 29, name: 'Counter-Strike 2', viewers: 24100, thumbnail: '', favorite: false, use_count: 2 },
    ],
    favorites: [15],
    active_raffle: { id: 1, title: '۱ ماه اشتراک گیفت ساب', keyword: 'شرکت', status: 'open', entries_count: 14 },
    active_poll: {
      id: 1,
      question: 'بازی بعدی امشب چی باشه؟',
      status: 'open',
      total_votes: 22,
      options: [
        { index: 1, label: 'VALORANT', votes: 12, percent: 55 },
        { index: 2, label: 'GTA V RP', votes: 7, percent: 32 },
        { index: 3, label: 'چت آزاد', votes: 3, percent: 14 },
      ],
    },
  };
}

module.exports = { buildDemoData };
