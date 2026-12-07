// Kick sends emotes as inline tokens inside the message content: [emote:<numeric id>:<name>].
// Images live on Kick's own CDN at https://files.kick.com/emotes/<id>/fullsize (no auth needed).
// The id is digits only (1-20), so the URL can never be steered by chat text.
(function () {
  'use strict';
  var EMOTE_RE = /\[emote:(\d{1,20}):([^\[\]:\s]{1,100})\]/g;

  function emoteSegments(text) {
    var out = [];
    var last = 0;
    var m;
    EMOTE_RE.lastIndex = 0;
    while ((m = EMOTE_RE.exec(String(text || '')))) {
      if (m.index > last) out.push({ text: String(text).slice(last, m.index) });
      out.push({ emote: { id: m[1], name: m[2] } });
      last = m.index + m[0].length;
    }
    if (last < String(text || '').length) out.push({ text: String(text).slice(last) });
    return out;
  }

  function emoteUrl(id) {
    return 'https://files.kick.com/emotes/' + id + '/fullsize';
  }

  var api = { emoteSegments, emoteUrl };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else {
    window.PB = window.PB || {};
    window.PB.emoteSegments = emoteSegments;
    window.PB.emoteUrl = emoteUrl;
  }
})();
