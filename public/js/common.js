(function () {
  // Reveal animations run only when scripts work; without this class the content is simply visible.
  document.documentElement.classList.add('js');

  // A missing logo file falls back to the wordmark, without inline handlers (so a strict CSP keeps working).
  document.addEventListener('error', (e) => {
    const img = e.target;
    if (!img || img.tagName !== 'IMG' || img.id === 'qrImg' || !img.closest('.brand, .login-card')) return;
    img.replaceWith(Object.assign(document.createElement('span'), { className: 'wordmark', textContent: 'PatoghBOT' }));
  }, true);

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = String(text);
    return n;
  }

  // Persian digits for counts inside Persian sentences.
  const toFa = (s) => String(s).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[d]);
  // Big Anton numerals stay Latin, with thousands separators.
  const fmt = (n) => Math.round(Number(n) || 0).toLocaleString('en-US');

  function ago(ts) {
    const m = Math.max(0, Math.round((Date.now() - Number(ts)) / 60000));
    if (m < 1) return 'همین حالا';
    if (m < 60) return `${toFa(m)} دقیقه پیش`;
    const h = Math.round(m / 60);
    if (h < 48) return `${toFa(h)} ساعت پیش`;
    return `${toFa(Math.round(h / 24))} روز پیش`;
  }

  const clock = (ts) => new Date(Number(ts)).toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' });

  // Stable per-user hue; the fixed lightness keeps AA contrast on black.
  function colorFor(name) {
    let h = 0;
    const s = String(name || '');
    for (let i = 0; i < s.length; i += 1) h = (h * 31 + s.charCodeAt(i)) % 360;
    return `hsl(${h} 76% 64%)`;
  }

  async function api(path, opts = {}) {
    const init = { method: opts.method || 'GET', credentials: 'same-origin', headers: {} };
    if (opts.body !== undefined) {
      init.headers['Content-Type'] = 'application/json';
      init.body = JSON.stringify(opts.body);
    }
    const res = await fetch(`/api${path}`, init);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.message || 'خطای ناشناخته');
      err.status = res.status;
      err.code = data.error;
      throw err;
    }
    return data;
  }

  let toastTimer = 0;
  function toast(msg, bad = false) {
    let t = $('#toast');
    if (!t) {
      t = el('div', 'toast');
      t.id = 'toast';
      t.setAttribute('role', 'status');
      t.setAttribute('aria-live', 'polite');
      document.body.append(t);
    }
    t.textContent = msg;
    t.classList.toggle('bad', bad);
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 3400);
  }

  async function copyText(text, label = 'متن') {
    try {
      await navigator.clipboard.writeText(text);
      toast(`${label} کپی شد`);
      return true;
    } catch {
      toast('کپی ممکن نشد؛ متن را دستی انتخاب کنید', true);
      return false;
    }
  }

  // Counts up smoothly with cubic ease-out; when motion is reduced the value is written at once.
  function countUp(node, to, formatter = fmt) {
    if (!node) return;
    const from = Number(node.dataset.v) || 0;
    node.dataset.v = String(to);
    if (reduce() || from === to) { node.textContent = formatter(to); return; }
    const t0 = performance.now();
    const dur = 520;
    const step = (t) => {
      const p = Math.min(1, (t - t0) / dur);
      const eased = 1 - Math.pow(1 - p, 3);
      node.textContent = formatter(from + (to - from) * eased);
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  // bar is the SVG circle with class "bar" (radius 52) inside a ring.
  function ring(bar, pct) {
    if (!bar) return;
    const C = 2 * Math.PI * 52;
    const p = Math.min(100, Math.max(0, Number(pct) || 0));
    bar.style.strokeDasharray = String(C);
    bar.style.strokeDashoffset = String(C * (1 - p / 100));
  }

  let revealIO = null;
  function reveal() {
    const items = $$('.reveal:not(.in)');
    if (!items.length) return;
    if (reduce() || !('IntersectionObserver' in window)) {
      items.forEach((n) => n.classList.add('in'));
      return;
    }
    if (!revealIO) {
      revealIO = new IntersectionObserver((entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add('in');
            revealIO.unobserve(e.target);
          }
        });
      }, { threshold: 0.08, rootMargin: '0px 0px -24px 0px' });
    }
    const vh = window.innerHeight || 800;
    items.forEach((n) => {
      const rect = n.getBoundingClientRect();
      if (rect.top < vh * 0.96 && rect.bottom > 0) n.classList.add('in');
      else revealIO.observe(n);
    });
  }

  function stickyHeader() {
    const head = $('.site-head');
    if (!head) return;
    const apply = () => head.classList.toggle('scrolled', window.scrollY > 8);
    apply();
    addEventListener('scroll', apply, { passive: true });
  }

  function mobileMenu() {
    const btn = $('#menuBtn');
    const nav = $('#nav');
    if (!btn || !nav) return;
    const close = () => {
      nav.classList.remove('open');
      btn.setAttribute('aria-expanded', 'false');
    };
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const open = nav.classList.toggle('open');
      btn.setAttribute('aria-expanded', String(open));
    });
    nav.addEventListener('click', (e) => {
      if (e.target.closest('a')) close();
    });
    document.addEventListener('click', (e) => {
      if (nav.classList.contains('open') && !nav.contains(e.target) && e.target !== btn) close();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && nav.classList.contains('open')) { close(); btn.focus(); }
    });
  }

  function setupKickIframeSafety() {
    let inFrame = false;
    try { inFrame = window.self !== window.top; } catch { inFrame = true; }
    if (!inFrame) return;
    document.addEventListener('click', (e) => {
      const a = e.target.closest('a[href^="/auth/kick/start"]');
      if (!a) return;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
    });
  }

  // One login at a time: a double-click on a Kick login link starts two
  // OAuth flows; the second overwrites the stored state, so the first
  // callback fails with invalid_oauth_state. The first click goes
  // through, later clicks are swallowed.
  function setupKickLoginGuard() {
    document.addEventListener('click', (e) => {
      const a = e.target.closest('a[href^="/auth/kick/start"]');
      if (!a) return;
      if (a.dataset.authStarted) { e.preventDefault(); return; }
      a.dataset.authStarted = '1';
    }, true);
  }

  // ---- features.json is the single source of truth for live vs soon ----
  let featuresPromise = null;
  function loadFeatures() {
    if (!featuresPromise) {
      featuresPromise = fetch('/features.json', { cache: 'no-cache' })
        .then((r) => (r.ok ? r.json() : { features: [] }))
        .then((d) => (Array.isArray(d.features) ? d.features : []))
        .catch(() => []);
    }
    return featuresPromise;
  }

  // Anything whose feature is still "soon" becomes greyed, unclickable and tagged "به‌زودی".
  async function guardSoon(root = document) {
    const list = await loadFeatures();
    const soon = new Set(list.filter((f) => f.status === 'soon').map((f) => f.id));
    $$('[data-feature]', root).forEach((n) => {
      if (!soon.has(n.dataset.feature)) return;
      n.classList.add('soon');
      n.setAttribute('aria-disabled', 'true');
      n.setAttribute('tabindex', '-1');
      n.removeAttribute('href');
      n.removeAttribute('onclick');
      if (n.tagName === 'BUTTON' || n.tagName === 'INPUT' || n.tagName === 'SELECT') n.disabled = true;
      if (!n.querySelector('.soon-tag')) {
        if (n.tagName === 'BUTTON') n.append(el('span', 'soon-tag', 'به‌زودی'));
        else n.insertBefore(el('span', 'soon-tag', 'به‌زودی'), n.firstChild);
      }
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    reveal();
    stickyHeader();
    mobileMenu();
    setupKickIframeSafety();
    setupKickLoginGuard();
    guardSoon();
  });

  window.PB = { $, $$, el, fmt, toFa, ago, clock, colorFor, api, toast, copyText, countUp, ring, reduce, reveal, loadFeatures, guardSoon };
})();
