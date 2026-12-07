(function () {
  const { $, $$, el, api, toast, fmt, toFa, ago, countUp, ring } = PB;
  let prefix = '!';
  let debounce = 0;
  let editingCommandId = null;
  let editingTimerId = null;
  let editingRewardId = null;
  let demoMode = new URLSearchParams(location.search).get('demo') === '1';

  const run = (fn) => Promise.resolve().then(fn).catch((e) => toast(e.message, true));
  const line = (left, right) => {
    const d = el('div', 'lrow');
    d.append(left, right);
    return d;
  };
  const empty = (box, text) => {
    if (!box.children.length) box.append(el('p', 'empty', text));
  };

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

  // Kick errors are stored by the server; this shows the exact error code and description.
  async function showLoginError(failureId) {
    const box = $('#loginError');
    box.hidden = false;
    if (!failureId || !/^[a-f0-9]{32}$/i.test(failureId)) {
      box.textContent = 'ورود با Kick ناموفق بود؛ گزارش خطا در دسترس نیست. دوباره تلاش کنید.';
      return;
    }
    try {
      const res = await fetch(`/auth/kick/failure/${encodeURIComponent(failureId)}`, { cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error('missing');
      box.textContent = data.error_description && data.error_description !== data.error_code
        ? `خطای Kick (${data.error_code}): ${data.error_description}`
        : `خطای Kick: ${data.error_code}`;
    } catch {
      box.textContent = 'ورود با Kick ناموفق بود؛ گزارش خطا پیدا نشد. دوباره تلاش کنید.';
    }
  }

  function setStatus(node, ok, text) {
    if (!node) return;
    node.className = `status ${ok ? 'ok' : ''}`;
    node.lastElementChild.textContent = text;
  }

  function fillSettings(s) {
    prefix = s.prefix || '!';
    $('#setPrefix').value = s.prefix || '!';
    $('#setName').value = s.bot_name || '';
    $('#setGreeting').value = s.greeting || '';
    $('#setBanned').value = (s.banned_words || []).join('، ');
    $('#setStreamers').value = (s.streamer_usernames || []).join('، ');
    $('#setStreamSafe').checked = s.stream_safe === true;
    document.body.classList.toggle('stream-safe', s.stream_safe === true);
    const filters = s.moderation_filters || {};
    $('#filterLinks').checked = !!filters.links;
    $('#allowedDomains').value = (filters.allowed_domains || []).join('، ');
    $('#filterCaps').checked = !!filters.caps;
    $('#filterRepeated').checked = !!filters.repeated;
    $('#filterDuplicates').checked = !!filters.duplicates;
    $('#maxMessageLength').value = filters.max_message_length || 0;
  }

  function renderPlans(plans, currentId) {
    const box = $('#plans');
    box.replaceChildren();
    plans.forEach((p) => {
      const price = p.priceToman == null ? 'به‌زودی اعلام می‌شود' : `${fmt(p.priceToman)} تومان`;
      box.append(line(
        el('span', '', `${p.name}${p.id === currentId ? ' (فعلی)' : ''}`),
        el('span', p.priceToman == null ? 'muted' : 'num', price),
      ));
    });
  }

  function renderGoal(g) {
    const target = Number(g.target) || 0;
    const cur = Number(g.current) || 0;
    const pct = target > 0 ? Math.min(100, Math.round((cur / target) * 100)) : 0;
    $('#goalTitle').textContent = g.title || 'هدف دونیت';
    countUp($('#goalAmt'), cur);
    countUp($('#goalTarget'), target);
    $('#goalPct').textContent = `${toFa(pct)}٪`;
    ring($('#ringBar'), pct);
  }

  function renderCounters(c) {
    $$('[data-k]').forEach((n) => countUp(n, c[n.dataset.k] || 0));
    const lb = $('#liveBtn');
    if (lb) lb.hidden = !c.live;
  }

  function renderSongs(list) {
    const box = $('#songList');
    box.replaceChildren();
    if (!list.length) { empty(box, 'صف خالی است'); return; }
    list.forEach((s) => {
      const acts = el('div', 'row');
      const set = (status) => () => api(`/songs/${s.id}/status`, { method: 'POST', body: { status } });
      acts.append(actBtn('پخش', set('playing')), actBtn('تمام', set('done')), actBtn('رد', set('skipped')));
      const row = el('div', 'lrow');
      row.append(el('span', '', `${s.title}${s.status === 'playing' ? ' (در حال پخش)' : ''}`), acts);
      box.append(row);
    });
  }

  async function loadDashboard() {
    const d = await api('/dashboard');
    renderCounters(d.counters);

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
    empty(lb, 'هنوز کسی امتیاز نگرفته');

    const ret = $('#returning');
    ret.replaceChildren();
    d.returning.forEach((u) => ret.append(line(el('span', '', u.username), el('small', '', ago(u.returned_at)))));
    empty(ret, 'کسی برنگشته');

    const ab = $('#absent');
    ab.replaceChildren();
    d.absent.forEach((u) => ab.append(line(el('span', '', u.username), el('small', '', ago(u.last_seen)))));
    empty(ab, 'کسی غایب نیست');

    const dons = $('#donationsList');
    dons.replaceChildren();
    d.donations.forEach((x) => dons.append(line(
      el('span', 'sensitive', `${x.donor}${x.message ? ` — ${x.message}` : ''}`),
      el('span', 'num sensitive', `${fmt(x.amount)} تومان`),
    )));
    empty(dons, 'هنوز دونیتی نیست');

    const top = $('#top');
    top.replaceChildren();
    (d.top || []).forEach((x) => top.append(line(el('span', 'sensitive', x.name), el('span', 'num sensitive', `${fmt(x.amount)} تومان`))));
    empty(top, 'داده‌ای نیست');

    renderGoal(d.goal);
    renderSongs(d.songs);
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
    empty(list, q ? 'دستوری پیدا نشد' : 'هنوز دستوری ثبت نشده');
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
          await api(`/timers/${t.id}`, { method: 'DELETE' });
          if (editingTimerId === t.id) resetTimerForm();
          await loadTimers();
        }, 'danger'),
      );
      const row = el('div', 'lrow');
      row.append(info, acts);
      list.append(row);
    });
    empty(list, `هنوز تایمری نیست (سقف پلن: ${toFa(d.limit)})`);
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
    empty(items, 'هنوز جایزه‌ای ثبت نشده است');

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
            await api(`/rewards/redemptions/${redemption.id}/status`, { method: 'POST', body: { status: 'cancelled' } });
            await loadRewards();
          }, 'danger'),
        );
      }
      const row = el('div', 'lrow');
      row.append(info, acts);
      redemptions.append(row);
    });
    empty(redemptions, 'درخواست خریدی نیست');
  }

  async function loadOverlay() {
    const data = await api('/overlay/token');
    $('#overlayStatus').textContent = data.enabled ? 'پیوند فعال است؛ برای نمایش دوباره، پیوند تازه بسازید.' : 'اورلی خاموش است';
    $('#overlayRevoke').disabled = !data.enabled;
  }

  async function boot() {
    const params = new URLSearchParams(location.search);
    const notice = params.get('auth');
    if (notice === 'failed') await showLoginError(params.get('failure'));
    const msgs = { ok: 'ورود انجام شد', bot: 'حساب ربات متصل شد' };

    let me;
    if (demoMode) {
      loadDemoDashboard();
      return;
    }
    try {
      me = await api('/me');
    } catch (e) {
      if (e.status === 401) {
        $('#loginCard').hidden = false;
        return;
      }
      toast(e.message, true);
      return;
    }

    $('#app').hidden = false;
    $('#logoutBtn').hidden = false;
    if (msgs[notice]) {
      $('#notice').hidden = false;
      $('#notice').textContent = msgs[notice];
    }
    // Optional moderation upgrade link when moderation scopes are desired and enabled in Kick app.
    const scopeNotice = $('#scopeNotice');
    if (scopeNotice && me.role === 'owner' && (me.moderation_ban_ready === false || (me.bot && me.moderation_delete_ready === false))) {
      scopeNotice.hidden = false;
      scopeNotice.className = 'notice';
      scopeNotice.replaceChildren();
      if (me.moderation_ban_ready === false) {
        scopeNotice.append(document.createTextNode('برای فعال‌کردن بن و تایم‌اوت مستقیم از کاکپیت، در صورت فعال‌بودن moderation:ban در اپ Kick با دسترسی مادریشن وارد شوید. '));
        const a = document.createElement('a');
        a.className = 'btn sm';
        a.href = '/auth/kick/start?role=streamer&scope=moderation';
        a.textContent = 'اتصال با دسترسی مادریشن';
        scopeNotice.append(a);
      }
      if (me.bot && me.moderation_delete_ready === false) {
        scopeNotice.append(document.createTextNode(' برای حذف پیام توسط ربات، حساب ربات را با دسترسی مادریشن متصل کنید. '));
        const b = document.createElement('a');
        b.className = 'btn sm ghost';
        b.href = '/auth/kick/start?role=bot&scope=moderation';
        b.textContent = 'اتصال ربات با دسترسی مادریشن';
        scopeNotice.append(b);
      }
    }
    $('#chName').textContent = me.channel.slug;
    $('#planName').textContent = me.plan.name;
    if (me.role === 'moderator') {
      document.querySelectorAll('[data-owner-only]').forEach((n) => { n.hidden = true; });
      const tabs = document.querySelector('.tabs');
      if (tabs) {
        tabs.querySelectorAll('a[data-owner-only], a[href="#personality"], a[href="#plans-sec"], a[href="#donations"]').forEach((a) => a.remove());
      }
    }
    initWorkspaceTabs();
    setStatus($('#botState'), !!me.bot, me.bot ? `ربات: ${me.bot.username}` : 'ربات هنوز وصل نیست');
    setStatus($('#donofaState'), me.donofa_ready, me.donofa_ready ? 'کلید Donofa ذخیره شده' : 'کلید Donofa تنظیم نشده');
    $('#quota').textContent = `${toFa(me.quota.used)} از ${toFa(me.quota.limit)} پیام امروز`;
    if (me.role === 'owner') fillSettings(me.settings);
    if (me.role === 'owner') renderPlans(me.plans, me.plan.id);

    const ownerTasks = me.role === 'owner' ? [loadDonationSettings(), loadModerators(), loadRewards(), loadOverlay(), loadReports()] : [];
    await Promise.all([loadDashboard(), loadCommands(), loadTimers(), ...ownerTasks]);
    PB.guardSoon();
    connect();
  }

  function initWorkspaceTabs() {
    const nav = $('#dashNav') || $('.tabs');
    if (!nav) return;
    const links = () => $$('a[href^="#"]', nav);
    const sections = () => $$('.dash-main > .dsec');

    function activate(rawHash) {
      const targetId = String(rawHash || '').replace(/^#/, '');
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
        row.append(el('span', '', m.username));
        row.append(actBtn('حذف', () => api(`/moderators/${m.kick_user_id}`, { method: 'DELETE' }).then(loadModerators), 'danger'));
        list.append(row);
      });
      empty(list, 'هنوز مادریتوری اضافه نشده');
    } catch (e) { /* moderators are owner-only */ }
  }

  async function loadReports() {
    try {
      const d = await api('/reports');
      const strip = $('#weekStrip');
      strip.replaceChildren();
      d.week.forEach((w) => {
        strip.append(line(
          el('span', '', w.day),
          el('small', '', `${toFa(w.minutes)} دقیقه زنده · ${toFa(w.chat)} پیام · ${toFa(w.donations)} دونیت`),
        ));
      });
      empty(strip, 'داده‌ای نیست');
      const list = $('#reportsList');
      list.replaceChildren();
      d.sessions.forEach((r) => {
        const dur = `${toFa(Math.floor(r.duration_sec / 3600))}س ${toFa(Math.floor((r.duration_sec % 3600) / 60))}د`;
        const info = el('div', '');
        info.append(
          el('b', '', `${new Date(r.started_at).toLocaleDateString('fa-IR')} ${new Date(r.started_at).toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' })}${r.live ? ' (زنده)' : ''} — ${dur}`),
          el('div', 'muted', `اوج ${toFa(r.peak_viewers)} · میانگین ${toFa(r.avg_viewers)} · ${toFa(r.chat)} پیام از ${toFa(r.chatters)} نفر · ${toFa(r.follows)} فالو · ${toFa(r.subs)} ساب · ${toFa(r.donations)} دونیت (${fmt(r.donations_total)} تومان)`),
        );
        list.append(el('div', 'lrow', info));
      });
      empty(list, 'هنوز استریمی ثبت نشده');
    } catch (e) { /* reports are optional */ }
  }

  async function loadDonationSettings() {
    try {
      const s = await api('/donations/settings');
      $('#goalTitleIn').value = s.goal_title || '';
      $('#goalTargetIn').value = s.goal_target || '';
      $('#thanksTextIn').value = s.thanks_text || '';
      $('#minAlertIn').value = s.min_alert_amount || '';
    } catch (e) { /* donation settings are optional */ }
  }

  $('#cmdSearch')?.addEventListener('input', () => {
    clearTimeout(debounce);
    debounce = setTimeout(() => run(loadCommands), 260);
  });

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
    const title = input.value.trim();
    if (!title) return;
    run(async () => {
      await api('/songs', { method: 'POST', body: { title } });
      input.value = '';
    });
  });

  $('#overlayCreate')?.addEventListener('click', () => run(async () => {
    const data = await api('/overlay/token', { method: 'POST' });
    $('#overlayUrl').value = `${location.origin}${data.url}`;
    $('#overlayOutput').hidden = false;
    $('#overlayStatus').textContent = 'پیوند تازه فعال شد؛ پیوند قبلی دیگر کار نمی‌کند.';
    $('#overlayRevoke').disabled = false;
  }));

  $('#overlayCopy')?.addEventListener('click', () => run(async () => {
    await navigator.clipboard.writeText($('#overlayUrl').value);
    toast('پیوند کپی شد');
  }));

  $('#overlayRevoke')?.addEventListener('click', () => run(async () => {
    if (!confirm('پیوند اورلی فوراً از کار بیفتد؟')) return;
    await api('/overlay/token', { method: 'DELETE' });
    $('#overlayUrl').value = '';
    $('#overlayOutput').hidden = true;
    await loadOverlay();
    toast('پیوند لغو شد');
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
        } else if (m.type === 'songs') {
          renderSongs(m.data);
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
    $('#notice').textContent = 'حالت پیش‌نمایش داشبورد فعال است — داده‌ها نمایشی هستند.';
    $('#chName').textContent = 'PatoghDemo';
    $('#planName').textContent = 'پرو (پیش‌نمایش)';
    initWorkspaceTabs();
    setStatus($('#botState'), true, 'ربات: PatoghKickBot');
    setStatus($('#donofaState'), true, 'کلید Donofa تنظیم شده');
    $('#quota').textContent = '۱۸ از ۱٬۰۰۰ پیام امروز';

    fillSettings({
      prefix: '!',
      bot_name: 'PatoghBot',
      greeting: 'سلام به استریم خوش اومدید!',
      banned_words: ['اسپم', 'تبلیغ'],
      streamer_usernames: ['PatoghDemo'],
      stream_safe: false,
      moderation_filters: { links: true, allowed_domains: ['kick.com', 'donofa.ir'], caps: true, repeated: true, duplicates: true, max_message_length: 320 },
    });
    renderPlans([
      { id: 'free', name: 'رایگان', priceToman: 0 },
      { id: 'pro', name: 'پرو', priceToman: null },
      { id: 'ultra', name: 'الترا', priceToman: null },
    ], 'pro');

    renderCounters({
      live: true, viewers: 348, peak_viewers: 412, known_viewers: 1890, chat_today: 1245,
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
      { username: 'AmirHossein', level: 13, experience: 1280, streak_days: 6, watch_tickets: 28, watch_minutes: 340, points: 1280 },
      { username: 'Sara', level: 10, experience: 940, streak_days: 4, watch_tickets: 19, watch_minutes: 255, points: 940 },
      { username: 'Mahan', level: 8, experience: 760, streak_days: 5, watch_tickets: 14, watch_minutes: 190, points: 760 },
    ].forEach((u, i) => {
      const p = el('div', 'leader-person');
      p.append(el('b', '', `${toFa(i + 1)}. ${u.username}`), el('small', '', `سطح ${toFa(u.level)} · XP ${toFa(u.experience)} · استریک ${toFa(u.streak_days)} شب`));
      lb.append(line(p, el('span', 'num', `${fmt(u.points)} امتیاز`)));
    });
    const dons = $('#donationsList');
    dons.replaceChildren(
      line(el('span', 'sensitive', 'AmirHossein — خسته نباشی سلطان!'), el('span', 'num sensitive', '350,000 تومان')),
      line(el('span', 'sensitive', 'Niloofar — به عشق بچه‌های چت'), el('span', 'num sensitive', '200,000 تومان')),
    );
    const cmds = $('#cmdList');
    cmds.replaceChildren(
      line(el('div', '', '!دیسکورد — لینک سرور دیسکورد'), el('small', 'muted', '۱۲۴ بار')),
      line(el('div', '', '!سیستم — مشخصات سیستم استریم'), el('small', 'muted', '۶۷ بار')),
    );
    const timers = $('#timerList');
    timers.replaceChildren(
      line(el('div', '', 'دیسکورد — هر ۱۵ دقیقه'), el('small', 'status ok', 'فعال')),
    );
    $('#overlayStatus').textContent = 'در حالت پیش‌نمایش، ساخت پیوند واقعی پس از ورود با Kick فعال می‌شود.';
    PB.guardSoon();
  }

  $('#demoDashBtn')?.addEventListener('click', loadDemoDashboard);

  run(boot);
})();
