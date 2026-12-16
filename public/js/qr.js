(function () {
  const { $, toFa, toast, copyText } = PB;
  const params = new URLSearchParams(location.search);
  const code = (params.get('code') || '').trim().toUpperCase();
  const CODE_RE = /^[A-HJ-NP-Z2-9]{8}$/;

  const states = ['stateLoading', 'stateDesktop', 'stateInvalid', 'stateLogin', 'stateConfirm', 'stateDone', 'stateCancelled', 'stateExpired'];
  function show(id) {
    states.forEach((s) => {
      const n = document.getElementById(s);
      if (n) n.hidden = s !== id;
    });
  }

  function setConn(stateClass, text) {
    const pill = $('#qrConnPill');
    const label = $('#qrConnLabel');
    if (pill) pill.className = `conn ${stateClass}`.trim();
    if (label) label.textContent = text;
  }

  function setSyncChip(active, text) {
    const chip = $('#qrSyncChip');
    const label = $('#qrSyncText');
    if (chip) chip.classList.toggle('idle', !active);
    if (label) label.textContent = text;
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

  async function loadServerTelemetry() {
    const status = await get('/api/status').catch(() => null);
    const kickStatus = $('#qrKickServerStatus');
    if (kickStatus) {
      const ready = Boolean(status?.kick_ready);
      kickStatus.className = `status ${ready ? 'ok' : 'bad'}`;
      kickStatus.lastElementChild.textContent = status
        ? (ready ? 'پیکربندی و آماده' : 'کلیدها تنظیم نشده')
        : 'نامشخص';
    }
    return status;
  }

  async function showAuthFailureIfPresent(statusData = null) {
    if (params.get('auth') !== 'failed') return;
    const box = $('#qrAuthError');
    if (!box) return;
    box.hidden = false;
    const failureId = params.get('failure');
    const fallbackRedirect = statusData?.kick_callback_url || `${location.origin}/auth/kick/callback`;
    if (!failureId || !/^[a-f0-9]{32}$/i.test(failureId)) {
      box.replaceChildren(PB.formatKickOAuthFailure({ error_code: 'kick_login_failed', fail_stage: 'at_kick_authorize', provider_side: true, redirect_uri: fallbackRedirect }, fallbackRedirect));
      return;
    }
    try {
      const data = await get(`/auth/kick/failure/${encodeURIComponent(failureId)}`);
      box.replaceChildren(PB.formatKickOAuthFailure(data, fallbackRedirect));
    } catch {
      box.replaceChildren(PB.formatKickOAuthFailure({ error_code: 'kick_login_failed', fail_stage: 'after_callback_return', redirect_uri: fallbackRedirect }, fallbackRedirect));
    }
  }

  // One login at a time: starting the flow twice overwrites the stored
  // state, so the first callback fails with invalid_oauth_state.
  let authStarted = false;
  window.addEventListener('pageshow', () => {
    authStarted = false;
    const loginBtn = $('#qrLoginBtn');
    if (loginBtn) loginBtn.disabled = false;
  });

  function startKickAuth() {
    if (authStarted) return;
    authStarted = true;
    const loginBtn = $('#qrLoginBtn');
    if (loginBtn) loginBtn.disabled = true;
    const sameSite = location.protocol === 'https:' ? 'SameSite=None; Secure' : 'SameSite=Lax';
    document.cookie = `pb_qr_return=${encodeURIComponent(`${location.pathname}?code=${code}`)}; Path=/; Max-Age=600; ${sameSite}`;
    setConn('retry', 'انتقال به سرویس پخش…');
    setSyncChip(true, 'در حال اتصال به سرویس پخش');
    const loadingText = $('#qrLoadingText');
    if (loadingText) loadingText.textContent = 'در حال انتقال امن به صفحه‌ی ورود استریمر…';
    show('stateLoading');
    location.href = '/auth/kick/start?role=streamer';
  }

  // ---------- desktop: no ?code= — create a code and wait for the phone ----------
  async function desktopFlow() {
    setConn('retry', 'آماده‌سازی کد…');
    setSyncChip(true, 'در حال آماده‌سازی');
    try {
      const me = await PB.api('/me');
      if (me?.channel) {
        setConn('ok', 'متصل شد');
        location.href = '/dashboard.html';
        return;
      }
    } catch { /* not logged in: continue with QR */ }

    let data;
    try {
      data = await post('/qr/create', {});
    } catch (e) {
      setConn('down', 'خطا در ساخت کد');
      setSyncChip(false, 'تلاش دوباره');
      show('stateDesktop');
      toast(e.message || 'ساختن کد ممکن نشد؛ دوباره تلاش کنید', true);
      return;
    }
    show('stateDesktop');
    setConn('retry', 'در انتظار اسکن');
    setSyncChip(true, 'منتظر تأیید گوشی');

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
    const waitBanner = $('#qrWaitBanner');
    const waitSpinner = $('#qrWaitSpinner');
    const pollWave = $('#qrPollWave');
    const pollHint = $('#qrPollHint');

    const stop = () => { clearInterval(timer); clearInterval(poller); };
    const tick = () => {
      const left = data.expires_at - Date.now();
      $('#qrCountdown').textContent = fmtLeft(left);
      if (progressBar) {
        const pct = Math.max(0, Math.min(100, (left / totalMs) * 100));
        progressBar.style.transform = `scaleX(${pct / 100})`;
      }
      if (left <= 0) {
        stop();
        setConn('down', 'منقضی شد');
        setSyncChip(false, 'کد منقضی شد');
        show('stateExpired');
      }
    };
    const timer = setInterval(tick, 1000);
    tick();

    const poll = async () => {
      if (document.getElementById('stateDesktop').hidden) return;
      waitBanner?.classList.add('checking');
      let s;
      try {
        s = await post('/qr/status', { poll_token: data.poll_token });
      } catch (e) {
        waitBanner?.classList.remove('checking');
        if (e.status === 404) {
          stop();
          setConn('down', 'منقضی شد');
          setSyncChip(false, 'کد منقضی شد');
          show('stateExpired');
        }
        return;
      }
      setTimeout(() => waitBanner?.classList.remove('checking'), 420);

      if (s.status === 'approved') {
        stop();
        setConn('ok', 'اتصال برقرار شد');
        setSyncChip(false, 'تأیید شد');
        waitBanner?.classList.add('approved');
        if (waitSpinner) waitSpinner.hidden = true;
        if (pollWave) pollWave.hidden = true;
        if (pollHint) pollHint.textContent = 'در حال انتقال به داشبورد…';
        $('#qrStatus').textContent = 'اتصال تأیید شد! در حال ورود…';
        $('#qrStatusWrap')?.classList.add('ok');
        setTimeout(() => { location.href = '/dashboard.html'; }, 450);
      } else if (s.status === 'expired') {
        stop();
        setConn('down', 'منقضی شد');
        setSyncChip(false, 'کد منقضی شد');
        show('stateExpired');
      }
    };
    const poller = setInterval(poll, 2000);
    poll();
  }

  // ---------- phone: ?code= — check the code, log in if needed, then confirm ----------
  async function phoneFlow() {
    setConn('retry', 'بررسی کد…');
    setSyncChip(true, 'اعتبارسنجی کد');
    if (!CODE_RE.test(code)) {
      setConn('down', 'کد نامعتبر');
      setSyncChip(false, 'کد معتبر نیست');
      show('stateInvalid');
      return;
    }
    let info;
    try {
      info = await get(`/qr/info?code=${encodeURIComponent(code)}`);
    } catch {
      setConn('down', 'کد نامعتبر');
      setSyncChip(false, 'کد معتبر نیست');
      show('stateInvalid');
      return;
    }
    if (!info.valid) {
      setConn('down', 'کد منقضی');
      setSyncChip(false, 'کد منقضی است');
      show('stateInvalid');
      return;
    }

    let me = null;
    try { me = await PB.api('/me'); } catch { me = null; }
    if (!me) {
      setConn('retry', 'نیاز به ورود استریمر');
      setSyncChip(false, 'ورود روی گوشی');
      show('stateLogin');
      const status = await loadServerTelemetry();
      const kickReady = status ? !!status.kick_ready : true;
      const warn = $('#qrKickWarn');
      if (warn) warn.hidden = kickReady;
      const loginBtn = $('#qrLoginBtn');
      if (loginBtn) {
        loginBtn.disabled = !kickReady;
        loginBtn.addEventListener('click', () => startKickAuth());
      }
      return;
    }

    setConn('ok', 'آمادهٔ تأیید');
    setSyncChip(true, 'در انتظار تأیید شما');
    $('#qrAccount').textContent = me.channel.slug;
    $('#qrCreatedAt').textContent = fmtClock(info.created_at);
    show('stateConfirm');

    const approveBtn = $('#qrApproveBtn');
    const cancelBtn = $('#qrCancelBtn');
    const confirmWait = $('#qrConfirmWait');

    approveBtn?.addEventListener('click', async () => {
      approveBtn.disabled = true;
      if (cancelBtn) cancelBtn.disabled = true;
      if (confirmWait) confirmWait.hidden = false;
      setConn('retry', 'در حال ثبت تأیید…');
      try {
        await post('/qr/approve', { code });
        setConn('ok', 'تأیید شد');
        setSyncChip(false, 'اتصال کامل شد');
        show('stateDone');
      } catch (e) {
        approveBtn.disabled = false;
        if (cancelBtn) cancelBtn.disabled = false;
        if (confirmWait) confirmWait.hidden = true;
        if (e.status === 410) {
          setConn('down', 'کد منقضی');
          show('stateInvalid');
        } else {
          setConn('down', 'خطا در تأیید');
          toast(e.message || 'تأیید ممکن نشد', true);
        }
      }
    });

    cancelBtn?.addEventListener('click', async () => {
      if (approveBtn) approveBtn.disabled = true;
      cancelBtn.disabled = true;
      try { await post('/qr/cancel', { code }); } catch { /* already dead */ }
      setConn('down', 'لغو شد');
      setSyncChip(false, 'لغو شد');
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
    loadServerTelemetry().then((status) => showAuthFailureIfPresent(status));
    if (code) phoneFlow();
    else desktopFlow();
  });
})();
