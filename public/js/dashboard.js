(function () {
  const { $, $$, el, api, toast, fmt, toFa, ago, clock, dateText, dateTimeText, freshnessText, countUp, ring, avatarNode, emptyState, skeletonList, formatKickOAuthFailure } = PB;
  let prefix = '!';
  let debounce = 0;
  let editingCommandId = null;
  let editingTimerId = null;
  let editingRewardId = null;
  let demoMode = new URLSearchParams(location.search).get('demo') === '1';
  let builtinCache = [];
  let demoRaffle = null;
  let demoPoll = null;
  let demoBotEnabled = true;
  let dashTgPollTimer = 0;
  let lastDonofaStatus = null;
  let lastDonationsSource = null;
  let socialStatsState = 'idle'; // idle | loading | done | error
  let lastSocialList = [];
  let socialStatsError = null;

  const run = (fn) => Promise.resolve().then(fn).catch((e) => toast(e.message, true));
  const line = (left, right) => {
    const d = el('div', 'lrow');
    d.append(left, right);
    return d;
  };
  const empty = (box, opts) => {
    if (box.children.length) return;
    if (typeof opts === 'string') { box.append(el('p', 'empty', opts)); return; }
    box.append(emptyState(opts));
  };

  // Batch 18: each donation is its own separated card row — name +
  // source badge + amount + date on the head line, the donor's message
  // on its own line below the name.
  function donationCard(x) {
    const card = el('div', 'don-card');
    const head = el('div', 'don-card-head');
    head.append(
      el('b', 'sensitive don-card-name', x.donor || 'ناشناس'),
      el('span', `badge don-src${x.source === 'reymit' ? ' don-src-reymit' : ''}`,
        x.source === 'reymit' ? 'ریمیت' : 'دونوفا'),
      el('span', 'num sensitive don-card-amount', `${fmt(x.amount)} تومان`),
      el('small', 'muted don-card-date', x.created_at && x.time_known !== 0
        ? `${ago(x.created_at)} · ${dateTimeText(x.created_at)}` : 'زمان نامشخص'),
    );
    card.append(head);
    if (x.message) card.append(el('p', 'don-card-msg sensitive', x.message));
    return card;
  }

  // ---- Batch 10: top donators (3/5/10 × all/month/week) ----
  let topDonLimit = 5;
  let topDonPeriod = 'all';
  function renderTopDonators(items) {
    const box = $('#topDonators');
    if (!box) return;
    box.replaceChildren();
    (items || []).forEach((x, i) => {
      const row = el('div', 'top-donor-row');
      const meta = el('div', 'top-donor-meta');
      meta.append(
        el('b', 'sensitive', x.donor),
        el('small', '', `${toFa(x.count || 1)} دونیت${x.last_at ? ` · آخرین ${ago(x.last_at)}` : ''}`),
      );
      row.append(
        el('span', 'top-donor-rank num', toFa(i + 1)),
        el('span', 'top-donor-initial', String(x.donor || '؟').trim().charAt(0) || '؟'),
        meta,
        el('span', 'num sensitive', `${fmt(x.total)} تومان`),
      );
      box.append(row);
    });
    empty(box, { icon: 'heart', title: 'در این بازه حامی‌ای نیست', note: 'پس از دریافت دونیت، برترین حامیان اینجا رتبه‌بندی می‌شوند.' });
  }
  async function loadTopDonators() {
    if (demoMode) return;
    try {
      const d = await api(`/donations/top?limit=${topDonLimit}&period=${topDonPeriod}`);
      renderTopDonators(d.items || []);
      const monthBtn = $('#topDonPeriod button[data-period="month"]');
      if (monthBtn && d.period === 'month' && d.period_label) monthBtn.textContent = d.period_label;
    } catch { /* best-effort; empty state stays honest */ }
  }
  function initSeg(id, attr, onPick) {
    const seg = document.getElementById(id);
    if (!seg) return;
    seg.addEventListener('click', (e) => {
      const btn = e.target.closest(`button[data-${attr}]`);
      if (!btn) return;
      seg.querySelectorAll('button').forEach((b) => {
        b.classList.toggle('active', b === btn);
        if (b === btn) b.setAttribute('aria-pressed', 'true');
        else b.removeAttribute('aria-pressed');
      });
      onPick(btn.dataset[attr]);
    });
  }

  // ---- Batch 10: profile popup (own ID/avatar click) ----
  // Portaled to <body>, fixed-positioned: the sidebar stacking context
  // (overflow + backdrop-filter) must never clip or bury it.
  let profilePopup = null;
  function closeProfilePopup() {
    if (profilePopup) { profilePopup.remove(); profilePopup = null; }
    $('#profileBtn')?.setAttribute('aria-expanded', 'false');
  }
  function openProfilePopup() {
    closeProfilePopup();
    const btn = $('#profileBtn');
    if (!btn) return;
    const slug = $('#chName')?.textContent || '—';
    const pop = el('div', 'profile-popup');
    pop.setAttribute('role', 'dialog');
    pop.setAttribute('aria-label', 'پروفایل حساب');
    const head = el('div', 'profile-popup-head');
    const avatarWrap = $('#chAvatarWrap');
    if (avatarWrap?.firstChild) head.append(avatarWrap.firstChild.cloneNode(true));
    const headMeta = el('div', '');
    headMeta.append(
      el('b', 'ltr', slug),
      el('small', '', `پلن: ${$('#planName')?.textContent || '—'}${demoMode ? ' · پیش‌نمایش' : ''}`),
    );
    head.append(headMeta);
    pop.append(head);
    const item = (label, fn, cls = '') => {
      const b = el('button', `profile-popup-item ${cls}`, label);
      b.type = 'button';
      b.addEventListener('click', () => { closeProfilePopup(); fn(); });
      return b;
    };
    pop.append(
      item('حالت مادریتوری', () => {
        location.hash = 'overview';
        requestAnimationFrame(() => {
          const card = $('#dashModChannelsCard');
          if (card && !card.hidden) card.scrollIntoView({ block: 'center' });
          else location.href = '/moderator.html';
        });
      }),
      item('تنظیمات ربات', () => { location.hash = 'personality'; }),
      item('مرکز اتصال‌ها', () => { location.href = '/connections.html'; }),
      item('اتاق کنترل زنده', () => { location.href = '/cockpit.html'; }),
    );
    if (!demoMode) {
      pop.append(item('خروج از حساب', () => run(async () => {
        await api('/logout', { method: 'POST' });
        location.href = '/';
      }), 'danger'));
    }
    document.body.append(pop);
    profilePopup = pop;
    btn.setAttribute('aria-expanded', 'true');
    const place = () => {
      const r = btn.getBoundingClientRect();
      const w = Math.min(300, window.innerWidth - 24);
      pop.style.width = `${w}px`;
      pop.style.top = `${Math.round(r.bottom + 8)}px`;
      pop.style.left = `${Math.round(Math.min(Math.max(12, r.right - w), window.innerWidth - w - 12))}px`;
    };
    place();
    pop._place = place;
    pop.querySelector('.profile-popup-item')?.focus();
  }
  function initProfilePopup() {
    const btn = $('#profileBtn');
    if (!btn || btn.dataset.bound) return;
    btn.dataset.bound = '1';
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (profilePopup) closeProfilePopup();
      else openProfilePopup();
    });
    document.addEventListener('click', (e) => {
      if (profilePopup && !profilePopup.contains(e.target) && !btn.contains(e.target)) closeProfilePopup();
    });
    document.addEventListener('keydown', (e) => {
      if (profilePopup && e.key === 'Escape') { closeProfilePopup(); btn.focus(); }
    });
    window.addEventListener('resize', () => profilePopup?._place?.());
    window.addEventListener('scroll', () => profilePopup?._place?.(), true);
  }

  // ---- Batch 10: custom report search + CSV ----
  function reportSearchParams() {
    const from = $('#repFrom')?.value ? Date.parse(`${$('#repFrom').value}T00:00:00+03:30`) : 0;
    const to = $('#repTo')?.value ? Date.parse(`${$('#repTo').value}T23:59:59+03:30`) : 0;
    return new URLSearchParams({
      type: $('#repType')?.value || 'donations',
      from: String(from || 0),
      to: String(to || 0),
      q: $('#repQ')?.value.trim() || '',
      limit: '100',
    });
  }
  function renderReportSearch(d) {
    const box = $('#repSearchResults');
    if (!box) return;
    box.replaceChildren();
    const note = $('#repSearchNote');
    if (note) note.textContent = `${toFa(d.count || 0)} نتیجه — روی هر ردیف بزنید تا جزئیاتش باز شود.`;
    (d.items || []).forEach((r) => {
      const wrap = el('div', 'rep-result-row');
      const head = el('button', 'rep-result-head');
      head.type = 'button';
      head.setAttribute('aria-expanded', 'false');
      head.append(
        el('span', 'grow sensitive', r.summary),
        el('small', 'muted num', dateTimeText(r.at)),
      );
      const detail = el('div', 'rep-result-detail', JSON.stringify(r.detail, null, 1));
      detail.hidden = true;
      head.addEventListener('click', () => {
        detail.hidden = !detail.hidden;
        head.setAttribute('aria-expanded', String(!detail.hidden));
      });
      wrap.append(head, detail);
      box.append(wrap);
    });
    empty(box, { icon: 'clock', title: 'نتیجه‌ای پیدا نشد', note: 'بازه یا متن جست‌وجو را تغییر دهید؛ فقط داده‌ی واقعی ثبت‌شده جست‌وجو می‌شود.' });
  }
  function initReportSearch() {
    const form = $('#reportSearchForm');
    if (!form || form.dataset.bound) return;
    form.dataset.bound = '1';
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (demoMode) { toast('جست‌وجوی گزارش در پیش‌نمایش فعال نیست'); return; }
      run(async () => renderReportSearch(await api(`/reports/search?${reportSearchParams()}`)));
    });
    $('#repCsvBtn')?.addEventListener('click', () => {
      if (demoMode) { toast('خروجی CSV در پیش‌نمایش فعال نیست'); return; }
      const a = document.createElement('a');
      a.href = `/api/reports/search?${reportSearchParams()}&format=csv`;
      a.download = '';
      document.body.append(a);
      a.click();
      a.remove();
    });
  }

  function initBatch10() {
    initProfilePopup();
    initReportSearch();
    initSeg('topDonLimit', 'limit', (v) => { topDonLimit = Number(v) || 5; loadTopDonators(); });
    initSeg('topDonPeriod', 'period', (v) => { topDonPeriod = v || 'all'; loadTopDonators(); });
    applyDonationPlatform('donofa');
  }

  function actBtn(label, fn, cls = 'ghost') {
    const b = el('button', `btn sm ${cls}`, label);
    b.type = 'button';
    b.addEventListener('click', () => run(fn));
    return b;
  }

  function toggle(checked, onChange) {
    const sw = el('input');
    sw.type = 'checkbox';
    sw.checked = !!checked;
    sw.setAttribute('aria-label', 'روشن یا خاموش');
    sw.addEventListener('change', () => run(() => onChange(sw.checked)));
    return sw;
  }

  function resetCommandForm() {
    editingCommandId = null;
    $('#cmdForm').reset();
    $('#cmdCooldown').value = '10';
    $('#cmdUserCooldown').value = '0';
    $('#cmdFormTitle').textContent = 'افزودن دستور';
    $('#cmdSubmit').textContent = 'افزودن دستور';
    $('#cmdCancel').hidden = true;
  }

  function editCommand(c) {
    editingCommandId = c.id;
    $('#cmdName').value = c.name;
    $('#cmdResponse').value = c.response;
    $('#cmdAliases').value = c.aliases.join('، ');
    $('#cmdCooldown').value = String(c.cooldown_sec);
    $('#cmdUserCooldown').value = String(c.user_cooldown_sec);
    $('#cmdRole').value = c.required_role;
    $('#cmdLiveOnly').checked = c.live_only;
    $('#cmdFormTitle').textContent = `ویرایش ${prefix}${c.name}`;
    $('#cmdSubmit').textContent = 'ذخیره تغییرات';
    $('#cmdCancel').hidden = false;
    location.hash = 'commands';
    $('#cmdName').focus({ preventScroll: true });
  }

  function resetTimerForm() {
    editingTimerId = null;
    $('#timerForm').reset();
    $('#timerMinutes').value = '15';
    $('#timerFormTitle').textContent = 'افزودن تایمر';
    $('#timerSubmit').textContent = 'افزودن تایمر';
    $('#timerCancel').hidden = true;
  }

  function resetRewardForm() {
    editingRewardId = null;
    $('#rewardForm').reset();
    $('#rewardSubmit').textContent = 'افزودن جایزه';
    $('#rewardCancel').hidden = true;
  }

  function editReward(item) {
    editingRewardId = item.id;
    $('#rewardName').value = item.name;
    $('#rewardDescription').value = item.description;
    $('#rewardCost').value = String(item.cost_points);
    $('#rewardSubmit').textContent = 'ذخیره تغییرات';
    $('#rewardCancel').hidden = false;
    location.hash = 'points';
    $('#rewardName').focus({ preventScroll: true });
  }

  function editTimer(timer) {
    editingTimerId = timer.id;
    $('#timerName').value = timer.name;
    $('#timerMessage').value = timer.message;
    $('#timerMinutes').value = String(timer.interval_sec / 60);
    $('#timerFormTitle').textContent = `ویرایش ${timer.name}`;
    $('#timerSubmit').textContent = 'ذخیره تغییرات';
    $('#timerCancel').hidden = false;
    location.hash = 'timers';
    $('#timerName').focus({ preventScroll: true });
  }

  // Kick errors are stored by the server; this shows full Redirect URI + stage diagnostics.
  async function showLoginError(failureId) {
    const box = $('#loginError');
    box.hidden = false;
    const statusData = await fetch('/api/status', { cache: 'no-store' }).then((r) => r.json()).catch(() => null);
    const fallbackRedirect = statusData?.kick_callback_url || `${location.origin}/auth/kick/callback`;
    if (!failureId || !/^[a-f0-9]{32}$/i.test(failureId)) {
      box.replaceChildren(formatKickOAuthFailure({
        error_code: 'kick_login_failed',
        fail_stage: 'at_kick_authorize',
        provider_side: true,
        redirect_uri: fallbackRedirect,
      }, fallbackRedirect));
      return;
    }
    try {
      const res = await fetch(`/auth/kick/failure/${encodeURIComponent(failureId)}`, { cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error('missing');
      box.replaceChildren(formatKickOAuthFailure(data, fallbackRedirect));
    } catch {
      box.replaceChildren(formatKickOAuthFailure({
        error_code: 'kick_login_failed',
        fail_stage: 'after_callback_return',
        redirect_uri: fallbackRedirect,
      }, fallbackRedirect));
    }
  }

  function setStatus(node, state, text) {
    if (!node) return;
    const cls = state === true ? 'ok' : state === false ? '' : (state || '');
    node.className = `status ${cls}`.trim();
    node.lastElementChild.textContent = text;
  }

  function applyDonofaStatus(dStat, hasKey) {
    const node = $('#donofaState');
    const syncNote = $('#donofaSyncNoteDash');
    lastDonofaStatus = dStat || null;
    if (!hasKey) {
      setStatus(node, '', 'کلید دونوفا ثبت نشده');
      if (syncNote) {
        syncNote.textContent = dStat?.public?.available
          ? 'از صفحه عمومی دونوفا — برای لیست کامل کلید دونوفا رو ثبت کن'
          : 'کلید دونوفا ثبت نشده؛ برای همگام‌سازی دونیت‌ها، کلید را در صفحه اتصال‌ها ثبت کنید.';
      }
      return;
    }
    if (dStat?.status === 'disconnected') {
      setStatus(node, 'down', 'Donofa: قطع');
      if (syncNote) syncNote.textContent = dStat.error ? `خطا: ${dStat.error}` : 'ارتباط با Donofa برقرار نشد.';
    } else if (dStat?.status === 'reconnecting') {
      setStatus(node, 'retry', 'Donofa: در حال اتصال دوباره');
      if (syncNote) syncNote.textContent = dStat.error ? `در حال تلاش دوباره (${dStat.error})` : 'در حال همگام‌سازی با Donofa…';
    } else {
      setStatus(node, 'ok', 'Donofa: وصل');
      if (syncNote) {
        const stale = dStat?.goal_stale ? ' · داده هدف قدیمی است' : '';
        syncNote.textContent = (dStat?.goal_fetched_at
          ? `هدف گرفته‌شده ${ago(dStat.goal_fetched_at)}`
          : (dStat?.last_sync_at ? freshnessText(dStat.last_sync_at) : 'کلید Donofa ذخیره شده است.')) + stale;
      }
    }
  }

  function renderSettingsError(message) {
    const errBox = $('#settingsLoadError');
    const form = $('#settingsForm');
    if (form) form.hidden = true;
    if (!errBox) return;
    errBox.hidden = false;
    errBox.replaceChildren();
    errBox.append(el('span', 'grow', message || 'تنظیمات بارگذاری نشد، دوباره تلاش کنید'));
    const retryBtn = el('button', 'btn sm ghost', 'تلاش دوباره');
    retryBtn.type = 'button';
    retryBtn.addEventListener('click', () => run(boot));
    errBox.append(retryBtn);
  }

  function applyBotPower(enabled) {
    const on = enabled !== false;
    const card = $('#botPowerCard');
    const sw = $('#botMasterSwitch');
    const badge = $('#botPowerBadge');
    const lbl = $('#botPowerLabel');
    const desc = $('#botPowerDesc');
    if (card) card.classList.toggle('off', !on);
    if (sw) sw.checked = on;
    if (badge) badge.className = `status ${on ? 'ok' : 'down'}`;
    if (lbl) lbl.textContent = on ? 'پاتوق‌بات روشن' : 'پاتوق‌بات خاموش';
    if (desc) {
      desc.textContent = on
        ? 'دستورها و پیام‌های خودکار فعال‌اند.'
        : 'هیچ پیام خودکاری ارسال نمی‌شود.';
    }
  }

  function stopDashTgPoll() {
    if (dashTgPollTimer) {
      clearInterval(dashTgPollTimer);
      dashTgPollTimer = 0;
    }
  }

  function renderDashTgQuick(tgState, statusReady = true) {
    const wrap = $('#dashTgQuick');
    const badge = $('#dashTgBadge');
    const note = $('#dashTgNote');
    const acts = $('#dashTgActions');
    if (!wrap || !badge || !acts) return;
    acts.replaceChildren();
    if (demoMode) {
      setStatus(badge, '', 'تلگرام متصل نیست (پیش‌نمایش)');
      if (note) note.textContent = 'در حالت زنده با یک کلیک به ربات تلگرام وصل می‌شوید.';
      const btn = el('a', 'btn sm kick', 'اتصال به تلگرام');
      btn.href = '/connections.html#telegram';
      acts.append(btn);
      return;
    }
    if (!statusReady) {
      setStatus(badge, 'bad', 'ربات تلگرام تنظیم نشده');
      if (note) note.textContent = 'توکن ربات روی سرور پیکربندی نشده است.';
      return;
    }
    if (tgState?.linked) {
      stopDashTgPoll();
      setStatus(badge, 'ok', 'تلگرام متصل است');
      if (note) note.textContent = 'گزارش استریم و اتاق کنترل تلگرام فعال است.';
    } else {
      setStatus(badge, '', 'تلگرام متصل نیست');
      if (note) note.textContent = 'برای اتصال مستقیم، دکمه را بزنید و در تلگرام Start را لمس کنید.';
    }
    const connectBtn = el('button', tgState?.linked ? 'btn sm ghost' : 'btn sm kick', tgState?.linked ? 'اتصال دوباره' : 'اتصال به تلگرام');
    connectBtn.type = 'button';
    connectBtn.addEventListener('click', () => run(async () => {
      connectBtn.disabled = true;
      try {
        const d = await api('/telegram/link', { method: 'POST' });
        const link = el('a', 'btn sm kick dash-tg-open', 'باز کردن در تلگرام');
        link.href = d.url;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        acts.querySelector('.dash-tg-open')?.remove();
        acts.prepend(link);
        setStatus(badge, 'retry', 'در انتظار تایید در تلگرام…');
        if (note) note.textContent = 'در تلگرام دکمه Start را بزنید؛ اتصال خودکار ثبت می‌شود.';
        stopDashTgPoll();
        let tries = 0;
        dashTgPollTimer = setInterval(async () => {
          tries += 1;
          if (tries > 60 || demoMode) { stopDashTgPoll(); return; }
          try {
            const res = await api('/telegram');
            if (res?.linked) {
              stopDashTgPoll();
              toast('تلگرام با موفقیت متصل شد!');
              renderDashTgQuick(res, true);
              loadDashboard().catch(() => {});
            }
          } catch {}
        }, 2500);
        try { link.click(); } catch {}
        toast('لینک اتصال تلگرام ساخته شد');
      } finally {
        connectBtn.disabled = false;
      }
    }));
    acts.append(connectBtn);
  }

  function fillSettings(s) {
    if ($('#settingsLoadError')) $('#settingsLoadError').hidden = true;
    if ($('#settingsForm')) $('#settingsForm').hidden = false;
    prefix = s.prefix || '!';
    $('#setPrefix').value = s.prefix || '!';
    $('#setName').value = s.bot_name || '';
    $('#setGreeting').value = s.greeting || '';
    $('#setBanned').value = (s.banned_words || []).join('، ');
    $('#setStreamers').value = (s.streamer_usernames || []).join('، ');
    $('#setStreamSafe').checked = s.stream_safe === true;
    document.body.classList.toggle('stream-safe', s.stream_safe === true);
    applyBotPower(s.bot_enabled !== false && s.muted !== true);
    const feat = s.features || {};
    if ($('#featGreeting')) $('#featGreeting').checked = feat.greeting !== false;
    if ($('#featFilters')) $('#featFilters').checked = feat.filters !== false;
    if ($('#featTimers')) $('#featTimers').checked = feat.timers !== false;
    if ($('#featDonofa')) $('#featDonofa').checked = feat.donofa_thanks !== false;
    if ($('#featLoyalty')) $('#featLoyalty').checked = feat.loyalty !== false;
    if ($('#featRafflesPolls')) $('#featRafflesPolls').checked = feat.raffles_polls !== false;
    const filters = s.moderation_filters || {};
    $('#filterLinks').checked = !!filters.links;
    $('#allowedDomains').value = (filters.allowed_domains || []).join('، ');
    $('#filterCaps').checked = !!filters.caps;
    $('#filterRepeated').checked = !!filters.repeated;
    $('#filterDuplicates').checked = !!filters.duplicates;
    $('#maxMessageLength').value = filters.max_message_length || 0;
    renderSocialForm(s.social || {});
  }

  // Social accounts: several per platform, first one is the primary.
  // Discord rows round-trip through a form that keeps invite vs username
  // apart: discord.gg/<code> for invites, @<name> for usernames.
  const SOCIAL_PLATFORMS = [
    { key: 'instagram', label: 'اینستاگرام', placeholder: 'نام کاربری اینستاگرام' },
    { key: 'x', label: 'ایکس', placeholder: 'نام کاربری ایکس' },
    { key: 'telegram', label: 'تلگرام', placeholder: 'آیدی کانال یا گروه تلگرام' },
    { key: 'youtube', label: 'یوتیوب', placeholder: 'هندل یوتیوب، مثلاً channelname' },
    { key: 'discord', label: 'دیسکورد', placeholder: 'لینک دعوت سرور (discord.gg/…) یا @نام‌کاربری' },
    { key: 'twitch', label: 'توییچ', placeholder: 'نام کاربری توییچ' },
  ];
  const MAX_SOCIAL_ACCOUNTS = 5;

  function socialAccountsOf(social, key) {
    const raw = social ? social[key] : null;
    const list = Array.isArray(raw) ? raw : raw ? [{ label: '', handle: raw }] : [];
    return list.filter((a) => a && a.handle);
  }

  function socialHandleInputValue(key, account) {
    if (key !== 'discord') return account.handle || '';
    if (account.kind === 'user') {
      return /^\d{5,25}$/.test(account.handle) ? `discord.com/users/${account.handle}` : `@${account.handle}`;
    }
    return `discord.gg/${account.handle}`;
  }

  function socialAccountRow(platform, account) {
    const row = el('div', 'social-account-row');
    row.dataset.platform = platform.key;
    const label = el('input', 'social-account-label');
    label.maxLength = 30;
    label.placeholder = 'برچسب (اختیاری) — مثلاً اصلی';
    label.value = account.label || '';
    label.setAttribute('aria-label', `برچسب حساب ${platform.label}`);
    const handle = el('input', 'social-account-handle ltr');
    handle.maxLength = 120;
    handle.dir = 'ltr';
    handle.autocomplete = 'off';
    handle.placeholder = platform.placeholder;
    handle.value = account.handle ? socialHandleInputValue(platform.key, account) : '';
    handle.setAttribute('aria-label', `حساب ${platform.label}`);
    const remove = actBtn('حذف', () => {
      const block = row.closest('.social-platform');
      row.remove();
      if (block && !block.querySelector('.social-account-row')) {
        block.querySelector('.social-account-rows').append(socialAccountRow(platform, {}));
      }
      refreshSocialAddButtons();
    }, 'danger');
    row.append(label, handle, remove);
    return row;
  }

  function refreshSocialAddButtons() {
    $$('.social-platform').forEach((block) => {
      const add = block.querySelector('.social-add-btn');
      if (add) add.disabled = block.querySelectorAll('.social-account-row').length >= MAX_SOCIAL_ACCOUNTS;
    });
  }

  function renderSocialForm(social) {
    const box = $('#socialAccounts');
    if (!box) return;
    box.replaceChildren();
    SOCIAL_PLATFORMS.forEach((platform) => {
      const block = el('div', 'social-platform');
      block.dataset.platform = platform.key;
      const head = el('div', 'row between');
      head.append(el('b', 'u-fs13', platform.label));
      const add = actBtn('افزودن حساب', () => {
        const rows = block.querySelector('.social-account-rows');
        if (rows.querySelectorAll('.social-account-row').length >= MAX_SOCIAL_ACCOUNTS) return;
        rows.append(socialAccountRow(platform, {}));
        refreshSocialAddButtons();
      });
      add.classList.add('social-add-btn');
      head.append(add);
      const rows = el('div', 'social-account-rows stack');
      const accounts = socialAccountsOf(social, platform.key);
      (accounts.length ? accounts : [{}]).forEach((a) => rows.append(socialAccountRow(platform, a)));
      block.append(head, rows);
      box.append(block);
    });
    refreshSocialAddButtons();
  }

  function collectSocial() {
    const out = {};
    SOCIAL_PLATFORMS.forEach((platform) => {
      out[platform.key] = [];
      $$(`.social-account-row[data-platform="${platform.key}"]`).forEach((row) => {
        const handle = row.querySelector('.social-account-handle').value.trim();
        if (!handle) return;
        out[platform.key].push({
          label: row.querySelector('.social-account-label').value.trim(),
          handle,
        });
      });
    });
    return out;
  }

  function renderPlans(plans, currentId) {
    const box = $('#plans');
    box.replaceChildren();
    plans.forEach((p) => {
      const price = p.priceToman == null ? 'به‌زودی اعلام می‌شود' : p.priceToman === 0 ? 'رایگان' : `${fmt(p.priceToman)} تومان`;
      box.append(line(
        el('span', '', `${p.name}${p.id === currentId ? ' (فعلی)' : ''}`),
        el('span', p.priceToman == null ? 'muted' : 'num', price),
      ));
    });
  }

  // Plan card (batch 7 item 5): current plan, days remaining until expiry
  // (expiry date formatted device-locally via PB.dateText — no fixed
  // timeZone), «بدون تاریخ پایان» for Free / no-expiry, and the one-time
  // verified-streamer free Pro month claim. Owner-only section; the server
  // re-checks eligibility on POST /plan/claim-pro.
  let planState = null;
  function renderPlanState(state) {
    planState = state || null;
    const box = $('#planState');
    const btn = $('#claimProBtn');
    const note = $('#claimProNote');
    if (!box) return;
    box.replaceChildren();
    if (!state) {
      box.append(el('p', 'muted', 'اطلاعات پلن در دسترس نیست.'));
      if (btn) btn.hidden = true;
      if (note) note.textContent = '';
      return;
    }
    const name = state.expired
      ? `${state.plan_name} (منقضی شده — پلن فعلی: ${state.effective_plan_name})`
      : state.effective_plan_name;
    box.append(line(el('span', '', 'پلن فعلی'), el('b', '', name)));
    if (state.expires_at && !state.expired) {
      const days = el('span', 'plan-days', `${toFa(state.days_remaining)} روز مانده`);
      box.append(line(el('span', '', 'مانده تا پایان پلن'), days));
      box.append(line(el('span', '', 'تاریخ پایان'), el('span', '', dateText(state.expires_at))));
    } else if (state.expired) {
      box.append(line(el('span', '', 'تاریخ پایان'), el('span', '', `${dateText(state.expires_at)} — گذشته است`)));
    } else {
      box.append(line(el('span', '', 'تاریخ پایان'), el('span', 'muted', 'بدون تاریخ پایان')));
    }
    const claim = state.claim || {};
    if (btn) btn.hidden = !claim.eligible;
    if (note) {
      note.textContent = claim.eligible
        ? 'استریم شما تایید شده است؛ یک ماه پرو رایگان برای این کانال آماده دریافت است (فقط یک بار).'
        : claim.reason === 'already_claimed'
          ? 'ماه رایگان پرو قبلاً برای این کانال فعال شده است.'
          : claim.reason === 'not_streamed'
            ? 'ماه رایگان پرو پس از تایید اولین استریم این کانال فعال می‌شود.'
            : 'استریمرهایی که استریم‌کردنشان تایید شود، یک ماه پرو رایگان می‌گیرند.';
    }
  }

  function renderGoal(g) {
    // A channel with no goal set (or a missing goal payload) must not throw:
    // render with the default empty goal instead.
    g = g || {};
    const unconfigured = g.source === 'unconfigured' && !g.custom;
    const target = Number(g.target) || 0;
    const cur = Number(g.current) || 0;
    const pct = target > 0 ? Math.min(100, Math.round((cur / target) * 100)) : 0;
    const remain = target > 0 ? Math.max(0, target - cur) : null;
    const remainText = unconfigured ? 'کلید دونوفا ثبت نشده'
      : (remain === null ? 'هدفی تنظیم نشده' : (remain === 0 ? 'هدف تکمیل شد ✓' : `${fmt(remain)} تومان`));
    const meta = $('#goalMeta');
    if (meta) {
      const bits = [];
      if (g.source === 'public') bits.push('از صفحه عمومی دونوفا — برای لیست کامل کلید دونوفا رو ثبت کن');
      if (g.fetched_at) bits.push(`گرفته‌شده ${ago(g.fetched_at)}${g.stale ? ' · قدیمی' : ''}`);
      if (g.scope_mismatch) bits.push('پیشرفت هدف از دونوفاست؛ لیست، آخرین دونیت‌های ثبت‌شده است و جمعش ممکن است با هدف فرق کند');
      meta.textContent = bits.join(' · ');
      meta.hidden = !bits.length;
    }
    $('#goalTitle').textContent = g.title || 'هدف دونیت';
    if (unconfigured) {
      // Explicit no-key state: «—», never a real-looking 0/0.
      ['#goalAmt', '#goalTarget', '#ovGoalAmt', '#ovGoalTarget'].forEach((sel) => {
        const n = $(sel);
        if (n) { n.textContent = '—'; delete n.dataset.v; }
      });
    } else {
      countUp($('#goalAmt'), cur);
      countUp($('#goalTarget'), target);
    }
    $('#goalPct').textContent = !unconfigured && target > 0 ? `${toFa(pct)}٪` : '—';
    ring($('#ringBar'), unconfigured ? 0 : pct);
    if ($('#dashGoalBar')) $('#dashGoalBar').style.width = `${unconfigured ? 0 : pct}%`;
    if ($('#goalRemain')) $('#goalRemain').textContent = remainText;

    if ($('#ovGoalTitle')) $('#ovGoalTitle').textContent = g.title || 'هدف دونیت';
    if (!unconfigured && $('#ovGoalAmt')) countUp($('#ovGoalAmt'), cur);
    if (!unconfigured && $('#ovGoalTarget')) countUp($('#ovGoalTarget'), target);
    if ($('#ovGoalPct')) $('#ovGoalPct').textContent = !unconfigured && target > 0 ? `${toFa(pct)}٪` : '—';
    if ($('#ovGoalBar')) $('#ovGoalBar').style.width = `${unconfigured ? 0 : pct}%`;
    if ($('#ovGoalRemain')) $('#ovGoalRemain').textContent = remainText;
  }

  function renderSetupReminder(setup) {
    const card = $('#setupReminder');
    const chips = $('#dashConnChips');
    // Batch 13: connection/health card only surfaces when something
    // needs attention; a complete setup keeps the overview clean.
    const connCard = $('#dashConnCard');
    if (connCard) connCard.hidden = !setup || !!setup.complete;
    if (chips && setup?.steps) {
      chips.replaceChildren(...setup.steps.map((s) => {
        const chip = el('a', `status ${s.done ? 'ok' : (s.status === 'warn' ? 'retry' : '')}`);
        chip.href = s.href || '/connections.html';
        chip.append(document.createElement('i'), el('span', '', `${s.title}: ${s.done ? 'متصل' : 'در انتظار'}`));
        return chip;
      }));
    }
    if (!card) return;
    if (!setup || setup.complete) {
      card.hidden = true;
      return;
    }
    card.hidden = false;
    const pct = Number(setup.percent) || 0;
    if ($('#setupPct')) $('#setupPct').textContent = `${toFa(pct)}٪`;
    ring($('#setupRingBar'), pct);
    if ($('#setupNextText')) {
      $('#setupNextText').textContent = `${toFa(setup.completedCount)} از ${toFa(setup.totalCount)} مرحله انجام شده — گام بعدی: ${setup.nextStep?.title || 'تکمیل اتصال‌ها'}`;
    }
    if ($('#setupJumpBtn') && setup.nextStep?.href) {
      $('#setupJumpBtn').href = setup.nextStep.href;
      $('#setupJumpBtn').textContent = setup.nextStep.cta || 'انجام گام بعدی';
    }
  }

  function renderCounters(c, donationsSource) {
    // Public-fallback counters are sums of the latest slice only — the
    // KPI labels must say so instead of implying an all-time total.
    const donLabels = {
      donations_count: donationsSource === 'public' ? 'تعداد دونیت (آخرین‌ها)' : 'تعداد دونیت',
      donations_total: donationsSource === 'public' ? 'جمع آخرین دونیت‌ها (تومان)' : 'جمع دونیت (تومان)',
    };
    Object.entries(donLabels).forEach(([k, label]) => {
      const small = $(`[data-k="${k}"]`)?.closest('.kpi')?.querySelector('small');
      if (small) small.textContent = label;
      const kpi = $(`[data-k="${k}"]`)?.closest('.kpi');
      if (kpi) kpi.title = donationsSource === 'public'
        ? 'از صفحه عمومی دونوفا — فقط آخرین دونیت‌های نمایش‌داده‌شده؛ برای آمار کامل کلید دونوفا رو ثبت کن'
        : '';
    });
    $$('[data-k]').forEach((n) => {
      const val = c[n.dataset.k];
      if (val === null || val === undefined) {
        n.textContent = '—';
        delete n.dataset.v;
        return;
      }
      countUp(n, val);
    });
    // Kick followers freshness: when the poller last really fetched it.
    const fk = $('[data-k="followers_count"]')?.closest('.kpi');
    if (fk) {
      fk.title = c.followers_updated_at
        ? `فالوئرهای کانال — آمار گرفته‌شده ${ago(c.followers_updated_at)}`
        : 'فالوئرهای کانال هنوز از سرویس پخش گرفته نشده است';
    }
    const lb = $('#liveBtn');
    if (lb) lb.hidden = !c.live;
  }

  // ---- Song queue (batch 12) ----
  let songView = null;
  const songDur = (sec) => {
    const s = Number(sec) || 0;
    if (!s) return '';
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  };
  function songRow(s, acts) {
    const row = el('div', 'song-row');
    const img = el('img');
    img.src = s.thumbnail || '';
    img.alt = '';
    img.loading = 'lazy';
    const meta = el('div', 'song-meta');
    meta.append(el('b', '', s.title || ''));
    meta.append(el('span', '', [s.channel_title, songDur(s.duration_sec),
      s.requested_by ? `درخواست @${s.requested_by}` : ''].filter(Boolean).join(' · ')));
    row.append(img, meta);
    if (acts) row.append(acts);
    return row;
  }
  function renderSongs(view) {
    if (!view || Array.isArray(view)) view = { queue: [], history: [], current: null, settings: {}, paused: false, volume: 80 };
    songView = view;
    const cfg = view.settings || {};
    $$('#songModeSeg button').forEach((b) => b.classList.toggle('on', b.dataset.mode === cfg.mode));
    const now = $('#songNow');
    if (now) {
      now.replaceChildren();
      if (view.current) {
        const card = el('div', 'song-now');
        const img = el('img'); img.src = view.current.thumbnail || ''; img.alt = '';
        const meta = el('div', 'song-meta');
        meta.append(el('small', '', view.paused ? 'متوقف شده' : 'در حال پخش'));
        meta.append(el('b', '', view.current.title || ''));
        meta.append(el('span', '', [view.current.channel_title, songDur(view.current.duration_sec),
          view.current.requested_by ? `درخواست @${view.current.requested_by}` : '',
          view.skip_votes ? `رأی رد: ${toFa(view.skip_votes)}/${toFa(cfg.skip_votes_needed || 3)}` : '',
        ].filter(Boolean).join(' · ')));
        card.append(img, meta);
        now.append(card);
      } else {
        empty(now, { icon: 'music', title: 'آهنگی در حال پخش نیست', note: cfg.mode === 'off'
          ? 'پخش آهنگ خاموش است؛ از بالا روشنش کن.'
          : 'با !آهنگ در چت یا جست‌وجوی همین صفحه آهنگ اضافه کن.' });
      }
    }
    const pauseBtn = $('#songPauseBtn');
    if (pauseBtn) pauseBtn.textContent = view.paused ? 'ادامه' : 'توقف';
    const vol = $('#songVolume');
    if (vol && document.activeElement !== vol) vol.value = view.volume ?? 80;
    const box = $('#songList');
    if (box) {
      box.replaceChildren();
      if (!view.queue.length) {
        empty(box, { icon: 'music', title: 'صف خالی است', note: 'آهنگ بعدی اینجا می‌نشیند.' });
      } else {
        view.queue.forEach((s, i) => {
          const acts = el('div', 'row');
          const move = (dir) => async () => {
            const ids = view.queue.map((q) => q.id);
            const j = i + dir;
            if (j < 0 || j >= ids.length) return;
            [ids[i], ids[j]] = [ids[j], ids[i]];
            const r = await api('/songs/reorder', { method: 'POST', body: { ids } });
            renderSongs(r.view);
          };
          acts.append(actBtn('▲', move(-1)), actBtn('▼', move(1)),
            actBtn('حذف', async () => {
              const r = await api(`/songs/${s.id}/remove`, { method: 'POST', body: {} });
              renderSongs(r.view);
            }));
          box.append(songRow(s, acts));
        });
      }
    }
    const hist = $('#songHistory');
    if (hist) {
      hist.replaceChildren();
      if (!view.history?.length) hist.append(el('p', 'muted u-fs12', 'هنوز آهنگی پخش نشده است.'));
      else view.history.slice(0, 10).forEach((s) => hist.append(songRow(s)));
    }
    // Settings form mirrors the server values (unless being edited).
    if (!$('#songSettingsForm')?.contains(document.activeElement)) {
      if ($('#songMaxMin')) $('#songMaxMin').value = Math.round((cfg.max_duration_sec || 600) / 60);
      if ($('#songQueueCap')) $('#songQueueCap').value = cfg.queue_cap ?? 50;
      if ($('#songPerUser')) $('#songPerUser').value = cfg.per_user_limit ?? 3;
      if ($('#songCooldown')) $('#songCooldown').value = cfg.user_cooldown_sec ?? 30;
      if ($('#songSkipVotes')) $('#songSkipVotes').value = cfg.skip_votes_needed ?? 3;
      if ($('#songShowCard')) $('#songShowCard').checked = cfg.show_card !== false;
      if ($('#songCardPos')) $('#songCardPos').value = cfg.card_position || 'bottom-right';
      if ($('#songVideoVisible')) $('#songVideoVisible').checked = !!cfg.video_visible;
    }
    syncSitePlayer(view);
  }

  // Site player: claims playback like the Browser Source does; only
  // one of them actually plays. Starts when mode allows 'site'.
  const sitePlayerId = `site-${Math.random().toString(36).slice(2, 10)}`;
  let siteYt = null;
  let siteYtReady = false;
  let sitePlayingId = null;
  let siteClaimed = false;
  let siteTimer = null;
  function ensureYtApi() {
    if (window.YT?.Player || document.getElementById('ytApiScript')) return;
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => { prev?.(); initSiteYt(); };
    const s = document.createElement('script');
    s.id = 'ytApiScript';
    s.src = 'https://www.youtube.com/iframe_api';
    document.head.append(s);
  }
  function initSiteYt() {
    if (siteYt || !window.YT?.Player) return;
    siteYt = new YT.Player('songYt', {
      width: '640', height: '360',
      playerVars: { autoplay: 0, rel: 0, playsinline: 1 },
      events: {
        onReady: () => { siteYtReady = true; claimSitePlayer(); },
        onStateChange: (e) => { if (e.data === YT.PlayerState.ENDED && sitePlayingId) siteEnded(false); },
        onError: () => { if (sitePlayingId) siteEnded(true); },
      },
    });
  }
  async function siteEnded(errored) {
    const songId = sitePlayingId;
    sitePlayingId = null;
    try {
      const r = await api('/songs/player/ended', { method: 'POST', body: { player_id: sitePlayerId, song_id: songId, error: !!errored } });
      if (r.view) renderSongs(r.view);
    } catch {}
  }
  async function claimSitePlayer() {
    if (demoMode) return;
    try {
      const r = await api('/songs/player/claim', { method: 'POST', body: { player_id: sitePlayerId } });
      siteClaimed = !!r.claimed;
      const st = $('#songPlayerState');
      if (st) st.textContent = siteClaimed ? ''
        : r.reason === 'mode' ? 'حالت پخش روی Browser Source است؛ پخش‌کننده سایت غیرفعال است.'
        : r.reason === 'off' ? 'پخش آهنگ خاموش است.'
        : 'پخش‌کننده دیگری (OBS) فعال است؛ این نسخه آماده‌باش است.';
      if (r.view) { songView = r.view; syncSitePlayer(r.view, true); }
    } catch {}
  }
  function syncSitePlayer(view, fromClaim = false) {
    const mode = view.settings?.mode;
    const wrap = $('#songSitePlayer');
    const active = mode === 'site' || mode === 'both';
    if (wrap) wrap.hidden = !active;
    if (!active) {
      if (siteTimer) { clearInterval(siteTimer); siteTimer = null; }
      if (sitePlayingId && siteYtReady) { try { siteYt.stopVideo(); } catch {} sitePlayingId = null; }
      return;
    }
    ensureYtApi();
    if (window.YT?.Player) initSiteYt();
    if (!siteTimer) siteTimer = setInterval(claimSitePlayer, 4000);
    if (!fromClaim) claimSitePlayer();
    if (!siteYtReady || !siteYt) return;
    const cur = view.current;
    if (!siteClaimed || !cur?.video_id) {
      if (sitePlayingId) { try { siteYt.stopVideo(); } catch {} sitePlayingId = null; }
      return;
    }
    if (sitePlayingId !== cur.id) {
      sitePlayingId = cur.id;
      siteYt.loadVideoById(cur.video_id);
      siteYt.setVolume(view.volume ?? 80);
      if (view.paused) setTimeout(() => { try { siteYt.pauseVideo(); } catch {} }, 600);
      return;
    }
    siteYt.setVolume(view.volume ?? 80);
    const state = siteYt.getPlayerState();
    if (view.paused && state === YT.PlayerState.PLAYING) siteYt.pauseVideo();
    if (!view.paused && state === YT.PlayerState.PAUSED) siteYt.playVideo();
  }

  async function loadDashboard() {
    const d = await api('/dashboard');
    renderCounters(d.counters, d.donations_source);
    renderSetupReminder(d.setup);
    if ($('#dashUpdated')) $('#dashUpdated').textContent = freshnessText(d.fetched_at || Date.now());
    if (d.donofa_status) applyDonofaStatus(d.donofa_status, d.donofa_status.configured);

    const lb = $('#leaderboard');
    lb.replaceChildren();
    d.leaderboard.forEach((u, i) => {
      const person = el('div', 'leader-person');
      person.append(
        el('b', '', `${toFa(i + 1)}. ${u.username}`),
        el('small', '', `سطح ${toFa(u.level || 1)} · XP ${toFa(u.experience || 0)} · استریک ${toFa(u.streak_days || 0)} شب · بلیت تماشا ${toFa(u.watch_tickets || 0)} · تماشا ${toFa(u.watch_minutes || 0)} دقیقه`),
      );
      lb.append(line(person, el('span', 'num', `${fmt(u.points)} امتیاز`)));
    });
    empty(lb, { icon: 'trophy', title: 'هنوز کسی امتیاز نگرفته', note: 'با شروع گفتگو در چت کانال، امتیاز بینندگان ثبت می‌شود.' });

    const ret = $('#returning');
    ret.replaceChildren();
    d.returning.forEach((u) => ret.append(line(el('span', '', u.username), el('small', '', ago(u.returned_at)))));
    empty(ret, { icon: 'users', title: 'کسی در ۲۴ ساعت اخیر برنگشته', note: 'بینندگانی که پس از غیبت دوباره در چت فعال شوند اینجا می‌آیند.' });

    const ab = $('#absent');
    ab.replaceChildren();
    d.absent.forEach((u) => ab.append(line(el('span', '', u.username), el('small', '', ago(u.last_seen)))));
    empty(ab, { icon: 'users', title: 'بینندهٔ غایبی نیست', note: 'افرادی که بیش از ۳ روز پیام نداده‌اند اینجا فهرست می‌شوند.' });

    lastDonationsSource = d.donations_source || null;
    const dons = $('#donationsList');
    dons.replaceChildren();
    if (d.donations_source === 'public' && d.donations.length) {
      dons.append(el('small', 'muted donofa-source-note', 'از صفحه عمومی دونوفا — برای لیست کامل کلید دونوفا رو ثبت کن'));
    }
    d.donations.forEach((x) => dons.append(donationCard(x)));
    empty(dons, d.donations_source === 'unconfigured' ? {
      icon: 'heart',
      title: 'کلید دونوفا ثبت نشده',
      note: 'بدون کلید، لیست دونیت‌ها در دسترس نیست. کلید Donofa را در صفحه اتصال‌ها ثبت کنید.',
      ctaText: 'ثبت کلید Donofa',
      ctaHref: '/connections.html#donofa',
    } : {
      icon: 'heart',
      title: 'هنوز دونیتی ثبت نشده',
      note: 'دونیت‌ها از سرویس Donofa با کلید کانال شما دریافت می‌شوند.',
      ctaText: 'بررسی اتصال Donofa',
      ctaHref: '/connections.html',
    });

    // Batch 10: top donators come from our own donations table with a
    // 3/5/10 + period selector (loadTopDonators). The Donofa public-page
    // note stays under the list when that is the only source.
    const topNote = $('#top');
    if (topNote) {
      topNote.replaceChildren();
      if (d.top_source === 'public') {
        topNote.append(el('small', 'muted donofa-source-note', 'برای لیست کامل حامیان، کلید دونوفا رو ثبت کن'));
      } else if (d.donofa_status && !d.donofa_status.configured) {
        topNote.append(el('small', 'muted donofa-source-note', 'کلید دونوفا ثبت نشده — برترین حامیان با ثبت کلید کامل می‌شود.'));
      }
    }
    loadTopDonators();

    renderDashEvents(d.events || []);
    renderGoal(d.goal);
    renderSongs(d.songs);
    // Batch 19: never flash null stats over numbers already on screen —
    // /dashboard carries no counts, /social/stats does.
    const haveStats = (lastSocialList || []).some((n) => (n.accounts || []).some((a) => a.stats_available));
    if (!haveStats) renderSocial(d.social || []);
    if (!demoMode && (d.social || []).some((n) => (n.accounts || []).length || n.handle)) {
      loadSocialStats();
    }
    renderMonitor(d.monitor || null);
    if (d.quota) $('#quota').textContent = `${toFa(d.quota.used)} از ${toFa(d.quota.limit)} پیام امروز`;
  }

  async function loadCommands() {
    const q = $('#cmdSearch').value.trim();
    const d = await api(`/commands?q=${encodeURIComponent(q)}`);
    const list = $('#cmdList');
    list.replaceChildren();
    const roleNames = { all: 'همه', subscriber: 'ساب', vip: 'VIP', moderator: 'ماد', broadcaster: 'استریمر' };
    d.items.forEach((c) => {
      const info = el('div', '');
      info.append(
        el('b', 'ltr', `${prefix}${c.name}${c.aliases.length ? ` (${c.aliases.map((alias) => `${prefix}${alias}`).join('، ')})` : ''}`),
        el('div', 'muted', c.response),
        el('small', 'num', `کول‌داون ${toFa(c.cooldown_sec)} ثانیه · هر کاربر ${toFa(c.user_cooldown_sec)} ثانیه · ${roleNames[c.required_role] || 'همه'} · ${toFa(c.uses)} بار${c.live_only ? ' · فقط هنگام پخش' : ''}`),
      );
      const sw = toggle(c.enabled, (on) => api(`/commands/${c.id}`, { method: 'PATCH', body: { enabled: on } }));
      const acts = el('div', 'row');
      acts.append(sw, actBtn('ویرایش', () => editCommand(c)), actBtn('حذف', async () => {
        if (!confirm('این دستور حذف شود؟')) return;
        await api(`/commands/${c.id}`, { method: 'DELETE' });
        if (editingCommandId === c.id) resetCommandForm();
        await loadCommands();
      }, 'danger'));
      const row = el('div', 'lrow');
      row.append(info, acts);
      list.append(row);
    });
    empty(list, {
      icon: 'terminal',
      title: q ? 'دستوری با این جست‌وجو پیدا نشد' : 'هنوز دستوری ثبت نشده',
      note: 'از فرم کنار می‌توانید اولین دستور سفارشی کانال خودتان را بسازید.',
    });
  }

  function renderBuiltins(items) {
    const box = $('#builtinList');
    if (!box) return;
    const q = ($('#builtinSearch')?.value || '').trim().toLowerCase();
    const roleLabels = { all: 'همه', subscriber: 'ساب', vip: 'VIP', moderator: 'ماد', broadcaster: 'استریمر' };
    const filtered = (items || []).filter((b) => !q || `${b.name} ${(b.aliases || []).join(' ')} ${b.description} ${b.category}`.toLowerCase().includes(q));
    box.replaceChildren();
    if (!filtered.length) {
      empty(box, { icon: 'terminal', title: 'دستور داخلی پیدا نشد', note: 'عبارت جست‌وجو را تغییر دهید.' });
      return;
    }
    filtered.forEach((b) => {
      const card = el('div', 'builtin-card');
      const top = el('div', 'row between');
      top.append(
        el('b', 'ltr', `${b.prefix || prefix}${b.name}`),
        el('span', 'chip', b.category),
      );
      const sw = toggle(b.enabled, async (on) => {
        if (demoMode) { b.enabled = on; toast('تغییر در پیش‌نمایش ثبت شد'); return; }
        await api(`/commands/builtins/${encodeURIComponent(b.key)}`, { method: 'PUT', body: { enabled: on } });
        b.enabled = on;
        toast(`${b.prefix || prefix}${b.name} ${on ? 'روشن' : 'خاموش'} شد`);
      });
      const ctrl = el('div', 'row between');
      const roleSel = el('select', 'u-w-auto');
      roleSel.setAttribute('aria-label', `دسترسی ${b.name}`);
      Object.entries(roleLabels).forEach(([val, label]) => {
        const opt = el('option', '', label);
        opt.value = val;
        if ((b.required_role || 'all') === val) opt.selected = true;
        roleSel.append(opt);
      });
      roleSel.addEventListener('change', () => run(async () => {
        if (demoMode) { b.required_role = roleSel.value; toast('تغییر دسترسی در پیش‌نمایش ثبت شد'); return; }
        await api(`/commands/builtins/${encodeURIComponent(b.key)}`, { method: 'PUT', body: { required_role: roleSel.value } });
        b.required_role = roleSel.value;
        toast('دسترسی دستور ذخیره شد');
      }));
      ctrl.append(roleSel, sw);
      card.append(top, el('small', 'muted', b.description), el('small', 'ltr muted', `نمونه: ${b.example}`), ctrl);
      box.append(card);
    });
  }

  async function loadBuiltins() {
    if (demoMode) {
      builtinCache = [
        { key: 'weather', name: 'هوا', category: 'نرخ و آب‌وهوا', description: 'وضعیت آب‌وهوای شهر دلخواه', example: '!هوا تهران', enabled: true, required_role: 'all' },
        { key: 'fx', name: 'ارز', category: 'نرخ و آب‌وهوا', description: 'خلاصه نرخ لحظه‌ای دلار، یورو و سکه', example: '!ارز', enabled: true, required_role: 'all' },
        { key: 'usd', name: 'دلار', category: 'نرخ و آب‌وهوا', description: 'نرخ لحظه‌ای دلار (تومان) از منبع بازار', example: '!دلار', enabled: true, required_role: 'all' },
        { key: 'eur', name: 'یورو', category: 'نرخ و آب‌وهوا', description: 'نرخ لحظه‌ای یورو (تومان)', example: '!یورو', enabled: true, required_role: 'all' },
        { key: 'coin', name: 'سکه', category: 'نرخ و آب‌وهوا', description: 'نرخ سکه امامی و طلای ۱۸ عیار', example: '!سکه', enabled: true, required_role: 'all' },
        { key: 'gold', name: 'طلا', category: 'نرخ و آب‌وهوا', description: 'نرخ لحظه‌ای گرم طلای ۱۸ عیار (تومان)', example: '!طلا', enabled: true, required_role: 'all' },
        { key: 'time', name: 'ساعت', category: 'نرخ و آب‌وهوا', description: 'ساعت فعلی ایران به وقت تهران', example: '!ساعت', enabled: true, required_role: 'all' },
        { key: 'date', name: 'تاریخ', category: 'نرخ و آب‌وهوا', description: 'تاریخ شمسی امروز', example: '!تاریخ', enabled: true, required_role: 'all' },
        { key: 'points', name: 'امتیاز', category: 'وفاداری', description: 'امتیاز و استریک بیننده', example: '!امتیاز', enabled: true, required_role: 'all' },
        { key: 'rank', name: 'رتبه', category: 'وفاداری', description: 'جایگاه فعلی شما در جدول امتیازهای کانال', example: '!رتبه', enabled: true, required_role: 'all' },
        { key: 'watchtime', name: 'تماشا', category: 'وفاداری', description: 'تخمین حضور فعال در چت استریم', example: '!تماشا', enabled: true, required_role: 'all' },
        { key: 'status', name: 'وضعیت', category: 'استریم', description: 'وضعیت آنلاین/آفلاین، عنوان، کتگوری و بینندگان', example: '!وضعیت', enabled: true, required_role: 'all' },
        { key: 'goal', name: 'هدف', category: 'استریم', description: 'پیشرفت فعلی هدف دونیت کانال', example: '!هدف', enabled: true, required_role: 'all' },
        { key: 'donate', name: 'دونیت', category: 'استریم', description: 'اطلاعات حمایت مالی و پیشرفت هدف', example: '!دونیت', enabled: true, required_role: 'all' },
        { key: 'clip', name: 'کلیپ', category: 'استریم', description: 'نشانی کانال و ثبت لحظه برای ساخت کلیپ', example: '!کلیپ', enabled: true, required_role: 'all' },
        { key: 'timer', name: 'تایمر', category: 'ابزار', description: 'یادآور خودکار در چت پس از N دقیقه', example: '!تایمر 5 استراحت کوتاه', enabled: true, required_role: 'moderator' },
        { key: 'shoutout', name: 'so', category: 'استریم', description: 'معرفی یک استریمر دیگر در چت با پیوند کانالش', example: '!so @username', enabled: true, required_role: 'moderator' },
        { key: 'enter', name: 'شرکت', category: 'تعامل و سرگرمی', description: 'ثبت‌نام در قرعه‌کشی فعال کانال', example: '!شرکت', enabled: true, required_role: 'all' },
        { key: 'vote', name: 'رای', category: 'تعامل و سرگرمی', description: 'ثبت رأی در نظرسنجی زنده', example: '!رای 1', enabled: true, required_role: 'all' },
        { key: 'rafflecmd', name: 'قرعه‌کشی', category: 'تعامل و سرگرمی', description: 'وضعیت یا مدیریت قرعه‌کشی زنده', example: '!قرعه‌کشی', enabled: true, required_role: 'all' },
        { key: 'pollcmd', name: 'نظرسنجی', category: 'تعامل و سرگرمی', description: 'وضعیت یا ساخت نظرسنجی زنده', example: '!نظرسنجی', enabled: true, required_role: 'all' },
        { key: 'guess', name: 'حدس', category: 'تعامل و سرگرمی', description: 'بازی حدس عدد بین ۱ تا ۱۰۰', example: '!حدس 42', enabled: true, required_role: 'all' },
        { key: 'poem', name: 'شعر', category: 'تعامل و سرگرمی', description: 'یک بیت شعر فارسی تصادفی', example: '!شعر', enabled: true, required_role: 'all' },
        { key: 'fortune', name: 'فال', category: 'تعامل و سرگرمی', description: 'فال و پیام تصادفی برای حال‌وهوای چت', example: '!فال', enabled: true, required_role: 'all' },
        { key: 'luck', name: 'شانس', category: 'تعامل و سرگرمی', description: 'درصد شانس امروز شما در استریم', example: '!شانس', enabled: true, required_role: 'all' },
        { key: 'quote', name: 'نقل‌قول', category: 'تعامل و سرگرمی', description: 'جمله و نقل‌قول تصادفی', example: '!نقل‌قول', enabled: true, required_role: 'all' },
        { key: '8ball', name: '8ball', category: 'تعامل و سرگرمی', description: 'پاسخ تصادفی به سؤال بله/خیر', example: '!8ball امشب می‌بریم؟', enabled: true, required_role: 'all' },
        { key: 'joke', name: 'جوک', category: 'تعامل و سرگرمی', description: 'جوک و لطیفه تصادفی استریم', example: '!لطیفه', enabled: true, required_role: 'all' },
        { key: 'riddle', name: 'معما', category: 'تعامل و سرگرمی', description: 'طرح معما و پاسخ با !معما جواب', example: '!معما', enabled: true, required_role: 'all' },
      ];
      renderBuiltins(builtinCache);
      return;
    }
    const d = await api('/commands/builtins');
    builtinCache = d.items || [];
    renderBuiltins(builtinCache);
  }

  async function loadTimers() {
    const d = await api('/timers');
    const list = $('#timerList');
    list.replaceChildren();
    d.items.forEach((t) => {
      const info = el('div', '');
      info.append(
        el('b', '', t.name),
        el('div', 'muted', t.message),
        el('small', 'num', `هر ${toFa(Math.round(t.interval_sec / 60))} دقیقه`),
      );
      const acts = el('div', 'row');
      acts.append(
        toggle(t.enabled, (on) => api(`/timers/${t.id}`, { method: 'PATCH', body: { enabled: on } })),
        actBtn('ویرایش', () => editTimer(t)),
        actBtn('حذف', async () => {
          if (!confirm(`تایمر «${t.name}» حذف شود؟`)) return;
          await api(`/timers/${t.id}`, { method: 'DELETE' });
          if (editingTimerId === t.id) resetTimerForm();
          await loadTimers();
        }, 'danger'),
      );
      const row = el('div', 'lrow');
      row.append(info, acts);
      list.append(row);
    });
    empty(list, {
      icon: 'clock',
      title: 'هنوز تایمری ثبت نشده',
      note: `تایمرها فقط هنگام زنده‌بودن استریم پیام می‌فرستند (سقف پلن: ${toFa(d.limit)}).`,
    });
  }

  async function loadRewards() {
    const data = await api('/rewards');
    const items = $('#rewardList');
    items.replaceChildren();
    data.items.forEach((item) => {
      const info = el('div', '');
      info.append(
        el('b', '', `${item.name} · ${fmt(item.cost_points)} امتیاز`),
        el('div', 'muted', item.description || 'بدون توضیحات'),
        el('small', 'muted', item.enabled ? 'فعال' : 'خاموش'),
      );
      const acts = el('div', 'row');
      acts.append(
        toggle(item.enabled, async (enabled) => {
          await api(`/rewards/${item.id}`, { method: 'PATCH', body: { enabled } });
          await loadRewards();
        }),
        actBtn('ویرایش', () => editReward(item)),
      );
      const row = el('div', 'lrow');
      row.append(info, acts);
      items.append(row);
    });
    empty(items, { icon: 'trophy', title: 'هنوز جایزه‌ای ثبت نشده است', note: 'جایزه‌های امتیازی را از فرم زیر بسازید تا بینندگان با !buy درخواست دهند.' });

    const redemptions = $('#redemptionList');
    redemptions.replaceChildren();
    data.redemptions.forEach((redemption) => {
      const info = el('div', '');
      info.append(
        el('b', '', `${redemption.username} · ${redemption.reward_name}`),
        el('small', 'muted', `${fmt(redemption.cost_points)} امتیاز · ${redemption.status}`),
      );
      const acts = el('div', 'row');
      if (redemption.status === 'pending') {
        acts.append(
          actBtn('تحویل شد', async () => {
            await api(`/rewards/redemptions/${redemption.id}/status`, { method: 'POST', body: { status: 'fulfilled' } });
            await loadRewards();
          }),
          actBtn('لغو و بازپرداخت', async () => {
            if (!confirm(`خرید «${redemption.reward_name}» برای ${redemption.username} لغو و امتیاز بازپرداخت شود؟`)) return;
            await api(`/rewards/redemptions/${redemption.id}/status`, { method: 'POST', body: { status: 'cancelled' } });
            await loadRewards();
          }, 'danger'),
        );
      }
      const row = el('div', 'lrow');
      row.append(info, acts);
      redemptions.append(row);
    });
    empty(redemptions, { icon: 'trophy', title: 'درخواست خریدی نیست', note: 'درخواست‌های خرید با امتیاز چت اینجا برای تحویل دستی می‌آیند.' });
  }

  // ---------- Kick channel points (batch 8) ----------
  let cpData = null;
  let editingCpRewardId = null;
  let dashRole = 'owner';

  function demoChannelPoints() {
    const now = Date.now();
    return {
      demo: true, scope_ok: true, scope_read: true, scope_write: true, guidance: null, error: null,
      fetched_at: now,
      rewards: [
        { id: 'demo-reward-1', title: 'هایدریت (نمایشی)', description: 'یک لیوان آب بخور', cost: 500, enabled: true, is_paused: false, background_color: '#B5F23D', is_user_input_required: false, should_redemptions_skip_request_queue: false, can_manage: true, sound: 'ding' },
        { id: 'demo-reward-2', title: 'انتخاب آهنگ بعدی (نمایشی)', description: 'نام آهنگ را بنویس', cost: 2500, enabled: true, is_paused: false, background_color: '#60A5FA', is_user_input_required: true, should_redemptions_skip_request_queue: false, can_manage: true, sound: null },
        { id: 'demo-reward-3', title: 'هایلایت لحظه (نمایشی)', description: '', cost: 10000, enabled: false, is_paused: false, background_color: '#C084FC', is_user_input_required: false, should_redemptions_skip_request_queue: true, can_manage: true, sound: null },
      ],
      pending: [
        { id: 'demo-redemption-1', reward_id: 'demo-reward-2', reward_title: 'انتخاب آهنگ بعدی (نمایشی)', username: 'DemoViewer', input: 'آهنگ نمونه‌ی نمایشی', status: 'pending', redeemed_at: now - 4 * 60e3 },
        { id: 'demo-redemption-2', reward_id: 'demo-reward-1', reward_title: 'هایدریت (نمایشی)', username: 'SampleFan', input: '', status: 'pending', redeemed_at: now - 12 * 60e3 },
      ],
      recent: [
        { id: 'demo-redemption-3', reward_id: 'demo-reward-1', reward_title: 'هایدریت (نمایشی)', username: 'DemoViewer', input: '', status: 'accepted', redeemed_at: now - 42 * 60e3 },
      ],
      stats: {
        today: 7, week: 23, pending_stored: 2,
        top_rewards: [{ title: 'هایدریت (نمایشی)', n: 11 }, { title: 'انتخاب آهنگ بعدی (نمایشی)', n: 8 }],
        top_redeemers: [{ username: 'DemoViewer', n: 5 }, { username: 'SampleFan', n: 4 }],
      },
      sounds: { 'demo-reward-1': 'ding' },
      actions: { 'demo-reward-1': { version: 1, trigger: 'arrival', gap_ms: 800, steps: [
        { id: 's1', type: 'sound', enabled: true, delay_ms: 0, duration_ms: 3000, volume: 0.9, position: 'center', size: 'md', animation_in: 'pop', animation_out: 'fade', source: { kind: 'builtin', value: 'ding' }, template: '', style: { font_size: 40, color: '#FFFFFF', outline_color: '#0B0D10', outline_width: 3, bg: '#0B0D10' }, url: '' },
        { id: 's2', type: 'text', enabled: true, delay_ms: 200, duration_ms: 5000, volume: 0.9, position: 'center', size: 'md', animation_in: 'pop', animation_out: 'fade', source: null, template: '{user} جایزه‌ی {reward} را گرفت!', style: { font_size: 44, color: '#B5F23D', outline_color: '#0B0D10', outline_width: 4, bg: '#0B0D10' }, url: '' },
      ] } },
      action_runs: [],
    };
  }

  const CP_SOUND_OPTIONS = [
    ['', 'بدون صدا'], ['ding', 'دینگ'], ['pop', 'پاپ'], ['coin', 'سکه'],
    ['fanfare', 'فانفار'], ['alert', 'هشدار'], ['chime', 'زنگوله'],
  ];
  const CP_STATUS_FA = { pending: 'در صف', accepted: 'تأییدشده', rejected: 'ردشده' };

  function resetCpForm() {
    editingCpRewardId = null;
    $('#cpForm')?.reset();
    if ($('#cpColor')) $('#cpColor').value = '#B5F23D';
    if ($('#cpEnabled')) $('#cpEnabled').checked = true;
    if ($('#cpFormTitle')) $('#cpFormTitle').textContent = 'ساخت جایزه‌ی چنل‌پوینت';
    if ($('#cpSubmit')) $('#cpSubmit').textContent = 'ساخت جایزه';
    if ($('#cpCancel')) $('#cpCancel').hidden = true;
  }

  function editCpReward(r) {
    editingCpRewardId = r.id;
    $('#cpTitle').value = r.title || '';
    $('#cpDescription').value = r.description || '';
    $('#cpCost').value = r.cost ?? '';
    $('#cpColor').value = r.background_color || '#B5F23D';
    $('#cpInputRequired').checked = !!r.is_user_input_required;
    $('#cpSkipQueue').checked = !!r.should_redemptions_skip_request_queue;
    $('#cpEnabled').checked = r.enabled !== false;
    $('#cpFormTitle').textContent = `ویرایش «${r.title}»`;
    $('#cpSubmit').textContent = 'ذخیره تغییرات';
    $('#cpCancel').hidden = false;
    location.hash = 'channelpoints';
    $('#cpTitle').focus({ preventScroll: true });
  }

  async function decideCp(redemption, decision) {
    if (demoMode) {
      cpData.pending = cpData.pending.filter((x) => x.id !== redemption.id);
      cpData.recent = [{ ...redemption, status: decision === 'accept' ? 'accepted' : 'rejected' }, ...cpData.recent];
      renderChannelPoints(cpData);
      toast(decision === 'accept' ? 'درخواست در پیش‌نمایش تأیید شد' : 'درخواست در پیش‌نمایش رد شد');
      return;
    }
    if (decision === 'reject' && !confirm(`درخواست «${redemption.reward_title}» از ${redemption.username} رد شود؟ چنل‌پوینت‌ها به بیننده برمی‌گردد.`)) return;
    await api(`/channel-points/redemptions/${encodeURIComponent(redemption.id)}/${decision}`, { method: 'POST' });
    toast(decision === 'accept' ? 'درخواست تأیید شد' : 'درخواست رد شد و امتیاز برگشت');
    await loadChannelPoints();
  }

  function renderChannelPoints(d) {
    cpData = d;
    const banner = $('#cpScopeBanner');
    const errBox = $('#cpError');
    const statsBox = $('#cpStats');
    const queue = $('#cpQueue');
    const list = $('#cpRewardList');
    const recent = $('#cpRecent');
    if (!queue || !list) return;

    if (banner) {
      banner.hidden = !!d.scope_ok;
      banner.replaceChildren();
      if (!d.scope_ok) {
        banner.append(el('b', '', 'دسترسی چنل‌پوینت هنوز فعال نیست. '));
        banner.append(document.createTextNode(
          'برای فعال‌شدن همه قابلیت‌ها یک بار دوباره وارد شو؛ ورود از اول با دسترسی کامل است و دیگر نیازی به ورود جدا برای هر قابلیت نیست.',
        ));
        const a = el('a', 'btn sm', 'ورود دوباره');
        a.href = '/auth/kick/start?role=streamer';
        banner.append(el('div', 'u-mt10'), a);
      }
    }
    if (errBox) {
      errBox.hidden = !d.error;
      errBox.textContent = d.error || '';
    }
    if ($('#cpFetchedAt')) {
      $('#cpFetchedAt').textContent = d.demo ? 'داده‌ی نمایشی' : (d.fetched_at ? freshnessText(d.fetched_at) : '');
    }
    if ($('#cpPendingCount')) $('#cpPendingCount').textContent = toFa((d.pending || []).length);
    // Moderators run queue/toggle/sound; create/edit/delete is owner-only.
    if ($('#cpFormCard')) $('#cpFormCard').hidden = dashRole === 'moderator';

    if (statsBox) {
      statsBox.replaceChildren();
      const st = d.stats || {};
      const card = (label, value, note) => {
        const c = el('div', 'cp-stat');
        c.append(el('small', 'muted', label), el('b', 'num', value));
        if (note) c.append(el('small', 'muted', note));
        return c;
      };
      statsBox.append(
        card('درخواست امروز', toFa(st.today || 0)),
        card('درخواست ۷ روز اخیر', toFa(st.week || 0)),
        card('در صف انتظار', toFa((d.pending || []).length)),
        card('محبوب‌ترین جایزه (هفته)', st.top_rewards?.[0] ? `${st.top_rewards[0].title} · ${toFa(st.top_rewards[0].n)} بار` : '—'),
        card('فعال‌ترین بیننده (هفته)', st.top_redeemers?.[0] ? `${st.top_redeemers[0].username} · ${toFa(st.top_redeemers[0].n)} بار` : '—'),
      );
    }

    queue.replaceChildren();
    (d.pending || []).forEach((r) => {
      const row = el('div', 'cp-queue-row');
      const info = el('div', 'grow');
      info.append(
        el('b', '', `${r.username || 'ناشناس'} · ${r.reward_title || 'جایزه'}`),
        el('div', 'muted', r.input ? `متن بیننده: ${r.input}` : 'بدون متن'),
        el('small', 'muted', r.redeemed_at ? `${ago(r.redeemed_at)} · ${dateTimeText(r.redeemed_at)}` : 'زمان نامشخص'),
      );
      const acts = el('div', 'cp-queue-acts');
      const accept = actBtn('تأیید', () => decideCp(r, 'accept'), 'kick cp-big-btn');
      const reject = actBtn('رد و بازپرداخت', () => decideCp(r, 'reject'), 'danger cp-big-btn');
      acts.append(accept, reject);
      row.append(info, acts);
      queue.append(row);
    });
    empty(queue, d.scope_ok
      ? { icon: 'trophy', title: 'صف درخواست خالی است', note: 'وقتی بیننده‌ای جایزه‌ی چنل‌پوینت بگیرد، درخواستش اینجا برای تأیید یا رد می‌آید.' }
      : { icon: 'trophy', title: 'صف در دسترس نیست', note: 'پس از فعال‌شدن دسترسی چنل‌پوینت در سرویس پخش و ورود دوباره، صف درخواست‌ها اینجا دیده می‌شود.' });

    list.replaceChildren();
    (d.rewards || []).forEach((r) => {
      const row = el('div', `cp-chat-row${cpEditorRewardId === r.id ? ' selected' : ''}`);
      row.setAttribute('role', 'button');
      row.setAttribute('tabindex', '0');
      row.setAttribute('aria-label', `اکشن‌های جایزه ${r.title}`);
      const avatar = el('span', 'cp-avatar', (r.title || '؟').trim().charAt(0) || '؟');
      avatar.style.background = r.background_color || 'var(--g)';
      const main = el('div', 'cp-chat-main');
      const flags = [
        r.enabled ? 'فعال' : 'خاموش',
        r.is_paused ? 'متوقف' : '',
        r.is_user_input_required ? 'متن لازم دارد' : '',
        r.should_redemptions_skip_request_queue ? 'بدون صف' : '',
        r.can_manage === false ? 'ساخته‌ی اپ دیگر' : '',
      ].filter(Boolean).join(' · ');
      const action = (d.actions || {})[r.id];
      const summary = action?.steps?.length
        ? action.steps.filter((x) => x.enabled !== false).map((x) => CP_TYPE_FA[x.type] || x.type).join(' ← ')
        : 'بدون اکشن — بزن و بساز';
      main.append(
        el('b', '', r.title),
        el('span', 'muted', r.description || flags),
        el('span', 'cp-action-summary', `🎬 ${summary}`),
      );
      const acts = el('div', 'row cp-reward-acts');
      acts.append(el('span', 'cp-cost-pill num', `${fmt(r.cost || 0)} امتیاز`));
      acts.append(toggle(r.enabled, async (enabled) => {
        if (demoMode) { r.enabled = enabled; renderChannelPoints(cpData); return; }
        await api(`/channel-points/rewards/${encodeURIComponent(r.id)}`, { method: 'PATCH', body: { enabled } });
        await loadChannelPoints();
      }));
      if (dashRole !== 'moderator') {
        acts.append(
          actBtn('ویرایش', () => editCpReward(r)),
          actBtn('حذف', async () => {
            if (!confirm(`جایزه‌ی «${r.title}» از سرویس پخش حذف شود؟`)) return;
            if (demoMode) {
              cpData.rewards = cpData.rewards.filter((x) => x.id !== r.id);
              renderChannelPoints(cpData);
              toast('جایزه در پیش‌نمایش حذف شد');
              return;
            }
            await api(`/channel-points/rewards/${encodeURIComponent(r.id)}`, { method: 'DELETE' });
            if (editingCpRewardId === r.id) resetCpForm();
            if (cpEditorRewardId === r.id) closeCpEditor();
            toast('جایزه حذف شد');
            await loadChannelPoints();
          }, 'danger'),
        );
      }
      acts.addEventListener('click', (e) => e.stopPropagation());
      row.append(avatar, main, acts);
      row.addEventListener('click', () => openCpEditor(r));
      row.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openCpEditor(r); } });
      list.append(row);
    });
    empty(list, d.scope_ok
      ? { icon: 'trophy', title: 'هنوز جایزه‌ی چنل‌پوینتی نیست', note: 'اولین جایزه را از فرم کنار بسازید تا بینندگان با چنل‌پوینت سرویس پخش بگیرندش.' }
      : { icon: 'trophy', title: 'جایزه‌ها خوانده نمی‌شوند', note: 'دسترسی channel:rewards:read/write هنوز روی حساب استریمر نیست.' });

    if (recent) {
      recent.replaceChildren();
      (d.recent || []).slice(0, 12).forEach((r) => {
        const info = el('div', 'grow');
        info.append(
          el('span', '', `${r.username || 'ناشناس'} · ${r.reward_title || 'جایزه'}`),
          el('small', 'muted u-ms8', `· ${CP_STATUS_FA[r.status] || r.status}${r.redeemed_at ? ` · ${dateTimeText(r.redeemed_at)}` : ''}`),
        );
        recent.append(line(info, el('small', 'muted', r.input || '')));
      });
      empty(recent, { icon: 'clock', title: 'درخواستی ثبت نشده', note: 'تاریخچه‌ی درخواست‌های چنل‌پوینت از وب‌هوک سرویس پخش اینجا جمع می‌شود.' });
    }
    const runsBox = $('#cpRuns');
    if (runsBox) {
      runsBox.replaceChildren();
      (d.action_runs || []).slice(0, 8).forEach((runRow) => {
        runsBox.append(el('small', 'muted',
          `🎬 ${runRow.reward_title || 'جایزه'} · ${runRow.username || ''} · ${runRow.status === 'skipped_paused' ? 'پخش نشد (ربات خاموش)' : 'پخش شد'}${runRow.created_at ? ` · ${dateTimeText(runRow.created_at)}` : ''}`));
      });
    }
  }

  // ---- Batch 11: redeem action builder + preview ----
  const CP_TYPE_FA = {
    sound: '🔊 صدا', video: '🎬 ویدئو', image: '🖼 عکس/GIF', text: '💬 متن روی استریم',
    tts: '🗣 خواندن با صدا', chat: '⌨️ پیام در چت', webhook: '🔗 وب‌هوک',
  };
  const CP_POS_FA = {
    center: 'وسط', top: 'بالا', bottom: 'پایین', 'top-start': 'بالا راست',
    'top-end': 'بالا چپ', 'bottom-start': 'پایین راست', 'bottom-end': 'پایین چپ',
  };
  const CP_ANIM_FA = { fade: 'محو', slide: 'سرخوردن', pop: 'پاپ', bounce: 'پرش', none: 'بدون انیمیشن' };
  let cpEditorRewardId = null;
  let cpEditorReward = null;
  let cpDraft = null; // {trigger, gap_ms, steps[]}

  const cpDefaultStep = (type) => ({
    id: `step-${Date.now()}-${Math.floor(Math.random() * 1e4)}`,
    type, enabled: true, delay_ms: 0,
    duration_ms: type === 'sound' ? 3000 : 6000, volume: 0.9,
    position: 'center', size: 'md', animation_in: 'pop', animation_out: 'fade',
    source: type === 'sound' ? { kind: 'builtin', value: 'ding' }
      : ['video', 'image'].includes(type) ? { kind: 'url', value: '' } : null,
    template: type === 'text' ? '{user} جایزه‌ی {reward} را گرفت!'
      : type === 'tts' ? '{input}' : type === 'chat' ? '🎉 {user} جایزه‌ی {reward} را گرفت!' : '',
    style: { font_size: 44, color: '#B5F23D', outline_color: '#0B0D10', outline_width: 4, bg: '#0B0D10' },
    url: '',
  });

  function openCpEditor(reward) {
    cpEditorRewardId = reward.id;
    cpEditorReward = reward;
    const saved = (cpData?.actions || {})[reward.id];
    cpDraft = saved
      ? JSON.parse(JSON.stringify(saved))
      : { version: 1, trigger: 'arrival', gap_ms: 800, steps: [cpDefaultStep('text')] };
    $('#cpEditorTitle').textContent = `اکشن‌های «${reward.title}»`;
    $('#cpTrigger').value = cpDraft.trigger || 'arrival';
    $('#cpGap').value = (cpDraft.gap_ms ?? 800) / 1000;
    $('#cpEditor').hidden = false;
    renderCpSteps();
    renderChannelPoints(cpData);
    $('#cpEditor').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  function closeCpEditor() {
    cpEditorRewardId = null; cpEditorReward = null; cpDraft = null;
    const box = $('#cpEditor'); if (box) box.hidden = true;
    if (cpData) renderChannelPoints(cpData);
  }

  function cpField(label, control) {
    const l = el('label', '', label);
    l.append(control);
    return l;
  }
  function cpSelect(options, value, onChange) {
    const sel = el('select');
    options.forEach(([v, label]) => {
      const o = el('option', '', label); o.value = v;
      if (String(value) === String(v)) o.selected = true;
      sel.append(o);
    });
    sel.addEventListener('change', () => onChange(sel.value));
    return sel;
  }
  function cpNum(value, min, max, step, onChange) {
    const input = el('input');
    input.type = 'number'; input.min = min; input.max = max; input.step = step; input.value = value;
    input.addEventListener('input', () => onChange(Number(input.value)));
    return input;
  }
  function cpText(value, placeholder, onChange, maxLength = 300) {
    const input = el('input');
    input.value = value || ''; input.placeholder = placeholder; input.maxLength = maxLength;
    input.addEventListener('input', () => onChange(input.value));
    return input;
  }

  function renderCpSteps() {
    const box = $('#cpSteps');
    const addRow = $('#cpAddRow');
    if (!box || !cpDraft) return;
    box.replaceChildren();
    cpDraft.steps.forEach((step, i) => {
      const card = el('div', 'cp-step');
      const head = el('div', 'cp-step-head');
      head.append(el('b', '', `${toFa(i + 1)}. ${CP_TYPE_FA[step.type] || step.type}`));
      const up = actBtn('↑', () => { [cpDraft.steps[i - 1], cpDraft.steps[i]] = [cpDraft.steps[i], cpDraft.steps[i - 1]]; renderCpSteps(); });
      up.disabled = i === 0; up.setAttribute('aria-label', 'بالا بردن اکشن');
      const down = actBtn('↓', () => { [cpDraft.steps[i + 1], cpDraft.steps[i]] = [cpDraft.steps[i], cpDraft.steps[i + 1]]; renderCpSteps(); });
      down.disabled = i === cpDraft.steps.length - 1; down.setAttribute('aria-label', 'پایین بردن اکشن');
      head.append(
        toggle(step.enabled !== false, (on) => { step.enabled = on; }),
        up, down,
        actBtn('حذف', () => { cpDraft.steps.splice(i, 1); renderCpSteps(); }, 'danger'),
      );
      card.append(head);
      const grid = el('div', 'cp-step-grid');

      if (['sound', 'video', 'image'].includes(step.type)) {
        const kindOptions = step.type === 'sound'
          ? [['builtin', 'صدای داخلی'], ['url', 'لینک صدا'], ['upload', 'آپلود فایل']]
          : [['url', 'لینک'], ['upload', 'آپلود فایل']];
        grid.append(cpField('منبع', cpSelect(kindOptions, step.source?.kind || 'url', (kind) => {
          step.source = { kind, value: kind === 'builtin' ? 'ding' : '' };
          renderCpSteps();
        })));
        if (step.source?.kind === 'builtin') {
          grid.append(cpField('صدا', cpSelect(CP_SOUND_OPTIONS.filter(([v]) => v), step.source.value,
            (v) => { step.source.value = v; })));
        } else if (step.source?.kind === 'url') {
          const urlInput = cpText(step.source.value, 'https://…', (v) => { step.source.value = v; }, 600);
          urlInput.dir = 'ltr';
          grid.append(cpField('لینک فایل (https)', urlInput));
        } else {
          const file = el('input');
          file.type = 'file';
          file.accept = step.type === 'image' ? 'image/png,image/jpeg,image/gif,image/webp'
            : step.type === 'sound' ? 'audio/*' : 'video/mp4,video/webm';
          const status = el('small', 'muted', step.source?.value ? 'فایل آپلود شده ✓' : 'هنوز فایلی نیست');
          file.addEventListener('change', () => run(async () => {
            const f = file.files?.[0];
            if (!f) return;
            const cap = step.type === 'video' ? 8 : 2;
            if (f.size > cap * 1024 * 1024) { toast(`حجم فایل زیاد است؛ حداکثر ${toFa(cap)} مگابایت`, true); return; }
            status.textContent = 'در حال آپلود…';
            const dataUrl = await new Promise((resolve, reject) => {
              const reader = new FileReader();
              reader.onload = () => resolve(reader.result);
              reader.onerror = reject;
              reader.readAsDataURL(f);
            });
            if (demoMode) { status.textContent = 'آپلود در پیش‌نمایش فعال نیست'; return; }
            const r = await api('/channel-points/media', {
              method: 'POST',
              body: { kind: step.type, mime: f.type, name: f.name, data_base64: String(dataUrl).split(',')[1] },
            });
            step.source = { kind: 'upload', value: r.media.id };
            status.textContent = 'فایل آپلود شد ✓';
            toast('فایل آپلود شد');
          }));
          const wrap = el('label', '', 'فایل');
          wrap.append(file, status);
          grid.append(wrap);
        }
      }
      if (['text', 'tts', 'chat'].includes(step.type)) {
        grid.append(cpField('متن', cpText(step.template, '{user} …', (v) => { step.template = v; })));
      }
      if (step.type === 'webhook') {
        const urlInput = cpText(step.url, 'https://example.com/hook', (v) => { step.url = v; }, 600);
        urlInput.dir = 'ltr';
        grid.append(cpField('آدرس وب‌هوک (https)', urlInput));
      }
      grid.append(
        cpField('تأخیر (ثانیه)', cpNum((step.delay_ms || 0) / 1000, 0, 30, 0.1, (v) => { step.delay_ms = Math.round(v * 1000); })),
        cpField('مدت نمایش (ثانیه)', cpNum((step.duration_ms || 6000) / 1000, 0.5, 60, 0.5, (v) => { step.duration_ms = Math.round(v * 1000); })),
      );
      if (['sound', 'video', 'tts'].includes(step.type)) {
        grid.append(cpField('صدا (٪)', cpNum(Math.round((step.volume ?? 0.9) * 100), 0, 100, 5, (v) => { step.volume = v / 100; })));
      }
      if (['text', 'tts', 'image', 'video'].includes(step.type)) {
        grid.append(
          cpField('جای روی صفحه', cpSelect(Object.entries(CP_POS_FA), step.position, (v) => { step.position = v; })),
          cpField('انیمیشن ورود', cpSelect(Object.entries(CP_ANIM_FA), step.animation_in, (v) => { step.animation_in = v; })),
          cpField('انیمیشن خروج', cpSelect(Object.entries(CP_ANIM_FA), step.animation_out, (v) => { step.animation_out = v; })),
        );
      }
      if (['image', 'video'].includes(step.type)) {
        grid.append(cpField('اندازه', cpSelect(
          [['sm', 'کوچک'], ['md', 'متوسط'], ['lg', 'بزرگ'], ['full', 'تمام‌صفحه']],
          step.size, (v) => { step.size = v; })));
      }
      if (['text', 'tts'].includes(step.type)) {
        step.style = step.style || { font_size: 44, color: '#B5F23D', outline_color: '#0B0D10', outline_width: 4, bg: '#0B0D10' };
        const color = el('input'); color.type = 'color'; color.value = step.style.color;
        color.addEventListener('input', () => { step.style.color = color.value; });
        const bg = el('input'); bg.type = 'color'; bg.value = step.style.bg;
        bg.addEventListener('input', () => { step.style.bg = bg.value; });
        grid.append(
          cpField('اندازه فونت', cpNum(step.style.font_size, 14, 120, 2, (v) => { step.style.font_size = v; })),
          cpField('رنگ متن', color),
          cpField('رنگ پس‌زمینه', bg),
          cpField('ضخامت دورخط', cpNum(step.style.outline_width, 0, 12, 1, (v) => { step.style.outline_width = v; })),
        );
      }
      card.append(grid);
      box.append(card);
    });
    if (!cpDraft.steps.length) {
      box.append(el('p', 'muted', 'اکشنی نیست؛ از دکمه‌های پایین یکی اضافه کن. بدون اکشن، گرفتن این جایزه روی استریم چیزی نشان نمی‌دهد.'));
    }
    if (addRow) {
      addRow.replaceChildren(...Object.entries(CP_TYPE_FA).map(([type, label]) =>
        actBtn(`+ ${label}`, () => {
          if (cpDraft.steps.length >= 12) { toast('حداکثر ۱۲ اکشن برای هر جایزه', true); return; }
          cpDraft.steps.push(cpDefaultStep(type));
          renderCpSteps();
        })));
    }
  }

  function cpDraftPayload() {
    return {
      version: 1,
      trigger: $('#cpTrigger')?.value || 'arrival',
      gap_ms: Math.round(Number($('#cpGap')?.value || 0.8) * 1000),
      steps: cpDraft.steps,
    };
  }

  async function previewCpActions() {
    const stage = $('#cpPreviewStage');
    if (!stage || !cpDraft || !window.PBRedeem) return;
    stage.replaceChildren();
    const payload = {
      ...cpDraftPayload(),
      username: $('#cpSampleUser')?.value.trim() || 'بیننده‌ی نمونه',
      reward_title: cpEditorReward?.title || 'جایزه',
      input: $('#cpSampleInput')?.value.trim() || '',
      cost: cpEditorReward?.cost ?? null,
      steps: cpDraft.steps.filter((s) => !['chat', 'webhook'].includes(s.type)),
    };
    await window.PBRedeem.playChain(stage, payload);
    toast('پیش‌نمایش تمام شد؛ دقیقاً همین روی استریم پخش می‌شود');
  }

  async function loadChannelPoints() {
    if (demoMode) { renderChannelPoints(demoChannelPoints()); return; }
    try {
      renderChannelPoints(await api('/channel-points'));
    } catch (e) {
      const errBox = $('#cpError');
      if (errBox) { errBox.hidden = false; errBox.textContent = e.message || 'گرفتن چنل‌پوینت‌ها ناموفق بود'; }
    }
  }

  // ---- Batch 18: donation GIF rules (amount-range alerts) ----
  // The form builds media+sound+text+tts(+chat/webhook) steps in the
  // redeem-actions config shape; extra steps of an existing rule that
  // the form does not model are preserved untouched on save.
  let dgRules = [];
  let dgEditingId = null;
  let dgMediaUpload = null; // { kind, id }
  let dgSoundUpload = null; // { id }
  let dgExtraSteps = [];
  const DG_DEFAULT_TEXT = '{name} {amount} تومان دونیت کرد!';
  const dgRangeText = (r) => (r.max_amount
    ? `از ${fmt(r.min_amount)} تا ${fmt(r.max_amount)} تومان`
    : `از ${fmt(r.min_amount)} تومان به بالا`);
  const dgSummary = (r) => (r.config?.steps || [])
    .filter((s) => s.enabled !== false)
    .map((s) => CP_TYPE_FA[s.type] || s.type).join(' ← ') || 'بدون اکشن';

  function renderDgRules() {
    const box = $('#dgRuleList');
    if (!box) return;
    box.replaceChildren();
    dgRules.forEach((r) => {
      const row = el('div', 'dg-rule-row');
      const main = el('div', 'dg-rule-main');
      main.append(
        el('b', 'num', dgRangeText(r)),
        el('span', 'muted', `🎬 ${dgSummary(r)}${r.enabled ? '' : ' · خاموش'}`),
      );
      const acts = el('div', 'row dg-rule-acts');
      acts.append(
        toggle(r.enabled, async (on) => {
          if (demoMode) { r.enabled = on; renderDgRules(); return; }
          await api(`/donation-gif/rules/${r.id}`, { method: 'PATCH', body: { enabled: on } });
          await loadDonationGif();
        }),
        actBtn('تست روی اورلی', async () => {
          if (demoMode) { toast('تست اورلی در پیش‌نمایش فعال نیست؛ پیش‌نمایش را ببین'); return; }
          await api(`/donation-gif/rules/${r.id}/test`, { method: 'POST' });
          toast('تست گیف دونیت به اورلی فرستاده شد؛ اگر OBS باز است الان پخش می‌شود');
        }),
        actBtn('ویرایش', () => openDgEditor(r)),
        actBtn('حذف', async () => {
          if (!confirm(`قانون «${dgRangeText(r)}» حذف شود؟`)) return;
          if (demoMode) { dgRules = dgRules.filter((x) => x.id !== r.id); renderDgRules(); return; }
          await api(`/donation-gif/rules/${r.id}`, { method: 'DELETE' });
          if (dgEditingId === r.id) closeDgEditor();
          toast('قانون گیف دونیت حذف شد');
          await loadDonationGif();
        }, 'danger'),
      );
      row.append(main, acts);
      box.append(row);
    });
    empty(box, {
      icon: 'heart',
      title: 'هنوز قانونی برای گیف دونیت نیست',
      note: 'با «قانون تازه» برای یک بازه‌ی مبلغ، گیف و صدا و متن هشدار دونیت را بساز.',
    });
  }

  async function loadDonationGif() {
    if (demoMode) {
      dgRules = [{
        id: 'demo-dg-1', min_amount: 50000, max_amount: null, enabled: true,
        config: { version: 1, trigger: 'arrival', gap_ms: 800, steps: [
          { id: 's1', type: 'sound', enabled: true, source: { kind: 'builtin', value: 'fanfare' } },
          { id: 's2', type: 'text', enabled: true, template: DG_DEFAULT_TEXT },
        ] },
      }];
      renderDgRules();
      if ($('#dgOverlayStatus')) $('#dgOverlayStatus').textContent = 'در حالت پیش‌نمایش، ساخت لینک واقعی پس از ورود با حساب استریم فعال می‌شود.';
      return;
    }
    try {
      const [d, ov] = await Promise.all([
        api('/donation-gif/rules'),
        api('/overlay/token').catch(() => null),
      ]);
      dgRules = d.rules || [];
      renderDgRules();
      if (ov && $('#dgOverlayStatus')) {
        $('#dgOverlayStatus').textContent = ov.enabled
          ? 'لینک اورلی فعال است؛ برای نمایش دوباره، لینک تازه بساز.'
          : 'لینک اورلی هنوز ساخته نشده است.';
      }
    } catch (e) {
      const box = $('#dgRuleList');
      if (box) box.replaceChildren(el('p', 'muted', e.message || 'گرفتن قانون‌های گیف دونیت ناموفق بود'));
    }
  }

  function dgSyncVisibility() {
    const mediaType = $('#dgMediaType')?.value;
    if ($('#dgMediaUrlWrap')) $('#dgMediaUrlWrap').hidden = mediaType === 'none';
    if ($('#dgMediaFileWrap')) $('#dgMediaFileWrap').hidden = mediaType === 'none';
    const kind = $('#dgSoundKind')?.value;
    if ($('#dgSoundBuiltinWrap')) $('#dgSoundBuiltinWrap').hidden = kind !== 'builtin';
    if ($('#dgSoundUrlWrap')) $('#dgSoundUrlWrap').hidden = kind !== 'url';
    if ($('#dgSoundFileWrap')) $('#dgSoundFileWrap').hidden = kind !== 'upload';
  }

  const dgSample = () => ({
    name: $('#dgSampleName')?.value.trim() || 'حامی نمونه',
    amount: Number($('#dgSampleAmount')?.value) || 0,
    message: $('#dgSampleMessage')?.value.trim() || '',
  });
  const dgRenderTemplate = (tpl) => {
    const s = dgSample();
    return String(tpl || '')
      .replaceAll('{name}', s.name).replaceAll('{user}', s.name)
      .replaceAll('{amount}', fmt(s.amount)).replaceAll('{message}', s.message)
      .replace(/\s+/g, ' ').trim();
  };
  function dgUpdatePreviewText() {
    const box = $('#dgPreviewText');
    if (!box) return;
    const parts = [];
    if ($('#dgTextOn')?.checked && $('#dgTextTemplate')?.value.trim()) {
      parts.push(dgRenderTemplate($('#dgTextTemplate').value));
    }
    if ($('#dgTtsOn')?.checked && $('#dgTtsTemplate')?.value.trim()) {
      parts.push(`🔊 ${dgRenderTemplate($('#dgTtsTemplate').value)}`);
    }
    box.textContent = parts.join(' · ') || 'متن هشدار اینجا دیده می‌شود…';
  }

  function openDgEditor(rule) {
    dgEditingId = rule?.id ?? null;
    dgMediaUpload = null;
    dgSoundUpload = null;
    dgExtraSteps = [];
    $('#dgEditorTitle').textContent = rule ? `ویرایش قانون «${dgRangeText(rule)}»` : 'قانون تازه‌ی گیف دونیت';
    $('#dgMin').value = rule ? rule.min_amount : '';
    $('#dgMax').value = rule?.max_amount ?? '';
    $('#dgEnabled').checked = rule ? !!rule.enabled : true;
    const steps = rule?.config?.steps || [];
    const used = new Set();
    const take = (types) => {
      const s = steps.find((x) => types.includes(x.type) && !used.has(x));
      if (s) used.add(s);
      return s || null;
    };
    const media = take(['image', 'video']);
    const sound = take(['sound']);
    const text = take(['text']);
    const tts = take(['tts']);
    const chat = take(['chat']);
    const hook = take(['webhook']);
    dgExtraSteps = steps.filter((s) => !used.has(s));
    $('#dgMediaType').value = media?.type || (rule ? 'none' : 'image');
    $('#dgMediaUrl').value = media?.source?.kind === 'url' ? media.source.value : '';
    if (media?.source?.kind === 'upload') dgMediaUpload = { kind: media.type, id: media.source.value };
    $('#dgMediaStatus').textContent = dgMediaUpload
      ? 'فایل آپلود شده ✓ (برای عوض‌کردن، فایل یا لینک تازه بده)'
      : 'گیف/عکس تا ۲ مگابایت، ویدئو تا ۸ مگابایت';
    $('#dgSoundKind').value = sound ? (sound.source?.kind || 'builtin') : (rule ? 'none' : 'builtin');
    $('#dgSoundBuiltin').value = sound?.source?.kind === 'builtin' ? sound.source.value : 'ding';
    $('#dgSoundUrl').value = sound?.source?.kind === 'url' ? sound.source.value : '';
    if (sound?.source?.kind === 'upload') dgSoundUpload = { id: sound.source.value };
    $('#dgSoundStatus').textContent = dgSoundUpload ? 'فایل صدا آپلود شده ✓' : 'تا ۲ مگابایت';
    $('#dgTextOn').checked = rule ? !!text : true;
    $('#dgTextTemplate').value = text?.template || DG_DEFAULT_TEXT;
    $('#dgTtsOn').checked = !!tts;
    $('#dgTtsTemplate').value = tts?.template || '{name} {amount} تومان دونیت کرد. {message}';
    $('#dgChatOn').checked = !!chat;
    $('#dgChatTemplate').value = chat?.template || '🎉 {name} {amount} تومان دونیت کرد!';
    $('#dgWebhookUrl').value = hook?.url || '';
    const styleStep = media || text || tts || steps[0] || {};
    $('#dgDuration').value = ((media || text || tts)?.duration_ms || 6000) / 1000;
    $('#dgPosition').value = styleStep.position || 'center';
    $('#dgSize').value = styleStep.size || 'md';
    $('#dgAnim').value = styleStep.animation_in || 'pop';
    $('#dgVolume').value = Math.round((sound?.volume ?? styleStep.volume ?? 0.9) * 100);
    const note = $('#dgExtraNote');
    if (note) {
      note.hidden = !dgExtraSteps.length;
      note.textContent = dgExtraSteps.length
        ? `${toFa(dgExtraSteps.length)} اکشن اضافه‌ی این قانون (خارج از این فرم) هنگام ذخیره حفظ می‌شود.`
        : '';
    }
    $('#dgEditor').hidden = false;
    dgSyncVisibility();
    dgUpdatePreviewText();
    $('#dgEditor').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  function closeDgEditor() {
    dgEditingId = null;
    dgExtraSteps = [];
    const box = $('#dgEditor');
    if (box) box.hidden = true;
  }

  function dgCollectSteps() {
    const durMs = Math.round((Number($('#dgDuration').value) || 6) * 1000);
    const volRaw = Number($('#dgVolume').value);
    const base = {
      enabled: true, delay_ms: 0, duration_ms: durMs,
      volume: Number.isFinite(volRaw) ? Math.min(1, Math.max(0, volRaw / 100)) : 0.9,
      position: $('#dgPosition').value, size: $('#dgSize').value,
      animation_in: $('#dgAnim').value, animation_out: 'fade',
      source: null, template: '',
      style: { font_size: 44, color: '#B5F23D', outline_color: '#0B0D10', outline_width: 4, bg: '#0B0D10' },
      url: '',
    };
    let n = 0;
    const step = (type, extra) => ({ id: `dg-${++n}`, type, ...base, ...extra });
    const steps = [];
    const mediaType = $('#dgMediaType').value;
    if (mediaType !== 'none') {
      const url = $('#dgMediaUrl').value.trim();
      if (url) steps.push(step(mediaType, { source: { kind: 'url', value: url } }));
      else if (dgMediaUpload && dgMediaUpload.kind === mediaType) {
        steps.push(step(mediaType, { source: { kind: 'upload', value: dgMediaUpload.id } }));
      } else throw new Error('لینک یا فایل گیف/عکس/ویدئو را بده، یا نوع رسانه را «بدون رسانه» کن');
    }
    const soundKind = $('#dgSoundKind').value;
    if (soundKind === 'builtin') {
      steps.push(step('sound', { duration_ms: Math.min(durMs, 3000), source: { kind: 'builtin', value: $('#dgSoundBuiltin').value } }));
    } else if (soundKind === 'url') {
      const url = $('#dgSoundUrl').value.trim();
      if (!url) throw new Error('لینک صدا را بده، یا منبع صدا را عوض کن');
      steps.push(step('sound', { duration_ms: Math.min(durMs, 3000), source: { kind: 'url', value: url } }));
    } else if (soundKind === 'upload') {
      if (!dgSoundUpload) throw new Error('فایل صدا را آپلود کن، یا منبع صدا را عوض کن');
      steps.push(step('sound', { duration_ms: Math.min(durMs, 3000), source: { kind: 'upload', value: dgSoundUpload.id } }));
    }
    if ($('#dgTextOn').checked && $('#dgTextTemplate').value.trim()) {
      steps.push(step('text', { template: $('#dgTextTemplate').value.trim() }));
    }
    if ($('#dgTtsOn').checked && $('#dgTtsTemplate').value.trim()) {
      steps.push(step('tts', { template: $('#dgTtsTemplate').value.trim() }));
    }
    if ($('#dgChatOn').checked && $('#dgChatTemplate').value.trim()) {
      steps.push(step('chat', { template: $('#dgChatTemplate').value.trim() }));
    }
    if ($('#dgWebhookUrl').value.trim()) {
      steps.push(step('webhook', { url: $('#dgWebhookUrl').value.trim() }));
    }
    return [...steps, ...dgExtraSteps];
  }

  async function dgUploadFile(kind, file, statusEl) {
    const cap = kind === 'video' ? 8 : 2;
    if (file.size > cap * 1024 * 1024) throw new Error(`حجم فایل زیاد است؛ حداکثر ${toFa(cap)} مگابایت`);
    if (demoMode) { statusEl.textContent = 'آپلود در پیش‌نمایش فعال نیست'; return null; }
    statusEl.textContent = 'در حال آپلود…';
    const dataUrl = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
    const r = await api('/channel-points/media', {
      method: 'POST',
      body: { kind, mime: file.type, name: file.name, data_base64: String(dataUrl).split(',')[1] },
    });
    statusEl.textContent = 'فایل آپلود شد ✓';
    toast('فایل آپلود شد');
    return r.media.id;
  }

  $('#dgNewRule')?.addEventListener('click', () => openDgEditor(null));
  $('#dgEditorClose')?.addEventListener('click', closeDgEditor);
  $('#dgCancel')?.addEventListener('click', closeDgEditor);
  $('#dgMediaType')?.addEventListener('change', dgSyncVisibility);
  $('#dgSoundKind')?.addEventListener('change', dgSyncVisibility);
  $('#dgForm')?.addEventListener('input', dgUpdatePreviewText);
  ['#dgSampleName', '#dgSampleAmount', '#dgSampleMessage'].forEach((sel) => {
    $(sel)?.addEventListener('input', dgUpdatePreviewText);
  });
  $('#dgMediaFile')?.addEventListener('change', (e) => run(async () => {
    const f = e.target.files?.[0];
    if (!f) return;
    const kind = f.type.startsWith('video/') ? 'video' : 'image';
    $('#dgMediaType').value = kind;
    dgSyncVisibility();
    const id = await dgUploadFile(kind, f, $('#dgMediaStatus'));
    if (id) dgMediaUpload = { kind, id };
  }));
  $('#dgSoundFile')?.addEventListener('change', (e) => run(async () => {
    const f = e.target.files?.[0];
    if (!f) return;
    const id = await dgUploadFile('sound', f, $('#dgSoundStatus'));
    if (id) dgSoundUpload = { id };
  }));
  $('#dgPreviewBtn')?.addEventListener('click', () => run(async () => {
    const stage = $('#dgPreviewStage');
    if (!stage || !window.PBRedeem) return;
    const steps = dgCollectSteps();
    stage.replaceChildren();
    const s = dgSample();
    await window.PBRedeem.playChain(stage, {
      gap_ms: 800, username: s.name, reward_title: 'گیف دونیت', input: s.message, cost: null,
      steps: steps.filter((x) => !['chat', 'webhook'].includes(x.type)).map((x) => ({
        ...x,
        text: ['text', 'tts'].includes(x.type) ? dgRenderTemplate(x.template) : '',
        media_url: x.source?.kind === 'upload' ? `/api/redeem-media/${x.source.value}` : null,
      })),
    });
    toast('پیش‌نمایش تمام شد؛ دقیقاً همین روی استریم پخش می‌شود');
  }));
  $('#dgForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    run(async () => {
      const min = Number($('#dgMin').value) || 0;
      const maxRaw = $('#dgMax').value.trim();
      const max = maxRaw === '' ? null : Number(maxRaw);
      if (min < 0) throw new Error('حداقل مبلغ نمی‌تواند منفی باشد');
      if (max !== null && !(max > min)) throw new Error('حداکثر مبلغ باید از حداقل بیشتر باشد (یا خالی بماند یعنی بدون سقف)');
      const steps = dgCollectSteps();
      if (!steps.length) throw new Error('حداقل یک اکشن لازم است: رسانه، صدا، متن، خواندن با صدا، چت یا وب‌هوک');
      const body = {
        min_amount: min, max_amount: max, enabled: $('#dgEnabled').checked,
        config: { version: 1, trigger: 'arrival', gap_ms: 800, steps },
      };
      if (demoMode) {
        if (dgEditingId) {
          const r = dgRules.find((x) => x.id === dgEditingId);
          if (r) Object.assign(r, body);
        } else dgRules.push({ id: `demo-dg-${Date.now()}`, ...body });
        dgRules.sort((a, b) => a.min_amount - b.min_amount);
        closeDgEditor();
        renderDgRules();
        toast('قانون گیف دونیت در پیش‌نمایش ذخیره شد');
        return;
      }
      const id = dgEditingId;
      await api(id ? `/donation-gif/rules/${id}` : '/donation-gif/rules',
        { method: id ? 'PATCH' : 'POST', body });
      closeDgEditor();
      toast('قانون گیف دونیت ذخیره شد 🎬');
      await loadDonationGif();
    });
  });
  $('#dgOverlayCreate')?.addEventListener('click', () => run(async () => {
    if (demoMode) { toast('ساخت لینک در پیش‌نمایش فعال نیست'); return; }
    if (!confirm('لینک تازه ساخته شود؟ لینک قبلی اورلی چنل‌پوینت/گیف دونیت باطل می‌شود.')) return;
    const r = await api('/overlay/token', { method: 'POST' });
    const url = `${location.origin}/redeem-overlay.html#${String(r.url).split('#')[1] || ''}`;
    const input = $('#dgOverlayUrl');
    input.value = url;
    input.hidden = false;
    $('#dgOverlayCopy').hidden = false;
    $('#dgOverlayStatus').textContent = 'لینک اورلی فعال است؛ در OBS به‌عنوان Browser Source بگذارش.';
    toast('لینک اورلی چنل‌پوینت/گیف دونیت ساخته شد');
  }));
  $('#dgOverlayCopy')?.addEventListener('click', () => run(async () => {
    await navigator.clipboard.writeText($('#dgOverlayUrl').value);
    toast('لینک کپی شد');
  }));

  // Real events only (server feed): donations + sub/sub-gift/follow/
  // renew/raid with true times. Demo rows (donor-shaped) still render.
  function renderDashEvents(events) {
    const box = $('#dashEvents');
    if (!box) return;
    box.replaceChildren();
    const LABEL = { donation: 'دونیت', sub: 'ساب', gift: 'ساب هدیه', follow: 'فالو', renew: 'تمدید ساب', raid: 'رید' };
    (events || []).slice(0, 8).forEach((x) => {
      const type = x.type || 'donation';
      const who = x.username || x.donor || 'ناشناس';
      const at = x.at ?? x.created_at;
      const amount = type === 'donation' ? ` · ${fmt(x.amount)} تومان`
        : (x.amount > 1 ? ` ×${toFa(x.amount)}` : '');
      const when = at && x.time_known !== 0 ? ` · ${ago(at)} · ${dateTimeText(at)}` : ' · زمان نامشخص';
      const row = el('div', `ev ${type === 'donation' ? 'ev-don' : (type === 'sub' || type === 'gift' ? 'ev-sub' : '')}`);
      row.append(el('span', 'sensitive', `${LABEL[type] || type} ${who}${amount}${x.message ? ` — ${x.message}` : ''}${when}`));
      box.append(row);
    });
    if (!box.children.length) {
      empty(box, { icon: 'heart', title: 'هنوز رویدادی ثبت نشده', note: 'دونیت‌ها و رویدادهای زنده اینجا نمایش داده می‌شوند.' });
    }
  }

  // Social links: real follower/subscriber/member numbers come from
  // /social/stats per account; anything unavailable shows
  // «آمار در دسترس نیست» — never invented.
  function socialValueText(a) {
    if (a.stats_available && a.stats_text) return a.stats_text;
    if (typeof a.followers === 'number') return `${fmt(a.followers)} دنبال‌کننده`;
    return null;
  }

  function socialAccountsForRender(n) {
    if (Array.isArray(n.accounts) && n.accounts.length) return n.accounts;
    if (n.handle) return [{ label: '', handle: n.handle, url: n.url, followers: n.followers, stats_text: n.stats_text, stats_available: n.stats_available, stats_reason: n.stats_reason || null, fetched_at: n.fetched_at }];
    return [];
  }

  // Unavailable social stats: show the server's reason (stats_reason)
  // and a retry that re-calls /social/stats; while fetching, show a
  // loading line instead of flashing «آمار در دسترس نیست».
  function socialUnavailableNode(a, compact = false) {
    const wrap = el('div', 'social-unavailable');
    if (socialStatsState === 'loading') {
      wrap.append(el(compact ? 'small' : 'div', 'muted social-loading', 'در حال گرفتن آمار…'));
      return wrap;
    }
    wrap.append(el(compact ? 'small' : 'div', 'muted', demoMode ? 'آمار در پیش‌نمایش در دسترس نیست.' : 'آمار در دسترس نیست.'));
    const reason = a?.stats_reason || socialStatsError;
    if (reason && !demoMode) wrap.append(el('small', 'muted social-reason', reason));
    if (!demoMode) {
      const retry = el('button', 'btn sm ghost social-retry', 'تلاش دوباره');
      retry.type = 'button';
      retry.addEventListener('click', () => run(() => loadSocialStats({ force: true })));
      wrap.append(retry);
    }
    return wrap;
  }

  async function loadSocialStats({ force = false } = {}) {
    if (demoMode || socialStatsState === 'loading') return;
    socialStatsState = 'loading';
    socialStatsError = null;
    renderSocial(lastSocialList);
    try {
      // Batch 19: force bypasses the server failure cache (the retry /
      // refresh buttons used to re-serve the same cached failure), and a
      // 35s client timeout keeps the card from hanging on «در حال گرفتن».
      const r = await Promise.race([
        api(`/social/stats${force ? '?force=1' : ''}`),
        new Promise((_, reject) => setTimeout(() => reject(new Error('گرفتن آمار طول کشید — دوباره تلاش کنید')), 35000)),
      ]);
      socialStatsState = 'done';
      if (r?.items) renderSocial(r.items);
      else renderSocial(lastSocialList);
    } catch (e) {
      socialStatsState = 'error';
      socialStatsError = e.message || 'گرفتن آمار شبکه‌های اجتماعی ناموفق بود';
      renderSocial(lastSocialList);
    }
  }

  function renderSocial(list) {
    lastSocialList = list || [];
    const box = $('#socialList');
    const grid = $('#dashSocialGrid');
    if (box) {
      box.replaceChildren();
      (list || []).forEach((n) => {
        const accounts = socialAccountsForRender(n);
        if (!accounts.length) {
          const info = el('div', 'grow');
          info.append(el('b', '', n.label));
          info.append(el('div', 'muted', 'حسابی ثبت نشده — دستوری ساخته نمی‌شود.'));
          box.append(line(info, el('small', 'muted', '—')));
          return;
        }
        accounts.forEach((a) => {
          const info = el('div', 'grow');
          info.append(el('b', '', a.label ? `${n.label} — ${a.label}` : n.label));
          if (a.url) {
            const link = el('a', 'ltr social-url', a.url);
            link.href = a.url;
            link.target = '_blank';
            link.rel = 'noopener noreferrer';
            info.append(link);
          }
          info.append(el('div', 'muted', `دستورها: ${(n.commands || []).map((c) => `!${c}`).join('، ')}`));
          const value = socialValueText(a);
          if (value) info.append(el('div', 'muted', value));
          else info.append(socialUnavailableNode(a));
          if (value && a.fetched_at) info.append(el('div', 'muted social-fetched', `آمار گرفته‌شده ${ago(a.fetched_at)}`));
          box.append(line(info, el('small', 'muted ltr', `@${a.handle}`)));
        });
      });
      if (!box.children.length) box.append(el('p', 'empty', 'شبکه‌ای ثبت نشده است.'));
    }
    if (grid) {
      grid.replaceChildren();
      (list || []).forEach((n) => {
        const accounts = socialAccountsForRender(n);
        if (!accounts.length) {
          const card = el('article', 'social-stat-card');
          const head = el('div', 'social-stat-head');
          head.append(el('span', '', n.label), el('span', '', 'ثبت نشده'));
          card.append(head, el('b', '', 'آمار در دسترس نیست'),
            el('small', '', 'برای ساخت دستور چت و دیدن آمار، حساب را ثبت کنید'));
          grid.append(card);
          return;
        }
        accounts.forEach((a) => {
          const card = el('article', 'social-stat-card');
          const head = el('div', 'social-stat-head');
          head.append(
            el('span', '', a.label ? `${n.label} — ${a.label}` : n.label),
            el('span', 'ltr', `@${a.handle}`),
          );
          const value = socialValueText(a);
          const note = el('small', '', `دستورها: ${(n.commands || []).map((c) => `!${c}`).join('، ')}`);
          if (value) card.append(head, el('b', '', value), note);
          else card.append(head, socialUnavailableNode(a, true), note);
          if (value && a.fetched_at) card.append(el('small', 'muted social-fetched', `آمار گرفته‌شده ${ago(a.fetched_at)}`));
          grid.append(card);
        });
      });
      if (!grid.children.length) grid.append(el('p', 'empty', 'شبکه‌ای ثبت نشده است.'));
    }
  }

  // Private OBS monitor (§13): write-capable token link (chat send +
  // title/category edit), never shown on stream.
  function renderMonitor(m) {
    const statusEl = $('#monitorStatus');
    const revokeBtn = $('#monitorRevoke');
    if (!statusEl) return;
    if (demoMode) {
      statusEl.textContent = 'در حالت پیش‌نمایش، ساخت پیوند واقعی پس از ورود با حساب استریم فعال می‌شود.';
      if (revokeBtn) revokeBtn.disabled = true;
      return;
    }
    statusEl.textContent = m?.enabled ? 'پیوند فعال است؛ برای نمایش دوباره، پیوند تازه بسازید.' : 'مانیتور خاموش است';
    if (revokeBtn) revokeBtn.disabled = !m?.enabled;
  }

  function showSkeleton(show) {
    const box = $('#dashSkeleton');
    if (!box) return;
    if (show) {
      box.replaceChildren(skeletonList(8, 'kpi'), skeletonList(3, 'row'));
      box.hidden = false;
    } else {
      box.hidden = true;
      box.replaceChildren();
    }
  }

  async function boot() {
    const params = new URLSearchParams(location.search);
    const notice = params.get('auth');
    if (notice === 'failed') await showLoginError(params.get('failure'));
    const msgs = { ok: 'ورود انجام شد', bot: 'حساب ربات متصل شد' };

    if (demoMode) {
      showSkeleton(false);
      loadDemoDashboard();
      return;
    }

    showSkeleton(true);
    let me;
    try {
      me = await api('/me');
    } catch (e) {
      showSkeleton(false);
      if (e.status === 401) {
        $('#loginCard').hidden = false;
        return;
      }
      const errBox = $('#loginError');
      if (errBox) {
        errBox.hidden = false;
        errBox.replaceChildren(el('span', 'grow', e.message || 'خطا در برقراری ارتباط با سرور'));
        const retryBtn = el('button', 'btn sm ghost', 'تلاش دوباره');
        retryBtn.type = 'button';
        retryBtn.addEventListener('click', () => run(boot));
        errBox.append(retryBtn);
      }
      toast(e.message, true);
      return;
    }

    showSkeleton(false);
    $('#loginCard').hidden = true;
    $('#app').hidden = false;
    $('#logoutBtn').hidden = false;
    if (msgs[notice]) {
      $('#notice').hidden = false;
      $('#notice').textContent = msgs[notice];
    }

    // Batch 10: login is full-access from the first grant. Only a token
    // granted before that (missing scopes) gets ONE calm re-login notice;
    // the bot account stays the site owner's job, never the streamer's.
    const scopeNotice = $('#scopeNotice');
    if (scopeNotice && me.role === 'owner' && me.scopes_complete === false) {
      scopeNotice.hidden = false;
      scopeNotice.className = 'notice';
      scopeNotice.replaceChildren();
      scopeNotice.append(document.createTextNode('برای فعال‌شدن همه قابلیت‌ها یک بار دوباره وارد شو. '));
      const a = document.createElement('a');
      a.className = 'btn sm';
      a.href = '/auth/kick/start?role=streamer';
      a.textContent = 'ورود دوباره';
      scopeNotice.append(a);
    }
    dashRole = me.role || 'owner';
    $('#chName').textContent = me.channel.slug;
    if ($('#chAvatarWrap')) {
      $('#chAvatarWrap').replaceChildren(avatarNode(me.avatar_url || me.own_channel?.avatar_url || me.channel?.avatar_url, me.channel.slug, 'user-avatar'));
    }
    $('#planName').textContent = me.plan.name;
    // Item G: moderators see everything operational; only the short
    // owner-only list (marked data-owner-only) stays hidden for them.
    if (me.role === 'moderator') {
      document.querySelectorAll('[data-owner-only]').forEach((n) => { n.hidden = true; });
    }
    initWorkspaceTabs();
    initBatch10();
    setStatus($('#botState'), me.bot_connected ? 'ok' : '', me.bot_connected ? 'ربات: متصل' : 'ربات در حال آماده‌سازی است');
    applyDonofaStatus(me.donofa_status, me.donofa_ready);
    $('#quota').textContent = `${toFa(me.quota.used)} از ${toFa(me.quota.limit)} پیام امروز`;
    if (me.settings_error) renderSettingsError(me.settings_error);
    else fillSettings(me.settings);
    if (me.plans?.length) renderPlans(me.plans, me.plan.id);
    renderPlanState(me.plan_state || null);

    const ownerTasks = [
      loadDonationSettings(),
      ...(me.role === 'moderator' ? [] : [loadModerators()]),
      loadRewards(),
      loadChannelPoints(),
      loadDonationGif(),
      loadReports(),
      loadHistory(),
      Promise.all([
        api('/telegram').catch(() => null),
        fetch('/api/status', { cache: 'no-store' }).then((r) => r.json()).catch(() => ({})),
      ]).then(([tgRes, st]) => renderDashTgQuick(tgRes, st?.telegram_ready !== false)),
    ];
    await Promise.all([loadDashboard(), loadCommands(), loadBuiltins(), loadTimers(), loadRafflesAndPolls(), loadModChannels(me.channel.slug), ...ownerTasks]);
    PB.guardSoon();
    connect();
  }

  async function loadModChannels(currentSlug) {
    const card = $('#dashModChannelsCard');
    const list = $('#dashModChannels');
    if (!card || !list || demoMode) return;
    try {
      const d = await api('/moderator/channels');
      const items = (d?.items || []).filter((c) => c.slug && c.slug !== currentSlug);
      if (!items.length) {
        card.hidden = true;
        return;
      }
      card.hidden = false;
      list.replaceChildren(...items.map((c) => {
        const btn = el('button', 'chan-card');
        btn.type = 'button';
        const top = el('div', 'chan-top');
        top.append(el('b', 'ltr', `@${c.slug}`), el('span', `status ${c.is_live ? 'ok' : ''}`, c.is_live ? 'زنده' : 'آفلاین'));
        btn.append(top);
        if (c.stream_title) btn.append(el('div', 'chan-title', c.stream_title));
        btn.addEventListener('click', () => run(async () => {
          await api('/moderator/switch', { method: 'POST', body: { slug: c.slug } });
          location.reload();
        }));
        return btn;
      }));
    } catch {
      card.hidden = true;
    }
  }

  function initWorkspaceTabs() {
    const nav = $('#dashNav') || $('.tabs');
    if (!nav) return;
    const links = () => $$('a[href^="#"]', nav);
    const sections = () => $$('.dash-main > .dsec');

    // Batch 13: timers are their own section again (flat sidebar).
    const HASH_ALIAS = {};
    function activate(rawHash) {
      const rawId = String(rawHash || '').replace(/^#/, '');
      const targetId = HASH_ALIAS[rawId] || rawId;
      const validLink = links().find((a) => a.getAttribute('href') === `#${targetId}`);
      const activeLink = validLink || links()[0];
      if (!activeLink) return;
      const activeId = activeLink.getAttribute('href').slice(1);

      sections().forEach((sec) => {
        sec.hidden = sec.id !== activeId;
      });
      links().forEach((a) => {
        const isCurrent = a === activeLink;
        a.classList.toggle('active', isCurrent);
        if (isCurrent) a.setAttribute('aria-current', 'page');
        else a.removeAttribute('aria-current');
      });
    }

    nav.addEventListener('click', (e) => {
      const link = e.target.closest('a[href^="#"]');
      if (!link) return;
      e.preventDefault();
      const hash = link.getAttribute('href');
      if (location.hash !== hash) history.replaceState(null, '', hash);
      activate(hash);
    });
    window.addEventListener('hashchange', () => activate(location.hash));
    activate(location.hash);
  }

  async function loadModerators() {
    const list = $('#modList');
    if (!list) return;
    try {
      const d = await api('/moderators');
      list.replaceChildren();
      d.items.forEach((m) => {
        const row = el('div', 'lrow');
        const info = el('div', 'grow');
        info.append(el('span', '', m.username));
        if (m.telegram_linked) info.append(el('small', 'muted u-ms8', '· تلگرام متصل'));
        const acts = el('div', 'row');
        acts.append(
          actBtn('لینک تلگرام', async () => {
            const res = await api(`/moderators/${m.kick_user_id}/telegram-link`, { method: 'POST' });
            await PB.copyText(res.url, 'لینک تلگرام مادریتور');
          }, 'ghost'),
          actBtn('حذف', async () => {
            if (!confirm(`مادریتور «${m.username}» از این کانال حذف شود؟`)) return;
            await api(`/moderators/${m.kick_user_id}`, { method: 'DELETE' });
            await loadModerators();
          }, 'danger'),
        );
        row.append(info, acts);
        list.append(row);
      });
      empty(list, { icon: 'shield', title: 'هنوز مادریتوری اضافه نشده', note: 'مادریتورهایی که اضافه کنید با حساب استریم خودشان به این کانال دسترسی می‌گیرند.' });
    } catch (e) { /* moderators are owner-only */ }
  }

  function renderReportsData(d) {
    const hlBox = $('#reportHighlights');
    if (hlBox) {
      hlBox.replaceChildren();
      const hl = d.highlights || {};
      const c1 = el('div', 'rep-hl-card');
      c1.append(el('h4', '', 'بهترین چترهای هفته'));
      if (hl.best_chatters?.length) {
        hl.best_chatters.slice(0, 3).forEach((u, i) => c1.append(line(el('span', '', `${toFa(i + 1)}. ${u.username}`), el('small', 'num', `${toFa(u.messages)} پیام`))));
      } else c1.append(el('small', 'muted', 'هنوز پیامی ثبت نشده'));

      const c2 = el('div', 'rep-hl-card');
      c2.append(el('h4', '', 'رکورددار بیننده هفته'));
      if (hl.peak_session) {
        c2.append(
          el('b', 'bignum num', `${fmt(hl.peak_session.peak_viewers)} بیننده`),
          el('div', 'muted small', `${dateText(hl.peak_session.started_at)} · ${clock(hl.peak_session.started_at)}`),
        );
      } else c2.append(el('small', 'muted', 'استریمی در ۷ روز اخیر ثبت نشده'));

      const c3 = el('div', 'rep-hl-card');
      c3.append(el('h4', '', 'برترین دونیت‌های هفته'));
      if (hl.top_donors?.length) {
        hl.top_donors.slice(0, 3).forEach((dn) => c3.append(line(el('span', 'sensitive', dn.donor), el('small', 'num sensitive', `${fmt(dn.total)} تومان`))));
      } else c3.append(el('small', 'muted', 'دونیتی در ۷ روز اخیر ثبت نشده'));

      hlBox.append(c1, c2, c3);
    }

    const barsBox = $('#weekBars');
    if (barsBox) {
      barsBox.replaceChildren();
      const week = d.week || [];
      const maxScore = Math.max(1, ...week.map((w) => (Number(w.chat) || 0) + (Number(w.minutes) || 0) * 2));
      week.forEach((w) => {
        const score = (Number(w.chat) || 0) + (Number(w.minutes) || 0) * 2;
        const pct = Math.max(6, Math.round((score / maxScore) * 100));
        const col = el('div', 'rep-col');
        const bar = el('div', 'rep-bar');
        bar.style.height = `${pct}%`;
        bar.title = `${w.day}: ${toFa(w.minutes)} دقیقه · ${toFa(w.chat)} پیام`;
        col.append(el('b', 'num', w.chat ? toFa(w.chat) : '۰'), bar, el('small', 'num', w.day.slice(5)));
        barsBox.append(col);
      });
    }

    const strip = $('#weekStrip');
    strip.replaceChildren();
    (d.week || []).forEach((w) => {
      strip.append(line(
        el('span', 'num', w.day),
        el('small', '', `${toFa(w.minutes)} دقیقه زنده · ${toFa(w.chat)} پیام · ${toFa(w.donations)} دونیت`),
      ));
    });
    empty(strip, { icon: 'clock', title: 'داده‌ی هفتگی ثبت نشده', note: 'با شروع استریم‌ها خلاصه‌ی ۷ روزه اینجا ساخته می‌شود.' });

    const list = $('#reportsList');
    list.replaceChildren();
    (d.sessions || []).forEach((r) => {
      const dur = `${toFa(Math.floor(r.duration_sec / 3600))}س ${toFa(Math.floor((r.duration_sec % 3600) / 60))}د`;
      const info = el('div', 'grow');
      info.append(
        el('b', '', `${dateTimeText(r.started_at)}${r.live ? ' (زنده)' : ''} — ${dur}`),
        el('div', 'muted', `اوج ${toFa(r.peak_viewers)} · میانگین ${toFa(r.avg_viewers)} · ${toFa(r.chat)} پیام از ${toFa(r.chatters)} نفر · ${toFa(r.follows)} فالو · ${toFa(r.subs)} ساب · ${toFa(r.donations)} دونیت (${fmt(r.donations_total)} تومان)`),
      );
      if (r.top_chatters?.length || r.top_donor) {
        const extra = [];
        if (r.top_chatters?.length) extra.push(`فعال‌ترین چترها: ${r.top_chatters.slice(0, 3).map((c) => `${c.username} (${toFa(c.messages)})`).join('، ')}`);
        if (r.top_donor) extra.push(`برترین حامی: ${r.top_donor.donor} (${fmt(r.top_donor.amount)} تومان)`);
        info.append(el('small', 'muted', extra.join(' · ')));
      }
      const row = el('div', 'lrow');
      row.append(info);
      list.append(row);
    });
    empty(list, { icon: 'clock', title: 'هنوز استریمی ثبت نشده', note: 'بعد از اولین استریم متصل، گزارش هر جلسه اینجا ذخیره می‌شود.' });
  }

  async function loadHistory() {
    const box = $('#historyList');
    if (!box || demoMode) return;
    try {
      const d = await api('/history');
      box.replaceChildren();
      (d.items || []).forEach((h) => {
        const row = el('div', 'lrow');
        const info = el('div', 'grow');
        info.append(el('span', '', h.details || h.action));
        info.append(el('small', 'muted u-ms8', `· ${h.actor || '—'} (${h.actor_role_label || h.actor_role})`));
        row.append(info, el('small', 'muted', `${ago(h.created_at)} · ${dateTimeText(h.created_at)}`));
        box.append(row);
      });
      empty(box, { icon: 'shield', title: 'هنوز تغییری ثبت نشده', note: 'ورودها و تغییر تنظیمات اینجا دیده می‌شود.' });
    } catch { /* history is best-effort */ }
  }

  async function loadReports() {
    try {
      const d = await api('/reports');
      renderReportsData(d);
    } catch (e) { /* reports are optional */ }
  }

  function renderRaffleState(active, items) {
    const box = $('#activeRaffleBox');
    const hist = $('#raffleHistory');
    if (box) {
      box.replaceChildren();
      if (!active) {
        box.append(emptyState({ icon: 'trophy', title: 'قرعه‌کشی فعالی باز نیست', note: 'با شروع قرعه‌کشی، بینندگان با !شرکت وارد می‌شوند.' }));
      } else {
        const card = el('div', 'stack');
        card.append(
          el('b', '', `قرعه‌کشی فعال: ${active.title}`),
          el('small', 'muted', `تعداد شرکت‌کنندگان: ${toFa(active.entries_count || 0)} نفر (دستور چت: ${prefix}شرکت)`),
        );
        const acts = el('div', 'row');
        acts.append(
          actBtn('انتخاب برنده تصادفی', async () => {
            if (demoMode) {
              const winner = active.entries?.[0]?.username || 'DemoFan';
              box.replaceChildren(el('div', 'raffle-winner', `برنده قرعه‌کشی «${active.title}»: @${winner}`));
              demoRaffle = null;
              toast(`برنده: @${winner}`);
              return;
            }
            const res = await api(`/raffles/${active.id}/draw`, { method: 'POST' });
            toast(`برنده قرعه‌کشی: @${res.item.winner_username}`);
            await loadRafflesAndPolls();
          }, 'kick'),
          actBtn('بستن قرعه‌کشی', async () => {
            if (demoMode) { demoRaffle = null; renderRaffleState(null, []); return; }
            await api(`/raffles/${active.id}/close`, { method: 'POST' });
            await loadRafflesAndPolls();
          }),
        );
        card.append(acts);
        box.append(card);
      }
    }
    if (hist) {
      hist.replaceChildren();
      (items || []).filter((r) => r.status !== 'open').slice(0, 5).forEach((r) => {
        hist.append(line(
          el('span', '', r.title),
          el('small', 'muted', r.winner_username ? `برنده: @${r.winner_username}` : 'بسته‌شده'),
        ));
      });
    }
  }

  function renderPollState(active, items) {
    const box = $('#activePollBox');
    const hist = $('#pollHistory');
    if (box) {
      box.replaceChildren();
      if (!active) {
        box.append(emptyState({ icon: 'chat', title: 'نظرسنجی فعالی باز نیست', note: 'پرسش و گزینه‌ها را بسازید تا بینندگان با !رای شماره رأی دهند.' }));
      } else {
        const wrap = el('div', 'stack');
        wrap.append(el('b', '', active.question), el('small', 'muted', `مجموع آرا: ${toFa(active.total_votes || 0)}`));
        (active.options || []).forEach((o) => {
          const opt = el('div', 'poll-opt');
          opt.append(
            line(el('span', '', `${toFa(o.index)}. ${o.label}`), el('small', 'num', `${toFa(o.votes)} رأی (${toFa(o.percent)}٪)`)),
          );
          const barW = el('div', 'poll-bar-wrap');
          const bar = el('div', 'poll-bar');
          bar.style.width = `${o.percent || 0}%`;
          barW.append(bar);
          opt.append(barW);
          wrap.append(opt);
        });
        wrap.append(actBtn('بستن نظرسنجی و اعلام نتیجه', async () => {
          if (demoMode) { demoPoll = null; renderPollState(null, []); toast('نظرسنجی بسته شد'); return; }
          await api(`/polls/${active.id}/close`, { method: 'POST' });
          toast('نظرسنجی بسته شد');
          await loadRafflesAndPolls();
        }, 'danger'));
        box.append(wrap);
      }
    }
    if (hist) {
      hist.replaceChildren();
      (items || []).filter((p) => p.status !== 'open').slice(0, 4).forEach((p) => {
        hist.append(line(el('span', '', p.question), el('small', 'num muted', `${toFa(p.total_votes)} رأی`)));
      });
    }
  }

  async function loadRafflesAndPolls() {
    if (demoMode) {
      renderRaffleState(demoRaffle, []);
      renderPollState(demoPoll, []);
      return;
    }
    const [r, p] = await Promise.all([api('/raffles').catch(() => ({})), api('/polls').catch(() => ({}))]);
    renderRaffleState(r.active, r.items);
    renderPollState(p.active, p.items);
    loadEngagement();
  }

  async function loadDonationSettings() {
    try {
      const s = await api('/donations/settings');
      $('#goalTitleIn').value = s.goal_title || '';
      $('#goalTargetIn').value = s.goal_target || '';
      $('#thanksTextIn').value = s.thanks_text || '';
      $('#minAlertIn').value = s.min_alert_amount || '';
      applyDonationPlatform(s.platform || 'donofa');
    } catch (e) { /* donation settings are optional */ }
    loadReymitStatus();
  }

  function applyDonationPlatform(platform) {
    document.querySelectorAll('#donPlatformSeg button').forEach((b) => {
      const on = b.dataset.platform === platform;
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    // فقط فرم پلتفرم انتخاب‌شده دیده شود: دونوفا یعنی بدون فرم توکن ریمیت.
    const showReymit = platform === 'reymit' || platform === 'both';
    ['#reymitStatusNote', '#reymitTokenForm', '#reymitHint'].forEach((sel) => {
      const n = $(sel);
      if (n) n.hidden = !showReymit;
    });
    const donofaSummary = $('#donofaPlatformSummary');
    if (donofaSummary) donofaSummary.hidden = platform === 'reymit';
  }

  async function loadReymitStatus() {
    const note = $('#reymitStatusNote');
    if (!note || demoMode) return;
    try {
      const d = await api('/donations/platform');
      applyDonationPlatform(d.platform || 'donofa');
      const r = d.reymit || {};
      note.textContent = r.configured
        ? `ریمیت وصل است${r.slug ? ` (${r.slug})` : ''}${r.last_sync_at ? ` — آخرین همگام‌سازی ${new Date(r.last_sync_at).toLocaleTimeString('fa-IR')}` : ''}${r.error ? ` — خطا: ${r.error}` : ''}`
        : 'ریمیت: توکن ثبت نشده است.';
    } catch (e) { /* status is best-effort */ }
  }

  // --- Batch 14 engagement cards ---
  const faNum = (n) => Number(n || 0).toLocaleString('fa-IR');
  function renderEngagement(eng) {
    const dropBox = $('#activeDropBox');
    if (dropBox) {
      dropBox.replaceChildren();
      if (eng?.drop) {
        dropBox.append(el('p', 'muted', `دراپ فعال: ${faNum(eng.drop.amount)} امتیاز — ${faNum(eng.drop.claims)} نفر گرفته‌اند (دستور: !${eng.drop.claim_command})`));
        const stop = el('button', 'btn sm ghost', 'پایان دراپ');
        stop.type = 'button';
        stop.addEventListener('click', () => run(async () => {
          await api('/engagement/drop/stop', { method: 'POST' });
          toast('دراپ تمام شد');
          await loadEngagement();
        }));
        dropBox.append(stop);
      } else {
        dropBox.append(el('p', 'muted', 'دراپ فعالی نیست.'));
      }
    }
    const predBox = $('#activePredictionBox');
    if (predBox) {
      predBox.replaceChildren();
      const pred = eng?.prediction;
      if (pred) {
        predBox.append(el('p', '', `🔮 ${pred.title} — استخر ${faNum(pred.total_pool)} امتیاز از ${faNum(pred.bettors)} نفر (${pred.status === 'locked' ? 'شرط‌بندی بسته' : 'شرط‌بندی باز'})`));
        pred.options.forEach((o, i) => {
          const row = el('div', 'row between u-mt10');
          row.append(el('span', '', `${faNum(i + 1)}) ${o} — ${faNum(pred.pools[i])} امتیاز`));
          const win = el('button', 'btn sm ghost', 'برنده شد');
          win.type = 'button';
          win.addEventListener('click', () => run(async () => {
            await api('/engagement/prediction/resolve', { method: 'POST', body: { winning_option: i } });
            toast('نتیجه پیش‌بینی اعلام و پرداخت شد');
            await loadEngagement();
          }));
          row.append(win);
          predBox.append(row);
        });
        const actions = el('div', 'row u-mt10');
        const lock = el('button', 'btn sm ghost', 'بستن شرط‌بندی');
        lock.type = 'button';
        lock.addEventListener('click', () => run(async () => {
          await api('/engagement/prediction/lock', { method: 'POST' });
          await loadEngagement();
        }));
        const cancel = el('button', 'btn sm ghost', 'لغو و بازگشت امتیازها');
        cancel.type = 'button';
        cancel.addEventListener('click', () => run(async () => {
          await api('/engagement/prediction/cancel', { method: 'POST' });
          toast('پیش‌بینی لغو و امتیازها برگشت');
          await loadEngagement();
        }));
        actions.append(lock, cancel);
        predBox.append(actions);
      } else {
        predBox.append(el('p', 'muted', 'پیش‌بینی فعالی نیست.'));
      }
    }
    const queueBox = $('#queueBox');
    if (queueBox) {
      queueBox.replaceChildren();
      const q = eng?.queue;
      if (q) {
        queueBox.append(el('p', 'muted', `صف ${q.is_open ? 'باز' : 'بسته'}${q.title ? ` — ${q.title}` : ''} — ${faNum(q.total)} نفر`));
        (q.entries || []).slice(0, 20).forEach((e) => {
          const row = el('div', 'row between u-mt10');
          row.append(el('span', '', `${faNum(e.position)}. @${e.username}${e.note ? ` (${e.note})` : ''}`));
          const rm = el('button', 'btn sm ghost', 'حذف');
          rm.type = 'button';
          rm.addEventListener('click', () => run(async () => {
            await api('/engagement/queue', { method: 'POST', body: { action: 'remove', username: e.username } });
            await loadEngagement();
          }));
          row.append(rm);
          queueBox.append(row);
        });
      }
    }
  }

  async function loadEngagement() {
    if (demoMode) { renderEngagement(null); return; }
    const eng = await api('/engagement').catch(() => null);
    renderEngagement(eng);
  }

  $('#cmdSearch')?.addEventListener('input', () => {
    clearTimeout(debounce);
    debounce = setTimeout(() => run(loadCommands), 260);
  });
  $('#builtinSearch')?.addEventListener('input', () => renderBuiltins(builtinCache));

  $('#raffleForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const title = $('#raffleTitle').value.trim();
    if (!title) return;
    run(async () => {
      if (demoMode) {
        demoRaffle = { id: 1, title, entries_count: 3, entries: [{ username: 'DemoFan' }, { username: 'Sara' }, { username: 'Mahan' }] };
        $('#raffleTitle').value = '';
        renderRaffleState(demoRaffle, []);
        toast('قرعه‌کشی در پیش‌نمایش شروع شد');
        return;
      }
      await api('/raffles', { method: 'POST', body: { title } });
      $('#raffleTitle').value = '';
      toast('قرعه‌کشی در چت شروع شد');
      await loadRafflesAndPolls();
    });
  });

  $('#pollForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const question = $('#pollQuestion').value.trim();
    const options = $('#pollOptions').value.split(/[,،\n]/).map((s) => s.trim()).filter(Boolean);
    if (!question || options.length < 2) {
      toast('پرسش و حداقل ۲ گزینه لازم است', true);
      return;
    }
    run(async () => {
      if (demoMode) {
        demoPoll = {
          id: 1,
          question,
          total_votes: 5,
          options: options.slice(0, 6).map((label, i) => ({ index: i + 1, label, votes: i === 0 ? 3 : 1, percent: i === 0 ? 60 : 20 })),
        };
        e.target.reset();
        renderPollState(demoPoll, []);
        toast('نظرسنجی در پیش‌نمایش شروع شد');
        return;
      }
      await api('/polls', { method: 'POST', body: { question, options } });
      e.target.reset();
      toast('نظرسنجی در چت شروع شد');
      await loadRafflesAndPolls();
    });
  });

  document.querySelectorAll('#donPlatformSeg button').forEach((b) => {
    b.addEventListener('click', () => run(async () => {
      if (demoMode) { applyDonationPlatform(b.dataset.platform); return; }
      const s = await api('/donations/settings', { method: 'PUT', body: { platform: b.dataset.platform } });
      applyDonationPlatform(s.platform || b.dataset.platform);
      toast('پلتفرم دونیت ذخیره شد');
      await loadDashboard();
      loadReymitStatus();
    }));
  });

  $('#reymitTokenForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    run(async () => {
      if (demoMode) { toast('در پیش‌نمایش توکن ثبت نمی‌شود'); return; }
      await api('/reymit/token', { method: 'PUT', body: { api_token: $('#reymitTokenIn').value.trim() } });
      $('#reymitTokenIn').value = '';
      toast('توکن ریمیت ثبت و دونیت‌ها همگام شدند');
      await loadDashboard();
      loadReymitStatus();
    });
  });

  $('#reymitSyncBtn')?.addEventListener('click', () => run(async () => {
    if (demoMode) { toast('همگام‌سازی ریمیت در پیش‌نمایش انجام شد'); return; }
    await api('/reymit/sync', { method: 'POST' });
    toast('دونیت‌های ریمیت همگام شدند');
    await loadDashboard();
    loadReymitStatus();
  }));

  $('#reymitDeleteBtn')?.addEventListener('click', () => run(async () => {
    if (demoMode) return;
    await api('/reymit/token', { method: 'DELETE' });
    toast('توکن ریمیت حذف شد');
    await loadDashboard();
    loadReymitStatus();
  }));

  $('#dropForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    run(async () => {
      if (demoMode) { toast('دراپ در پیش‌نمایش شروع شد'); return; }
      await api('/engagement/drop', {
        method: 'POST',
        body: {
          amount: Number($('#dropAmount').value),
          minutes: Number($('#dropMinutes').value) || 5,
          claim_command: $('#dropClaim').value.trim() || 'دریافت',
        },
      });
      toast('دراپ امتیاز در چت شروع شد');
      await loadEngagement();
    });
  });

  $('#predictionForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    run(async () => {
      if (demoMode) { toast('پیش‌بینی در پیش‌نمایش شروع شد'); return; }
      await api('/engagement/prediction', {
        method: 'POST',
        body: { title: $('#predTitle').value.trim(), options: $('#predOptions').value },
      });
      e.target.reset();
      toast('پیش‌بینی در چت شروع شد');
      await loadEngagement();
    });
  });

  $('#queueForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    run(async () => {
      if (demoMode) { toast('صف در پیش‌نمایش باز شد'); return; }
      await api('/engagement/queue', { method: 'POST', body: { action: 'open', title: $('#queueTitle').value.trim() } });
      toast('صف باز شد');
      await loadEngagement();
    });
  });
  $('#queueNextBtn')?.addEventListener('click', () => run(async () => {
    if (demoMode) return;
    const r = await api('/engagement/queue', { method: 'POST', body: { action: 'next' } });
    toast(r.called ? `نفر بعد: @${r.called.username}` : 'صف خالی است');
    await loadEngagement();
  }));
  $('#queueCloseBtn')?.addEventListener('click', () => run(async () => {
    if (demoMode) return;
    await api('/engagement/queue', { method: 'POST', body: { action: 'close' } });
    toast('صف بسته شد');
    await loadEngagement();
  }));
  $('#queueClearBtn')?.addEventListener('click', () => run(async () => {
    if (demoMode) return;
    await api('/engagement/queue', { method: 'POST', body: { action: 'clear' } });
    toast('صف خالی شد');
    await loadEngagement();
  }));

  $('#syncDonofaBtn')?.addEventListener('click', () => run(async () => {
    if (demoMode) { toast('همگام‌سازی دونوفا در پیش‌نمایش انجام شد'); return; }
    const btn = $('#syncDonofaBtn');
    btn.disabled = true;
    try {
      const d = await api('/donofa/sync', { method: 'POST' });
      applyDonofaStatus(d.donofa_status, true);
      await loadDashboard();
      toast('دونیت‌ها و هدف Donofa همگام‌سازی شدند');
    } finally {
      btn.disabled = false;
    }
  }));

  $('#cmdForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    run(async () => {
      const id = editingCommandId;
      const body = {
        name: $('#cmdName').value.trim(),
        response: $('#cmdResponse').value.trim(),
        aliases: $('#cmdAliases').value.split(/[,،]/).map((name) => name.trim()).filter(Boolean),
        cooldown_sec: Number($('#cmdCooldown').value),
        user_cooldown_sec: Number($('#cmdUserCooldown').value),
        required_role: $('#cmdRole').value,
        live_only: $('#cmdLiveOnly').checked,
      };
      await api(id ? `/commands/${id}` : '/commands', { method: id ? 'PATCH' : 'POST', body });
      resetCommandForm();
      toast(id ? 'دستور ویرایش شد' : 'دستور ذخیره شد');
      await loadCommands();
    });
  });
  $('#cmdCancel')?.addEventListener('click', resetCommandForm);

  $('#timerForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    run(async () => {
      const id = editingTimerId;
      const body = {
        name: $('#timerName').value.trim(),
        message: $('#timerMessage').value.trim(),
        interval_sec: Number($('#timerMinutes').value) * 60,
      };
      await api(id ? `/timers/${id}` : '/timers', { method: id ? 'PATCH' : 'POST', body });
      resetTimerForm();
      toast(id ? 'تایمر ویرایش شد' : 'تایمر ذخیره شد');
      await loadTimers();
    });
  });
  $('#timerCancel')?.addEventListener('click', resetTimerForm);

  $('#rewardForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    run(async () => {
      const id = editingRewardId;
      const body = {
        name: $('#rewardName').value.trim(),
        description: $('#rewardDescription').value.trim(),
        cost_points: Number($('#rewardCost').value),
      };
      await api(id ? `/rewards/${id}` : '/rewards', { method: id ? 'PATCH' : 'POST', body });
      resetRewardForm();
      toast(id ? 'جایزه ویرایش شد' : 'جایزه ذخیره شد');
      await loadRewards();
    });
  });
  $('#rewardCancel')?.addEventListener('click', resetRewardForm);

  $('#cpRefreshBtn')?.addEventListener('click', () => run(loadChannelPoints));
  $('#cpEditorClose')?.addEventListener('click', closeCpEditor);
  $('#cpPreviewBtn')?.addEventListener('click', () => run(previewCpActions));
  $('#cpSaveActions')?.addEventListener('click', () => run(async () => {
    if (!cpEditorRewardId || !cpDraft) return;
    const payload = cpDraftPayload();
    if (demoMode) {
      cpData.actions = cpData.actions || {};
      cpData.actions[cpEditorRewardId] = payload;
      renderChannelPoints(cpData);
      toast('اکشن‌ها در پیش‌نمایش ذخیره شد');
      return;
    }
    const r = await api(`/channel-points/rewards/${encodeURIComponent(cpEditorRewardId)}/actions`,
      { method: 'PUT', body: payload });
    cpDraft = r.action;
    toast('اکشن‌های جایزه ذخیره شد 🎬');
    await loadChannelPoints();
  }));
  $('#cpTestOverlayBtn')?.addEventListener('click', () => run(async () => {
    if (!cpEditorRewardId) return;
    if (demoMode) { toast('تست اورلی در پیش‌نمایش فعال نیست؛ پیش‌نمایش را ببین'); return; }
    await api(`/channel-points/rewards/${encodeURIComponent(cpEditorRewardId)}/actions/test`,
      { method: 'POST', body: { reward_title: cpEditorReward?.title || '' } });
    toast('تست به اورلی فرستاده شد؛ اگر OBS باز است الان پخش می‌شود');
  }));
  $('#cpOverlayCreate')?.addEventListener('click', () => run(async () => {
    if (demoMode) { toast('ساخت لینک در پیش‌نمایش فعال نیست'); return; }
    if (!confirm('لینک تازه ساخته شود؟ لینک قبلی اورلی چنل‌پوینت/گیف دونیت باطل می‌شود.')) return;
    const r = await api('/overlay/token', { method: 'POST' });
    const url = `${location.origin}/redeem-overlay.html#${String(r.url).split('#')[1] || ''}`;
    const input = $('#cpOverlayUrl');
    input.value = url; input.hidden = false;
    $('#cpOverlayCopy').hidden = false;
    toast('لینک اورلی چنل‌پوینت ساخته شد');
  }));
  $('#cpOverlayCopy')?.addEventListener('click', () => run(async () => {
    await navigator.clipboard.writeText($('#cpOverlayUrl').value);
    toast('لینک کپی شد');
  }));
  $('#cpCancel')?.addEventListener('click', resetCpForm);
  $('#cpForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    run(async () => {
      const body = {
        title: $('#cpTitle').value.trim(),
        description: $('#cpDescription').value.trim(),
        cost: Number($('#cpCost').value),
        background_color: $('#cpColor').value,
        is_user_input_required: $('#cpInputRequired').checked,
        should_redemptions_skip_request_queue: $('#cpSkipQueue').checked,
        enabled: $('#cpEnabled').checked,
      };
      if (demoMode) {
        if (editingCpRewardId) {
          const r = cpData.rewards.find((x) => x.id === editingCpRewardId);
          if (r) Object.assign(r, body);
          toast('جایزه در پیش‌نمایش ویرایش شد');
        } else {
          cpData.rewards.push({ id: `demo-reward-${Date.now()}`, is_paused: false, can_manage: true, sound: null, ...body });
          toast('جایزه در پیش‌نمایش ساخته شد');
        }
        resetCpForm();
        renderChannelPoints(cpData);
        return;
      }
      const id = editingCpRewardId;
      await api(id ? `/channel-points/rewards/${encodeURIComponent(id)}` : '/channel-points/rewards', {
        method: id ? 'PATCH' : 'POST', body,
      });
      resetCpForm();
      toast(id ? 'جایزه ویرایش شد' : 'جایزه ساخته شد');
      await loadChannelPoints();
    });
  });

  $('#pointsAdjustForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    run(async () => {
      const r = await api('/points/adjust', {
        method: 'POST',
        body: { username: $('#pointsUser').value.trim(), delta: Number($('#pointsDelta').value) },
      });
      toast(`امتیاز ${r.username}: ${r.applied > 0 ? '+' : ''}${fmt(r.applied)} (موجودی: ${fmt(r.points)})`);
      e.target.reset();
      await Promise.all([loadDashboard(), loadHistory()]);
    });
  });

  $('#refreshHistoryBtn')?.addEventListener('click', () => run(loadHistory));

  $('#modForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    run(async () => {
      await api('/moderators', { method: 'POST', body: { username: $('#modName').value.trim() } });
      e.target.reset();
      toast('مادریتور اضافه شد');
      await loadModerators();
    });
  });

  $('#donGoalForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    run(async () => {
      await api('/donations/settings', {
        method: 'PUT',
        body: {
          goal_title: $('#goalTitleIn').value.trim(),
          goal_target: Number($('#goalTargetIn').value) || 0,
          thanks_text: $('#thanksTextIn').value.trim(),
          min_alert_amount: Number($('#minAlertIn').value) || 0,
        },
      });
      toast('تنظیمات دونیت ذخیره شد');
      await loadDashboard();
    });
  });

  $('#botMasterSwitch')?.addEventListener('change', (e) => run(async () => {
    const enabled = e.target.checked;
    if (demoMode) {
      demoBotEnabled = enabled;
      applyBotPower(enabled);
      toast(enabled ? 'پاتوق‌بات در پیش‌نمایش روشن شد' : 'پاتوق‌بات در پیش‌نمایش خاموش شد');
      return;
    }
    const res = await api('/bot/toggle', { method: 'POST', body: { enabled } });
    applyBotPower(res.bot_enabled !== false);
    toast(res.bot_enabled !== false ? 'پاتوق‌بات روشن شد' : 'پاتوق‌بات خاموش شد');
  }));

  $('#settingsForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    run(async () => {
      const s = await api('/settings', {
        method: 'PUT',
        body: {
          prefix: $('#setPrefix').value.trim(),
          bot_name: $('#setName').value.trim(),
          greeting: $('#setGreeting').value.trim(),
          banned_words: $('#setBanned').value.split(/[,،]/).map((w) => w.trim()).filter(Boolean),
          streamer_usernames: $('#setStreamers').value.split(/[,،]/).map((w) => w.trim()).filter(Boolean),
          stream_safe: $('#setStreamSafe').checked,
          features: {
            greeting: $('#featGreeting')?.checked !== false,
            filters: $('#featFilters')?.checked !== false,
            timers: $('#featTimers')?.checked !== false,
            donofa_thanks: $('#featDonofa')?.checked !== false,
            loyalty: $('#featLoyalty')?.checked !== false,
            raffles_polls: $('#featRafflesPolls')?.checked !== false,
          },
          moderation_filters: {
            links: $('#filterLinks').checked,
            allowed_domains: $('#allowedDomains').value.split(/[,،]/).map((domain) => domain.trim()).filter(Boolean),
            caps: $('#filterCaps').checked,
            repeated: $('#filterRepeated').checked,
            duplicates: $('#filterDuplicates').checked,
            max_message_length: Number($('#maxMessageLength').value),
          },
        },
      });
      fillSettings(s);
      toast('تنظیمات ذخیره شد');
    });
  });

  $('#exportSettings')?.addEventListener('click', () => run(async () => {
    const data = await api('/settings/export');
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = el('a');
    link.href = url;
    link.download = `patoghbot-settings-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast('فایل تنظیمات دریافت شد');
  }));

  $('#importSettingsBtn')?.addEventListener('click', () => $('#settingsImport').click());
  $('#settingsImport')?.addEventListener('change', async (event) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    try {
      if (file.size > 4 * 1024 * 1024) throw new Error('حجم فایل از ۴ مگابایت بیشتر است');
      const data = JSON.parse(await file.text());
      if (!confirm('تنظیمات، دستورها و تایمرهای این کانال با فایل جایگزین شوند؟ کلیدها و داده‌های دیگر تغییر نمی‌کنند.')) return;
      const result = await api('/settings/import', { method: 'PUT', body: data });
      fillSettings(result.settings);
      await Promise.all([loadDashboard(), loadCommands(), loadTimers()]);
      toast('تنظیمات، دستورها و تایمرها وارد شدند');
    } catch (e) {
      toast(e.message, true);
    } finally {
      input.value = '';
    }
  });

  $('#songForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const input = $('#songIn');
    const query = input.value.trim();
    if (!query) return;
    run(async () => {
      if (demoMode) { toast('جست‌وجوی آهنگ در پیش‌نمایش فعال نیست'); return; }
      const box = $('#songMatches');
      box.replaceChildren(el('p', 'muted u-fs12', 'در حال جست‌وجو در یوتیوب…'));
      const r = await api('/songs/search', { method: 'POST', body: { query } });
      box.replaceChildren();
      if (!r.items?.length) {
        empty(box, { icon: 'music', title: 'نتیجه‌ای پیدا نشد', note: 'نام خواننده و آهنگ را دقیق‌تر بنویس.' });
        return;
      }
      box.append(el('p', 'muted u-fs12', 'بهترین نتیجه‌ها — برای افزودن به صف انتخاب کن:'));
      r.items.forEach((item) => {
        const acts = el('div', 'row');
        acts.append(actBtn('افزودن', async () => {
          const added = await api('/songs', { method: 'POST', body: { video: item } });
          input.value = '';
          box.replaceChildren();
          renderSongs(added.view);
          toast(added.now_playing ? 'در حال پخش است' : `به صف اضافه شد؛ جایگاه ${toFa(added.position)}`);
        }, ''));
        box.append(songRow(item, acts));
      });
    });
  });

  $$('#songModeSeg button').forEach((b) => b.addEventListener('click', () => run(async () => {
    if (demoMode) { toast('تغییر حالت پخش در پیش‌نمایش ثبت شد'); return; }
    const r = await api('/songs/settings', { method: 'PUT', body: { mode: b.dataset.mode } });
    renderSongs(r.view);
    toast('حالت پخش آهنگ ذخیره شد');
  })));
  $('#songPauseBtn')?.addEventListener('click', () => run(async () => {
    const r = await api('/songs/control', { method: 'POST', body: { action: songView?.paused ? 'resume' : 'pause' } });
    renderSongs(r.view);
  }));
  $('#songSkipBtn')?.addEventListener('click', () => run(async () => {
    const r = await api('/songs/control', { method: 'POST', body: { action: 'skip' } });
    renderSongs(r.view);
  }));
  $('#songVolume')?.addEventListener('change', (e) => run(async () => {
    const r = await api('/songs/control', { method: 'POST', body: { action: 'volume', value: Number(e.target.value) } });
    renderSongs(r.view);
  }));
  $('#songPlayerCreate')?.addEventListener('click', () => run(async () => {
    if (!confirm('لینک تازه ساخته شود؟ لینک قبلی پخش‌کننده و اورلی چنل‌پوینت/گیف دونیت از کار می‌افتد.')) return;
    const data = await api('/songs/player-link', { method: 'POST', body: {} });
    $('#songPlayerUrl').value = `${location.origin}${data.url}`;
    toast('لینک پخش‌کننده ساخته شد؛ در OBS به‌عنوان Browser Source بگذارش');
  }));
  $('#songPlayerCopy')?.addEventListener('click', () => run(async () => {
    const v = $('#songPlayerUrl').value;
    if (!v) { toast('اول لینک را بساز', true); return; }
    await navigator.clipboard.writeText(v);
    toast('لینک کپی شد');
  }));
  $('#songSettingsForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    run(async () => {
      if (demoMode) { toast('تنظیمات صف در پیش‌نمایش ثبت شد'); return; }
      const r = await api('/songs/settings', {
        method: 'PUT',
        body: {
          max_duration_sec: Math.round(Number($('#songMaxMin').value) || 10) * 60,
          queue_cap: Number($('#songQueueCap').value),
          per_user_limit: Number($('#songPerUser').value),
          user_cooldown_sec: Number($('#songCooldown').value),
          skip_votes_needed: Number($('#songSkipVotes').value),
          show_card: $('#songShowCard').checked,
          card_position: $('#songCardPos').value,
          video_visible: $('#songVideoVisible').checked,
        },
      });
      renderSongs(r.view);
      toast('تنظیمات صف آهنگ ذخیره شد');
    });
  });


  $('#socialForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    run(async () => {
      if (demoMode) { toast('ذخیره آیدی در پیش‌نمایش انجام شد'); return; }
      const s = await api('/settings', {
        method: 'PUT',
        body: { social: collectSocial() },
      });
      fillSettings(s);
      toast('حساب‌های شبکه‌های اجتماعی ذخیره شد');
      await loadDashboard();
    });
  });

  $('#monitorCreate')?.addEventListener('click', () => run(async () => {
    if (demoMode) { toast('ساخت پیوند مانیتور در پیش‌نمایش فعال نیست', true); return; }
    const data = await api('/monitor/token', { method: 'POST' });
    $('#monitorUrl').value = `${location.origin}${data.url}`;
    $('#monitorOutput').hidden = false;
    $('#monitorStatus').textContent = 'پیوند تازه فعال شد؛ پیوند قبلی دیگر کار نمی‌کند.';
    $('#monitorRevoke').disabled = false;
  }));

  $('#monitorCopy')?.addEventListener('click', () => run(async () => {
    await navigator.clipboard.writeText($('#monitorUrl').value);
    toast('پیوند کپی شد');
  }));

  $('#monitorRevoke')?.addEventListener('click', () => run(async () => {
    if (!confirm('پیوند مانیتور فوراً از کار بیفتد؟')) return;
    await api('/monitor/token', { method: 'DELETE' });
    $('#monitorUrl').value = '';
    $('#monitorOutput').hidden = true;
    renderMonitor({ enabled: false });
    toast('پیوند مانیتور لغو شد');
  }));

  $('#refreshSocialBtn')?.addEventListener('click', () => run(async () => {
    if (demoMode) {
      toast('آمار شبکه‌های اجتماعی به‌روز شد');
      return;
    }
    const btn = $('#refreshSocialBtn');
    btn.disabled = true;
    try {
      await loadSocialStats({ force: true });
      toast('شبکه‌های اجتماعی به‌روز شد');
    } finally {
      btn.disabled = false;
    }
  }));

  $('#claimProBtn')?.addEventListener('click', () => run(async () => {
    const btn = $('#claimProBtn');
    if (btn) btn.disabled = true;
    try {
      const r = await api('/plan/claim-pro', { method: 'POST' });
      renderPlanState(r.plan_state || null);
      if (r.plan_state) $('#planName').textContent = r.plan_state.effective_plan_name;
      toast('یک ماه پرو رایگان برای کانال شما فعال شد');
    } finally {
      if (btn) btn.disabled = false;
    }
  }));

  $('#logoutBtn')?.addEventListener('click', () => run(async () => {
    await api('/logout', { method: 'POST' });
    location.href = '/dashboard.html';
  }));

  // Counters and the queue refresh over the same socket the cockpit uses, with backoff.
  function connect() {
    let retry = 0;
    const open = () => {
      const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
      ws.onopen = () => { retry = 0; };
      ws.onmessage = (e) => {
        let m;
        try { m = JSON.parse(e.data); } catch { return; }
        if (m.type === 'counters') {
          clearTimeout(debounce);
          debounce = setTimeout(() => run(loadDashboard), 300);
        } else if (m.type === 'channel_points') {
          run(loadChannelPoints);
        } else if (m.type === 'songs') {
          renderSongs(m.data);
        } else if (m.type === 'raffle' || m.type === 'poll') {
          run(loadRafflesAndPolls);
        } else if (m.type === 'settings' && m.data) {
          fillSettings(m.data);
        }
      };
      ws.onclose = () => setTimeout(open, Math.min(10000, 500 * 2 ** retry++));
    };
    open();
  }

  function loadDemoDashboard() {
    demoMode = true;
    $('#loginCard').hidden = true;
    $('#app').hidden = false;
    $('#notice').hidden = false;
    $('#notice').textContent = 'پیش‌نمایش داشبورد فعال است — داده‌ها نمایشی هستند و از کانال واقعی نمی‌آیند.';
    $('#chName').textContent = 'PatoghDemo';
    if ($('#chAvatarWrap')) $('#chAvatarWrap').replaceChildren(avatarNode(null, 'PatoghDemo', 'user-avatar'));
    $('#planName').textContent = 'پرو (پیش‌نمایش)';
    if ($('#dashUpdated')) $('#dashUpdated').textContent = 'پیش‌نمایش — دادهٔ واقعی نیست';
    initWorkspaceTabs();
    initBatch10();
    applyDonationPlatform('donofa');
    renderTopDonators([
      { donor: 'DemoFan', total: 850000, count: 4, last_at: Date.now() - 3600e3 },
      { donor: 'Niloofar', total: 500000, count: 2, last_at: Date.now() - 86400e3 },
    ]);
    // Demo surfaces are neutral: never a green «متصل» tick for demo data.
    setStatus($('#botState'), '', 'ربات: PATOGHbot (پیش‌نمایش)');
    setStatus($('#donofaState'), '', 'Donofa: پیش‌نمایش');
    if ($('#donofaSyncNoteDash')) $('#donofaSyncNoteDash').textContent = 'داده‌های دونیت در این حالت نمایشی هستند.';
    $('#quota').textContent = '۱۸ از ۱٬۰۰۰ پیام امروز';

    renderSetupReminder({
      percent: 75,
      completedCount: 3,
      totalCount: 4,
      complete: false,
      nextStep: { title: 'اتصال تلگرام (چت یا گروه)', href: '/connections.html#telegram', cta: 'ادامه راه‌اندازی' },
      steps: [
        { title: 'ورود استریمر', done: true, href: '/connections.html#kick-connect' },
        { title: 'ماد PATOGHbot', done: true, href: '/connections.html#bot-mod' },
        { title: 'تلگرام', done: false, href: '/connections.html#telegram' },
        { title: 'Donofa', done: true, href: '/connections.html#donofa' },
      ],
    });

    fillSettings({
      prefix: '!',
      bot_name: 'PatoghBot',
      bot_enabled: demoBotEnabled,
      features: { greeting: true, filters: true, timers: true, donofa_thanks: true, loyalty: true, raffles_polls: true },
      greeting: 'سلام به استریم خوش اومدید!',
      banned_words: ['اسپم', 'تبلیغ'],
      streamer_usernames: ['PatoghDemo'],
      stream_safe: false,
      moderation_filters: { links: true, allowed_domains: ['kick.com', 'donofa.ir'], caps: true, repeated: true, duplicates: true, max_message_length: 320 },
    });
    renderDashTgQuick({ linked: false }, true);
    renderPlans([
      { id: 'free', name: 'رایگان', priceToman: 0 },
      { id: 'pro', name: 'پرو', priceToman: null },
      { id: 'ultra', name: 'الترا', priceToman: null },
    ], 'pro');
    renderPlanState({
      plan: 'pro', plan_name: 'پرو', effective_plan: 'pro', effective_plan_name: 'پرو (پیش‌نمایش)',
      expired: false, expires_at: Date.now() + 18 * 86400e3, days_remaining: 18,
      pro_claimed_at: null, claim: { eligible: false, reason: 'demo' },
    });

    renderCounters({
      live: true, viewers: 348, followers_count: 1420, peak_viewers: 412, known_viewers: 1890, chat_today: 1245,
      watch_tickets: 642, follows: 1420, subs: 68, gifted_subs: 19, donations_count: 14,
      donations_total: 2450000, returning_24h: 84, absent_3d: 29,
    });
    renderGoal({ title: 'ارتقای میکروفون استودیویی', target: 4000000, current: 2450000 });
    renderSongs([
      { id: 1, title: 'Yas — Behet Ghol Midam', status: 'playing' },
      { id: 2, title: 'Daft Punk — Instant Crush', status: 'queued' },
    ]);
    const lb = $('#leaderboard');
    lb.replaceChildren();
    [
      { username: 'DemoFan', level: 13, experience: 1280, streak_days: 6, watch_tickets: 28, watch_minutes: 340, points: 1280 },
      { username: 'Sara', level: 10, experience: 940, streak_days: 4, watch_tickets: 19, watch_minutes: 255, points: 940 },
      { username: 'Mahan', level: 8, experience: 760, streak_days: 5, watch_tickets: 14, watch_minutes: 190, points: 760 },
    ].forEach((u, i) => {
      const p = el('div', 'leader-person');
      p.append(el('b', '', `${toFa(i + 1)}. ${u.username}`), el('small', '', `سطح ${toFa(u.level)} · XP ${toFa(u.experience)} · استریک ${toFa(u.streak_days)} شب`));
      lb.append(line(p, el('span', 'num', `${fmt(u.points)} امتیاز`)));
    });
    const demoDonations = [
      { donor: 'DemoFan', amount: 350000, message: 'خسته نباشی سلطان!' },
      { donor: 'Niloofar', amount: 200000, message: 'به عشق بچه‌های چت' },
    ];
    renderDashEvents(demoDonations);
    const dons = $('#donationsList');
    dons.replaceChildren(...demoDonations.map((x) => donationCard({ ...x, created_at: Date.now() - 3600e3, time_known: 1 })));
    const cmds = $('#cmdList');
    cmds.replaceChildren(
      line(el('div', '', '!دیسکورد — لینک سرور دیسکورد'), el('small', 'muted', '۱۲۴ بار')),
      line(el('div', '', '!سیستم — مشخصات سیستم استریم'), el('small', 'muted', '۶۷ بار')),
    );
    const timers = $('#timerList');
    timers.replaceChildren(
      line(el('div', '', 'دیسکورد — هر ۱۵ دقیقه'), el('small', 'status ok', 'فعال')),
    );
    renderReportsData({
      week: [
        { day: '2026-12-02', minutes: 140, chat: 520, donations: 2 },
        { day: '2026-12-03', minutes: 185, chat: 780, donations: 4 },
        { day: '2026-12-04', minutes: 95, chat: 410, donations: 1 },
        { day: '2026-12-05', minutes: 210, chat: 990, donations: 5 },
        { day: '2026-12-06', minutes: 170, chat: 720, donations: 3 },
        { day: '2026-12-07', minutes: 240, chat: 1120, donations: 6 },
        { day: '2026-12-08', minutes: 120, chat: 640, donations: 3 },
      ],
      highlights: {
        best_chatters: [{ username: 'DemoFan', messages: 312 }, { username: 'Sara', messages: 248 }, { username: 'Mahan', messages: 194 }],
        peak_session: { peak_viewers: 412, started_at: Date.now() - 86400e3 },
        top_donors: [{ donor: 'DemoFan', total: 850000 }, { donor: 'Niloofar', total: 500000 }],
      },
      sessions: [
        {
          started_at: Date.now() - 86400e3,
          duration_sec: 10800,
          peak_viewers: 412,
          avg_viewers: 295,
          chat: 1120,
          chatters: 164,
          follows: 38,
          subs: 9,
          donations: 6,
          donations_total: 1450000,
          top_chatters: [{ username: 'DemoFan', messages: 142 }, { username: 'Sara', messages: 118 }],
          top_donor: { donor: 'DemoFan', amount: 500000 },
        },
      ],
    });
    demoRaffle = { id: 1, title: 'گیفت ساب آخر شب', entries_count: 3, entries: [{ username: 'DemoFan' }, { username: 'Sara' }, { username: 'Mahan' }] };
    demoPoll = {
      id: 1,
      question: 'بازی بعدی امشب چی باشه؟',
      total_votes: 18,
      options: [
        { index: 1, label: 'VALORANT', votes: 11, percent: 61 },
        { index: 2, label: 'CS2', votes: 7, percent: 39 },
      ],
    };
    loadBuiltins();
    loadRafflesAndPolls();
    renderSocial([
      { key: 'instagram', label: 'اینستاگرام', commands: ['insta', 'اینستا'], accounts: [
        { label: 'اصلی', handle: 'patoghdemo', url: 'https://instagram.com/patoghdemo', followers: null, stats_available: false },
        { label: 'دوم', handle: 'patoghdemo.two', url: 'https://instagram.com/patoghdemo.two', followers: null, stats_available: false },
      ] },
      { key: 'x', label: 'ایکس', commands: ['x', 'ایکس'], accounts: [] },
      { key: 'telegram', label: 'تلگرام', commands: ['telegram', 'تلگرام'], accounts: [
        { label: '', handle: 'patoghdemo', url: 'https://t.me/patoghdemo', followers: null, stats_available: false },
      ] },
      { key: 'youtube', label: 'یوتیوب', commands: ['youtube', 'یوتیوب'], accounts: [] },
      { key: 'discord', label: 'دیسکورد', commands: ['discord', 'دیسکورد'], accounts: [
        { label: '', handle: 'patoghdemo', kind: 'invite', url: 'https://discord.gg/patoghdemo', followers: null, stats_available: false },
      ] },
    ]);
    renderMonitor(null);
    renderChannelPoints(demoChannelPoints());
    loadDonationGif();
    PB.guardSoon();
  }

  $('#demoDashBtn')?.addEventListener('click', loadDemoDashboard);

  run(boot);
})();
