const { read, clean, spoiler } = require('./store');
function events(c, list) {
  const { prefs: p, state: s } = read(c);
  if (s.panic) return [];
  return list
    .filter((e) => !(e.type === 'chat_message' && spoiler(p, e.data?.text || '')))
    .map((e) => {
      if (!e.data) return e;
      if (p.review && e.type === 'donation') e.data.message = '';
      if (p.privacy) {
        for (const k of ['message', 'text']) if (e.data[k]) e.data[k] = clean(e.data[k]);
        if (e.data.replyTo?.snippet) e.data.replyTo.snippet = clean(e.data.replyTo.snippet);
        if (e.actor?.username) e.actor.username = clean(e.actor.username);
        if (e.actor?.displayName) e.actor.displayName = clean(e.actor.displayName);
      }
      return e;
    });
}
module.exports = { events };
