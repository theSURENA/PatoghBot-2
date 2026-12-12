/* PatoghBot — Yalda (Shab-e Chelleh) homepage theme.
   Seasonal, self-removing: edit the three Tehran-local constants below
   each year. Before Yalda night the banner says «یلدا پیشاپیش مبارک»,
   from Yalda evening it says «یلدا مبارک», and from hideFrom the whole
   theme disappears on its own. Pure date logic is exported for tests. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.PBYalda = api;
  if (typeof document !== 'undefined') api.init();
})(typeof window !== 'undefined' ? window : null, function () {
  'use strict';

  /* Tehran-local wall-clock stamps (YYYY-MM-DDTHH:mm), compared as text. */
  const YALDA = {
    timeZone: 'Asia/Tehran',
    start: '2026-12-10T00:00',      /* theme appears (22 Azar 1405 season run-up) */
    nightStart: '2026-12-21T16:00', /* 30 Azar evening — Yalda night begins */
    hideFrom: '2026-12-23T00:00',   /* 2 Dey — theme removes itself */
  };

  const TEXT = {
    before: 'یلدا پیشاپیش مبارک',
    night: 'یلدا مبارک',
    sub: 'بلندترین شب سال',
  };

  /* Wall-clock stamp of `date` in Tehran, e.g. '2026-12-21T16:00'. */
  function tehranStamp(date) {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: YALDA.timeZone,
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    }).formatToParts(date);
    const get = (type) => parts.find((p) => p.type === type).value;
    return `${get('year')}-${get('month')}-${get('day')}T${get('hour')}:${get('minute')}`;
  }

  /* 'off' | 'before' | 'night' for a Date (defaults to now). */
  function yaldaState(date) {
    const stamp = tehranStamp(date || new Date());
    if (stamp < YALDA.start || stamp >= YALDA.hideFrom) return 'off';
    return stamp < YALDA.nightStart ? 'before' : 'night';
  }

  function yaldaText(state) {
    return TEXT[state] || '';
  }

  function init() {
    const state = yaldaState();
    if (state === 'off') return;
    const title = document.getElementById('yaldaTitle');
    if (title) title.textContent = yaldaText(state);
    document.querySelectorAll('.yalda-only').forEach((node) => node.removeAttribute('hidden'));
    document.body.classList.add('yalda-on');
  }

  return { YALDA, TEXT, tehranStamp, yaldaState, yaldaText, init };
});
