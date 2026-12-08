/*
 * Per-site switches from the popup's "This site" panel (pure helpers, used by the popup, the
 * settings page, the service worker and the tests). Stored in chrome.storage.local "siteRules":
 *   { "news.example.com": { popups, fonts, media, nojs, nocosmetic, types: { row: 'block'|'allow' },
 *     block: [domains], allow: [domains] } }
 * and, for every site at once (advanced mode, "Everywhere" column), in "globalRules": { types, block, allow }.
 * types rows are uBlock Origin's dynamic filtering rows (TYPE_ROWS). Older entries with
 * scripts3p/frames3p: true are read as types['3p-script'|'3p-frame'] = 'block'.
 * The worker turns them into dynamic rules (ids from RULE_BASE) and, for "popups", a page script.
 */
(function (root) {
  'use strict';
  var W = typeof module !== 'undefined' && module.exports ? require('./web-rules.js') : root.TSBWeb;
  var SWITCHES = ['popups', 'fonts', 'media', 'nojs', 'nocosmetic'];
  // The switches the popup shows outside advanced mode; two of them are grid rows.
  var UI_SWITCHES = ['popups', 'fonts', 'media', 'scripts3p', 'frames3p', 'nojs', 'nocosmetic'];
  var TYPE_SWITCH = { scripts3p: '3p-script', frames3p: '3p-frame' };
  var TYPE_ROWS = ['3p', 'image', '1p-script', '3p-script', '3p-frame'];
  var ROW_COND = {
    '3p': { domainType: 'thirdParty' },
    image: { resourceTypes: ['image'] },
    '1p-script': { domainType: 'firstParty', resourceTypes: ['script'] },
    '3p-script': { domainType: 'thirdParty', resourceTypes: ['script'] },
    '3p-frame': { domainType: 'thirdParty', resourceTypes: ['sub_frame'] }
  };
  // "No JavaScript": the browser is told (Content-Security-Policy header) to run no script of the page,
  // as uBlock Origin does. Above every allow rule (lists' exceptions, "important" 30, your own 21-28)
  // so nothing can switch it off.
  var PRIORITY_NOJS = 39;
  var NOJS_HEADER = [{ header: 'content-security-policy', operation: 'append', value: "script-src 'none'" }];
  var MAX_HOSTS = 500;
  var MAX_DOMAINS = 200;
  var RULE_BASE = 10000;
  // Above list rules and exceptions (10-20) so your choices win; below "important" list blocks (30).
  // More specific wins: this site over every site, a named site over a kind of request; allow over block.
  var P = { globalType: [21, 22], globalDomain: [23, 24], localType: [25, 26], localDomain: [27, 28] };
  var NOT_ON = ['twitch.tv']; // rules for every site leave Twitch alone (BlockBull has its own code there)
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

  function cleanTypes(t) {
    var out = {};
    if (!t || typeof t !== 'object') return out;
    TYPE_ROWS.forEach(function (row) { if (t[row] === 'block' || t[row] === 'allow') out[row] = t[row]; });
    return out;
  }

  function cleanLists(e, out) {
    out.block = cleanDomains(e.block);
    // allowing a whole ending ("co.uk") would let every site under it through: a backup or sync can't do that
    out.allow = cleanDomains(e.allow).filter(function (d) { return out.block.indexOf(d) === -1 && !isSuffix(d); });
    return out;
  }

  function cleanEntry(e) {
    e = e && typeof e === 'object' ? e : {};
    var out = {};
    SWITCHES.forEach(function (k) { out[k] = e[k] === true; });
    out.types = cleanTypes(e.types);
    Object.keys(TYPE_SWITCH).forEach(function (k) { if (e[k] === true && !out.types[TYPE_SWITCH[k]]) out.types[TYPE_SWITCH[k]] = 'block'; });
    return cleanLists(e, out);
  }

  // "Everywhere" column: { types, block, allow }
  function cleanGlobal(g) {
    g = g && typeof g === 'object' && !Array.isArray(g) ? g : {};
    return cleanLists(g, { types: cleanTypes(g.types) });
  }

  function isEmpty(e) {
    return !e.block.length && !e.allow.length && !Object.keys(e.types || {}).length && SWITCHES.every(function (k) { return !e[k]; });
  }

  // Popup switches outside advanced mode (scripts3p/frames3p are the "block" state of their grid row).
  function switchOn(e, k) { return TYPE_SWITCH[k] ? e.types[TYPE_SWITCH[k]] === 'block' : e[k] === true; }
  function setSwitch(e, k, on) {
    if (!TYPE_SWITCH[k]) { e[k] = on === true; return e; }
    if (on) e.types[TYPE_SWITCH[k]] = 'block'; else delete e.types[TYPE_SWITCH[k]];
    return e;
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

  // Rules for the grid rows and named sites of one column. where = { initiatorDomains } for one site,
  // { excludedInitiatorDomains } for every site. "3p" leaves out the kinds that have their own setting
  // in the same column, so the more specific row wins whichever way it points.
  function columnRules(add, e, where, typeP, domainP, extraTypes) {
    var own = { image: 'image', '3p-script': 'script', '3p-frame': 'sub_frame' };
    TYPE_ROWS.forEach(function (row) {
      var v = e.types[row];
      if (!v) return;
      var cond = Object.assign({}, where, JSON.parse(JSON.stringify(ROW_COND[row])));
      if (row === '3p') {
        var skip = ['main_frame'].concat(extraTypes || []);
        Object.keys(own).forEach(function (r) { if (e.types[r]) skip.push(own[r]); });
        cond.excludedResourceTypes = skip;
      }
      add(v === 'allow' ? typeP[1] : typeP[0], v, cond);
    });
    if (e.block.length) add(domainP[0], 'block', Object.assign({ requestDomains: e.block.slice() }, where));
    if (e.allow.length) add(domainP[1], 'allow', Object.assign({ requestDomains: e.allow.slice() }, where));
  }

  // Dynamic rules for every site that has its own settings (sites you switched off are skipped:
  // nothing is blocked there anyway) and for the "Everywhere" column. popupHosts get the no-popups page script.
  function compileSiteRules(siteRules, sitesOff, globalRules) {
    var clean = cleanSiteRules(siteRules);
    var off = W.cleanSites(sitesOff);
    var rules = [], popupHosts = [], id = RULE_BASE;
    function add(priority, type, cond, extra) {
      var action = Object.assign({ type: type }, extra || {});
      rules.push({ id: id++, priority: priority, action: action, condition: cond });
    }
    columnRules(add, cleanGlobal(globalRules), { excludedInitiatorDomains: NOT_ON.slice() }, P.globalType, P.globalDomain);
    Object.keys(clean).forEach(function (host) {
      if (W.isTwitchHost(host) || off.some(function (s) { return covers(s, host); })) return;
      var e = clean[host];
      var types = [];
      if (e.fonts) types.push('font');
      if (e.media) types.push('media');
      if (types.length) add(P.localType[0], 'block', { initiatorDomains: [host], resourceTypes: types });
      columnRules(add, e, { initiatorDomains: [host] }, P.localType, P.localDomain, types);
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

  // A whole ending, not a site: "com", or "co.uk" / "com.br" (a common second level under a country code).
  function isSuffix(host) {
    var l = String(host || '').split('.');
    return l.length < 2 || (l.length === 2 && SLD[l[0]] === 1 && l[1].length === 2);
  }

  // "a.b.example.co.uk" -> "example.co.uk" (close enough to tell a site's own servers from others).
  function siteOf(host) {
    var l = String(host || '').split('.');
    if (l.length <= 2) return l.join('.');
    var n = SLD[l[l.length - 2]] === 1 && l[l.length - 1].length === 2 ? 3 : 2;
    return l.slice(-n).join('.');
  }

  var api = {
    SWITCHES: SWITCHES, UI_SWITCHES: UI_SWITCHES, TYPE_ROWS: TYPE_ROWS, MAX_HOSTS: MAX_HOSTS, MAX_DOMAINS: MAX_DOMAINS, RULE_BASE: RULE_BASE,
    cleanSiteRules: cleanSiteRules, cleanEntry: cleanEntry, cleanGlobal: cleanGlobal, isEmpty: isEmpty,
    switchOn: switchOn, setSwitch: setSwitch, compileSiteRules: compileSiteRules, entryFor: entryFor,
    matchPatterns: matchPatterns, siteOf: siteOf, isSuffix: isSuffix
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.TSBSiteRules = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
