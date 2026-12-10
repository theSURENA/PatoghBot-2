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

  var root = el('div');
  root.id = 'pb-support-root';
  st(root, { position: 'fixed', zIndex: '9999', insetInlineEnd: '16px', bottom: '16px', direction: 'rtl', fontFamily: 'inherit' });

  // دکمه شناور
  var fab = el('button', '💬 پشتیبانی');
  fab.type = 'button';
  fab.setAttribute('aria-label', 'چت پشتیبانی');
  fab.setAttribute('aria-expanded', 'false');
  st(fab, {
    display: 'flex', alignItems: 'center', gap: '8px', border: 'none', cursor: 'pointer',
    background: ACCENT, color: '#0B0D10', fontWeight: '700', fontSize: '15px',
    padding: '12px 18px', borderRadius: '999px',
    boxShadow: '0 8px 24px rgba(0,0,0,.45)',
  });

  // پنجره چت
  var panel = el('div');
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', 'چت پشتیبانی پاتوق‌بات');
  st(panel, {
    display: 'none', position: 'absolute', bottom: '64px', insetInlineEnd: '0',
    width: 'min(360px, calc(100vw - 32px))', maxHeight: 'min(520px, calc(100vh - 100px))',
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
  st(closeBtn, { background: 'transparent', border: 'none', color: '#f2f2f2', fontSize: '16px', cursor: 'pointer', padding: '4px 8px' });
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

  var greeted = false;
  function toggle(open) {
    var show = open === undefined ? panel.style.display === 'none' : open;
    panel.style.display = show ? 'flex' : 'none';
    fab.setAttribute('aria-expanded', String(show));
    fab.textContent = show ? '✕ بستن' : '💬 پشتیبانی';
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

  var busy = false;
  form.addEventListener('submit', function (ev) {
    ev.preventDefault();
    var q = input.value.trim();
    if (!q || busy) return;
    busy = true;
    send.disabled = true;
    bubble(q, true);
    input.value = '';
    var typing = bubble('در حال نوشتن…', false);
    fetch('/api/support/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question: q }),
    })
      .then(function (r) { return r.json().then(function (j) { return { status: r.status, json: j }; }); })
      .then(function (res) {
        typing.remove();
        if (res.status === 429) {
          bubble('پیام‌ها زیاد شد؛ کمی صبر کن و دوباره تلاش کن.', false);
        } else if (res.json && res.json.reply) {
          bubble(res.json.reply, false);
        } else {
          bubble('مشکلی پیش آمد؛ لطفاً دوباره تلاش کن.', false);
        }
      })
      .catch(function () {
        typing.remove();
        bubble('ارتباط برقرار نشد؛ اینترنت را بررسی کن و دوباره تلاش کن.', false);
      })
      .finally(function () {
        busy = false;
        send.disabled = false;
        input.focus();
      });
  });
})();
