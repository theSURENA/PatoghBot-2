const db = require('./db');

// Pro and Ultra prices remain unset until confirmed by the product owner.
const DEFAULT_PLANS = {
  free: {
    id: 'free',
    name: 'رایگان',
    priceToman: 0,
    botMessagesPerDay: 100,
    commands: 5,
    timers: 1,
    features: ['kick_chat_bot', 'telegram_bot', 'live_rates', 'greeting', 'filters', 'timers', 'loyalty', 'raffles_polls', 'donofa_thanks'],
    description: 'برای شروع استریم با امکانات اصلی چت، دستورات داخلی و تلگرام',
  },
  pro: {
    id: 'pro',
    name: 'پرو',
    priceToman: null,
    botMessagesPerDay: 1000,
    commands: 50,
    timers: 10,
    features: ['kick_chat_bot', 'telegram_bot', 'song_queue', 'live_rates', 'greeting', 'filters', 'timers', 'loyalty', 'raffles_polls', 'donofa_thanks', 'ai_support'],
    description: 'برای استریمرهای فعال با سقف بالای دستورها، تایمرها و صف آهنگ',
  },
  ultra: {
    id: 'ultra',
    name: 'الترا',
    priceToman: null,
    botMessagesPerDay: 10000,
    max_commands: 500,
    commands: 500,
    timers: 50,
    features: ['kick_chat_bot', 'telegram_bot', 'song_queue', 'tts', 'live_rates', 'greeting', 'filters', 'timers', 'loyalty', 'raffles_polls', 'donofa_thanks', 'ai_support'],
    description: 'بالاترین ظرفیت برای کانال‌های بزرگ',
  },
};

const planOf = (id) => {
  const key = DEFAULT_PLANS[id] ? id : 'free';
  try {
    const row = db.prepare('SELECT * FROM plan_configs WHERE id = ?').get(key);
    if (row) {
      let features = [];
      try { features = JSON.parse(row.features || '[]'); } catch { features = []; }
      return {
        id: row.id,
        name: row.name,
        priceToman: row.price_toman === null || row.price_toman === undefined ? null : Number(row.price_toman),
        botMessagesPerDay: Number(row.bot_messages_per_day),
        commands: Number(row.max_commands),
        timers: Number(row.max_timers),
        features: Array.isArray(features) ? features : [],
        description: row.description || '',
      };
    }
  } catch {}
  return DEFAULT_PLANS[key];
};

const PLANS = new Proxy(DEFAULT_PLANS, {
  get(target, prop) {
    if (typeof prop === 'string' && Object.hasOwn(target, prop)) {
      return planOf(prop);
    }
    return Reflect.get(target, prop);
  },
});

module.exports = { PLANS, DEFAULT_PLANS, planOf };
