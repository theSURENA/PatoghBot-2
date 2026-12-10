(function () {
  const { $, el, toFa, copyText } = PB;

  const pick = $('#watchPick');
  const main = $('#watchMain');
  const channelChip = $('#watchChannel');
  const livePill = $('#watchLive');
  const totalMinutes = $('#watchTotalMinutes');
  const totalWatchers = $('#watchTotalWatchers');
  const champion = $('#watchChampion');
  const updated = $('#watchUpdated');
  const empty = $('#watchEmpty');
  const tableWrap = $('#watchTableWrap');
  const rows = $('#watchRows');
  const error = $('#watchError');
  const refreshBtn = $('#watchRefresh');
  const copyBtn = $('#watchCopyLink');

  const params = new URLSearchParams(location.search);
  const channel = String(params.get('channel') || '').trim().toLowerCase();
  let timer = null;

  const MEDALS = ['🥇', '🥈', '🥉'];

  function fmtMinutes(m) {
    const n = Math.max(0, Math.round(Number(m) || 0));
    if (n < 60) return `${toFa(n)} دقیقه`;
    const h = Math.floor(n / 60);
    const r = n % 60;
    return r ? `${toFa(h)} ساعت و ${toFa(r)} دقیقه` : `${toFa(h)} ساعت`;
  }

  function setLive(isLive) {
    livePill.className = `status ${isLive ? 'ok' : 'bad'}`;
    livePill.lastElementChild.textContent = isLive ? 'زنده' : 'آفلاین';
  }

  function render(data) {
    const top = Array.isArray(data.top) ? data.top : [];
    channelChip.textContent = data.channel || channel;
    document.title = `واچ‌تایم ${data.channel || channel} | PatoghBot`;
    setLive(data.is_live === true);

    const total = top.reduce((sum, r) => sum + (Number(r.minutes) || 0), 0);
    totalMinutes.textContent = fmtMinutes(total);
    totalWatchers.textContent = toFa(top.length);
    champion.textContent = top.length ? top[0].username : '—';

    rows.textContent = '';
    top.forEach((r, i) => {
      const tr = el('tr');
      const rank = el('td', 'num', MEDALS[i] || toFa(i + 1));
      const who = el('td');
      const name = el('span', 'ltr', r.username);
      who.appendChild(name);
      if (i === 0) {
        who.appendChild(document.createTextNode(' '));
        who.appendChild(el('span', 'badge', 'قهرمان پاتوق'));
      }
      const mins = el('td', 'num', fmtMinutes(r.minutes));
      tr.append(rank, who, mins);
      rows.appendChild(tr);
    });

    empty.hidden = top.length > 0;
    tableWrap.hidden = top.length === 0;
    error.hidden = true;
    updated.textContent = `آخرین به‌روزرسانی: ${new Date().toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' })}`;
  }

  async function load() {
    refreshBtn.disabled = true;
    try {
      const res = await fetch(`/api/watch/${encodeURIComponent(channel)}?limit=50`, { cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        error.hidden = false;
        error.textContent = res.status === 404 ? 'کانالی با این نام پیدا نشد.' : 'دریافت لیست ممکن نشد؛ کمی بعد دوباره تلاش کن.';
        tableWrap.hidden = true;
        empty.hidden = true;
        setLive(false);
        return;
      }
      render(data);
    } catch {
      error.hidden = false;
      error.textContent = 'دریافت لیست ممکن نشد؛ کمی بعد دوباره تلاش کن.';
      tableWrap.hidden = true;
      empty.hidden = true;
    } finally {
      refreshBtn.disabled = false;
    }
  }

  if (!channel) {
    pick.hidden = false;
    $('#watchPickForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const name = $('#watchPickInput').value.trim().toLowerCase();
      if (!name) return;
      location.search = `?channel=${encodeURIComponent(name)}`;
    });
    return;
  }

  main.hidden = false;
  refreshBtn.addEventListener('click', load);
  copyBtn.addEventListener('click', () => {
    copyText(location.href, 'پیوند عمومی واچ‌تایم');
  });
  load();
  timer = setInterval(load, 60e3);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (timer) { clearInterval(timer); timer = null; }
    } else if (!timer) {
      load();
      timer = setInterval(load, 60e3);
    }
  });
})();
