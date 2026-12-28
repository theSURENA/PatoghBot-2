// Act only on the visible empty composer of the requested official popout.
let used = false;
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (
    used ||
    sender.id !== chrome.runtime.id ||
    top !== window ||
    document.hidden ||
    location.pathname.toLowerCase().replace(/\/$/, '') !== '/popout/' + msg.owner?.toLowerCase() + '/chat'
  )
    return;
  const fields = [...document.querySelectorAll('[contenteditable="true"],textarea:not(:disabled)')].filter(
    (el) => el.getClientRects().length,
  );
  const field = fields.length === 1 && fields[0];
  if (msg.type === 'ready') {
    reply(!!field);
    return;
  }
  if (!field || msg.type !== 'raid' || !/^[a-z0-9_-]{1,60}$/i.test(msg.target)) return;
  used = true;
  const command = '/raid ' + msg.target;
  const text = () =>
    String(field.value ?? field.innerText)
      .replace(/[\u200B\uFEFF]/g, '')
      .trim();
  if (text()) {
    reply('manual');
    return;
  }
  field.focus();
  document.execCommand('insertText', false, command);
  setTimeout(() => {
    if (!field.isConnected || document.hidden || text() !== command || document.activeElement !== field)
      return reply('manual');
    field.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Enter',
        code: 'Enter',
        keyCode: 13,
        which: 13,
        bubbles: true,
        cancelable: true,
      }),
    );
    setTimeout(() => reply(!text() ? 'submitted' : 'manual'), 500);
  }, 350);
  return true;
});
