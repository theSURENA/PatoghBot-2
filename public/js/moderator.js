(() => {
  'use strict';
  const { $, api, toast, el } = window.PB;

  async function boot() {
    let d;
    try {
      d = await api('/moderator/channels');
    } catch (e) {
      if (e.status === 401) {
        toast('اول به‌عنوان مادریتور وارد شوید', true);
        location.href = '/dashboard.html';
        return;
      }
      toast(e.message, true);
      return;
    }
    const list = $('#chanList');
    list.replaceChildren();
    if (!d.items.length) {
      $('#chanEmpty').hidden = false;
      return;
    }
    d.items.forEach((c) => {
      const b = el('button', 'btn lg', c.slug);
      b.type = 'button';
      b.addEventListener('click', async () => {
        try {
          await api('/moderator/pick', { method: 'POST', body: { channel_id: c.channel_id } });
          location.href = '/dashboard.html?auth=ok';
        } catch (e) {
          toast(e.message, true);
        }
      });
      list.append(b);
    });
  }

  boot();
})();
