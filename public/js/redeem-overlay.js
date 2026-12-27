// OBS browser source for channel-points redeem actions (batch 11).
// Same private overlay token as the alerts overlay; polls redeem runs
// and plays them queued (gap between redeems, never overlapping).
(function () {
  const stage = document.getElementById('redeemStage');
  const state = document.getElementById('overlayState');
  const scoped = location.hash.startsWith('#r.');
  const token = location.hash.slice(scoped ? 3 : 1);
  let cursor = null;
  let busy = false;
  let failures = 0;
  let retryAt = 0;
  if (!token) {
    state.textContent = 'پیوند امن اورلی چنل‌پوینت را از داشبورد (بخش چنل‌پوینت) دریافت کنید.';
    state.hidden = false;
    return;
  }
  async function poll(force) {
    if (busy || (!force && Date.now() < retryAt)) return;
    busy = true;
    try {
      const query = new URLSearchParams();
      if (cursor !== null) query.set('redeems', String(cursor));
      const response = await fetch(`/api/overlay/${scoped ? 'redeems' : 'events'}?${query}`, {
        headers: { Authorization: `Bearer ${token}` }, cache: 'no-store',
        signal: AbortSignal.timeout(8000),
      });
      if (!response.ok) throw new Error('اورلی غیرفعال است یا پیوند آن لغو شده');
      const data = await response.json();
      failures = 0; retryAt = 0;
      cursor = data.redeem_cursor;
      state.hidden = true;
      for (const run of data.redeem_runs || []) {
        window.PBRedeem.playQueued(stage, run);
      }
    } catch (error) {
      retryAt = Date.now() + Math.min(15000, 1000 * 2 ** failures++) * (0.7 + Math.random() * 0.6);
      state.textContent = error.name === 'TimeoutError' || error.name === 'AbortError' ? 'اتصال قطع است؛ در حال اتصال دوباره…' : error.message;
      state.hidden = false;
    } finally {
      busy = false;
    }
  }
  poll(true);
  setInterval(poll, 700); // batch 18: was 2500 — redeems must feel instant
  addEventListener('online', () => { failures = 0; poll(true); });
})();
