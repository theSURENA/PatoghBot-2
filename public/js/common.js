(function () {
  // Reveal animations run only when scripts work; without this class the content is simply visible.
  document.documentElement.classList.add('js');

  // A missing logo file falls back to the wordmark, without inline handlers (so a strict CSP keeps working).
  document.addEventListener('error', (e) => {
    const img = e.target;
    if (!img || img.tagName !== 'IMG' || img.id === 'qrImg' || !img.closest('.brand, .login-card')) return;
    img.replaceWith(Object.assign(document.createElement('span'), { className: 'wordmark', textContent: 'PatoghBOT' }));
  }, true);

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = String(text);
    return n;
  }

  // Unified Persian numerals for copy, KPIs, counters and badges.
  const toFa = (s) => String(s).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[d]);
  const fmt = (n) => toFa(Math.round(Number(n) || 0).toLocaleString('en-US'));

  // ---- device-local time (batch 7) ----
  // Every timestamp the server sends is epoch ms; the browser formats it
  // in the VIEWER's own device timezone. No fixed timeZone option is ever
  // passed (no Tehran, no UTC), so a VPN exit location can never change
  // the clock a streamer sees on their phone/PC — only the device zone can.
  // toEpochMs also accepts epoch seconds and ISO strings defensively; a
  // naive "YYYY-MM-DD HH:mm:ss" string is read as UTC (source zone), never
  // as device-local, so it cannot shift by the viewer's offset.
  function toEpochMs(ts) {
    if (ts === null || ts === undefined || ts === '') return NaN;
    if (typeof ts === 'number' || /^\d{9,16}$/.test(String(ts).trim())) {
      const n = Number(ts);
      if (!Number.isFinite(n) || n <= 0) return NaN;
      return n < 1e12 ? n * 1000 : n; // epoch seconds -> ms
    }
    const s = String(ts).trim();
    const naive = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}(?::\d{2})?)$/.exec(s);
    const parsed = Date.parse(naive ? `${naive[1]}T${naive[2]}Z` : s);
    return Number.isFinite(parsed) ? parsed : NaN;
  }

  function ago(ts) {
    const at = toEpochMs(ts);
    if (!Number.isFinite(at)) return '';
    const m = Math.max(0, Math.round((Date.now() - at) / 60000));
    if (m < 1) return 'همین حالا';
    if (m < 60) return `${toFa(m)} دقیقه پیش`;
    const h = Math.round(m / 60);
    if (h < 48) return `${toFa(h)} ساعت پیش`;
    return `${toFa(Math.round(h / 24))} روز پیش`;
  }

  // Device-local HH:MM (fa-IR digits/calendar, device timezone).
  const clock = (ts) => {
    const at = toEpochMs(ts);
    return Number.isFinite(at)
      ? new Date(at).toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' })
      : '—';
  };
  // Device-local date, and date + time, for donation/history rows.
  const dateText = (ts) => {
    const at = toEpochMs(ts);
    return Number.isFinite(at) ? new Date(at).toLocaleDateString('fa-IR') : '—';
  };
  const dateTimeText = (ts) => {
    const at = toEpochMs(ts);
    return Number.isFinite(at)
      ? `${new Date(at).toLocaleDateString('fa-IR')} ${clock(at)}`
      : '—';
  };

  function freshnessText(ts) {
    const n = toEpochMs(ts);
    if (!Number.isFinite(n) || n <= 0) return 'آخرین به‌روزرسانی: —';
    if (Math.abs(Date.now() - n) < 25000) return 'آخرین به‌روزرسانی: همین حالا';
    return `آخرین به‌روزرسانی: ${clock(n)}`;
  }

  // Stable per-user hue; the fixed lightness keeps AA contrast on black.
  function colorFor(name) {
    let h = 0;
    const s = String(name || '');
    for (let i = 0; i < s.length; i += 1) h = (h * 31 + s.charCodeAt(i)) % 360;
    return `hsl(${h} 76% 64%)`;
  }

  async function api(path, opts = {}) {
    const init = { method: opts.method || 'GET', credentials: 'same-origin', headers: {} };
    if (opts.body !== undefined) {
      init.headers['Content-Type'] = 'application/json';
      init.body = JSON.stringify(opts.body);
    }
    const res = await fetch(`/api${path}`, init);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.message || 'خطای ناشناخته');
      err.status = res.status;
      err.code = data.error;
      throw err;
    }
    return data;
  }

  let toastTimer = 0;
  function toast(msg, bad = false) {
    let t = $('#toast');
    if (!t) {
      t = el('div', 'toast');
      t.id = 'toast';
      t.setAttribute('role', 'status');
      t.setAttribute('aria-live', 'polite');
      const msgSpan = el('span', 'toast-msg');
      msgSpan.id = 'toastMsg';
      const closeBtn = el('button', 'toast-close', '✕');
      closeBtn.type = 'button';
      closeBtn.setAttribute('aria-label', 'بستن پیام');
      closeBtn.addEventListener('click', () => {
        clearTimeout(toastTimer);
        t.classList.remove('show');
      });
      t.append(msgSpan, closeBtn);
      document.body.append(t);
    }
    const msgSpan = $('#toastMsg', t) || t;
    msgSpan.textContent = msg;
    t.classList.toggle('bad', bad);
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 3400);
  }

  async function copyText(text, label = 'متن') {
    try {
      await navigator.clipboard.writeText(text);
      toast(`${label} کپی شد`);
      return true;
    } catch {
      toast('کپی ممکن نشد؛ متن را دستی انتخاب کنید', true);
      return false;
    }
  }

  // Counts up smoothly with cubic ease-out and subtle visual bump on change.
  function countUp(node, to, formatter = fmt) {
    if (!node) return;
    const target = Number(to) || 0;
    const prev = node.dataset.v !== undefined ? Number(node.dataset.v) : null;
    const from = prev !== null ? prev : 0;
    node.dataset.v = String(target);
    if (prev !== null && prev !== target && !reduce()) {
      node.classList.remove('num-bump');
      void node.offsetWidth;
      node.classList.add('num-bump');
    }
    if (reduce() || from === target) { node.textContent = formatter(target); return; }
    const t0 = performance.now();
    const dur = 520;
    const step = (t) => {
      const p = Math.min(1, (t - t0) / dur);
      const eased = 1 - Math.pow(1 - p, 3);
      node.textContent = formatter(from + (target - from) * eased);
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  // bar is the SVG circle with class "bar" (radius 52) inside a ring.
  function ring(bar, pct) {
    if (!bar) return;
    const C = 2 * Math.PI * 52;
    const p = Math.min(100, Math.max(0, Number(pct) || 0));
    bar.style.strokeDasharray = String(C);
    bar.style.strokeDashoffset = String(C * (1 - p / 100));
  }

  const EMPTY_ICONS = {
    plug: 'M9 3v6M15 3v6M6 9h12v4a6 6 0 0 1-12 0zM12 19v3',
    chat: 'M4 5h16v11H9l-5 4z',
    heart: 'M12 20s-7-4.4-7-9a4 4 0 0 1 7-2 4 4 0 0 1 7 2c0 4.6-7 9-7 9z',
    terminal: 'M4 7l5 5-5 5M12 17h8',
    clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l4 2',
    music: 'M9 18V6l10-2v12M9 18a2 2 0 1 0 0-1M19 16a2 2 0 1 0 0-1',
    trophy: 'M8 4h8v5a4 4 0 0 1-8 0zM5 5h3M16 5h3M9 20h6',
    shield: 'M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z',
    users: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 7a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75',
  };

  function emptyState({ icon = 'spark', title = '', note = '', ctaText = '', ctaHref = '', onCta = null } = {}) {
    const wrap = el('div', 'empty-state');
    const ico = el('div', 'empty-ico');
    ico.setAttribute('aria-hidden', 'true');
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '1.8');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    const p = document.createElementNS(ns, 'path');
    p.setAttribute('d', EMPTY_ICONS[icon] || 'M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2z');
    svg.append(p);
    ico.append(svg);
    wrap.append(ico);
    if (title) wrap.append(el('b', '', title));
    if (note) wrap.append(el('p', '', note));
    if (ctaText) {
      let btn;
      if (ctaHref) {
        btn = el('a', 'btn sm ghost', ctaText);
        btn.href = ctaHref;
      } else {
        btn = el('button', 'btn sm ghost', ctaText);
        btn.type = 'button';
        if (onCta) btn.addEventListener('click', onCta);
      }
      wrap.append(btn);
    }
    return wrap;
  }

  function skeletonList(count = 4, kind = 'row') {
    const cls = kind === 'kpi' ? 'skeleton-grid' : 'skeleton-stack';
    const box = el('div', cls);
    box.setAttribute('aria-hidden', 'true');
    const itemCls = kind === 'kpi' ? 'skeleton skeleton-kpi' : kind === 'card' ? 'skeleton skeleton-card' : 'skeleton skeleton-row';
    for (let i = 0; i < count; i += 1) box.append(el('div', itemCls));
    return box;
  }

  function formatKickOAuthFailure(data = null, fallbackRedirect = '') {
    const wrap = el('div', 'oauth-diag');
    const head = el('div', 'oauth-diag-head');
    const code = data?.error_code || 'kick_login_failed';
    const stageLabels = {
      before_authorize: 'قبل از ارسال به Kick',
      at_kick_authorize: 'بلافاصله بعد از Authorize در صفحه Kick',
      after_callback_return: 'بعد از برگشت به سایت',
    };
    const title = el('b', '', data?.error_description && data.error_description !== code
      ? `ورود با Kick ناموفق بود (${code}): ${data.error_description}`
      : `ورود با Kick ناموفق بود (${code})`);
    head.append(title);
    const stageText = stageLabels[data?.fail_stage] || stageLabels.after_callback_return;
    head.append(el('span', 'oauth-diag-stage', `مرحلهٔ خطا: ${stageText}`));
    wrap.append(head);

    const exactRedirect = (data?.redirect_uri || fallbackRedirect || `${location.origin}/auth/kick/callback`).replace(/\/+$/, '');
    const list = el('ul', 'oauth-diag-list');
    // Bot-account errors are not redirect problems: the Redirect URI hint
    // would only mislead. Connecting PATOGHbot is the owner's job, once,
    // from the admin panel.
    const botAccountError = code === 'wrong_bot_account' || code === 'bot_connect_admin_only';

    if (data?.provider_side || code === 'invalid_authorization_request' || code === 'invalid_request') {
      list.append(el('li', '', 'اگر این خطا در صفحه‌ی خود Kick (id.kick.com / api.kick.com) نمایش داده شده، مشکل از سایت PatoghBot نیست؛ Kick درخواست را قبل از بازگشت رد کرده است.'));
    }
    if (botAccountError) {
      list.append(el('li', '', code === 'wrong_bot_account'
        ? 'حساب ربات ذخیره نشد. در صفحه ورود Kick با حساب PATOGHbot وارد شوید (نه حساب استریمر) و دوباره از پنل مدیریت تلاش کنید.'
        : 'اتصال حساب ربات فقط از پنل مدیریت مالک سایت انجام می‌شود؛ استریمرها نیازی به این کار ندارند.'));
    } else {
      list.append(el('li', '', 'در داشبورد توسعه‌دهنده‌ی Kick (اپلیکیشن PatoghKickBot ← بخش Redirect URIs)، دقیقاً این نشانی بازگشت بدون اسلش انتهایی باید ثبت باشد:'));
    }
    if (data?.state_diag) {
      list.append(el('li', '', `جزئیات بررسی state: ${data.state_diag}`));
    }
    wrap.append(list);

    if (!botAccountError) {
      const uriRow = el('div', 'oauth-diag-uri');
      uriRow.append(el('code', 'ltr', exactRedirect));
      const copyBtn = el('button', 'btn sm ghost', 'کپی نشانی بازگشت');
      copyBtn.type = 'button';
      copyBtn.addEventListener('click', () => copyText(exactRedirect, 'نشانی Redirect URI'));
      const connLink = el('a', 'btn sm ghost', 'صفحه اتصال‌ها');
      connLink.href = '/connections.html';
      uriRow.append(copyBtn, connLink);
      wrap.append(uriRow);
    }
    return wrap;
  }

  let revealIO = null;
  let revealSweepBound = false;
  let revealSweepRaf = 0;

  function markRevealed(node, delayMs = 0) {
    if (!node || node.classList.contains('in')) return;
    if (delayMs > 0) node.style.setProperty('--reveal-delay', `${delayMs}ms`);
    else node.style.removeProperty('--reveal-delay');
    node.classList.add('in');
    if (revealIO) revealIO.unobserve(node);

    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      node.classList.add('reveal-done');
      node.style.removeProperty('--reveal-delay');
    };
    node.addEventListener('transitionend', (ev) => {
      if (ev.target === node && (ev.propertyName === 'transform' || ev.propertyName === 'opacity')) finish();
    }, { once: true });
    setTimeout(finish, delayMs + 760);
  }

  function sweepSkippedReveals() {
    revealSweepRaf = 0;
    const pending = $$('.reveal:not(.in)').filter((n) => !n.closest('[hidden]'));
    if (!pending.length) return;
    const vh = window.innerHeight || 800;
    const entering = [];
    for (const node of pending) {
      const rect = node.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) continue;
      if (rect.bottom <= 0) {
        // Skipped above viewport during a fast jump/scroll: unlock immediately without delay.
        markRevealed(node, 0);
      } else if (rect.top < vh * 0.96) {
        entering.push(node);
      }
    }
    if (!entering.length) return;
    entering.sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top);
    const containerCounts = new WeakMap();
    entering.forEach((node) => {
      const parent = node.parentElement || document.body;
      const idx = containerCounts.get(parent) || 0;
      containerCounts.set(parent, idx + 1);
      markRevealed(node, Math.min(idx * 60, 320));
    });
  }

  function scheduleRevealSweep() {
    if (revealSweepRaf) return;
    revealSweepRaf = requestAnimationFrame(sweepSkippedReveals);
  }

  function reveal(root = document, opts = {}) {
    const items = $$('.reveal:not(.in)', root).filter((n) => !n.closest('[hidden]'));
    if (!items.length) return;
    if (reduce() || !('IntersectionObserver' in window)) {
      items.forEach((n) => {
        n.classList.add('in', 'reveal-done');
        n.style.removeProperty('--reveal-delay');
      });
      return;
    }
    if (!revealIO) {
      revealIO = new IntersectionObserver((entries) => {
        const entering = [];
        for (const e of entries) {
          if (e.isIntersecting) {
            entering.push(e.target);
            revealIO.unobserve(e.target);
          } else if (e.boundingClientRect && e.boundingClientRect.bottom <= 0) {
            markRevealed(e.target, 0);
          }
        }
        if (!entering.length) return;
        entering.sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top);
        const containerCounts = new WeakMap();
        entering.forEach((node) => {
          const parent = node.parentElement || document.body;
          const idx = containerCounts.get(parent) || 0;
          containerCounts.set(parent, idx + 1);
          markRevealed(node, Math.min(idx * 65, 360));
        });
      }, { threshold: 0.05, rootMargin: '0px 0px -36px 0px' });
    }
    if (!revealSweepBound) {
      revealSweepBound = true;
      addEventListener('scroll', scheduleRevealSweep, { passive: true });
      addEventListener('resize', scheduleRevealSweep, { passive: true });
      addEventListener('hashchange', () => setTimeout(scheduleRevealSweep, 80), { passive: true });
    }

    const vh = window.innerHeight || 800;
    const animateVisible = Boolean(opts.animateVisible);
    const foldRatio = animateVisible ? 1.02 : 0.94;
    const immediate = [];
    items.forEach((n) => {
      const rect = n.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) return;
      if (rect.bottom <= 0) {
        markRevealed(n, 0);
      } else if (rect.top < vh * foldRatio) {
        immediate.push(n);
      } else {
        revealIO.observe(n);
      }
    });

    if (immediate.length) {
      const triggerVisible = () => {
        const containerCounts = new WeakMap();
        immediate.forEach((node) => {
          if (node.closest('[hidden]')) return;
          if (animateVisible) {
            const parent = node.parentElement || document.body;
            const idx = containerCounts.get(parent) || 0;
            containerCounts.set(parent, idx + 1);
            markRevealed(node, Math.min(idx * 55, 320));
          } else {
            node.classList.add('in', 'reveal-done');
          }
        });
      };
      if (animateVisible) {
        requestAnimationFrame(() => requestAnimationFrame(triggerVisible));
      } else {
        triggerVisible();
      }
    }
  }

  function stickyHeader() {
    const head = $('.site-head');
    if (!head) return;
    const apply = () => head.classList.toggle('scrolled', window.scrollY > 8);
    apply();
    addEventListener('scroll', apply, { passive: true });
  }

  function mobileMenu() {
    const btn = $('#menuBtn');
    const nav = $('#nav');
    if (!btn || !nav) return;
    const close = () => {
      nav.classList.remove('open');
      btn.setAttribute('aria-expanded', 'false');
    };
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const open = nav.classList.toggle('open');
      btn.setAttribute('aria-expanded', String(open));
    });
    nav.addEventListener('click', (e) => {
      if (e.target.closest('a')) close();
    });
    document.addEventListener('click', (e) => {
      if (nav.classList.contains('open') && !nav.contains(e.target) && e.target !== btn) close();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && nav.classList.contains('open')) { close(); btn.focus(); }
    });
  }

  function setupKickIframeSafety() {
    let inFrame = false;
    try { inFrame = window.self !== window.top; } catch { inFrame = true; }
    if (!inFrame) return;
    document.addEventListener('click', (e) => {
      const a = e.target.closest('a[href^="/auth/kick/start"]');
      if (!a) return;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
    });
  }

  // One login at a time: prevent duplicate OAuth state overwrites from rapid double-clicks,
  // while resetting safely on bfcache restore or timeout if a popup/tab was closed.
  function setupKickLoginGuard() {
    document.addEventListener('click', (e) => {
      const a = e.target.closest('a[href^="/auth/kick/start"]');
      if (!a) return;
      if (a.dataset.authStarted) { e.preventDefault(); return; }
      a.dataset.authStarted = '1';
      setTimeout(() => { delete a.dataset.authStarted; }, 15000);
    }, true);
    window.addEventListener('pageshow', () => {
      $$('a[href^="/auth/kick/start"]').forEach((a) => { delete a.dataset.authStarted; });
    });
  }

  // ---- features.json is the single source of truth for live vs soon ----
  let featuresPromise = null;
  function loadFeatures() {
    if (!featuresPromise) {
      featuresPromise = fetch('/features.json', { cache: 'no-cache' })
        .then((r) => (r.ok ? r.json() : { features: [] }))
        .then((d) => (Array.isArray(d.features) ? d.features : []))
        .catch(() => []);
    }
    return featuresPromise;
  }

  // Anything whose feature is still "soon" becomes greyed, unclickable and tagged "به‌زودی".
  async function guardSoon(root = document) {
    const list = await loadFeatures();
    const soon = new Set(list.filter((f) => f.status === 'soon').map((f) => f.id));
    $$('[data-feature]', root).forEach((n) => {
      if (!soon.has(n.dataset.feature)) return;
      n.classList.add('soon');
      n.setAttribute('aria-disabled', 'true');
      n.setAttribute('tabindex', '-1');
      n.removeAttribute('href');
      n.removeAttribute('onclick');
      if (n.tagName === 'BUTTON' || n.tagName === 'INPUT' || n.tagName === 'SELECT') n.disabled = true;
      if (!n.querySelector('.soon-tag')) {
        if (n.tagName === 'BUTTON') n.append(el('span', 'soon-tag', 'به‌زودی'));
        else n.insertBefore(el('span', 'soon-tag', 'به‌زودی'), n.firstChild);
      }
    });
  }

  function avatarNode(url, name, cls = 'user-avatar') {
    const clean = String(url || '').trim();
    const label = String(name || '?').trim();
    const initial = (label[0] || '?').toUpperCase();
    if (clean && /^https?:\/\//i.test(clean)) {
      const img = el('img', cls);
      img.src = clean;
      img.alt = label;
      img.loading = 'lazy';
      img.referrerPolicy = 'no-referrer';
      img.addEventListener('error', () => {
        img.replaceWith(el('span', `${cls}-fallback`, initial));
      });
      return img;
    }
    return el('span', `${cls}-fallback`, initial);
  }

  // Batch 18 — chatroom auto-resolve. Kick's website API
  // (kick.com/api/v2) answers 403 to datacenter IPs, so the server on
  // Fly can never resolve a channel's chatroom_id itself (3 of 4
  // channels sat chatroom_unresolved, chat listener silent). The
  // streamer's own browser CAN: Kick reflects the Origin in CORS, so
  // this fetch succeeds from here. Once per page, fully silent: any
  // failure (guest, moderator without rights, Kick down) just leaves
  // the manual paste path on the connections page as the fallback.
  let chatroomResolveTried = false;
  async function autoResolveChatroom() {
    if (chatroomResolveTried) return;
    chatroomResolveTried = true;
    try {
      if (document.body.classList.contains('page-tg')) return;
      if (['/monitor.html', '/overlay.html', '/redeem-overlay.html'].includes(location.pathname)) return;
      if (new URLSearchParams(location.search).get('demo') === '1') return;
      const status = await api('/chat/status').catch(() => null);
      if (!status) return; // guest
      // Batch 19: the same browser fetch also carries followers_count —
      // the official Kick API has no follower count and the server-side
      // fetch 403s, so the KPI sat on «—» forever. Re-fetch when the
      // chatroom is unresolved OR the follower count is stale (>10m).
      const followersStale = !status.followers_updated_at
        || Date.now() - status.followers_updated_at > 10 * 60e3;
      if (status.chatroom_id && !followersStale) return;
      const me = await fetch('/api/me?optional=1', { credentials: 'same-origin', cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : null)).catch(() => null);
      const slug = String(me?.channel?.slug || '');
      if (!/^[A-Za-z0-9_-]{1,64}$/.test(slug)) return;
      const chan = await fetch(`https://kick.com/api/v2/channels/${encodeURIComponent(slug)}`, {
        headers: { Accept: 'application/json' },
      }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
      if (!chan) return;
      const id = Number(chan?.chatroom?.id ?? chan?.chatroom_id);
      if (!status.chatroom_id && Number.isSafeInteger(id) && id > 0) {
        await api('/chat/chatroom', { method: 'POST', body: { chatroom_id: id } }).catch(() => null);
      }
      const followers = Number(chan?.followers_count ?? chan?.followersCount);
      if (followersStale && Number.isFinite(followers) && followers >= 0) {
        await api('/chat/followers', {
          method: 'POST',
          body: { followers_count: Math.round(followers), avatar_url: chan?.user?.profile_pic || null },
        }).catch(() => null);
      }
    } catch { /* silent by design */ }
  }

  async function renderHeaderIdentity() {
    if (document.body.classList.contains('page-tg')) return;
    if (document.body.classList.contains('adm-body')) return;
    if (new URLSearchParams(location.search).get('demo') === '1') return;
    const head = $('.site-head');
    if (!head) return;
    try {
      const res = await fetch('/api/me?optional=1', { credentials: 'same-origin', cache: 'no-store' });
      if (!res.ok) return;
      const me = await res.json().catch(() => null);
      if (!me?.channel?.slug) return;
      if (head.querySelector('.user-pill')) return;
      const pill = el('a', 'user-pill');
      pill.href = '/dashboard.html';
      pill.title = me.role === 'admin'
        ? `حالت ادمین: @${me.channel.slug}`
        : me.role === 'moderator' ? `حالت مادریتور: @${me.channel.slug}` : `حساب @${me.channel.slug}`;
      const avatar = avatarNode(me.avatar_url || me.own_channel?.avatar_url, me.channel.slug, 'user-avatar');
      const handle = el('span', 'ltr', `@${me.channel.slug}`);
      pill.append(avatar, handle);
      if (me.role === 'moderator') pill.append(el('span', 'user-role-tag', 'ماد'));
      if (me.role === 'admin') pill.append(el('span', 'user-role-tag admin', 'ادمین'));
      if (me.view_as && !document.querySelector('.admin-view-banner')) {
        const banner = el('div', 'admin-view-banner');
        banner.append(el('span', '', `حالت ادمین — مشاهده کانال @${me.view_as.slug} · پیام چت از اتاق کنترل با نام استریمر فرستاده می‌شود`));
        const exit = el('button', 'btn sm', 'خروج از حالت ادمین');
        exit.type = 'button';
        exit.addEventListener('click', async () => {
          exit.disabled = true;
          let dest = '/dashboard.html';
          try {
            const r = await fetch('/api/view-as/exit', { method: 'POST', credentials: 'same-origin' });
            const d = await r.json().catch(() => ({}));
            if (d.redirect) dest = d.redirect;
          } catch { /* still leave */ }
          location.href = dest;
        });
        banner.append(exit);
        document.body.prepend(banner);
      }

      const loginBtn = head.querySelector('a[href^="/auth/kick/start"]');
      if (loginBtn) {
        loginBtn.replaceWith(pill);
      } else {
        const rightGroup = head.querySelector('.row:last-child, a[href="/cockpit.html"]:last-child');
        if (rightGroup && rightGroup.parentElement === head) head.insertBefore(pill, rightGroup);
        else head.append(pill);
      }
    } catch { /* guest session */ }
  }

  document.addEventListener('DOMContentLoaded', () => {
    reveal();
    stickyHeader();
    mobileMenu();
    setupKickIframeSafety();
    setupKickLoginGuard();
    guardSoon();
    renderHeaderIdentity();
    autoResolveChatroom();
  });

  window.PB = {
    $, $$, el, fmt, toFa, ago, clock, dateText, dateTimeText, toEpochMs, freshnessText, colorFor, avatarNode,
    api, toast, copyText, countUp, ring, reduce, reveal,
    emptyState, skeletonList, formatKickOAuthFailure,
    loadFeatures, guardSoon,
  };
})();
