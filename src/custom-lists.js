/*
 * Filter lists you add by their web address (settings page, "Lists from other sources").
 * Pure helpers used by the service worker (src/bg-custom-lists.js), the settings page and the tests.
 * A list is downloaded only when you add it or press "Update". Its blocking and hiding filters are
 * used; its page scripts ("##+js(...)") never are: running code downloaded from the internet is not
 * allowed for extensions (the filter compiler skips those lines anyway).
 */
(function (root) {
  'use strict';
  var MAX_LISTS = 5;
  var MAX_BYTES = 5 * 1024 * 1024;  // one list's text
  var MAX_URL = 2048;
  var ERRORS = ['', 'not-https', 'redirect', 'http-error', 'too-big', 'not-text', 'empty', 'network', 'no-room', 'bad-list'];
  // "!#if" conditions in uBlock lists: we behave like uBlock Origin Lite (Chromium, Manifest V3).
  var ENV = { env_chromium: true, env_mv3: true, ext_ubol: true, cap_user_stylesheet: true };
  var HOSTS_RE = /^(?:0\.0\.0\.0|127\.0\.0\.1|::1?|::)\s+([^\s#]+)/;
  var HOST_RE = /^[a-z0-9_]([a-z0-9_-]*[a-z0-9_])?(\.[a-z0-9_]([a-z0-9_-]*[a-z0-9_])?)+$/;
  var IP_RE = /^(\d{1,3}\.){3}\d{1,3}$|^\[|:/;
  // names that only exist on a home or office network (a backup or sync could point a download there)
  var LOCAL_NAME_RE = /\.(local|lan|home|internal|intranet|corp|private|localdomain|arpa)$/;

  // "https://example.com/list.txt" -> same, cleaned; null for anything else.
  function cleanListUrl(s) {
    if (typeof s !== 'string') return null;
    s = s.trim();
    if (!s || s.length > MAX_URL) return null;
    var u;
    try { u = new URL(s); } catch (e) { return null; }
    var h = u.hostname.toLowerCase();
    if (u.protocol !== 'https:' || u.username || u.password || !h || IP_RE.test(h) || h === 'localhost' ||
        /\.localhost$/.test(h) || h.indexOf('.') === -1 || LOCAL_NAME_RE.test(h.replace(/\.$/, ''))) return null;
    u.hash = '';
    return u.href;
  }

  // r = { url (after redirects), status, type (Content-Type), size } -> 'ok' or an error code.
  // r.redirect: the server sent us elsewhere. Not followed: each hop can't be checked, and a list
  // could send the download to a computer on your own network. Paste the final address instead.
  function checkListResponse(r) {
    if (r && r.redirect) return 'redirect';
    if (!r || typeof r.url !== 'string' || r.url.indexOf('https://') !== 0) return 'not-https';
    if (!(r.status >= 200 && r.status < 300)) return 'http-error';
    if (r.size > MAX_BYTES) return 'too-big';
    var t = String(r.type || '').toLowerCase();
    if (/^(text\/html|application\/xhtml|image\/|audio\/|video\/|font\/)/.test(t)) return 'not-text';
    return 'ok';
  }

  function checkListText(text) {
    var head = String(text || '').slice(0, 512).trim();
    if (!head) return 'empty';
    if (/^<(!doctype|html|\?xml|head|body)/i.test(head)) return 'not-text';
    return 'ok';
  }

  // Same rules as scripts/build-rules.js uses for the bundled lists.
  function condition(expr) {
    var tokens = expr.match(/!|&&|\|\||\(|\)|[A-Za-z_][\w]*/g) || [];
    var i = 0;
    function atom() {
      var t = tokens[i++];
      if (t === '!') return !atom();
      if (t === '(') { var v = or(); i++; return v; }
      return ENV[t] === true;
    }
    function and() { var v = atom(); while (tokens[i] === '&&') { i++; v = atom() && v; } return v; }
    function or() { var v = and(); while (tokens[i] === '||') { i++; v = and() || v; } return v; }
    return or();
  }

  // Downloaded text -> filter text the compiler understands: "!#if" blocks followed ("!#include"
  // dropped: one address, one file), hosts-file lines ("0.0.0.0 ads.example") turned into "||ads.example^".
  function toFilterText(text) {
    var out = [], stack = [];
    String(text || '').split(/\r?\n/).forEach(function (line) {
      var t = line.trim(), m;
      if ((m = /^!#if\s+(.+)$/.exec(t))) { stack.push(condition(m[1])); return; }
      if (t === '!#else') { if (stack.length) stack[stack.length - 1] = !stack[stack.length - 1]; return; }
      if (t === '!#endif') { stack.pop(); return; }
      if (stack.some(function (v) { return !v; }) || t.indexOf('!#') === 0 || /^#(\s|$)/.test(t)) return; // "# ": hosts-file comment
      if ((m = HOSTS_RE.exec(t))) {
        var h = m[1].toLowerCase();
        if (HOST_RE.test(h) && h !== 'localhost' && !/^[\d.]+$/.test(h)) out.push('||' + h + '^');
        return;
      }
      out.push(line);
    });
    return out.join('\n');
  }

  function listTitle(text) {
    var m = /^!\s*Title:\s*(.+)$/m.exec(String(text || '').slice(0, 4096));
    return m ? m[1].trim().slice(0, 100) : '';
  }

  function num(n) { return typeof n === 'number' && isFinite(n) && n >= 0 ? Math.floor(n) : 0; }

  // Saved list entries (chrome.storage.local "customLists").
  function cleanCustomLists(arr) {
    var out = [];
    if (!Array.isArray(arr)) return out;
    for (var i = 0; i < arr.length && out.length < MAX_LISTS; i++) {
      var e = arr[i];
      var url = e && cleanListUrl(e.url);
      if (!url || out.some(function (o) { return o.url === url; })) continue;
      out.push({
        url: url,
        title: typeof e.title === 'string' ? e.title.slice(0, 100) : '',
        updated: num(e.updated),
        rules: num(e.rules),       // browser rules in use (many sites can share one)
        filters: num(e.filters),   // blocking filters in the list, as people count them
        cosmetic: num(e.cosmetic),
        error: ERRORS.indexOf(e.error) !== -1 ? e.error : ''
      });
    }
    return out;
  }

  var api = {
    MAX_LISTS: MAX_LISTS, MAX_BYTES: MAX_BYTES, ENV: ENV,
    cleanListUrl: cleanListUrl, checkListResponse: checkListResponse, checkListText: checkListText,
    condition: condition, toFilterText: toFilterText, listTitle: listTitle, cleanCustomLists: cleanCustomLists
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.BBCustomLists = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
