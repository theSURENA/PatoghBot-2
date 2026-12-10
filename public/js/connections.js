(function () {
  const { $, $$, el, freshnessText, toFa, ring } = PB;
  const MODE_KEY = 'pb_conn_mode';
  let mode = localStorage.getItem(MODE_KEY) === 'demo' ? 'demo' : 'live';
  let real = null;
  let tgPollTimer = 0;

  function stopTgPoll() {
    if (tgPollTimer) {
      clearInterval(tgPollTimer);
      tgPollTimer = 0;
    }
  }

  function startTgPoll() {
    stopTgPoll();
    let ticks = 0;
    tgPollTimer = setInterval(async () => {
      ticks += 1;
      if (ticks > 60 || mode === 'demo') {
        stopTgPoll();
        return;
      }
      try {
        const res = await PB.api('/telegram');
        if (res?.linked) {
          stopTgPoll();
          PB.toast('تلگرام با موفقیت متصل شد!');
          await load();
        }
      } catch { /* ignore transient poll errors */ }
    }, 2500);
  }

  function setStatus(id, state, text) {
    const node = $(id);
    if (!node) return;
    node.className = `status ${state}`.trim();
    node.lastElementChild.textContent = text;
  }

  function checkedLabel(ts, fallback = 'هنوز بررسی نشده') {
    if (!ts) return `آخرین بررسی: ${fallback}`;
    return `آخرین بررسی: ${toFa(new Date(Number(ts)).toLocaleString('fa-IR'))}`;
  }

  function renderWizard(setup) {
    const stepsBox = $('#wizSteps');
    const summary = $('#wizSummary');
    const nextWrap = $('#wizNextWrap');
    const pctEl = $('#wizPct');
    const bar = $('#wizRingBar');
    if (!stepsBox || !summary || !nextWrap) return;

    stepsBox.replaceChildren();
    nextWrap.replaceChildren();

    const data = setup || {
      percent: 0,
      completedCount: 0,
      totalCount: 4,
      complete: false,
      nextStep: { id: 'kick_login', title: 'ورود با Kick', href: '/auth/kick/start?role=streamer', cta: 'ورود با Kick' },
      steps: [
        { id: 'kick_login', step: 1, title: 'ورود و اتصال کانال Kick', desc: 'اتصال حساب استریمر با OAuth رسمی Kick.', done: false, status: 'pending', href: '/auth/kick/start?role=streamer', cta: 'ورود با Kick' },
        { id: 'bot_mod', step: 2, title: 'مادریتور کردن PATOGHbot', desc: 'ارسال \u2066/mod PATOGHbot\u2069 در چت کانال.', done: false, status: 'pending', href: '#bot-mod', cta: 'راهنمای ماد' },
        { id: 'telegram', step: 3, title: 'اتصال تلگرام', desc: 'لینک چت خصوصی یا گروه و پیام آزمایشی.', done: false, status: 'pending', href: '#telegram', cta: 'اتصال تلگرام' },
        { id: 'donofa', step: 4, title: 'ثبت کلید Donofa', desc: 'نمایش هدف دونیت و برترین حامیان.', done: false, status: 'pending', href: '#donofa', cta: 'ثبت کلید' },
      ],
    };

    const pct = Number(data.percent) || 0;
    if (pctEl) pctEl.textContent = `${toFa(pct)}٪`;
    ring(bar, pct);
    summary.textContent = data.complete
      ? 'همه ۴ مرحله راه‌اندازی با موفقیت کامل شده‌اند!'
      : `${toFa(data.completedCount)} از ${toFa(data.totalCount)} مرحله کامل شده — گام بعدی: ${data.nextStep?.title || ''}`;

    if (data.nextStep && mode !== 'demo') {
      const a = el('a', 'btn sm', data.nextStep.cta || 'انجام گام بعدی');
      a.href = data.nextStep.href || '#kick-connect';
      nextWrap.append(a);
    } else if (data.complete) {
      const a = el('a', 'btn sm kick', 'باز کردن کاکپیت زنده');
      a.href = '/cockpit.html';
      nextWrap.append(a);
    }

    (data.steps || []).forEach((st) => {
      const cls = ['wiz-step'];
      if (st.done) cls.push('done');
      else if (st.status === 'warn') cls.push('warn');
      const card = el('div', cls.join(' '));
      const top = el('div', 'wiz-step-top');
      top.append(
        el('span', 'wiz-num num', st.done ? '✓' : toFa(st.step)),
        el('span', `status ${st.done ? 'ok' : (st.status === 'warn' ? 'retry' : '')}`, st.done ? 'کامل شده' : (st.status === 'warn' ? 'نیازمند اقدام' : 'در انتظار')),
      );
      card.append(top, el('h4', '', st.title), el('p', 'muted', st.desc));
      if (!st.done && mode !== 'demo' && st.href) {
        const jump = el('a', 'btn sm ghost', st.cta || 'شروع این مرحله');
        jump.href = st.href.replace('/connections.html', '');
        card.append(jump);
      }
      stepsBox.append(card);
    });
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
    input.placeholder = 'کلید پس از ثبت نمایش داده نمی‌شود';
    input.required = true;
    const submit = el('button', 'btn sm', 'ذخیره و همگام‌سازی فوری');
    submit.type = 'submit';
    form.append(label, input, submit);
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      submit.disabled = true;
      submit.textContent = 'در حال بررسی و همگام‌سازی…';
      try {
        await PB.api('/donofa/key', { method: 'PUT', body: { api_key: input.value.trim() } });
        PB.toast('کلید Donofa ذخیره و همگام‌سازی شد');
        await load();
      } catch (e) {
        submit.disabled = false;
        submit.textContent = 'ذخیره و همگام‌سازی فوری';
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
    if ($('#telegramLinkBox')) $('#telegramLinkBox').hidden = true;
    if ($('#telegramErrNote')) $('#telegramErrNote').hidden = true;

    if (mode === 'demo') {
      note.hidden = false;
      note.textContent = 'حالت نمایشی: هیچ اتصالی ساخته یا تغییر داده نمی‌شود و فقط ساختار صفحه را می‌بینید.';
      renderWizard({
        percent: 75,
        completedCount: 3,
        totalCount: 4,
        complete: false,
        nextStep: { id: 'telegram', title: 'اتصال تلگرام', href: '#telegram', cta: 'پیش‌نمایش' },
        steps: [
          { step: 1, title: 'ورود و اتصال کانال Kick', desc: 'حساب PatoghDemo متصل است.', done: true, status: 'done' },
          { step: 2, title: 'مادریتور کردن PATOGHbot', desc: 'دستور \u2066/mod PATOGHbot\u2069 تأیید شد.', done: true, status: 'done' },
          { step: 3, title: 'اتصال تلگرام', desc: 'لینک چت خصوصی یا گروه آماده است.', done: false, status: 'pending' },
          { step: 4, title: 'ثبت کلید Donofa', desc: 'دونیت‌ها و هدف دونوفا همگام است.', done: true, status: 'done' },
        ],
      });
      setStatus('#kickStatus', 'ok', 'نمایشی: PatoghDemo');
      setStatus('#modStatus', 'ok', 'نمایشی: مادریتور است');
      setStatus('#donofaStatus', 'ok', 'نمایشی: وصل');
      setStatus('#telegramStatus', '', 'نمایشی: متصل نشده');
      if ($('#donofaSyncNote')) $('#donofaSyncNote').textContent = 'آخرین بررسی: حالت نمایشی';
      const b = el('button', 'btn sm ghost', 'ورود با Kick (در حالت زنده)');
      b.type = 'button';
      b.disabled = true;
      kickAction.append(b);
      return;
    }

    note.hidden = true;
    const status = real?.status || {};
    const me = real?.me || null;
    const isMod = me?.role === 'moderator';

    if (me && !isMod && real?.setup) {
      renderWizard(real.setup);
    } else {
      renderWizard(null);
    }

    if (!status.kick_ready) setStatus('#kickStatus', 'bad', 'کلید Kick روی سرور تنظیم نشده');
    else if (me) setStatus('#kickStatus', 'ok', `متصل: ${me.channel.slug}`);
    else setStatus('#kickStatus', '', 'قطع / وارد نشده');

    if ($('#kickCheckedNote')) {
      $('#kickCheckedNote').textContent = checkedLabel(status.server_time || Date.now());
    }

    const scopeNotice = $('#scopeNotice');
    if (scopeNotice) {
      scopeNotice.replaceChildren();
      const needBan = me?.role === 'owner' && me.moderation_ban_ready === false;
      const needDelete = me?.role === 'owner' && !!me.bot && me.moderation_delete_ready === false;
      scopeNotice.hidden = !needBan && !needDelete;
      scopeNotice.className = 'notice u-mt10';
      if (needBan) {
        scopeNotice.append(document.createTextNode('برای بن و تایم‌اوت مستقیم از کاکپیت، ابتدا «moderation:ban» را در اپ Kick فعال کرده و با دسترسی مادریشن وارد شوید. '));
        const a = el('a', 'btn sm', 'اتصال با دسترسی مادریشن');
        a.href = '/auth/kick/start?role=streamer&scope=moderation';
        scopeNotice.append(a);
      }
      if (needDelete) {
        scopeNotice.append(document.createTextNode(' برای حذف پیام توسط ربات، حساب ربات را با دسترسی مادریشن متصل کنید. '));
        const b = el('a', 'btn sm ghost', 'اتصال ربات با دسترسی مادریشن');
        b.href = '/auth/kick/start?role=bot&scope=moderation';
        scopeNotice.append(b);
      }
    }

    if (me) {
      const a = el('a', 'btn sm ghost', 'باز کردن داشبورد');
      a.href = '/dashboard.html';
      const c = el('a', 'btn sm kick', 'ورود دوباره با Kick');
      c.href = '/auth/kick/start?role=streamer';
      kickAction.append(a, c);
    } else {
      const a = el('a', 'btn sm kick', 'ورود با Kick');
      a.href = '/auth/kick/start?role=streamer';
      const q = el('a', 'btn sm ghost', 'ورود با QR');
      q.href = '/qr.html';
      kickAction.append(a, q);
    }

    // Moderator status & verify
    const modVerifyBtn = $('#modVerify');
    const modCopyBtn = $('#modCopy');
    if (modCopyBtn) {
      modCopyBtn.onclick = async () => {
        const copied = await PB.copyText('/mod PATOGHbot', 'دستور ماد');
        if (!copied) {
          const c = $('#modCmd');
          const r = document.createRange();
          r.selectNodeContents(c);
          const sel = getSelection();
          sel.removeAllRanges();
          sel.addRange(r);
        }
      };
    }

    const modVerifiedBadge = $('#modVerifiedBadge');
    const modGuideWrap = $('#modGuideWrap');
    const applyModVisual = (modStatus) => {
      const ok = modStatus === 'verified';
      if (modVerifiedBadge) modVerifiedBadge.hidden = !ok;
      if (modGuideWrap) modGuideWrap.hidden = ok;
      if (modVerifyBtn) modVerifyBtn.textContent = ok ? 'بررسی دوباره' : 'بررسی وضعیت مادریتور';
    };

    if (!me) {
      setStatus('#modStatus', '', 'ابتدا با Kick وارد شوید');
      $('#modNote').textContent = 'آخرین بررسی: نیازمند ورود استریمر';
      if (modVerifyBtn) modVerifyBtn.disabled = true;
      applyModVisual('unknown');
      const chatTestBtn0 = $('#chatTestBtn');
      if (chatTestBtn0) chatTestBtn0.disabled = true;
      setStatus('#chatLiveStatus', '', 'ابتدا با Kick وارد شوید');
    } else if (isMod) {
      setStatus('#modStatus', 'ok', 'شما با دسترسی مادریتور وارد شده‌اید');
      $('#modNote').textContent = 'بررسی ربات فقط برای صاحب کانال است.';
      if (modVerifyBtn) modVerifyBtn.disabled = true;
      if (modVerifiedBadge) modVerifiedBadge.hidden = true;
      if (modGuideWrap) modGuideWrap.hidden = true;
      const chatTestBtn0 = $('#chatTestBtn');
      if (chatTestBtn0) chatTestBtn0.disabled = true;
    } else {
      if (modVerifyBtn) modVerifyBtn.disabled = false;
      const stored = me.settings?.bot_mod_status;
      if (stored === 'verified') setStatus('#modStatus', 'ok', 'مادریتور تایید شد');
      else if (stored === 'not_mod') setStatus('#modStatus', 'bad', 'مادریتور نیست');
      else setStatus('#modStatus', '', 'بررسی نشده');
      applyModVisual(stored);
      $('#modNote').textContent = checkedLabel(me.settings?.bot_verified_at);

      if (modVerifyBtn) {
        modVerifyBtn.onclick = async () => {
          modVerifyBtn.disabled = true;
          setStatus('#modStatus', 'retry', 'در حال بررسی…');
          try {
            const v = await PB.api('/connection/verify', { method: 'POST', body: { force: true } });
            if (me.settings) me.settings.bot_mod_status = v.mod_status;
            if (v.mod_status === 'verified') {
              setStatus('#modStatus', 'ok', 'مادریتور تایید شد');
              PB.toast('مادریتور تایید شد — PATOGHbot آماده پاسخ‌گویی است');
            } else if (v.mod_status === 'not_mod') {
              setStatus('#modStatus', 'bad', 'مادریتور نیست');
              PB.toast('هنوز /mod PATOGHbot در چت کانال پیدا نشد', true);
            } else {
              setStatus('#modStatus', '', 'بررسی نشد (دوباره تلاش کنید)');
            }
            applyModVisual(v.mod_status);
            $('#modNote').textContent = checkedLabel(v.checked_at)
              + (v.subscriptions_ok ? ' · وب‌هوک فعال' : ' · اشتراک وب‌هوک ناقص');
            real.setup = await PB.api('/setup').catch(() => real.setup);
            renderWizard(real.setup);
          } catch (e) {
            PB.toast(e.message, true);
            setStatus('#modStatus', 'bad', 'خطا در بررسی');
          } finally {
            modVerifyBtn.disabled = false;
          }
        };
      }

      // §1: live chat-connection status + proof-of-connection test message
      const chatTestBtn = $('#chatTestBtn');
      const refreshChatStatus = async () => {
        const node = $('#chatLiveStatus');
        if (!node) return;
        try {
          const cs = await PB.api('/chat/status');
          if (cs.mod_status === 'verified') {
            setStatus('#modStatus', 'ok', 'مادریتور تایید شد');
            applyModVisual('verified');
            if (me.settings) me.settings.bot_mod_status = 'verified';
          }
          if (!cs.bot_connected) setStatus('#chatLiveStatus', 'bad', 'حساب ربات متصل نیست');
          else if (cs.listening) setStatus('#chatLiveStatus', 'ok', 'در چت هستم');
          else setStatus('#chatLiveStatus', 'retry', 'شنود چت وصل نیست — دوباره بررسی کنید');
        } catch {
          setStatus('#chatLiveStatus', '', 'وضعیت چت مشخص نشد');
        }
      };
      if (chatTestBtn) {
        chatTestBtn.onclick = async () => {
          chatTestBtn.disabled = true;
          try {
            const r = await PB.api('/chat/test', { method: 'POST' });
            PB.toast('پیام تست در چت فرستاده شد — آن را در چت کانال ببینید');
            if (r.mod_status === 'verified') {
              setStatus('#modStatus', 'ok', 'مادریتور تایید شد');
              applyModVisual('verified');
              if (me.settings) me.settings.bot_mod_status = 'verified';
            }
            real.setup = await PB.api('/setup').catch(() => real.setup);
            renderWizard(real.setup);
            await refreshChatStatus();
          } catch (e) {
            PB.toast(e.message, true);
          } finally {
            chatTestBtn.disabled = false;
          }
        };
      }
      refreshChatStatus();

      // §1: manual chatroom id — the server cannot resolve it (Kick's
      // website API 403s datacenter IPs); the streamer reads it from
      // kick.com/api/v2/channels/<slug> in their own browser and pastes it.
      const chatroomInput = $('#chatroomInput');
      const chatroomSaveBtn = $('#chatroomSave');
      const chatroomNote = $('#chatroomNote');
      const chatroomLink = $('#chatroomApiLink');
      const chatSlug = me?.channel?.slug;
      if (chatroomLink && chatSlug) {
        chatroomLink.href = `https://kick.com/api/v2/channels/${encodeURIComponent(chatSlug)}`;
        chatroomLink.textContent = `kick.com/api/v2/channels/${chatSlug}`;
      }
      if (chatroomSaveBtn && (!me || isMod)) chatroomSaveBtn.disabled = true;
      const renderChatroomNote = (cs) => {
        if (!chatroomNote) return;
        const id = cs?.chatroom_id;
        if (id) {
          chatroomNote.textContent = cs.listening && cs.subscribed_rooms > 0
            ? `شناسه چت‌روم: ${id} — شنود چت فعال است`
            : `شناسه چت‌روم: ${id} — ثبت شد، در انتظار اتصال شنود`;
          if (chatroomInput && !chatroomInput.value) chatroomInput.value = String(id);
        } else {
          chatroomNote.textContent = 'شناسه چت‌روم: هنوز ثبت نشده است — بدون آن ربات چت را نمی‌شنود';
        }
      };
      PB.api('/chat/status').then(renderChatroomNote).catch(() => {});
      if (chatroomSaveBtn) {
        chatroomSaveBtn.onclick = async () => {
          const raw = (chatroomInput?.value || '').trim();
          if (!/^\d+$/.test(raw)) { PB.toast('شناسه چت‌روم باید فقط عدد باشد', true); return; }
          chatroomSaveBtn.disabled = true;
          try {
            const r = await PB.api('/chat/chatroom', { method: 'POST', body: { chatroom_id: raw } });
            PB.toast('شناسه چت‌روم ثبت شد — شنود چت وصل می‌شود');
            renderChatroomNote(r);
            await refreshChatStatus();
          } catch (e) {
            PB.toast(e.message, true);
          } finally {
            chatroomSaveBtn.disabled = false;
          }
        };
      }

      // §1 v2 — pairing code: show the one-time code, count down to expiry,
      // and poll chat status while a code is live so the page flips to
      // verified as soon as the code is typed in chat.
      const pairCodeEl = $('#modPairCode');
      const pairTimerEl = $('#modPairTimer');
      const pairNewBtn = $('#modPairNew');
      const pairCopyBtn = $('#modPairCopy');
      let pairCountdown = null;
      let pairPoll = null;
      const fmtRemain = (ms) => {
        const s = Math.max(0, Math.ceil(ms / 1000));
        return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
      };
      const stopPairTimers = () => {
        if (pairCountdown) { clearInterval(pairCountdown); pairCountdown = null; }
        if (pairPoll) { clearInterval(pairPoll); pairPoll = null; }
      };
      const showPairCode = (data) => {
        stopPairTimers();
        if (!data || !data.code) {
          if (pairCodeEl) pairCodeEl.textContent = '—';
          if (pairTimerEl) pairTimerEl.textContent = data?.expired ? 'کد قبلی منقضی شد — کد تازه بسازید' : 'هنوز کدی ساخته نشده است';
          return;
        }
        if (pairCodeEl) pairCodeEl.textContent = data.code;
        const tick = () => {
          const left = Number(data.expires_at || 0) - Date.now();
          if (left <= 0) {
            stopPairTimers();
            if (pairCodeEl) pairCodeEl.textContent = '—';
            if (pairTimerEl) pairTimerEl.textContent = 'کد منقضی شد — کد تازه بسازید';
            return;
          }
          if (pairTimerEl) pairTimerEl.textContent = `معتبر تا ${fmtRemain(left)} دقیقه دیگر`;
        };
        tick();
        pairCountdown = setInterval(tick, 1000);
        pairPoll = setInterval(async () => {
          try {
            const cs = await PB.api('/chat/status');
            if (cs.mod_status === 'verified') {
              stopPairTimers();
              setStatus('#modStatus', 'ok', 'مادریتور تایید شد');
              applyModVisual('verified');
              if (me.settings) me.settings.bot_mod_status = 'verified';
              PB.toast('مادریتور با کد جفت‌سازی تایید شد');
              real.setup = await PB.api('/setup').catch(() => real.setup);
              renderWizard(real.setup);
            }
          } catch { /* keep polling; the next tick retries */ }
        }, 15000);
      };
      if (pairNewBtn) {
        pairNewBtn.onclick = async () => {
          pairNewBtn.disabled = true;
          try {
            showPairCode(await PB.api('/mod-code', { method: 'POST' }));
          } catch (e) {
            PB.toast(e.message, true);
          } finally {
            pairNewBtn.disabled = false;
          }
        };
      }
      if (pairCopyBtn) {
        pairCopyBtn.onclick = async () => {
          const code = pairCodeEl ? pairCodeEl.textContent.trim() : '';
          if (!code || code === '—') { PB.toast('اول کد تازه بسازید', true); return; }
          await PB.copyText(code, 'کد جفت‌سازی');
        };
      }
      PB.api('/mod-code').then(showPairCode).catch(() => {
        if (pairTimerEl) pairTimerEl.textContent = 'وضعیت کد مشخص نشد';
      });
    }

    // Redirect & Scope reference card
    const cbUrl = status.kick_callback_url || `${location.origin}/auth/kick/callback`;
    const whUrl = status.kick_webhook_url || `${location.origin}/webhooks/kick`;
    const scopesTxt = status.kick_scopes || 'user:read channel:read channel:write chat:write events:subscribe';
    if ($('#kickCallbackUrl')) $('#kickCallbackUrl').textContent = cbUrl;
    if ($('#kickWebhookUrl')) $('#kickWebhookUrl').textContent = whUrl;
    if ($('#kickScopesList')) $('#kickScopesList').textContent = scopesTxt;
    if ($('#copyCallbackUrl')) $('#copyCallbackUrl').onclick = () => PB.copyText(cbUrl, 'نشانی Redirect URL');
    if ($('#copyWebhookUrl')) $('#copyWebhookUrl').onclick = () => PB.copyText(whUrl, 'نشانی Webhook');
    if ($('#copyKickScopes')) $('#copyKickScopes').onclick = () => PB.copyText(scopesTxt, 'فهرست Scopeها');

    const redirectWarn = $('#redirectWarn');
    if (redirectWarn) {
      redirectWarn.hidden = !status.kick_redirect_override_invalid;
      redirectWarn.textContent = 'هشدار: مقدار KICK_REDIRECT_URI تنظیم‌شده در سرور نامعتبر بود و نادیده گرفته شد؛ نشانی بازگشت فعلی از دامنهٔ همین درخواست ساخته می‌شود.';
    }
    const redirectSourceNote = $('#redirectSourceNote');
    if (redirectSourceNote) {
      redirectSourceNote.textContent = status.kick_redirect_source === 'env'
        ? 'نشانی بازگشت بالا مستقیماً از متغیر KICK_REDIRECT_URI سرور خوانده می‌شود.'
        : 'نشانی بازگشت بالا به شکل زنده از دامنهٔ فعلی مرورگر ساخته می‌شود.';
    }

    // Donofa section
    const hasDonofaKey = !!me?.donofa_ready;
    const dStat = me?.donofa_status || null;
    const dSync = $('#donofaSyncNote');
    if (isMod) {
      setStatus('#donofaStatus', '', 'تنظیمات Donofa فقط برای صاحب کانال نمایش داده می‌شود');
      if (dSync) dSync.textContent = '';
    } else if (!me) {
      setStatus('#donofaStatus', '', 'برای ثبت کلید ابتدا وارد شوید');
      if (dSync) dSync.textContent = 'آخرین بررسی: —';
    } else if (!hasDonofaKey) {
      setStatus('#donofaStatus', '', 'قطع / ثبت نشده');
      if (dSync) dSync.textContent = 'کلید Donofa هنوز ثبت نشده است.';
      renderDonofaForm();
    } else {
      if (dStat?.status === 'disconnected') {
        setStatus('#donofaStatus', 'down', 'قطع');
        if (dSync) dSync.textContent = `${checkedLabel(dStat.last_sync_at)} — ${dStat.error || 'خطای ارتباط با Donofa'}`;
      } else if (dStat?.status === 'reconnecting') {
        setStatus('#donofaStatus', 'retry', 'ناقص / در حال اتصال دوباره');
        if (dSync) dSync.textContent = `${checkedLabel(dStat.last_sync_at)} — در حال دریافت اطلاعات…`;
      } else {
        setStatus('#donofaStatus', 'ok', 'متصل');
        if (dSync) dSync.textContent = dStat?.last_sync_at ? checkedLabel(dStat.last_sync_at) : 'کلید Donofa ثبت و فعال است.';
      }

      const syncNow = el('button', 'btn sm', 'همگام‌سازی فوری');
      syncNow.type = 'button';
      syncNow.addEventListener('click', async () => {
        syncNow.disabled = true;
        try {
          await PB.api('/donofa/sync', { method: 'POST' });
          PB.toast('دونیت‌ها و هدف Donofa همگام‌سازی شدند');
          await load();
        } catch (e) {
          PB.toast(e.message, true);
        } finally {
          syncNow.disabled = false;
        }
      });
      const replace = el('button', 'btn sm ghost', 'تعویض کلید');
      replace.type = 'button';
      replace.addEventListener('click', renderDonofaForm);
      const remove = el('button', 'btn sm danger', 'قطع و پاک‌کردن کلید');
      remove.type = 'button';
      remove.addEventListener('click', async () => {
        if (!window.confirm('کلید Donofa این کانال از سرور پاک شود؟')) return;
        try {
          await PB.api('/donofa/key', { method: 'DELETE' });
          PB.toast('کلید Donofa حذف شد');
          await load();
        } catch (e) { PB.toast(e.message, true); }
      });
      const row = el('div', 'row');
      row.append(syncNow, replace, remove);
      donofaAction.append(row);
    }

    // Telegram section: 1-click connect + live polling + group /start + sendTest + reconnect/unlink
    const tg = real?.tg || null;
    const tgMeta = $('#telegramMetaNote');
    const tgErr = $('#telegramErrNote');
    if (!status.telegram_ready) {
      setStatus('#telegramStatus', 'bad', 'توکن ربات تلگرام روی سرور تنظیم نشده');
      if (tgMeta) tgMeta.textContent = 'متغیر TELEGRAM_BOT_TOKEN در سرور تنظیم نشده است.';
    } else if (!me) {
      setStatus('#telegramStatus', '', 'برای اتصال تلگرام وارد شوید');
    } else if (isMod) {
      setStatus('#telegramStatus', '', 'فقط برای صاحب کانال');
    } else {
      if (tg?.linked) {
        stopTgPoll();
        setStatus('#telegramStatus', 'ok', 'تلگرام متصل است');
        if (tgMeta) tgMeta.textContent = `${checkedLabel(tg.linked_at, 'متصل')} — گزارش استریم و کاکپیت تلگرام فعال است.`;
      } else {
        setStatus('#telegramStatus', '', 'تلگرام متصل نیست');
        if (tgMeta) tgMeta.textContent = 'روی «اتصال به تلگرام» بزنید تا ربات باز شود؛ سپس دکمه Start را در تلگرام بزنید.';
      }

      const connectBtn = el('button', tg?.linked ? 'btn sm ghost' : 'btn lg kick', tg?.linked ? 'اتصال دوباره' : 'اتصال به تلگرام');
      connectBtn.type = 'button';
      connectBtn.addEventListener('click', async () => {
        connectBtn.disabled = true;
        if (tgErr) tgErr.hidden = true;
        try {
          const d = await PB.api('/telegram/link', { method: 'POST' });
          if ($('#telegramLinkBox') && $('#telegramStartCmd')) {
            const cmd = `/start@${d.bot_username || 'PatoghKickBot'} ${d.code || ''}`.trim();
            $('#telegramStartCmd').textContent = cmd;
            $('#telegramLinkBox').hidden = false;
            $('#copyTelegramStart').onclick = () => PB.copyText(cmd, 'دستور اتصال گروه');
          }
          const openLink = el('a', 'btn sm kick tg-open-link', 'ادامه در تلگرام');
          openLink.href = d.url;
          openLink.target = '_blank';
          openLink.rel = 'noopener noreferrer';
          telegramAction.querySelector('.tg-open-link')?.remove();
          telegramAction.prepend(openLink);
          setStatus('#telegramStatus', 'retry', 'در انتظار تایید در تلگرام…');
          if (tgMeta) tgMeta.textContent = 'در تلگرام دکمه Start را بزنید؛ اتصال به‌صورت خودکار اینجا ثبت می‌شود.';
          startTgPoll();
          try { openLink.click(); } catch {}
          PB.toast('ربات تلگرام آماده اتصال است — در تلگرام Start را بزنید.');
        } catch (e) {
          if (tgErr) { tgErr.hidden = false; tgErr.textContent = e.message; }
          PB.toast(e.message, true);
        } finally {
          connectBtn.disabled = false;
        }
      });

      const refreshBtn = el('button', 'btn sm ghost', 'بررسی وضعیت');
      refreshBtn.type = 'button';
      refreshBtn.addEventListener('click', load);

      telegramAction.append(connectBtn);
      if (tg?.linked) {
        const testBtn = el('button', 'btn sm ghost', 'پیام آزمایشی بفرست');
        testBtn.type = 'button';
        testBtn.addEventListener('click', async () => {
          testBtn.disabled = true;
          if (tgErr) tgErr.hidden = true;
          try {
            await PB.api('/telegram/test', { method: 'POST' });
            PB.toast('پیام آزمایشی در تلگرام ارسال شد!');
          } catch (e) {
            if (tgErr) { tgErr.hidden = false; tgErr.textContent = e.message; }
            PB.toast(e.message, true);
          } finally {
            testBtn.disabled = false;
          }
        });
        const unlinkBtn = el('button', 'btn sm danger', 'قطع تلگرام');
        unlinkBtn.type = 'button';
        unlinkBtn.addEventListener('click', async () => {
          stopTgPoll();
          await PB.api('/telegram', { method: 'DELETE' });
          PB.toast('اتصال تلگرام قطع شد');
          await load();
        });
        telegramAction.append(testBtn, unlinkBtn);
      }
      telegramAction.append(refreshBtn);
    }

    const apiNode = $('#apiStatus');
    apiNode.className = `status ${status.ok ? 'ok' : 'bad'}`;
    apiNode.lastElementChild.textContent = status.ok ? 'API متصل است' : 'API در دسترس نیست';
    if ($('#apiMetaNote') && status.server_time) {
      $('#apiMetaNote').textContent = `خوانده‌شده از /api/status · ${freshnessText(status.server_time)}`;
    }
  }

  async function load() {
    const status = await fetch('/api/status', { cache: 'no-store' })
      .then((r) => r.json())
      .catch(() => null);
    let me = null;
    let tg = null;
    let setup = null;
    try {
      me = await PB.api('/me');
      const [tgRes, setupRes] = await Promise.all([
        PB.api('/telegram').catch(() => null),
        me.role === 'owner' ? PB.api('/setup').catch(() => null) : Promise.resolve(null),
      ]);
      tg = tgRes;
      setup = setupRes;
    } catch (_) {
      me = null;
    }
    real = { status: status || {}, me, tg, setup };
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