// Round-4 §13 — private OBS monitor dock (read-only, token only).
// Polls /api/monitor/data every 5s. Shows nothing without a valid token.
(function () {
  'use strict';
  var token = new URLSearchParams(location.search).get('token') || '';
  var empty = document.getElementById('monitorEmpty');
  var body = document.getElementById('monitorBody');
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return; // empty state stays visible

  var chatEl = document.getElementById('monChat');
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function fa(n) { return Number(n || 0).toLocaleString('fa-IR'); }

  function render(d) {
    empty.hidden = true;
    body.hidden = false;
    document.getElementById('monChannel').textContent = d.channel.username || d.channel.slug || '—';
    var live = document.getElementById('monLive');
    live.textContent = d.live ? '● زنده' : 'آفلاین';
    document.getElementById('monViewers').textContent = d.live ? fa(d.viewers) + ' بیننده' : '';
    document.getElementById('monTitle').textContent = d.title || '—';
    document.getElementById('monCategory').textContent = d.category_name ? 'کتگوری: ' + d.category_name : '';
    var goal = d.goal || {};
    var pct = goal.target > 0 ? Math.min(100, Math.round((goal.current || 0) / goal.target * 100)) : 0;
    document.getElementById('monGoal').hidden = !(goal.target > 0);
    document.getElementById('monGoalFill').style.width = pct + '%';
    document.getElementById('monGoalText').textContent = goal.target > 0
      ? (goal.title ? goal.title + ' — ' : '') + fa(goal.current || 0) + ' از ' + fa(goal.target) + ' تومان (' + fa(pct) + '٪)'
      : 'هدفی ثبت نشده است';
    var last = d.last_donation;
    document.getElementById('monDonation').textContent = last
      ? 'آخرین دونیت: ' + last.donor + ' — ' + fa(last.amount) + ' تومان' + (last.message ? ' — ' + last.message : '')
      : 'هنوز دونیتی ثبت نشده است';
    chatEl.innerHTML = (d.chat || []).map(function (m) {
      // Cockpit .cmsg shape: bold name (per-user color) over the text.
      // The color goes in data-color and is applied via the CSSOM below:
      // CSP style-src 'self' drops inline style="" attributes, so an
      // inline style here would silently render as the default text color.
      return '<li class="cmsg"><span class="who" data-color="' + esc(m.color || '#fff') + '">' + esc(m.username) + '</span><span class="text">' + esc(m.content) + '</span></li>';
    }).join('');
    Array.prototype.forEach.call(chatEl.querySelectorAll('.who'), function (el) {
      el.style.color = el.getAttribute('data-color') || '#fff';
    });
  }

  function tick() {
    fetch('/api/monitor/data?token=' + encodeURIComponent(token), { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) { if (d) render(d); })
      .catch(function () { /* keep last frame; next poll retries */ });
  }
  tick();
  setInterval(tick, 5000);
})();
