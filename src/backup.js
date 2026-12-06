/*
 * Settings backup for the settings page: one JSON file with your switches, My filters,
 * sites switched off and per-site settings. Counters are not included.
 * Importing cleans every field the same way the extension cleans its own storage.
 */
(function (root) {
  'use strict';
  var node = typeof module !== 'undefined' && module.exports;
  var S = node ? require('./settings.js') : root.TSBSettings;
  var W = node ? require('./web-rules.js') : root.TSBWeb;
  var R = node ? require('./site-rules.js') : root.TSBSiteRules;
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
      siteRules: R.cleanSiteRules(data.siteRules)
    };
  }

  // -> { settings, userFilters, sitesOff, siteRules } or null when it isn't a BlockBull backup.
  function parseBackup(text) {
    if (typeof text !== 'string' || text.length > MAX_BYTES) return null;
    var obj;
    try { obj = JSON.parse(text); } catch (e) { return null; }
    if (!obj || typeof obj !== 'object' || obj.app !== APP || obj.format !== FORMAT) return null;
    return {
      settings: S.clean(obj.settings),
      userFilters: S.cleanUserFilters(obj.userFilters),
      sitesOff: W.cleanSites(obj.sitesOff),
      siteRules: R.cleanSiteRules(obj.siteRules)
    };
  }

  var api = { MAX_BYTES: MAX_BYTES, makeBackup: makeBackup, parseBackup: parseBackup };
  if (node) module.exports = api;
  else root.BBBackup = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
