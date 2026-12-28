// Isolated content script. Arm only on a real click in the top-level Patogh panel.
(() => {
  if (window !== top) return;
  document.documentElement.dataset.patoghRaid = '1';
  let pending;
  document.addEventListener(
    'click',
    (event) => {
      const button = event.target.closest?.('button[data-raid-go]');
      if (!button || !event.isTrusted || button.disabled) return;
      pending = { owner: button.dataset.raidFrom, target: button.dataset.raidGo, at: performance.now() };
    },
    true,
  );
  const reset = () => {
    pending = null;
  };
  window.addEventListener('pagehide', reset);
  window.addEventListener('hashchange', reset);
  window.addEventListener('patogh-raid-cancel', reset);
  window.addEventListener('patogh-raid-run', async (event) => {
    const ref = pending;
    reset();
    const modal = document.querySelector('dialog[open][data-raid-destination]');
    if (
      !ref ||
      !modal ||
      document.hidden ||
      performance.now() - ref.at < 5000 ||
      performance.now() - ref.at > 26000 ||
      modal.dataset.raidDestination !== ref.target ||
      modal.dataset.raidOwner !== ref.owner
    )
      return;
    let state = 'failed';
    try {
      const result = await chrome.runtime.sendMessage({ type: 'raid', owner: ref.owner, target: ref.target });
      if (['submitted', 'manual'].includes(result)) state = result;
    } catch {}
    window.dispatchEvent(new CustomEvent('patogh-raid-result', { detail: state }));
  });
})();
