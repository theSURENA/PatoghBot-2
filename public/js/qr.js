(function () {
  const { $, toFa, toast, copyText } = PB;
  const params = new URLSearchParams(location.search);
  const code = (params.get('code') || '').trim().toUpperCase();
  const CODE_RE = /^[A-HJ-NP-Z2-9]{8}$/;

  const states = ['stateLoading', 'stateDesktop', 'stateInvalid', 'stateLogin', 'stateConfirm', 'stateDone', 'stateCancelled', 'stateExpired'];
  function show(id) {
    states.forEach((s) => { const n = document.getElementById(s); if (n) n.hidden = s !== id; });
  }

  async function post(path, body) {
    const res = await fetch(path, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.message || 'خطای ناشناخته');
      err.status = res.status;
      throw err;
    }
    return data;
  }

  async function get(path) {
    const res = await fetch(path, { credentials: 'same-origin', cache: 'no-store' });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.message || 'خطای ناشناخته');
      err.status = res.status;
      throw err;
    }
    return data;
  }

  const fmtClock = (ts) => new Date(Number(ts)).toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' });
  const fmtLeft = (ms) => {
    const s = Math.max(0, Math.ceil(ms / 1000));
    return `${toFa(Math.floor(s / 60))}:${toFa(String(s % 60).padStart(2, '0'))}`;
  };

  function startKickAuth(scopeMode) {
    const sameSite = location.protocol === 'https:' ? 'SameSite=None; Secure' : 'SameSite=Lax';
    document.cookie = `pb_qr_return=${encodeURIComponent(`${location.pathname}?code=${code}`)}; Path=/; Max-Age=600; ${sameSite}`;
    const q = scopeMode === 'basic' ? '&scope=basic' : '';
    location.href = `/auth/kick/start?role=streamer${q}`;
  }

  // ---------- desktop: no ?code= — create a code and wait for the phone ----------
  async function desktopFlow() {
    try {
      const me = await PB.api('/me');
      if (me?.channel) { location.href = '/dashboard.html'; return; }
    } catch { /* not logged in: continue with QR */ }

    let data;
    try {
      data = await post('/qr/create', {});
    } catch (e) {
      show('stateDesktop');
      toast(e.message || 'ساختن کد ممکن نشد؛ دوباره تلاش کنید', true);
      return;
    }
    show('stateDesktop');

    const qrImg = $('#qrImg');
    if (qrImg) qrImg.src = data.qr;
    $('#qrCode').textContent = data.code;
    $('#qrUrl').textContent = data.url;
    $('#qrUrl').href = data.url;

    $('#qrCopyCode')?.addEventListener('click', () => copyText(data.code, 'کد'));
    $('#qrCopyUrl')?.addEventListener('click', () => copyText(data.url, 'پیوند'));
    $('#qrNewBtn')?.addEventListener('click', () => location.reload());

    const totalMs = Math.max(1000, data.expires_at - Date.now());
    const progressBar = $('#qrProgressBar');
    const stop = () => { clearInterval(timer); clearInterval(poller); };
    const tick = () => {
      const left = data.expires_at - Date.now();
      $('#qrCountdown').textContent = fmtLeft(left);
      if (progressBar) {
        const pct = Math.max(0, Math.min(100, (left / totalMs) * 100));
        progressBar.style.transform = `scaleX(${pct / 100})`;
      }
      if (left <= 0) { stop(); show('stateExpired'); }
    };
    const timer = setInterval(tick, 1000);
    tick();

    const poll = async () => {
      if (document.getElementById('stateDesktop').hidden) return;
      let s;
      try {
        s = await post('/qr/status', { poll_token: data.poll_token });
      } catch (e) {
        if (e.status === 404) { stop(); show('stateExpired'); }
        return;
      }
      if (s.status === 'approved') {
        stop();
        $('#qrStatus').textContent = 'تأیید شد';
        $('#qrStatusWrap')?.classList.add('ok');
        location.href = '/dashboard.html';
      } else if (s.status === 'expired') {
        stop();
        show('stateExpired');
      }
    };
    const poller = setInterval(poll, 2000);
    poll();
  }

  // ---------- phone: ?code= — check the code, log in if needed, then confirm ----------
  async function phoneFlow() {
    if (!CODE_RE.test(code)) { show('stateInvalid'); return; }
    let info;
    try {
      info = await get(`/qr/info?code=${encodeURIComponent(code)}`);
    } catch {
      show('stateInvalid');
      return;
    }
    if (!info.valid) { show('stateInvalid'); return; }

    let me = null;
    try { me = await PB.api('/me'); } catch { me = null; }
    if (!me) {
      show('stateLogin');
      const status = await get('/api/status').catch(() => null);
      const kickReady = status ? !!status.kick_ready : true;
      const warn = $('#qrKickWarn');
      if (warn) warn.hidden = kickReady;
      const loginBtn = $('#qrLoginBtn');
      const basicBtn = $('#qrLoginBasicBtn');
      if (loginBtn) {
        loginBtn.disabled = !kickReady;
        loginBtn.addEventListener('click', () => startKickAuth('full'));
      }
      if (basicBtn) {
        basicBtn.disabled = !kickReady;
        basicBtn.addEventListener('click', () => startKickAuth('basic'));
      }
      return;
    }

    $('#qrAccount').textContent = me.channel.slug;
    $('#qrCreatedAt').textContent = fmtClock(info.created_at);
    show('stateConfirm');
    $('#qrApproveBtn').addEventListener('click', async () => {
      try {
        await post('/qr/approve', { code });
        show('stateDone');
      } catch (e) {
        if (e.status === 410) show('stateInvalid');
        else toast(e.message || 'تأیید ممکن نشد', true);
      }
    });
    $('#qrCancelBtn').addEventListener('click', async () => {
      try { await post('/qr/cancel', { code }); } catch { /* already dead */ }
      show('stateCancelled');
    });
  }

  $('#qrManualForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const entered = ($('#qrManualInput')?.value || '').trim().toUpperCase();
    if (!CODE_RE.test(entered)) {
      toast('کد ۸ حرفی معتبر وارد کنید', true);
      return;
    }
    location.href = `/qr.html?code=${encodeURIComponent(entered)}`;
  });

  const retry = $('#qrRetry');
  if (retry) retry.addEventListener('click', () => location.reload());

  document.addEventListener('DOMContentLoaded', () => {
    if (code) phoneFlow();
    else desktopFlow();
  });
})();
