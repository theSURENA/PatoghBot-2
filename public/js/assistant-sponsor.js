const img = document.querySelector('img'),
  label = document.querySelector('strong'),
  link = document.querySelector('a'),
  clock = document.querySelector('time');
let start;
async function sync() {
  let x;
  try {
    x = await (
      await fetch('/api/assistant/sponsor', { cache: 'no-store', signal: AbortSignal.timeout(3500) })
    ).json();
  } catch {}
  label.textContent = x?.title || '';
  img.hidden = !x?.logo;
  if (x?.logo && img.src !== x.logo) img.src = x.logo;
  link.textContent = x?.link || '';
  if (x?.link) link.href = x.link;
  else link.removeAttribute('href');
  start = x?.start;
  tick();
  setTimeout(sync, 2500);
}
function tick() {
  clock.textContent = start ? new Date(Math.max(0, Date.now() - start)).toISOString().slice(11, 19) : '';
}
setInterval(tick, 1000);
sync();
