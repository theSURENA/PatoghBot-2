(function () {
  const root = document.getElementById('alerts');
  const state = document.getElementById('overlayState');
  const token = location.hash.slice(1);
  let eventCursor = null;
  let donationCursor = null;
  let busy = false;

  const eventTitle = (type) => ({
    follow: 'فالو تازه', sub: 'اشتراک تازه', renew: 'تمدید اشتراک', gift: 'اشتراک هدیه',
    reward: 'پاداش کانال', kicks: 'هدیه KICKs',
  }[type] || 'رویداد تازه');

  function show(title, detail) {
    const card = document.createElement('article');
    card.className = 'overlay-alert';
    const heading = document.createElement('strong');
    heading.textContent = title;
    card.append(heading);
    if (detail) {
      const text = document.createElement('span');
      text.textContent = detail;
      card.append(text);
    }
    root.append(card);
    while (root.childElementCount > 4) root.firstElementChild.remove();
    setTimeout(() => {
      card.classList.add('out');
      setTimeout(() => card.remove(), 250);
    }, 8000);
  }

  async function poll() {
    if (!token || busy) return;
    busy = true;
    try {
      const query = new URLSearchParams();
      if (eventCursor !== null) query.set('events', String(eventCursor));
      if (donationCursor !== null) query.set('donations', String(donationCursor));
      const response = await fetch(`/api/overlay/events?${query}`, {
        headers: { Authorization: `Bearer ${token}` }, cache: 'no-store',
      });
      if (!response.ok) throw new Error('اورلی غیرفعال است یا پیوند آن لغو شده');
      const data = await response.json();
      eventCursor = data.event_cursor;
      donationCursor = data.donation_cursor;
      data.events.forEach((event) => show(eventTitle(event.type), `${event.username || 'ناشناس'}${event.amount ? ` · ${event.amount}` : ''}`));
      data.donations.forEach((donation) => show(
        `دونیت از ${donation.donor || 'ناشناس'} · ${Number(donation.amount || 0).toLocaleString('fa-IR')} تومان`,
        donation.message || '',
      ));
      if (data.donofa_status && !data.donofa_status.configured) {
        state.textContent = 'کلید دونوفا ثبت نشده — هشدار دونیت فعال نیست.';
        state.hidden = false;
      } else {
        state.hidden = true;
      }
    } catch (error) {
      state.textContent = error.message;
      state.hidden = false;
    } finally {
      busy = false;
    }
  }

  if (!token) {
    state.textContent = 'پیوند امن اورلی را از داشبورد دریافت کنید.';
    state.hidden = false;
    return;
  }
  poll();
  setInterval(poll, 4000);
})();
