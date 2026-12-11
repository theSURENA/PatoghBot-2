(() => {
  'use strict';
  const { $, api, toast, el, fmt, toFa } = window.PB;

  function channelCard(c) {
    const card = el('button', 'chan-card');
    card.type = 'button';
    card.setAttribute('aria-label', `ورود به کانال ${c.slug}`);

    const top = el('div', 'chan-top');
    const name = el('b', 'ltr', c.slug);
    const live = el('span', `status ${c.is_live ? 'ok' : ''}`);
    live.append(document.createElement('i'), el('span', '', c.is_live ? 'زنده' : 'خاموش'));
    top.append(name, live);

    const meta = el('div', 'chan-meta');
    if (c.is_live) meta.append(el('span', 'num', `${fmt(c.viewers || 0)} بیننده`));
    if (c.category_name) meta.append(el('span', '', c.category_name));
    if (c.telegram_linked) meta.append(el('span', '', 'تلگرام متصل'));
    meta.append(el('span', '', 'ورود با یک کلیک ←'));

    card.append(top);
    if (c.title) card.append(el('div', 'chan-title', c.title));
    if (meta.children.length) card.append(meta);

    card.addEventListener('click', async () => {
      card.disabled = true;
      try {
        await api('/moderator/pick', { method: 'POST', body: { channel_id: c.channel_id } });
        location.href = '/cockpit.html?auth=ok';
      } catch (e) {
        toast(e.message, true);
        card.disabled = false;
      }
    });
    return card;
  }

  async function renderOwnChannel() {
    const box = $('#ownChannelBox');
    if (!box) return;
    try {
      const me = await api('/me?optional=1');
      const own = me?.own_channel;
      if (!own) { box.hidden = true; return; }
      box.replaceChildren();
      const card = el('button', 'chan-card');
      card.type = 'button';
      card.setAttribute('aria-label', `ورود به کانال خودم ${own.slug}`);
      const top = el('div', 'chan-top');
      top.append(el('b', 'ltr', own.slug), el('span', 'status ok', 'کانال خودم'));
      const meta = el('div', 'chan-meta');
      meta.append(el('span', '', 'ورود به داشبورد کانال خودم'));
      card.append(top, meta);
      card.addEventListener('click', async () => {
        try {
          await api('/moderator/switch', { method: 'POST', body: { slug: own.slug } });
          location.href = '/dashboard.html';
        } catch (e) { toast(e.message, true); }
      });
      box.append(card);
      box.hidden = false;
    } catch { box.hidden = true; }
  }

  async function boot() {
    renderOwnChannel();
    const list = $('#chanList');
    const empty = $('#chanEmpty');
    list.replaceChildren(el('p', 'muted u-fs14', 'در حال دریافت کانال‌ها…'));
    let d;
    try {
      d = await api('/moderator/channels');
    } catch (e) {
      list.replaceChildren();
      if (e.status === 401) {
        const note = el('p', 'muted u-fs14');
        note.textContent = 'برای دیدن کانال‌هایی که در آن‌ها مادریتور هستید، اول وارد شوید. ';
        const link = el('a', '', 'رفتن به صفحه ورود');
        link.href = '/login.html?role=moderator';
        note.append(link);
        list.append(note);
        return;
      }
      toast(e.message, true);
      list.append(el('p', 'muted u-fs14', 'دریافت کانال‌ها ناموفق بود؛ صفحه را تازه‌سازی کنید.'));
      return;
    }
    list.replaceChildren();
    if (!d.items.length) {
      empty.hidden = false;
      return;
    }
    d.items.forEach((c) => list.append(channelCard(c)));
    const hint = el('p', 'muted u-fs14');
    hint.textContent = `${toFa(d.items.length)} کانال — روی هر کانال بزنید تا کاکپیت آن باز شود.`;
    list.append(hint);
  }

  boot();
})();
