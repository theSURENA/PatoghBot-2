(function () {
  const root = document.getElementById('alerts');
  const state = document.getElementById('overlayState');
  const token = location.hash.slice(1);
  let eventCursor = null;
  const original = d => d.currency ? d.original_amount+' '+d.currency+' · حدود ' : '';
  let donationCursor = null;
  let busy = false;
  let failures = 0;
  let retryAt = 0;

  const eventTitle = (type) => ({
    follow: 'فالو تازه', sub: 'اشتراک تازه', renew: 'تمدید اشتراک', gift: 'اشتراک هدیه',
    reward: 'پاداش کانال', kicks: 'هدیهٔ کانال',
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

  const faNum = (n) => Number(n || 0).toLocaleString('fa-IR');

  // Goal bar + recent donations (batch 7). Times render device-locally
  // via PB.dateTimeText (no fixed timeZone); amounts in تومان.
  function renderGoal(data) {
    const card = document.getElementById('overlayGoal');
    if (!card) return;
    const g = data.goal || {};
    const target = Number(g.target) || 0;
    const current = Number(g.current) || 0;
    const recent = Array.isArray(data.recent_donations) ? data.recent_donations : [];
    const unconfigured = data.donations_source === 'unconfigured' && !g.custom;
    if (unconfigured || (target <= 0 && !recent.length)) { card.hidden = true; return; }
    card.hidden = false;
    document.getElementById('overlayGoalTitle').textContent = g.title || 'هدف دونیت';
    const pct = target > 0 ? Math.min(100, Math.round((current / target) * 100)) : 0;
    document.getElementById('overlayGoalNums').textContent = target > 0
      ? `${g.approximate ? "حدود " : ""}${faNum(current)} از ${faNum(target)} تومان (${faNum(pct)}٪)`
      : `${g.approximate ? "حدود " : ""}${faNum(current)} تومان`;
    document.getElementById('overlayGoalFill').style.width = `${pct}%`;
    const note = document.getElementById('overlayGoalNote');
    note.textContent = data.donations_source === 'public'
      ? 'از صفحه عمومی دونوفا — برای لیست کامل کلید دونوفا رو ثبت کن'
      : (g.stale ? 'داده هدف دونوفا قدیمی است' : '');
    note.hidden = !note.textContent;
    const list = document.getElementById('overlayRecent');
    list.replaceChildren(...recent.slice(0, 3).map((d) => {
      const li = document.createElement('li');
      const when = d.created_at && d.time_known !== 0 && window.PB && PB.dateTimeText
        ? ` · ${PB.dateTimeText(d.created_at)}` : ' · زمان نامشخص';
      li.textContent = `${d.donor || 'ناشناس'} — ${original(d)}${faNum(d.amount)} تومان${when}`;
      return li;
    }));
  }

  async function poll(force) {
    if (!token || busy || (!force && Date.now() < retryAt)) return;
    busy = true;
    try {
      const query = new URLSearchParams();
      if (eventCursor !== null) query.set('events', String(eventCursor));
      if (donationCursor !== null) query.set('donations', String(donationCursor));
      const response = await fetch(`/api/overlay/events?${query}`, {
        headers: { Authorization: `Bearer ${token}` }, cache: 'no-store',
        signal: AbortSignal.timeout(8000),
      });
      if (!response.ok) throw new Error('اورلی غیرفعال است یا پیوند آن لغو شده');
      const data = await response.json();
      failures = 0; retryAt = 0;
      eventCursor = data.event_cursor;
      donationCursor = data.donation_cursor;
      data.events.forEach((event) => show(eventTitle(event.type), `${event.username || 'ناشناس'}${event.amount ? ` · ${event.amount}` : ''}`));
      data.donations.forEach((donation) => show(
        `دونیت از ${donation.donor || 'ناشناس'} · ${original(donation)}${Number(donation.amount || 0).toLocaleString('fa-IR')} تومان`,
        donation.message || '',
      ));
      renderGoal(data);
      if (data.donofa_status && !data.donofa_status.configured && data.donations_source === 'unconfigured') {
        state.textContent = 'کلید دونوفا ثبت نشده — هشدار دونیت فعال نیست.';
        state.hidden = false;
      } else if (data.donations_source === 'public') {
        // Public fallback shows goal/recent, but alerts need the key.
        state.textContent = 'از صفحه عمومی دونوفا — هشدار لحظه‌ای دونیت با ثبت کلید دونوفا فعال می‌شود.';
        state.hidden = false;
      } else {
        state.hidden = true;
      }
    } catch (error) {
      retryAt = Date.now() + Math.min(15000, 1000 * 2 ** failures++) * (0.7 + Math.random() * 0.6);
      state.textContent = error.name === 'TimeoutError' || error.name === 'AbortError' ? 'اتصال قطع است؛ در حال اتصال دوباره…' : error.message;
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
  poll(true);
  setInterval(poll, 700); // batch 18: was 4000 — alerts/goal must feel instant
  addEventListener('online', () => { failures = 0; poll(true); });
})();
