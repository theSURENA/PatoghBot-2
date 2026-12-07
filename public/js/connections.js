(function () {
  const { $, $$, el } = PB;
  const MODE_KEY = 'pb_conn_mode';
  let mode = localStorage.getItem(MODE_KEY) === 'demo' ? 'demo' : 'live';
  let real = null;

  function setStatus(id, state, text) {
    const node = $(id);
    if (!node) return;
    node.className = `status ${state}`;
    node.lastElementChild.textContent = text;
  }

  function renderDonofaForm() {
    const target = $('#donofaAction');
    target.replaceChildren();
    const form = el('form', 'stack');
    form.autocomplete = 'off';
    const label = el('label', '', 'کلید API حساب Donofa خودتان');
    const input = el('input');
    input.id = 'donofaApiKey';
    label.htmlFor = input.id;
    input.type = 'password';
    input.name = 'donofa-api-key';
    input.autocomplete = 'new-password';
    input.placeholder = 'کلید فقط هنگام ثبت دریافت می‌شود';
    input.required = true;
    const submit = el('button', 'btn sm', 'ذخیره کلید');
    submit.type = 'submit';
    form.append(label, input, submit);
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      submit.disabled = true;
      try {
        await PB.api('/donofa/key', { method: 'POST', body: { api_key: input.value.trim() } });
        PB.toast('کلید Donofa ذخیره و بررسی شد');
        await load();
      } catch (e) {
        submit.disabled = false;
        PB.toast(e.message, true);
      }
    });
    target.append(form);
    if (real?.me?.donofa_ready) {
      const cancel = el('button', 'btn sm ghost', 'لغو تعویض');
      cancel.type = 'button';
      cancel.addEventListener('click', render);
      target.append(cancel);
    }
  }

  function render() {
    $$('[data-mode]').forEach((b) => b.classList.toggle('on', b.dataset.mode === mode));
    const note = $('#modeNote');
    const kickAction = $('#kickAction');
    const donofaAction = $('#donofaAction');
    const telegramAction = $('#telegramAction');
    kickAction.replaceChildren();
    donofaAction.replaceChildren();
    telegramAction.replaceChildren();

    if (mode === 'demo') {
      note.hidden = false;
      note.textContent = 'حالت نمایشی: هیچ اتصالی ساخته یا آزمایش نمی‌شود و فقط طرح صفحه دیده می‌شود.';
      setStatus('#kickStatus', '', 'نمایشی: وصل نیست');
      setStatus('#donofaStatus', '', 'نمایشی: وصل نیست');
      setStatus('#telegramStatus', '', 'نمایشی: وصل نیست');
      const b = el('button', 'btn sm ghost', 'ورود با Kick');
      b.type = 'button';
      b.disabled = true;
      kickAction.append(b);
      return;
    }

    note.hidden = true;
    const status = real?.status || {};
    const me = real?.me || null;
    const isMod = me?.role === 'moderator';

    if (!status.kick_ready) setStatus('#kickStatus', '', 'کلید Kick روی سرور تنظیم نشده');
    else if (me) setStatus('#kickStatus', 'ok', `وصل است: ${me.channel.slug}`);
    else setStatus('#kickStatus', '', 'وصل نشده');

    // A streamer connected before moderation:ban / moderation:chat_message:manage
    // existed has a token without those scopes. Say so plainly, with the
    // one-tap fix, instead of failing silently when they try to ban or delete.
    const scopeNotice = $('#scopeNotice');
    if (scopeNotice) {
      scopeNotice.replaceChildren();
      const needBan = me?.role === 'owner' && me.moderation_ban_ready === false;
      const needDelete = me?.role === 'owner' && !!me.bot && me.moderation_delete_ready === false;
      scopeNotice.hidden = !needBan && !needDelete;
      if (needBan) {
        scopeNotice.append(document.createTextNode('اتصال Kick شما اجازه‌ی بن و تایم‌اوت ندارد؛ برای فعال شدن، یک بار دیگر با Kick وارد شوید. '));
        const a = el('a', 'btn sm', 'ورود دوباره با Kick');
        a.href = '/auth/kick/start?role=streamer';
        scopeNotice.append(a);
      }
      if (needDelete) {
        scopeNotice.append(document.createTextNode(' حساب ربات اجازه‌ی حذف پیام ندارد؛ حساب ربات را دوباره متصل کنید. '));
        const b = el('a', 'btn sm ghost', 'اتصال دوباره‌ی حساب ربات');
        b.href = '/auth/kick/start?role=bot';
        scopeNotice.append(b);
      }
    }

    if (me) {
      const a = el('a', 'btn sm ghost', 'باز کردن داشبورد');
      a.href = '/dashboard.html';
      kickAction.append(a);
    } else {
      const a = el('a', 'btn sm kick', 'ورود با Kick');
      a.href = '/auth/kick/start?role=streamer';
      const b = el('a', 'btn sm ghost', 'ورود پایه');
      b.href = '/auth/kick/start?role=streamer&scope=basic';
      kickAction.append(a, b);
    }

    const cbUrl = status.kick_callback_url || `${location.origin}/auth/kick/callback`;
    const whUrl = status.kick_webhook_url || `${location.origin}/webhooks/kick`;
    const scopesTxt = status.kick_scopes || 'user:read channel:read channel:write chat:write events:subscribe moderation:chat_message:manage moderation:ban';
    if ($('#kickCallbackUrl')) $('#kickCallbackUrl').textContent = cbUrl;
    if ($('#kickWebhookUrl')) $('#kickWebhookUrl').textContent = whUrl;
    if ($('#kickScopesList')) $('#kickScopesList').textContent = scopesTxt;
    if ($('#copyCallbackUrl')) $('#copyCallbackUrl').onclick = () => PB.copyText(cbUrl, 'نشانی Redirect URL');
    if ($('#copyWebhookUrl')) $('#copyWebhookUrl').onclick = () => PB.copyText(whUrl, 'نشانی Webhook');
    if ($('#copyKickScopes')) $('#copyKickScopes').onclick = () => PB.copyText(scopesTxt, 'فهرست Scopeها');

    const hasDonofaKey = !!me?.donofa_ready;
    if (isMod) {
      setStatus('#donofaStatus', '', 'تنظیمات Donofa فقط برای صاحب کانال نمایش داده می‌شود');
    } else {
      setStatus('#donofaStatus', hasDonofaKey ? 'ok' : '', me
        ? (hasDonofaKey ? 'کلید Donofa ذخیره شده' : 'کلید Donofa تنظیم نشده')
        : 'برای دیدن وضعیت وارد شوید');
      if (me && hasDonofaKey) {
        const replace = el('button', 'btn sm ghost', 'تعویض کلید');
        replace.type = 'button';
        replace.addEventListener('click', renderDonofaForm);
        const remove = el('button', 'btn sm danger', 'قطع و پاک‌کردن کلید');
        remove.type = 'button';
        remove.addEventListener('click', async () => {
          if (!window.confirm('کلید Donofa این کانال از سرور پاک شود؟')) return;
          try {
            await PB.api('/donofa/key', { method: 'DELETE' });
            await load();
          } catch (e) { PB.toast(e.message, true); }
        });
        const row = el('div', 'row');
        row.append(replace, remove);
        donofaAction.append(row);
      } else if (me) {
        renderDonofaForm();
      }
    }

    const wiz = $('#modWizard');
    wiz.hidden = !me || isMod;
    if (me && !isMod) {
      const showMod = (st, text) => setStatus('#modStatus', st, text);
      const stored = me.settings?.bot_mod_status;
      if (stored === 'verified') showMod('ok', 'ربات ماد است و وصل است');
      else if (stored === 'not_mod') showMod('', 'ربات هنوز ماد نیست؛ /mod را بزنید و دوباره بررسی کنید');
      else if (stored === 'unknown') showMod('', 'وضعیت ماد خوانده نشد؛ اگر /mod را زده‌اید، ربات وصل است');
      else showMod('', 'هنوز بررسی نشده');
      $('#modNote').textContent = me.settings?.bot_verified_at
        ? `آخرین بررسی: ${new Date(me.settings.bot_verified_at).toLocaleString('fa-IR')}` : '';
      $('#modCopy').onclick = async () => {
        const copied = await PB.copyText('/mod PatoghKickBot', 'دستور ماد');
        if (!copied) {
          const c = $('#modCmd');
          const r = document.createRange();
          r.selectNodeContents(c);
          const sel = getSelection();
          sel.removeAllRanges();
          sel.addRange(r);
        }
      };
      $('#modVerify').onclick = async () => {
        const b = $('#modVerify');
        b.disabled = true;
        showMod('', 'در حال بررسی…');
        try {
          const v = await PB.api('/connection/verify', { method: 'POST' });
          if (v.mod_status === 'verified') showMod('ok', 'ربات ماد است و وصل است');
          else if (v.mod_status === 'not_mod') showMod('', 'ربات هنوز ماد نیست؛ /mod را در چت بزنید و دوباره بررسی کنید');
          else showMod('', 'نتوانستم وضعیت ماد را از Kick بخوانم؛ اگر /mod را زده‌اید، ربات وصل است');
          $('#modNote').textContent = `آخرین بررسی: ${new Date(v.checked_at).toLocaleString('fa-IR')}`
            + (v.bot_connected ? '' : ' — حساب ربات هنوز وصل نیست')
            + (v.subscriptions_ok ? '' : ' — اشتراک وب‌هوک کامل نیست');
        } catch (e) { PB.toast(e.message, true); showMod('', 'بررسی ممکن نشد'); }
        finally { b.disabled = false; }
      };
    }

    setStatus('#telegramStatus', status.telegram_ready ? 'ok' : '', status.telegram_ready ? 'توکن ربات تنظیم شده' : 'توکن ربات تنظیم نشده');
    const tg = real?.tg || null;
    if (status.telegram_ready && me) {
      setStatus('#telegramStatus', tg?.linked ? 'ok' : '', tg?.linked ? 'این کانال به تلگرام وصل است' : 'هنوز به تلگرام وصل نشده');
    }
    if (status.telegram_ready && me && !isMod) {
      const b = el('button', 'btn sm', tg?.linked ? 'اتصال دوباره به تلگرام' : 'اتصال تلگرام');
      b.type = 'button';
      b.addEventListener('click', () => {
        PB.api('/telegram/link', { method: 'POST' })
          .then((d) => { location.href = d.url; })
          .catch((e) => PB.toast(e.message, true));
      });
      telegramAction.append(b);
    }

    const api = $('#apiStatus');
    api.className = `status ${status.ok ? 'ok' : 'bad'}`;
    api.lastElementChild.textContent = status.ok ? 'API متصل است' : 'API در دسترس نیست';
  }

  async function load() {
    const status = await fetch('/api/status', { cache: 'no-store' })
      .then((r) => r.json())
      .catch(() => null);
    let me = null;
    let tg = null;
    try {
      me = await PB.api('/me');
      tg = await PB.api('/telegram');
    } catch (_) {
      me = null;
    }
    real = { status: status || {}, me, tg };
    render();
  }

  $$('[data-mode]').forEach((b) => b.addEventListener('click', () => {
    mode = b.dataset.mode === 'demo' ? 'demo' : 'live';
    localStorage.setItem(MODE_KEY, mode);
    if (mode === 'live' && !real) load();
    else render();
  }));

  if (mode === 'live') load();
  else render();
})();