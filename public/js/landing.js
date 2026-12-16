(function () {
  const { $, $$, el, fmt, toFa, countUp, reduce, loadFeatures } = PB;

  const ICONS = {
    key: 'M15 7a4 4 0 1 1-3.2 1.6L4 16v4h4l8.4-7.8',
    chat: 'M4 5h16v11H9l-5 4z',
    shield: 'M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z',
    trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
    terminal: 'M4 7l5 5-5 5M12 17h8',
    clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l4 2',
    trophy: 'M8 4h8v5a4 4 0 0 1-8 0zM5 5h3M16 5h3M9 20h6',
    flame: 'M12 3c4 4 5 6 5 9a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 3 4-1-3 0-6 0-9z',
    ticket: 'M4 8h16v3a2 2 0 0 0 0 2v3H4v-3a2 2 0 0 0 0-2z',
    music: 'M9 18V6l10-2v12M9 18a2 2 0 1 0 0-1M19 16a2 2 0 1 0 0-1',
    grid: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
    send: 'M21 3L3 10l6 2 2 6z',
    plug: 'M9 3v6M15 3v6M6 9h12v4a6 6 0 0 1-12 0zM12 19v3',
    heart: 'M12 20s-7-4.4-7-9a4 4 0 0 1 7-2 4 4 0 0 1 7 2c0 4.6-7 9-7 9z',
    target: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z',
    bars: 'M4 20V9M10 20V4M16 20v-7M22 20H2',
    speaker: 'M4 9h4l5-4v14l-5-4H4zM17 9a4 4 0 0 1 0 6',
    film: 'M3 5h18v14H3zM7 5v14M17 5v14M3 10h18M3 14h18',
    language: 'M4 6h9M8 6c0 6-4 9-4 9M6 9c1 4 5 6 7 6M14 20l4-10 4 10M15.5 17h5',
    card: 'M3 7h18v10H3zM3 11h18',
    radar: 'M12 12l6-4M12 3a9 9 0 1 0 9 9h-9z',
    layers: 'M12 3l9 5-9 5-9-5zM3 13l9 5 9-5',
    spark: 'M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2z',
    mic: 'M12 3a3 3 0 0 1 3 3v6a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM6 11a6 6 0 0 0 12 0M12 17v4',
    dice: 'M4 4h16v16H4zM8 8h.01M16 8h.01M12 12h.01M8 16h.01M16 16h.01',
    bell: 'M12 3a6 6 0 0 1 6 6v4l2 3H4l2-3V9a6 6 0 0 1 6-6zM10 19a2 2 0 0 0 4 0',
    gift: 'M20 12v8H4v-8M2 7h20v5H2zM12 20V7M12 7c-1.5 0-3-1.2-3-2.5S10.5 2 12 4c1.5-2 3-1 3 .5S13.5 7 12 7z',
  };

  function icon(name) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '1.7');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('class', 'ico');
    const p = document.createElementNS(ns, 'path');
    p.setAttribute('d', ICONS[name] || ICONS.spark);
    svg.append(p);
    return svg;
  }

  function card(f) {
    const live = f.status === 'live';
    const node = el('article', `card feat reveal${live ? '' : ' soon'}`);
    node.dataset.feature = f.id;
    node.append(icon(f.icon), el('h3', '', f.name_fa), el('p', '', f.note_fa || ''));
    if (live) {
      node.append(el('span', 'state', 'کار می‌کند'));
    } else {
      node.setAttribute('aria-disabled', 'true');
      node.setAttribute('tabindex', '-1');
      node.append(el('span', 'soon-tag', 'به‌زودی'));
    }
    return node;
  }

  function renderFeatures(list) {
    const works = list.filter((f) => f.status === 'live');
    const soon = list.filter((f) => f.status !== 'live');
    const box = $('#featWorks');
    const extra = $('#featExtra');
    box.replaceChildren(...works.slice(0, 8).map(card));
    extra.replaceChildren(...works.slice(8).map(card), ...soon.map(card));

    const more = works.length - 8 + soon.length;
    const seeAll = $('#seeAll');
    seeAll.hidden = more <= 0;
    const label = `دیدن همه‌ی امکانات (${toFa(more)} مورد دیگر)`;
    seeAll.textContent = label;
    seeAll.addEventListener('click', () => {
      const open = extra.hidden;
      if (open) {
        extra.hidden = false;
        seeAll.textContent = 'بستن';
        seeAll.setAttribute('aria-expanded', 'true');
        PB.reveal(extra, { animateVisible: true });
      } else {
        extra.hidden = true;
        $$('.reveal', extra).forEach((n) => {
          n.classList.remove('in', 'reveal-done');
          n.style.removeProperty('--reveal-delay');
        });
        seeAll.textContent = label;
        seeAll.setAttribute('aria-expanded', 'false');
      }
    });
    PB.reveal(box, { animateVisible: true });
    PB.guardSoon();
  }

  async function renderStats() {
    const grid = $('#stats');
    const emptyBox = $('#statsEmpty');
    let data;
    try {
      const res = await fetch('/api/public-stats', { cache: 'no-store' });
      if (!res.ok) throw new Error(String(res.status));
      data = await res.json();
    } catch {
      if (grid) grid.hidden = true;
      if (emptyBox) emptyBox.hidden = true;
      return;
    }
    const map = { viewers: 'statViewers', messages: 'statMessages', donations_total: 'statDonations', active_streamers: 'statStreamers' };
    let shown = 0;
    let total = 0;
    Object.entries(map).forEach(([key, id]) => {
      const tile = document.querySelector(`.stat[data-stat="${key}"]`);
      const node = document.getElementById(id);
      if (!tile || !node) return;
      if (typeof data[key] !== 'number') { tile.hidden = true; return; }
      shown += 1;
      total += Math.max(0, data[key]);
      tile.classList.add('reveal');
      countUp(node, data[key]);
    });
    if (!shown || total === 0) {
      if (grid) grid.hidden = true;
      if (emptyBox) {
        emptyBox.hidden = false;
        emptyBox.classList.add('reveal');
        emptyBox.replaceChildren(PB.emptyState({
          icon: 'plug',
          title: 'هنوز استریمر متصلی نیست',
          note: 'به محض ورود اولین استریمر و دریافت پیام یا استریم زنده، آمار واقعی اینجا نمایش داده می‌شود.',
          ctaText: 'ورود با حساب استریم',
          ctaHref: '/auth/kick/start?role=streamer',
        }));
        PB.reveal(emptyBox.parentElement || document, { animateVisible: true });
      }
      return;
    }
    if (emptyBox) emptyBox.hidden = true;
    if (grid) {
      grid.hidden = false;
      PB.reveal(grid, { animateVisible: true });
    }
  }

  async function statusDot() {
    const node = $('#apiStatus');
    if (!node) return;
    try {
      const res = await fetch('/api/status', { cache: 'no-store' });
      const d = await res.json();
      const ok = res.ok && d.ok;
      node.className = `status ${ok ? 'ok' : 'bad'}`;
      node.lastElementChild.textContent = ok ? 'API متصل است' : 'API در دسترس نیست';
    } catch {
      node.className = 'status bad';
      node.lastElementChild.textContent = 'API در دسترس نیست';
    }
  }

  async function previewCategories() {
    const box = $('#mockCats');
    const note = $('#mockCatsNote');
    try {
      const res = await fetch('/api/public-categories', { cache: 'no-store' });
      const d = await res.json();
      if (!res.ok || !d.items?.length) throw new Error('empty');
      box.replaceChildren(...d.items.slice(0, 4).map((c) => {
        const b = el('div', 'catcard');
        b.append(el('b', '', c.name));
        if (typeof c.viewers === 'number' && c.viewers > 0) b.append(el('small', 'num', fmt(c.viewers)));
        return b;
      }));
    } catch {
      note.hidden = false;
    }
  }

  const MOCK = {
    glance: [
      ['Mahan', 'og', 'OG', 'این ربات واقعاً فارسی حرف می‌زند؟'],
      ['Kiarash', null, null, 'یه بازی خوب امشب؟'],
      ['Sara', 'vip', 'VIP', 'کیفیت امشب خیلی عالیه 🔥'],
    ],
    mod: [
      ['Mahan', 'og', 'OG', 'این ربات واقعاً فارسی حرف می‌زند؟'],
      ['Kiarash', 'mod', 'مادریشن', '!دیسکورد'],
      ['PatoghBot', 'bot', 'ربات', 'لینک دیسکورد کانال: بعد از اتصال نمایش داده می‌شود'],
    ],
  };

  function renderPreview(mode) {
    const box = $('#mockCockpit');
    box.replaceChildren(...MOCK[mode].map(([name, badgeCls, badgeText, text]) => {
      const m = el('div', `cmsg${badgeCls === 'bot' ? ' bot' : ''}`);
      const meta = el('div', 'meta');
      if (badgeCls) meta.append(el('span', `badge ${badgeCls}`, badgeText));
      meta.append(el('b', 'who', name));
      m.append(meta, el('div', 'text', text));
      if (mode === 'mod' && badgeCls !== 'bot') {
        const acts = el('div', 'acts mock-acts');
        const pinChip = el('span', 'chip', 'پین');
        const delChip = el('span', 'chip', 'حذف');
        acts.append(pinChip, delChip);
        m.append(acts);
      }
      return m;
    }));
    $$('[data-preview]').forEach((b) => b.classList.toggle('on', b.dataset.preview === mode));
  }

  const EXTRA_CHAT = [
    ['Parsa', 'og', 'OG', '#86EFAC', 'سلام بچه‌ها، امشب چه خبره؟'],
    ['Niloofar', 'vip', 'VIP', '#C084FC', '!شرکت'],
    ['PatoghBot', 'bot', 'ربات', '#4ADE80', '@Niloofar در قرعه‌کشی ثبت شد!'],
    ['Kiarash', 'sub', 'ساب', '#60A5FA', 'چت فارسی چقدر مرتب و خوانا شده!'],
  ];

  function buildChatMsg([name, badgeCls, badgeText, color, text]) {
    const m = el('div', `cmsg cmsg-enter${badgeCls === 'bot' ? ' bot' : ''}`);
    const meta = el('div', 'meta');
    if (badgeCls) meta.append(el('span', `badge ${badgeCls}`, badgeText));
    const who = el('b', 'who', name);
    if (color && badgeCls !== 'bot') who.style.color = color;
    else if (badgeCls === 'bot') who.classList.add('u-c-g');
    const t = new Date();
    const mtime = el('span', 'mtime num', `${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}`);
    meta.append(who, mtime);
    const body = el('div', 'text');
    if (text.startsWith('!')) body.append(el('span', 'cmd', text));
    else body.textContent = text;
    m.append(meta, body);
    return m;
  }

  function animateMock() {
    const box = $('#mockChat');
    const typing = $('#mockTyping');
    if (!box || reduce()) return;

    const initial = Array.from(box.children);
    initial.forEach((n, idx) => {
      n.style.opacity = '0';
      n.style.transform = 'translateY(8px)';
      setTimeout(() => {
        n.style.transition = 'opacity .32s cubic-bezier(.16,1,.3,1), transform .32s cubic-bezier(.16,1,.3,1)';
        n.style.opacity = '1';
        n.style.transform = 'none';
      }, 180 + idx * 320);
    });

    let streamIdx = 0;
    const loop = () => {
      if (document.hidden) return;
      if (typing) typing.classList.add('active');
      setTimeout(() => {
        const msg = buildChatMsg(EXTRA_CHAT[streamIdx % EXTRA_CHAT.length]);
        streamIdx += 1;
        box.append(msg);
        while (box.children.length > 4) box.firstElementChild?.remove();
        box.scrollTo({ top: box.scrollHeight, behavior: 'smooth' });
        if (typing) typing.classList.remove('active');
      }, 650);
    };
    setInterval(loop, 3600);
  }

  function setupHeroTilt() {
    const mock = $('#heroMock');
    if (!mock || reduce() || !matchMedia('(hover: hover)').matches) return;
    let raf = 0;
    mock.addEventListener('pointermove', (e) => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const r = mock.getBoundingClientRect();
        const px = ((e.clientX - r.left) / r.width) * 100;
        const py = ((e.clientY - r.top) / r.height) * 100;
        const rx = ((py - 50) / 50) * -2.2;
        const ry = ((px - 50) / 50) * 2.2;
        mock.style.setProperty('--mx', `${px.toFixed(1)}%`);
        mock.style.setProperty('--my', `${py.toFixed(1)}%`);
        mock.style.transform = `perspective(900px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) translateY(-2px)`;
      });
    });
    mock.addEventListener('pointerleave', () => {
      mock.style.transform = '';
    });
  }

  function splitHeroTitle() {
    const h1 = $('#heroTitle');
    if (!h1) return;
    let wi = 0;
    const nodes = Array.from(h1.childNodes);
    h1.replaceChildren();
    nodes.forEach((node) => {
      if (node.nodeType === 3) {
        node.textContent.split(/(\s+)/).forEach((part) => {
          if (!part) return;
          if (/^\s+$/.test(part)) { h1.append(document.createTextNode(part)); return; }
          const w = el('span', 'hero-word', part);
          w.style.setProperty('--wi', wi);
          wi += 1;
          h1.append(w);
        });
      } else if (node.nodeType === 1) {
        node.classList.add('hero-word');
        node.style.setProperty('--wi', wi);
        wi += 1;
        h1.append(node);
      }
    });
  }

  function initHeroTags() {
    $$('#heroTags .tag-pill').forEach((tag, idx) => {
      tag.style.setProperty('--ti', idx);
    });
  }

  function initHeroShowcase() {
    const root = $('#heroMock');
    const stage = $('#heroStage');
    const slides = $$('.hero-slide', stage);
    const dots = $$('#heroDots [data-hero-slide]');
    const titleEl = $('#heroSlideTitle');
    const counterEl = $('#heroSlideCounter');
    const barEl = $('#heroProgressBar');
    if (!root || !stage || !slides.length) return;

    const total = slides.length;
    const DURATION_MS = 4200;
    let current = 0;
    let paused = false;
    let elapsed = 0;
    let lastTick = performance.now();

    const setBar = (ratio) => {
      if (!barEl) return;
      barEl.style.transform = `scaleX(${Math.max(0, Math.min(1, ratio)).toFixed(4)})`;
    };

    const go = (idx) => {
      current = ((idx % total) + total) % total;
      elapsed = 0;
      lastTick = performance.now();
      slides.forEach((s, i) => {
        const active = i === current;
        s.classList.toggle('active', active);
        s.setAttribute('aria-hidden', active ? 'false' : 'true');
        if ('inert' in s) s.inert = !active;
      });
      dots.forEach((d, i) => {
        const on = i === current;
        d.classList.toggle('on', on);
        d.setAttribute('aria-selected', String(on));
      });
      if (titleEl) titleEl.textContent = slides[current]?.dataset.title || '';
      if (counterEl) counterEl.textContent = `${toFa(current + 1)} از ${toFa(total)}`;
      setBar(reduce() ? 1 : 0);
    };

    dots.forEach((d) => d.addEventListener('click', () => go(Number(d.dataset.heroSlide) || 0)));
    $('#heroPrev')?.addEventListener('click', () => go(current - 1));
    $('#heroNext')?.addEventListener('click', () => go(current + 1));

    root.addEventListener('mouseenter', () => { paused = true; });
    root.addEventListener('mouseleave', () => { paused = false; lastTick = performance.now(); });
    root.addEventListener('focusin', () => { paused = true; });
    root.addEventListener('focusout', (e) => {
      if (!root.contains(e.relatedTarget)) {
        paused = false;
        lastTick = performance.now();
      }
    });
    root.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft') { e.preventDefault(); go(current + 1); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); go(current - 1); }
    });

    go(0);

    if (!reduce()) {
      const tick = (now) => {
        const dt = Math.min(100, Math.max(0, now - lastTick));
        lastTick = now;
        if (!paused && !document.hidden) {
          elapsed += dt;
          if (elapsed >= DURATION_MS) {
            go(current + 1);
          } else {
            setBar(elapsed / DURATION_MS);
          }
        }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }
  }

  $$('[data-preview]').forEach((b) => b.addEventListener('click', () => renderPreview(b.dataset.preview)));

  (async function boot() {
    splitHeroTitle();
    initHeroTags();
    initHeroShowcase();
    renderPreview('mod');
    renderStats();
    statusDot();
    animateMock();
    setupHeroTilt();
    const list = await loadFeatures();
    if (list.length) renderFeatures(list);
    previewCategories();
  })();
})();
