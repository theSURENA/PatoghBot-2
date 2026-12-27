// Round-4 §13 — private OBS monitor dock (write-capable: chat send +
// title/category edit, behind the per-channel token). Polls
// /api/monitor/data every 5s.
// Shows nothing without a valid token.
// The dock is the streamer's own chat view: it always sits on the latest
// message, marks fresh messages for a few seconds, shows replies and
// renders Kick emotes as images — all of them (channel + global + emoji).
(function () {
  'use strict';
  var token = new URLSearchParams(location.search).get('token') || '';
  var empty = document.getElementById('monitorEmpty');
  var body = document.getElementById('monitorBody');
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return; // empty state stays visible

  var chatEl = document.getElementById('monChat');
  // First-seen timestamp per message id — drives the "fresh" highlight.
  var seenAt = Object.create(null);
  var FRESH_MS = 8000;
  // Emote name map, rebuilt whenever the server's list object changes.
  var emoteCache = { list: null, map: null };
  var emotes = [];
  // Last donation key — a change means a new donation just landed.
  var lastDonationKey = null;
  var DONATION_FRESH_MS = 10000;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function fa(n) { return Number(n || 0).toLocaleString('fa-IR'); }

  // Chat badges in the dock — same labels/classes as the cockpit, plus the
  // «استریمر مهمان» guest pill (a visiting Persian Kick streamer).
  var BADGE_META = {
    broadcaster: { cls: 'broadcaster', label: 'استریمر' },
    moderator: { cls: 'mod', label: 'مادریشن' },
    vip: { cls: 'vip', label: 'VIP' },
    subscriber: { cls: 'sub', label: 'ساب' },
    sub_gifter: { cls: 'sub_gifter', label: 'هدیه ساب' },
    founder: { cls: 'og', label: 'بنیان‌گذار' },
    og: { cls: 'og', label: 'OG' },
    verified: { cls: 'verified', label: 'تأییدشده' },
    staff: { cls: 'staff', label: 'تیم پلتفرم' },
    top_chatter: { cls: 'top_chatter', label: 'تاپ چتر' },
    bot: { cls: 'bot', label: 'ربات' },
  };
  var MIC_SVG = '<svg class="badge-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3zM19 10v2a7 7 0 0 1-14 0v-2M12 19v3"/></svg>';

  function badgesHtml(m) {
    var out = '';
    if (m.guest_streamer) {
      var slug = String(m.guest_slug || m.username || '').toLowerCase();
      var tip = 'استریمر مهمان — ' + slug
        + (m.guest_live ? ' · الان در کانال خودش زنده است' + (m.guest_viewers ? ' (' + fa(m.guest_viewers) + ' بیننده)' : '') : '');
      out += '<span class="badge guest" title="' + esc(tip) + '">' + MIC_SVG + 'استریمر مهمان'
        + (m.guest_live ? '<span class="guest-live-dot"></span>' : '') + '</span>';
    }
    var seen = {};
    (Array.isArray(m.badges) ? m.badges : []).slice(0, 4).forEach(function (b) {
      var type = String(typeof b === 'string' ? b : (b && b.type) || '').toLowerCase();
      var meta = BADGE_META[type];
      if (!meta || seen[type]) return;
      seen[type] = true;
      var count = (b && typeof b === 'object' && Number(b.count) > 1) ? ' ' + fa(b.count) : '';
      out += '<span class="badge ' + meta.cls + '">' + esc(meta.label + count) + '</span>';
    });
    return out;
  }
  function ago(ts) {
    return (window.PB && window.PB.ago) ? window.PB.ago(ts) : '';
  }
  // Chat/donation clock: the streamer's own device time (common.js clock
  // passes no fixed timeZone), never server time.
  function clock(ts) {
    return (window.PB && window.PB.clock) ? window.PB.clock(ts) : '';
  }
  function dateTimeText(ts) {
    return (window.PB && window.PB.dateTimeText) ? window.PB.dateTimeText(ts) : '';
  }

  function emoteNameMap() {
    if (emoteCache.list !== emotes) {
      var build = (window.PB && window.PB.buildEmoteNameMap) || null;
      emoteCache = { list: emotes, map: build ? build(emotes || []) : new Map() };
    }
    return emoteCache.map;
  }

  // Render message content: Kick emote tokens [emote:id:name] and bare
  // emote names become images; everything else is escaped text.
  function renderContent(content) {
    var seg = (window.PB && window.PB.emoteSegments) || null;
    if (!seg) return esc(content);
    var url = (window.PB && window.PB.emoteUrl) || null;
    return seg(content, emoteNameMap()).map(function (s) {
      if (s.emote && url) {
        return '<img class="emote" src="' + esc(url(s.emote.id)) + '" alt="' + esc(s.emote.name) + '" loading="lazy">';
      }
      return esc(s.text || '');
    }).join('');
  }

  function render(d) {
    empty.hidden = true;
    body.hidden = false;
    if (Array.isArray(d.emotes)) emotes = d.emotes;
    document.getElementById('monChannel').textContent = d.channel.username || d.channel.slug || '—';
    var live = document.getElementById('monLive');
    live.textContent = d.live ? '● زنده' : 'آفلاین';
    live.className = 'livepill' + (d.live ? ' on' : '');
    document.getElementById('monViewers').textContent = d.live ? fa(d.viewers) + ' بیننده' : '';
    document.getElementById('monTitle').textContent = d.title || '—';
    document.getElementById('monCategory').textContent = d.category_name ? 'کتگوری: ' + d.category_name : '';
    var goal = d.goal || {};
    var unconfigured = goal.source === 'unconfigured' && !goal.custom;
    var noteEl = document.getElementById('monDonofaNote');
    if (noteEl) {
      var note = '';
      if (d.donations_source === 'public') note = 'از صفحه عمومی دونوفا — برای لیست کامل کلید دونوفا رو ثبت کن';
      // The one no-key note for the whole dock (goal line and donation
      // title stay generic instead of repeating it).
      else if (unconfigured) note = 'کلید دونوفا ثبت نشده — دونیت و هدف نمایش داده نمی‌شود';
      else if (goal.stale) note = 'داده هدف دونوفا قدیمی است' + (goal.fetched_at ? ' · گرفته‌شده ' + ago(goal.fetched_at) : '');
      else if (goal.fetched_at) note = 'هدف گرفته‌شده ' + ago(goal.fetched_at);
      noteEl.textContent = note;
      noteEl.hidden = !note;
    }
    var hasGoal = goal.target > 0 && !unconfigured;
    var pct = hasGoal ? Math.min(100, Math.round((goal.current || 0) / goal.target * 100)) : 0;
    var remain = hasGoal ? Math.max(0, goal.target - (goal.current || 0)) : 0;
    document.getElementById('monGoal').hidden = !hasGoal;
    document.getElementById('monGoalFill').style.width = pct + '%';
    var goalTextEl = document.getElementById('monGoalText');
    goalTextEl.hidden = unconfigured && !hasGoal;
    goalTextEl.textContent = hasGoal
      ? (goal.title ? goal.title + ' — ' : '') + fa(goal.current || 0) + ' از ' + fa(goal.target) + ' تومان (' + fa(pct) + '٪)'
      : 'هدفی ثبت نشده است';
    var remainEl = document.getElementById('monGoalRemain');
    if (remainEl) {
      remainEl.hidden = !hasGoal;
      remainEl.innerHTML = hasGoal ? (remain > 0 ? 'مانده تا هدف: <b>' + fa(remain) + ' تومان</b>' : '<b>هدف کامل شد</b>') : '';
    }
    var last = d.last_donation;
    var donationCard = document.getElementById('monDonationCard');
    var donationNew = document.getElementById('monDonationNew');
    document.getElementById('monDonation').textContent = last
      ? 'آخرین دونیت: ' + last.donor + ' — ' + fa(last.amount) + ' تومان' + (last.message ? ' — ' + last.message : '')
      : 'هنوز دونیتی ثبت نشده است';
    document.getElementById('monDonationAgo').textContent = last
      ? (last.created_at && last.time_known !== 0
        ? ago(last.created_at) + ' · ' + dateTimeText(last.created_at) : 'زمان نامشخص') : '';
    var donationKey = last ? (last.donor + '|' + last.amount + '|' + last.created_at) : null;
    if (donationKey && donationKey !== lastDonationKey) {
      // A new donation just landed — light the card up so it is obvious.
      var arrivedWhileOpen = lastDonationKey !== null;
      lastDonationKey = donationKey;
      donationCard.classList.add('fresh');
      donationNew.hidden = false;
      setTimeout(function () {
        donationCard.classList.remove('fresh');
        donationNew.hidden = true;
      }, DONATION_FRESH_MS);
      if (arrivedWhileOpen) {
        // Strong lime surge across the whole header for a few seconds so
        // the streamer cannot miss it mid-game; settles into .fresh.
        var head = document.getElementById('monHead');
        if (head) {
          head.classList.remove('donation-surge');
          void head.offsetWidth; // restart the animation on back-to-back donations
          head.classList.add('donation-surge');
          setTimeout(function () { head.classList.remove('donation-surge'); }, 5500);
        }
      }
    }
    var now = Date.now();
    var chat = d.chat || [];
    if (!chat.length) {
      chatEl.innerHTML = '<li class="cmsg monitor-chat-empty"><span class="text muted">هنوز پیامی نیست — پیام‌های چت اینجا می‌آیند.</span></li>';
    } else {
      chatEl.innerHTML = chat.map(function (m) {
        // Cockpit .cmsg shape: bold name (per-user color) over the text.
        // The color goes in data-color and is applied via the CSSOM below:
        // CSP style-src 'self' drops inline style="" attributes, so an
        // inline style here would silently render as the default text color.
        var key = String(m.id == null ? m.username + ':' + m.created_at : m.id);
        if (!seenAt[key]) seenAt[key] = now;
        var fresh = (now - seenAt[key]) < FRESH_MS ? ' fresh' : '';
        var reply = m.reply_to_username
          ? '<div class="reply-to">' + esc('در پاسخ به ' + m.reply_to_username + ': ') + '<span>' + esc(m.reply_to_content || '') + '</span></div>'
          : '';
        var mtime = m.created_at ? '<span class="mtime num">' + esc(clock(m.created_at)) + '</span>' : '';
        return '<li class="cmsg' + fresh + '" data-mid="' + esc(m.id == null ? '' : m.id) + '" data-user="' + esc(m.username || '') + '" data-text="' + esc(String(m.content || '').slice(0, 120)) + '">' + reply + '<div class="meta">' + badgesHtml(m) + '<b class="who" data-color="' + esc(m.color || '#fff') + '">' + esc(m.username) + '</b>' + mtime
          + '<button type="button" class="mon-reply-btn" title="پاسخ به این پیام" aria-label="پاسخ به این پیام">↩ پاسخ</button></div><span class="text">' + renderContent(m.content) + '</span></li>';
      }).join('');
    }
    Array.prototype.forEach.call(chatEl.querySelectorAll('.who'), function (el) {
      el.style.color = el.getAttribute('data-color') || '#fff';
    });
    // The dock always sits on the latest message — it is a live view,
    // not a scrollback the streamer reads from the top.
    chatEl.scrollTop = chatEl.scrollHeight;
    // Drop the highlight a few seconds after a message stops being new,
    // even between polls (the class is re-applied at render time anyway).
    setTimeout(function () {
      Array.prototype.forEach.call(chatEl.querySelectorAll('.cmsg.fresh'), function (el) {
        el.classList.remove('fresh');
      });
    }, FRESH_MS);
  }

  var tickBusy = false;
  var tickFailures = 0;
  var tickRetryAt = 0;
  function tick(force) {
    if (tickBusy || (!force && Date.now() < tickRetryAt)) return;
    tickBusy = true;
    fetch('/api/monitor/data?token=' + encodeURIComponent(token), {
      cache: 'no-store', signal: AbortSignal.timeout(8000),
    })
      .then(function (r) { if (!r.ok) throw new Error('monitor_' + r.status); return r.json(); })
      .then(function (d) { tickFailures = 0; tickRetryAt = 0; if (d) render(d); })
      .catch(function () {
        tickRetryAt = Date.now() + Math.min(15000, 1000 * 2 ** tickFailures++) * (0.7 + Math.random() * 0.6);
      })
      .finally(function () { tickBusy = false; });
  }

  // Chat send: a tiny composer, collapsed until the streamer needs it.
  // Sends as the channel (the streamer) through the same private token —
  // the link is the key, so it must stay private.
  var toggle = document.getElementById('monSendToggle');
  var row = document.getElementById('monSendRow');
  var input = document.getElementById('monSendInput');
  var sendBtn = document.getElementById('monSendBtn');
  var sendErr = document.getElementById('monSendErr');
  var sending = false;
  var replyTo = null; // { id, username, text } — dock reply target
  var replyBar = document.getElementById('monReplyBar');
  var replyText = document.getElementById('monReplyText');
  function openComposer() {
    row.hidden = false;
    toggle.setAttribute('aria-expanded', 'true');
    input.focus();
  }
  function setReply(target) {
    replyTo = target;
    if (replyBar) replyBar.hidden = !target;
    if (target && replyText) {
      replyText.textContent = 'در پاسخ به ' + target.username + ': ' + target.text;
    }
    if (target) openComposer();
  }
  var replyCancel = document.getElementById('monReplyCancel');
  if (replyCancel) replyCancel.addEventListener('click', function () { setReply(null); input.focus(); });
  // Reply buttons are re-rendered every poll — delegate from the list.
  chatEl.addEventListener('click', function (e) {
    var btn = e.target.closest ? e.target.closest('.mon-reply-btn') : null;
    if (!btn) return;
    var li = btn.closest('.cmsg');
    if (!li || !li.getAttribute('data-mid')) return;
    setReply({
      id: li.getAttribute('data-mid'),
      username: li.getAttribute('data-user') || '',
      text: li.getAttribute('data-text') || '',
    });
  });
  toggle.addEventListener('click', function () {
    var open = row.hidden;
    row.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
    if (open) input.focus();
  });

  // Emote picker: channel + global Kick emotes (server payload, cached),
  // inserted as [emote:id:name] tokens exactly like the cockpit.
  var emoteBtn = document.getElementById('monEmoteBtn');
  var emotePop = document.getElementById('monEmotePop');
  var emoteGrid = document.getElementById('monEmoteGrid');
  var emoteSearch = document.getElementById('monEmoteSearch');
  var emoteNone = document.getElementById('monEmoteNone');
  function renderEmoteGrid() {
    if (!emoteGrid) return;
    var q = (emoteSearch && emoteSearch.value || '').trim().toLowerCase();
    var url = (window.PB && window.PB.emoteUrl) || null;
    var list = (emotes || []).filter(function (em) {
      return !q || String(em.name || '').toLowerCase().indexOf(q) !== -1;
    }).slice(0, 240);
    emoteGrid.innerHTML = list.map(function (em) {
      return '<button type="button" class="mon-emote-pick" data-id="' + esc(em.id) + '" data-name="' + esc(em.name) + '" title="' + esc(em.name) + '">'
        + (url ? '<img src="' + esc(url(em.id)) + '" alt="' + esc(em.name) + '" loading="lazy">' : esc(em.name))
        + '</button>';
    }).join('');
    if (emoteNone) emoteNone.hidden = list.length > 0;
  }
  if (emoteBtn && emotePop) {
    emoteBtn.addEventListener('click', function () {
      var open = emotePop.hidden;
      emotePop.hidden = !open;
      emoteBtn.setAttribute('aria-expanded', String(open));
      if (open) { renderEmoteGrid(); if (emoteSearch) emoteSearch.focus(); }
    });
    if (emoteSearch) emoteSearch.addEventListener('input', renderEmoteGrid);
    if (emoteGrid) emoteGrid.addEventListener('click', function (e) {
      var btn = e.target.closest ? e.target.closest('.mon-emote-pick') : null;
      if (!btn) return;
      var token = '[emote:' + btn.getAttribute('data-id') + ':' + btn.getAttribute('data-name') + '] ';
      var start = input.selectionStart == null ? input.value.length : input.selectionStart;
      var end = input.selectionEnd == null ? start : input.selectionEnd;
      input.value = (input.value.slice(0, start) + token + input.value.slice(end)).slice(0, 500);
      input.focus();
      var pos = Math.min(500, start + token.length);
      try { input.setSelectionRange(pos, pos); } catch (err) { /* older engines */ }
    });
  }
  function send() {
    var text = input.value.trim();
    if (!text || sending) return;
    sending = true;
    sendBtn.disabled = true;
    sendErr.hidden = true;
    fetch('/api/monitor/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: token, text: text, reply_to_message_id: replyTo ? replyTo.id : undefined }),
      cache: 'no-store',
    })
      .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, d: d }; }); })
      .then(function (res) {
        if (!res.ok) throw new Error((res.d && res.d.message) || 'ارسال ناموفق بود');
        input.value = '';
        setReply(null);
        if (emotePop) { emotePop.hidden = true; if (emoteBtn) emoteBtn.setAttribute('aria-expanded', 'false'); }
        tick();
      })
      .catch(function (e) {
        sendErr.textContent = e.message;
        sendErr.hidden = false;
      })
      .finally(function () {
        sending = false;
        sendBtn.disabled = false;
      });
  }
  sendBtn.addEventListener('click', send);
  input.addEventListener('keydown', function (e) { if (e.key === 'Enter') send(); });

  // Header controls: manual refresh, title edit, category picker — all
  // behind the same private token, through the cockpit's own server path.
  var monErr = document.getElementById('monErr');
  function showErr(msg) {
    if (!monErr) return;
    monErr.textContent = msg || '';
    monErr.hidden = !msg;
  }
  function postJson(path, payload) {
    return fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(Object.assign({ token: token }, payload)),
      cache: 'no-store',
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (d) {
        if (!r.ok) throw new Error(d.message || 'درخواست ناموفق بود');
        return d;
      });
    });
  }

  var refreshBtn = document.getElementById('monRefresh');
  if (refreshBtn) refreshBtn.addEventListener('click', function () {
    refreshBtn.classList.add('spin');
    tick();
    setTimeout(function () { refreshBtn.classList.remove('spin'); }, 700);
  });

  var titleRow = document.getElementById('monTitleRow');
  var titleInput = document.getElementById('monTitleInput');
  var titleSave = document.getElementById('monTitleSave');
  document.getElementById('monTitleEdit').addEventListener('click', function () {
    titleInput.value = document.getElementById('monTitle').textContent === '—' ? '' : document.getElementById('monTitle').textContent;
    titleRow.hidden = false;
    titleInput.focus();
    titleInput.select();
  });
  document.getElementById('monTitleCancel').addEventListener('click', function () { titleRow.hidden = true; showErr(''); });
  function saveTitle() {
    var title = titleInput.value.trim().slice(0, 140);
    if (!title) { showErr('عنوان خالی است'); return; }
    titleSave.disabled = true;
    showErr('');
    postJson('/api/monitor/title', { title: title })
      .then(function () { titleRow.hidden = true; tick(); })
      .catch(function (e) { showErr(e.message); })
      .finally(function () { titleSave.disabled = false; });
  }
  titleSave.addEventListener('click', saveTitle);
  titleInput.addEventListener('keydown', function (e) { if (e.key === 'Enter') saveTitle(); });

  var catPicker = document.getElementById('monCatPicker');
  var catSearch = document.getElementById('monCatSearch');
  var catResults = document.getElementById('monCatResults');
  var catConfirm = document.getElementById('monCatConfirm');
  var catSelected = document.getElementById('monCatSelected');
  var catSave = document.getElementById('monCatSave');
  var pickedCategory = null;
  var catSearchTimer = 0;
  document.getElementById('monCatEdit').addEventListener('click', function () {
    catPicker.hidden = !catPicker.hidden;
    if (!catPicker.hidden) catSearch.focus();
  });
  document.getElementById('monCatCancel').addEventListener('click', function () {
    catPicker.hidden = true;
    catConfirm.hidden = true;
    pickedCategory = null;
    showErr('');
  });
  catSearch.addEventListener('input', function () {
    clearTimeout(catSearchTimer);
    var q = catSearch.value.trim();
    if (q.length < 3) { catResults.innerHTML = ''; return; }
    catSearchTimer = setTimeout(function () {
      fetch('/api/monitor/categories?token=' + encodeURIComponent(token) + '&q=' + encodeURIComponent(q), { cache: 'no-store' })
        .then(function (r) { return r.ok ? r.json() : { items: [] }; })
        .then(function (d) {
          catResults.innerHTML = (d.items || []).map(function (c) {
            return '<li><button type="button" class="mon-cat-item" data-id="' + esc(c.id) + '" data-name="' + esc(c.name) + '">' + esc(c.name) + '</button></li>';
          }).join('') || '<li class="muted mon-cat-none">کتگوری‌ای پیدا نشد</li>';
          Array.prototype.forEach.call(catResults.querySelectorAll('.mon-cat-item'), function (btn) {
            btn.addEventListener('click', function () {
              pickedCategory = { id: Number(btn.getAttribute('data-id')), name: btn.getAttribute('data-name') };
              catSelected.textContent = 'کتگوری تازه: ' + pickedCategory.name;
              catConfirm.hidden = false;
            });
          });
        })
        .catch(function () { catResults.innerHTML = '<li class="muted mon-cat-none">جستجو ناموفق بود</li>'; });
    }, 350);
  });
  catSave.addEventListener('click', function () {
    if (!pickedCategory) return;
    catSave.disabled = true;
    showErr('');
    postJson('/api/monitor/category', { category_id: pickedCategory.id, name: pickedCategory.name })
      .then(function () {
        catPicker.hidden = true;
        catConfirm.hidden = true;
        pickedCategory = null;
        tick();
      })
      .catch(function (e) { showErr(e.message); })
      .finally(function () { catSave.disabled = false; });
  });

  tick(true);
  setInterval(tick, 5000);
  addEventListener('online', function () { tickFailures = 0; tick(true); });
})();
