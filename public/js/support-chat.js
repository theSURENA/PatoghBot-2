// ویجت چت پشتیبانی زنده PatoghBot — دکمه شناور + پنجره چت pop-up.
// خودش را inject می‌کند؛ فقط به یک تگ <script src="/js/support-chat.js">
// در صفحه نیاز دارد. استایل‌ها با CSSOM (el.style) داده می‌شوند چون
// CSP سایت استایل inline را نمی‌پذیرد. موبایل‌محور، راست‌به‌چپ، هماهنگ با
// ظاهر سایت (پس‌زمینه تیره، لهجه سبز لایم).
(function () {
  'use strict';
  if (document.getElementById('pb-support-root')) return;

  var ACCENT = '#B5F23D';
  var BG = '#0B0D10';
  var SURFACE = '#14181d';
  var BORDER = 'rgba(255,255,255,.12)';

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
  st(root, { position: 'fixed', zIndex: '9999', insetInlineEnd: '16px', bottom: '16px', direction: 'rtl', fontFamily: 'inherit' });

  // دکمه شناور
  var fab = el('button');
  fab.type = 'button';
  fab.setAttribute('aria-label', 'چت پشتیبانی');
  fab.setAttribute('aria-expanded', 'false');
  st(fab, {
    display: 'flex', alignItems: 'center', gap: '8px', border: 'none', cursor: 'pointer',
    background: ACCENT, color: '#0B0D10', fontWeight: '700', fontSize: '15px',
    padding: '12px 18px', borderRadius: '999px',
    boxShadow: '0 8px 24px rgba(0,0,0,.45)',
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
    display: 'none', position: 'absolute', bottom: '64px', insetInlineEnd: '0',
    width: 'min(360px, calc(100vw - 32px))', maxHeight: 'min(520px, calc(100dvh - 100px))',
    flexDirection: 'column', overflow: 'hidden', borderRadius: '16px',
    background: BG, color: '#f2f2f2', border: '1px solid ' + BORDER,
    boxShadow: '0 16px 48px rgba(0,0,0,.55)',
  });

  var head = el('div');
  st(head, { display: 'flex', alignItems: 'center', gap: '10px', padding: '12px 14px', background: SURFACE, borderBottom: '1px solid ' + BORDER });
  var dot = el('span');
  st(dot, { width: '10px', height: '10px', borderRadius: '50%', background: ACCENT, flexShrink: '0' });
  var titleBox = el('div');
  st(titleBox, { flex: '1', minWidth: '0' });
  var title = el('strong', 'پشتیبانی پاتوق‌بات');
  st(title, { display: 'block', fontSize: '15px' });
  var sub = el('small', 'دستیار هوشمند — معمولاً فوری جواب می‌دهد');
  st(sub, { color: '#9aa3ad', fontSize: '12px' });
  titleBox.appendChild(title); titleBox.appendChild(sub);
  var closeBtn = el('button', '✕');
  closeBtn.type = 'button';
  closeBtn.setAttribute('aria-label', 'بستن چت');
  st(closeBtn, { background: 'transparent', border: 'none', color: '#f2f2f2', fontSize: '16px', cursor: 'pointer', padding: '0', width: '32px', height: '32px', minWidth: '32px', minHeight: '32px', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: '0' });
  head.appendChild(dot); head.appendChild(titleBox); head.appendChild(closeBtn);

  var log = el('div');
  log.setAttribute('aria-live', 'polite');
  st(log, { flex: '1', overflowY: 'auto', padding: '12px', display: 'flex', flexDirection: 'column', gap: '8px', minHeight: '180px' });

  var form = el('form');
  st(form, { display: 'flex', gap: '8px', padding: '10px', borderTop: '1px solid ' + BORDER, background: SURFACE });
  var input = el('input');
  input.type = 'text';
  input.placeholder = 'سوالت را بنویس…';
  input.maxLength = 500;
  input.setAttribute('aria-label', 'متن سوال');
  st(input, {
    flex: '1', minWidth: '0', border: '1px solid ' + BORDER, borderRadius: '999px',
    background: BG, color: '#f2f2f2', padding: '10px 14px', fontSize: '14px', outline: 'none',
  });
  var send = el('button', 'ارسال');
  send.type = 'submit';
  st(send, { border: 'none', cursor: 'pointer', background: ACCENT, color: '#0B0D10', fontWeight: '700', fontSize: '14px', padding: '10px 16px', borderRadius: '999px' });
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
      maxWidth: '85%', padding: '9px 12px', borderRadius: '14px', fontSize: '14px',
      lineHeight: '1.7', whiteSpace: 'pre-wrap', wordBreak: 'break-word',
      alignSelf: mine ? 'flex-start' : 'flex-end',
      background: mine ? ACCENT : SURFACE, color: mine ? '#0B0D10' : '#f2f2f2',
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
      maxWidth: '85%', padding: '9px 12px', borderRadius: '14px', fontSize: '14px',
      lineHeight: '1.7', alignSelf: 'flex-end', display: 'flex', gap: '5px', alignItems: 'center',
      background: SURFACE, color: '#f2f2f2', border: '1px solid ' + BORDER,
    });
    var dots = [];
    for (var i = 0; i < 3; i++) {
      var d = el('span');
      st(d, { width: '7px', height: '7px', borderRadius: '50%', background: '#9aa3ad', opacity: '0.3', display: 'inline-block' });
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
        bubble('درود! 👋 من پشتیبان هوشمند پاتوق‌باتم. درباره اتصال Kick، دونوفا، تلگرام، دستورها یا پلن‌ها سوال داری؟', false);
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
