/*
 * Settings backup for the settings page: one JSON file with your switches, My filters,
 * sites switched off, per-site settings, the advanced "Everywhere" rules and the addresses of
 * lists added by web address (they are downloaded again on import). Counters are not included.
 * Importing cleans every field the same way the extension cleans its own storage.
 */
(function (root) {
  'use strict';
  var node = typeof module !== 'undefined' && module.exports;
  var S = node ? require('./settings.js') : root.TSBSettings;
  var W = node ? require('./web-rules.js') : root.TSBWeb;
  var R = node ? require('./site-rules.js') : root.TSBSiteRules;
  var C = node ? require('./custom-lists.js') : root.BBCustomLists;
  var APP = 'BlockBull';
  var FORMAT = 1;
  var MAX_BYTES = 1024 * 1024;

  function makeBackup(data, version, now) {
    data = data || {};
    return {
      app: APP,
      format: FORMAT,
      version: String(version || ''),
      exported: (now || new Date()).toISOString(),
      settings: S.clean(data.settings),
      userFilters: S.cleanUserFilters(data.userFilters),
      sitesOff: W.cleanSites(data.sitesOff),
      siteRules: R.cleanSiteRules(data.siteRules),
      globalRules: R.cleanGlobal(data.globalRules),
      customLists: listUrls(data.customLists)
    };
  }

  // ["https://..."] or [{ url }] -> clean addresses
  function listUrls(a) {
    return C.cleanCustomLists((Array.isArray(a) ? a : []).map(function (x) { return typeof x === 'string' ? { url: x } : x; }))
      .map(function (l) { return l.url; });
  }

  // -> { settings, userFilters, sitesOff, siteRules, globalRules, customLists: [url] } or null when it isn't a BlockBull backup.
  function parseBackup(text) {
    if (typeof text !== 'string' || text.length > MAX_BYTES) return null;
    var obj;
    try { obj = JSON.parse(text); } catch (e) { return null; }
    if (!obj || typeof obj !== 'object' || obj.app !== APP || obj.format !== FORMAT) return null;
    // a file (or synced data) can't switch blocking off for a whole ending such as "com" or "co.uk"
    var rules = R.cleanSiteRules(obj.siteRules);
    Object.keys(rules).forEach(function (h) { if (!isSite(h)) delete rules[h]; });
    return {
      settings: S.clean(obj.settings),
      userFilters: S.cleanUserFilters(obj.userFilters),
      sitesOff: W.cleanSites(obj.sitesOff).filter(isSite),
      siteRules: rules,
      globalRules: R.cleanGlobal(obj.globalRules), // older backups have none: clears them
      customLists: listUrls(obj.customLists)
    };
  }

  function isSite(h) { return h.indexOf('.') > 0 && !R.isSuffix(h); }

  var api = { MAX_BYTES: MAX_BYTES, makeBackup: makeBackup, parseBackup: parseBackup };
  if (node) module.exports = api;
  else root.BBBackup = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
