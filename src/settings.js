/* Shared defaults and validation for the extension pages, the service worker and content scripts. */
(function (root) {
  'use strict';
  var DEFAULTS = { ads: true, web: true, drops: true, intervalMin: 15 };
  var INTERVALS = [5, 10, 15, 30, 60];

  function clean(s) {
    s = s && typeof s === 'object' ? s : {};
    return {
      ads: typeof s.ads === 'boolean' ? s.ads : DEFAULTS.ads,
      web: typeof s.web === 'boolean' ? s.web : DEFAULTS.web,
      drops: typeof s.drops === 'boolean' ? s.drops : DEFAULTS.drops,
      intervalMin: INTERVALS.indexOf(s.intervalMin) !== -1 ? s.intervalMin : DEFAULTS.intervalMin
    };
  }

  var api = { DEFAULTS: DEFAULTS, INTERVALS: INTERVALS, clean: clean };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.TSBSettings = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
