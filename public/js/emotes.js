// Kick emotes render in two layers:
//   1. TOKENS — Kick sends emotes as inline tokens inside the message content:
//      [emote:<numeric id>:<name>]. Images live on Kick's own CDN at
//      https://files.kick.com/emotes/<id>/fullsize (no auth needed).
//      The id is digits only (1-20), so the URL can never be steered by chat text.
//   2. BARE NAMES — some clients (mobile / API-sent messages) arrive with the plain
//      emote name in the text and no token. Those are matched whole-word and
//      case-sensitively against the channel+global emote list the cockpit loaded
//      (buildEmoteNameMap), the same way kick.com itself renders a bare name.
//      Token matches always win; a name is only matched as a whole word, so
//      "KEKWs" or "kekw" (wrong case) stay literal text.
(function () {
  'use strict';
  var EMOTE_RE = /\[emote:(\d{1,20}):([^\[\]:\s]{1,100})\]/g;
  var WORD_RE = /[A-Za-z0-9_]+/g;

  function buildEmoteNameMap(emotes) {
    var map = new Map();
    (emotes || []).forEach(function (em) {
      var name = String((em && em.name) || '');
      var id = String((em && em.id) || '');
      if (/^\d{1,20}$/.test(id) && name && !map.has(name)) map.set(name, { id: id, name: name });
    });
    return map;
  }

  // Split a plain-text chunk on whole-word emote names from the map.
  function segmentsWithNames(text, nameMap) {
    var out = [];
    var last = 0;
    var m;
    WORD_RE.lastIndex = 0;
    while ((m = WORD_RE.exec(text))) {
      var hit = nameMap.get(m[0]);
      if (!hit) continue;
      if (m.index > last) out.push({ text: text.slice(last, m.index) });
      out.push({ emote: { id: hit.id, name: hit.name } });
      last = m.index + m[0].length;
    }
    if (last < text.length) out.push({ text: text.slice(last) });
    return out;
  }

  function emoteSegments(text, nameMap) {
    var out = [];
    var str = String(text || '');
    var last = 0;
    var m;
    EMOTE_RE.lastIndex = 0;
    while ((m = EMOTE_RE.exec(str))) {
      if (m.index > last) {
        var chunk = str.slice(last, m.index);
        if (nameMap) out.push.apply(out, segmentsWithNames(chunk, nameMap));
        else out.push({ text: chunk });
      }
      out.push({ emote: { id: m[1], name: m[2] } });
      last = m.index + m[0].length;
    }
    if (last < str.length) {
      var tail = str.slice(last);
      if (nameMap) out.push.apply(out, segmentsWithNames(tail, nameMap));
      else out.push({ text: tail });
    }
    return out;
  }

  function emoteUrl(id) {
    return 'https://files.kick.com/emotes/' + id + '/fullsize';
  }

  var api = { emoteSegments, emoteUrl, buildEmoteNameMap };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else {
    window.PB = window.PB || {};
    window.PB.emoteSegments = emoteSegments;
    window.PB.emoteUrl = emoteUrl;
    window.PB.buildEmoteNameMap = buildEmoteNameMap;
  }
})();
