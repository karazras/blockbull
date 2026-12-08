/* Shared defaults and validation for the extension pages, the service worker and content scripts. */
(function (root) {
  'use strict';
  // Filter list groups (one declarativeNetRequest ruleset each, see scripts/build-rules.js) and
  // whether they start switched on. Annoyance lists can hide things people want, so they start off.
  var LISTS = { ads: true, ublock: true, privacy: true, peterlowe: true, malware: true, urlclean: true, cookies: false, annoyances: false,
    germany: false, france: false, italy: false, portuguese: false, dutch: false, polish: false };
  var LIST_IDS = Object.keys(LISTS);
  // Regional lists, by the browser language that switches them on at install ("es" is already in "ads").
  var REGIONAL = { de: 'germany', fr: 'france', it: 'italy', pt: 'portuguese', nl: 'dutch', pl: 'polish' };
  var REGIONAL_IDS = Object.keys(REGIONAL).map(function (k) { return REGIONAL[k]; });
  var DEFAULTS = { ads: true, coverAds: false, web: true, drops: false, intervalMin: 15, lists: LISTS, advanced: false,
    keepPlaying: true, autoStart: true };
  var TWITCH_SWITCHES = ['keepPlaying', 'autoStart'];
  var INTERVALS = [5, 10, 15, 30, 60];
  var MAX_USER_FILTERS = 100000; // characters in "My filters"
  // Where the "Donate" links of the popup and the settings page go (opened only when clicked).
  // Empty: the links stay hidden.
  var DONATE_URL = 'https://paypal.me/karazras';

  function cleanLists(l) {
    l = l && typeof l === 'object' ? l : {};
    var out = {};
    LIST_IDS.forEach(function (id) { out[id] = typeof l[id] === 'boolean' ? l[id] : LISTS[id]; });
    return out;
  }

  function clean(s) {
    s = s && typeof s === 'object' ? s : {};
    var out = {
      ads: typeof s.ads === 'boolean' ? s.ads : DEFAULTS.ads,
      // a Twitch ad that couldn't be removed: false = let it play, true = cover and mute it
      coverAds: typeof s.coverAds === 'boolean' ? s.coverAds : DEFAULTS.coverAds,
      web: typeof s.web === 'boolean' ? s.web : DEFAULTS.web,
      drops: typeof s.drops === 'boolean' ? s.drops : DEFAULTS.drops,
      intervalMin: INTERVALS.indexOf(s.intervalMin) !== -1 ? s.intervalMin : DEFAULTS.intervalMin,
      advanced: typeof s.advanced === 'boolean' ? s.advanced : DEFAULTS.advanced, // popup grid (uBlock's "advanced user")
      lists: cleanLists(s.lists)
    };
    // Twitch extras: keep playing in a background tab, press "Start watching"
    // on content warnings (the 18+ warning is never accepted for the user)
    TWITCH_SWITCHES.forEach(function (k) { out[k] = typeof s[k] === 'boolean' ? s[k] : DEFAULTS[k]; });
    return out;
  }

  function enabledLists(s) {
    var l = clean(s).lists;
    return LIST_IDS.filter(function (id) { return l[id]; });
  }

  // "pt-BR" -> "portuguese"; null when there is no regional list for that language.
  function listForLanguage(lang) {
    var code = typeof lang === 'string' ? lang.toLowerCase().split(/[-_]/)[0] : '';
    return Object.prototype.hasOwnProperty.call(REGIONAL, code) ? REGIONAL[code] : null;
  }

  function cleanUserFilters(text) {
    return typeof text === 'string' ? text.slice(0, MAX_USER_FILTERS) : '';
  }

  var api = {
    DEFAULTS: DEFAULTS, TWITCH_SWITCHES: TWITCH_SWITCHES, INTERVALS: INTERVALS, LIST_IDS: LIST_IDS, REGIONAL_IDS: REGIONAL_IDS, MAX_USER_FILTERS: MAX_USER_FILTERS, DONATE_URL: DONATE_URL,
    clean: clean, enabledLists: enabledLists, listForLanguage: listForLanguage, cleanUserFilters: cleanUserFilters
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.TSBSettings = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
