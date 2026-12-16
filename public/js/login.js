(() => {
  'use strict';
  const { $, el, api, toast, avatarNode, formatKickOAuthFailure } = window.PB;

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

  async function initActiveSession() {
    const box = $('#loginActiveSession');
    const methods = $('#loginMethodsWrap');
    const toggleBtn = $('#loginToggleOther');
    if (!box || !methods) return;

    if (toggleBtn) {
      toggleBtn.addEventListener('click', () => {
        const nextHidden = !methods.hidden;
        methods.hidden = nextHidden;
        toggleBtn.setAttribute('aria-expanded', String(!nextHidden));
        toggleBtn.textContent = nextHidden ? 'ورود با حساب یا روش دیگر' : 'بستن روش‌های دیگر';
      });
    }

    try {
      const res = await fetch('/api/me?optional=1', { credentials: 'same-origin', cache: 'no-store' });
      if (!res.ok) return;
      const me = await res.json().catch(() => null);
      if (!me?.authenticated || !me?.channel?.slug) return;

      const slug = me.channel.slug;
      const avWrap = $('#loginActiveAvatar');
      if (avWrap) {
        avWrap.replaceChildren(avatarNode(me.avatar_url || me.own_channel?.avatar_url, slug, 'user-avatar lg'));
      }
      const slugEl = $('#loginActiveSlug');
      if (slugEl) slugEl.textContent = `@${slug}`;

      const roleEl = $('#loginActiveRole');
      if (roleEl) roleEl.textContent = me.role === 'moderator' ? 'مادریتور' : 'استریمر';

      const modLink = $('#loginModLink');
      if (modLink) {
        const hasMod = me.role === 'moderator' || (Array.isArray(me.moderator_channels) && me.moderator_channels.length > 0);
        modLink.hidden = !hasMod;
      }

      const logoutBtn = $('#loginLogoutBtn');
      if (logoutBtn) {
        logoutBtn.addEventListener('click', async () => {
          logoutBtn.disabled = true;
          try {
            await api('/logout', { method: 'POST' });
            box.hidden = true;
            methods.hidden = false;
            document.querySelector('.user-pill')?.remove();
            toast('خروج از حساب انجام شد');
          } catch (err) {
            toast(err.message || 'خطا در خروج از حساب', true);
          } finally {
            logoutBtn.disabled = false;
          }
        });
      }

      box.hidden = false;
      methods.hidden = true;
      if (toggleBtn) toggleBtn.setAttribute('aria-expanded', 'false');
    } catch {
      /* guest user */
    }
  }

  const params = new URLSearchParams(location.search);
  if (params.get('auth') === 'failed') {
    showLoginError(params.get('failure')).catch(() => {
      const box = $('#loginError');
      if (box) {
        box.hidden = false;
        box.replaceChildren(el('span', 'grow', 'ورود با حساب استریم ناموفق بود؛ دوباره تلاش کنید.'));
      }
    });
  }

  initActiveSession();
})();
