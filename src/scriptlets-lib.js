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
  var ObjectKeys = Object.keys;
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
    if (d && d.get && d.set) {
      // already watched (another scriptlet on the same object, or the page's own setter): add to it
      var prevGet = d.get, prevSet = d.set;
      try {
        ObjectDefine(owner, prop, {
          configurable: true, enumerable: d.enumerable,
          get: prevGet,
          set: function (nv) { ReflectApply(prevSet, this, [nv]); if (nv !== null && (typeof nv === 'object' || typeof nv === 'function')) onChain(nv, rest, done); }
        });
      } catch (e) { /* frozen */ }
      return;
    }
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
    var keys = head === '[]' || head === '*' || head === '[-]' ? Object.keys(obj) : [head];
    keys.forEach(function (k) {
      if (!Object.prototype.hasOwnProperty.call(obj, k)) return;
      if (rest.length) walk(obj[k], rest, fn); else fn(obj, k);
    });
  }
  function has(obj, path) { var found = false; walk(obj, pathParts(path), function () { found = true; }); return found; }

  // Removes path from obj. "[-]" in a path removes the whole array item that has the rest of the
  // path ("entries.[-].ad.isAd" drops each entry that is an ad). -> true when something was removed
  function prunePath(obj, parts) {
    if (obj === null || typeof obj !== 'object' || !parts.length) return false;
    var head = parts[0], rest = parts.slice(1), done = false;
    if (head === '[-]') {
      if (!Array.isArray(obj) || !rest.length) return false;
      for (var i = obj.length - 1; i >= 0; i--) {
        if (has(obj[i], rest.join('.'))) { obj.splice(i, 1); done = true; }
      }
      return done;
    }
    var keys = head === '[]' || head === '*' ? Object.keys(obj) : [head];
    keys.forEach(function (k) {
      if (!Object.prototype.hasOwnProperty.call(obj, k)) return;
      if (rest.length) { if (prunePath(obj[k], rest)) done = true; } else { delete obj[k]; done = true; }
    });
    return done;
  }

  // -> function(obj) that prunes obj when the required paths are there; true when it changed obj
  function pruner(remove, required) {
    var removeList = String(remove || '').split(/\s+/).filter(Boolean);
    var requiredList = String(required || '').split(/\s+/).filter(Boolean);
    if (!removeList.length) return null;
    return function (obj) {
      if (obj === null || typeof obj !== 'object') return false;
      if (!requiredList.every(function (p) { return has(obj, p); })) return false;
      var changed = false;
      removeList.forEach(function (p) { if (prunePath(obj, pathParts(p))) changed = true; });
      return changed;
    };
  }

  function jsonPrune(remove, required) {
    var prune = pruner(remove, required);
    if (!prune) return;
    JSON.parse = new Proxy(JSON.parse, {
      apply: function (target, self, args) {
        var out = ReflectApply(target, self, args);
        prune(out);
        return out;
      }
    });
  }

  // ---------- changing what the server sends back (fetch / XMLHttpRequest) ----------
  // Used by the lists for sites that put their ads inside the page's own data (YouTube's player
  // data). The arguments come only from the lists bundled with the extension.

  var JSONParse = JSON.parse;
  var JSONStringify = JSON.stringify;

  // "propsToMatch, url:/player?" -> request matcher; anything else in varargs is ignored
  function matcherFromVarargs(args) {
    for (var i = 0; i + 1 < args.length; i += 2) {
      if (args[i] === 'propsToMatch') return requestMatcher(args[i + 1]);
    }
    return requestMatcher('');
  }

  // pattern: "/re/flags" or plain text (every occurrence); "*" = the whole text
  function textReplacer(pattern, replacement) {
    if (pattern === undefined || pattern === null || pattern === '') return null;
    pattern = String(pattern);
    var rep = String(replacement === undefined ? '' : replacement);
    var re;
    if (pattern === '*') re = /^[\s\S]*$/;
    else {
      var m = /^\/(.+)\/([gimsu]*)$/.exec(pattern);
      try { re = m ? new RegExp(m[1], m[2].indexOf('g') === -1 ? m[2] + 'g' : m[2]) : new RegExp(escapeRe(pattern), 'g'); } catch (e) { return null; }
    }
    return function (text) {
      re.lastIndex = 0;
      if (!re.test(text)) return null;
      re.lastIndex = 0;
      return text.replace(re, rep);
    };
  }

  function requestInfo(args) {
    var req = { url: '', method: 'GET' };
    var a = args[0];
    if (a instanceof win.Request) { req.url = a.url; req.method = a.method; } else req.url = String(a);
    var o = args[1];
    if (o && typeof o === 'object') Object.keys(o).forEach(function (k) { if (typeof o[k] === 'string') req[k] = o[k]; });
    return req;
  }

  // Wrap fetch: for matching requests, change(text) -> new text or null (unchanged).
  function filterFetch(match, change) {
    if (typeof win.fetch !== 'function' || typeof win.Response !== 'function') return;
    win.fetch = new Proxy(win.fetch, {
      apply: function (target, self, args) {
        var req;
        try { req = requestInfo(args); } catch (e) { return ReflectApply(target, self, args); }
        if (!match(req)) return ReflectApply(target, self, args);
        return ReflectApply(target, self, args).then(function (res) {
          var type = res.headers && res.headers.get('content-type') || '';
          if (/^(image|audio|video|font)\//i.test(type)) return res;
          return res.clone().text().then(function (text) {
            var out;
            try { out = change(text); } catch (e) { out = null; }
            if (typeof out !== 'string') return res;
            var copy;
            try { copy = new win.Response(out, { status: res.status, statusText: res.statusText, headers: res.headers }); } catch (e) { return res; }
            ['url', 'type', 'redirected'].forEach(function (k) { try { ObjectDefine(copy, k, { value: res[k] }); } catch (e) { /* fine */ } });
            return copy;
          }, function () { return res; });
        });
      }
    });
  }

  // Same for XMLHttpRequest: response / responseText give the changed text once the request is done.
  function filterXhr(match, change) {
    var X = win.XMLHttpRequest;
    if (!X || !X.prototype) return;
    var proto = X.prototype;
    function descOf(name) { for (var o = proto; o; o = Object.getPrototypeOf(o)) { var d = ObjectGetDesc(o, name); if (d) return d; } return null; }
    var dText = descOf('responseText'), dRes = descOf('response');
    if (!dText || !dText.get || !dRes || !dRes.get) return;
    var info = new WeakMap();
    var origOpen = proto.open;
    proto.open = function (method, url) {
      try { info.set(this, { req: { method: String(method), url: String(url) }, out: undefined }); } catch (e) { /* fine */ }
      return ReflectApply(origOpen, this, arguments);
    };
    function changed(xhr) {
      var r = info.get(xhr);
      if (!r || xhr.readyState !== 4) return null;
      if (r.out === undefined) {
        r.out = null;
        try {
          if (match(r.req)) {
            var kind = xhr.responseType;
            if (kind === '' || kind === 'text') {
              var t = ReflectApply(dText.get, xhr, []);
              var o = typeof t === 'string' ? change(t) : null;
              if (typeof o === 'string') r.out = { text: o, res: o };
            } else if (kind === 'json') {
              var j = ReflectApply(dRes.get, xhr, []);
              var o2 = j === null || j === undefined ? null : change(JSONStringify(j));
              if (typeof o2 === 'string') r.out = { text: o2, res: JSONParse(o2) };
            }
          }
        } catch (e) { r.out = null; }
      }
      return r.out;
    }
    ObjectDefine(proto, 'responseText', {
      configurable: true, enumerable: dText.enumerable,
      get: function () { var c = changed(this); return c ? c.text : ReflectApply(dText.get, this, []); }
    });
    ObjectDefine(proto, 'response', {
      configurable: true, enumerable: dRes.enumerable,
      get: function () { var c = changed(this); return c ? c.res : ReflectApply(dRes.get, this, []); }
    });
  }

  // json-prune-fetch-response / json-prune-xhr-response (remove, required, "propsToMatch", spec)
  function jsonPruneChange(remove, required) {
    var prune = pruner(remove, required);
    if (!prune) return null;
    return function (text) {
      var obj = JSONParse(text);
      return prune(obj) ? JSONStringify(obj) : null;
    };
  }
  function jsonPruneFetchResponse(remove, required) {
    var change = jsonPruneChange(remove, required);
    if (change) filterFetch(matcherFromVarargs([].slice.call(arguments, 2)), change);
  }
  function jsonPruneXhrResponse(remove, required) {
    var change = jsonPruneChange(remove, required);
    if (change) filterXhr(matcherFromVarargs([].slice.call(arguments, 2)), change);
  }

  // trusted-replace-fetch-response / trusted-replace-xhr-response (pattern, replacement, url spec)
  function replaceFetchResponse(pattern, replacement, spec) {
    var change = textReplacer(pattern, replacement);
    if (change) filterFetch(requestMatcher(spec), change);
  }
  function replaceXhrResponse(pattern, replacement, spec) {
    var change = textReplacer(pattern, replacement);
    if (change) filterXhr(requestMatcher(spec), change);
  }

  // trusted-prevent-dom-bypass (Node.prototype.appendChild, fetch): a frame the page adds gets this
  // page's (filtered) fetch, so the page can't take an untouched one from a fresh frame.
  var BYPASS_METHODS = /^(Node\.prototype\.(appendChild|insertBefore|replaceChild)|Element\.prototype\.(append|prepend|after|before|replaceWith|insertAdjacentElement))$/;
  // Several calls on the same method (fetch, Request...) share one wrapper: one look per added element.
  var bypassProps = {};
  function preventDomBypass(methodPath, prop) {
    methodPath = String(methodPath || '');
    prop = String(prop || '');
    if (!BYPASS_METHODS.test(methodPath) || !/^[A-Za-z_$][\w$]*$/.test(prop)) return;
    var parts = methodPath.split('.');
    var owner = win[parts[0]] && win[parts[0]].prototype;
    var name = parts[2];
    if (!owner || typeof owner[name] !== 'function') return;
    var props = bypassProps[methodPath];
    if (props) { if (props.indexOf(prop) === -1) props.push(prop); return; }
    props = bypassProps[methodPath] = [prop];
    function fixFrame(f) {
      try {
        var cw = f.contentWindow;
        if (!cw || cw === win) return;
        for (var k = 0; k < props.length; k++) {
          if (win[props[k]] !== undefined) ObjectDefine(cw, props[k], { value: win[props[k]], configurable: true, writable: true });
        }
      } catch (e) { /* another site's frame: nothing to do */ }
    }
    function fix(node) {
      if (!node) return;
      if (node.nodeType !== 1) return;
      if (node.nodeName === 'IFRAME') fixFrame(node);
      // most added elements have no children: no search at all for them
      if (node.firstElementChild && node.querySelectorAll) {
        var l = node.querySelectorAll('iframe');
        for (var i = 0; i < l.length; i++) fixFrame(l[i]);
      }
    }
    owner[name] = new Proxy(owner[name], {
      apply: function (target, self, args) {
        // a fragment is empty once added: note the frames inside it before
        var held = null;
        for (var j = 0; j < args.length; j++) {
          var a = args[j];
          if (a && a.nodeType === 11 && a.firstElementChild) {
            var l = a.querySelectorAll('iframe');
            for (var k = 0; k < l.length; k++) (held || (held = [])).push(l[k]);
          }
        }
        var out = ReflectApply(target, self, args);
        for (var i = 0; i < args.length; i++) fix(args[i]);
        if (held) for (var m = 0; m < held.length; m++) fixFrame(held[m]);
        return out;
      }
    });
  }

  function textNodes(nodeName, change) {
    var name = String(nodeName || '').toLowerCase();
    if (!name) return;
    var isText = name === '#text';
    function handle(node) {
      if (isText ? node.nodeType !== 3 : (node.nodeType !== 1 || node.localName !== name)) return;
      change(node);
    }
    function scan(root) {
      if (!root) return;
      handle(root);
      if (root.nodeType !== 1 || !(isText ? root.firstChild : root.firstElementChild)) return;
      if (isText) {
        var walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        for (var n = walker.nextNode(); n; n = walker.nextNode()) handle(n);
        return;
      }
      // the browser finds the elements of that name itself, instead of a visit to every element here
      var list = root.getElementsByTagName(name);
      for (var i = 0; i < list.length; i++) handle(list[i]);
    }
    var start = function () {
      scan(doc.documentElement);
      new MutationObserver(function (recs) {
        recs.forEach(function (r) { r.addedNodes.forEach(scan); });
      }).observe(doc.documentElement, { childList: true, subtree: true });
    };
    if (doc.documentElement) start(); else doc.addEventListener('readystatechange', start, { once: true });
  }

  // YouTube and others only take "trusted" text for their scripts; ours comes from the bundled lists.
  var scriptPolicy;
  function setNodeText(node, text) {
    if (String(node.nodeName).toUpperCase() !== 'SCRIPT' || !win.trustedTypes) { node.textContent = text; return; }
    if (scriptPolicy === undefined) {
      try { scriptPolicy = win.trustedTypes.createPolicy(MARK, { createScript: function (x) { return x; } }); } catch (e) { scriptPolicy = null; }
    }
    try { node.textContent = scriptPolicy ? scriptPolicy.createScript(text) : text; } catch (e) { /* the page does not allow it */ }
  }

  function removeNodeText(nodeName, text) {
    var n = needle(text);
    textNodes(nodeName, function (node) { if (n.test(node.textContent)) setNodeText(node, ''); });
  }

  // replace-node-text (node name, pattern, replacement with $1..., then pairs: "condition" / "includes" and
  // "excludes" = text or /regex/ the node must (not) have, "sedCount" = how many nodes to change at most)
  function replaceNodeText(nodeName, pattern, replacement) {
    if (!pattern) return;
    function regex(x) {
      var m = /^\/(.+)\/([gimsu]*)$/.exec(x);
      return m ? new RegExp(m[1], m[2] || 'gms') : new RegExp(escapeRe(x), 'gms');
    }
    function has(r, t) { r.lastIndex = 0; return r.test(t); }
    var opts = {};
    for (var i = 3; i + 1 < arguments.length; i += 2) opts[arguments[i]] = String(arguments[i + 1]);
    var re, yes, no;
    try {
      re = regex(pattern);
      yes = opts.condition || opts.includes ? regex(opts.condition || opts.includes) : null;
      no = opts.excludes ? regex(opts.excludes) : null;
    } catch (e) { return; }
    var rep = String(replacement === undefined ? '' : replacement);
    var left = opts.sedCount > 0 ? Number(opts.sedCount) : Infinity;
    textNodes(nodeName, function (node) {
      if (left <= 0) return;
      var t = node.textContent;
      if (yes && !has(yes, t) || no && has(no, t) || !has(re, t)) return;
      re.lastIndex = 0;
      left--;
      setNodeText(node, t.replace(re, rep));
    });
  }

  // ---------- changing an object the page hands to one of its functions ----------

  // Compiles a query on a JSON-like object ("JSONPath", in the form uBlock's lists write it) and returns
  // { test(obj), edit(obj) }, or null when it is not understood. What is supported:
  //   .name  ..name (any depth)  .*  [*]  [0]  ["name"]
  //   [?.a.b] only if it has a.b; [?!.a] only if it has no a; with == != ^= $= *= "text" or =/regex/
  //   and at the end: nothing = remove, ="value" (JSON) = set, +={...} = add these keys,
  //   =repl({"regex": "...", "flags": "", "replacement": "..."}) = change the text
  // Everything is data: nothing in a query can call a function.
  function objectQuery(query) {
    var q = String(query || '');
    var UNSAFE = /^(__proto__|constructor|prototype)$/;
    var BAD = {};
    function fail() { throw BAD; }

    // text up to the closing character, with "\x" standing for that character
    function until(ch, i) {
      var out = '';
      for (; i < q.length; i++) {
        if (q.charAt(i) === '\\' && q.charAt(i + 1) === ch) { out += ch; i++; continue; }
        if (q.charAt(i) === ch) return { s: out, i: i + 1 };
        out += q.charAt(i);
      }
      return fail();
    }
    function name(i) {
      var m = /^(?:[A-Za-z_$][\w$]*|\*)/.exec(q.slice(i));
      if (!m || UNSAFE.test(m[0])) fail();
      return { k: m[0], i: i + m[0].length };
    }
    function path(i, inFilter) {
      var steps = [];
      if (q.charAt(i) === '$') i++;
      for (;;) {
        var deep = false, r;
        if (q.charAt(i) === '.') {
          deep = q.charAt(i + 1) === '.';
          i += deep ? 2 : 1;
          if (q.charAt(i) !== '[') { r = name(i); steps.push({ deep: deep, k: r.k }); i = r.i; continue; }
          if (!deep) fail();
        }
        if (q.charAt(i) !== '[') { if (deep) fail(); break; }
        i++;
        if (q.charAt(i) === '?') {
          var not = q.charAt(i + 1) === '!';
          r = path(i + (not ? 2 : 1), true);
          if (!r.steps.length) fail();
          steps.push({ deep: deep, filter: r.steps, not: not, test: r.test });
          i = r.i;
        } else if (/["']/.test(q.charAt(i))) {
          r = until(q.charAt(i), i + 1);
          if (UNSAFE.test(r.s)) fail();
          steps.push({ deep: deep, k: r.s, exact: true });
          i = r.i;
        } else {
          var n = /^\d+/.exec(q.slice(i));
          r = n ? { k: n[0], i: i + n[0].length } : name(i);
          steps.push({ deep: deep, k: r.k });
          i = r.i;
        }
        if (q.charAt(i) !== ']') fail();
        i++;
      }
      var test = null;
      if (inFilter && q.charAt(i) !== ']') {
        if (q.slice(i, i + 2) === '=/') {
          var x = until('/', i + 2);
          var fl = /^i?/.exec(q.slice(x.i))[0];
          var re = new RegExp(x.s, fl);
          test = function (v) { return re.test(String(v)); };
          i = x.i + fl.length;
        } else {
          var m = /^\s*([!=^$*]=)\s*("(?:[^"\\]|\\.)*"|[^\]]+)/.exec(q.slice(i));
          if (!m) fail();
          var want = JSONParse(m[2]);
          test = {
            '==': function (v) { return v === want; },
            '!=': function (v) { return v !== want; },
            '^=': function (v) { return String(v).indexOf(want) === 0; },
            '$=': function (v) { return String(v).slice(-String(want).length) === String(want); },
            '*=': function (v) { return String(v).indexOf(want) !== -1; }
          }[m[1]];
          i += m[0].length;
        }
      }
      return { steps: steps, i: i, test: test };
    }

    function isObj(v) { return typeof v === 'object' && v !== null; }
    function hasKey(o, k) { return isObj(o) && Object.prototype.hasOwnProperty.call(o, k); }
    function children(v) { return isObj(v) ? ObjectKeys(v).map(function (k) { return { o: v, k: k }; }) : []; }
    function below(v) { // every { owner, key } at any depth
      var out = [], todo = [v], seen = new Set();
      while (todo.length) {
        var x = todo.pop();
        if (!isObj(x) || seen.has(x)) continue;
        seen.add(x);
        children(x).forEach(function (r) { out.push(r); todo.push(r.o[r.k]); });
      }
      return out;
    }
    function passes(ref, step) {
      var last = step.filter[step.filter.length - 1];
      var owners = walk([ref], step.filter.slice(0, -1));
      if (step.not) { // the owner is there, but not with that key (or that value)
        return owners.some(function (r) {
          var v = r.o[r.k];
          return isObj(v) && !(hasKey(v, last.k) && (!step.test || step.test(v[last.k])));
        });
      }
      return walk(owners, [last]).some(function (r) { return !step.test || step.test(r.o[r.k]); });
    }
    function walk(refs, steps) {
      for (var n = 0; n < steps.length && refs.length; n++) {
        var step = steps[n], next = [];
        refs.forEach(function (ref) {
          var v = ref.o[ref.k];
          if (step.filter) {
            var list = step.deep ? below(v) : Array.isArray(v) ? children(v) : isObj(v) ? [ref] : [];
            list.forEach(function (r) { if (passes(r, step)) next.push(r); });
            return;
          }
          (step.deep ? [v].concat(below(v).map(function (r) { return r.o[r.k]; })) : [v]).forEach(function (o) {
            if (step.k === '*' && !step.exact) next.push.apply(next, children(o));
            else if (hasKey(o, step.k)) next.push({ o: o, k: step.k });
          });
        });
        refs = next;
      }
      return refs;
    }

    var steps, change;
    try {
      var p = path(0, false);
      steps = p.steps;
      if (!steps.length) return null;
      var tail = q.slice(p.i), m, val;
      if (tail === '') change = null;
      else if ((m = /^=repl\((.+)\)$/.exec(tail))) {
        val = JSONParse(m[1]);
        var re = new RegExp(val.regex !== undefined ? val.regex : escapeRe(String(val.pattern)), val.flags || '');
        var text = String(val.replacement === undefined ? '' : val.replacement);
        change = function (o, k) { if (typeof o[k] === 'string') o[k] = o[k].replace(re, text); };
      } else if (tail.slice(0, 2) === '+=') {
        val = JSONParse(tail.slice(2));
        if (!isObj(val) || Array.isArray(val) || ObjectKeys(val).some(function (k) { return UNSAFE.test(k); })) return null;
        change = function (o, k) { if (isObj(o[k]) && !Array.isArray(o[k])) Object.assign(o[k], JSONParse(JSONStringify(val))); };
      } else if (tail.charAt(0) === '=') {
        val = JSONParse(tail.slice(1));
        change = function (o, k) { o[k] = isObj(val) ? JSONParse(JSONStringify(val)) : val; };
      } else return null;
    } catch (e) { return null; }

    return {
      test: function (obj) { return walk([{ o: { $: obj }, k: '$' }], steps).length > 0; },
      edit: function (obj) {
        walk([{ o: { $: obj }, k: '$' }], steps).reverse().forEach(function (r) { // last ones first: positions stay right
          if (change) change(r.o, r.k);
          else if (Array.isArray(r.o)) r.o.splice(Number(r.k), 1);
          else delete r.o[r.k];
        });
      }
    };
  }

  // trusted-edit-inbound-object (JSON.stringify, 0, query): the function gets a changed copy of that argument
  // when the query finds something in it; the page's own object is never touched.
  // Several calls on the same function share one wrapper (JSON.stringify runs thousands of times a minute).
  var inboundEdits = {};
  function editInboundObject(chain, argPos, query) {
    chain = String(chain || '');
    var pos = parseInt(argPos, 10);
    var jq = objectQuery(query);
    if (!jq || !(pos >= 0) || !/^[A-Za-z_$][\w$]*(\.[A-Za-z_$][\w$]*)*$/.test(chain)) return;
    var id = chain + ' ' + pos;
    if (inboundEdits[id]) { inboundEdits[id].push(jq); return; }
    var parts = chain.split('.');
    var prop = parts.pop();
    var owner = win;
    for (var i = 0; i < parts.length; i++) { owner = owner && owner[parts[i]]; }
    if (!owner || typeof owner[prop] !== 'function') return;
    var edits = inboundEdits[id] = [jq];
    owner[prop] = new Proxy(owner[prop], {
      apply: function (target, self, args) {
        var arg = args[pos];
        if (typeof arg === 'object' && arg !== null) {
          try {
            var copy = null;
            for (var n = 0; n < edits.length; n++) {
              if (!edits[n].test(copy || arg)) continue;
              if (!copy) copy = win.structuredClone(arg);
              edits[n].edit(copy);
            }
            if (copy) args[pos] = copy;
          } catch (e) { /* can't be copied: goes as it was */ }
        }
        return ReflectApply(target, self, args);
      }
    });
  }

  // youtube-notice-retry: YouTube can answer a signed-in viewer's first request for a video with its "Ad blockers
  // violate..." notice inside the player. Asked again, it gives the video. Up to four tries per video: the
  // first one plain, the others with the marks uBlock's request filters look for in the browser name.
  // The notice stays invisible meanwhile; if YouTube still refuses after the last try, it is let through.
  function youtubeNoticeRetry() {
    var MARKS = ['', 'channel', 'oaeb', 'eafg'];
    var tries = {}, last = 0, since = 0;
    var sheet = null;
    function hideNotice(on) { // a style sheet of our own, put back if the page replaces its list
      try {
        if (!sheet) {
          sheet = new win.CSSStyleSheet();
          sheet.replaceSync('#error-screen ytd-enforcement-message-view-model { opacity: 0 !important; pointer-events: none !important; }');
        }
        sheet.disabled = !on;
        if (document.adoptedStyleSheets.indexOf(sheet) === -1) document.adoptedStyleSheets = document.adoptedStyleSheets.concat(sheet);
      } catch (e) { /* old browser: the notice is seen for a moment */ }
    }
    function walled(r) {
      var screen = r && r.playabilityStatus && r.playabilityStatus.errorScreen;
      return !!screen && !!(screen.enforcementMessageViewModel || screen.bkaEnforcementMessageViewModel);
    }
    function response() {
      var player = document.getElementById('movie_player');
      return player && player.getPlayerResponse && player.getPlayerResponse();
    }
    function check() {
      if (win.location.pathname !== '/watch' || !document.querySelector('ytd-watch-flexy[player-unavailable]')) { since = 0; hideNotice(true); return; }
      since = since || Date.now();
      var r = response();
      hideNotice(Date.now() - since < 18000 || !!r && !walled(r));
      if (Date.now() - last < 4000) return;
      var player = document.getElementById('movie_player');
      // The notice may come without the video's details; when it has them, they must be those of this page.
      var query = new URLSearchParams(win.location.search), id = query.get('v');
      if (r && r.videoDetails && r.videoDetails.videoId && r.videoDetails.videoId !== id) return;
      if (!id || !walled(r)) return;
      var n = tries[id] || 0;
      if (n >= MARKS.length) return;
      tries[id] = n + 1;
      last = Date.now();
      if (MARKS[n]) {
        var client = win.ytcfg.data_.INNERTUBE_CONTEXT.client;
        client.userAgent = client.userAgent.replace(/; (?:channel|oaeb|eafg)\)/, ')').replace(/(Mozilla\/5\.0 \([^)]+)/, '$1; ' + MARKS[n]);
      }
      var start = r.playerConfig && r.playerConfig.playbackStartConfig && r.playerConfig.playbackStartConfig.startSeconds;
      var t = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/.exec(query.get('t') || ''); // "90", "90s", "1m30s"
      if (!start && t) start = (t[1] || 0) * 3600 + (t[2] || 0) * 60 + Number(t[3] || 0);
      player.loadVideoById(id, start || undefined); // without it, YouTube goes on where you left the video
    }
    hideNotice(true);
    document.addEventListener('yt-navigate-finish', function () { tries = {}; last = 0; since = 0; });
    win.setInterval(function () { try { check(); } catch (e) { hideNotice(false); /* YouTube changed something: leave the page alone */ } }, 100);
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
    'json-prune-fetch-response': jsonPruneFetchResponse,
    'json-prune-xhr-response': jsonPruneXhrResponse,
    'trusted-replace-fetch-response': replaceFetchResponse,
    'trusted-replace-xhr-response': replaceXhrResponse,
    'trusted-prevent-dom-bypass': preventDomBypass,
    'trusted-edit-inbound-object': editInboundObject,
    'youtube-notice-retry': youtubeNoticeRetry,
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
