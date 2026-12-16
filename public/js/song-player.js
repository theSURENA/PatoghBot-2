// Song player Browser Source (batch 12). Polls the server with a
// claim heartbeat; only the claim holder plays audio. A second copy
// of this page (or the site player) shows standby instead of doubling.
(() => {
  const token = location.hash.replace(/^#/, '').trim();
  const channel = new URLSearchParams(location.search).get('site');
  const site = !!channel && !token;
  const base = site ? '/api/songs/player/' : '/api/song-player/';
  const headers = {'Content-Type':'application/json'};
  if (!site) headers.Authorization = 'Bearer '+token;
  const start = document.getElementById('start');
  start.onclick = () => {yt.playVideo(); start.hidden=true};
  let busy=false, pendingEnd=null, blocked=false;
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
      headers,
      body: JSON.stringify({...body,channel}),
      signal: AbortSignal.timeout(6500),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  }

  window.onYouTubeIframeAPIReady = () => {
    yt = new YT.Player('ytPlayer', {
      width: '640', height: '360',
      playerVars: { autoplay: 0, controls: site ? 1 : 0, disablekb: 1, fs: 0, modestbranding: 1, rel: 0, playsinline: 1 },
      events: {
        onReady: () => { ytReady = true; tick(); },
        onStateChange: (e) => {
          if (e.data === YT.PlayerState.PLAYING) start.hidden=true;
          if (e.data === YT.PlayerState.ENDED && playingId) ended(false);
        },
        onAutoplayBlocked: () => {start.hidden=false},
        onError: e => {
          if ([2,100,101,150].includes(e.data) && playingId) ended(true);
          else {blocked=true;showState('یوتیوب پخش را نپذیرفت. اتصال را بررسی و پخش‌کننده را تازه کنید.')}
        },
      },
    });
  };

  function ended(error) {
    pendingEnd = {player_id:playerId,song_id:playingId,error};
    playingId=null;
    start.hidden=true;
    void tick();
  }

  function render(view) {
    const cur = view.current;
    const cfg = view.settings || {};
    ytWrap.hidden = !claimed || !cur || (!site && !cfg.video_visible);
    if (!cur || !claimed) { card.hidden = true; return; }
    if (!site && cfg.show_card) {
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
      if (view.paused) yt.pauseVideo();
      return;
    }
    yt.setVolume(view.volume ?? 80);
    const state = yt.getPlayerState();
    if (view.paused && state === YT.PlayerState.PLAYING) yt.pauseVideo();
    if (!view.paused && state === YT.PlayerState.PAUSED) yt.playVideo();
  }

  async function tick() {
    if (!site && !token) return showState('لینک پخش‌کننده ناقص است.');
    if (!ytReady || busy || blocked) return;
    busy=true;
    try {
      if (pendingEnd) {
        await api(base+'ended',pendingEnd);
        pendingEnd=null;
      }
      const r = await api(base+'claim', {player_id:playerId});
      if (pendingEnd) return;
      claimed=!!r.claimed;
      showState(claimed ? '' : r.reason==='other_player' ? 'پخش‌کننده دیگری فعال است.' : 'این خروجی خاموش است.');
      render(r.view);
      syncPlayback(r.view);
    } catch (e) {
      claimed=false;
      syncPlayback({});
      card.hidden=true;
      showState(e.message==='HTTP 401' ? 'لینک یا نشست پخش معتبر نیست.' : 'ارتباط با پخش‌کننده قطع شد. تلاش دوباره…');
    } finally { busy=false; }
  }
  showState('در حال اتصال به یوتیوب…');
  const script=document.createElement('script');
  script.src='https://www.youtube.com/iframe_api';
  const unavailable=()=>{if(!ytReady) showState('اتصال به یوتیوب برقرار نشد. دسترسی را بررسی کنید.')};
  script.onerror=unavailable;
  document.head.append(script);
  setTimeout(unavailable,12000);
  setInterval(tick,2500);
  window.addEventListener('pagehide', () => {
    if (claimed) fetch(base+'release',{method:'POST',keepalive:true,headers,
      body:JSON.stringify({player_id:playerId,channel})}).catch(()=>{});
  });
})();
