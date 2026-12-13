// زنگ اعلان داشبورد PatoghBot — آیکون زنگ + نشانه خوانده‌نشده + پنل اعلان.
// خودش را کنار اسم استریمر (h1#chName در .dash-identity) inject می‌کند؛
// به public/js/dashboard.js هیچ خطی اضافه نمی‌شود — فقط تگ
// <script src="/js/notifications.js"> در dashboard.html لازم است.
// استایل‌ها با CSSOM داده می‌شوند چون CSP سایت استایل inline را نمی‌پذیرد.
(function () {
  'use strict';
  var ACCENT = '#B5F23D';
  var BG = '#0B0D10';
  var SURFACE = '#14181d';
  var BORDER = 'rgba(255,255,255,.12)';
  // نوع اعلان: رنگ و برچسب فارسی هر نوع (هماهنگ با توکن‌های سایت: --amber/--blue).
  var KIND_META = {
    info: { color: '#B5F23D', bg: 'rgba(181,242,61,.12)', border: 'rgba(181,242,61,.35)', label: 'اطلاع‌رسانی' },
    warning: { color: '#FBBF24', bg: 'rgba(251,191,36,.12)', border: 'rgba(251,191,36,.35)', label: 'هشدار' },
    update: { color: '#60A5FA', bg: 'rgba(96,165,250,.12)', border: 'rgba(96,165,250,.35)', label: 'به‌روزرسانی' },
  };

  function st(el, styles) {
    for (var k in styles) el.style[k] = styles[k];
    return el;
  }
  function el(tag, text) {
    var n = document.createElement(tag);
    if (text !== undefined && text !== null) n.textContent = text;
    return n;
  }

  if (new URLSearchParams(location.search).get('demo') === '1') return;
  var nameEl = document.getElementById('chName');
  if (!nameEl || document.getElementById('pb-notif-bell')) return;

  // ردیف نام + زنگ: h1 را در یک ردیف flex می‌گذاریم تا زنگ دقیقاً بغل اسم باشد.
  var row = el('div');
  st(row, { display: 'flex', alignItems: 'center', gap: '10px' });
  nameEl.parentNode.insertBefore(row, nameEl);
  row.appendChild(nameEl);
  st(nameEl, { flex: '1', minWidth: '0' });

  var wrap = el('div');
  st(wrap, { position: 'relative', flexShrink: '0' });

  var bell = el('button');
  bell.id = 'pb-notif-bell';
  bell.type = 'button';
  bell.setAttribute('aria-label', 'اعلان‌ها');
  bell.setAttribute('aria-expanded', 'false');
  st(bell, {
    position: 'relative', display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
    border: '1px solid ' + BORDER, background: 'rgba(255,255,255,.04)',
    color: '#f2f2f2', cursor: 'pointer', width: '40px', height: '40px', borderRadius: '50%',
  });
  var svgNS = 'http://www.w3.org/2000/svg';
  var bellSvg = document.createElementNS(svgNS, 'svg');
  bellSvg.setAttribute('viewBox', '0 0 24 24');
  bellSvg.setAttribute('width', '18');
  bellSvg.setAttribute('height', '18');
  bellSvg.setAttribute('fill', 'none');
  bellSvg.setAttribute('stroke', 'currentColor');
  bellSvg.setAttribute('stroke-width', '1.85');
  bellSvg.setAttribute('stroke-linecap', 'round');
  bellSvg.setAttribute('stroke-linejoin', 'round');
  bellSvg.setAttribute('aria-hidden', 'true');
  var bellPath = document.createElementNS(svgNS, 'path');
  bellPath.setAttribute('d', 'M12 3a6 6 0 0 1 6 6v4l2 3H4l2-3V9a6 6 0 0 1 6-6zM10 19a2 2 0 0 0 4 0');
  bellSvg.appendChild(bellPath);
  bell.appendChild(bellSvg);

  var badge = el('span', '');
  badge.id = 'pb-notif-badge';
  st(badge, {
    display: 'none', position: 'absolute', top: '-4px', insetInlineEnd: '-4px',
    minWidth: '18px', height: '18px', padding: '0 4px', borderRadius: '999px',
    background: '#e5484d', color: '#fff', fontSize: '11px', fontWeight: '700',
    lineHeight: '18px', textAlign: 'center',
  });
  bell.appendChild(badge);

  var panel = el('div');
  panel.id = 'pb-notif-panel';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', 'اعلان‌ها');
  // Batch 10 z-index fix: the panel used to live inside .dash-side, whose
  // overflow-y:auto + backdrop-filter creates a clipping stacking context —
  // the popup rendered behind/clipped by the main content. It is now
  // portaled to <body> and fixed-positioned from the bell's rect.
  st(panel, {
    display: 'none', position: 'fixed', top: '0', left: '0',
    width: 'min(340px, calc(100vw - 24px))', maxHeight: 'min(420px, 70vh)',
    overflowY: 'auto', borderRadius: '16px', background: 'rgba(14,18,22,.92)',
    backdropFilter: 'blur(26px) saturate(175%)', WebkitBackdropFilter: 'blur(26px) saturate(175%)',
    color: '#f2f2f2', border: '1px solid rgba(255,255,255,.16)',
    boxShadow: '0 20px 56px rgba(0,0,0,.62), inset 0 1px 0 rgba(255,255,255,.14)', zIndex: '2000',
  });

  var head = el('div');
  st(head, {
    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
    padding: '12px 14px', borderBottom: '1px solid ' + BORDER, position: 'sticky', top: '0',
    background: 'rgba(14,18,22,.96)', backdropFilter: 'blur(18px)', WebkitBackdropFilter: 'blur(18px)',
  });
  var headTitle = el('strong', 'اعلان‌ها');
  st(headTitle, { fontSize: '15px' });
  var readAll = el('button', 'خواندن همه');
  readAll.type = 'button';
  st(readAll, { background: 'transparent', border: 'none', color: ACCENT, fontSize: '13px', cursor: 'pointer', padding: '4px', fontFamily: 'inherit' });
  head.appendChild(headTitle); head.appendChild(readAll);

  var list = el('div');
  st(list, { display: 'flex', flexDirection: 'column' });
  panel.appendChild(head); panel.appendChild(list);
  wrap.appendChild(bell);
  document.body.appendChild(panel);
  row.appendChild(wrap);

  var items = [];
  var open = false;

  function setBadge(n) {
    badge.style.display = n > 0 ? 'block' : 'none';
    badge.textContent = n > 99 ? '99+' : String(n);
  }

  function render() {
    list.textContent = '';
    var unread = items.filter(function (i) { return !i.is_read; }).length;
    headTitle.textContent = unread > 0 ? 'اعلان‌ها (' + unread.toLocaleString('fa-IR') + ')' : 'اعلان‌ها';
    if (!items.length) {
      var empty = el('div', 'اعلان جدیدی نیست.');
      st(empty, { padding: '18px 14px', color: '#9aa3ad', fontSize: '14px', textAlign: 'center' });
      list.appendChild(empty);
      return;
    }
    items.forEach(function (it) {
      var item = el('button');
      item.type = 'button';
      st(item, {
        display: 'block', width: '100%', textAlign: 'right', background: it.is_read ? 'transparent' : 'rgba(181,242,61,.07)',
        border: 'none', borderBottom: '1px solid ' + BORDER, color: '#f2f2f2',
        padding: '12px 14px', cursor: 'pointer', fontFamily: 'inherit',
      });
      var kind = KIND_META[it.kind] || KIND_META.info;
      var kindRow = el('div');
      st(kindRow, { display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '4px' });
      var dot = el('span');
      st(dot, { width: '8px', height: '8px', borderRadius: '50%', background: kind.color, flexShrink: '0' });
      var chip = el('span', kind.label);
      st(chip, {
        fontSize: '11px', fontWeight: '700', color: kind.color, background: kind.bg,
        border: '1px solid ' + kind.border, padding: '1px 7px', borderRadius: '999px', lineHeight: '1.6',
      });
      kindRow.appendChild(dot); kindRow.appendChild(chip);
      item.appendChild(kindRow);
      var t = el('div', it.title || '');
      st(t, { fontWeight: '700', fontSize: '14px', lineHeight: '1.6' });
      if (it.body) {
        var b = el('div', it.body);
        st(b, { fontSize: '13px', color: '#c8cdd3', lineHeight: '1.7', marginTop: '2px', whiteSpace: 'pre-wrap', wordBreak: 'break-word' });
        item.appendChild(t); item.appendChild(b);
      } else {
        item.appendChild(t);
      }
      var meta = el('div', new Date(it.created_at || Date.now()).toLocaleString('fa-IR'));
      st(meta, { fontSize: '11px', color: '#9aa3ad', marginTop: '4px' });
      item.appendChild(meta);
      item.addEventListener('click', function () {
        if (!it.is_read) {
          fetch('/api/notifications/' + it.id + '/read', { method: 'POST' })
            .then(function (r) { return r.json(); })
            .then(function (j) { if (j && typeof j.unread === 'number') setBadge(j.unread); })
            .catch(function () {});
          it.is_read = true;
          render();
        }
      });
      list.appendChild(item);
    });
  }

  function refresh() {
    fetch('/api/notifications', { headers: { Accept: 'application/json' } })
      .then(function (r) {
        if (!r.ok) throw new Error('not authorized');
        return r.json();
      })
      .then(function (j) {
        items = Array.isArray(j.items) ? j.items : [];
        setBadge(typeof j.unread === 'number' ? j.unread : items.filter(function (i) { return !i.is_read; }).length);
        render();
      })
      .catch(function () {
        // وارد نشده یا داشبورد پیش‌نمایش: زنگ را بی‌سروصدا پنهان کن.
        wrap.style.display = 'none';
      });
  }

  // جای پنل: همیشه fixed نسبت به ویوپورت و چسبیده به زنگ؛ لبه‌ی راست پنل
  // با لبه‌ی راست زنگ هم‌تراز می‌شود و داخل ویوپورت clamp می‌شود تا هیچ‌وقت
  // زیر محتوا یا بیرون صفحه نرود (موبایل و دسکتاپ یک رفتار).
  function positionPanel() {
    var r = bell.getBoundingClientRect();
    var w = Math.min(340, window.innerWidth - 24);
    var left = Math.round(Math.min(Math.max(12, r.right - w), window.innerWidth - w - 12));
    st(panel, {
      position: 'fixed',
      top: Math.round(r.bottom + 8) + 'px',
      left: left + 'px',
      width: w + 'px',
      maxHeight: 'min(420px, 70vh)',
    });
  }

  function togglePanel(show) {
    open = show === undefined ? !open : show;
    panel.style.display = open ? 'block' : 'none';
    bell.setAttribute('aria-expanded', String(open));
    if (open) { positionPanel(); render(); }
  }

  window.addEventListener('resize', function () { if (open) positionPanel(); });
  window.addEventListener('scroll', function () { if (open) positionPanel(); }, true);

  bell.addEventListener('click', function (ev) { ev.stopPropagation(); togglePanel(); });
  document.addEventListener('click', function (ev) {
    if (open && !wrap.contains(ev.target) && !panel.contains(ev.target)) togglePanel(false);
  });
  document.addEventListener('keydown', function (ev) {
    if (open && ev.key === 'Escape') { togglePanel(false); bell.focus(); }
  });
  readAll.addEventListener('click', function () {
    fetch('/api/notifications/read-all', { method: 'POST' })
      .then(function () { items.forEach(function (i) { i.is_read = true; }); setBadge(0); render(); })
      .catch(function () {});
  });

  refresh();
  setInterval(refresh, 60000);
})();
