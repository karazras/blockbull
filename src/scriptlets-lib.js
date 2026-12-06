/*
 * Scriptlets: small page scripts that switch off ad, anti-adblock and annoyance code on the sites
 * the filter lists name ("example.com##+js(set-constant, adsAllowed, true)").
 * Written for BlockBull from the public descriptions of uBlock Origin's scriptlets (same names and
 * arguments so the lists work); no code taken from other blockers.
 *
 * scripts/build-rules.js embeds bbScriptletLib's source in rules/scriptlets-<list>.js, which the
 * service worker registers in the page's own world, before the page's scripts, only on the sites a
 * list names. Arguments come from the bundled lists and are always treated as data, never as code.
 */
function bbScriptletLib() {
  'use strict';
  var win = window;
  var doc = document;
  var ObjectDefine = Object.defineProperty;
  var ObjectGetDesc = Object.getOwnPropertyDescriptor;
  var ReflectApply = Reflect.apply;
  var FnToString = Function.prototype.toString;
  var origSetTimeout = win.setTimeout;
  var MARK = 'bb' + Math.floor(Math.random() * 1e9).toString(36);

  // Errors we throw on purpose must not show up as page errors.
  win.addEventListener('error', function (e) {
    if (e && typeof e.message === 'string' && e.message.indexOf(MARK) !== -1) e.preventDefault();
  }, true);
  function abort() { throw new ReferenceError(MARK); }

  // ---------- helpers ----------

  function escapeRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

  // uBO-style needle: "" matches everything, "/re/flags" is a regex, anything else is literal text.
  // With canNot, a leading "!" inverts it.
  function needle(s, canNot) {
    s = s === undefined || s === null ? '' : String(s);
    var not = false;
    if (canNot && s.charAt(0) === '!') { not = true; s = s.slice(1); }
    var re;
    var m = /^\/(.+)\/([gimsu]*)$/.exec(s);
    try { re = m ? new RegExp(m[1], m[2].replace('g', '')) : new RegExp(escapeRe(s)); } catch (e) { re = /^\b$/; }
    return { empty: s === '', test: function (t) { return re.test(String(t)) !== not; } };
  }

  function fnText(f) {
    try { return typeof f === 'function' ? ReflectApply(FnToString, f, []) : String(f); } catch (e) { return ''; }
  }

  // Wait for "a.b.c" to exist and call done(owner, 'c'); traps each missing link with a setter.
  function onChain(owner, chain, done) {
    var dot = chain.indexOf('.');
    var prop = dot === -1 ? chain : chain.slice(0, dot);
    if (!prop) return;
    if (dot === -1) { done(owner, prop); return; }
    var rest = chain.slice(dot + 1);
    var v;
    try { v = owner[prop]; } catch (e) { return; }
    if (v !== null && (typeof v === 'object' || typeof v === 'function')) { onChain(v, rest, done); return; }
    var d = ObjectGetDesc(owner, prop);
    if (d && !d.configurable) return;
    var stored = v;
    try {
      ObjectDefine(owner, prop, {
        configurable: true, enumerable: true,
        get: function () { return stored; },
        set: function (nv) { stored = nv; if (nv !== null && (typeof nv === 'object' || typeof nv === 'function')) onChain(nv, rest, done); }
      });
    } catch (e) { /* frozen */ }
  }

  function noop() {}
  function trueFunc() { return true; }
  function falseFunc() { return false; }

  // Values set-constant and the storage scriptlets may use (nothing else).
  function constant(raw) {
    switch (raw) {
      case 'undefined': return { v: undefined };
      case 'false': return { v: false };
      case 'true': return { v: true };
      case 'null': return { v: null };
      case "''": case '""': case 'emptyStr': case '': return { v: '' };
      case 'noopFunc': return { v: function () {} };
      case 'trueFunc': return { v: trueFunc };
      case 'falseFunc': return { v: falseFunc };
      case 'throwFunc': return { v: function () { abort(); } };
      case '[]': case 'emptyArr': return { v: [] };
      case '{}': case 'emptyObj': return { v: {} };
      case 'yes': case 'no': case 'on': case 'off': case 'ok': case 'accept': case 'accepted':
      case 'reject': case 'rejected': case 'allow': case 'deny': return { v: raw };
      default:
        if (/^-?\d+$/.test(raw) && Math.abs(Number(raw)) <= 32767) return { v: Number(raw) };
        return null;
    }
  }

  function eachNode(selector, fn) {
    var list;
    try { list = doc.querySelectorAll(selector); } catch (e) { return; }
    for (var i = 0; i < list.length; i++) fn(list[i]);
  }

  // Run fn now, when the page is parsed, and (batched) after later changes.
  function watchDom(fn) {
    var timer = 0;
    function later() { if (!timer) timer = origSetTimeout(function () { timer = 0; fn(); }, 50); }
    fn();
    if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', fn, { once: true });
    var start = function () {
      new MutationObserver(later).observe(doc.documentElement, { childList: true, subtree: true, attributes: true });
    };
    if (doc.documentElement) start(); else doc.addEventListener('readystatechange', start, { once: true });
  }

  // ---------- scriptlets ----------

  function setConstant(chain, raw, mode) {
    var c = constant(String(raw === undefined ? '' : raw));
    if (!chain || !c) return;
    var value = c.v;
    if (mode === 'asFunction') { var f0 = value; value = function () { return f0; }; }
    else if (mode === 'asCallback') { var f1 = value; value = function () { return function () { return f1; }; }; }
    else if (mode === 'asResolved') value = Promise.resolve(value);
    else if (mode === 'asRejected') { value = Promise.reject(value); value.catch(noop); }
    onChain(win, String(chain), function (owner, prop) {
      var d = ObjectGetDesc(owner, prop);
      if (d && !d.configurable) return;
      try {
        ObjectDefine(owner, prop, { configurable: false, enumerable: true, get: function () { return value; }, set: noop });
      } catch (e) { /* frozen */ }
    });
  }

  function abortOnRead(chain) {
    if (!chain) return;
    onChain(win, String(chain), function (owner, prop) {
      try { ObjectDefine(owner, prop, { configurable: false, get: abort, set: noop }); } catch (e) { /* frozen */ }
    });
  }

  function abortOnWrite(chain) {
    if (!chain) return;
    onChain(win, String(chain), function (owner, prop) {
      try { ObjectDefine(owner, prop, { configurable: false, get: function () { return undefined; }, set: abort }); } catch (e) { /* frozen */ }
    });
  }

  // Wraps the property so reads/writes go through check(); the real value is kept.
  function guard(chain, check) {
    onChain(win, String(chain), function (owner, prop) {
      var d = ObjectGetDesc(owner, prop);
      if (d && !d.configurable) return;
      var value = d ? (d.get ? undefined : d.value) : undefined;
      var getter = d && d.get, setter = d && d.set;
      try {
        ObjectDefine(owner, prop, {
          configurable: true, enumerable: d ? d.enumerable : true,
          get: function () { check(); return getter ? ReflectApply(getter, this, []) : value; },
          set: function (v) { check(); if (setter) ReflectApply(setter, this, [v]); else value = v; }
        });
      } catch (e) { /* frozen */ }
    });
  }

  function abortCurrentScript(chain, text) {
    if (!chain) return;
    var n = needle(text);
    guard(chain, function () {
      var s = doc.currentScript;
      if (!(s instanceof HTMLScriptElement)) return;
      if (n.empty || n.test(s.src ? s.src : s.textContent)) abort();
    });
  }

  function abortOnStackTrace(chain, text) {
    if (!chain || !text) return;
    var n = needle(text);
    guard(chain, function () {
      var st = '';
      try { st = String(new Error().stack); } catch (e) { return; }
      if (n.test(st)) abort();
    });
  }

  function wrapTimer(name, test, change) {
    var orig = win[name];
    if (typeof orig !== 'function') return;
    win[name] = new Proxy(orig, {
      apply: function (target, self, args) {
        if (test(args)) change(args);
        return ReflectApply(target, self, args);
      }
    });
  }

  function delayMatches(spec, delay) {
    if (spec === undefined || spec === '') return true;
    var not = String(spec).charAt(0) === '!';
    var n = Number(String(spec).replace(/^!/, ''));
    return (Number(delay) === n) !== not;
  }

  function noTimerIf(name) {
    return function (text, delay) {
      var n = needle(text, true);
      wrapTimer(name, function (a) { return n.test(fnText(a[0])) && delayMatches(delay, a[1]); }, function (a) { a[0] = noop; });
    };
  }

  function adjustTimer(name) {
    return function (text, delay, boost) {
      var n = needle(text);
      var d = delay === undefined || delay === '' ? 1000 : Number(delay);
      var b = boost === undefined || boost === '' ? 0.05 : Number(boost);
      if (!(b >= 0.001 && b <= 50) || !(d >= 0)) return;
      wrapTimer(name, function (a) { return n.test(fnText(a[0])) && (d === 0 || Number(a[1]) === d); }, function (a) { a[1] = Number(a[1]) * b; });
    };
  }

  function noEvalIf(text) {
    var n = needle(text);
    var orig = win.eval;
    win.eval = new Proxy(orig, {
      apply: function (target, self, args) { return n.test(String(args[0])) ? undefined : ReflectApply(target, self, args); }
    });
  }

  function addEventListenerDefuser(type, text) {
    var t = needle(type, true), n = needle(text, true);
    var proto = win.EventTarget && win.EventTarget.prototype;
    if (!proto) return;
    proto.addEventListener = new Proxy(proto.addEventListener, {
      apply: function (target, self, args) {
        if (t.test(String(args[0])) && n.test(fnText(args[1] && typeof args[1] === 'object' && args[1].handleEvent ? args[1].handleEvent : args[1]))) return undefined;
        return ReflectApply(target, self, args);
      }
    });
  }

  function noWindowOpenIf(text) {
    var n = needle(text, true);
    win.open = new Proxy(win.open, {
      apply: function (target, self, args) {
        return n.test(String(args[0] === undefined ? '' : args[0])) ? null : ReflectApply(target, self, args);
      }
    });
  }

  // "url:ads method:POST" or plain text matched against the URL
  function requestMatcher(spec) {
    var parts = {};
    String(spec || '').split(/\s+/).forEach(function (p) {
      if (!p) return;
      var i = p.indexOf(':');
      if (i > 0 && /^(url|method|body|mode|credentials|headers|referrer|cache|redirect|integrity)$/.test(p.slice(0, i))) parts[p.slice(0, i)] = needle(p.slice(i + 1));
      else parts.url = needle(p);
    });
    var keys = Object.keys(parts);
    return function (req) {
      if (!keys.length) return true;
      return keys.every(function (k) { return req[k] !== undefined && parts[k].test(req[k]); });
    };
  }

  function bodyFor(kind) {
    if (kind === 'emptyObj') return '{}';
    if (kind === 'emptyArr') return '[]';
    return '';
  }

  function noFetchIf(spec, kind) {
    if (typeof win.fetch !== 'function') return;
    var match = requestMatcher(spec);
    win.fetch = new Proxy(win.fetch, {
      apply: function (target, self, args) {
        var req = { url: '', method: 'GET' };
        try {
          var a = args[0];
          req.url = a instanceof win.Request ? a.url : String(a);
          if (a instanceof win.Request) req.method = a.method;
          var o = args[1];
          if (o && typeof o === 'object') Object.keys(o).forEach(function (k) { if (typeof o[k] === 'string') req[k] = o[k]; });
        } catch (e) { return ReflectApply(target, self, args); }
        if (!match(req)) return ReflectApply(target, self, args);
        var res = new win.Response(bodyFor(kind), { status: 200, statusText: 'OK' });
        try { ObjectDefine(res, 'url', { value: req.url }); } catch (e) { /* fine */ }
        return Promise.resolve(res);
      }
    });
  }

  function noXhrIf(spec, kind) {
    var X = win.XMLHttpRequest;
    if (!X) return;
    var match = requestMatcher(spec);
    var info = new WeakMap();
    var origOpen = X.prototype.open, origSend = X.prototype.send;
    X.prototype.open = function (method, url) {
      info.set(this, { method: String(method), url: String(url) });
      return ReflectApply(origOpen, this, arguments);
    };
    X.prototype.send = function () {
      var r = info.get(this);
      if (!r || !match(r)) return ReflectApply(origSend, this, arguments);
      var xhr = this, body = bodyFor(kind);
      var props = { readyState: 4, status: 200, statusText: 'OK', responseText: body, response: xhr.responseType === 'json' ? JSON.parse(body || 'null') : body, responseURL: r.url };
      Object.keys(props).forEach(function (k) { try { ObjectDefine(xhr, k, { value: props[k], configurable: true }); } catch (e) { /* fine */ } });
      origSetTimeout(function () {
        ['readystatechange', 'load', 'loadend'].forEach(function (t) { xhr.dispatchEvent(new Event(t)); });
      }, 1);
    };
  }

  // json-prune: drop properties from what JSON.parse returns, when the required ones are present.
  function pathParts(path) { return String(path).split('.').filter(Boolean); }
  function walk(obj, parts, fn) {
    if (obj === null || typeof obj !== 'object' || !parts.length) return;
    var head = parts[0], rest = parts.slice(1);
    var keys = head === '[]' || head === '*' ? Object.keys(obj) : [head];
    keys.forEach(function (k) {
      if (!Object.prototype.hasOwnProperty.call(obj, k)) return;
      if (rest.length) walk(obj[k], rest, fn); else fn(obj, k);
    });
  }
  function has(obj, path) { var found = false; walk(obj, pathParts(path), function () { found = true; }); return found; }

  function jsonPrune(remove, required) {
    var removeList = String(remove || '').split(/\s+/).filter(Boolean);
    var requiredList = String(required || '').split(/\s+/).filter(Boolean);
    if (!removeList.length) return;
    JSON.parse = new Proxy(JSON.parse, {
      apply: function (target, self, args) {
        var out = ReflectApply(target, self, args);
        if (requiredList.every(function (p) { return has(out, p); })) {
          removeList.forEach(function (p) { walk(out, pathParts(p), function (o, k) { delete o[k]; }); });
        }
        return out;
      }
    });
  }

  function textNodes(nodeName, change) {
    var name = String(nodeName || '').toLowerCase();
    if (!name) return;
    function handle(node) {
      if ((node.nodeName || '').toLowerCase() !== name) return;
      change(node);
    }
    function scan(root) {
      if (!root) return;
      handle(root);
      if (root.nodeType !== 1) return;
      var walker = doc.createTreeWalker(root, name === '#text' ? NodeFilter.SHOW_TEXT : NodeFilter.SHOW_ELEMENT);
      for (var n = walker.nextNode(); n; n = walker.nextNode()) handle(n);
    }
    var start = function () {
      scan(doc.documentElement);
      new MutationObserver(function (recs) {
        recs.forEach(function (r) { r.addedNodes.forEach(scan); });
      }).observe(doc.documentElement, { childList: true, subtree: true });
    };
    if (doc.documentElement) start(); else doc.addEventListener('readystatechange', start, { once: true });
  }

  function removeNodeText(nodeName, text) {
    var n = needle(text);
    textNodes(nodeName, function (node) { if (n.test(node.textContent)) node.textContent = ''; });
  }

  function replaceNodeText(nodeName, pattern, replacement) {
    if (!pattern) return;
    var m = /^\/(.+)\/([gimsu]*)$/.exec(pattern);
    var re;
    try { re = m ? new RegExp(m[1], m[2].indexOf('g') === -1 ? m[2] + 'g' : m[2]) : new RegExp(escapeRe(pattern), 'g'); } catch (e) { return; }
    var rep = String(replacement === undefined ? '' : replacement);
    textNodes(nodeName, function (node) {
      var t = node.textContent;
      re.lastIndex = 0;
      if (re.test(t)) { re.lastIndex = 0; node.textContent = t.replace(re, function () { return rep; }); }
    });
  }

  function removeAttr(attrs, selector) {
    var list = String(attrs || '').split(/\s*\|\s*/).filter(function (a) { return /^[A-Za-z_:][\w:.-]*$/.test(a); });
    if (!list.length) return;
    var sel = selector || list.map(function (a) { return '[' + a + ']'; }).join(',');
    watchDom(function () { eachNode(sel, function (el) { list.forEach(function (a) { el.removeAttribute(a); }); }); });
  }

  function removeClass(classes, selector) {
    var list = String(classes || '').split(/\s*\|\s*/).filter(function (c) { return /^-?[A-Za-z_][\w-]*$/.test(c); });
    if (!list.length) return;
    var sel = selector || list.map(function (c) { return '.' + c; }).join(',');
    watchDom(function () { eachNode(sel, function (el) { list.forEach(function (c) { el.classList.remove(c); }); }); });
  }

  function removeCookie(text) {
    var n = needle(text);
    function run() {
      String(doc.cookie).split(';').forEach(function (c) {
        var name = c.split('=')[0].trim();
        if (!name || !n.test(name)) return;
        var host = location.hostname;
        var parts = host.split('.');
        var domains = [''];
        for (var i = 0; i < parts.length - 1; i++) domains.push('; domain=.' + parts.slice(i).join('.'));
        domains.forEach(function (d) { doc.cookie = name + '=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/' + d; });
      });
    }
    run();
    win.addEventListener('beforeunload', run);
    doc.addEventListener('visibilitychange', run);
  }

  function setStorageItem(area) {
    return function (key, raw) {
      var store;
      try { store = win[area]; } catch (e) { return; }
      if (!store || !key) return;
      try {
        if (raw === '$remove$') { store.removeItem(key); return; }
        var c = constant(String(raw === undefined ? '' : raw));
        if (!c || typeof c.v === 'function') return;
        var v = c.v;
        store.setItem(key, typeof v === 'object' && v !== null ? JSON.stringify(v) : String(v));
      } catch (e) { /* storage blocked */ }
    };
  }

  return {
    'set-constant': setConstant,
    'abort-on-property-read': abortOnRead,
    'abort-on-property-write': abortOnWrite,
    'abort-current-script': abortCurrentScript,
    'abort-on-stack-trace': abortOnStackTrace,
    'no-setTimeout-if': noTimerIf('setTimeout'),
    'no-setInterval-if': noTimerIf('setInterval'),
    'adjust-setTimeout': adjustTimer('setTimeout'),
    'adjust-setInterval': adjustTimer('setInterval'),
    'noeval-if': noEvalIf,
    'addEventListener-defuser': addEventListenerDefuser,
    'no-window-open-if': noWindowOpenIf,
    'no-fetch-if': noFetchIf,
    'no-xhr-if': noXhrIf,
    'json-prune': jsonPrune,
    'remove-node-text': removeNodeText,
    'replace-node-text': replaceNodeText,
    'remove-attr': removeAttr,
    'remove-class': removeClass,
    'remove-cookie': removeCookie,
    'set-local-storage-item': setStorageItem('localStorage'),
    'set-session-storage-item': setStorageItem('sessionStorage')
  };
}

if (typeof module !== 'undefined' && module.exports) module.exports = bbScriptletLib;
