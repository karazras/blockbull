/*
 * Pure helpers for web-wide blocking, used by the service worker (and the tests).
 * The cosmetic database comes from rules/cosmetic.json (built by scripts/build-rules.js).
 */
(function (root) {
  'use strict';
  var HIDE = '{display:none!important}';
  var TOKEN_RE = /^[.#]-?[A-Za-z_][A-Za-z0-9_-]*$/;
  var MAX_SITES = 1000;
  var MAX_TOKEN = 100;   // longest key in the lists is ~50 chars
  // Second-level labels used before a country code ("google.co.uk", "google.com.br").
  var SLD = { co: 1, com: 1, net: 1, org: 1, gov: 1, gob: 1, edu: 1, ac: 1, or: 1, ne: 1, go: 1, mil: 1 };
  var has = Object.prototype.hasOwnProperty;

  function own(map, key) { return map && has.call(map, key) ? map[key] : null; }

  function normalizeHost(s) {
    if (typeof s !== 'string') return '';
    var h = s.trim().toLowerCase().replace(/\.$/, '');
    if (!h || h.length > 253 || !/^[a-z0-9-]+(\.[a-z0-9-]+)*$/.test(h)) return '';
    return h;
  }

  function isTwitchHost(host) {
    return host === 'twitch.tv' || /\.twitch\.tv$/.test(host);
  }

  // "a.b.example.co.uk" -> itself, its parent domains and "label.*" entity forms.
  // An entity "google.*" means google + a public suffix: one TLD ("google.es") or a known
  // second-level + country code ("google.co.uk"), never "google.attacker.com".
  function hostCandidates(host) {
    var labels = String(host || '').split('.');
    var out = [];
    for (var i = 0; i < labels.length; i++) {
      var suffix = labels.slice(i);
      out.push(suffix.join('.'));
      if (suffix.length >= 2) out.push(suffix.slice(0, -1).join('.') + '.*');
      if (suffix.length >= 3 && SLD[suffix[suffix.length - 2]] === 1 && suffix[suffix.length - 1].length === 2) {
        out.push(suffix.slice(0, -2).join('.') + '.*');
      }
    }
    return out;
  }

  // Sets built once per database object.
  var cache = typeof WeakMap === 'function' ? new WeakMap() : null;
  function sets(db) {
    var s = cache && cache.get(db);
    if (!s) {
      s = { genericHide: new Set(db.genericHide || []), elemHide: new Set(db.elemHide || []) };
      if (cache) cache.set(db, s);
    }
    return s;
  }

  function context(db, host) {
    var cands = hostCandidates(host);
    var st = sets(db);
    var ctx = { cands: cands, elemHide: false, genericHide: false, except: new Set() };
    cands.forEach(function (c) {
      if (st.elemHide.has(c)) ctx.elemHide = true;
      if (st.genericHide.has(c)) ctx.genericHide = true;
      var ex = own(db.except, c);
      if (Array.isArray(ex)) ex.forEach(function (sel) { ctx.except.add(sel); });
    });
    return ctx;
  }

  function toCss(selectors) {
    return selectors.map(function (s) { return s + HIDE; }).join('\n');
  }

  // CSS to inject as soon as a page starts: rules for this site + generic rules with no class/id key.
  function cssForHost(db, host) {
    host = normalizeHost(host);
    if (!db || !host || isTwitchHost(host)) return '';
    var ctx = context(db, host);
    if (ctx.elemHide) return '';
    var seen = new Set(), out = [];
    function add(sel) { if (typeof sel === 'string' && !ctx.except.has(sel) && !seen.has(sel)) { seen.add(sel); out.push(sel); } }
    ctx.cands.forEach(function (c) { var a = own(db.specific, c); if (Array.isArray(a)) a.forEach(add); });
    if (!ctx.genericHide && Array.isArray(db.complex)) db.complex.forEach(add);
    return toCss(out);
  }

  // CSS for the generic rules whose class/id appears in the page.
  function cssForTokens(db, host, tokens) {
    host = normalizeHost(host);
    if (!db || !host || isTwitchHost(host) || !Array.isArray(tokens)) return '';
    var ctx = context(db, host);
    if (ctx.elemHide || ctx.genericHide) return '';
    var out = [];
    tokens.forEach(function (t) {
      if (typeof t !== 'string' || t.length > MAX_TOKEN || !TOKEN_RE.test(t)) return;
      var a = own(db.keyed, t);
      if (Array.isArray(a)) a.forEach(function (sel) { if (!ctx.except.has(sel)) out.push(sel); });
    });
    return toCss(out);
  }

  // Procedural filters for this site (raw text, parsed by the worker), minus exceptions.
  function proceduralForHost(db, host) {
    host = normalizeHost(host);
    if (!db || !host || isTwitchHost(host) || !db.procedural) return [];
    var ctx = context(db, host);
    if (ctx.elemHide) return [];
    var out = [];
    ctx.cands.forEach(function (c) {
      var a = own(db.procedural, c);
      if (Array.isArray(a)) a.forEach(function (s) { if (typeof s === 'string' && !ctx.except.has(s) && out.indexOf(s) === -1) out.push(s); });
    });
    return out;
  }

  function cleanSites(list) {
    if (!Array.isArray(list)) return [];
    var out = [];
    for (var i = 0; i < list.length && out.length < MAX_SITES; i++) {
      var h = normalizeHost(list[i]);
      if (h && out.indexOf(h) === -1) out.push(h);
    }
    return out;
  }

  var api = {
    MAX_TOKEN: MAX_TOKEN, normalizeHost: normalizeHost, isTwitchHost: isTwitchHost, hostCandidates: hostCandidates,
    cssForHost: cssForHost, cssForTokens: cssForTokens, proceduralForHost: proceduralForHost, cleanSites: cleanSites, TOKEN_RE: TOKEN_RE
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.TSBWeb = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
