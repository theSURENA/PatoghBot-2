(function () {
  'use strict';

  const { $, $$, el, fmt, toFa, clock, dateTimeText, toast } = PB;
  const LOCK_MSG = 'این اتاق کنترل فقط از داخل تلگرام باز می‌شود';

  const tg = window.Telegram && window.Telegram.WebApp ? window.Telegram.WebApp : null;

  // Fullscreen (item 4): expand as EARLY as possible. A single expand() in
  // boot() can be ignored if the WebApp view isn't fully ready yet in some
  // Telegram clients, so we retry from several places (top level, boot(),
  // after loadCockpit(), and on every viewportChanged). All calls are
  // guarded — in a plain browser `tg` is null and nothing happens.
  function expandTelegram() {
    if (!tg) return;
    try {
      tg.ready?.();
      tg.expand?.();
      // Bot API 8.0+: true fullscreen. Harmless no-op on older clients.
      tg.requestFullscreen?.();
    } catch { /* older clients ignore this */ }
  }

  // Keep the layout sized to Telegram's stable viewport (keyboard-safe);
  // falls back to window.innerHeight in a browser.
  function syncTelegramViewport() {
    const h = (tg && typeof tg.viewportStableHeight === 'number' && tg.viewportStableHeight > 0)
      ? tg.viewportStableHeight
      : window.innerHeight;
    if (h > 0) document.documentElement.style.setProperty('--tg-vh', `${h}px`);
  }

  expandTelegram();
  syncTelegramViewport();
  let initData = '';
  let activeChannelId = null;
  let activeFilter = 'all';
  let activeTab = 'chat';
  let data = null;
  let ws = null;
  let wsTimer = 0;
  let replyTo = null;
  let sheetMsg = null;
  let emotes = [];
  let tgSuggestList = [];
  let tgSuggestIdx = 0;

  // Bare emote names ("KEKW" with no [emote:...] token) render from the
  // loaded emote list, exactly like the main cockpit (cockpit.js): the
  // map is rebuilt whenever the list object is replaced by loadEmotes().
  let emoteNameMapCache = { list: null, map: null };
  function emoteNameMap() {
    if (emoteNameMapCache.list !== emotes) {
      const build = window.PB.buildEmoteNameMap || (() => null);
      emoteNameMapCache = { list: emotes, map: build(emotes || []) };
    }
    return emoteNameMapCache.map;
  }

  const HEX_COLOR = /^#[0-9a-f]{6}$/i;

  function luminance(hex) {
    if (!HEX_COLOR.test(hex || '')) return 0;
    const r = parseInt(hex.slice(1, 3), 16) / 255;
    const g = parseInt(hex.slice(3, 5), 16) / 255;
    const b = parseInt(hex.slice(5, 7), 16) / 255;
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }

  function applyTelegramTheme() {
    if (!tg) return;
    const tp = tg.themeParams || {};
    const target = (document.body || document.documentElement).style;
    const set = (name, val) => {
      if (HEX_COLOR.test(String(val || ''))) target.setProperty(name, String(val));
    };
    set('--tg-bg', tp.bg_color);
    set('--tg-card', tp.secondary_bg_color || tp.section_bg_color || tp.header_bg_color);
    set('--tg-text', tp.text_color);
    set('--tg-muted', tp.hint_color);
    set('--tg-accent', tp.button_color);
    set('--tg-accent-ink', tp.button_text_color);

    const scheme = tg.colorScheme === 'light' || (HEX_COLOR.test(tp.bg_color || '') && luminance(tp.bg_color) > 0.55)
      ? 'light'
      : 'dark';
    document.documentElement.dataset.tgScheme = scheme;
    // Keep the Telegram chrome (header + background) in sync with the theme.
    try {
      if (HEX_COLOR.test(tp.bg_color || '')) tg.setBackgroundColor?.(tp.bg_color);
      if (HEX_COLOR.test(tp.header_bg_color || '')) tg.setHeaderColor?.(tp.header_bg_color);
    } catch { /* older clients ignore this */ }
  }

  function readInitData() {
    if (tg && typeof tg.initData === 'string' && tg.initData.trim()) return tg.initData.trim();
    try {
      const hash = String(location.hash || '').replace(/^#/, '');
      if (!hash) return '';
      const hp = new URLSearchParams(hash);
      return String(hp.get('tgWebAppData') || '').trim();
    } catch {
      return '';
    }
  }

  function showGate(title, desc) {
    if (ws) { try { ws.close(); } catch {} ws = null; }
    clearTimeout(wsTimer);
    $('#tgApp').hidden = true;
    $('#tgGate').hidden = false;
    $('#tgGateTitle').textContent = title;
    $('#tgGateDesc').textContent = desc;
  }

  function haptic(kind = 'light') {
    try {
      if (kind === 'success') tg?.HapticFeedback?.notificationOccurred?.('success');
      else tg?.HapticFeedback?.impactOccurred?.(kind);
    } catch { /* ignore */ }
  }

  function toBase64Url(str) {
    const bytes = new TextEncoder().encode(str);
    let bin = '';
    for (let i = 0; i < bytes.length; i += 1) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  async function tgApi(path, opts = {}) {
    const headers = { 'X-Telegram-Init-Data': initData };
    if (activeChannelId) headers['X-Channel-Id'] = String(activeChannelId);
    if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
    const res = await fetch(`/api/tg${path}`, {
      method: opts.method || 'GET',
      credentials: 'omit',
      headers,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(body.message || 'خطا در ارتباط با سرور');
      err.status = res.status;
      err.code = body.error;
      throw err;
    }
    return body;
  }

  function badgeText(type) {
    const map = {
      broadcaster: 'استریمر',
      moderator: 'ماد',
      vip: 'VIP',
      subscriber: 'ساب',
      sub_gifter: 'گیفت',
      founder: 'بنیان‌گذار',
      og: 'OG',
      verified: 'تأییدشده',
      top_chatter: 'تاپ چتر',
      bot: 'ربات',
    };
    return map[type] || '';
  }

  function renderRichText(target, content) {
    const segs = window.PB.emoteSegments
      ? window.PB.emoteSegments(content, emoteNameMap())
      : (() => {
          const text = String(content || '');
          const out = [];
          const re = /\[emote:(\d{1,20}):([^\[\]:\s]{1,100})\]/g;
          let last = 0;
          let m;
          while ((m = re.exec(text)) !== null) {
            if (m.index > last) out.push({ text: text.slice(last, m.index) });
            out.push({ emote: { id: m[1], name: m[2] } });
            last = m.index + m[0].length;
          }
          if (last < text.length) out.push({ text: text.slice(last) });
          return out;
        })();

    segs.forEach((s) => {
      if (s.emote) {
        const img = document.createElement('img');
        img.className = 'emote';
        img.src = window.PB.emoteUrl ? window.PB.emoteUrl(s.emote.id) : `https://files.kick.com/emotes/${s.emote.id}/fullsize`;
        img.alt = s.emote.name;
        img.loading = 'lazy';
        img.referrerPolicy = 'no-referrer';
        target.append(img);
      } else if (s.text) {
        target.append(document.createTextNode(s.text));
      }
    });
  }

  function renderChat(items) {
    const list = $('#tgChatList');
    const atBottom = list.scrollHeight - list.scrollTop - list.clientHeight < 60;
    list.replaceChildren();
    if (!items || !items.length) {
      list.append(el('p', 'empty', 'پیامی نیست — از پایین پیام بفرستید.'));
      return;
    }
    items.forEach((m) => {
      const row = el('div', `cmsg${m.flagged ? ' flagged' : ''}${m.is_command ? ' cmd' : ''}`);
      row.dataset.id = m.id;
      const meta = el('div', 'meta');
      if (m.guest_streamer) {
        // «استریمر مهمان» — visiting Persian Kick streamer (directory).
        const guest = el('span', 'badge guest', 'استریمر مهمان');
        if (m.guest_live) guest.append(el('span', 'guest-live-dot'));
        guest.title = `استریمر مهمان — kick.com/${String(m.guest_slug || m.username || '').toLowerCase()}`;
        meta.append(guest);
      }
      (m.badges || []).slice(0, 4).forEach((b) => {
        const lbl = badgeText(b.type);
        // CSS variants use short class names (mod/sub), like the cockpit.
        const cls = { moderator: 'mod', subscriber: 'sub' }[b.type] || b.type;
        if (lbl) meta.append(el('span', `badge ${cls}`, lbl));
      });
      const who = el('b', 'who', m.username);
      if (m.color && HEX_COLOR.test(m.color)) who.style.color = m.color;
      meta.append(who, el('span', 'mtime', clock(m.created_at || Date.now())));
      const body = el('div', 'text');
      body.dir = /[\u0600-\u06FF\uFB50-\uFDFF\uFE70-\uFEFF]/.test(String(m.content || '')) ? 'rtl' : 'ltr';
      renderRichText(body, m.content);
      row.append(meta);
      if (m.reply_to_username) {
        row.append(el('div', 'reply-to', `در پاسخ به ${m.reply_to_username}: ${m.reply_to_content || ''}`));
      }
      row.append(body);
      row.addEventListener('click', () => openMsgSheet(m));
      list.append(row);
    });
    if (atBottom) list.scrollTop = list.scrollHeight;
  }

  function renderPinned(pinned) {
    const bar = $('#tgPinned');
    if (!pinned) { bar.hidden = true; return; }
    bar.hidden = false;
    $('#tgPinWho').textContent = pinned.username;
    const pinText = $('#tgPinText');
    pinText.replaceChildren();
    renderRichText(pinText, pinned.content);
    $('#tgUnpinBtn').onclick = async () => {
      const res = await runAction(() => tgApi(`/chat/${encodeURIComponent(pinned.id)}/pin`, { method: 'POST' }));
      if (res && typeof res.pinned === 'boolean' && data) {
        data.pinned = res.pinned ? (res.message || pinned) : null;
        renderPinned(data.pinned);
      }
    };
  }

  function openMsgSheet(m) {
    sheetMsg = m;
    $('#tgSheetWho').textContent = m.username;
    $('#tgSheetPreview').textContent = m.content;
    $('#tgActApprove').hidden = !m.flagged;
    $('#tgSheetBackdrop').hidden = false;
    haptic('light');
  }

  function closeMsgSheet() {
    $('#tgSheetBackdrop').hidden = true;
    sheetMsg = null;
  }

  async function runAction(fn, successMsg = '') {
    try {
      const res = await fn();
      haptic('success');
      if (successMsg) toast(successMsg);
      return res;
    } catch (e) {
      toast(e.message || 'خطا', true);
      if (e.status === 401) showGate(LOCK_MSG, 'نشست تلگرام معتبر نیست.');
      return null;
    }
  }

  function renderStatusAndDonations() {
    const st = data.status || {};
    const c = data.counters || {};
    const isLive = Boolean(st.is_live);
    $('#tgLiveDot').classList.toggle('on', isLive);
    const stateBadge = $('#tgLiveStateBadge');
    stateBadge.className = `status ${isLive ? 'ok' : ''}`.trim();
    stateBadge.lastElementChild.textContent = isLive ? 'زنده' : 'خاموش';

    $('#tgViewersCount').textContent = `${fmt(st.viewers || 0)} بیننده`;
    $('#tgStreamTitle').textContent = st.title || 'بدون عنوان';
    $('#tgStreamCat').textContent = `کتگوری: ${st.category_name || '—'}`;
    $('#tgStatViewers').textContent = fmt(st.viewers || 0);
    $('#tgStatChat').textContent = fmt(c.chat_today || 0);
    $('#tgStatFollows').textContent = fmt(c.follows || 0);
    $('#tgStatSubs').textContent = fmt(c.subs || 0);

    const owner = true; // item G: linked moderators operate the Mini App too
    $('#tgDonofaCard').hidden = !owner;
    $('#tgModStatusNote').hidden = owner;
    if (owner) {
      const g = data.goal || { target: 0, current: 0 };
      const target = Number(g.target) || 0;
      const current = Number(g.current) || 0;
      const pct = target > 0 ? Math.min(100, Math.round((current / target) * 100)) : 0;
      $('#tgGoalTitle').textContent = g.title || 'هدف دونیت';
      const unconfigured = g.source === 'unconfigured' && !g.custom;
      $('#tgGoalNums').textContent = unconfigured ? 'کلید دونوفا ثبت نشده'
        : (target > 0 ? `${fmt(current)} از ${fmt(target)} تومان` : `${fmt(current)} تومان`);
      $('#tgGoalPct').textContent = unconfigured ? '—' : `${toFa(pct)}٪`;
      $('#tgGoalBar').style.width = `${pct}%`;
      const tgGoalNote = $('#tgGoalNote');
      if (tgGoalNote) {
        const bits = [];
        if (g.source === 'public') bits.push('از صفحه عمومی دونوفا — برای لیست کامل کلید دونوفا رو ثبت کن');
        if (g.fetched_at && PB.ago) bits.push(`گرفته‌شده ${PB.ago(g.fetched_at)}${g.stale ? ' · قدیمی' : ''}`);
        if (g.scope_mismatch) bits.push('جمع لیست ثبت‌شده با پیشرفت هدف فرق دارد');
        tgGoalNote.textContent = bits.join(' · ');
        tgGoalNote.hidden = !bits.length;
      }

      const dList = $('#tgDonationsList');
      dList.replaceChildren();
      const items = data.donations || [];
      if (data.donations_source === 'public') {
        dList.append(el('small', 'muted', 'از صفحه عمومی دونوفا — برای لیست کامل کلید دونوفا رو ثبت کن'));
      }
      if (!items.length) {
        dList.append(el('small', 'muted', data.donations_source === 'unconfigured'
          ? 'کلید دونوفا ثبت نشده'
          : 'هنوز دونیتی ثبت نشده است.'));
      }
      items.slice(0, 6).forEach((d) => {
        const r = el('div', 'lrow');
        const who = el('b', '', d.donor);
        if (d.message) who.append(el('small', 'muted', ` — ${d.message}`));
        who.append(el('small', 'muted', d.created_at && d.time_known !== 0 && PB.ago
          ? ` · ${PB.ago(d.created_at)} · ${dateTimeText(d.created_at)}` : ' · زمان نامشخص'));
        r.append(who, el('span', 'num', `${fmt(d.amount)} تومان`));
        dList.append(r);
      });
      // Latest real events (donation/sub/sub-gift/follow/renew/raid),
      // same server feed as dashboard/cockpit.
      const evList = $('#tgEventsList');
      if (evList) {
        evList.replaceChildren();
        const LABEL = { donation: 'دونیت', sub: 'ساب', gift: 'ساب هدیه', follow: 'فالو', renew: 'تمدید ساب', raid: 'رید' };
        (data.events || []).slice(0, 8).forEach((e) => {
          const at = e.at ?? e.created_at;
          const amount = e.type === 'donation' ? ` · ${fmt(e.amount)} تومان`
            : (e.amount > 1 ? ` ×${toFa(e.amount)}` : '');
          const when = at && e.time_known !== 0 && PB.ago ? ` · ${PB.ago(at)}` : ' · زمان نامشخص';
          evList.append(el('small', 'muted', `${LABEL[e.type] || e.type}: ${e.username || 'ناشناس'}${amount}${when}`));
        });
        if (!evList.children.length) evList.append(el('small', 'muted', 'هنوز رویدادی ثبت نشده است.'));
      }
    }
  }

  function renderCategories(items) {
    const grid = $('#tgCatGrid');
    grid.replaceChildren();
    (items || []).slice(0, 12).forEach((cat) => {
      const btn = el('button', 'tg-cat-btn');
      btn.type = 'button';
      // Name-only category buttons (round-4): no thumbnails in the Mini App.
      btn.append(el('span', 'grow', cat.name));
      btn.addEventListener('click', async () => {
        const ok = await runAction(() => tgApi('/stream/category', {
          method: 'POST',
          body: { category_id: cat.id, name: cat.name, thumb: cat.thumbnail },
        }), `کتگوری به ${cat.name} تغییر کرد`);
        if (ok) await loadCockpit();
      });
      grid.append(btn);
    });
  }

  async function loadOwnerCategories(q = '') {
    try {
      if (q.trim().length >= 3) {
        const r = await tgApi(`/categories/search?q=${encodeURIComponent(q.trim())}`);
        renderCategories(r.items);
      } else {
        const r = await tgApi('/categories/defaults');
        const combined = [...(r.favorites || []), ...(r.suggested || []), ...(r.popular || [])];
        const seen = new Set();
        const unique = combined.filter((x) => x && !seen.has(x.id) && seen.add(x.id));
        renderCategories(unique);
      }
    } catch { /* optional */ }
  }

  function renderActionsTab() {
    const owner = true; // item G: linked moderators operate the Mini App too
    $('#tgOwnerTitleCard').hidden = !owner;
    $('#tgOwnerCategoryCard').hidden = !owner;
    $('#tgOwnerBotCard').hidden = !owner;
    $('#tgModActionNote').hidden = owner;

    if (owner) {
      $('#tgTitleInput').value = data.status?.title || '';
      const tc = $('#tgTitleCount');
      if (tc) tc.textContent = `${toFa($('#tgTitleInput').value.length)}/۱۴۰`;
      const muted = Boolean(data.settings?.muted);
      $('#tgMuteToggleBtn').textContent = muted ? 'فعال کردن ربات' : 'سایلنت کردن ربات';
    }

    const qWrap = $('#tgQuickBtns');
    qWrap.replaceChildren();
    const prefix = data.settings?.prefix || '!';
    const quicks = [`${prefix}دیسکورد`, `${prefix}برنامه`, `${prefix}قوانین`, `${prefix}دلار`, `${prefix}سکه`, `${prefix}هوا تهران`];
    quicks.forEach((cmd) => {
      const b = el('button', 'tg-btn-ghost', cmd);
      b.type = 'button';
      b.addEventListener('click', () => runAction(() => tgApi('/chat/say', { method: 'POST', body: { text: cmd } }), `ارسال شد: ${cmd}`));
      qWrap.append(b);
    });
  }

  function renderHeader() {
    const ch = data.channel || {};
    const list = data.channels || [];
    const titleEl = $('#tgChannelTitle');
    const sel = $('#tgChannelSwitch');
    if (list.length > 1) {
      titleEl.hidden = true;
      sel.hidden = false;
      sel.replaceChildren();
      list.forEach((c) => {
        const opt = el('option', '', c.slug);
        opt.value = String(c.channel_id);
        opt.selected = c.channel_id === ch.id;
        sel.append(opt);
      });
    } else {
      sel.hidden = true;
      titleEl.hidden = false;
      titleEl.textContent = ch.slug || ch.username || 'کانال';
    }
    $('#tgRoleBadge').textContent = data.permissions?.is_owner ? 'مالک' : 'مادریتور';
    const warnBar = $('#tgModWarnBar');
    if (warnBar) {
      warnBar.hidden = !(data.bot_connected && data.bot_mod_status && data.bot_mod_status !== 'verified');
    }
  }

  async function loadChat() {
    const r = await tgApi(`/chat?filter=${encodeURIComponent(activeFilter)}`);
    if (data) data.chat = r.items || [];
    renderChat(r.items || []);
  }

  function connectWs() {
    if (ws) { try { ws.close(); } catch {} ws = null; }
    clearTimeout(wsTimer);
    if (!initData || !data?.channel?.id) return;
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const protocols = [`tg-auth.${toBase64Url(initData)}`, `tg-ch.${data.channel.id}`];
    try {
      ws = new WebSocket(`${proto}//${location.host}/ws-tg`, protocols);
      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data);
          if (!msg || !data) return;
          if (msg.type === 'chat') {
            data.chat = [...(data.chat || []), msg.data].slice(-150);
            if (activeFilter === 'all') renderChat(data.chat);
            else loadChat().catch(() => {});
          } else if (msg.type === 'chat_delete') {
            data.chat = (data.chat || []).filter((x) => x.id !== msg.data?.id);
            renderChat(data.chat);
          } else if (msg.type === 'chat_update' && msg.data) {
            if (msg.data.deleted) {
              data.chat = (data.chat || []).filter((x) => String(x.id) !== String(msg.data.id));
              renderChat(data.chat);
            } else if (typeof msg.data.pinned === 'boolean') {
              data.chat = (data.chat || []).map((x) => ({ ...x, pinned: msg.data.pinned && String(x.id) === String(msg.data.id) }));
              if (!msg.data.pinned && data.pinned && String(data.pinned.id) === String(msg.data.id)) {
                data.pinned = null;
                renderPinned(null);
              }
            }
          } else if (msg.type === 'pinned') {
            data.pinned = msg.data || null;
            renderPinned(data.pinned);
          } else if (msg.type === 'live') {
            data.status = { ...(data.status || {}), ...(msg.data || {}) };
            renderStatusAndDonations();
          } else if (msg.type === 'goal') {
            data.goal = msg.data || data.goal;
            renderStatusAndDonations();
          } else if (msg.type === 'donation') {
            data.donations = [msg.data, ...(data.donations || [])].slice(0, 10);
            renderStatusAndDonations();
          } else if (msg.type === 'settings') {
            data.settings = { ...(data.settings || {}), ...(msg.data || {}) };
            renderActionsTab();
          }
        } catch { /* ignore */ }
      };
      ws.onclose = () => {
        wsTimer = setTimeout(connectWs, 4000);
      };
    } catch { /* ignore */ }
  }

  async function loadCockpit() {
    try {
      const next = await tgApi('/cockpit');
      data = next;
      activeChannelId = next.channel?.id || activeChannelId;
      $('#tgGate').hidden = true;
      $('#tgApp').hidden = false;
      renderHeader();
      renderPinned(data.pinned);
      renderChat(data.chat || []);
      renderStatusAndDonations();
      renderActionsTab();
      loadOwnerCategories();
      if (!emotes.length) loadEmotes();
      connectWs();
      // Re-expand once the app is actually on screen (see expandTelegram).
      expandTelegram();
      syncTelegramViewport();
    } catch (e) {
      if (e.status === 401) {
        showGate(LOCK_MSG, 'برای باز کردن اتاق کنترل از دکمه‌ی ربات در تلگرام وارد شوید.');
      } else if (e.status === 403) {
        showGate('حساب تلگرام متصل نیست', e.message || 'ابتدا حساب تلگرام خود را به کانال لینک کنید.');
      } else {
        showGate('خطا در اتصال', e.message || 'دوباره تلاش کنید.');
      }
    }
  }

  function insertTgEmoteToken(em, replaceColon = false) {
    const inp = $('#tgChatText');
    if (!inp) return;
    const token = `[emote:${em.id}:${em.name}] `;
    const val = inp.value;
    const pos = typeof inp.selectionStart === 'number' ? inp.selectionStart : val.length;
    if (replaceColon) {
      const before = val.slice(0, pos).replace(/:[a-zA-Z0-9_]{1,20}$/, token);
      inp.value = before + val.slice(pos);
      inp.focus();
      inp.setSelectionRange(before.length, before.length);
      tgSuggestList = [];
      if ($('#tgEmoteSuggest')) $('#tgEmoteSuggest').hidden = true;
      return;
    }
    const spacer = val && !/\s$/.test(val) ? ' ' : '';
    inp.value = `${val}${spacer}${token}`;
    inp.focus();
  }

  function renderTgEmoteSuggest() {
    const box = $('#tgEmoteSuggest');
    if (!box) return;
    if (!tgSuggestList.length) {
      box.hidden = true;
      return;
    }
    box.hidden = false;
    box.replaceChildren(...tgSuggestList.map((em, idx) => {
      const b = el('button', `emote-suggest-item${idx === tgSuggestIdx ? ' on' : ''}`);
      b.type = 'button';
      const img = document.createElement('img');
      img.src = `https://files.kick.com/emotes/${em.id}/fullsize`;
      img.alt = em.name;
      img.referrerPolicy = 'no-referrer';
      b.append(img, document.createTextNode(`:${em.name}`));
      b.addEventListener('click', () => insertTgEmoteToken(em, true));
      return b;
    }));
  }

  function renderTgEmoteGrid() {
    const grid = $('#tgEmotePopGrid');
    if (!grid) return;
    const q = ($('#tgEmoteSearch')?.value || '').trim().toLowerCase();
    const list = (emotes || []).filter((em) => !q || String(em.name || '').toLowerCase().includes(q));
    grid.replaceChildren();
    if (!list.length) {
      grid.append(el('small', 'muted', 'ایموتی پیدا نشد'));
      return;
    }
    list.forEach((em) => {
      const b = el('button', 'emote-pick-btn');
      b.type = 'button';
      b.title = em.name;
      b.setAttribute('aria-label', em.name);
      const img = document.createElement('img');
      img.src = `https://files.kick.com/emotes/${em.id}/fullsize`;
      img.alt = em.name;
      img.loading = 'lazy';
      img.referrerPolicy = 'no-referrer';
      b.append(img);
      b.addEventListener('click', () => {
        insertTgEmoteToken(em, false);
        $('#tgEmotePop').hidden = true;
        $('#tgEmoteBtn').setAttribute('aria-expanded', 'false');
      });
      grid.append(b);
    });
  }

  async function loadEmotes() {
    try {
      const r = await tgApi('/emotes');
      emotes = r.items || [];
      renderTgEmoteGrid();
    } catch { /* optional */ }
  }

  function wireEvents() {
    $('#tgNav').addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-tab]');
      if (!btn) return;
      activeTab = btn.dataset.tab;
      $$('#tgNav .tg-nav-btn').forEach((b) => b.classList.toggle('on', b.dataset.tab === activeTab));
      $('#tgTabChat').hidden = activeTab !== 'chat';
      $('#tgTabStatus').hidden = activeTab !== 'status';
      $('#tgTabActions').hidden = activeTab !== 'actions';
      haptic('light');
    });

    $('#tgFilters').addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-filter]');
      if (!btn) return;
      activeFilter = btn.dataset.filter;
      $$('#tgFilters .tg-filter-btn').forEach((b) => b.classList.toggle('on', b.dataset.filter === activeFilter));
      loadChat().catch(() => {});
    });

    $('#tgRefreshBtn').addEventListener('click', () => loadCockpit());
    $('#tgChannelSwitch').addEventListener('change', (e) => {
      activeChannelId = Number(e.target.value) || null;
      loadCockpit();
    });

    $('#tgEmoteBtn').addEventListener('click', () => {
      const pop = $('#tgEmotePop');
      const open = pop.hidden;
      pop.hidden = !open;
      $('#tgEmoteBtn').setAttribute('aria-expanded', String(open));
      if (open) {
        if (!emotes.length) loadEmotes();
        $('#tgEmoteSearch')?.focus();
      }
    });

    $('#tgEmoteSearch')?.addEventListener('input', () => renderTgEmoteGrid());

    $('#tgChatText')?.addEventListener('input', (e) => {
      const input = e.target;
      const pos = typeof input.selectionStart === 'number' ? input.selectionStart : input.value.length;
      const match = /:([a-zA-Z0-9_]{1,20})$/.exec(input.value.slice(0, pos));
      if (!match) {
        tgSuggestList = [];
        renderTgEmoteSuggest();
        return;
      }
      const q = match[1].toLowerCase();
      tgSuggestList = (emotes || []).filter((em) => String(em.name || '').toLowerCase().includes(q)).slice(0, 8);
      tgSuggestIdx = 0;
      renderTgEmoteSuggest();
    });

    $('#tgChatText')?.addEventListener('keydown', (e) => {
      if (!tgSuggestList.length) return;
      if (e.key === 'Tab' || e.key === 'Enter') {
        e.preventDefault();
        insertTgEmoteToken(tgSuggestList[tgSuggestIdx], true);
      } else if (e.key === 'Escape') {
        tgSuggestList = [];
        renderTgEmoteSuggest();
      }
    });

    $('#tgReplyCancel').addEventListener('click', () => {
      replyTo = null;
      $('#tgReplyDraft').hidden = true;
    });

    $('#tgChatForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const inp = $('#tgChatText');
      const text = inp.value.trim();
      if (!text) return;
      const sendBtn = $('#tgSendBtn');
      sendBtn.disabled = true;
      const payload = { text };
      if (replyTo) payload.reply_to_message_id = replyTo.id;
      const res = await runAction(() => tgApi('/chat/say', { method: 'POST', body: payload }));
      sendBtn.disabled = false;
      if (res) {
        inp.value = '';
        replyTo = null;
        $('#tgReplyDraft').hidden = true;
      }
    });

    $('#tgTitleForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const title = $('#tgTitleInput').value.trim();
      if (!title) return;
      const res = await runAction(() => tgApi('/stream/title', { method: 'POST', body: { title } }), 'عنوان استریم تغییر کرد');
      if (res) await loadCockpit();
    });

    const updateTgTitleCount = () => {
      const c = $('#tgTitleCount');
      if (c) c.textContent = `${toFa($('#tgTitleInput').value.length)}/۱۴۰`;
    };
    $('#tgTitleInput').addEventListener('input', updateTgTitleCount);

    let catTimer = 0;
    $('#tgCatSearch').addEventListener('input', (e) => {
      clearTimeout(catTimer);
      catTimer = setTimeout(() => loadOwnerCategories(e.target.value), 320);
    });

    $('#tgDonofaSyncBtn').addEventListener('click', async () => {
      const res = await runAction(() => tgApi('/donofa/sync', { method: 'POST' }), 'دونوفا همگام شد');
      if (res && data) {
        data.goal = res.goal;
        data.donations = res.donations;
        renderStatusAndDonations();
      }
    });

    $('#tgMuteToggleBtn').addEventListener('click', async () => {
      const muted = !(data?.settings?.muted);
      const res = await runAction(() => tgApi('/bot/mute', { method: 'POST', body: { muted } }), muted ? 'ربات سایلنت شد' : 'ربات فعال شد');
      if (res && data) {
        data.settings = { ...(data.settings || {}), muted: res.muted };
        renderActionsTab();
      }
    });

    $('#tgActClose').addEventListener('click', closeMsgSheet);
    $('#tgSheetBackdrop').addEventListener('click', (e) => {
      if (e.target === $('#tgSheetBackdrop')) closeMsgSheet();
    });
    $('#tgActReply').addEventListener('click', () => {
      if (!sheetMsg) return;
      replyTo = sheetMsg;
      $('#tgReplyWho').textContent = sheetMsg.username;
      $('#tgReplyText').textContent = sheetMsg.content;
      $('#tgReplyDraft').hidden = false;
      closeMsgSheet();
      $('#tgChatText').focus();
    });
    $('#tgActPin').addEventListener('click', async () => {
      if (!sheetMsg) return;
      const target = sheetMsg;
      const id = target.id;
      closeMsgSheet();
      const res = await runAction(() => tgApi(`/chat/${encodeURIComponent(id)}/pin`, { method: 'POST' }), 'وضعیت پین تغییر کرد');
      if (res && typeof res.pinned === 'boolean' && data) {
        data.chat = (data.chat || []).map((x) => ({ ...x, pinned: res.pinned && String(x.id) === String(id) }));
        data.pinned = res.pinned ? (res.message || target) : null;
        renderPinned(data.pinned);
      }
    });
    $('#tgActApprove').addEventListener('click', async () => {
      if (!sheetMsg) return;
      const id = sheetMsg.id;
      closeMsgSheet();
      await runAction(() => tgApi(`/chat/${encodeURIComponent(id)}/approve`, { method: 'POST' }), 'پیام تأیید شد');
      await loadChat();
    });
    $('#tgActDelete').addEventListener('click', async () => {
      if (!sheetMsg) return;
      const id = sheetMsg.id;
      closeMsgSheet();
      await runAction(() => tgApi(`/chat/${encodeURIComponent(id)}/delete`, { method: 'POST' }), 'پیام حذف شد');
      await loadChat();
    });
  }

  function boot() {
    applyTelegramTheme();
    if (tg) {
      // Solid height chain for the tg page (see --tg-vh in app.css).
      document.documentElement.style.height = '100%';
      expandTelegram();
      syncTelegramViewport();
      tg.onEvent?.('themeChanged', applyTelegramTheme);
      // Re-expand whenever Telegram reports a viewport change (e.g. the
      // view was opened collapsed, or the keyboard closed).
      tg.onEvent?.('viewportChanged', () => {
        syncTelegramViewport();
        if (!tg.isExpanded) expandTelegram();
      });
    }
    initData = readInitData();
    if (!initData) {
      showGate(LOCK_MSG, 'این صفحه بیرون از محیط تلگرام و بدون نشست معتبر قابل استفاده نیست.');
      return;
    }
    wireEvents();
    loadCockpit();
  }

  document.addEventListener('DOMContentLoaded', boot);
})();
