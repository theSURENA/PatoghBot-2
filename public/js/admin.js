(function () {
  const { $, $$, el, fmt, toFa, ago, toast } = window.PB;

  // Keep admin token strictly in JS memory (never in localStorage or sessionStorage).
  let adminToken = '';
  let activeTab = 'overview';
  let flagsCache = [];
  let streamersState = { q: '', plan: '', live: '', page: 1, selectedId: null };
  let commandsState = { q: '', page: 1, editingId: null };
  let healthState = { level: '', logPage: 1, auditPage: 1 };
  let supportState = { q: '', status: 'open', page: 1 };

  const PANELS = {
    overview: () => $('#panelOverview'),
    streamers: () => $('#panelStreamers'),
    directory: () => $('#panelDirectory'),
    flags: () => $('#panelFlags'),
    commands: () => $('#panelCommands'),
    health: () => $('#panelHealth'),
    broadcast: () => $('#panelBroadcast'),
    notifications: () => $('#panelNotifications'),
    support: () => $('#panelSupport'),
    bugs: () => $('#panelBugs'),
    plans: () => $('#panelPlans'),
  };

  function clearNode(node) {
    while (node && node.firstChild) node.removeChild(node.firstChild);
  }

  function showGate(errorMsg = '') {
    adminToken = '';
    $('#adminShell').hidden = true;
    $('#gateView').hidden = false;
    const errBox = $('#gateError');
    if (errorMsg) {
      errBox.textContent = errorMsg;
      errBox.hidden = false;
    } else {
      errBox.hidden = true;
    }
    $('#adminKeyInput').value = '';
  }

  function showShell(actor = 'مالک سایت') {
    $('#gateView').hidden = true;
    $('#adminShell').hidden = false;
    $('#actorMeta').textContent = actor;
  }

  async function adminApi(path, opts = {}) {
    const init = {
      method: opts.method || 'GET',
      credentials: opts.credentials || 'omit',
      headers: {},
    };
    if (adminToken) init.headers.Authorization = `Bearer ${adminToken}`;
    if (opts.body !== undefined) {
      init.headers['Content-Type'] = 'application/json';
      init.body = JSON.stringify(opts.body);
    }
    const res = await fetch(`/admin/api${path}`, init);
    const data = await res.json().catch(() => ({}));
    if (res.status === 403 && path !== '/login') {
      showGate(data.message || 'دسترسی نداری');
      const err = new Error(data.message || 'دسترسی نداری');
      err.status = 403;
      throw err;
    }
    if (!res.ok) {
      const err = new Error(data.message || 'خطا در اجرای درخواست');
      err.status = res.status;
      throw err;
    }
    return data;
  }

  function confirmDialog({ title, desc, preview = '' }) {
    return new Promise((resolve) => {
      const modal = $('#confirmDialog');
      $('#confirmTitle').textContent = title || 'تایید نهایی';
      $('#confirmDesc').textContent = desc || '';
      const pre = $('#confirmPreview');
      if (preview) {
        pre.textContent = preview;
        pre.hidden = false;
      } else {
        pre.textContent = '';
        pre.hidden = true;
      }
      modal.hidden = false;
      const cancelBtn = $('#confirmCancelBtn');
      const okBtn = $('#confirmOkBtn');

      const cleanup = (ans) => {
        modal.hidden = true;
        cancelBtn.removeEventListener('click', onCancel);
        okBtn.removeEventListener('click', onOk);
        resolve(ans);
      };
      const onCancel = () => cleanup(false);
      const onOk = () => cleanup(true);
      cancelBtn.addEventListener('click', onCancel);
      okBtn.addEventListener('click', onOk);
    });
  }

  function buildPager(meta, onPage) {
    const wrap = el('div', 'adm-pager');
    wrap.append(el('span', '', `صفحه ${toFa(meta.page)} از ${toFa(meta.pages)} (کل: ${fmt(meta.total)})`));
    const btns = el('div', 'adm-pager-btns');
    const prev = el('button', 'btn sm ghost', 'قبلی');
    prev.type = 'button';
    prev.disabled = meta.page <= 1;
    prev.addEventListener('click', () => onPage(meta.page - 1));
    const next = el('button', 'btn sm ghost', 'بعدی');
    next.type = 'button';
    next.disabled = meta.page >= meta.pages;
    next.addEventListener('click', () => onPage(meta.page + 1));
    btns.append(prev, next);
    wrap.append(btns);
    return wrap;
  }

  function kpiCard(label, val, sub = '') {
    const c = el('div', 'adm-kpi');
    c.append(el('span', 'adm-kpi-label', label));
    c.append(el('span', 'adm-kpi-val num', val));
    if (sub) c.append(el('span', 'adm-kpi-sub', sub));
    return c;
  }

  function formatDuration(sec) {
    const s = Math.max(0, Number(sec) || 0);
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    if (h > 0) return `${fmt(h)} ساعت و ${fmt(m)} دقیقه`;
    return `${fmt(m)} دقیقه`;
  }

  function planLabel(id) {
    if (id === 'pro') return 'پرو';
    if (id === 'ultra') return 'الترا';
    return 'رایگان';
  }

  function roleLabel(role) {
    return {
      all: 'همه',
      subscriber: 'ساب‌اسکرایبر',
      vip: 'VIP',
      moderator: 'مادریتور',
      broadcaster: 'استریمر',
    }[role] || 'همه';
  }

  // ---------- 1. Overview ----------

  async function renderOverview() {
    const panel = PANELS.overview();
    clearNode(panel);
    panel.append(el('div', 'adm-sec-head', ''));
    panel.firstChild.append(el('h2', '', 'نمای کلی سایت'));

    const d = await adminApi('/overview');
    const grid = el('div', 'adm-kpi-grid');
    grid.append(
      kpiCard('استریمرهای واقعی پاتوق', fmt(d.streamers.actual_streamers ?? d.streamers.total), `حساب ثبت‌شده: ${fmt(d.streamers.registered ?? d.streamers.total)} · بدون استریم: ${fmt(d.streamers.never_streamed || 0)}`),
      kpiCard('زنده الان (پاتوق / سرویس پخش فارسی)', `${fmt(d.streamers.live_now)} / ${fmt(d.streamers.directory_live_now || 0)}`, `بینندگان کانال‌های پاتوق: ${fmt(d.streamers.live_viewers)} · دایرکتوری: ${fmt(d.streamers.directory_total || 0)} استریمر`),
      kpiCard('پیام چت امروز', fmt(d.activity_today.chat_messages), `پیام ربات امروز: ${fmt(d.activity_today.bot_messages)}`),
      kpiCard('دونیت امروز', fmt(d.activity_today.donations_count), `${fmt(d.activity_today.donations_amount)} تومان`),
      kpiCard('درخواست API امروز', fmt(d.api_usage.today.total_requests), `خطای سرور: ${fmt(d.api_usage.today.error_requests)}`),
      kpiCard('سوالات باز پشتیبانی', fmt(d.support_open), `خطاهای ۲۴ ساعت: ${fmt(d.errors_24h)}`),
    );
    panel.append(grid);

    const twoCol = el('div', 'adm-health-grid');
    const sysCard = el('section', 'adm-card');
    sysCard.append(el('h3', 'adm-card-title', 'وضعیت سرور و دیتابیس'));
    const sysRows = [
      ['دیتابیس SQLite', d.system.db_ok ? `سالم (${fmt(d.system.db_size_kb)} کیلوبایت)` : 'خطا'],
      ['آپ‌تایم سرور', formatDuration(d.system.uptime_sec)],
      ['حافظه مصرفی', `${fmt(d.system.memory_mb)} مگابایت (${d.system.node})`],
      ['اتصال تلگرام استریمرها', `${fmt(d.streamers.telegram_linked)} کانال`],
      ['اتصال Donofa استریمرها', `${fmt(d.streamers.donofa_connected)} کانال`],
      ['وب‌سوکت چت کانال', d.system.kick_chat_ws.connected ? `متصل (${fmt(d.system.kick_chat_ws.subscribed_rooms)} روم)` : 'قطع / در انتظار'],
    ];
    sysRows.forEach(([k, v]) => {
      const kv = el('div', 'adm-kv');
      kv.append(el('span', '', k), el('strong', '', v));
      sysCard.append(kv);
    });

    const apiCard = el('section', 'adm-card');
    apiCard.append(el('h3', 'adm-card-title', 'مصرف API به تفکیک مسیر (امروز)'));
    const t = d.api_usage.today;
    const apiRows = [
      ['API داشبورد و اتاق کنترل (/api)', fmt(t.api_requests)],
      ['مینی‌اپ تلگرام (/api/tg)', fmt(t.tg_requests)],
      ['وب‌هوک‌های سرویس پخش (/webhooks)', fmt(t.webhook_requests)],
      ['احراز هویت (/auth)', fmt(t.auth_requests)],
      ['پنل مدیریت (/admin/api)', fmt(t.admin_requests)],
      ['جمع کل ثبت‌شده از ابتدا', fmt(d.api_usage.totals.total_requests)],
    ];
    apiRows.forEach(([k, v]) => {
      const kv = el('div', 'adm-kv');
      kv.append(el('span', '', k), el('strong', 'num', v));
      apiCard.append(kv);
    });

    twoCol.append(sysCard, apiCard);
    panel.append(twoCol);
  }

  // ---------- 2. Streamers ----------

  async function renderStreamers() {
    const panel = PANELS.streamers();
    clearNode(panel);
    const head = el('div', 'adm-sec-head');
    head.append(el('h2', '', 'مدیریت استریمرها'));
    head.append(el('p', 'adm-sub', 'حسابی که فقط وارد شده و استریم نکرده، «بدون استریم» علامت می‌خورد و در شمار استریمرها نمی‌آید.'));
    panel.append(head);

    if (!flagsCache.length) {
      const fRes = await adminApi('/flags').catch(() => ({ items: [] }));
      flagsCache = fRes.items || [];
    }

    const filterCard = el('div', 'adm-card');
    const bar = el('form', 'adm-toolbar');
    const qInput = el('input', 'adm-input');
    qInput.type = 'search';
    qInput.placeholder = 'جستجو با نام کانال، اسلاگ یا شناسه...';
    qInput.value = streamersState.q;

    const planSel = el('select', 'adm-select');
    [['', 'همه پلن‌ها'], ['free', 'رایگان'], ['pro', 'پرو'], ['ultra', 'الترا']].forEach(([val, lbl]) => {
      const o = el('option', '', lbl);
      o.value = val;
      if (val === streamersState.plan) o.selected = true;
      planSel.append(o);
    });

    const liveSel = el('select', 'adm-select');
    [['', 'همه وضعیت‌ها'], ['live', 'فقط زنده'], ['offline', 'آفلاین']].forEach(([val, lbl]) => {
      const o = el('option', '', lbl);
      o.value = val;
      if (val === streamersState.live) o.selected = true;
      liveSel.append(o);
    });

    const searchBtn = el('button', 'btn sm primary', 'جستجو');
    searchBtn.type = 'submit';
    bar.append(qInput, planSel, liveSel, searchBtn);
    bar.addEventListener('submit', (e) => {
      e.preventDefault();
      streamersState.q = qInput.value.trim();
      streamersState.plan = planSel.value;
      streamersState.live = liveSel.value;
      streamersState.page = 1;
      renderStreamers();
    });
    filterCard.append(bar);
    panel.append(filterCard);

    const params = new URLSearchParams({
      page: String(streamersState.page),
      limit: '10',
      q: streamersState.q,
      plan: streamersState.plan,
      live: streamersState.live,
    });
    const data = await adminApi(`/streamers?${params.toString()}`);

    const listCard = el('div', 'adm-card');
    if (!data.items.length) {
      listCard.append(el('p', 'adm-sub', 'هیچ استریمری با این فیلتر پیدا نشد.'));
      panel.append(listCard);
      return;
    }

    const wrap = el('div', 'adm-table-wrap');
    const tbl = el('table', 'adm-table');
    const thead = el('thead');
    const hrow = el('tr');
    ['کانال', 'پلن', 'اتصال‌ها', 'وضعیت استریم', 'تاریخ عضویت', 'اقدامات'].forEach((h) => hrow.append(el('th', '', h)));
    thead.append(hrow);
    tbl.append(thead);

    const tbody = el('tbody');
    let selectedStreamer = null;

    data.items.forEach((s) => {
      if (streamersState.selectedId === s.id) selectedStreamer = s;
      const tr = el('tr');

      const nameTd = el('td');
      nameTd.append(el('strong', 'ltr', s.username || s.slug));
      nameTd.append(el('span', `adm-tag ${s.ever_streamed ? 'ok' : 'warn'}`, s.ever_streamed ? 'استریمر' : 'بدون استریم'));
      nameTd.append(el('div', 'adm-sub ltr', `#${s.id} · پیام امروز: ${fmt(s.messages_today)}`));
      tr.append(nameTd);

      const planTd = el('td');
      const pSel = el('select', 'adm-select adm-select-sm');
      [['free', 'رایگان'], ['pro', 'پرو'], ['ultra', 'الترا']].forEach(([val, lbl]) => {
        const o = el('option', '', lbl);
        o.value = val;
        if (val === s.plan) o.selected = true;
        pSel.append(o);
      });
      pSel.addEventListener('change', async () => {
        await adminApi(`/streamers/${s.id}/plan`, { method: 'PATCH', body: { plan: pSel.value } });
        toast(`پلن ${s.username} به «${planLabel(pSel.value)}» تغییر کرد`);
        renderStreamers();
      });
      planTd.append(pSel);
      // Plan expiry + grant/revoke (batch 7 item 5). Dates are device-local.
      const ps = s.plan_state || {};
      const expiryText = ps.expired
        ? `منقضی شده (${new Date(ps.expires_at).toLocaleDateString('fa-IR')}) — فعلی: ${planLabel(ps.effective_plan)}`
        : ps.expires_at
          ? `${fmt(ps.days_remaining)} روز مانده — تا ${new Date(ps.expires_at).toLocaleDateString('fa-IR')}`
          : 'بدون تاریخ پایان';
      planTd.append(el('div', 'adm-sub', expiryText));
      if (s.pro_claimed_at) planTd.append(el('div', 'adm-sub', 'ماه رایگان پرو دریافت شده'));
      const grantRow = el('div', 'adm-row-actions');
      const daysIn = el('input', 'adm-input adm-input-sm');
      daysIn.type = 'number';
      daysIn.min = '1';
      daysIn.max = '3650';
      daysIn.value = '30';
      daysIn.setAttribute('aria-label', 'تعداد روز پرو');
      const grantBtn = el('button', 'btn sm ghost', 'اعطای پرو');
      grantBtn.type = 'button';
      grantBtn.addEventListener('click', async () => {
        const days = Number(daysIn.value);
        if (!Number.isSafeInteger(days) || days < 1 || days > 3650) { toast('تعداد روز معتبر نیست', true); return; }
        await adminApi(`/streamers/${s.id}/plan`, { method: 'PATCH', body: { plan: 'pro', days } });
        toast(`پرو ${fmt(days)} روزه برای ${s.username} فعال شد`);
        renderStreamers();
      });
      const revokeBtn = el('button', 'btn sm ghost', 'بازگشت به رایگان');
      revokeBtn.type = 'button';
      revokeBtn.addEventListener('click', async () => {
        await adminApi(`/streamers/${s.id}/plan`, { method: 'PATCH', body: { plan: 'free' } });
        toast(`پلن ${s.username} به رایگان برگشت`);
        renderStreamers();
      });
      grantRow.append(daysIn, grantBtn, revokeBtn);
      planTd.append(grantRow);
      tr.append(planTd);

      const connTd = el('td');
      const connBox = el('div', 'adm-row-actions');
      connBox.append(
        el('span', `adm-tag ${s.kick_connected ? 'ok' : 'bad'}`, s.kick_connected ? 'Kick ✓' : 'Kick ✗'),
        el('span', `adm-tag ${s.telegram_linked ? 'ok' : ''}`, s.telegram_linked ? 'تلگرام ✓' : 'تلگرام —'),
        el('span', `adm-tag ${s.donofa_configured ? 'ok' : ''}`, s.donofa_configured ? `Donofa (${s.donofa_hint})` : 'Donofa —'),
      );
      connTd.append(connBox);
      tr.append(connTd);

      const liveTd = el('td');
      liveTd.append(el('span', `adm-tag ${s.is_live ? 'ok' : ''}`, s.is_live ? `زنده (${fmt(s.viewers)})` : 'آفلاین'));
      tr.append(liveTd);

      const dateTd = el('td');
      dateTd.append(el('span', '', new Date(s.created_at).toLocaleDateString('fa-IR')));
      tr.append(dateTd);

      const actTd = el('td');
      const acts = el('div', 'adm-row-actions');
      const botBtn = el('button', `adm-switch ${s.bot_enabled ? 'on' : 'off'}`, s.bot_enabled ? 'ربات روشن' : 'ربات خاموش');
      botBtn.type = 'button';
      botBtn.addEventListener('click', async () => {
        await adminApi(`/streamers/${s.id}/bot`, { method: 'PATCH', body: { enabled: !s.bot_enabled } });
        toast(`ربات کانال ${s.username} ${!s.bot_enabled ? 'روشن' : 'خاموش'} شد`);
        renderStreamers();
      });

      const featBtn = el('button', 'btn sm ghost', streamersState.selectedId === s.id ? 'بستن قابلیت‌ها' : 'قابلیت‌ها');
      featBtn.type = 'button';
      featBtn.addEventListener('click', () => {
        streamersState.selectedId = streamersState.selectedId === s.id ? null : s.id;
        renderStreamers();
      });

      const dashBtn = el('button', 'btn sm ghost', 'داشبورد');
      dashBtn.type = 'button';
      dashBtn.title = 'ورود به داشبورد این کانال در حالت ادمین';
      dashBtn.addEventListener('click', async () => {
        const r = await adminApi(`/streamers/${s.id}/view-as`, {
          method: 'POST', body: { target: 'dashboard' }, credentials: 'same-origin',
        });
        location.href = r.redirect || '/dashboard.html';
      });
      const cockpitBtn = el('button', 'btn sm ghost', 'اتاق کنترل');
      cockpitBtn.type = 'button';
      cockpitBtn.title = 'ورود به اتاق کنترل این کانال در حالت ادمین';
      cockpitBtn.addEventListener('click', async () => {
        const r = await adminApi(`/streamers/${s.id}/view-as`, {
          method: 'POST', body: { target: 'cockpit' }, credentials: 'same-origin',
        });
        location.href = r.redirect || '/cockpit.html';
      });

      acts.append(botBtn, featBtn, dashBtn, cockpitBtn);
      actTd.append(acts);
      tr.append(actTd);
      tbody.append(tr);
    });

    tbl.append(tbody);
    wrap.append(tbl);
    listCard.append(wrap);
    listCard.append(buildPager(data, (p) => {
      streamersState.page = p;
      renderStreamers();
    }));

    if (selectedStreamer) {
      const box = el('div', 'adm-drawer-box');
      box.append(el('h3', 'adm-card-title', `کنترل قابلیت‌های اختصاصی کانال: ${selectedStreamer.username}`));
      const disabledSet = new Set(selectedStreamer.admin_disabled_features || []);
      const fGrid = el('div', 'adm-check-row');
      flagsCache.forEach((f) => {
        const enabledForChannel = !disabledSet.has(f.key);
        const btn = el('button', `adm-switch ${enabledForChannel ? 'on' : 'off'}`, `${f.label}: ${enabledForChannel ? 'فعال' : 'مسدود'}`);
        btn.type = 'button';
        btn.addEventListener('click', async () => {
          await adminApi(`/streamers/${selectedStreamer.id}/feature`, {
            method: 'PATCH',
            body: { feature: f.key, enabled: !enabledForChannel },
          });
          toast(`${f.label} برای ${selectedStreamer.username} ${!enabledForChannel ? 'فعال' : 'غیرفعال'} شد`);
          renderStreamers();
        });
        fGrid.append(btn);
      });
      box.append(fGrid);
      listCard.append(box);
    }

    panel.append(listCard);
  }

  // ---------- 3. Global Feature Flags ----------

  async function renderFlags() {
    const panel = PANELS.flags();
    clearNode(panel);
    const head = el('div', 'adm-sec-head');
    head.append(el('h2', '', 'کلیدهای قابلیت سراسری'));
    head.append(el('p', 'adm-sub', 'تغییر هر کلید فوراً برای تمام استریمرهای سایت اعمال می‌شود.'));
    panel.append(head);

    const data = await adminApi('/flags');
    flagsCache = data.items || [];
    const grid = el('div', 'adm-flag-grid');

    flagsCache.forEach((flag) => {
      const card = el('div', 'adm-flag-card');
      const info = el('div');
      info.append(el('h3', '', flag.label));
      info.append(el('p', '', flag.description || flag.key));
      info.append(el('span', 'adm-tag', `${flag.category} · ${flag.key}`));

      const sw = el('button', `adm-switch ${flag.enabled ? 'on' : 'off'}`, flag.enabled ? 'روشن' : 'خاموش');
      sw.type = 'button';
      sw.setAttribute('aria-pressed', String(flag.enabled));
      sw.addEventListener('click', async () => {
        await adminApi(`/flags/${encodeURIComponent(flag.key)}`, {
          method: 'PATCH',
          body: { enabled: !flag.enabled },
        });
        toast(`قابلیت «${flag.label}» در کل سایت ${!flag.enabled ? 'روشن' : 'خاموش'} شد`);
        renderFlags();
      });

      card.append(info, sw);
      grid.append(card);
    });

    panel.append(grid);
  }

  // ---------- 4. Global Commands ----------

  async function renderCommands() {
    const panel = PANELS.commands();
    clearNode(panel);
    const head = el('div', 'adm-sec-head');
    head.append(el('h2', '', 'دستورهای سراسری ربات'));
    head.append(el('p', 'adm-sub', 'این دستورها در چت همه کانال‌های استریمرها به‌طور خودکار کار می‌کنند.'));
    panel.append(head);

    const formCard = el('div', 'adm-card');
    formCard.append(el('h3', 'adm-card-title', commandsState.editingId ? 'ویرایش دستور سراسری' : 'افزودن دستور سراسری جدید'));
    const form = el('form', 'adm-form-grid');

    const nameIn = el('input', 'adm-input');
    nameIn.placeholder = 'نام دستور بدون ! (مثلاً قوانین)';
    nameIn.required = true;

    const aliasesIn = el('input', 'adm-input');
    aliasesIn.placeholder = 'نام‌های جایگزین با ویرگول (مثلاً rules,ghavanin)';

    const cdIn = el('input', 'adm-input ltr');
    cdIn.type = 'number';
    cdIn.min = '0';
    cdIn.max = '3600';
    cdIn.value = '10';

    const roleSel = el('select', 'adm-select');
    [['all', 'همه'], ['subscriber', 'ساب‌اسکرایبر'], ['vip', 'VIP'], ['moderator', 'مادریتور'], ['broadcaster', 'استریمر']].forEach(([v, l]) => {
      const o = el('option', '', l);
      o.value = v;
      roleSel.append(o);
    });

    const respIn = el('textarea', 'adm-textarea');
    respIn.placeholder = 'متن پاسخ دستور (پشتیبانی از {user}، {channel}، {title}، {category}، {viewers})';
    respIn.required = true;

    const wrapField = (lbl, input, cls = '') => {
      const d = el('div', cls);
      const l = el('label', 'adm-label', lbl);
      d.append(l, input);
      return d;
    };

    const submitRow = el('div', 'adm-row-actions adm-form-full');
    const saveBtn = el('button', 'btn primary', commandsState.editingId ? 'ذخیره تغییرات' : 'افزودن دستور سراسری');
    saveBtn.type = 'submit';
    submitRow.append(saveBtn);

    if (commandsState.editingId) {
      const cancelEdit = el('button', 'btn ghost', 'انصراف از ویرایش');
      cancelEdit.type = 'button';
      cancelEdit.addEventListener('click', () => {
        commandsState.editingId = null;
        renderCommands();
      });
      submitRow.append(cancelEdit);
    }

    form.append(
      wrapField('نام دستور', nameIn),
      wrapField('نام‌های جایگزین', aliasesIn),
      wrapField('کول‌داون (ثانیه)', cdIn),
      wrapField('سطح دسترسی', roleSel),
      wrapField('پاسخ دستور', respIn, 'adm-form-full'),
      submitRow,
    );

    const params = new URLSearchParams({
      page: String(commandsState.page),
      limit: '10',
      q: commandsState.q,
    });
    const data = await adminApi(`/commands?${params.toString()}`);

    if (commandsState.editingId) {
      const target = (data.items || []).find((c) => c.id === commandsState.editingId);
      if (target) {
        nameIn.value = target.name;
        aliasesIn.value = (target.aliases || []).join(', ');
        cdIn.value = String(target.cooldown_sec ?? 10);
        roleSel.value = target.required_role || 'all';
        respIn.value = target.response;
      }
    }

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const body = {
        name: nameIn.value.trim(),
        aliases: aliasesIn.value,
        cooldown_sec: Number(cdIn.value),
        required_role: roleSel.value,
        response: respIn.value.trim(),
      };
      if (commandsState.editingId) {
        await adminApi(`/commands/${commandsState.editingId}`, { method: 'PATCH', body });
        toast('دستور سراسری ویرایش شد');
        commandsState.editingId = null;
      } else {
        await adminApi('/commands', { method: 'POST', body });
        toast('دستور سراسری به همه کانال‌ها اضافه شد');
      }
      renderCommands();
    });

    formCard.append(form);
    panel.append(formCard);

    const listCard = el('div', 'adm-card');
    const searchForm = el('form', 'adm-toolbar');
    const qIn = el('input', 'adm-input');
    qIn.type = 'search';
    qIn.placeholder = 'جستجو در دستورهای سراسری...';
    qIn.value = commandsState.q;
    const sBtn = el('button', 'btn sm ghost', 'جستجو');
    sBtn.type = 'submit';
    searchForm.append(qIn, sBtn);
    searchForm.addEventListener('submit', (e) => {
      e.preventDefault();
      commandsState.q = qIn.value.trim();
      commandsState.page = 1;
      renderCommands();
    });
    listCard.append(searchForm);

    if (!data.items.length) {
      listCard.append(el('p', 'adm-sub', 'هنوز دستور سراسری ثبت نشده است.'));
      panel.append(listCard);
      return;
    }

    const wrap = el('div', 'adm-table-wrap');
    wrap.style.marginTop = '12px';
    const tbl = el('table', 'adm-table');
    const thead = el('thead');
    const hrow = el('tr');
    ['دستور', 'پاسخ', 'سطح / استفاده', 'وضعیت', 'اقدامات'].forEach((h) => hrow.append(el('th', '', h)));
    thead.append(hrow);
    tbl.append(thead);

    const tbody = el('tbody');
    data.items.forEach((cmd) => {
      const tr = el('tr');
      const nTd = el('td');
      nTd.append(el('strong', 'ltr', `!${cmd.name}`));
      if (cmd.aliases && cmd.aliases.length) {
        nTd.append(el('div', 'adm-sub ltr', cmd.aliases.map((a) => `!${a}`).join('، ')));
      }
      const rTd = el('td');
      rTd.textContent = cmd.response;

      const uTd = el('td');
      uTd.textContent = `${roleLabel(cmd.required_role)} · ${fmt(cmd.uses)} بار`;

      const sTd = el('td');
      const sw = el('button', `adm-switch ${cmd.enabled ? 'on' : 'off'}`, cmd.enabled ? 'فعال' : 'خاموش');
      sw.type = 'button';
      sw.addEventListener('click', async () => {
        await adminApi(`/commands/${cmd.id}`, { method: 'PATCH', body: { enabled: !cmd.enabled } });
        toast(`دستور !${cmd.name} ${!cmd.enabled ? 'فعال' : 'خاموش'} شد`);
        renderCommands();
      });
      sTd.append(sw);

      const aTd = el('td');
      const acts = el('div', 'adm-row-actions');
      const editBtn = el('button', 'btn sm ghost', 'ویرایش');
      editBtn.type = 'button';
      editBtn.addEventListener('click', () => {
        commandsState.editingId = cmd.id;
        renderCommands();
      });
      const delBtn = el('button', 'btn sm danger-ghost', 'حذف');
      delBtn.type = 'button';
      delBtn.addEventListener('click', async () => {
        await adminApi(`/commands/${cmd.id}`, { method: 'DELETE' });
        toast(`دستور !${cmd.name} حذف شد`);
        renderCommands();
      });
      acts.append(editBtn, delBtn);
      aTd.append(acts);

      tr.append(nTd, rTd, uTd, sTd, aTd);
      tbody.append(tr);
    });
    tbl.append(tbody);
    wrap.append(tbl);
    listCard.append(wrap);
    listCard.append(buildPager(data, (p) => {
      commandsState.page = p;
      renderCommands();
    }));
    panel.append(listCard);
  }

  // ---------- 5. System Health, Error Logs & Audit Log ----------

  async function renderHealth() {
    const panel = PANELS.health();
    clearNode(panel);
    const head = el('div', 'adm-sec-head');
    head.append(el('h2', '', 'سلامت سیستم، خطاها و لاگ عملیات مالک'));
    panel.append(head);

    const logParams = new URLSearchParams({
      page: String(healthState.logPage),
      limit: '12',
      level: healthState.level,
    });
    const [h, logs, audit] = await Promise.all([
      adminApi('/health'),
      adminApi(`/logs?${logParams.toString()}`),
      adminApi(`/audit?page=${healthState.auditPage}&limit=12`),
    ]);

    const hGrid = el('div', 'adm-health-grid');
    const c1 = el('div', 'adm-card');
    c1.append(el('h3', 'adm-card-title', 'سرویس‌ها و اتصالات'));
    [
      ['دیتابیس', h.database.ok ? `سالم (${fmt(h.database.size_kb)} KB)` : 'خطا'],
      ['اپ سرویس پخش', h.kick.client_configured ? `تنظیم‌شده (${h.kick.client_id_hint})` : 'تنظیم‌نشده'],
      ['حساب PATOGHbot', h.kick.bot_account.configured ? `@${h.kick.bot_account.username}` : 'متصل نیست'],
      ['وب‌سوکت چت کانال', h.kick.chat_ws.connected ? `متصل (${fmt(h.kick.chat_ws.subscribed_rooms)} روم)` : 'در انتظار'],
      ['ربات تلگرام', h.telegram.configured ? `@${h.telegram.username || 'bot'} (${fmt(h.telegram.linked_channels)} کانال)` : 'تنظیم‌نشده'],
      ['سرویس Donofa', `${fmt(h.donofa.connected_channels)} از ${fmt(h.donofa.configured_channels)} کانال زنده`],
    ].forEach(([k, v]) => {
      const kv = el('div', 'adm-kv');
      kv.append(el('span', '', k), el('strong', '', v));
      c1.append(kv);
    });
    hGrid.append(c1);
    panel.append(hGrid);

    // Bot account: connected ONCE here by the owner; every streamer
    // shares it. Streamers never see this step anywhere.
    const botCard = el('div', 'adm-card');
    botCard.append(el('h3', 'adm-card-title', 'حساب ربات PATOGHbot'));
    const botAcc = h.kick.bot_account || {};
    const botKv = el('div', 'adm-kv');
    botKv.append(
      el('span', '', 'وضعیت اتصال'),
      el('strong', '', botAcc.configured ? `متصل: @${botAcc.username}` : 'متصل نیست — استریمرها پیام «ربات در حال آماده‌سازی است» می‌بینند'),
    );
    botCard.append(botKv);
    if (botAcc.configured && botAcc.updated_at) {
      const updKv = el('div', 'adm-kv');
      updKv.append(el('span', '', 'آخرین اتصال'), el('strong', '', ago(botAcc.updated_at)));
      botCard.append(updKv);
    }
    botCard.append(el('p', 'adm-sub', 'با حساب PATOGHbot در سرویس پخش وارد شوید؛ اگر حساب دیگری وارد شود، چیزی ذخیره نمی‌شود. بعد از اتصال برای برگشت به پنل، کلید مالک را دوباره وارد کنید.'));
    const botActions = el('div', 'row');
    const connectBtn = el('button', 'btn sm kick', botAcc.configured ? 'اتصال دوباره حساب ربات' : 'اتصال حساب ربات');
    connectBtn.type = 'button';
    const connectModBtn = el('button', 'btn sm ghost', 'اتصال با دسترسی مادریشن');
    connectModBtn.type = 'button';
    const startBotConnect = async (scope, btn) => {
      btn.disabled = true;
      try {
        const r = await adminApi('/bot-connect/start', { method: 'POST', body: { scope } });
        location.href = r.url;
      } catch (e) {
        btn.disabled = false;
        toast(e.message || 'شروع اتصال ناموفق بود', true);
      }
    };
    connectBtn.addEventListener('click', () => startBotConnect('default', connectBtn));
    connectModBtn.addEventListener('click', () => startBotConnect('moderation', connectModBtn));
    botActions.append(connectBtn, connectModBtn);
    botCard.append(botActions);
    panel.append(botCard);

    // Logs card
    const logsCard = el('div', 'adm-card');
    const lHead = el('div', 'adm-sec-head');
    lHead.append(el('h3', 'adm-card-title', 'لاگ سیستم و خطاهای اخیر'));
    const lvlSel = el('select', 'adm-select adm-select-sm');
    [['', 'همه سطوح'], ['error', 'فقط خطا (error)'], ['warn', 'هشدار (warn)'], ['info', 'اطلاعات (info)']].forEach(([v, l]) => {
      const o = el('option', '', l);
      o.value = v;
      if (v === healthState.level) o.selected = true;
      lvlSel.append(o);
    });
    lvlSel.addEventListener('change', () => {
      healthState.level = lvlSel.value;
      healthState.logPage = 1;
      renderHealth();
    });
    lHead.append(lvlSel);
    logsCard.append(lHead);

    const lWrap = el('div', 'adm-table-wrap');
    const lTbl = el('table', 'adm-table');
    const lHeadRow = el('tr');
    ['سطح', 'بخش', 'پیام', 'زمان'].forEach((t) => lHeadRow.append(el('th', '', t)));
    lTbl.append(el('thead', '', ''));
    lTbl.firstChild.append(lHeadRow);
    const lBody = el('tbody');
    (logs.items || []).forEach((r) => {
      const tr = el('tr');
      const lvlTd = el('td');
      lvlTd.append(el('span', `adm-tag ${r.level === 'error' ? 'bad' : r.level === 'warn' ? 'warn' : 'ok'}`, r.level));
      tr.append(lvlTd, el('td', 'ltr', r.source), el('td', '', r.message), el('td', '', ago(r.created_at)));
      lBody.append(tr);
    });
    if (!logs.items.length) {
      const tr = el('tr');
      const td = el('td', '', 'لاگی ثبت نشده است');
      td.colSpan = 4;
      tr.append(td);
      lBody.append(tr);
    }
    lTbl.append(lBody);
    lWrap.append(lTbl);
    logsCard.append(lWrap, buildPager(logs, (p) => {
      healthState.logPage = p;
      renderHealth();
    }));
    panel.append(logsCard);

    // Audit card
    const auditCard = el('div', 'adm-card');
    auditCard.append(el('h3', 'adm-card-title', 'لاگ عملیات مالک (Audit Log)'));
    const aWrap = el('div', 'adm-table-wrap');
    const aTbl = el('table', 'adm-table');
    const aHeadRow = el('tr');
    ['انجام‌دهنده', 'عملیات', 'هدف', 'جزئیات', 'زمان'].forEach((t) => aHeadRow.append(el('th', '', t)));
    aTbl.append(el('thead', '', ''));
    aTbl.firstChild.append(aHeadRow);
    const aBody = el('tbody');
    (audit.items || []).forEach((r) => {
      const tr = el('tr');
      tr.append(
        el('td', '', r.actor),
        el('td', 'ltr', r.action),
        el('td', '', r.target || '—'),
        el('td', '', r.details || '—'),
        el('td', '', ago(r.created_at)),
      );
      aBody.append(tr);
    });
    aTbl.append(aBody);
    aWrap.append(aTbl);
    auditCard.append(aWrap, buildPager(audit, (p) => {
      healthState.auditPage = p;
      renderHealth();
    }));
    panel.append(auditCard);
  }

  // ---------- 6. Telegram Broadcast ----------

  async function renderBroadcast() {
    const panel = PANELS.broadcast();
    clearNode(panel);
    const head = el('div', 'adm-sec-head');
    head.append(el('h2', '', 'ارسال اعلان تلگرامی به استریمرها'));
    panel.append(head);

    const card = el('div', 'adm-card');
    const planSel = el('select', 'adm-select');
    [['all', 'همه استریمرهای متصل به تلگرام'], ['free', 'فقط پلن رایگان'], ['pro', 'فقط پلن پرو'], ['ultra', 'فقط پلن الترا']].forEach(([v, l]) => {
      const o = el('option', '', l);
      o.value = v;
      planSel.append(o);
    });

    const targetStatus = el('div', 'adm-alert ok');
    const msgInput = el('textarea', 'adm-textarea');
    msgInput.placeholder = 'متن اعلان را بنویسید...';
    const previewBox = el('pre', 'adm-preview', 'پیش‌نمایش متن اعلان اینجا نمایش داده می‌شود.');

    async function refreshTargets() {
      const t = await adminApi(`/broadcast/targets?plan=${encodeURIComponent(planSel.value)}`);
      targetStatus.className = `adm-alert ${t.count > 0 && t.telegram_configured ? 'ok' : 'bad'}`;
      if (!t.telegram_configured) {
        targetStatus.textContent = 'توکن ربات تلگرام روی سرور تنظیم نشده است؛ امکان ارسال اعلان وجود ندارد.';
      } else {
        targetStatus.textContent = `گیرندگان آماده دریافت: ${fmt(t.count)} استریمر متصل به تلگرام`;
      }
      return t;
    }

    msgInput.addEventListener('input', () => {
      previewBox.textContent = msgInput.value.trim() || 'پیش‌نمایش متن اعلان اینجا نمایش داده می‌شود.';
    });
    planSel.addEventListener('change', refreshTargets);

    const sendBtn = el('button', 'btn primary', 'پیش‌نمایش و ارسال اعلان');
    sendBtn.type = 'button';
    sendBtn.addEventListener('click', async () => {
      const text = msgInput.value.trim();
      if (!text) return toast('متن پیام را وارد کنید', true);
      const t = await refreshTargets();
      if (!t.telegram_configured) return toast('توکن ربات تلگرام تنظیم نشده است', true);
      if (t.count === 0) return toast('هیچ استریمری با تلگرام متصل برای این فیلتر وجود ندارد', true);

      const ok = await confirmDialog({
        title: 'تایید ارسال اعلان تلگرام',
        desc: `این پیام برای ${fmt(t.count)} کانال متصل ارسال می‌شود. آیا مطمئن هستید؟`,
        preview: text,
      });
      if (!ok) return;

      const res = await adminApi('/broadcast', {
        method: 'POST',
        body: { message: text, plan_filter: planSel.value, confirm: true },
      });
      toast(`اعلان ارسال شد (${fmt(res.sent)} موفق، ${fmt(res.failed)} ناموفق)`);
      msgInput.value = '';
      renderBroadcast();
    });

    const lbl1 = el('label', 'adm-label', 'گروه هدف');
    const lbl2 = el('label', 'adm-label', 'متن پیام اعلان');
    lbl2.style.marginTop = '12px';
    const lbl3 = el('label', 'adm-label', 'پیش‌نمایش زنده');
    lbl3.style.marginTop = '12px';
    const btnWrap = el('div', 'adm-row-actions');
    btnWrap.style.marginTop = '12px';
    btnWrap.append(sendBtn);

    card.append(lbl1, planSel, targetStatus, lbl2, msgInput, lbl3, previewBox, btnWrap);
    targetStatus.style.marginTop = '10px';
    panel.append(card);

    const [, hist] = await Promise.all([refreshTargets(), adminApi('/broadcasts')]);
    const hCard = el('div', 'adm-card');
    hCard.append(el('h3', 'adm-card-title', 'تاریخچه اعلان‌های ارسالی'));
    if (!hist.items.length) {
      hCard.append(el('p', 'adm-sub', 'هنوز اعلانی ارسال نشده است.'));
    } else {
      const stack = el('div', 'adm-stack');
      hist.items.forEach((b) => {
        const q = el('div', 'adm-q-card');
        q.append(
          el('div', 'adm-sub', `هدف: ${b.plan_filter} · موفق: ${fmt(b.sent_count)} / ${fmt(b.target_count)} · ${ago(b.created_at)}`),
          el('div', '', b.message),
        );
        stack.append(q);
      });
      hCard.append(stack);
    }
    panel.append(hCard);
  }

  // ---------- 6b. Dashboard Notifications (اعلان به استریمرها) ----------

  const NOTIF_KINDS = {
    info: { label: 'اطلاع‌رسانی', color: '#B5F23D', bg: 'rgba(181,242,61,.12)', border: 'rgba(181,242,61,.35)' },
    warning: { label: 'هشدار', color: '#FBBF24', bg: 'rgba(251,191,36,.12)', border: 'rgba(251,191,36,.35)' },
    update: { label: 'به‌روزرسانی', color: '#60A5FA', bg: 'rgba(96,165,250,.12)', border: 'rgba(96,165,250,.35)' },
  };

  function notifKindChip(kind) {
    const k = NOTIF_KINDS[kind] || NOTIF_KINDS.info;
    const chip = el('span', 'adm-tag', k.label);
    chip.style.background = k.bg;
    chip.style.borderColor = k.border;
    chip.style.color = k.color;
    return chip;
  }

  async function renderNotifications() {
    const panel = PANELS.notifications();
    clearNode(panel);
    const head = el('div', 'adm-sec-head');
    head.append(el('h2', '', 'ارسال اعلان به استریمرها'));
    head.append(el('p', 'adm-sub', 'اعلان در داشبورد استریمرها با زنگ اعلان نمایش داده می‌شود.'));
    panel.append(head);

    const card = el('div', 'adm-card');

    const titleIn = el('input', 'adm-input');
    titleIn.type = 'text';
    titleIn.placeholder = 'عنوان اعلان…';
    titleIn.maxLength = 140;
    titleIn.required = true;

    const bodyIn = el('textarea', 'adm-textarea');
    bodyIn.placeholder = 'متن اعلان…';
    bodyIn.maxLength = 1000;

    const kindSel = el('select', 'adm-select');
    Object.entries(NOTIF_KINDS).forEach(([v, k]) => {
      const o = el('option', '', k.label);
      o.value = v;
      kindSel.append(o);
    });

    const targetSel = el('select', 'adm-select');
    const allOpt = el('option', '', 'همه استریمرها');
    allOpt.value = 'all';
    targetSel.append(allOpt);

    const targetStatus = el('div', 'adm-alert ok');
    targetStatus.textContent = 'در حال بارگذاری لیست استریمرها…';

    async function refreshTargets() {
      try {
        const data = await adminApi('/streamers?page=1&limit=50');
        const items = data.items || [];
        items.forEach((s) => {
          const o = el('option', '', `${s.username || s.slug} (#${s.id})`);
          o.value = String(s.id);
          targetSel.append(o);
        });
        const shown = items.length;
        const total = data.total || shown;
        targetStatus.textContent = total > shown
          ? `گیرندگان: ${fmt(total)} استریمر (۵۰ تای اول در لیست)`
          : `گیرندگان: ${fmt(total)} استریمر`;
        targetStatus.className = 'adm-alert ok';
      } catch {
        targetStatus.textContent = 'لیست استریمرها بارگذاری نشد؛ اعلان فقط برای «همه استریمرها» قابل ارسال است.';
        targetStatus.className = 'adm-alert bad';
      }
    }

    const sendBtn = el('button', 'btn primary', 'پیش‌نمایش و ارسال اعلان');
    sendBtn.type = 'button';
    sendBtn.addEventListener('click', async () => {
      const title = titleIn.value.trim();
      const body = bodyIn.value.trim();
      if (!title) return toast('عنوان اعلان را وارد کنید', true);
      const kind = kindSel.value;
      const target = targetSel.value;
      const targetLabel = target === 'all'
        ? 'همه استریمرها'
        : (targetSel.options[targetSel.selectedIndex] || {}).textContent || 'استریمر انتخاب‌شده';
      const ok = await confirmDialog({
        title: 'تایید ارسال اعلان',
        desc: `این اعلان برای ${targetLabel} ارسال می‌شود. آیا مطمئن هستید؟`,
        preview: `نوع: ${NOTIF_KINDS[kind].label}\nهدف: ${targetLabel}\n\n${title}${body ? `\n${body}` : ''}`,
      });
      if (!ok) return;

      const res = await adminApi('/notifications', {
        method: 'POST',
        body: { title, body, kind, channel_id: target === 'all' ? 'all' : Number(target), confirm: true },
      });
      toast(`اعلان ارسال شد (${fmt(res.target_count)} گیرنده)`);
      titleIn.value = '';
      bodyIn.value = '';
      kindSel.value = 'info';
      targetSel.value = 'all';
      renderNotifications();
    });

    const field = (lbl, input) => {
      const d = el('div');
      d.append(el('label', 'adm-label', lbl), input);
      return d;
    };
    const btnWrap = el('div', 'adm-row-actions');
    btnWrap.style.marginTop = '12px';
    btnWrap.append(sendBtn);

    card.append(
      field('عنوان اعلان', titleIn),
      field('متن اعلان', bodyIn),
      field('نوع اعلان', kindSel),
      field('گیرنده', targetSel),
      targetStatus,
      btnWrap,
    );
    targetStatus.style.marginTop = '10px';
    panel.append(card);

    const [, hist] = await Promise.all([
      refreshTargets(),
      adminApi('/notifications').catch(() => ({ items: [] })),
    ]);

    const hCard = el('div', 'adm-card');
    const hHead = el('div', 'adm-sec-head');
    hHead.append(el('h3', 'adm-card-title', 'تاریخچه اعلان‌های ارسالی'));
    const refreshBtn = el('button', 'btn sm ghost', 'به‌روزرسانی');
    refreshBtn.type = 'button';
    refreshBtn.addEventListener('click', () => renderNotifications());
    hHead.append(refreshBtn);
    hCard.append(hHead);

    const items = hist.items || [];
    if (!items.length) {
      hCard.append(el('p', 'adm-sub', 'هنوز اعلانی ارسال نشده است.'));
    } else {
      const stack = el('div', 'adm-stack');
      items.forEach((n) => {
        const q = el('div', 'adm-q-card');
        const meta = el('div', 'adm-sub');
        meta.append(
          document.createTextNode('هدف: '),
          document.createTextNode(n.channel_username ? `${n.channel_username} (#${n.channel_id})` : 'همه'),
          document.createTextNode(` · ${n.actor || 'مالک سایت'} · ${ago(n.created_at)}`),
        );
        const top = el('div', 'adm-row-actions');
        top.append(notifKindChip(n.kind));
        q.append(meta, top, el('strong', '', n.title || ''));
        if (n.body) q.append(el('div', '', n.body));
        stack.append(q);
      });
      hCard.append(stack);
    }
    panel.append(hCard);
  }

  // ---------- 7. Support FAQ & Unanswered Questions ----------

  async function renderSupport() {
    const panel = PANELS.support();
    clearNode(panel);
    const head = el('div', 'adm-sec-head');
    head.append(el('h2', '', 'پشتیبانی، راهنمای سایت و سوالات بی‌جواب'));
    panel.append(head);

    const params = new URLSearchParams({
      q: supportState.q,
      status: supportState.status,
      page: String(supportState.page),
      limit: '8',
    });
    const data = await adminApi(`/support?${params.toString()}`);

    // Unanswered questions queue
    const qCard = el('div', 'adm-card');
    const qHead = el('div', 'adm-sec-head');
    qHead.append(el('h3', 'adm-card-title', 'سوالات ثبت‌شده از کاربران'));
    const stSel = el('select', 'adm-select adm-select-sm');
    [['open', 'بی‌جواب (باز)'], ['answered', 'پاسخ‌داده‌شده'], ['dismissed', 'ردشده'], ['', 'همه']].forEach(([v, l]) => {
      const o = el('option', '', l);
      o.value = v;
      if (v === supportState.status) o.selected = true;
      stSel.append(o);
    });
    stSel.addEventListener('change', () => {
      supportState.status = stSel.value;
      supportState.page = 1;
      renderSupport();
    });
    qHead.append(stSel);
    qCard.append(qHead);

    const qStack = el('div', 'adm-stack');
    if (!data.questions.items.length) {
      qStack.append(el('p', 'adm-sub', 'سوالی در این وضعیت وجود ندارد.'));
    } else {
      data.questions.items.forEach((q) => {
        const item = el('div', 'adm-q-card');
        item.append(el('div', 'adm-sub', `${q.asker_name} · ${ago(q.created_at)} · وضعیت: ${q.status === 'open' ? 'باز' : q.status === 'answered' ? 'پاسخ‌داده‌شده' : 'بسته'}`));
        item.append(el('strong', '', q.question));
        if (q.admin_answer) {
          item.append(el('p', 'adm-sub', `پاسخ مالک: ${q.admin_answer}`));
        }
        if (q.status === 'open') {
          const ansIn = el('input', 'adm-input');
          ansIn.placeholder = 'پاسخ خود را بنویسید...';
          const chkLabel = el('label', 'adm-check-pill');
          const chk = document.createElement('input');
          chk.type = 'checkbox';
          chk.checked = true;
          chkLabel.append(chk, el('span', '', 'افزودن خودکار به راهنمای پشتیبانی'));

          const rowActs = el('div', 'adm-row-actions');
          const sendAnsBtn = el('button', 'btn sm primary', 'ثبت پاسخ');
          sendAnsBtn.type = 'button';
          sendAnsBtn.addEventListener('click', async () => {
            const ans = ansIn.value.trim();
            if (!ans) return toast('متن پاسخ را بنویسید', true);
            await adminApi(`/support/questions/${q.id}/answer`, {
              method: 'POST',
              body: { answer: ans, publish_to_faq: chk.checked },
            });
            toast('پاسخ ثبت شد');
            renderSupport();
          });
          const disBtn = el('button', 'btn sm ghost', 'بستن');
          disBtn.type = 'button';
          disBtn.addEventListener('click', async () => {
            await adminApi(`/support/questions/${q.id}/dismiss`, { method: 'POST' });
            renderSupport();
          });
          rowActs.append(chkLabel, sendAnsBtn, disBtn);
          item.append(ansIn, rowActs);
        }
        qStack.append(item);
      });
    }
    qCard.append(qStack, buildPager(data.questions, (p) => {
      supportState.page = p;
      renderSupport();
    }));
    panel.append(qCard);

    // Help Articles Editor
    const artCard = el('div', 'adm-card');
    artCard.append(el('h3', 'adm-card-title', 'افزودن مقاله به راهنمای پشتیبانی'));
    const artForm = el('form', 'adm-form-grid');
    const aTitle = el('input', 'adm-input');
    aTitle.placeholder = 'عنوان سوال یا موضوع راهنما';
    aTitle.required = true;
    const aCat = el('input', 'adm-input');
    aCat.placeholder = 'دسته‌بندی (مثلاً اتصال‌ها)';
    aCat.value = 'عمومی';
    const aKeys = el('input', 'adm-input adm-form-full');
    aKeys.placeholder = 'کلمات کلیدی برای جستجو (مثلاً چت دونیت تلگرام)';
    const aBody = el('textarea', 'adm-textarea adm-form-full');
    aBody.placeholder = 'متن کامل پاسخ راهنما...';
    aBody.required = true;
    const addArtBtn = el('button', 'btn primary', 'افزودن به راهنما');
    addArtBtn.type = 'submit';
    artForm.append(aTitle, aCat, aKeys, aBody, addArtBtn);
    artForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      await adminApi('/support/articles', {
        method: 'POST',
        body: { title: aTitle.value.trim(), category: aCat.value.trim(), keywords: aKeys.value.trim(), content: aBody.value.trim() },
      });
      toast('مقاله راهنما اضافه شد');
      renderSupport();
    });
    artCard.append(artForm);

    const artList = el('div', 'adm-stack');
    artList.style.marginTop = '14px';
    (data.articles || []).forEach((art) => {
      const box = el('div', 'adm-q-card');
      const top = el('div', 'adm-sec-head');
      top.append(el('strong', '', `${art.title} (${art.category})`));
      const acts = el('div', 'adm-row-actions');
      const sw = el('button', `adm-switch ${art.enabled ? 'on' : 'off'}`, art.enabled ? 'فعال' : 'مخفی');
      sw.type = 'button';
      sw.addEventListener('click', async () => {
        await adminApi(`/support/articles/${art.id}`, { method: 'PATCH', body: { enabled: !art.enabled } });
        renderSupport();
      });
      const del = el('button', 'btn sm danger-ghost', 'حذف');
      del.type = 'button';
      del.addEventListener('click', async () => {
        await adminApi(`/support/articles/${art.id}`, { method: 'DELETE' });
        toast('مقاله حذف شد');
        renderSupport();
      });
      acts.append(sw, del);
      top.append(acts);
      box.append(top, el('p', 'adm-sub', art.content));
      artList.append(box);
    });
    artCard.append(artList);
    panel.append(artCard);
  }

  // ---------- 8. Plans ----------

  async function renderPlans() {
    const panel = PANELS.plans();
    clearNode(panel);
    const head = el('div', 'adm-sec-head');
    head.append(el('h2', '', 'مدیریت پلن‌ها و سقف قابلیت‌ها'));
    head.append(el('p', 'adm-sub', 'تغییر سقف‌های هر پلن بلافاصله برای تمام استریمرهای همان پلن اعمال می‌شود.'));
    panel.append(head);

    const data = await adminApi('/plans');
    const avail = data.available_features || [];
    const grid = el('div', 'adm-plans-grid');

    (data.items || []).forEach((plan) => {
      const card = el('form', 'adm-card adm-stack');
      card.append(el('h3', 'adm-card-title', `پلن ${plan.name} (${plan.id})`));

      const nameIn = el('input', 'adm-input');
      nameIn.value = plan.name;

      const msgIn = el('input', 'adm-input ltr');
      msgIn.type = 'number';
      msgIn.min = '0';
      msgIn.value = String(plan.botMessagesPerDay);

      const cmdIn = el('input', 'adm-input ltr');
      cmdIn.type = 'number';
      cmdIn.min = '0';
      cmdIn.value = String(plan.commands);

      const tmrIn = el('input', 'adm-input ltr');
      tmrIn.type = 'number';
      tmrIn.min = '0';
      tmrIn.value = String(plan.timers);

      const descIn = el('input', 'adm-input');
      descIn.value = plan.description || '';

      const fWrap = el('div', 'adm-check-row');
      const selected = new Set(plan.features || []);
      const checkboxes = [];
      avail.forEach((f) => {
        const pill = el('label', 'adm-check-pill');
        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.value = f.key;
        cb.checked = selected.has(f.key);
        checkboxes.push(cb);
        pill.append(cb, el('span', '', f.label));
        fWrap.append(pill);
      });

      const field = (lbl, input) => {
        const d = el('div');
        d.append(el('label', 'adm-label', lbl), input);
        return d;
      };

      const saveBtn = el('button', 'btn primary', `ذخیره پلن ${plan.name}`);
      saveBtn.type = 'submit';
      card.append(
        field('نام نمایشی', nameIn),
        field('سقف پیام روزانه ربات', msgIn),
        field('حداکثر دستورهای سفارشی', cmdIn),
        field('حداکثر تایمرها', tmrIn),
        field('توضیح کوتاه', descIn),
        el('label', 'adm-label', 'امکانات مجاز پلن'),
        fWrap,
        saveBtn,
      );

      card.addEventListener('submit', async (e) => {
        e.preventDefault();
        const features = checkboxes.filter((cb) => cb.checked).map((cb) => cb.value);
        await adminApi(`/plans/${encodeURIComponent(plan.id)}`, {
          method: 'PATCH',
          body: {
            name: nameIn.value.trim(),
            botMessagesPerDay: Number(msgIn.value),
            commands: Number(cmdIn.value),
            timers: Number(tmrIn.value),
            description: descIn.value.trim(),
            features,
          },
        });
        toast(`پلن «${plan.name}» ذخیره شد`);
        renderPlans();
      });

      grid.append(card);
    });

    panel.append(grid);
  }

  // ---------- Bug reports (!باگ from chat) ----------

  let bugsState = { status: 'open' };

  function updateBugsBadge(openCount) {
    const btn = $('#bugsTabBtn');
    if (btn) btn.textContent = openCount > 0 ? `گزارش‌های باگ (${toFa(openCount)})` : 'گزارش‌های باگ';
  }

  async function renderBugs() {
    const panel = PANELS.bugs();
    clearNode(panel);
    const head = el('div', 'adm-sec-head');
    head.append(el('h2', '', 'گزارش‌های باگ'));
    panel.append(head);

    const filterCard = el('div', 'adm-card');
    const bar = el('div', 'adm-toolbar');
    [['open', 'باز'], ['resolved', 'حل‌شده'], ['', 'همه']].forEach(([val, lbl]) => {
      const b = el('button', `btn sm ${bugsState.status === val ? 'primary' : 'ghost'}`, lbl);
      b.type = 'button';
      b.addEventListener('click', () => { bugsState.status = val; renderBugs(); });
      bar.append(b);
    });
    filterCard.append(bar);
    panel.append(filterCard);

    const data = await adminApi(`/bug-reports?status=${encodeURIComponent(bugsState.status)}&limit=100`);
    updateBugsBadge(data.open_count || 0);
    const listCard = el('div', 'adm-card');
    if (!data.items.length) {
      listCard.append(el('p', 'adm-sub', 'گزارشی در این وضعیت نیست. بیننده‌ها با دستور !باگ در چت گزارش می‌فرستند.'));
      panel.append(listCard);
      return;
    }
    data.items.forEach((r) => {
      const box = el('div', 'adm-drawer-box');
      const top = el('div', 'adm-row-actions');
      top.append(
        el('strong', 'ltr', `@${r.channel_slug}`),
        el('span', 'adm-sub', `گزارش‌دهنده: ${r.sender_username}`),
        el('span', `adm-tag ${r.status === 'open' ? 'bad' : 'ok'}`, r.status === 'open' ? 'باز' : 'حل‌شده'),
        el('span', 'adm-sub', new Date(r.created_at).toLocaleString('fa-IR')),
      );
      box.append(top);
      if (r.note) box.append(el('p', '', `توضیح: ${r.note}`));
      const st = r.stream_state || {};
      box.append(el('p', 'adm-sub',
        st.is_live
          ? `هنگام گزارش: زنده · ${st.title || '—'} · ${st.category_name || '—'} · ${fmt(st.viewers || 0)} بیننده`
          : 'هنگام گزارش: آفلاین'));
      const details = el('details');
      details.append(el('summary', '', `زمینه‌ی چت (${toFa((r.context || []).length)} پیام)`));
      const ctx = el('div', 'adm-bug-context');
      (r.context || []).forEach((m) => {
        const line = el('div', 'adm-bug-line');
        line.append(el('b', 'ltr', `${m.username}: `), el('span', '', m.content));
        ctx.append(line);
      });
      details.append(ctx);
      box.append(details);
      if (r.status === 'open') {
        const resolveBtn = el('button', 'btn sm primary', 'حل شد');
        resolveBtn.type = 'button';
        resolveBtn.addEventListener('click', async () => {
          await adminApi(`/bug-reports/${r.id}/resolve`, { method: 'POST' });
          toast('گزارش باگ حل‌شده علامت خورد');
          renderBugs();
        });
        box.append(resolveBtn);
      } else if (r.resolved_at) {
        box.append(el('p', 'adm-sub', `حل‌شده در ${new Date(r.resolved_at).toLocaleString('fa-IR')}${r.resolved_by ? ` توسط ${r.resolved_by}` : ''}`));
      }
      listCard.append(box);
    });
    panel.append(listCard);
  }

  // ---------- Persian streamer directory (استریمرهای کیک) ----------

  let directoryState = { q: '' };

  function sourceLabel(sources) {
    const hasKick = (sources || []).includes('kick');
    const hasTf = (sources || []).includes('twitchfarsi');
    if (hasKick && hasTf) return 'سرویس پخش + فهرست فارسی';
    if (hasKick) return 'سرویس پخش';
    if (hasTf) return 'فهرست فارسی';
    return '—';
  }

  function etaText(minutes) {
    const m = Math.max(0, Math.round(Number(minutes) || 0));
    if (!m) return '';
    if (m < 60) return `حدود ${fmt(m)} دقیقه`;
    const h = Math.floor(m / 60);
    const rest = m % 60;
    return rest ? `حدود ${fmt(h)} ساعت و ${fmt(rest)} دقیقه` : `حدود ${fmt(h)} ساعت`;
  }

  async function renderDirectory() {
    const panel = PANELS.directory();
    clearNode(panel);
    const head = el('div', 'adm-sec-head');
    head.append(el('h2', '', 'استریمرهای فارسی سرویس پخش'));
    head.append(el('p', 'adm-sub', 'استریم‌های فارسی سرویس پخش + فهرست زنده‌ی فارسی و دایرکتوری استریمرهای فارسی. «تایید شده» یعنی کانال استریم مشخص است. فقط در پنل ادمین دیده می‌شود.'));
    panel.append(head);

    const params = new URLSearchParams({ q: directoryState.q, limit: '300' });
    const data = await adminApi(`/directory?${params.toString()}`);
    const counts = data.counts || {};
    const sync = data.sync || {};

    const grid = el('div', 'adm-kpi-grid');
    grid.append(
      kpiCard('زنده الان', fmt(counts.live_now || 0), 'استریم فارسی روی سرویس پخش'),
      kpiCard('تایید شده', fmt(counts.verified ?? counts.with_kick_slug ?? 0), 'کانال استریمشان مشخص است'),
      kpiCard('وضعیت نامشخص', fmt(counts.unknown || 0), 'هنوز کانال استریمشان پیدا نشده'),
      kpiCard('کل دایرکتوری', fmt(counts.total || 0), 'همه‌ی استریمرهای فارسی شناخته‌شده'),
      kpiCard('عضو پاتوق', fmt(counts.registered || 0), 'از دایرکتوری، کانال ثبت‌شده دارند'),
      kpiCard('لایو در هفته‌ی اخیر', fmt(counts.seen_live_week || 0), 'در ۷ روز گذشته روی سرویس پخش زنده دیده شده‌اند'),
    );
    panel.append(grid);

    const barCard = el('div', 'adm-card');
    const bar = el('form', 'adm-toolbar');
    const qInput = el('input', 'adm-input');
    qInput.type = 'search';
    qInput.placeholder = 'جستجو با نام یا اسلاگ...';
    qInput.value = directoryState.q;
    const searchBtn = el('button', 'btn sm primary', 'جستجو');
    searchBtn.type = 'submit';
    const fullBtn = el('button', 'btn sm primary', 'به‌روزرسانی کامل');
    fullBtn.type = 'button';
    fullBtn.addEventListener('click', async () => {
      fullBtn.disabled = true;
      fullBtn.textContent = 'در حال به‌روزرسانی کامل...';
      try {
        const r = await adminApi('/directory/refresh', { method: 'POST', body: { source: 'full' } });
        const failed = (r.results || []).filter((x) => !x.ok);
        toast(failed.length ? 'بعضی منابع در دسترس نبودند؛ داده‌ی قبلی حفظ شد' : 'به‌روزرسانی کامل انجام شد', failed.length > 0);
      } catch (e) {
        toast(e.message || 'به‌روزرسانی ناموفق بود', true);
      }
      renderDirectory();
    });
    const refreshBtn = el('button', 'btn sm ghost', 'به‌روزرسانی منابع');
    refreshBtn.type = 'button';
    refreshBtn.addEventListener('click', async () => {
      refreshBtn.disabled = true;
      refreshBtn.textContent = 'در حال به‌روزرسانی...';
      try {
        const r = await adminApi('/directory/refresh', { method: 'POST', body: { source: 'all' } });
        const failed = (r.results || []).filter((x) => !x.ok);
        toast(failed.length ? 'بعضی منابع در دسترس نبودند؛ داده‌ی قبلی حفظ شد' : 'دایرکتوری به‌روز شد', failed.length > 0);
      } catch (e) {
        toast(e.message || 'به‌روزرسانی ناموفق بود', true);
      }
      renderDirectory();
    });
    bar.append(qInput, searchBtn, fullBtn, refreshBtn);
    bar.addEventListener('submit', (e) => {
      e.preventDefault();
      directoryState.q = qInput.value.trim();
      renderDirectory();
    });
    barCard.append(bar);

    const syncLine = (label, st) => {
      if (!st || !st.last_attempt_at) return `${label}: هنوز همگام نشده`;
      const when = st.last_success_at ? `آخرین همگام‌سازی موفق ${ago(st.last_success_at)}` : 'هنوز همگام‌سازی موفقی نداشته';
      return st.last_error ? `${label}: ${when} · خطای اخیر: در دسترس نیست` : `${label}: ${when}`;
    };
    barCard.append(el('p', 'adm-sub', `${syncLine('سرویس پخش', sync.kick)} · ${syncLine('فهرست زنده‌ی فارسی', sync.tf_live)} · ${syncLine('دایرکتوری فارسی', sync.twitchfarsi)} · ${syncLine('به‌روزرسانی کامل هفتگی', sync.full)}`));
    const enr = counts.enrichment || {};
    if ((enr.pending || counts.profiles_pending || 0) > 0) {
      const totalProfiles = (enr.checked || 0) + (enr.pending || 0);
      const pct = totalProfiles ? Math.min(100, Math.round(((enr.checked || 0) / totalProfiles) * 100)) : 0;
      const prog = el('div', 'adm-dir-progress');
      const track = el('div', 'adm-dir-progress-track');
      const fill = el('div', 'adm-dir-progress-fill');
      fill.style.width = `${pct}%`;
      track.append(fill);
      prog.append(track);
      const eta = etaText(enr.eta_minutes);
      prog.append(el('p', 'adm-sub',
        `بررسی پروفایل‌ها برای پیدا کردن کانال استریم: ${fmt(enr.checked || 0)} بررسی‌شده، ${fmt(enr.pending || 0)} در صف`
        + (eta ? ` · زمان تقریبی باقی‌مانده با نرخ فعلی: ${eta}` : '')
        + (enr.backoff_until ? ' · به‌خاطر محدودیت منبع، موقتاً مکث کرده است' : '')
        + ' (خودکار، در پس‌زمینه)'));
      barCard.append(prog);
    } else if (counts.total > 0) {
      barCard.append(el('p', 'adm-sub', 'بررسی پروفایل‌ها کامل است؛ کانال استریم همه‌ی استریمرهای شناخته‌شده بررسی شده است.'));
    }
    if (sync.kick && sync.kick.last_error) {
      barCard.append(el('p', 'adm-sub', 'منبع سرویس پخش در دسترس نیست — آخرین داده‌ی ذخیره‌شده نمایش داده می‌شود.'));
    }
    panel.append(barCard);

    const listCard = el('div', 'adm-card');
    if (!data.items.length) {
      listCard.append(el('p', 'adm-sub', directoryState.q
        ? 'استریمری با این جستجو پیدا نشد.'
        : 'هنوز داده‌ای نیست؛ «به‌روزرسانی منابع» را بزنید یا منتظر همگام‌سازی خودکار بمانید.'));
      panel.append(listCard);
      return;
    }
    const wrap = el('div', 'adm-table-wrap');
    const tbl = el('table', 'adm-table');
    const thead = el('thead');
    const hrow = el('tr');
    ['استریمر', 'وضعیت', 'دسته‌بندی / عنوان', 'منبع', 'آخرین استریم'].forEach((h) => hrow.append(el('th', '', h)));
    thead.append(hrow);
    tbl.append(thead);
    const tbody = el('tbody');
    data.items.forEach((d) => {
      const tr = el('tr');
      if (d.is_live) tr.className = 'adm-dir-live-row';

      const nameTd = el('td');
      const nameBox = el('div', 'adm-dir-name');
      if (d.avatar_url) {
        const img = el('img', 'adm-dir-avatar');
        img.src = d.avatar_url;
        img.alt = '';
        img.loading = 'lazy';
        img.referrerPolicy = 'no-referrer';
        img.addEventListener('error', () => { img.style.visibility = 'hidden'; });
        nameBox.append(img);
      } else {
        nameBox.append(el('span', 'adm-dir-avatar adm-dir-avatar-empty', '؟'));
      }
      const nameTexts = el('div');
      const titleLine = el('div', 'adm-row-actions');
      titleLine.append(el('strong', 'ltr', d.display_name || d.slug));
      if (d.registered_channel_id) titleLine.append(el('span', 'adm-tag ok', 'عضو پاتوق'));
      nameTexts.append(titleLine);
      if (d.kick_url) {
        const a = el('a', 'adm-sub ltr adm-dir-link', d.slug);
        a.href = d.kick_url;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        nameTexts.append(a);
      } else {
        nameTexts.append(el('div', 'adm-sub ltr', d.slug));
      }
      if (!d.kick_url && d.profile_checked_at) {
        nameTexts.append(el('div', 'adm-sub', 'بررسی شده — کانال استریم پیدا نشد'));
      }
      nameBox.append(nameTexts);
      nameTd.append(nameBox);
      tr.append(nameTd);

      const statusTd = el('td');
      if (d.is_live) {
        statusTd.append(el('span', 'adm-tag bad', `● LIVE · ${fmt(d.viewers || 0)} بیننده`));
        statusTd.append(el('div', 'adm-sub', 'تایید شده'));
      } else if (d.kick_url) {
        statusTd.append(el('span', 'adm-tag ok', 'تایید شده'));
        statusTd.append(el('div', 'adm-sub', d.last_viewers
          ? `آفلاین · ${fmt(d.last_viewers)} بیننده در آخرین استریم`
          : 'آفلاین'));
      } else {
        statusTd.append(el('span', 'adm-tag warn', 'وضعیت نامشخص'));
      }
      tr.append(statusTd);

      const catTd = el('td');
      catTd.append(el('div', '', d.category || '—'));
      if (d.title) catTd.append(el('div', 'adm-sub adm-dir-title', d.title));
      tr.append(catTd);

      const srcTd = el('td');
      srcTd.append(el('span', 'adm-tag', sourceLabel(d.sources)));
      tr.append(srcTd);

      const seenTd = el('td');
      seenTd.append(el('span', '', d.is_live ? 'همین الان' : (d.last_seen_live ? ago(d.last_seen_live) : '—')));
      tr.append(seenTd);

      tbody.append(tr);
    });
    tbl.append(tbody);
    wrap.append(tbl);
    listCard.append(wrap);
    panel.append(listCard);
  }

  async function renderTab(tab) {
    activeTab = tab;
    $$('.adm-tab').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
    Object.entries(PANELS).forEach(([k, getEl]) => {
      getEl().hidden = k !== tab;
    });
    try {
      if (tab === 'overview') await renderOverview();
      else if (tab === 'streamers') await renderStreamers();
      else if (tab === 'directory') await renderDirectory();
      else if (tab === 'flags') await renderFlags();
      else if (tab === 'commands') await renderCommands();
      else if (tab === 'health') await renderHealth();
      else if (tab === 'broadcast') await renderBroadcast();
      else if (tab === 'notifications') await renderNotifications();
      else if (tab === 'support') await renderSupport();
      else if (tab === 'bugs') await renderBugs();
      else if (tab === 'plans') await renderPlans();
    } catch (e) {
      if (e.status !== 403) toast(e.message || 'خطا در بارگذاری بخش', true);
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    // Return from the bot-account OAuth flow (token is memory-only, so the
    // owner lands back on the gate with a clear result note).
    const params = new URLSearchParams(location.search);
    if (params.get('auth') === 'bot') {
      const notice = $('#gateNotice');
      if (notice) {
        notice.textContent = 'حساب ربات PATOGHbot با موفقیت متصل شد. برای ادامه، کلید مالک را وارد کنید.';
        notice.hidden = false;
      }
      history.replaceState(null, '', '/admin');
    } else if (params.get('auth') === 'failed' && /^[a-f0-9]{32}$/i.test(params.get('failure') || '')) {
      fetch(`/auth/kick/failure/${encodeURIComponent(params.get('failure'))}`, { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          const errBox = $('#gateError');
          if (errBox && d) {
            errBox.textContent = d.error_description || 'اتصال حساب ربات ناموفق بود.';
            errBox.hidden = false;
          }
        })
        .catch(() => {});
      history.replaceState(null, '', '/admin');
    }

    $('#loginForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const key = $('#adminKeyInput').value.trim();
      const errBox = $('#gateError');
      errBox.hidden = true;
      const btn = $('#loginSubmitBtn');
      btn.disabled = true;
      try {
        const res = await adminApi('/login', { method: 'POST', body: { admin_key: key } });
        adminToken = res.token || '';
        $('#adminKeyInput').value = '';
        showShell(res.actor || 'مالک سایت');
        adminApi('/bug-reports?status=open&limit=1')
          .then((d) => updateBugsBadge(d.open_count || 0))
          .catch(() => {});
        await renderTab('overview');
      } catch (err) {
        errBox.textContent = err.message || 'دسترسی نداری';
        errBox.hidden = false;
      } finally {
        btn.disabled = false;
      }
    });

    $$('.adm-tab').forEach((btn) => {
      btn.addEventListener('click', () => renderTab(btn.dataset.tab));
    });

    $('#refreshTabBtn').addEventListener('click', () => renderTab(activeTab));

    $('#logoutBtn').addEventListener('click', async () => {
      try { await adminApi('/logout', { method: 'POST' }); } catch {}
      showGate('');
    });
  });
})();
