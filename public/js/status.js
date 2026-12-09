(function () {
  const { $, copyText, toFa } = PB;
  const status = $('#serviceStatus');
  const checkedAt = $('#checkedAt');
  const button = $('#refreshStatus');
  let latestCallback = '';
  let latestWebhook = '';

  function setStatusBadge(el, state, text) {
    if (!el) return;
    el.className = `status ${state}`.trim();
    el.lastElementChild.textContent = text;
  }

  async function check() {
    button.disabled = true;
    setStatusBadge(status, '', 'در حال بررسی…');
    try {
      const response = await fetch('/api/status', { cache: 'no-store' });
      const data = await response.json();
      const ok = response.ok && data.ok === true;
      setStatusBadge(status, ok ? 'ok' : 'bad', ok ? 'API اصلی پاسخ می‌دهد' : 'API اصلی آماده نیست');
      setStatusBadge($('#statusKickReady'), data.kick_ready ? 'ok' : 'bad', data.kick_ready ? 'پیکربندی شده' : 'کلیدها تنظیم نشده');
      setStatusBadge($('#statusTgReady'), data.telegram_ready ? 'ok' : '', data.telegram_ready ? 'توکن تنظیم شده' : 'تنظیم نشده');

      latestCallback = data.kick_callback_url || `${location.origin}/auth/kick/callback`;
      latestWebhook = data.kick_webhook_url || `${location.origin}/webhooks/kick`;
      if ($('#statusCallbackUrl')) $('#statusCallbackUrl').textContent = latestCallback;
      if ($('#statusWebhookUrl')) $('#statusWebhookUrl').textContent = latestWebhook;
      if ($('#statusScopes')) $('#statusScopes').textContent = data.kick_scopes || 'user:read channel:read channel:write chat:write events:subscribe';

      const src = $('#statusRedirectSource');
      if (src) {
        src.textContent = data.kick_redirect_source === 'env'
          ? 'منبع نشانی: متغیر محیطی KICK_REDIRECT_URI روی سرور'
          : 'منبع نشانی: ساخته‌شده خودکار از دامنهٔ فعلی درخواست (origin)';
      }
      const warn = $('#statusRedirectWarn');
      if (warn) {
        warn.hidden = !data.kick_redirect_override_invalid;
        warn.textContent = 'هشدار: مقدار KICK_REDIRECT_URI روی سرور نامعتبر است و نادیده گرفته شد؛ نشانی فعلی از دامنهٔ درخواست ساخته شده است.';
      }
    } catch {
      setStatusBadge(status, 'bad', 'API اصلی در دسترس نیست');
      setStatusBadge($('#statusKickReady'), 'bad', 'نامشخص');
      setStatusBadge($('#statusTgReady'), 'bad', 'نامشخص');
    } finally {
      checkedAt.textContent = `زمان بررسی: ${toFa(new Date().toLocaleString('fa-IR'))}`;
      button.disabled = false;
    }
  }

  $('#copyStatusRedirect')?.addEventListener('click', () => {
    if (latestCallback) copyText(latestCallback, 'نشانی Redirect URI');
  });
  $('#copyStatusWebhook')?.addEventListener('click', () => {
    if (latestWebhook) copyText(latestWebhook, 'نشانی Webhook');
  });
  button.addEventListener('click', check);
  check();
})();
