(function () {
  const { $, $$, el, api, toast, fmt, toFa, ago, clock, dateTimeText, freshnessText, colorFor, countUp, ring, emptyState, guardSoon } = PB;

  const MAX_ROWS = 400;
  const KNOWN_BOTS = new Set(['botrix', 'kickbot', 'patoghbot', 'patoghkickbot', 'streamelements', 'nightbot']);
  const BADGE_META = {
    broadcaster: { cls: 'broadcaster', label: 'استریمر', icon: 'M4 8l4 4 4-6 4 6 4-4v9H4z' },
    moderator: { cls: 'mod', label: 'مادریشن', icon: 'M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z' },
    vip: { cls: 'vip', label: 'VIP', icon: 'M6 4h12l3 5-9 11L3 9z' },
    subscriber: { cls: 'sub', label: 'ساب', icon: 'M12 3l2.6 5.4 6 .9-4.3 4.2 1 6-5.3-2.8-5.3 2.8 1-6L3.4 9.3l6-.9z' },
    sub_gifter: { cls: 'sub_gifter', label: 'هدیه ساب', icon: 'M20 12v8H4v-8M2 7h20v5H2zM12 20V7M12 7c-1.5 0-3-1.2-3-2.5S10.5 2 12 4c1.5-2 3-1 3 .5S13.5 7 12 7z' },
    founder: { cls: 'og', label: 'بنیان‌گذار', icon: 'M12 3c3.5 3.5 5 6 5 9a5 5 0 0 1-10 0c0-2 1-3.5 2-4.5 0 2 1 3 3 3.5-1-3 0-6 0-8z' },
    og: { cls: 'og', label: 'OG', icon: 'M12 15a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM8.5 14l-1.5 7 5-2.5 5 2.5-1.5-7' },
    verified: { cls: 'verified', label: 'تأییدشده', icon: 'M12 2l2.4 2.1 3.1-.3.8 3 2.7 1.6-1 3 1 3-2.7 1.6-.8 3-3.1-.3L12 22l-2.4-2.1-3.1.3-.8-3-2.7-1.6 1-3-1-3 2.7-1.6.8-3 3.1.3zM9 12l2 2 4-4' },
    staff: { cls: 'staff', label: 'تیم پلتفرم', icon: 'M13 2L4 14h7l-1 8 9-12h-7z' },
    top_chatter: { cls: 'top_chatter', label: 'تاپ چتر', icon: 'M12 2l2.9 6.1 6.7.9-4.8 4.7 1.1 6.7L12 17.2 6.1 20.4l1.1-6.7L2.4 9l6.7-.9z' },
    bot: { cls: 'bot', label: 'ربات', icon: 'M5 8h14v10H5zM9 4h6M12 4v4M9 13h.01M15 13h.01' },
  };
  const IMPORTANT = ['moderator', 'vip', 'subscriber', 'sub_gifter', 'og', 'founder', 'verified', 'staff'];
  const SIZES = { sm: '13.5px', md: '15px', lg: '17px', xl: '19px' };
  const KEYS = { size: 'pb_chat_size', ts: 'pb_chat_ts', mode: 'pb_mode' };
  const DEFAULT_EMOTES = [
    { id: '37226', name: 'KEKW', scope: 'global' },
    { id: '37228', name: 'PogU', scope: 'global' },
    { id: '37229', name: 'PepeLaugh', scope: 'global' },
    { id: '37230', name: 'Sadge', scope: 'global' },
    { id: '37231', name: 'LULW', scope: 'global' },
    { id: '37232', name: 'catJAM', scope: 'global' },
    { id: '37233', name: 'HYPERS', scope: 'global' },
    { id: '37234', name: 'FeelsStrongMan', scope: 'global' },
    { id: '37235', name: 'PepeHands', scope: 'global' },
    { id: '37236', name: 'monkaS', scope: 'global' },
    { id: '37239', name: 'EZ', scope: 'global' },
    { id: '37240', name: 'Clap', scope: 'global' },
    { id: '37242', name: 'modCheck', scope: 'global' },
    { id: '37243', name: 'GIGACHAD', scope: 'global' },
    { id: '37244', name: 'AYAYA', scope: 'global' },
    { id: '37246', name: 'catKISS', scope: 'global' },
  ];

  const S = {
    mode: 'mod',
    filter: 'all',
    query: '',
    size: localStorage.getItem(KEYS.size) || 'lg',
    ts: localStorage.getItem(KEYS.ts) !== '0',
    settings: {},
    settingsError: null,
    donors: new Set(),
    pinned: null,
    reply: null,
    samples: [],
    startedAt: 0,
    stick: true,
    unseen: 0,
    cat: null,
    catTab: 'all',
    catData: { favorites: [], suggested: [], trending: [], recent: [], popular: [] },
    emotes: [...DEFAULT_EMOTES],
    suggestList: [],
    suggestIdx: 0,
    lastGoalPct: null,
    activeRaffle: null,
    activePoll: null,
    wsState: 'opening',
    conn: null,
    connections: null,
    demo: false,
    allChat: [],
  };

  let ws = null;
  let retry = 0;
  let refreshTimer = 0;
  let catTimer = 0;
  let commandTimer = 0;
  let chatSearchTimer = 0;

  // ---------- explicit interactive preview state (only via ?demo=1 or button) ----------
  const DEMO = (() => {
    const now = Date.now();
    return {
      seq: 100,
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
        follows: 1420,
        subs: 68,
        donations_total: 2450000,
      },
      goal: {
        title: 'ارتقای میکروفون استودیویی',
        target: 4000000,
        current: 2450000,
        source: 'donofa',
      },
      self: { points: 1280, streak_days: 6 },
      quota: { used: 18, limit: 1000 },
      settings: {
        prefix: '!',
        muted: false,
        stream_safe: false,
        cockpit_layout: { hidden: [], chat_wide: false },
      },
      donations: [
        { donor: 'DemoFan', amount: 350000, message: 'خسته نباشی سلطان، استریم امشب عالیه!', created_at: now - 4 * 60e3 },
        { donor: 'Niloofar', amount: 200000, message: 'به عشق بچه‌های چت', created_at: now - 19 * 60e3 },
      ],
      events: [
        { type: 'donation', username: 'DemoFan', amount: 350000, created_at: now - 4 * 60e3 },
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
        { id: 'd2', sender_id: 102, username: 'Sara', color: '#C084FC', badges: [{ type: 'vip' }, { type: 'subscriber', count: 6 }], content: 'امشب کیفیت تصویر و صدا خیلی خفنه! KEKW', created_at: now - 160e3, is_command: false, flagged: false, pinned: false },
        { id: 'd3', sender_id: 103, username: 'DemoFan', color: '#38BDF8', badges: [{ type: 'subscriber', count: 3 }], content: '!امتیاز', created_at: now - 125e3, is_command: true, flagged: false, pinned: false },
        { id: 'd4', sender_id: 999, username: 'PatoghBot', color: '#4ADE80', badges: [{ type: 'bot' }], content: 'DemoFan — امتیاز: ۱٬۲۸۰ | سطح: ۱۳ | استریک: ۶ شب', created_at: now - 123e3, is_command: false, flagged: false, pinned: false, reply_to_username: 'DemoFan', reply_to_content: '!امتیاز' },
        { id: 'd5', sender_id: 104, username: 'Ali_Playz', color: '#34D399', badges: [{ type: 'og' }], guest_streamer: true, guest_live: true, guest_viewers: 128, guest_slug: 'ali_playz', content: 'بریم سراغ چالش بعدی؟ همه آماده‌ان 🔥 [emote:37226:KEKW]', created_at: now - 75e3, is_command: false, flagged: false, pinned: false },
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
      active_raffle: {
        id: 1,
        title: '۱ ماه اشتراک گیفت ساب',
        keyword: 'شرکت',
        status: 'open',
        entries_count: 14,
      },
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
  })();

  const SAMPLE_BURSTS = [
    { username: 'Nima_KH', badges: [{ type: 'subscriber', count: 4 }], content: 'بازی بعدی چیه؟ چت همه پایه‌ست!' },
    { username: 'Reza_OG', badges: [{ type: 'og' }], content: '!دیسکورد', is_command: true },
    { username: 'MinaV', badges: [{ type: 'vip' }], content: 'عالی بود این راند! دستت درد نکنه' },
    { username: 'Soroush', badges: [], content: 'سلام بچه‌ها، تازه رسیدم — امشب تا کی استریمه؟' },
    { username: 'Kiarash', badges: [{ type: 'moderator' }], content: 'نظم چت عالیه، دم همه گرم 💚' },
  ];
  let burstIdx = 0;

  function setStage(stage) {
    $('#cockpitSkeleton').hidden = stage !== 'loading';
    $('#cockpitAuthStage').hidden = stage !== 'login' && stage !== 'error';
    $('#cockpitLoginCard').hidden = stage !== 'login';
    $('#cockpitErrorCard').hidden = stage !== 'error';
    $('#cockpit').hidden = stage !== 'ready';
    $('#bottomBar').hidden = stage !== 'ready';
  }

  function clearChatLoading(stateCls, label) {
    const state = $('#chatState');
    if (!state) return;
    state.className = `status ${stateCls}`.trim();
    state.lastElementChild.textContent = label;
  }

  function showAuthPrompt() {
    if (S.demo) return;
    clearChatLoading('bad', 'نیاز به ورود');
    setStage('login');
    S.wsState = 'auth';
    renderConnection();
  }

  function showLoadError(msg) {
    clearChatLoading('bad', 'خطا در بارگذاری');
    if ($('#cockpitErrorText')) $('#cockpitErrorText').textContent = msg || 'ارتباط با سرور برقرار نشد؛ دوباره تلاش کنید.';
    setStage('error');
    S.wsState = 'down';
    renderConnection();
  }

  async function requestApi(path, opts = {}) {
    if (S.demo) return handleDemoApi(path, opts);
    try {
      return await api(path, opts);
    } catch (e) {
      if (e.status === 401) showAuthPrompt();
      throw e;
    }
  }

  function handleDemoApi(path, opts = {}) {
    const method = (opts.method || 'GET').toUpperCase();
    const body = opts.body || {};

    if (path === '/cockpit') {
      const pinned = DEMO.chat.find((m) => m.pinned && !m.deleted) || null;
      return {
        fetched_at: Date.now(),
        status: { ...DEMO.status },
        counters: { ...DEMO.counters },
        chat: DEMO.chat.filter((m) => !m.deleted),
        pinned,
        samples: [...DEMO.samples],
        donations: [...DEMO.donations],
        events: [...DEMO.events],
        goal: { ...DEMO.goal },
        self: { ...DEMO.self },
        quota: { ...DEMO.quota },
        settings: { ...DEMO.settings },
        settings_error: null,
        role: 'owner',
        songs: DEMO.songs.filter((s) => s.status === 'queued' || s.status === 'playing'),
        active_raffle: DEMO.active_raffle,
        active_poll: DEMO.active_poll,
        connection: { status: 'ok' },
        connections: {
          webhook: { status: 'ok' },
          donofa: { configured: true, status: 'connected', last_sync_at: Date.now(), error: null },
        },
      };
    }

    if (path.startsWith('/chat?')) {
      const q = new URLSearchParams(path.split('?')[1] || '');
      const f = q.get('filter') || 'all';
      let items = DEMO.chat.filter((m) => !m.deleted);
      if (f === 'mod') items = items.filter((m) => m.flagged);
      return { items };
    }

    if (path === '/chat/say' && method === 'POST') {
      const text = String(body.text || '').trim();
      const id = `d${++DEMO.seq}`;
      const isCmd = text.startsWith(DEMO.settings.prefix || '!');
      const msg = {
        id,
        sender_id: 1,
        username: 'Streamer (شما)',
        color: '#4ADE80',
        badges: [{ type: 'broadcaster' }],
        content: text,
        created_at: Date.now(),
        is_command: isCmd,
        flagged: false,
        pinned: false,
        reply_to_username: S.reply?.username || null,
        reply_to_content: S.reply?.content || null,
      };
      DEMO.chat.push(msg);
      DEMO.quota.used += 1;

      if (isCmd && !DEMO.settings.muted) {
        const cmdName = text.slice((DEMO.settings.prefix || '!').length).trim();
        const found = DEMO.commands.find((c) => c.enabled && c.name === cmdName);
        if (found) {
          setTimeout(() => pushDemoChat({
            sender_id: 999,
            username: 'PatoghBot',
            color: '#4ADE80',
            badges: [{ type: 'bot' }],
            content: found.response,
            reply_to_username: msg.username,
            reply_to_content: msg.content,
          }), 280);
        }
      }
      return { ok: true, id, demo: true };
    }

    const chatMatch = /^\/chat\/([^/]+)\/(pin|delete|approve)$/.exec(path);
    if (chatMatch && method === 'POST') {
      const id = decodeURIComponent(chatMatch[1]);
      const act = chatMatch[2];
      const msg = DEMO.chat.find((m) => String(m.id) === id);
      if (msg) {
        if (act === 'delete') {
          msg.deleted = true;
          if (msg.pinned) msg.pinned = false;
          onMessage({ type: 'chat_update', data: { id: msg.id, deleted: true } });
        } else if (act === 'approve') {
          msg.flagged = false;
          msg.flag_reason = null;
          onMessage({ type: 'chat_update', data: { id: msg.id, flagged: false } });
        } else if (act === 'pin') {
          const nextPin = !msg.pinned;
          DEMO.chat.forEach((m) => { m.pinned = false; });
          msg.pinned = nextPin;
          onMessage({ type: 'pinned', data: nextPin ? msg : null });
          return { ok: true, pinned: nextPin, message: nextPin ? msg : null };
        }
      }
      return { ok: true };
    }

    if (path === '/moderation/bans') return { ok: true };

    if (path === '/bot/mute' && method === 'POST') {
      DEMO.settings.muted = body.muted === true;
      return { ok: true, muted: DEMO.settings.muted };
    }

    if (path === '/settings' && method === 'PUT') {
      Object.assign(DEMO.settings, body);
      return { ...DEMO.settings };
    }

    if (path === '/stream/title' && method === 'POST') {
      DEMO.status.title = String(body.title || '').trim() || DEMO.status.title;
      return { ok: true, title: DEMO.status.title };
    }

    if (path === '/stream/category' && method === 'POST') {
      DEMO.status.category_id = body.category_id;
      DEMO.status.category_name = body.name;
      DEMO.status.category_thumb = body.thumb || '';
      return { ok: true };
    }

    if (path === '/categories/defaults') {
      const favSet = new Set(DEMO.favorites);
      const all = DEMO.categories.map((c) => ({ ...c, favorite: favSet.has(c.id) }));
      return {
        favorites: all.filter((c) => c.favorite),
        suggested: [...all].sort((a, b) => (b.use_count || 0) - (a.use_count || 0)),
        trending: all,
        recent: all.slice(0, 2),
        popular: all,
      };
    }

    if (path === '/categories/favorite' && method === 'POST') {
      const cid = Number(body.id);
      const idx = DEMO.favorites.indexOf(cid);
      if (idx >= 0) DEMO.favorites.splice(idx, 1);
      else DEMO.favorites.push(cid);
      return { favorited: idx < 0 };
    }

    if (path === '/emotes') {
      return { items: [...DEFAULT_EMOTES] };
    }

    if (path === '/donofa/sync' && method === 'POST') {
      // Demo data must never fabricate donations: sync leaves the demo goal
      // untouched and only reports it as demo data.
      return { ok: true, goal: { ...DEMO.goal }, synced_at: Date.now(), demo: true };
    }

    if (path === '/raffles' && method === 'POST') {
      DEMO.active_raffle = {
        id: ++DEMO.seq,
        title: body.title || 'قرعه‌کشی جدید',
        keyword: body.keyword || 'شرکت',
        status: 'open',
        entries_count: 1,
      };
      return { ok: true, item: DEMO.active_raffle };
    }
    const rDraw = /^\/raffles\/(\d+)\/draw$/.exec(path);
    if (rDraw && method === 'POST') {
      const winner = 'DemoFan';
      const item = { ...(DEMO.active_raffle || {}), status: 'drawn', winner_username: winner };
      DEMO.active_raffle = null;
      return { ok: true, item };
    }
    const rClose = /^\/raffles\/(\d+)\/close$/.exec(path);
    if (rClose && method === 'POST') {
      DEMO.active_raffle = null;
      return { ok: true };
    }
    if (path === '/polls' && method === 'POST') {
      const opts = Array.isArray(body.options) ? body.options : [];
      DEMO.active_poll = {
        id: ++DEMO.seq,
        question: body.question || 'نظرسنجی',
        status: 'open',
        total_votes: 0,
        options: opts.map((label, i) => ({ index: i + 1, label, votes: 0, percent: 0 })),
      };
      return { ok: true, item: DEMO.active_poll };
    }
    const pClose = /^\/polls\/(\d+)\/close$/.exec(path);
    if (pClose && method === 'POST') {
      DEMO.active_poll = null;
      return { ok: true };
    }

    if (path.startsWith('/categories/search')) {
      const q = new URLSearchParams(path.split('?')[1] || '').get('q') || '';
      const favSet = new Set(DEMO.favorites);
      return {
        items: DEMO.categories
          .filter((c) => c.name.toLowerCase().includes(q.toLowerCase()))
          .map((c) => ({ ...c, favorite: favSet.has(c.id) })),
      };
    }

    if (path === '/timers' && method === 'GET') return { items: [...DEMO.timers] };
    if (path === '/timers' && method === 'POST') {
      DEMO.timers.push({ id: ++DEMO.seq, name: body.name, message: body.message, interval_sec: body.interval_sec || 900, enabled: true });
      return { ok: true };
    }
    const timerMatch = /^\/timers\/(\d+)$/.exec(path);
    if (timerMatch) {
      const tid = Number(timerMatch[1]);
      if (method === 'PATCH') {
        const t = DEMO.timers.find((x) => x.id === tid);
        if (t) Object.assign(t, body);
      } else if (method === 'DELETE') {
        DEMO.timers = DEMO.timers.filter((x) => x.id !== tid);
      }
      return { ok: true };
    }

    if (path.startsWith('/commands') && method === 'GET') {
      const q = new URLSearchParams(path.split('?')[1] || '').get('q')?.toLowerCase() || '';
      return {
        items: DEMO.commands.filter((c) => !q || c.name.toLowerCase().includes(q) || c.response.toLowerCase().includes(q)),
      };
    }
    if (path === '/commands' && method === 'POST') {
      DEMO.commands.push({ id: ++DEMO.seq, name: String(body.name || '').replace(/^[!؟?]/, ''), response: body.response, enabled: true });
      return { ok: true };
    }
    const cmdMatch = /^\/commands\/(\d+)$/.exec(path);
    if (cmdMatch) {
      const cid = Number(cmdMatch[1]);
      if (method === 'PATCH') {
        const c = DEMO.commands.find((x) => x.id === cid);
        if (c) Object.assign(c, body);
      } else if (method === 'DELETE') {
        DEMO.commands = DEMO.commands.filter((x) => x.id !== cid);
      }
      return { ok: true };
    }

    if (path === '/songs' && method === 'POST') {
      DEMO.songs.push({ id: ++DEMO.seq, title: body.title, requested_by: 'Streamer', status: 'queued' });
      renderSongs(DEMO.songs.filter((s) => s.status === 'queued' || s.status === 'playing'));
      return { ok: true };
    }
    const songMatch = /^\/songs\/(\d+)\/status$/.exec(path);
    if (songMatch && method === 'POST') {
      const sid = Number(songMatch[1]);
      const s = DEMO.songs.find((x) => x.id === sid);
      if (s) s.status = body.status;
      renderSongs(DEMO.songs.filter((s) => s.status === 'queued' || s.status === 'playing'));
      return { ok: true };
    }

    return { ok: true };
  }

  function pushDemoChat(partial) {
    const m = {
      id: `d${++DEMO.seq}`,
      sender_id: partial.sender_id || (200 + DEMO.seq),
      username: partial.username,
      color: partial.color || colorFor(partial.username),
      badges: partial.badges || [],
      content: partial.content,
      created_at: Date.now(),
      is_command: !!partial.is_command,
      flagged: !!partial.flagged,
      flag_reason: partial.flag_reason || null,
      pinned: false,
      reply_to_username: partial.reply_to_username || null,
      reply_to_content: partial.reply_to_content || null,
    };
    DEMO.chat.push(m);
    if (DEMO.chat.length > 200) DEMO.chat.shift();
    append(m);
    updateModBadge();

    if (m.is_command && !DEMO.settings.muted) {
      const found = DEMO.commands.find((c) => c.enabled && `!${c.name}` === m.content.trim());
      if (found) {
        setTimeout(() => pushDemoChat({
          sender_id: 999,
          username: 'PatoghBot',
          color: '#4ADE80',
          badges: [{ type: 'bot' }],
          content: found.response,
          reply_to_username: m.username,
          reply_to_content: m.content,
        }), 350);
      }
    }
  }

  function simulateDemoMessage() {
    const sample = SAMPLE_BURSTS[burstIdx % SAMPLE_BURSTS.length];
    burstIdx += 1;
    pushDemoChat(sample);
    const bump = Math.max(200, DEMO.status.viewers + (Math.random() > 0.45 ? 3 : -2));
    DEMO.status.viewers = bump;
    DEMO.samples = [...DEMO.samples.slice(-11), { at: Date.now(), viewers: bump }];
    countUp($('#hViewers'), bump);
    renderSpark(DEMO.samples);
    updateFreshness('pulse', Date.now());
  }

  function flashGoalCard() {
    const sheet = $('#sheetGoal');
    if (!sheet || PB.reduce()) return;
    sheet.classList.remove('don-flash');
    void sheet.offsetWidth;
    sheet.classList.add('don-flash');
  }

  function simulateDemoDonation() {
    const donors = [
      { donor: 'Darius', amount: 150000, message: 'یه قهوه مهمون من باش استریمر!' },
      { donor: 'Hasti_M', amount: 250000, message: 'فقط ادامه بده، خیلی باحاله!' },
      { donor: 'SinaPro', amount: 500000, message: 'برای هدف میکروفون 🔥' },
    ];
    const pick = donors[Math.floor(Math.random() * donors.length)];
    const d = { ...pick, created_at: Date.now() };
    DEMO.donations.unshift(d);
    S.donors.add(d.donor.toLowerCase());
    DEMO.goal.current += d.amount;
    DEMO.counters.donations_total += d.amount;
    const ev = { type: 'donation', username: d.donor, amount: d.amount, created_at: d.created_at };
    DEMO.events.unshift(ev);
    renderGoal(DEMO.goal);
    renderLastDonation(d);
    flashGoalCard();
    updateFreshness('don', Date.now());
    countUp($('#hDon'), DEMO.counters.donations_total);
    addEvent(ev);
    toast(`دونیت ${fmt(d.amount)} تومان از ${d.donor}`);
  }

  function enterDemoMode() {
    if (S.demo) return;
    S.demo = true;
    $('#previewBanner').hidden = false;
    S.wsState = 'demo';
    renderConnection();
    fetch('/api/public-categories', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.items?.length) {
          DEMO.categories = d.items;
          if (!DEMO.status.category_thumb && d.items[0]?.thumbnail) {
            DEMO.status.category_name = d.items[0].name;
            DEMO.status.category_id = d.items[0].id;
            DEMO.status.category_thumb = d.items[0].thumbnail;
            renderStatus(DEMO.status);
          }
          loadDefaults();
        }
      })
      .catch(() => {});
  }

  const run = (fn) => Promise.resolve().then(fn).catch((e) => {
    if (e.status === 401 && !S.demo) {
      showAuthPrompt();
      return;
    }
    toast(e.message, true);
  });

  function updateFreshness(kind, ts = Date.now()) {
    const label = S.demo ? 'پیش‌نمایش — دادهٔ واقعی نیست' : freshnessText(ts);
    if (kind === 'chat' && $('#chatUpdated')) $('#chatUpdated').textContent = label;
    if (kind === 'pulse' && $('#pulseUpdated')) $('#pulseUpdated').textContent = label;
    if (kind === 'don' && $('#donUpdated')) $('#donUpdated').textContent = label;
  }

  // ---------- chat rendering (textContent only: nothing from chat is ever parsed as HTML) ----------

  const badgeType = (badge) => String(typeof badge === 'string' ? badge : badge?.type || '').toLowerCase();
  const isBotMsg = (m) => {
    const uname = String(m?.username || '').trim().toLowerCase();
    if (KNOWN_BOTS.has(uname)) return true;
    return (m?.badges || []).some((b) => badgeType(b) === 'bot');
  };
  const isImportant = (m) => !!m.flagged || !!m.guest_streamer || (m.badges || []).some((b) => IMPORTANT.includes(badgeType(b)));

  function badgeSvg(pathD) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('class', 'badge-ico');
    const p = document.createElementNS(ns, 'path');
    p.setAttribute('d', pathD);
    svg.append(p);
    return svg;
  }

  // Bare emote names ("KEKW" with no [emote:...] token, as sent by some
  // Kick clients) render too: the map is built from the loaded emote list
  // and rebuilt whenever the list object is replaced by loadEmotes().
  let emoteNameMapCache = { list: null, map: null };
  function emoteNameMap() {
    if (emoteNameMapCache.list !== S.emotes) {
      const build = window.PB.buildEmoteNameMap || (() => null);
      emoteNameMapCache = { list: S.emotes, map: build(S.emotes || []) };
    }
    return emoteNameMapCache.map;
  }

  function appendEmotes(node, text) {
    const segs = (window.PB.emoteSegments || ((t) => [{ text: t }]))(text, emoteNameMap());
    segs.forEach((s) => {
      if (s.emote) {
        const img = document.createElement('img');
        img.className = 'emote';
        img.src = window.PB.emoteUrl(s.emote.id);
        img.alt = s.emote.name;
        img.loading = 'lazy';
        node.append(img);
      } else if (s.text) {
        node.append(document.createTextNode(s.text));
      }
    });
  }

  // «استریمر مهمان» pill: a visiting Persian Kick streamer (directory).
  // Filled lime gradient so the host spots a fellow streamer instantly;
  // a red dot means they are live on their own channel right now.
  function guestBadgeNode(m) {
    if (!m || Array.isArray(m) || !m.guest_streamer) return null;
    const span = el('span', 'badge guest');
    span.append(badgeSvg('M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3zM19 10v2a7 7 0 0 1-14 0v-2M12 19v3'));
    span.append(document.createTextNode('استریمر مهمان'));
    if (m.guest_live) span.append(el('span', 'guest-live-dot'));
    const slug = String(m.guest_slug || m.username || '').toLowerCase();
    span.title = `استریمر مهمان — ${slug}`
      + (m.guest_live ? ` · الان در کانال خودش زنده است${m.guest_viewers ? ` (${toFa(m.guest_viewers)} بیننده)` : ''}` : '');
    return span;
  }

  function badgeNodes(mOrList) {
    const rawList = Array.isArray(mOrList) ? mOrList : (mOrList?.badges || []);
    const list = [...rawList];
    const uname = !Array.isArray(mOrList) ? String(mOrList?.username || '').trim().toLowerCase() : '';
    if (uname && KNOWN_BOTS.has(uname) && !list.some((b) => badgeType(b) === 'bot')) {
      list.unshift({ type: 'bot' });
    }
    const nodes = list.map((b) => {
      const type = badgeType(b);
      const known = BADGE_META[type];
      const text = known ? known.label : (typeof b === 'object' && b ? b.text : '');
      if (!text) return null;
      const count = typeof b === 'object' && b ? Number(b.count) : 0;
      const span = el('span', `badge ${known ? known.cls : ''}`);
      if (known?.icon) span.append(badgeSvg(known.icon));
      span.append(document.createTextNode(text + (count > 1 ? ` ${toFa(count)}` : '')));
      return span;
    }).filter(Boolean);
    const guest = guestBadgeNode(mOrList);
    if (guest) nodes.unshift(guest);
    return nodes;
  }

  function passes(m) {
    const username = String(m.username || '');
    const content = String(m.content || '');
    const donor = Array.from(S.donors).some((name) => name.toLowerCase() === username.toLowerCase());
    const matchesFilter = {
      all: true,
      important: isImportant(m),
      commands: !!m.is_command,
      donations: donor,
      mod: !!m.flagged,
      bot: isBotMsg(m),
    }[S.filter] ?? true;
    return matchesFilter && (!S.query || `${username} ${content}`.toLocaleLowerCase().includes(S.query.toLocaleLowerCase()));
  }

  function actionBtn(label, fn, cls = 'chip') {
    const b = el('button', cls, label);
    b.type = 'button';
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      run(fn);
    });
    return b;
  }

  function openModeration(m, action) {
    const targetId = Number(m.sender_id);
    if (!Number.isSafeInteger(targetId) || targetId < 1) return;
    S.moderation = { targetId, username: m.username, action };
    const labels = {
      timeout: ['تایم‌اوت کاربر', 'ثبت تایم‌اوت'],
      ban: ['بن دائمی کاربر', 'بن دائمی'],
      unban: ['رفع محدودیت کاربر', 'رفع محدودیت'],
    };
    const [title, submit] = labels[action];
    $('#modDialogTitle').textContent = title;
    $('#modTarget').textContent = `${m.username} — شناسه‌ی ${toFa(targetId)}`;
    $('#modDurationField').hidden = action !== 'timeout';
    $('#modDuration').value = '10';
    $('#modReason').value = '';
    $('#modSubmit').textContent = submit;
    const dialog = $('#modDialog');
    if (!dialog.open) dialog.showModal();
  }

  function msgNode(m) {
    const botUser = isBotMsg(m);
    const cls = ['cmsg'];
    if (m.flagged) cls.push('flagged');
    if (botUser) cls.push('bot');
    if (m.is_command) cls.push('cmd');
    const node = el('article', cls.join(' '));
    node.dataset.id = m.id;

    const meta = el('div', 'meta');
    meta.append(...badgeNodes(m));
    const who = el('b', 'who', m.username);
    who.dir = 'auto';
    who.style.color = m.color || colorFor(m.username);
    meta.append(who);
    if (m.flagged && m.flag_reason) meta.append(el('span', 'badge moderation-reason', `بررسی: ${m.flag_reason}`));
    if (S.ts) meta.append(el('span', 'mtime num', toFa(clock(m.created_at))));

    let rep = null;
    if (m.reply_to_username) {
      rep = el('div', 'reply-to');
      rep.dir = 'auto';
      rep.append(el('b', '', `در پاسخ به ${m.reply_to_username}: `), el('span', '', m.reply_to_content || ''));
    }

    const hasRtl = /[\u0600-\u06FF\uFB50-\uFDFF\uFE70-\uFEFF]/.test(String(m.content || ''));
    const text = el('div', 'text');
    text.dir = hasRtl ? 'rtl' : 'ltr';
    if (m.is_command) text.append(el('span', 'cmd', m.content));
    else appendEmotes(text, m.content);

    const acts = el('div', 'acts');
    if (!botUser) acts.append(actionBtn('پاسخ', () => startReply(m), 'chip'));
    const pinButton = actionBtn(m.pinned ? 'برداشتن پین' : 'پین', async () => {
      const res = await requestApi(`/chat/${encodeURIComponent(m.id)}/pin`, { method: 'POST' });
      if (res && typeof res.pinned === 'boolean') {
        S.allChat.forEach((x) => { x.pinned = res.pinned && String(x.id) === String(m.id); });
        renderPinned(res.pinned ? (res.message || { ...m, pinned: true }) : null);
      }
    });
    pinButton.dataset.pinAction = '';
    acts.append(
      pinButton,
      actionBtn('حذف از سرویس پخش', () => {
        if (!confirm(`پیام «${m.username}» از چت کانال حذف شود؟`)) return;
        return requestApi(`/chat/${encodeURIComponent(m.id)}/delete`, { method: 'POST' });
      }, 'chip'),
    );
    acts.lastElementChild.dataset.feature = 'moderation-delete';
    const senderId = Number(m.sender_id);
    if (!botUser && Number.isSafeInteger(senderId) && senderId > 0) {
      acts.append(
        actionBtn('تایم‌اوت', () => openModeration(m, 'timeout'), 'chip'),
        actionBtn('بن', () => openModeration(m, 'ban'), 'chip'),
        actionBtn('رفع محدودیت', () => openModeration(m, 'unban'), 'chip'),
      );
    }
    if (m.flagged) acts.append(actionBtn('تأیید', () => requestApi(`/chat/${encodeURIComponent(m.id)}/approve`, { method: 'POST' }), 'chip on'));

    node.append(meta, ...(rep ? [rep] : []), text, acts);
    node.addEventListener('click', (e) => {
      if (e.target.closest('button')) return;
      node.classList.toggle('open');
    });
    return node;
  }

  function updateModBadge(items = S.allChat) {
    const count = (items || []).filter((m) => m.flagged && !m.deleted).length;
    const badge = $('#modBadgeCount');
    if (!badge) return;
    badge.hidden = count === 0;
    badge.textContent = toFa(count);
  }

  function nearBottom() {
    const box = $('#chatList');
    return box.scrollHeight - box.scrollTop - box.clientHeight < 120;
  }

  function setPill() {
    const pill = $('#newPill');
    pill.hidden = S.unseen === 0 || S.stick;
    if (S.unseen > 0) pill.textContent = `${toFa(S.unseen)} پیام تازه`;
  }

  function append(m) {
    S.allChat.push(m);
    if (S.allChat.length > MAX_ROWS) S.allChat.shift();
    updateModBadge();
    updateFreshness('chat', Date.now());
    if (!passes(m)) return;
    const list = $('#chatList');
    const stick = S.stick || nearBottom();
    list.querySelector('.empty, .empty-state')?.remove();
    list.append(msgNode(m));
    while (list.childElementCount > MAX_ROWS) list.firstElementChild.remove();
    if (stick) list.scrollTop = list.scrollHeight;
    else { S.unseen += 1; setPill(); }
    guardSoon(list.lastElementChild);
  }

  function renderChat(items) {
    S.allChat = items.slice(-MAX_ROWS);
    updateModBadge();
    const list = $('#chatList');
    const visible = items.filter(passes);
    list.replaceChildren(...visible.map(msgNode));
    if (!visible.length) {
      list.append(emptyState({
        icon: 'chat',
        title: items.length ? 'پیامی با این فیلتر پیدا نشد' : 'هنوز پیامی ثبت نشده',
        note: items.length ? 'فیلتر یا عبارت جست‌وجو را تغییر دهید.' : 'با اولین پیام در چت کانال استریم، گفت‌وگو اینجا ظاهر می‌شود.',
      }));
    }
    guardSoon(list);
    list.scrollTop = list.scrollHeight;
    S.unseen = 0;
    S.stick = true;
    setPill();
    clearChatLoading('ok', `${toFa(visible.length)} پیام`);
    updateFreshness('chat', Date.now());
  }

  async function loadChat() {
    clearChatLoading('retry', 'در حال بارگذاری…');
    try {
      const d = await requestApi('/chat?filter=all');
      renderChat(d.items);
    } catch (e) {
      if (e.status !== 401) clearChatLoading('bad', 'خطا در دریافت چت');
      throw e;
    }
  }

  // ---------- reply and pinned message ----------

  function startReply(m) {
    S.reply = m;
    $('#replyWho').textContent = m.username;
    $('#replyText').textContent = m.content;
    $('#replyDraft').hidden = false;
    const input = $('#chatText');
    input.value = `@${m.username} `;
    input.focus();
  }

  function clearReply() {
    S.reply = null;
    $('#replyDraft').hidden = true;
    $('#replyWho').textContent = '';
    $('#replyText').textContent = '';
  }

  function renderPinned(m) {
    S.pinned = m;
    const bar = $('#pinned');
    bar.hidden = !m;
    if (m) {
      $('#pinWho').textContent = m.username;
      $('#pinWho').style.color = m.color || colorFor(m.username);
      const pinText = $('#pinText');
      pinText.replaceChildren();
      appendEmotes(pinText, m.content);
    }
    $$('#chatList [data-pin-action]').forEach((button) => {
      const pinned = !!m && button.closest('[data-id]')?.dataset.id === String(m.id);
      button.textContent = pinned ? 'برداشتن پین' : 'پین';
    });
  }

  // ---------- status, goal, counters, sparkline ----------

  function tickDuration() {
    const kDur = $('#kDur');
    const hDur = $('#hDur');
    if (!S.startedAt) {
      if (kDur) kDur.textContent = '—';
      if (hDur) hDur.textContent = '—';
      return;
    }
    const s = Math.max(0, Math.floor((Date.now() - S.startedAt) / 1000));
    const p = (n) => toFa(String(n).padStart(2, '0'));
    const txt = `${p(Math.floor(s / 3600))}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}`;
    if (kDur) kDur.textContent = txt;
    if (hDur) hDur.textContent = txt;
  }
  setInterval(tickDuration, 1000);

  function renderSpark(samples) {
    const box = $('#viewerSpark');
    if (!box) return;
    box.replaceChildren();
    const list = (samples || []).slice(-14);
    if (!list.length) {
      box.append(el('small', 'muted', 'نمودار بیننده پس از شروع استریم ثبت می‌شود'));
      return;
    }
    const max = Math.max(1, ...list.map((s) => Number(s.viewers) || 0));
    list.forEach((s) => {
      const bar = el('div', 'spark-bar');
      const pct = Math.max(14, Math.round(((Number(s.viewers) || 0) / max) * 100));
      bar.style.height = `${pct}%`;
      bar.title = `${fmt(s.viewers)} بیننده`;
      box.append(bar);
    });
  }

  // Title length counter (maxlength 140): «۱۲۳/۱۴۰».
  function updateTitleCount() {
    const input = $('#titleIn');
    const counter = $('#titleCount');
    if (!input || !counter) return;
    counter.textContent = `${toFa(input.value.length)}/۱۴۰`;
  }

  function renderStatus(st) {
    $('#sTitle').textContent = st.title || 'بدون عنوان';
    if ($('#glanceCatName')) $('#glanceCatName').textContent = st.category_name || 'انتخاب نشده';
    if (document.activeElement !== $('#titleIn')) $('#titleIn').value = st.title || '';
    updateTitleCount();
    $('#catName').textContent = st.category_name || 'انتخاب نشده';
    $('#catViewers').textContent = typeof st.viewers === 'number' && st.is_live ? fmt(st.viewers) : '—';
    $('#liveText').textContent = st.is_live ? 'زنده' : 'خاموش';
    $('#livePill').classList.toggle('on', !!st.is_live);
    S.startedAt = st.is_live && st.started_at ? Number(st.started_at) : 0;
    countUp($('#hViewers'), st.viewers || 0);
    tickDuration();
    S.cat = st.category_id ? { id: st.category_id, name: st.category_name, thumb: st.category_thumb } : null;
    markCurrent();
  }

  function celebrateMilestone(pct) {
    const sheet = $('#sheetGoal');
    const badge = $('#goalMilestone');
    if (badge) {
      badge.textContent = `رسیدن به ${toFa(pct)}٪ هدف دونیت!`;
      badge.hidden = false;
    }
    if (sheet && !PB.reduce()) {
      sheet.classList.remove('goal-celebrate');
      void sheet.offsetWidth;
      sheet.classList.add('goal-celebrate');
    }
    toast(`تبریک! هدف دونیت به ${toFa(pct)}٪ رسید`);
  }

  function renderGoal(g) {
    g = g || {};
    const unconfigured = g.source === 'unconfigured' && !g.custom;
    const target = Number(g.target) || 0;
    const cur = Number(g.current) || 0;
    const pct = target > 0 ? Math.min(100, Math.round((cur / target) * 100)) : 0;
    if (unconfigured) {
      ['#goalAmt', '#goalTarget'].forEach((sel) => {
        const n = $(sel);
        if (n) { n.textContent = '—'; delete n.dataset.v; }
      });
    } else {
      countUp($('#goalAmt'), cur);
      countUp($('#goalTarget'), target);
    }
    $('#goalPct').textContent = !unconfigured && target > 0 ? `${toFa(pct)}٪` : '—';
    ring($('#ringBar'), unconfigured ? 0 : pct);
    if ($('#goalBar')) $('#goalBar').style.width = `${unconfigured ? 0 : pct}%`;
    if ($('#goalTitleTag')) $('#goalTitleTag').textContent = g.title || 'دونوفا';
    const remainEl = $('#goalRemainCockpit');
    if (remainEl) {
      const remain = target > 0 ? Math.max(0, target - cur) : null;
      remainEl.textContent = unconfigured ? 'کلید دونوفا ثبت نشده'
        : (remain === null ? '—' : (remain === 0 ? 'تکمیل شد ✓' : `${fmt(remain)} تومان`));
    }

    if (S.lastGoalPct !== null && target > 0 && pct > S.lastGoalPct) {
      const crossed = [100, 75, 50, 25].find((m) => S.lastGoalPct < m && pct >= m);
      if (crossed) celebrateMilestone(crossed);
    }
    if (target > 0) S.lastGoalPct = pct;

    const dStat = S.connections?.donofa;
    if (g.source === 'public') {
      $('#goalNote').textContent = `از صفحه عمومی دونوفا — برای لیست کامل کلید دونوفا رو ثبت کن${g.fetched_at ? ` · گرفته‌شده ${ago(g.fetched_at)}${g.stale ? ' · قدیمی' : ''}` : ''}`;
    } else if (unconfigured) {
      $('#goalNote').textContent = 'کلید دونوفا ثبت نشده';
    } else if (dStat?.configured && dStat.status === 'disconnected') {
      $('#goalNote').textContent = dStat.error || 'دونوفا قطع است';
    } else if (dStat?.configured && dStat.status === 'reconnecting') {
      $('#goalNote').textContent = 'در حال اتصال دوباره به Donofa…';
    } else if (g.source === 'donofa') {
      $('#goalNote').textContent = `از Donofa${g.fetched_at ? ` · گرفته‌شده ${ago(g.fetched_at)}${g.stale ? ' · قدیمی' : ''}` : ''}${g.scope_mismatch ? ' · جمع لیست ثبت‌شده با پیشرفت هدف فرق دارد' : ''}`;
    } else {
      $('#goalNote').textContent = 'در حال دریافت هدف از Donofa…';
    }
  }

  function renderLastDonation(d) {
    const node = $('#lastDon');
    node.replaceChildren();
    if (!d) {
      node.textContent = S.donationsSource === 'unconfigured' ? 'کلید دونوفا ثبت نشده' : 'هنوز دونیتی نیست';
      return;
    }
    const nameEl = el('b', '', d.donor);
    nameEl.dir = 'auto';
    node.append(nameEl, document.createTextNode(' · '), el('span', 'num', `${fmt(d.amount)} تومان`));
    if (d.message) node.append(el('span', 'muted', ` — ${d.message}`));
    const at = d.created_at || d.at;
    node.append(el('small', 'muted', at && d.time_known !== 0
      ? ` · ${ago(at)} · ${dateTimeText(at)}` : ' · زمان نامشخص'));
    if (S.donationsSource === 'public') node.append(el('small', 'muted', ' · از صفحه عمومی دونوفا'));
  }

  const EVENT_LABEL = { follow: 'فالو', sub: 'ساب', renew: 'تمدید ساب', gift: 'ساب هدیه', raid: 'رید', donation: 'دونیت' };
  const eventText = (e) => {
    const at = e.at ?? e.created_at;
    const when = at && e.time_known !== 0 ? ` · ${ago(at)}` : ' · زمان نامشخص';
    return `${EVENT_LABEL[e.type] || e.type}: ${e.username}${e.type === 'donation' ? ` · ${fmt(e.amount)} تومان` : (e.amount > 1 ? ` ×${toFa(e.amount)}` : '')}${e.message ? ` — ${e.message}` : ''}${when}`;
  };
  const eventCls = (e) => (e.type === 'donation' ? 'ev ev-don' : (e.type === 'sub' || e.type === 'gift' ? 'ev ev-sub' : 'ev'));

  function renderEvents(list) {
    const box = $('#events');
    if (!list.length) {
      box.replaceChildren(emptyState({ icon: 'activity', title: 'هنوز رویدادی نیست', note: 'فالو، ساب و دونیت‌های تازه اینجا می‌آیند.' }));
      return;
    }
    box.replaceChildren(...list.slice(0, 10).map((e) => el('div', eventCls(e), eventText(e))));
  }

  function addEvent(e) {
    const box = $('#events');
    if (box.querySelector('.empty-state, .empty')) box.replaceChildren();
    box.prepend(el('div', eventCls(e), eventText(e)));
    while (box.childElementCount > 10) box.lastElementChild.remove();
  }

  function setConnBadge(sel, state, text) {
    const node = $(sel);
    if (!node) return;
    node.className = `conn ${state}`.trim();
    node.lastElementChild.textContent = text;
  }

  function renderConnection() {
    if (S.demo) {
      // Demo surfaces are neutral: never a green «متصل» tick for demo data.
      setConnBadge('#conn', '', 'چت: پیش‌نمایش');
      setConnBadge('#connWebhook', '', 'وب‌هوک: پیش‌نمایش');
      setConnBadge('#connDonofa', '', 'دونوفا: پیش‌نمایش');
      return;
    }

    // 1. Live WebSocket (chat + realtime)
    if (S.wsState === 'auth') {
      setConnBadge('#conn', 'down', 'چت: نیاز به ورود');
    } else if (typeof WebSocket !== 'undefined' && ws && ws.readyState === 1) {
      setConnBadge('#conn', 'ok', 'چت: وصل');
    } else if (S.wsState === 'opening' || S.wsState === 'retry') {
      setConnBadge('#conn', 'retry', 'چت: در حال اتصال دوباره');
    } else {
      setConnBadge('#conn', 'down', 'چت: قطع');
    }

    // 2. Kick Webhook heartbeat
    const hb = S.connections?.webhook?.status || S.conn?.status;
    if (!hb) setConnBadge('#connWebhook', '', 'وب‌هوک: نامشخص');
    else if (hb === 'error') setConnBadge('#connWebhook', 'down', 'وب‌هوک: قطع');
    else if (hb === 'repaired') setConnBadge('#connWebhook', 'retry', 'وب‌هوک: در حال اتصال دوباره');
    else setConnBadge('#connWebhook', 'ok', 'وب‌هوک: وصل');

    // 3. Donofa
    const dn = S.connections?.donofa;
    if (!dn || !dn.configured) {
      setConnBadge('#connDonofa', '', 'دونوفا: متصل نشده');
    } else if (dn.status === 'connected') {
      setConnBadge('#connDonofa', 'ok', 'دونوفا: وصل');
    } else if (dn.status === 'reconnecting') {
      setConnBadge('#connDonofa', 'retry', 'دونوفا: در حال اتصال دوباره');
    } else {
      setConnBadge('#connDonofa', 'down', 'دونوفا: قطع');
    }
  }

  // ---------- category picker (3-click flow + tabs + favorites + image fallback) ----------

  function markCurrent() {
    $$('#catGrid .catcard').forEach((c) => {
      c.classList.toggle('current', S.cat && Number(c.dataset.id) === Number(S.cat.id));
      c.setAttribute('aria-pressed', String(!!S.cat && Number(c.dataset.id) === Number(S.cat.id)));
    });
  }

  function catCard(c) {
    const wrap = el('div', 'catcard-wrap');
    const b = el('button', 'catcard');
    b.type = 'button';
    b.dataset.id = String(c.id);
    // Name-only category cards (round-4): no thumbnails in the cockpit.
    b.append(el('b', '', c.name));
    if (typeof c.viewers === 'number' && c.viewers > 0) b.append(el('small', 'num cat-viewers', `${fmt(c.viewers)} بیننده`));
    b.addEventListener('click', () => askCategory(c));

    const star = el('button', `cat-star${c.favorite ? ' on' : ''}`, '★');
    star.type = 'button';
    star.title = c.favorite ? 'حذف از علاقه‌مندی‌ها' : 'افزودن به علاقه‌مندی‌ها';
    star.setAttribute('aria-label', star.title);
    star.addEventListener('click', (e) => {
      e.stopPropagation();
      run(async () => {
        const res = await requestApi('/categories/favorite', {
          method: 'POST',
          body: { id: c.id, name: c.name, thumb: c.thumbnail },
        });
        c.favorite = res.favorited;
        star.classList.toggle('on', !!res.favorited);
        toast(res.favorited ? `«${c.name}» به علاقه‌مندی‌ها اضافه شد` : `«${c.name}» از علاقه‌مندی‌ها برداشته شد`);
        await loadDefaults();
      });
    });

    wrap.append(star, b);
    return wrap;
  }

  function showCats(list, note) {
    const grid = $('#catGrid');
    grid.replaceChildren(...list.map(catCard));
    $('#catNote').hidden = list.length > 0;
    if (!list.length && note) $('#catNote').textContent = note;
    markCurrent();
  }

  function askCategory(c) {
    S.pending = c;
    $('#catConfirm').hidden = false;
    $('#catConfirmText').textContent = `کتگوری به «${c.name}» تغییر کند؟`;
    markCurrent();
  }

  async function applyCategory() {
    const c = S.pending;
    if (!c) return;
    const box = $('#catConfirm');
    box.hidden = true;
    await requestApi('/stream/category', { method: 'POST', body: { category_id: c.id, name: c.name, thumb: c.thumbnail } });
    $('#catName').textContent = c.name;
    if ($('#glanceCatName')) $('#glanceCatName').textContent = c.name;
    S.cat = c;
    markCurrent();
    toast(`کتگوری به «${c.name}» تغییر کرد`);
    S.pending = null;
    refresh();
  }

  function combinedCats(d) {
    const seen = new Set();
    const out = [];
    for (const c of [...(d.favorites || []), ...(d.suggested || []), ...(d.recent || []), ...(d.trending || d.popular || [])]) {
      if (seen.has(c.id)) continue;
      seen.add(c.id);
      out.push(c);
    }
    return out;
  }

  function renderCatTab(tab = S.catTab) {
    S.catTab = tab;
    $$('#catTabs [data-ctab]').forEach((b) => b.classList.toggle('on', b.dataset.ctab === tab));
    const d = S.catData || {};
    const listMap = {
      favorites: d.favorites || [],
      suggested: (d.suggested && d.suggested.length) ? d.suggested : (d.recent || []),
      trending: d.trending || d.popular || [],
      all: combinedCats(d),
    };
    const emptyNotes = {
      favorites: 'هنوز کتگوری ستاره‌دار ندارید؛ روی ★ بالای هر کارت بزنید.',
      suggested: 'با اولین تغییر کتگوری، پیشنهادهای هوشمند شما اینجا جمع می‌شوند.',
      trending: 'فهرست ترند سرویس پخش فعلاً در دسترس نیست.',
      all: 'فهرست کتگوری‌ها فعلاً در دسترس نیست.',
    };
    showCats(listMap[tab] || listMap.all, emptyNotes[tab] || emptyNotes.all);
  }

  async function loadDefaults() {
    const d = await requestApi('/categories/defaults');
    S.catData = d;
    const presets = combinedCats(d);
    $('#catPresets').replaceChildren(...presets.slice(0, 6).map((c) => {
      const b = el('button', 'chip', c.name);
      b.type = 'button';
      b.addEventListener('click', () => askCategory(c));
      return b;
    }));
    if (!$('#catSearch').value.trim()) renderCatTab(S.catTab);
  }

  // ---------- emotes picker & :autocomplete ----------

  function insertEmoteToken(em, replaceColon = false) {
    const input = $('#chatText');
    if (!input) return;
    const token = `[emote:${em.id}:${em.name}] `;
    const val = input.value;
    const pos = typeof input.selectionStart === 'number' ? input.selectionStart : val.length;
    if (replaceColon) {
      const before = val.slice(0, pos).replace(/:[a-zA-Z0-9_]{1,20}$/, token);
      const after = val.slice(pos);
      input.value = before + after;
      input.focus();
      input.setSelectionRange(before.length, before.length);
      hideEmoteSuggest();
      return;
    }
    const before = val.slice(0, pos);
    const spacer = before && !/\s$/.test(before) ? ' ' : '';
    const next = `${before}${spacer}${token}${val.slice(pos)}`;
    input.value = next;
    input.focus();
    const caret = before.length + spacer.length + token.length;
    input.setSelectionRange(caret, caret);
  }

  function renderEmotePop() {
    const grid = $('#emotePopGrid');
    if (!grid) return;
    const q = ($('#emoteSearch')?.value || '').trim().toLowerCase();
    const list = (S.emotes || []).filter((em) => !q || String(em.name || '').toLowerCase().includes(q));
    if (!list.length) {
      grid.replaceChildren(el('small', 'muted', 'ایموتی پیدا نشد'));
      return;
    }
    grid.replaceChildren(...list.map((em) => {
      const b = el('button', 'emote-pick-btn');
      b.type = 'button';
      b.title = em.name;
      b.setAttribute('aria-label', em.name);
      const img = el('img');
      img.src = window.PB.emoteUrl(em.id);
      img.alt = em.name;
      img.loading = 'lazy';
      b.append(img);
      b.addEventListener('click', () => {
        insertEmoteToken(em, false);
        $('#emotePop').hidden = true;
        $('#emoteBtn').setAttribute('aria-expanded', 'false');
      });
      return b;
    }));
  }

  function hideEmoteSuggest() {
    S.suggestList = [];
    if ($('#emoteSuggest')) $('#emoteSuggest').hidden = true;
  }

  function renderEmoteSuggest() {
    const box = $('#emoteSuggest');
    if (!box) return;
    if (!S.suggestList.length) {
      box.hidden = true;
      return;
    }
    box.hidden = false;
    box.replaceChildren(...S.suggestList.map((em, idx) => {
      const b = el('button', `emote-suggest-item${idx === S.suggestIdx ? ' on' : ''}`);
      b.type = 'button';
      const img = el('img');
      img.src = window.PB.emoteUrl(em.id);
      img.alt = em.name;
      b.append(img, document.createTextNode(`:${em.name}`));
      b.addEventListener('click', () => insertEmoteToken(em, true));
      return b;
    }));
  }

  async function loadEmotes() {
    try {
      const d = await requestApi('/emotes');
      if (Array.isArray(d.items) && d.items.length) S.emotes = d.items;
    } catch {
      S.emotes = [...DEFAULT_EMOTES];
    }
    renderEmotePop();
  }

  // ---------- quick raffle & poll drawer ----------

  function renderCockpitEngage(raffle = S.activeRaffle, poll = S.activePoll) {
    S.activeRaffle = raffle || null;
    S.activePoll = poll || null;
    const rBox = $('#cRaffleBox');
    if (rBox) {
      rBox.replaceChildren();
      if (S.activeRaffle) {
        const card = el('div', 'lrow');
        const info = el('div', '');
        info.append(
          el('b', '', `قرعه‌کشی: ${S.activeRaffle.title}`),
          el('div', 'muted num', `کلمه: !${S.activeRaffle.keyword} · ${toFa(S.activeRaffle.entries_count || 0)} شرکت‌کننده`),
        );
        const acts = el('div', 'row u-gap8');
        acts.append(
          actionBtn('انتخاب برنده', async () => {
            const res = await requestApi(`/raffles/${S.activeRaffle.id}/draw`, { method: 'POST' });
            toast(`برنده قرعه‌کشی: ${res.item?.winner_username || 'انتخاب شد'}`);
            renderCockpitEngage(null, S.activePoll);
          }, 'btn sm'),
          actionBtn('بستن', async () => {
            await requestApi(`/raffles/${S.activeRaffle.id}/close`, { method: 'POST' });
            renderCockpitEngage(null, S.activePoll);
          }, 'btn sm ghost'),
        );
        card.append(info, acts);
        rBox.append(card);
      } else {
        rBox.append(el('small', 'muted', 'قرعه‌کشی فعالی باز نیست؛ از فرم زیر شروع کنید.'));
      }
    }

    const pBox = $('#cPollBox');
    if (pBox) {
      pBox.replaceChildren();
      if (S.activePoll) {
        const wrap = el('div', 'stack');
        const head = el('div', 'row u-jcb-g10');
        head.append(
          el('b', '', `${S.activePoll.question} (${toFa(S.activePoll.total_votes || 0)} رأی)`),
          actionBtn('بستن', async () => {
            await requestApi(`/polls/${S.activePoll.id}/close`, { method: 'POST' });
            renderCockpitEngage(S.activeRaffle, null);
          }, 'btn sm ghost'),
        );
        wrap.append(head);
        (S.activePoll.options || []).forEach((opt) => {
          const row = el('div', 'poll-opt');
          const top = el('div', 'row u-jcb-g10');
          top.append(el('span', '', `${toFa(opt.index)}. ${opt.label}`), el('small', 'num', `${toFa(opt.votes)} (${toFa(opt.percent)}٪)`));
          const barWrap = el('div', 'poll-bar-wrap');
          const bar = el('div', 'poll-bar');
          bar.style.width = `${opt.percent || 0}%`;
          barWrap.append(bar);
          row.append(top, barWrap);
          wrap.append(row);
        });
        pBox.append(wrap);
      } else {
        pBox.append(el('small', 'muted', 'نظرسنجی فعالی باز نیست؛ بیننده‌ها با !رای شماره شرکت می‌کنند.'));
      }
    }
  }

  // ---------- drawers: timers, commands, songs, approval ----------

  function rowToggle(checked, onChange) {
    const sw = el('input');
    sw.type = 'checkbox';
    sw.checked = !!checked;
    sw.setAttribute('aria-label', 'روشن یا خاموش');
    sw.addEventListener('change', () => run(() => onChange(sw.checked)));
    return sw;
  }

  let editingTimer = null;

  async function loadTimers() {
    const d = await requestApi('/timers');
    const box = $('#timerList');
    box.replaceChildren();
    if (!d.items.length) {
      box.append(emptyState({ icon: 'clock', title: 'هنوز تایمری نیست', note: 'از فرم زیر می‌توانید پیام دوره‌ای بسازید.' }));
      return;
    }
    d.items.forEach((t) => {
      const row = el('div', 'lrow');
      const info = el('div', '');
      info.append(el('b', '', t.name), el('div', 'muted', t.message), el('small', 'num', `هر ${toFa(Math.round(t.interval_sec / 60))} دقیقه`));
      const acts = el('div', 'row');
      acts.append(
        rowToggle(t.enabled, (on) => requestApi(`/timers/${t.id}`, { method: 'PATCH', body: { enabled: on } })),
        actionBtn('ویرایش', () => {
          editingTimer = t.id;
          $('#timerName').value = t.name;
          $('#timerMessage').value = t.message;
          $('#timerMinutes').value = String(Math.round(t.interval_sec / 60));
          $('#timerForm button[type="submit"]').textContent = 'ذخیره ویرایش';
          $('#timerName').focus();
        }),
        actionBtn('حذف', () => {
          if (!confirm(`تایمر «${t.name}» حذف شود؟`)) return;
          return requestApi(`/timers/${t.id}`, { method: 'DELETE' }).then(loadTimers);
        }),
      );
      row.append(info, acts);
      box.append(row);
    });
  }

  async function loadCommands() {
    const q = $('#cmdSearch').value.trim();
    const d = await requestApi(`/commands?q=${encodeURIComponent(q)}`);
    const box = $('#cmdList');
    box.replaceChildren();
    if (!d.items.length) {
      box.append(emptyState({ icon: 'terminal', title: q ? 'دستوری پیدا نشد' : 'هنوز دستوری نیست', note: 'دستورهای سفارشی اینجا لیست می‌شوند.' }));
      $('#quick')?.replaceChildren();
      return;
    }
    d.items.forEach((c) => {
      const row = el('div', 'lrow');
      const info = el('div', '');
      info.append(el('b', 'ltr', `${S.settings.prefix || '!'}${c.name}`), el('div', 'muted', c.response));
      const acts = el('div', 'row');
      acts.append(
        rowToggle(c.enabled, (on) => requestApi(`/commands/${c.id}`, { method: 'PATCH', body: { enabled: on } })),
        actionBtn('حذف', () => {
          if (!confirm(`دستور «${S.settings.prefix || '!'}${c.name}» حذف شود؟`)) return;
          return requestApi(`/commands/${c.id}`, { method: 'DELETE' }).then(loadCommands);
        }),
      );
      row.append(info, acts);
      box.append(row);
    });
    const quick = $('#quick');
    quick.replaceChildren(...d.items.filter((c) => c.enabled).slice(0, 4).map((c) => {
      const b = el('button', 'chip', `${S.settings.prefix || '!'}${c.name}`);
      b.type = 'button';
      return b;
    }));
  }

  // Batch 12: view shape { current, queue, paused, settings } (demo
  // still passes a plain list; both render).
  let cockpitSongView = null;
  function renderSongs(view) {
    const box = $('#songList');
    if (!box) return;
    box.replaceChildren();
    const isList = Array.isArray(view);
    const current = isList ? view.find((s) => s.status === 'playing') : view?.current;
    const queue = isList ? view.filter((s) => s.status !== 'playing') : (view?.queue || []);
    cockpitSongView = isList ? null : view;
    if (current) {
      const row = el('div', 'lrow');
      const acts = el('div', 'row');
      if (!isList) {
        acts.append(
          actionBtn(view.paused ? 'ادامه' : 'توقف', async () => {
            const r = await requestApi('/songs/control', { method: 'POST', body: { action: view.paused ? 'resume' : 'pause' } });
            if (r.view) renderSongs(r.view);
          }),
          actionBtn('رد', async () => {
            const r = await requestApi('/songs/control', { method: 'POST', body: { action: 'skip' } });
            if (r.view) renderSongs(r.view);
          }),
        );
      }
      row.append(el('span', '', `🎵 ${current.title}${view?.paused ? ' (متوقف)' : ''}`), acts);
      box.append(row);
    }
    if (!queue.length && !current) {
      box.append(emptyState({ icon: 'music', title: 'صف آهنگ خالی است', note: 'با !آهنگ در چت یا فرم بالا آهنگ اضافه کن.' }));
      return;
    }
    queue.forEach((s) => {
      const row = el('div', 'lrow');
      const acts = el('div', 'row');
      if (!isList) {
        acts.append(actionBtn('حذف', async () => {
          const r = await requestApi(`/songs/${s.id}/remove`, { method: 'POST', body: {} });
          if (r.view) renderSongs(r.view);
        }));
      }
      row.append(el('span', '', s.title), acts);
      box.append(row);
    });
  }

  // ---------- Kick channel points quick view (batch 8) ----------
  // Injected sheet (cockpit.html untouched): pending count + latest
  // pending requests with accept/reject, refreshed with the cockpit,
  // on the channel_points realtime event, and every 30s.
  let cpPending = [];
  let cpScopeOk = true;
  let cpPollTimer = 0;

  function ensureCpSheet() {
    let sheet = $('#sheetChannelPoints');
    if (sheet) return sheet;
    const rail = $('#rail');
    if (!rail) return null;
    sheet = el('section', 'sheet cp-sheet');
    sheet.id = 'sheetChannelPoints';
    const head = el('h3');
    head.append(el('span', '', 'چنل‌پوینت‌ها'));
    const badge = el('span', 'chip cp-count-badge', '۰');
    badge.id = 'cpCockpitCount';
    const link = el('a', 'btn sm ghost', 'مدیریت کامل');
    link.href = '/dashboard.html#channelpoints';
    head.append(badge, link);
    const body = el('div', 'cp-cockpit-body');
    body.id = 'cpCockpitBody';
    sheet.append(head, body);
    const goal = $('#sheetGoal');
    if (goal?.nextSibling) rail.insertBefore(sheet, goal.nextSibling);
    else rail.append(sheet);
    return sheet;
  }

  function renderCpCockpit() {
    const sheet = ensureCpSheet();
    if (!sheet) return;
    const body = $('#cpCockpitBody');
    const badge = $('#cpCockpitCount');
    if (badge) {
      badge.textContent = toFa(cpPending.length);
      badge.classList.toggle('on', cpPending.length > 0);
    }
    body.replaceChildren();
    if (!cpScopeOk) {
      body.append(el('p', 'muted u-fs13-m0', 'دسترسی چنل‌پوینت فعال نیست؛ از داشبورد، بخش چنل‌پوینت‌ها راه فعال‌سازی را ببینید.'));
      return;
    }
    if (!cpPending.length) {
      body.append(el('p', 'muted u-fs13-m0', S.demo ? 'صف نمایشی خالی است.' : 'درخواست چنل‌پوینتی در صف نیست.'));
      return;
    }
    cpPending.slice(0, 3).forEach((r) => {
      const row = el('div', 'cp-cockpit-row');
      const info = el('div', 'grow');
      info.append(
        el('b', '', `${r.username || 'ناشناس'} · ${r.reward_title || 'جایزه'}`),
        el('small', 'muted', `${r.input ? `${r.input} · ` : ''}${r.redeemed_at ? `${ago(r.redeemed_at)} · ${dateTimeText(r.redeemed_at)}` : ''}`),
      );
      const acts = el('div', 'row cp-cockpit-acts');
      const decide = (decision) => async () => {
        if (S.demo) {
          cpPending = cpPending.filter((x) => x.id !== r.id);
          renderCpCockpit();
          toast(decision === 'accept' ? 'درخواست در پیش‌نمایش تأیید شد' : 'درخواست در پیش‌نمایش رد شد');
          return;
        }
        if (decision === 'reject' && !confirm(`درخواست «${r.reward_title}» از ${r.username} رد شود؟ امتیاز به بیننده برمی‌گردد.`)) return;
        await requestApi(`/channel-points/redemptions/${encodeURIComponent(r.id)}/${decision}`, { method: 'POST' });
        toast(decision === 'accept' ? 'درخواست تأیید شد' : 'درخواست رد شد');
        await loadCpCockpit();
      };
      const accept = el('button', 'btn sm kick', 'تأیید');
      accept.type = 'button';
      accept.addEventListener('click', () => run(decide('accept')));
      const reject = el('button', 'btn sm danger', 'رد');
      reject.type = 'button';
      reject.addEventListener('click', () => run(decide('reject')));
      acts.append(accept, reject);
      row.append(info, acts);
      body.append(row);
    });
    if (cpPending.length > 3) {
      body.append(el('small', 'muted', `و ${toFa(cpPending.length - 3)} درخواست دیگر در صف — از داشبورد مدیریت کنید.`));
    }
  }

  async function loadCpCockpit() {
    ensureCpSheet();
    if (S.demo) {
      if (!cpPending.length && !loadCpCockpit.demoSeeded) {
        loadCpCockpit.demoSeeded = true;
        cpPending = [
          { id: 'demo-redemption-1', reward_title: 'انتخاب آهنگ بعدی (نمایشی)', username: 'DemoViewer', input: 'آهنگ نمونه‌ی نمایشی', status: 'pending', redeemed_at: Date.now() - 4 * 60e3 },
          { id: 'demo-redemption-2', reward_title: 'هایدریت (نمایشی)', username: 'SampleFan', input: '', status: 'pending', redeemed_at: Date.now() - 12 * 60e3 },
        ];
      }
      cpScopeOk = true;
      renderCpCockpit();
      return;
    }
    try {
      const d = await requestApi('/channel-points');
      cpPending = d.pending || [];
      cpScopeOk = d.scope_ok !== false;
    } catch {
      // Quick view must never break the cockpit; keep the last state.
    }
    renderCpCockpit();
    if (!cpPollTimer) cpPollTimer = setInterval(() => { if (!document.hidden) loadCpCockpit(); }, 30000);
  }

  async function loadApproval() {
    const d = await requestApi('/chat?filter=mod');
    const box = $('#approvalList');
    box.replaceChildren();
    if (!d.items.length) {
      box.append(emptyState({ icon: 'shield', title: 'صف تأیید خالی است', note: 'پیام‌های علامت‌خورده برای بررسی دستی اینجا نمایش داده می‌شوند.' }));
      return;
    }
    d.items.slice().reverse().forEach((m) => {
      const row = el('div', 'lrow');
      const acts = el('div', 'row');
      acts.append(
        actionBtn('تأیید', () => requestApi(`/chat/${encodeURIComponent(m.id)}/approve`, { method: 'POST' }).then(loadApproval)),
        actionBtn('حذف از سرویس پخش', () => {
          if (!confirm(`پیام «${m.username}» از چت کانال حذف شود؟`)) return;
          return requestApi(`/chat/${encodeURIComponent(m.id)}/delete`, { method: 'POST' }).then(loadApproval);
        }),
      );
      acts.lastElementChild.dataset.feature = 'moderation-delete';
      row.append(el('span', '', `${m.username}: ${m.content}${m.flag_reason ? ` · دلیل: ${m.flag_reason}` : ''}`), acts);
      box.append(row);
    });
    guardSoon(box);
  }

  // ---------- cockpit data ----------

  function renderBanners(d) {
    const modBar = $('#modModeBanner');
    if (modBar) {
      const isMod = d.role === 'moderator';
      modBar.hidden = !isMod;
      if (isMod) {
        const slugEl = $('#cockpitModTargetSlug');
        if (slugEl) slugEl.textContent = d.channel?.slug || '';
        const exitBtn = $('#cockpitExitModBtn');
        if (exitBtn) {
          exitBtn.hidden = !d.own_channel;
          exitBtn.onclick = async () => {
            try {
              await requestApi('/moderator/switch', { method: 'POST', body: { slug: d.own_channel.slug } });
              location.reload();
            } catch (e) { toast(e.message, true); }
          };
        }
      }
    }
    const warnBar = $('#modWarnBanner');
    if (warnBar) {
      // Bot not yet a moderator of this channel: one clear action.
      // If the bot account itself is still being set up by the owner,
      // stay calm — nothing for the streamer to fix.
      warnBar.hidden = !(d.bot_connected && d.bot_mod_status && d.bot_mod_status !== 'verified');
      const copyBtn = $('#modWarnCopy');
      if (copyBtn) {
        copyBtn.onclick = async () => {
          try { await navigator.clipboard.writeText('/mod PATOGHbot'); toast('دستور کپی شد'); }
          catch { toast('/mod PATOGHbot'); }
        };
      }
    }
  }

  function applyAll(d) {
    renderBanners(d);
    S.settings = d.settings || {};
    S.settingsError = d.settings_error || null;
    S.role = d.role || 'owner';
    S.samples = d.samples;
    S.conn = d.connection;
    S.connections = d.connections || null;
    S.donationsSource = d.donations_source || null;
    S.donors = new Set(d.donations.map((x) => String(x.donor || '').toLowerCase()));

    const errBox = $('#cockpitSettingsErr');
    if (errBox) {
      errBox.hidden = !S.settingsError;
      if (S.settingsError) {
        errBox.replaceChildren(el('span', 'grow', S.settingsError));
        const r = el('button', 'btn sm ghost', 'تلاش دوباره');
        r.type = 'button';
        r.addEventListener('click', () => run(refresh));
        errBox.append(r);
      }
    }

    renderChat(d.chat);
    renderPinned(d.pinned);
    renderStatus(d.status);
    renderGoal(d.goal);
    renderLastDonation(d.donations[0]);
    renderEvents(d.events);
    renderSongs(d.songs);
    renderSpark(d.samples);
    renderCockpitEngage(d.active_raffle, d.active_poll);
    applyStreamSafe();
    applyLayout();
    $('#muteBtn').hidden = false;
    $('#safeRow').hidden = false;
    countUp($('#myPoints'), d.self.points);
    if (d.counters.donations_total === null || d.counters.donations_total === undefined) {
      const hDon = $('#hDon');
      if (hDon) { hDon.textContent = '—'; delete hDon.dataset.v; }
    } else {
      countUp($('#hDon'), d.counters.donations_total);
    }
    // Public-fallback total is the latest slice only — label it as such.
    const hDonLabel = $('#hDon')?.parentElement?.querySelector('small');
    if (hDonLabel) hDonLabel.textContent = d.donations_source === 'public' ? 'دونیت (آخرین‌ها)' : 'دونیت';
    if ($('#hDon')) $('#hDon').title = d.donations_source === 'public'
      ? 'از صفحه عمومی دونوفا — فقط آخرین دونیت‌ها؛ برای آمار کامل کلید دونوفا رو ثبت کن' : '';
    countUp($('#kFollows'), d.counters.follows);
    countUp($('#hFollows'), d.counters.follows);
    countUp($('#kSubs'), d.counters.subs);
    $('#muteBtn').textContent = S.settings.muted ? 'حرف زدن ربات' : 'سکوت ربات';
    $('#muteState').textContent = S.settings.muted ? 'ربات ساکت است' : 'ربات حرف می‌زند';
    $('#counter').textContent = `${toFa(d.quota.used)}/${toFa(d.quota.limit)}`;

    const ts = d.fetched_at || Date.now();
    updateFreshness('chat', ts);
    updateFreshness('pulse', ts);
    updateFreshness('don', d.connections?.donofa?.last_sync_at || ts);
    renderConnection();
  }

  // ---------- customizable layout + stream-safe ----------

  const PANELS = { goal: '#sheetGoal', category: '#sheetCat', status: '#sheetStatus', control: '#sheetControl' };

  function currentLayout() {
    const l = S.settings?.cockpit_layout || {};
    return { hidden: Array.isArray(l.hidden) ? l.hidden : [], chat_wide: l.chat_wide === true };
  }

  function applyLayout() {
    const l = currentLayout();
    Object.entries(PANELS).forEach(([id, sel]) => {
      const node = $(sel);
      if (node) node.hidden = l.hidden.includes(id);
    });
    document.body.classList.toggle('chat-wide', !!l.chat_wide);
    $$('#layoutMenu [data-panel]').forEach((c) => { c.checked = !l.hidden.includes(c.dataset.panel); });
    $('#chatWide').checked = !!l.chat_wide;
  }


  function saveLayout(layout) {
    if (S.settingsError) {
      toast('تنظیمات بارگذاری نشده؛ اول صفحه را تازه‌سازی کنید', true);
      return;
    }
    run(() => requestApi('/settings', { method: 'PUT', body: { cockpit_layout: layout } }));
  }

  function readLayoutFromMenu() {
    const hidden = $$('#layoutMenu [data-panel]').filter((c) => !c.checked).map((c) => c.dataset.panel);
    return { hidden, chat_wide: $('#chatWide').checked };
  }

  function applyStreamSafe() {
    const on = S.settings?.stream_safe === true;
    document.body.classList.toggle('stream-safe', on);
    const t = $('#safeToggle');
    if (t) t.checked = on;
  }

  async function refresh() {
    const d = await requestApi('/cockpit');
    setStage('ready');
    applyAll(d);
    guardSoon();
    loadCpCockpit();
  }

  function scheduleRefresh() {
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(() => run(refresh), 300);
  }

  // ---------- realtime ----------

  function onMessage(m) {
    const d = m.data;
    switch (m.type) {
      case 'chat': return append(d);
      case 'chat_update':
        if (d.deleted) {
          const item = S.allChat.find((x) => String(x.id) === String(d.id));
          if (item) item.deleted = true;
          updateModBadge();
          const n = $('#chatList').querySelector(`[data-id="${CSS.escape(String(d.id))}"]`);
          if (n) n.remove();
          if (S.pinned && String(S.pinned.id) === String(d.id)) renderPinned(null);
        } else if (d.flagged === false) {
          const item = S.allChat.find((x) => String(x.id) === String(d.id));
          if (item) { item.flagged = false; item.flag_reason = null; }
          updateModBadge();
          const node = $('#chatList').querySelector(`[data-id="${CSS.escape(String(d.id))}"]`);
          if (node) {
            node.classList.remove('flagged');
            node.querySelector('.moderation-reason')?.remove();
          }
          run(loadApproval);
        } else if (typeof d.pinned === 'boolean') {
          S.allChat.forEach((x) => { x.pinned = d.pinned && String(x.id) === String(d.id); });
          if (!d.pinned && S.pinned && String(S.pinned.id) === String(d.id)) {
            renderPinned(null);
          } else if (d.pinned) {
            const item = S.allChat.find((x) => String(x.id) === String(d.id));
            if (item) renderPinned(item);
          }
        }
        return;
      case 'pinned': return renderPinned(d);
      case 'status':
        renderStatus(d);
        updateFreshness('pulse', Date.now());
        return;
      case 'viewers':
        countUp($('#hViewers'), d.viewers);
        updateFreshness('pulse', Date.now());
        return;
      case 'donation':
        renderLastDonation(d);
        addEvent({ type: 'donation', username: d.donor, amount: d.amount, message: d.message, at: d.created_at || d.at, time_known: d.time_known });
        flashGoalCard();
        updateFreshness('don', Date.now());
        toast(`دونیت ${fmt(d.amount)} تومان از ${d.donor}`);
        return;
      case 'goal':
        renderGoal(d);
        updateFreshness('don', Date.now());
        return;
      case 'event':
        // Same feed rules as the server list: no ban/reward/KICKs rows.
        if (EVENT_LABEL[d.type]) addEvent(d);
        updateFreshness('pulse', Date.now());
        return;
      case 'counters': return scheduleRefresh();
      case 'settings':
        S.settings = d;
        S.settingsError = null;
        if ($('#cockpitSettingsErr')) $('#cockpitSettingsErr').hidden = true;
        $('#muteBtn').textContent = d.muted ? 'حرف زدن ربات' : 'سکوت ربات';
        $('#muteState').textContent = d.muted ? 'ربات ساکت است' : 'ربات حرف می‌زند';
        applyStreamSafe();
        applyLayout();
        return;
      case 'channel_points': return loadCpCockpit();
      case 'songs': return renderSongs(d);
      case 'raffle': return renderCockpitEngage(d, S.activePoll);
      case 'poll': return renderCockpitEngage(S.activeRaffle, d);
      default: break;
    }
  }

  function connect() {
    if (S.demo) {
      S.wsState = 'demo';
      renderConnection();
      return;
    }
    S.wsState = 'opening';
    renderConnection();
    ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
    ws.onopen = () => {
      retry = 0;
      S.wsState = 'open';
      renderConnection();
      run(refresh);
    };
    ws.onmessage = (e) => {
      let m;
      try { m = JSON.parse(e.data); } catch { return; }
      onMessage(m);
    };
    ws.onclose = () => {
      S.wsState = 'retry';
      renderConnection();
      ws = null;
      fetch('/api/me', { credentials: 'same-origin' }).then((r) => {
        if (r.status === 401) {
          showAuthPrompt();
          return;
        }
        setTimeout(connect, Math.min(30000, 1000 * 2 ** retry++));
      }).catch(() => {
        setTimeout(connect, Math.min(30000, 1000 * 2 ** retry++));
      });
    };
  }

  // ---------- modes, size, keyboard ----------

  function setMode(mode) {
    S.mode = mode === 'glance' ? 'glance' : 'mod';
    localStorage.setItem(KEYS.mode, S.mode);
    document.body.classList.toggle('glance', S.mode === 'glance');
    $$('[data-mode]').forEach((b) => b.classList.toggle('on', b.dataset.mode === S.mode));
    if (S.mode === 'glance') {
      $('#rail').classList.remove('open');
      $$('#bottomBar button').forEach((b) => b.classList.toggle('on', b.dataset.panel === 'chat'));
    }
  }

  function setSize(size) {
    S.size = SIZES[size] ? size : 'lg';
    localStorage.setItem(KEYS.size, S.size);
    $('#chatList').style.fontSize = SIZES[S.size];
    $$('#sizeSeg [data-size]').forEach((b) => b.classList.toggle('on', b.dataset.size === S.size));
  }

  function setTs(on) {
    S.ts = !!on;
    localStorage.setItem(KEYS.ts, S.ts ? '1' : '0');
    $('#tsBtn').setAttribute('aria-pressed', String(S.ts));
    run(loadChat);
  }

  // ---------- wiring ----------

  $('#demoChatBtn')?.addEventListener('click', simulateDemoMessage);
  $('#demoDonBtn')?.addEventListener('click', simulateDemoDonation);
  $('#cockpitDemoBtn')?.addEventListener('click', () => run(startDemoCockpit));
  $('#cockpitRetryBtn')?.addEventListener('click', () => run(bootCockpit));

  $('#chatList').addEventListener('scroll', () => {
    S.stick = nearBottom();
    if (S.stick) { S.unseen = 0; setPill(); }
  }, { passive: true });

  $('#newPill').addEventListener('click', () => {
    const list = $('#chatList');
    list.scrollTop = list.scrollHeight;
    S.stick = true;
    S.unseen = 0;
    setPill();
  });

  $('#filters').addEventListener('click', (e) => {
    const b = e.target.closest('[data-f]');
    if (!b) return;
    S.filter = b.dataset.f;
    $$('#filters [data-f]').forEach((x) => {
      const selected = x === b;
      x.classList.toggle('on', selected);
      x.setAttribute('aria-pressed', String(selected));
    });
    run(loadChat);
  });

  $('#chatSearch').addEventListener('input', (e) => {
    S.query = e.target.value.trim();
    clearTimeout(chatSearchTimer);
    chatSearchTimer = setTimeout(() => run(loadChat), 180);
  });

  $('#sizeSeg').addEventListener('click', (e) => {
    const b = e.target.closest('[data-size]');
    if (b) setSize(b.dataset.size);
  });

  $('#tsBtn').addEventListener('click', () => setTs(!S.ts));

  $('#layoutBtn').addEventListener('click', (e) => {
    e.stopPropagation();
    const menu = $('#layoutMenu');
    menu.hidden = !menu.hidden;
    $('#layoutBtn').setAttribute('aria-expanded', String(!menu.hidden));
  });
  document.addEventListener('click', (e) => {
    const menu = $('#layoutMenu');
    if (!menu.hidden && !e.target.closest('.layout-wrap')) {
      menu.hidden = true;
      $('#layoutBtn').setAttribute('aria-expanded', 'false');
    }
  });
  $$('#layoutMenu [data-panel], #chatWide').forEach((c) => c.addEventListener('change', () => {
    const layout = readLayoutFromMenu();
    if (S.settings) S.settings.cockpit_layout = layout;
    applyLayout();
    saveLayout(layout);
  }));
  $('#safeToggle').addEventListener('change', (e) => {
    if (S.settingsError) {
      e.target.checked = S.settings?.stream_safe === true;
      toast('تنظیمات بارگذاری نشده؛ اول صفحه را تازه‌سازی کنید', true);
      return;
    }
    const on = e.target.checked;
    if (S.settings) S.settings.stream_safe = on;
    applyStreamSafe();
    run(() => requestApi('/settings', { method: 'PUT', body: { stream_safe: on } }));
  });
  $('#layoutReset').addEventListener('click', () => {
    const layout = { hidden: [], chat_wide: false };
    if (S.settings) S.settings.cockpit_layout = layout;
    applyLayout();
    saveLayout(layout);
  });

  $('#chatForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const input = $('#chatText');
    const text = input.value.trim();
    if (!text) return;
    run(async () => {
      const body = { text };
      if (S.reply?.id) body.reply_to_message_id = S.reply.id;
      await requestApi('/chat/say', { method: 'POST', body });
      input.value = '';
      clearReply();
      await refresh();
    });
  });

  $('#replyCancel').addEventListener('click', () => clearReply());

  $('#modCancel').addEventListener('click', () => $('#modDialog').close());
  $('#modForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const current = S.moderation;
    if (!current) return;
    run(async () => {
      const body = { user_id: current.targetId };
      if (current.action === 'timeout') body.duration = Number($('#modDuration').value);
      const reason = $('#modReason').value.trim();
      if (reason && current.action !== 'unban') body.reason = reason;
      await requestApi('/moderation/bans', { method: current.action === 'unban' ? 'DELETE' : 'POST', body });
      $('#modDialog').close();
      S.moderation = null;
      toast(current.action === 'timeout' ? 'تایم‌اوت ثبت شد' : current.action === 'ban' ? 'بن دائمی ثبت شد' : 'محدودیت برداشته شد');
    });
  });

  $('#quick').addEventListener('click', (e) => {
    const b = e.target.closest('.chip');
    if (!b) return;
    $('#chatText').value = b.textContent;
    $('#chatText').focus();
  });

  $('#unpinBtn').addEventListener('click', () => run(async () => {
    if (!S.pinned) return;
    const id = S.pinned.id;
    const res = await requestApi(`/chat/${encodeURIComponent(id)}/pin`, { method: 'POST' });
    if (res && typeof res.pinned === 'boolean') {
      S.allChat.forEach((x) => { x.pinned = res.pinned && String(x.id) === String(id); });
      renderPinned(res.pinned ? (res.message || S.pinned) : null);
    }
  }));

  $('#muteBtn').addEventListener('click', () => run(async () => {
    if (S.settingsError) {
      toast('تنظیمات بارگذاری نشده؛ اول صفحه را تازه‌سازی کنید', true);
      return;
    }
    const d = await requestApi('/bot/mute', { method: 'POST', body: { muted: !S.settings.muted } });
    S.settings.muted = d.muted;
    $('#muteBtn').textContent = d.muted ? 'حرف زدن ربات' : 'سکوت ربات';
    $('#muteState').textContent = d.muted ? 'ربات ساکت است' : 'ربات حرف می‌زند';
  }));

  $('#titleIn').addEventListener('input', updateTitleCount);

  $('#titleForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const input = $('#titleIn');
    const title = input.value.trim();
    if (!title) return;
    run(async () => {
      const result = await requestApi('/stream/title', { method: 'POST', body: { title } });
      input.value = result.title || title;
      $('#sTitle').textContent = input.value;
      toast('عنوان تغییر کرد');
    });
  });

  $('#catSearch').addEventListener('input', (e) => {
    clearTimeout(catTimer);
    catTimer = setTimeout(() => {
      const q = e.target.value.trim();
      if (q.length < 3) { renderCatTab(S.catTab); return; }
      run(async () => {
        const d = await requestApi(`/categories/search?q=${encodeURIComponent(q)}`);
        showCats(d.items, 'نتیجه‌ای نیست');
      });
    }, 250);
  });

  $('#catTabs')?.addEventListener('click', (e) => {
    const b = e.target.closest('[data-ctab]');
    if (!b) return;
    $('#catSearch').value = '';
    renderCatTab(b.dataset.ctab);
  });

  $('#syncDonofaCockpit')?.addEventListener('click', () => run(async () => {
    const res = await requestApi('/donofa/sync', { method: 'POST' });
    if (res.goal) renderGoal(res.goal);
    updateFreshness('don', Date.now());
    toast('اطلاعات دونوفا همگام‌سازی شد');
  }));

  $('#catYes').addEventListener('click', () => run(applyCategory));
  $('#catNo').addEventListener('click', () => {
    $('#catConfirm').hidden = true;
    S.pending = null;
  });

  $('#emoteBtn')?.addEventListener('click', (e) => {
    e.stopPropagation();
    const pop = $('#emotePop');
    if (!pop) return;
    pop.hidden = !pop.hidden;
    $('#emoteBtn').setAttribute('aria-expanded', String(!pop.hidden));
    if (!pop.hidden) $('#emoteSearch')?.focus();
  });

  $('#emoteSearch')?.addEventListener('input', () => renderEmotePop());

  document.addEventListener('click', (e) => {
    const pop = $('#emotePop');
    if (pop && !pop.hidden && !e.target.closest('.chatinput-wrap')) {
      pop.hidden = true;
      $('#emoteBtn')?.setAttribute('aria-expanded', 'false');
    }
    if (!e.target.closest('.chatinput-wrap')) hideEmoteSuggest();
  });

  $('#chatText')?.addEventListener('input', (e) => {
    const input = e.target;
    const pos = typeof input.selectionStart === 'number' ? input.selectionStart : input.value.length;
    const match = /:([a-zA-Z0-9_]{1,20})$/.exec(input.value.slice(0, pos));
    if (!match) {
      hideEmoteSuggest();
      return;
    }
    const q = match[1].toLowerCase();
    S.suggestList = (S.emotes || [])
      .filter((em) => em.name.toLowerCase().includes(q))
      .slice(0, 8);
    S.suggestIdx = 0;
    renderEmoteSuggest();
  });

  $('#chatText')?.addEventListener('keydown', (e) => {
    if (!S.suggestList.length) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      e.preventDefault();
      S.suggestIdx = (S.suggestIdx + 1) % S.suggestList.length;
      renderEmoteSuggest();
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault();
      S.suggestIdx = (S.suggestIdx - 1 + S.suggestList.length) % S.suggestList.length;
      renderEmoteSuggest();
    } else if (e.key === 'Tab' || e.key === 'Enter') {
      e.preventDefault();
      insertEmoteToken(S.suggestList[S.suggestIdx], true);
    } else if (e.key === 'Escape') {
      hideEmoteSuggest();
    }
  });

  $('#cRaffleForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    run(async () => {
      const title = $('#cRaffleTitle').value.trim();
      const keyword = $('#cRaffleKw').value.trim() || 'شرکت';
      const res = await requestApi('/raffles', { method: 'POST', body: { title, keyword } });
      $('#cRaffleTitle').value = '';
      renderCockpitEngage(res.item || S.activeRaffle, S.activePoll);
      toast('قرعه‌کشی در چت شروع شد');
    });
  });

  $('#cPollForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    run(async () => {
      const question = $('#cPollQ').value.trim();
      const options = $('#cPollOpts').value.split(/[,،\n]/).map((s) => s.trim()).filter(Boolean);
      const res = await requestApi('/polls', { method: 'POST', body: { question, options } });
      $('#cPollQ').value = '';
      $('#cPollOpts').value = '';
      renderCockpitEngage(S.activeRaffle, res.item || S.activePoll);
      toast('نظرسنجی در چت شروع شد');
    });
  });

  $('#timerForm').addEventListener('submit', (e) => {
    e.preventDefault();
    run(async () => {
      const body = {
        name: $('#timerName').value.trim(),
        message: $('#timerMessage').value.trim(),
        interval_sec: Number($('#timerMinutes').value) * 60,
      };
      if (editingTimer) {
        await requestApi(`/timers/${editingTimer}`, { method: 'PATCH', body });
        editingTimer = null;
        $('#timerForm button[type="submit"]').textContent = 'افزودن تایمر';
        toast('تایمر ویرایش شد');
      } else {
        await requestApi('/timers', { method: 'POST', body });
        toast('تایمر ذخیره شد');
      }
      e.target.reset();
      $('#timerMinutes').value = '15';
      await loadTimers();
    });
  });

  $('#cmdForm').addEventListener('submit', (e) => {
    e.preventDefault();
    run(async () => {
      await requestApi('/commands', {
        method: 'POST',
        body: { name: $('#cmdName').value.trim(), response: $('#cmdResponse').value.trim() },
      });
      e.target.reset();
      toast('دستور ذخیره شد');
      await loadCommands();
    });
  });

  $('#cmdSearch').addEventListener('input', () => {
    clearTimeout(commandTimer);
    commandTimer = setTimeout(() => run(loadCommands), 260);
  });

  $('#songForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const input = $('#songIn');
    const title = input.value.trim();
    if (!title) return;
    run(async () => {
      const r = await requestApi('/songs', { method: 'POST', body: { query: title } });
      if (r.view) renderSongs(r.view);
      input.value = '';
    });
  });

  $('#drawerTabs').addEventListener('click', (e) => {
    const b = e.target.closest('[data-d]');
    if (!b) return;
    $$('#drawerTabs .tabbtn').forEach((x) => x.classList.toggle('on', x === b));
    $$('.drawer').forEach((d) => d.classList.toggle('open', d.id === b.dataset.d));
    if (b.dataset.d === 'dTimers') run(loadTimers);
    else if (b.dataset.d === 'dCmds') run(loadCommands);
    else if (b.dataset.d === 'dQueue') run(loadApproval);
    else if (b.dataset.d === 'dSongs' || b.dataset.d === 'dEngage') run(refresh);
  });

  $$('[data-mode]').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.mode)));

  $('#bottomBar').addEventListener('click', (e) => {
    const b = e.target.closest('[data-panel]');
    if (!b) return;
    const panel = b.dataset.panel;
    $$('#bottomBar button').forEach((x) => x.classList.toggle('on', x === b));
    const rail = $('#rail');
    rail.classList.toggle('open', panel === 'rail' || (panel === 'drawer' && S.mode === 'mod'));
    if (panel === 'drawer' && S.mode === 'mod') {
      rail.classList.add('open');
      $('#drawerTabs .tabbtn').click();
    }
    if (panel === 'chat') rail.classList.remove('open');
  });

  addEventListener('keydown', (e) => {
    if (e.target.matches('input, textarea')) return;
    if (e.key === 'g' || e.key === 'G') setMode('glance');
    else if (e.key === 'm' || e.key === 'M') setMode('mod');
    else if (e.key === 'Escape') {
      $('#rail').classList.remove('open');
      $('#catConfirm').hidden = true;
      if ($('#emotePop')) $('#emotePop').hidden = true;
      hideEmoteSuggest();
    }
  });

  // ---------- boot ----------

  async function startDemoCockpit() {
    enterDemoMode();
    await refresh();
    await Promise.all([loadDefaults(), loadTimers(), loadCommands(), loadEmotes()]);
    connect();
  }

  async function bootCockpit() {
    if (new URLSearchParams(location.search).get('demo') === '1') {
      await startDemoCockpit();
      return;
    }
    setStage('loading');
    try {
      await refresh();
      await Promise.all([loadDefaults(), loadTimers(), loadCommands(), loadEmotes()]);
      connect();
    } catch (e) {
      if (e.status === 401) {
        showAuthPrompt();
      } else {
        showLoadError(e.message);
      }
    }
  }

  setMode(localStorage.getItem(KEYS.mode) || 'mod');
  setSize(S.size);
  $('#tsBtn').setAttribute('aria-pressed', String(S.ts));
  bootCockpit();
})();
