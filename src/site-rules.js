/*
 * Per-site switches from the popup's "This site" panel (pure helpers, used by the popup, the
 * settings page, the service worker and the tests). Stored in chrome.storage.local "siteRules":
 *   { "news.example.com": { popups, fonts, media, scripts3p, frames3p, nojs, nocosmetic, block: [domains], allow: [domains] } }
 * The worker turns them into dynamic rules (ids from RULE_BASE) and, for "popups", a page script.
 */
(function (root) {
  'use strict';
  var W = typeof module !== 'undefined' && module.exports ? require('./web-rules.js') : root.TSBWeb;
  var SWITCHES = ['popups', 'fonts', 'media', 'scripts3p', 'frames3p', 'nojs', 'nocosmetic'];
  // "No JavaScript": the browser is told (Content-Security-Policy header) to run no script of the page,
  // as uBlock Origin does. Above every allow rule (lists' "$document" exceptions are 20) so it applies.
  var PRIORITY_NOJS = 29;
  var NOJS_HEADER = [{ header: 'content-security-policy', operation: 'append', value: "script-src 'none'" }];
  var MAX_HOSTS = 500;
  var MAX_DOMAINS = 200;
  var RULE_BASE = 10000;
  // Above list exceptions (10-20) so your choice for a site wins; below "important" list blocks (30).
  var PRIORITY_BLOCK = 25;
  var PRIORITY_ALLOW = 26;
  var SLD = { co: 1, com: 1, net: 1, org: 1, gov: 1, gob: 1, edu: 1, ac: 1, or: 1, ne: 1, go: 1, mil: 1 };
  var has = Object.prototype.hasOwnProperty;

  function cleanDomains(list) {
    if (!Array.isArray(list)) return [];
    var out = [];
    for (var i = 0; i < list.length && out.length < MAX_DOMAINS; i++) {
      var h = W.normalizeHost(list[i]);
      if (h && h.indexOf('.') !== -1 && out.indexOf(h) === -1) out.push(h);
    }
    return out;
  }

  function cleanEntry(e) {
    e = e && typeof e === 'object' ? e : {};
    var out = {};
    SWITCHES.forEach(function (k) { out[k] = e[k] === true; });
    out.block = cleanDomains(e.block);
    out.allow = cleanDomains(e.allow).filter(function (d) { return out.block.indexOf(d) === -1; });
    return out;
  }

  function isEmpty(e) {
    return !e.block.length && !e.allow.length && SWITCHES.every(function (k) { return !e[k]; });
  }

  function cleanSiteRules(obj) {
    var out = {};
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return out;
    var keys = Object.keys(obj);
    for (var i = 0, n = 0; i < keys.length && n < MAX_HOSTS; i++) {
      var host = W.normalizeHost(keys[i]);
      if (!host || has.call(out, host)) continue;
      var e = cleanEntry(obj[keys[i]]);
      if (!isEmpty(e)) { out[host] = e; n++; }
    }
    return out;
  }

  function covers(entry, host) { return host === entry || host.slice(-(entry.length + 1)) === '.' + entry; }

  // Dynamic rules for every site that has its own settings (sites you switched off are skipped:
  // nothing is blocked there anyway). popupHosts get the no-popups page script.
  function compileSiteRules(siteRules, sitesOff) {
    var clean = cleanSiteRules(siteRules);
    var off = W.cleanSites(sitesOff);
    var rules = [], popupHosts = [], id = RULE_BASE;
    function add(priority, type, cond, extra) {
      var action = Object.assign({ type: type }, extra || {});
      rules.push({ id: id++, priority: priority, action: action, condition: cond });
    }
    Object.keys(clean).forEach(function (host) {
      if (off.some(function (s) { return covers(s, host); })) return;
      var e = clean[host];
      var types = [];
      if (e.fonts) types.push('font');
      if (e.media) types.push('media');
      if (types.length) add(PRIORITY_BLOCK, 'block', { initiatorDomains: [host], resourceTypes: types });
      var third = [];
      if (e.scripts3p) third.push('script');
      if (e.frames3p) third.push('sub_frame');
      if (third.length) add(PRIORITY_BLOCK, 'block', { initiatorDomains: [host], domainType: 'thirdParty', resourceTypes: third });
      if (e.block.length) add(PRIORITY_BLOCK, 'block', { initiatorDomains: [host], requestDomains: e.block.slice() });
      if (e.allow.length) add(PRIORITY_ALLOW, 'allow', { initiatorDomains: [host], requestDomains: e.allow.slice() });
      if (e.nojs) {
        // the site's own pages and frames, and any frame shown inside it
        add(PRIORITY_NOJS, 'modifyHeaders', { requestDomains: [host], resourceTypes: ['main_frame', 'sub_frame'] }, { responseHeaders: NOJS_HEADER });
        add(PRIORITY_NOJS, 'modifyHeaders', { initiatorDomains: [host], resourceTypes: ['sub_frame'] }, { responseHeaders: NOJS_HEADER });
      }
      if (e.popups) popupHosts.push(host);
    });
    return { rules: rules, popupHosts: popupHosts };
  }

  // The settings of the site that covers host (the host itself or a parent domain), or null.
  function entryFor(siteRules, host) {
    var clean = cleanSiteRules(siteRules);
    var best = null;
    Object.keys(clean).forEach(function (h) {
      if (host && covers(h, host) && (!best || h.length > best.length)) best = h;
    });
    return best ? clean[best] : null;
  }

  // Content script match patterns for a host and its subdomains.
  function matchPatterns(hosts) {
    var out = [];
    hosts.forEach(function (h) { out.push('*://' + h + '/*', '*://*.' + h + '/*'); });
    return out;
  }

  // "a.b.example.co.uk" -> "example.co.uk" (close enough to tell a site's own servers from others).
  function siteOf(host) {
    var l = String(host || '').split('.');
    if (l.length <= 2) return l.join('.');
    var n = SLD[l[l.length - 2]] === 1 && l[l.length - 1].length === 2 ? 3 : 2;
    return l.slice(-n).join('.');
  }

  var api = {
    SWITCHES: SWITCHES, MAX_HOSTS: MAX_HOSTS, MAX_DOMAINS: MAX_DOMAINS, RULE_BASE: RULE_BASE,
    cleanSiteRules: cleanSiteRules, cleanEntry: cleanEntry, isEmpty: isEmpty, compileSiteRules: compileSiteRules, entryFor: entryFor,
    matchPatterns: matchPatterns, siteOf: siteOf
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.TSBSiteRules = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
