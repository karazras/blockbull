/*
 * Content script on every website (not Twitch). Hides ad boxes left behind by blocked requests.
 * 1. Asks the service worker for this site's hiding CSS (the worker injects it, user origin).
 * 2. Sends the class and id names present in the page, so the worker can add the generic
 *    rules that can match them (same idea as uBlock Origin's generic cosmetic filtering).
 * Only names are sent, inside the extension; nothing leaves the browser.
 */
(function () {
  'use strict';
  if (window.__bbCosmetic) return;
  window.__bbCosmetic = true;

  // Remember the last right-clicked element for the "Hide/Remove this element" menu items
  // (the picker reads it from this content script world, the page can't see it).
  document.addEventListener('contextmenu', function (e) {
    if (e.isTrusted && e.target && e.target.nodeType === 1) window.__bbCtx = { el: e.target, at: Date.now() };
  }, true);

  var NAME_RE = /^-?[A-Za-z_][A-Za-z0-9_-]*$/;
  var MAX_NAME = 99;         // longer names can't match any list rule
  var MAX_SEEN = 20000;      // stop collecting on endless pages
  var BATCH = 2000;
  var seen = new Set();
  var pending = [];
  var queue = [];
  var timer = 0;
  var off = false;

  function send(msg) {
    try { return chrome.runtime.sendMessage(msg).catch(function () { off = true; }); }
    catch (e) { off = true; return Promise.resolve(null); } // extension reloaded: go quiet
  }

  function add(token) {
    if (seen.size >= MAX_SEEN || seen.has(token)) return;
    seen.add(token);
    pending.push(token);
  }

  function scanElement(el) {
    var id = el.id;
    if (typeof id === 'string' && id && id.length <= MAX_NAME && NAME_RE.test(id)) add('#' + id);
    var cl = el.classList;
    if (cl) for (var i = 0; i < cl.length; i++) if (cl[i].length <= MAX_NAME && NAME_RE.test(cl[i])) add('.' + cl[i]);
  }

  function scan(node) {
    if (!node || node.nodeType !== 1) return;
    scanElement(node);
    var list = node.querySelectorAll('[id],[class]');
    for (var i = 0; i < list.length; i++) scanElement(list[i]);
  }

  function tick() {
    timer = 0;
    if (off) return;
    var nodes = queue.splice(0, queue.length);
    for (var i = 0; i < nodes.length && seen.size < MAX_SEEN; i++) scan(nodes[i]);
    while (pending.length) send({ type: 'css-tokens', tokens: pending.splice(0, BATCH) });
  }

  function later(node) {
    if (off || seen.size >= MAX_SEEN) return;
    queue.push(node);
    if (!timer) timer = setTimeout(tick, 120);
  }

  function start() {
    later(document.documentElement);
    new MutationObserver(function (records) {
      if (off || seen.size >= MAX_SEEN) return;
      for (var i = 0; i < records.length; i++) {
        var added = records[i].addedNodes;
        for (var j = 0; j < added.length; j++) if (added[j].nodeType === 1) later(added[j]);
      }
    }).observe(document.documentElement, { childList: true, subtree: true });
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', function () { later(document.documentElement); }, { once: true });
    }
  }

  // "No JavaScript on this site": the browser still thinks scripts are on, so it shows <noscript>
  // content as plain text. Show it as the page meant it (like a browser with JavaScript off would).
  // Scripts inside stay inert: parsed ones never run, and the page's header forbids them anyway.
  // The page's scripts are blocked anyway (CSP header); this also keeps the shown text from carrying any.
  function cleanNoscript(doc) {
    var bad = doc.querySelectorAll('script, iframe[srcdoc], object, embed, base, meta[http-equiv]');
    for (var i = 0; i < bad.length; i++) bad[i].remove();
    var all = doc.querySelectorAll('*');
    for (var j = 0; j < all.length; j++) {
      var el = all[j];
      for (var k = el.attributes.length - 1; k >= 0; k--) {
        var name = el.attributes[k].name.toLowerCase(), value = el.attributes[k].value;
        if (name.indexOf('on') === 0 || name === 'srcdoc' ||
            (/^(href|src|action|formaction|xlink:href|data)$/.test(name) && /^\s*(javascript|data|vbscript):/i.test(value) &&
             !/^\s*data:image\//i.test(value))) el.removeAttribute(el.attributes[k].name);
      }
    }
  }

  function showNoscript() {
    var list = document.querySelectorAll('noscript');
    for (var i = 0; i < list.length; i++) {
      var ns = list[i], html = ns.textContent;
      if (!html || !ns.parentNode) continue;
      var doc = new DOMParser().parseFromString(html, 'text/html');
      cleanNoscript(doc);
      var frag = document.createDocumentFragment();
      [doc.head, doc.body].forEach(function (part) {
        while (part && part.firstChild) frag.appendChild(document.adoptNode(part.firstChild));
      });
      ns.replaceWith(frag);
    }
  }

  send({ type: 'css-host' }).then(function (r) {
    if (r && r.nojs) {
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', showNoscript, { once: true });
      else showNoscript();
    }
    if (!r || r.off) { off = true; return; }
    if (Array.isArray(r.procedural) && r.procedural.length && window.BBProcedural) window.BBProcedural.start(r.procedural);
    if (document.documentElement) start();
  });
})();
