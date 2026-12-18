// ویجت چت پشتیبانی زنده PatoghBot — دکمه شناور + پنجره چت pop-up.
// خودش را inject می‌کند؛ فقط به یک تگ <script src="/js/support-chat.js">
// در صفحه نیاز دارد. استایل‌ها با CSSOM (el.style) داده می‌شوند چون
// CSP سایت استایل inline را نمی‌پذیرد. موبایل‌محور، راست‌به‌چپ، هماهنگ با
// ظاهر سایت (پس‌زمینه تیره، لهجه سبز لایم).
(function () {
  'use strict';
  if (document.getElementById('pb-support-root')) return;

  // Site design tokens (public/css/app.css :root) — referenced, not copied,
  // so the widget always matches the whole site UI.
  var ACCENT = 'var(--g)';
  var ACCENT_GRADIENT = 'linear-gradient(180deg,#C4F857 0%,#B5F23D 55%,#9AD824 100%)';
  var INK = 'var(--g-ink)';
  var BG = 'var(--bg)';
  var SURFACE = 'var(--glass-elevated)';
  var BORDER = 'var(--glass-border)';
  var TEXT = 'var(--text)';
  var MUTED = 'var(--muted)';
  var FONT = 'inherit';

  function st(el, styles) {
    for (var k in styles) el.style[k] = styles[k];
    return el;
  }
  function el(tag, text) {
    var n = document.createElement(tag);
    if (text !== undefined && text !== null) n.textContent = text;
    return n;
  }
  function esc(s) { return String(s == null ? '' : s); }

  // حلقه فوکوس نمایان — CSSOM نمی‌تواند :focus را انتخاب کند، پس با
  // شنونده‌های focus/blur استایل را می‌گذاریم و برمی‌داریم.
  function focusRing(node, blurOutline) {
    node.addEventListener('focus', function () {
      node.style.outline = '2px solid ' + ACCENT;
      node.style.outlineOffset = '2px';
    });
    node.addEventListener('blur', function () {
      node.style.outline = blurOutline || '';
      node.style.outlineOffset = '';
    });
  }

  var root = el('div');
  root.id = 'pb-support-root';
  st(root, { position: 'fixed', zIndex: '70', insetInlineEnd: 'calc(16px + env(safe-area-inset-left))', bottom: 'calc(16px + env(safe-area-inset-bottom))', direction: 'rtl', fontFamily: 'inherit' });

  // دکمه شناور
  var fab = el('button');
  fab.type = 'button';
  fab.setAttribute('aria-label', 'چت پشتیبانی');
  fab.setAttribute('aria-expanded', 'false');
  st(fab, {
    display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer',
    background: ACCENT_GRADIENT, color: INK, fontFamily: FONT, fontWeight: '900', fontSize: 'var(--fs-4)',
    minHeight: '44px', padding: '10px 18px', borderRadius: '999px',
    border: '1px solid rgba(255,255,255,.28)',
    boxShadow: 'inset 0 1px 0 rgba(255,255,255,.55), var(--shadow-green)',
  });
  // آیکون چت SVG (سایت همه‌جا SVG استفاده می‌کند، نه ایموجی)
  var fabIcon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  fabIcon.setAttribute('viewBox', '0 0 24 24');
  fabIcon.setAttribute('width', '18');
  fabIcon.setAttribute('height', '18');
  fabIcon.setAttribute('fill', 'none');
  fabIcon.setAttribute('stroke', 'currentColor');
  fabIcon.setAttribute('stroke-width', '2');
  fabIcon.setAttribute('stroke-linecap', 'round');
  fabIcon.setAttribute('stroke-linejoin', 'round');
  fabIcon.setAttribute('aria-hidden', 'true');
  st(fabIcon, { flexShrink: '0', display: 'block' });
  var fabIconPath = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  fabIconPath.setAttribute('d', 'M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z');
  fabIcon.appendChild(fabIconPath);
  var fabLabel = el('span', 'پشتیبانی');
  fab.appendChild(fabIcon);
  fab.appendChild(fabLabel);

  // پنجره چت
  var panel = el('div');
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', 'چت پشتیبانی پاتوق‌بات');
  st(panel, {
    display: 'none', position: 'absolute', bottom: '56px', insetInlineEnd: '0',
    width: 'min(360px, calc(100vw - 32px))', maxHeight: 'min(520px, calc(100dvh - 100px))',
    flexDirection: 'column', overflow: 'hidden', borderRadius: 'var(--r-lg)',
    background: 'linear-gradient(155deg,rgba(255,255,255,.055),rgba(255,255,255,.015)), var(--glass-elevated)',
    color: TEXT, border: '1px solid ' + BORDER,
    boxShadow: 'var(--shadow-float), var(--glass-specular)',
    backdropFilter: 'blur(26px) saturate(175%)',
    WebkitBackdropFilter: 'blur(26px) saturate(175%)',
  });

  var head = el('div');
  st(head, { display: 'flex', alignItems: 'center', gap: '10px', padding: '12px 14px', background: SURFACE, borderBottom: '1px solid ' + BORDER });
  var dot = el('span');
  st(dot, { width: '10px', height: '10px', borderRadius: '50%', background: ACCENT, flexShrink: '0' });
  var titleBox = el('div');
  st(titleBox, { flex: '1', minWidth: '0' });
  var title = el('strong', 'پشتیبانی پاتوق‌بات');
  st(title, { display: 'block', fontSize: 'var(--fs-4)', fontWeight: '900' });
  var sub = el('small', 'دستیار هوشمند — معمولاً فوری جواب می‌دهد');
  st(sub, { color: MUTED, fontSize: 'var(--fs-2)' });
  titleBox.appendChild(title); titleBox.appendChild(sub);
  var closeBtn = el('button', '✕');
  closeBtn.type = 'button';
  closeBtn.setAttribute('aria-label', 'بستن چت');
  st(closeBtn, { background: 'rgba(255,255,255,.06)', border: '1px solid ' + BORDER, borderRadius: 'var(--r-sm)', color: TEXT, fontFamily: FONT, fontSize: '14px', cursor: 'pointer', padding: '0', width: '32px', height: '32px', minWidth: '32px', minHeight: '32px', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: '0' });
  head.appendChild(dot); head.appendChild(titleBox); head.appendChild(closeBtn);

  var log = el('div');
  log.setAttribute('aria-live', 'polite');
  st(log, { flex: '1', overflowY: 'auto', overscrollBehavior: 'contain', scrollbarWidth: 'thin', padding: '12px', display: 'flex', flexDirection: 'column', gap: '8px', minHeight: '180px' });

  var form = el('form');
  st(form, { display: 'flex', gap: '8px', padding: '10px', borderTop: '1px solid var(--line)', background: 'rgba(255,255,255,.03)' });
  var input = el('input');
  input.type = 'text';
  input.placeholder = 'سوالت را بنویس…';
  input.maxLength = 500;
  input.setAttribute('aria-label', 'متن سوال');
  st(input, {
    flex: '1', minWidth: '0', minHeight: '44px', border: '1px solid ' + BORDER, borderRadius: '999px',
    background: 'rgba(6,10,8,.68)', color: TEXT, fontFamily: FONT, padding: '10px 14px', fontSize: '16px', outline: 'none',
    boxShadow: 'inset 0 1px 2px rgba(0,0,0,.32)',
  });
  var send = el('button', 'ارسال');
  send.type = 'submit';
  st(send, { cursor: 'pointer', background: ACCENT_GRADIENT, color: INK, fontFamily: FONT, fontWeight: '900', fontSize: 'var(--fs-3)', minHeight: '44px', padding: '10px 16px', borderRadius: '999px', border: '1px solid rgba(255,255,255,.28)', boxShadow: 'inset 0 1px 0 rgba(255,255,255,.55), var(--shadow-green)' });
  form.appendChild(input); form.appendChild(send);

  panel.appendChild(head); panel.appendChild(log); panel.appendChild(form);
  root.appendChild(panel); root.appendChild(fab);
  document.body.appendChild(root);

  focusRing(fab);
  focusRing(closeBtn);
  focusRing(input, 'none');
  focusRing(send);

  function bubble(text, mine) {
    var b = el('div', esc(text));
    st(b, {
      maxWidth: '85%', padding: '9px 12px', borderRadius: '14px', fontSize: 'var(--fs-3)',
      lineHeight: '1.7', whiteSpace: 'pre-wrap', wordBreak: 'break-word', overflowWrap: 'anywhere', minWidth: '0',
      alignSelf: mine ? 'flex-start' : 'flex-end',
      background: mine ? ACCENT_GRADIENT : 'rgba(255,255,255,.045)', color: mine ? INK : TEXT,
      border: mine ? 'none' : '1px solid ' + BORDER,
    });
    log.appendChild(b);
    log.scrollTop = log.scrollHeight;
    return b;
  }

  // نشانگر «در حال نوشتن» با سه نقطه متحرک — انیمیشن با setInterval است
  // چون CSP استایل inline (و keyframes) را نمی‌پذیرد.
  function typingBubble() {
    var b = el('div');
    st(b, {
      maxWidth: '85%', padding: '9px 12px', borderRadius: '14px', fontSize: 'var(--fs-3)',
      lineHeight: '1.7', alignSelf: 'flex-end', display: 'flex', gap: '5px', alignItems: 'center',
      background: 'rgba(255,255,255,.045)', color: TEXT, border: '1px solid ' + BORDER,
    });
    var dots = [];
    for (var i = 0; i < 3; i++) {
      var d = el('span');
      st(d, { width: '7px', height: '7px', borderRadius: '50%', background: MUTED, opacity: '0.3', display: 'inline-block' });
      b.appendChild(d);
      dots.push(d);
    }
    var step = 0;
    var timer = setInterval(function () {
      for (var j = 0; j < dots.length; j++) dots[j].style.opacity = j === step ? '1' : '0.3';
      step = (step + 1) % dots.length;
    }, 350);
    b._typingTimer = timer;
    log.appendChild(b);
    log.scrollTop = log.scrollHeight;
    return b;
  }
  function removeTyping(b) {
    if (!b) return;
    if (b._typingTimer) clearInterval(b._typingTimer);
    b.remove();
  }

  var greeted = false;
  function toggle(open) {
    var show = open === undefined ? panel.style.display === 'none' : open;
    panel.style.display = show ? 'flex' : 'none';
    fab.setAttribute('aria-expanded', String(show));
    fabLabel.textContent = show ? '✕ بستن' : 'پشتیبانی';
    fabIcon.style.display = show ? 'none' : 'block';
    if (show) {
      if (!greeted) {
        greeted = true;
        bubble('درود! 👋 من پشتیبان هوشمند پاتوق‌باتم. درباره اتصال سرویس پخش، دونوفا، تلگرام، دستورها یا پلن‌ها سوال داری؟', false);
      }
      input.focus();
    }
  }

  fab.addEventListener('click', function () { toggle(); });
  closeBtn.addEventListener('click', function () { toggle(false); });
  document.addEventListener('keydown', function (ev) {
    if (ev.key === 'Escape' && panel.style.display !== 'none') toggle(false);
  });

  var busy = false;
  function setBusy(b) {
    busy = b;
    send.disabled = b;
    send.style.opacity = b ? '0.55' : '';
    send.style.cursor = b ? 'not-allowed' : '';
  }
  form.addEventListener('submit', function (ev) {
    ev.preventDefault();
    var q = input.value.trim();
    if (!q || busy) return;
    setBusy(true);
    bubble(q, true);
    input.value = '';
    var typing = typingBubble();
    fetch('/api/support/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question: q }),
    })
      .then(function (r) { return r.json().then(function (j) { return { status: r.status, json: j }; }); })
      .then(function (res) {
        // Human-feeling pause: keep the typing indicator briefly, scaled
        // with reply length, instead of answering instantly like a bot.
        var replyText = (res.json && res.json.reply) || '';
        var delay = Math.min(2600, 900 + replyText.length * 12);
        return new Promise(function (resolve) { setTimeout(function () { resolve(res); }, delay); });
      })
      .then(function (res) {
        removeTyping(typing);
        if (res.status === 429) {
          bubble('پیام‌ها زیاد شد؛ کمی صبر کن و دوباره تلاش کن.', false);
        } else if (res.json && res.json.reply) {
          bubble(res.json.reply, false);
        } else {
          bubble('مشکلی پیش آمد؛ لطفاً دوباره تلاش کن.', false);
        }
      })
      .catch(function () {
        removeTyping(typing);
        bubble('ارتباط برقرار نشد؛ اینترنت را بررسی کن و دوباره تلاش کن.', false);
      })
      .finally(function () {
        setBusy(false);
        input.focus();
      });
  });
})();
