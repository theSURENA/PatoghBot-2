// A newly opened channel tab is the only recipient. No storage or cookie permissions.
let running = false;
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  const valid = (s) => typeof s === 'string' && /^[a-z0-9_-]{1,60}$/i.test(s);
  if (
    sender.origin !== 'https://patoghbot.ir' ||
    sender.frameId !== 0 ||
    !sender.tab ||
    msg?.type !== 'raid' ||
    !valid(msg.owner) ||
    !valid(msg.target) ||
    msg.owner.toLowerCase() === msg.target.toLowerCase() ||
    running
  )
    return;
  running = true;
  async function submit() {
    const tab = await chrome.tabs.create({
      url: 'https://kick.com/popout/' + msg.owner + '/chat',
      active: true,
    });
    for (let i = 0; i < 35; i++) {
      await new Promise((resolve) => setTimeout(resolve, 300));
      const ready = await chrome.tabs
        .sendMessage(tab.id, { type: 'ready', owner: msg.owner }, { frameId: 0 })
        .catch(() => false);
      if (ready === true) {
        // Never repeat a send, even if the chat tab closes before acknowledging.
        return chrome.tabs.sendMessage(tab.id, msg, { frameId: 0 });
      }
    }
    return 'manual';
  }
  submit()
    .then(reply, () => reply('failed'))
    .finally(() => {
      running = false;
    });
  return true;
});
