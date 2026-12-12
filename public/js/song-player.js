// Song player Browser Source (batch 12). Polls the server with a
// claim heartbeat; only the claim holder plays audio. A second copy
// of this page (or the site player) shows standby instead of doubling.
(() => {
  const token = location.hash.replace(/^#/, '').trim();
  const playerId = `browser-${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`;
  const card = document.getElementById('card');
  const stateEl = document.getElementById('state');
  const ytWrap = document.getElementById('ytWrap');
  let yt = null;
  let ytReady = false;
  let playingId = null; // song row id currently loaded in the iframe
  let claimed = false;

  const showState = (text) => { stateEl.textContent = text || ''; stateEl.hidden = !text; };

  async function api(path, body) {
    const res = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(body || {}),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  }

  window.onYouTubeIframeAPIReady = () => {
    yt = new YT.Player('ytPlayer', {
      width: '640', height: '360',
      playerVars: { autoplay: 0, controls: 0, disablekb: 1, fs: 0, modestbranding: 1, rel: 0, playsinline: 1 },
      events: {
        onReady: () => { ytReady = true; tick(); },
        onStateChange: (e) => {
          if (e.data === YT.PlayerState.ENDED && playingId) ended(false);
        },
        onError: () => { if (playingId) ended(true); },
      },
    });
  };

  async function ended(errored) {
    const songId = playingId;
    playingId = null;
    try { await api('/api/song-player/ended', { player_id: playerId, song_id: songId, error: !!errored }); } catch {}
    tick();
  }

  function render(view) {
    const cur = view.current;
    const cfg = view.settings || {};
    ytWrap.hidden = !cfg.video_visible;
    if (!cur || !claimed) { card.hidden = true; return; }
    if (cfg.show_card) {
      card.hidden = false;
      card.className = `np-card pos-${cfg.card_position || 'bottom-right'}${view.paused ? ' paused' : ''}`;
      document.getElementById('cardThumb').src = cur.thumbnail || '';
      document.getElementById('cardTitle').textContent = cur.title || '';
      document.getElementById('cardMeta').textContent =
        [cur.channel_title, cur.requested_by ? `درخواست @${cur.requested_by}` : ''].filter(Boolean).join(' · ');
    } else card.hidden = true;
  }

  function syncPlayback(view) {
    if (!ytReady || !yt) return;
    const cur = view.current;
    if (!claimed || !cur || !cur.video_id) {
      if (playingId) { try { yt.stopVideo(); } catch {} playingId = null; }
      return;
    }
    if (playingId !== cur.id) {
      playingId = cur.id;
      yt.loadVideoById(cur.video_id);
      yt.setVolume(view.volume ?? 80);
      if (view.paused) setTimeout(() => { try { yt.pauseVideo(); } catch {} }, 600);
      return;
    }
    yt.setVolume(view.volume ?? 80);
    const state = yt.getPlayerState();
    if (view.paused && state === YT.PlayerState.PLAYING) yt.pauseVideo();
    if (!view.paused && state === YT.PlayerState.PAUSED) yt.playVideo();
  }

  async function tick() {
    if (!token) { showState('لینک پخش‌کننده ناقص است؛ لینک کامل را از داشبورد کپی کن.'); return; }
    try {
      const r = await api('/api/song-player/claim', { player_id: playerId });
      claimed = !!r.claimed;
      if (!claimed) {
        showState(r.reason === 'off'
          ? 'پخش آهنگ خاموش است (از داشبورد روشنش کن).'
          : r.reason === 'mode'
            ? 'حالت پخش روی «سایت» است؛ این پخش‌کننده غیرفعال است.'
            : 'پخش‌کننده دیگری فعال است؛ این نسخه در حالت آماده‌باش است.');
      } else showState('');
      render(r.view);
      syncPlayback(r.view);
    } catch {
      claimed = false;
      showState('ارتباط با سرور پاتوق‌بات قطع است؛ در حال تلاش دوباره…');
    }
  }

  setInterval(tick, 4000);
  tick();
  window.addEventListener('beforeunload', () => {
    fetch('/api/song-player/release', {
      method: 'POST', keepalive: true,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ player_id: playerId }),
    }).catch(() => {});
  });
})();
