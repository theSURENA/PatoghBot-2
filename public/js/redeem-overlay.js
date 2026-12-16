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
  if (!token) {
    state.textContent = 'پیوند امن اورلی چنل‌پوینت را از داشبورد (بخش چنل‌پوینت) دریافت کنید.';
    state.hidden = false;
    return;
  }
  async function poll() {
    if (busy) return;
    busy = true;
    try {
      const query = new URLSearchParams();
      if (cursor !== null) query.set('redeems', String(cursor));
      const response = await fetch(`/api/overlay/${scoped ? 'redeems' : 'events'}?${query}`, {
        headers: { Authorization: `Bearer ${token}` }, cache: 'no-store',
      });
      if (!response.ok) throw new Error('اورلی غیرفعال است یا پیوند آن لغو شده');
      const data = await response.json();
      cursor = data.redeem_cursor;
      state.hidden = true;
      for (const run of data.redeem_runs || []) {
        window.PBRedeem.playQueued(stage, run);
      }
    } catch (error) {
      state.textContent = error.message;
      state.hidden = false;
    } finally {
      busy = false;
    }
  }
  poll();
  setInterval(poll, 700); // batch 18: was 2500 — redeems must feel instant
})();
