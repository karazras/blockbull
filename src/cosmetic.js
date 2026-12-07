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
  var classDone = new Set(); // class names already checked (pages repeat the same ones a lot)
  var done = new WeakSet();  // elements already read: each one is read once, not again for every
                             // element added around it while the page loads
  var pending = [];
  var queue = [];
  var changed = new Set(); // elements already read whose class or id changed since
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
    if (cl) for (var i = 0; i < cl.length; i++) {
      var c = cl[i];
      if (classDone.has(c)) continue;
      if (classDone.size < MAX_SEEN) classDone.add(c);
      if (c.length <= MAX_NAME && NAME_RE.test(c)) add('.' + c);
    }
  }

  function scan(node) {
    if (!node || node.nodeType !== 1 || done.has(node) || !node.isConnected) return;
    done.add(node);
    scanElement(node);
    var list = node.querySelectorAll('[id],[class]');
    for (var i = 0; i < list.length; i++) {
      var el = list[i];
      if (done.has(el)) continue;
      done.add(el);
      scanElement(el);
    }
  }

  function tick() {
    timer = 0;
    if (off) return;
    var nodes = queue.splice(0, queue.length);
    for (var i = 0; i < nodes.length && seen.size < MAX_SEEN; i++) scan(nodes[i]);
    // only the element itself: its new names (names already checked are skipped in scanElement)
    changed.forEach(function (el) { if (done.has(el) && el.isConnected) scanElement(el); });
    changed.clear();
    while (pending.length) send({ type: 'css-tokens', tokens: pending.splice(0, BATCH) });
  }

  function later(node) {
    if (off || seen.size >= MAX_SEEN || done.has(node)) return;
    queue.push(node);
    if (!timer) timer = setTimeout(tick, 120);
  }

  function start() {
    later(document.documentElement);
    new MutationObserver(function (records) {
      if (off || seen.size >= MAX_SEEN) return;
      for (var i = 0; i < records.length; i++) {
        var r = records[i];
        if (r.type === 'attributes') {
          // a class or id given to an element that was already read (e.g. an ad box filled in later)
          if (done.has(r.target) && changed.size < BATCH) {
            changed.add(r.target);
            if (!timer) timer = setTimeout(tick, 120);
          }
          continue;
        }
        var added = r.addedNodes;
        for (var j = 0; j < added.length; j++) if (added[j].nodeType === 1) later(added[j]);
      }
    }).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'id'] });
    // No second full pass at DOMContentLoaded: the observer already reports every element the
    // page adds after this first pass.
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
        // data: images only where they are shown as pictures (a data: SVG in a frame could run script)
        var picture = name === 'src' && (el.localName === 'img' || el.localName === 'source') && /^\s*data:image\//i.test(value);
        if (name.indexOf('on') === 0 || name === 'srcdoc' ||
            (/^(href|src|action|formaction|xlink:href|data)$/.test(name) && /^\s*(javascript|data|vbscript):/i.test(value) && !picture)) {
          el.removeAttribute(el.attributes[k].name);
        }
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
