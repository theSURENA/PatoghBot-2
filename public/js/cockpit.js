(function () {
  const { $, $$, el, api, toast, fmt, toFa, clock, colorFor, countUp, ring, guardSoon } = PB;

  const MAX_ROWS = 400;
  const BADGES = { moderator: ['mod', 'مادریشن'], vip: ['vip', 'VIP'], subscriber: ['sub', 'ساب'], og: ['og', 'OG'], founder: ['og', 'بنیان‌گذار'], bot: ['bot', 'ربات'], broadcaster: ['broadcaster', 'استریمر'] };
  const IMPORTANT = ['moderator', 'vip', 'subscriber', 'og', 'founder'];
  const SIZES = { sm: '13.5px', md: '15px', lg: '17px', xl: '19px' };
  const KEYS = { size: 'pb_chat_size', ts: 'pb_chat_ts', mode: 'pb_mode' };

  const S = {
    mode: 'mod',
    filter: 'all',
    query: '',
    size: localStorage.getItem(KEYS.size) || 'md',
    ts: localStorage.getItem(KEYS.ts) !== '0',
    settings: {},
    donors: new Set(),
    pinned: null,
    reply: null,
    samples: [],
    startedAt: 0,
    stick: true,
    unseen: 0,
    cat: null,
    wsState: 'opening',
    conn: null,
    demo: false,
    allChat: [],
  };

  let ws = null;
  let retry = 0;
  let refreshTimer = 0;
  let catTimer = 0;
  let commandTimer = 0;
  let chatSearchTimer = 0;
  let demoAutoTimer = 0;

  // ---------- interactive preview state (when not signed in yet) ----------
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
        { id: 15, name: 'Just Chatting', viewers: 48200, thumbnail: '' },
        { id: 3, name: 'Grand Theft Auto V', viewers: 31400, thumbnail: '' },
        { id: 18, name: 'VALORANT', viewers: 27900, thumbnail: '' },
        { id: 29, name: 'Counter-Strike 2', viewers: 24100, thumbnail: '' },
      ],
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

  async function requestApi(path, opts = {}) {
    if (!S.demo) {
      try {
        return await api(path, opts);
      } catch (e) {
        if (e.status !== 401) throw e;
        enterDemoMode();
      }
    }
    return handleDemoApi(path, opts);
  }

  function handleDemoApi(path, opts = {}) {
    const method = (opts.method || 'GET').toUpperCase();
    const body = opts.body || {};

    if (path === '/cockpit') {
      const pinned = DEMO.chat.find((m) => m.pinned && !m.deleted) || null;
      return {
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
        role: 'owner',
        songs: DEMO.songs.filter((s) => s.status === 'queued' || s.status === 'playing'),
        connection: { status: 'ok' },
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
      return { ok: true, id };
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
      return { recent: DEMO.categories.slice(0, 2), popular: DEMO.categories };
    }

    if (path.startsWith('/categories/search')) {
      const q = new URLSearchParams(path.split('?')[1] || '').get('q') || '';
      return {
        items: DEMO.categories.filter((c) => c.name.toLowerCase().includes(q.toLowerCase())),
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
      renderSongs(DEMO.songs.filter((x) => x.status === 'queued' || s.status === 'playing'));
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
    // Try hydrating real public Kick categories for gorgeous artwork cards in preview mode.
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

    if (!demoAutoTimer) {
      demoAutoTimer = setInterval(() => {
        if (!document.hidden && S.demo) simulateDemoMessage();
      }, 9500);
    }
  }

  const run = (fn) => Promise.resolve().then(fn).catch((e) => {
    if (e.status === 401 && !S.demo) {
      enterDemoMode();
      return run(fn);
    }
    toast(e.message, true);
  });

  // ---------- chat rendering (textContent only: nothing from chat is ever parsed as HTML) ----------

  const badgeType = (badge) => String(typeof badge === 'string' ? badge : badge?.type || '').toLowerCase();
  const isBot = (badges) => (badges || []).some((b) => badgeType(b) === 'bot');
  const isImportant = (m) => !!m.flagged || (m.badges || []).some((b) => IMPORTANT.includes(badgeType(b)));

  function appendEmotes(node, text) {
    const segs = (window.PB.emoteSegments || ((t) => [{ text: t }]))(text);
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

  function badgeNodes(list) {
    return (list || []).map((b) => {
      const type = badgeType(b);
      const known = BADGES[type];
      const text = known ? known[1] : (typeof b === 'object' && b ? b.text : '');
      if (!text) return null;
      const count = typeof b === 'object' && b ? Number(b.count) : 0;
      return el('span', `badge ${known ? known[0] : ''}`, text + (count > 1 ? ` ${toFa(count)}` : ''));
    }).filter(Boolean);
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
      bot: isBot(m.badges),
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
    const cls = ['cmsg'];
    if (m.flagged) cls.push('flagged');
    if (isBot(m.badges)) cls.push('bot');
    if (m.is_command) cls.push('cmd');
    const node = el('article', cls.join(' '));
    node.dataset.id = m.id;

    const meta = el('div', 'meta');
    meta.append(...badgeNodes(m.badges));
    const who = el('b', 'who', m.username);
    who.dir = 'auto';
    who.style.color = m.color || colorFor(m.username);
    meta.append(who);
    if (m.flagged && m.flag_reason) meta.append(el('span', 'badge moderation-reason', `بررسی: ${m.flag_reason}`));
    if (S.ts) meta.append(el('span', 'mtime num', clock(m.created_at)));

    let rep = null;
    if (m.reply_to_username) {
      rep = el('div', 'reply-to');
      rep.dir = 'auto';
      rep.append(el('b', '', `در پاسخ به ${m.reply_to_username}: `), el('span', '', m.reply_to_content || ''));
    }

    const text = el('div', 'text');
    text.dir = 'auto';
    if (m.is_command) text.append(el('span', 'cmd', m.content));
    else appendEmotes(text, m.content);

    const acts = el('div', 'acts');
    if (!isBot(m.badges)) acts.append(actionBtn('پاسخ', () => startReply(m), 'chip'));
    const pinButton = actionBtn(m.pinned ? 'برداشتن پین' : 'پین', () => requestApi(`/chat/${encodeURIComponent(m.id)}/pin`, { method: 'POST' }));
    pinButton.dataset.pinAction = '';
    acts.append(
      pinButton,
      actionBtn('حذف از Kick', () => requestApi(`/chat/${encodeURIComponent(m.id)}/delete`, { method: 'POST' }), 'chip'),
    );
    acts.lastElementChild.dataset.feature = 'moderation-delete';
    const senderId = Number(m.sender_id);
    if (!isBot(m.badges) && Number.isSafeInteger(senderId) && senderId > 0) {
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
    if (!passes(m)) return;
    const list = $('#chatList');
    const stick = S.stick || nearBottom();
    list.querySelector('.empty')?.remove();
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
    if (!visible.length) list.append(el('p', 'empty chat-empty', 'پیامی با این فیلتر پیدا نشد'));
    guardSoon(list);
    list.scrollTop = list.scrollHeight;
    S.unseen = 0;
    S.stick = true;
    setPill();
  }

  async function loadChat() {
    const state = $('#chatState');
    state.className = 'status';
    state.lastElementChild.textContent = 'در حال بارگذاری…';
    const d = await requestApi('/chat?filter=all');
    renderChat(d.items);
    state.className = 'status ok';
    state.lastElementChild.textContent = `${toFa(d.items.filter(passes).length)} پیام`;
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
      $('#pinText').textContent = m.content;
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
    const p = (n) => String(n).padStart(2, '0');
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

  function renderStatus(st) {
    $('#sTitle').textContent = st.title || 'بدون عنوان';
    if (document.activeElement !== $('#titleIn')) $('#titleIn').value = st.title || '';
    const img = $('#catImg');
    img.hidden = !st.category_thumb;
    if (st.category_thumb && img.getAttribute('src') !== st.category_thumb) img.src = st.category_thumb;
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

  function renderGoal(g) {
    const target = Number(g.target) || 0;
    const cur = Number(g.current) || 0;
    const pct = target > 0 ? Math.min(100, Math.round((cur / target) * 100)) : 0;
    countUp($('#goalAmt'), cur);
    countUp($('#goalTarget'), target);
    $('#goalPct').textContent = target > 0 ? `${toFa(pct)}٪` : '—';
    ring($('#ringBar'), pct);
    if ($('#goalTitleTag')) $('#goalTitleTag').textContent = g.title || 'دونوفا';
    $('#goalNote').textContent = g.source === 'donofa' ? 'از Donofa' : 'پس از اتصال Donofa نمایش داده می‌شود';
  }

  function renderLastDonation(d) {
    const node = $('#lastDon');
    node.replaceChildren();
    if (!d) { node.textContent = 'هنوز دونیتی نیست'; return; }
    node.append(el('b', '', d.donor), el('span', 'num', ` ${fmt(d.amount)} تومان`));
    if (d.message) node.append(el('span', 'muted', ` — ${d.message}`));
  }

  const EVENT_LABEL = { follow: 'فالو', sub: 'ساب', renew: 'تمدید', gift: 'ساب هدیه', reward: 'ریدیم', ban: 'بن', kicks: 'KICKs', donation: 'دونیت' };
  const eventText = (e) => `${EVENT_LABEL[e.type] || e.type}: ${e.username}${e.type === 'donation' ? ` · ${fmt(e.amount)} تومان` : (e.amount > 1 ? ` ×${toFa(e.amount)}` : '')}`;
  const eventCls = (e) => (e.type === 'donation' ? 'ev ev-don' : (e.type === 'sub' || e.type === 'gift' ? 'ev ev-sub' : (e.type === 'ban' ? 'ev ev-ban' : 'ev')));

  function renderEvents(list) {
    $('#events').replaceChildren(...list.slice(0, 10).map((e) => el('div', eventCls(e), eventText(e))));
  }

  function addEvent(e) {
    const box = $('#events');
    box.prepend(el('div', eventCls(e), eventText(e)));
    while (box.childElementCount > 10) box.lastElementChild.remove();
  }

  function renderConnection() {
    const node = $('#conn');
    const hb = S.conn?.status;
    let state = 'down';
    let text = 'قطع';
    if (S.demo) {
      state = 'ok';
      text = 'پیش‌نمایش';
    } else if (typeof WebSocket !== 'undefined' && ws && ws.readyState === 1) {
      if (hb === 'error') { state = 'down'; text = 'وب‌هوک قطع'; }
      else if (hb === 'repaired') { state = 'retry'; text = 'در حال اتصال دوباره'; }
      else { state = 'ok'; text = 'وصل'; }
    } else if (S.wsState === 'opening' || S.wsState === 'retry') {
      state = 'retry';
      text = 'در حال اتصال دوباره';
    }
    node.className = `conn ${state}`;
    node.lastElementChild.textContent = text;
  }

  // ---------- category picker ----------

  function markCurrent() {
    $$('#catGrid .catcard').forEach((c) => {
      c.classList.toggle('current', S.cat && Number(c.dataset.id) === Number(S.cat.id));
      c.setAttribute('aria-pressed', String(!!S.cat && Number(c.dataset.id) === Number(S.cat.id)));
    });
  }

  function catCard(c) {
    const b = el('button', 'catcard');
    b.type = 'button';
    b.dataset.id = String(c.id);
    const holder = el('div', 'imgph');
    if (c.thumbnail) {
      const img = el('img');
      img.alt = '';
      img.loading = 'lazy';
      img.width = 116;
      img.height = 155;
      img.addEventListener('load', () => holder.replaceWith(img));
      img.addEventListener('error', () => { img.remove(); });
      img.src = c.thumbnail;
    }
    b.append(holder, el('b', '', c.name));
    if (typeof c.viewers === 'number' && c.viewers > 0) b.append(el('small', 'num', fmt(c.viewers)));
    b.addEventListener('click', () => askCategory(c));
    return b;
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
    const img = $('#catImg');
    if (c.thumbnail) { img.src = c.thumbnail; img.hidden = false; }
    S.cat = c;
    markCurrent();
    toast(`کتگوری به «${c.name}» تغییر کرد`);
    S.pending = null;
    refresh();
  }

  async function loadDefaults() {
    const d = await requestApi('/categories/defaults');
    const seen = new Set();
    const presets = [];
    for (const c of [...d.recent, ...d.popular]) {
      if (seen.has(c.id)) continue;
      seen.add(c.id);
      presets.push(c);
    }
    $('#catPresets').replaceChildren(...presets.slice(0, 6).map((c) => {
      const b = el('button', 'chip', c.name);
      b.type = 'button';
      b.addEventListener('click', () => askCategory(c));
      return b;
    }));
    showCats(presets, 'فهرست کتگوری‌ها فعلاً در دسترس نیست.');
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
    if (!d.items.length) { box.append(el('p', 'empty', 'هنوز تایمری نیست')); return; }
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
        actionBtn('حذف', () => requestApi(`/timers/${t.id}`, { method: 'DELETE' }).then(loadTimers)),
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
    if (!d.items.length) { box.append(el('p', 'empty', q ? 'دستوری پیدا نشد' : 'هنوز دستوری نیست')); return; }
    d.items.forEach((c) => {
      const row = el('div', 'lrow');
      const info = el('div', '');
      info.append(el('b', 'ltr', `${S.settings.prefix || '!'}${c.name}`), el('div', 'muted', c.response));
      const acts = el('div', 'row');
      acts.append(
        rowToggle(c.enabled, (on) => requestApi(`/commands/${c.id}`, { method: 'PATCH', body: { enabled: on } })),
        actionBtn('حذف', () => requestApi(`/commands/${c.id}`, { method: 'DELETE' }).then(loadCommands)),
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

  function renderSongs(list) {
    const box = $('#songList');
    box.replaceChildren();
    if (!list.length) { box.append(el('p', 'empty', 'صف خالی است')); return; }
    list.forEach((s) => {
      const row = el('div', 'lrow');
      const acts = el('div', 'row');
      const set = (status) => () => requestApi(`/songs/${s.id}/status`, { method: 'POST', body: { status } });
      acts.append(actionBtn('پخش', set('playing')), actionBtn('تمام', set('done')), actionBtn('رد', set('skipped')));
      row.append(el('span', '', `${s.title}${s.status === 'playing' ? ' (در حال پخش)' : ''}`), acts);
      box.append(row);
    });
  }

  async function loadApproval() {
    const d = await requestApi('/chat?filter=mod');
    const box = $('#approvalList');
    box.replaceChildren();
    if (!d.items.length) { box.append(el('p', 'empty', 'صف تأیید خالی است')); return; }
    d.items.slice().reverse().forEach((m) => {
      const row = el('div', 'lrow');
      const acts = el('div', 'row');
      acts.append(
        actionBtn('تأیید', () => requestApi(`/chat/${encodeURIComponent(m.id)}/approve`, { method: 'POST' }).then(loadApproval)),
        actionBtn('حذف از Kick', () => requestApi(`/chat/${encodeURIComponent(m.id)}/delete`, { method: 'POST' }).then(loadApproval)),
      );
      acts.lastElementChild.dataset.feature = 'moderation-delete';
      row.append(el('span', '', `${m.username}: ${m.content}${m.flag_reason ? ` · دلیل: ${m.flag_reason}` : ''}`), acts);
      box.append(row);
    });
    guardSoon(box);
  }

  // ---------- cockpit data ----------

  function applyAll(d) {
    S.donors = new Set(d.donations.map((x) => String(x.donor || '').toLowerCase()));
    renderChat(d.chat);
    renderPinned(d.pinned);
    renderStatus(d.status);
    renderGoal(d.goal);
    renderLastDonation(d.donations[0]);
    renderEvents(d.events);
    renderSongs(d.songs);
    renderSpark(d.samples);
    S.settings = d.settings;
    S.role = d.role || 'owner';
    applyStreamSafe();
    applyLayout();
    $('#muteBtn').hidden = S.role === 'moderator';
    $('#safeRow').hidden = S.role === 'moderator';
    S.samples = d.samples;
    S.conn = d.connection;
    countUp($('#myPoints'), d.self.points);
    countUp($('#hDon'), d.counters.donations_total);
    countUp($('#kFollows'), d.counters.follows);
    countUp($('#hFollows'), d.counters.follows);
    countUp($('#kSubs'), d.counters.subs);
    $('#muteBtn').textContent = d.settings.muted ? 'حرف زدن ربات' : 'سکوت ربات';
    $('#muteState').textContent = d.settings.muted ? 'ربات ساکت است' : 'ربات حرف می‌زند';
    $('#counter').textContent = `${toFa(d.quota.used)}/${toFa(d.quota.limit)}`;
    renderConnection();
  }

  // ---------- customizable layout + stream-safe ----------

  const PANELS = { goal: '#sheetGoal', category: '#sheetCat', status: '#sheetStatus', control: '#sheetControl' };
  const LAYOUT_KEY = 'pb_layout';

  function currentLayout() {
    const l = S.settings?.cockpit_layout || {};
    return { hidden: Array.isArray(l.hidden) ? l.hidden : [], chat_wide: l.chat_wide === true };
  }

  function applyLayout() {
    const l = S.role === 'moderator' ? loadLocalLayout() : currentLayout();
    Object.entries(PANELS).forEach(([id, sel]) => {
      const node = $(sel);
      if (node) node.hidden = l.hidden.includes(id);
    });
    document.body.classList.toggle('chat-wide', !!l.chat_wide);
    $$('#layoutMenu [data-panel]').forEach((c) => { c.checked = !l.hidden.includes(c.dataset.panel); });
    $('#chatWide').checked = !!l.chat_wide;
  }

  function loadLocalLayout() {
    try {
      const l = JSON.parse(localStorage.getItem(LAYOUT_KEY) || '{}');
      return { hidden: Array.isArray(l.hidden) ? l.hidden : [], chat_wide: l.chat_wide === true };
    } catch { return { hidden: [], chat_wide: false }; }
  }

  function saveLayout(layout) {
    if (S.role === 'moderator') {
      localStorage.setItem(LAYOUT_KEY, JSON.stringify(layout));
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
    applyAll(d);
    guardSoon();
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
        }
        return;
      case 'pinned': return renderPinned(d);
      case 'status': return renderStatus(d);
      case 'viewers':
        countUp($('#hViewers'), d.viewers);
        return;
      case 'donation':
        renderLastDonation(d);
        toast(`دونیت ${fmt(d.amount)} تومان از ${d.donor}`);
        return;
      case 'goal': return renderGoal(d);
      case 'event': return addEvent(d);
      case 'counters': return scheduleRefresh();
      case 'settings':
        S.settings = d;
        $('#muteBtn').textContent = d.muted ? 'حرف زدن ربات' : 'سکوت ربات';
        $('#muteState').textContent = d.muted ? 'ربات ساکت است' : 'ربات حرف می‌زند';
        applyStreamSafe();
        applyLayout();
        return;
      case 'songs': return renderSongs(d);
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
        if (r.status === 401) enterDemoMode();
      }).catch(() => {});
      setTimeout(connect, Math.min(10000, 500 * 2 ** retry++));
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
    S.size = SIZES[size] ? size : 'md';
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
    await requestApi(`/chat/${encodeURIComponent(S.pinned.id)}/pin`, { method: 'POST' });
  }));

  $('#muteBtn').addEventListener('click', () => run(async () => {
    const d = await requestApi('/bot/mute', { method: 'POST', body: { muted: !S.settings.muted } });
    S.settings.muted = d.muted;
    $('#muteBtn').textContent = d.muted ? 'حرف زدن ربات' : 'سکوت ربات';
    $('#muteState').textContent = d.muted ? 'ربات ساکت است' : 'ربات حرف می‌زند';
  }));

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
      if (q.length < 3) { run(loadDefaults); return; }
      run(async () => {
        const d = await requestApi(`/categories/search?q=${encodeURIComponent(q)}`);
        showCats(d.items, 'نتیجه‌ای نیست');
      });
    }, 250);
  });

  $('#catYes').addEventListener('click', () => run(applyCategory));
  $('#catNo').addEventListener('click', () => {
    $('#catConfirm').hidden = true;
    S.pending = null;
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
      await requestApi('/songs', { method: 'POST', body: { title } });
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
    else if (b.dataset.d === 'dSongs') run(refresh);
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
    }
  });

  // ---------- boot ----------

  setMode(localStorage.getItem(KEYS.mode) || 'mod');
  setSize(S.size);
  $('#tsBtn').setAttribute('aria-pressed', String(S.ts));

  run(async () => {
    if (new URLSearchParams(location.search).get('demo') === '1') {
      enterDemoMode();
    }
    await refresh();
    await Promise.all([loadDefaults(), loadTimers(), loadCommands()]);
    connect();
  });
})();
