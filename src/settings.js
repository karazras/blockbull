/* Shared defaults and validation for the extension pages, the service worker and content scripts. */
(function (root) {
  'use strict';
  // Filter list groups (one declarativeNetRequest ruleset each, see scripts/build-rules.js) and
  // whether they start switched on. Annoyance lists can hide things people want, so they start off.
  var LISTS = { ads: true, privacy: true, peterlowe: true, malware: true, cookies: false, annoyances: false };
  var LIST_IDS = Object.keys(LISTS);
  var DEFAULTS = { ads: true, web: true, drops: true, intervalMin: 15, lists: LISTS };
  var INTERVALS = [5, 10, 15, 30, 60];
  var MAX_USER_FILTERS = 100000; // characters in "My filters"

  function cleanLists(l) {
    l = l && typeof l === 'object' ? l : {};
    var out = {};
    LIST_IDS.forEach(function (id) { out[id] = typeof l[id] === 'boolean' ? l[id] : LISTS[id]; });
    return out;
  }

  function clean(s) {
    s = s && typeof s === 'object' ? s : {};
    return {
      ads: typeof s.ads === 'boolean' ? s.ads : DEFAULTS.ads,
      web: typeof s.web === 'boolean' ? s.web : DEFAULTS.web,
      drops: typeof s.drops === 'boolean' ? s.drops : DEFAULTS.drops,
      intervalMin: INTERVALS.indexOf(s.intervalMin) !== -1 ? s.intervalMin : DEFAULTS.intervalMin,
      lists: cleanLists(s.lists)
    };
  }

  function enabledLists(s) {
    var l = clean(s).lists;
    return LIST_IDS.filter(function (id) { return l[id]; });
  }

  function cleanUserFilters(text) {
    return typeof text === 'string' ? text.slice(0, MAX_USER_FILTERS) : '';
  }

  var api = {
    DEFAULTS: DEFAULTS, INTERVALS: INTERVALS, LIST_IDS: LIST_IDS, MAX_USER_FILTERS: MAX_USER_FILTERS,
    clean: clean, enabledLists: enabledLists, cleanUserFilters: cleanUserFilters
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.TSBSettings = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
