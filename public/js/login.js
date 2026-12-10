(() => {
  'use strict';
  const { $, el, formatKickOAuthFailure } = window.PB;

  // If Kick sent the user back with ?auth=failed, show the same full
  // Redirect-URI + stage diagnostics the dashboard shows — no guessing.
  async function showLoginError(failureId) {
    const box = $('#loginError');
    if (!box) return;
    box.hidden = false;
    const statusData = await fetch('/api/status', { cache: 'no-store' }).then((r) => r.json()).catch(() => null);
    const fallbackRedirect = statusData?.kick_callback_url || `${location.origin}/auth/kick/callback`;
    if (!failureId || !/^[a-f0-9]{32}$/i.test(failureId)) {
      box.replaceChildren(formatKickOAuthFailure({
        error_code: 'kick_login_failed',
        fail_stage: 'at_kick_authorize',
        provider_side: true,
        redirect_uri: fallbackRedirect,
      }, fallbackRedirect));
      return;
    }
    try {
      const res = await fetch(`/auth/kick/failure/${encodeURIComponent(failureId)}`, { cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error('missing');
      box.replaceChildren(formatKickOAuthFailure(data, fallbackRedirect));
    } catch {
      box.replaceChildren(formatKickOAuthFailure({
        error_code: 'kick_login_failed',
        fail_stage: 'after_callback_return',
        redirect_uri: fallbackRedirect,
      }, fallbackRedirect));
    }
  }

  const params = new URLSearchParams(location.search);
  if (params.get('auth') === 'failed') {
    showLoginError(params.get('failure')).catch(() => {
      const box = $('#loginError');
      if (box) {
        box.hidden = false;
        box.replaceChildren(el('span', 'grow', 'ورود با Kick ناموفق بود؛ دوباره تلاش کنید.'));
      }
    });
  }
})();
