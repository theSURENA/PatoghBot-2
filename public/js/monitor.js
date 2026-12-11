// Round-4 §13 — private OBS monitor dock (read-only data + chat send,
// both behind the per-channel token). Polls /api/monitor/data every 5s.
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
  function ago(ts) {
    return (window.PB && window.PB.ago) ? window.PB.ago(ts) : '';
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
    var hasGoal = goal.target > 0;
    var pct = hasGoal ? Math.min(100, Math.round((goal.current || 0) / goal.target * 100)) : 0;
    var remain = hasGoal ? Math.max(0, goal.target - (goal.current || 0)) : 0;
    document.getElementById('monGoal').hidden = !hasGoal;
    document.getElementById('monGoalFill').style.width = pct + '%';
    document.getElementById('monGoalText').textContent = hasGoal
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
    document.getElementById('monDonationAgo').textContent = last && last.created_at ? ago(last.created_at) : '';
    var donationKey = last ? (last.donor + '|' + last.amount + '|' + last.created_at) : null;
    if (donationKey && donationKey !== lastDonationKey) {
      // A new donation just landed — light the card up so it is obvious.
      lastDonationKey = donationKey;
      donationCard.classList.add('fresh');
      donationNew.hidden = false;
      setTimeout(function () {
        donationCard.classList.remove('fresh');
        donationNew.hidden = true;
      }, DONATION_FRESH_MS);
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
        return '<li class="cmsg' + fresh + '">' + reply + '<span class="who" data-color="' + esc(m.color || '#fff') + '">' + esc(m.username) + '</span><span class="text">' + renderContent(m.content) + '</span></li>';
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

  function tick() {
    fetch('/api/monitor/data?token=' + encodeURIComponent(token), { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) { if (d) render(d); })
      .catch(function () { /* keep last frame; next poll retries */ });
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
  toggle.addEventListener('click', function () {
    var open = row.hidden;
    row.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
    if (open) input.focus();
  });
  function send() {
    var text = input.value.trim();
    if (!text || sending) return;
    sending = true;
    sendBtn.disabled = true;
    sendErr.hidden = true;
    fetch('/api/monitor/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: token, text: text }),
      cache: 'no-store',
    })
      .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, d: d }; }); })
      .then(function (res) {
        if (!res.ok) throw new Error((res.d && res.d.message) || 'ارسال ناموفق بود');
        input.value = '';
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

  tick();
  setInterval(tick, 5000);
})();
