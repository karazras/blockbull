/*
 * Runs in the Twitch page itself (MAIN world) before Twitch's own code.
 * Twitch plays video inside a Web Worker; we wrap window.Worker so that worker starts with our
 * playlist filter (worker-core.js + hls-utils.js) in front of Twitch's code.
 * Talks to the extension (bridge.js) with window.postMessage and to the worker with a BroadcastChannel and,
 * once the worker has it, a MessagePort of its own (the only link that works in other sites' frames).
 */
(function () {
  'use strict';
  if (window.__tsbHooked) return;
  try { Object.defineProperty(window, '__tsbHooked', { value: true }); } catch (e) { return; }

  var factory = window.__tsbHlsFactory;
  var workerMain = window.__tsbWorkerMain;
  var T = window.TSBTools || null; // twitch-tools.js: drops progress
  try { delete window.__tsbHlsFactory; delete window.__tsbWorkerMain; delete window.TSBTools; } catch (e) { /* non-configurable */ }
  if (typeof factory !== 'function' || typeof workerMain !== 'function') return;

  var TAG = '__tsb';
  var CHANNEL = 'tsb-worker-v1';
  var ORIGIN = location.origin;
  var tabId = (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : String(Math.random()).slice(2);
  var cfg = { ads: true, cover: false, coverTitle: 'Twitch ad covered', coverText: 'BlockBull hides and mutes it. The stream comes back on its own.',
    keepPlaying: true };

  function fromWorker(e) {
    var d = e && e.data;
    if (!d || d.tabId !== tabId) return;
    if (d.type === 'ad-start') window.postMessage({ __tsb: 'stat', kind: 'ad' }, ORIGIN);
    if (d.type === 'cover') { if (d.on === true) coverOn(); else coverOff(); }
    if (d.type === 'quality' && cfg.ads) lowerQuality(d);
    if (d.type === 'ad-end') restoreQuality();
    if (d.type === 'note' && typeof d.text === 'string') toHistory(d.text);
  }
  var bc = null;
  try {
    bc = new BroadcastChannel(CHANNEL);
    bc.onmessage = fromWorker;
  } catch (e) { bc = null; }

  // One MessagePort per filtered worker (see the top comment). Old ones are closed past a few.
  var ports = [];
  var MAX_PORTS = 8;
  function linkWorker(w) {
    try {
      var ch = new MessageChannel();
      ch.port1.onmessage = fromWorker;
      w.postMessage({ __tsbPort: tabId }, [ch.port2]);
      ports.push(ch.port1);
      while (ports.length > MAX_PORTS) ports.shift().close();
    } catch (e) { /* the BroadcastChannel still works on Twitch itself */ }
  }
  function toWorkers(msg) {
    if (bc) { try { bc.postMessage(msg); } catch (e) { /* closed */ } }
    ports.forEach(function (p) { try { p.postMessage(msg); } catch (e) { /* closed */ } });
  }

  // settings from bridge.js (extension storage)
  window.addEventListener('message', function (e) {
    if (e.source !== window || e.origin !== ORIGIN) return;
    var d = e.data;
    if (!d || d[TAG] !== 'cfg' || typeof d.ads !== 'boolean') return;
    cfg.ads = d.ads;
    cfg.cover = d.cover === true;
    if (typeof d.coverTitle === 'string' && d.coverTitle) cfg.coverTitle = d.coverTitle.slice(0, 120);
    if (typeof d.coverText === 'string' && d.coverText) cfg.coverText = d.coverText.slice(0, 200);
    cfg.keepPlaying = d.keepPlaying !== false;
    if (!cfg.ads || !cfg.cover) uncover();
    toWorkers({ type: 'cfg', tabId: tabId, ads: cfg.ads });
  });
  window.postMessage({ __tsb: 'hello' }, ORIGIN); // ask bridge.js for settings in case it loaded first

  // ---------- quality during a break ----------
  // Some channels have a quality (e.g. 1440p HEVC) that no ad-free version carries. The worker then asks
  // for one that does (e.g. 1080p60); the player is switched to it for the break and set back after.
  var saved = null;          // { auto, group } of the quality before the break
  var restoreTimer = 0;
  var RESTORE_MAX_MS = 5 * 60 * 1000; // set back even if the end of the break is never seen

  // the popup's ad history (bridge.js stores it)
  function toHistory(msg) { window.postMessage({ __tsb: 'note', text: String(msg).slice(0, 200) }, ORIGIN); }
  function say(msg) {
    try { console.info('[BlockBull] ' + msg); } catch (e) { /* no console */ }
    toHistory(msg);
  }

  function isPlayer(x) {
    return x && typeof x === 'object' && typeof x.getQualities === 'function' && typeof x.setQuality === 'function';
  }

  // Twitch's player object, found through React's data on the video element (walking up), or else the
  // whole React tree. null if not found.
  function findPlayer() {
    var video = document.querySelector('[data-a-target="video-player"] video') || document.querySelector('video');
    var keys = video ? Object.keys(video) : [];
    for (var i = 0; i < keys.length; i++) {
      if (keys[i].indexOf('__reactFiber') !== 0) continue;
      for (var f = video[keys[i]], up = 0; f && up < 200; f = f.return, up++) {
        var mp = f.memoizedProps && f.memoizedProps.mediaPlayerInstance;
        if (isPlayer(mp)) return mp;
        var sp = f.stateNode && f.stateNode.props && f.stateNode.props.mediaPlayerInstance;
        if (isPlayer(sp)) return sp;
      }
    }
    var root = document.getElementById('root');
    if (!root) return null;
    var rk = Object.keys(root).filter(function (k) { return k.indexOf('__reactContainer') === 0; })[0];
    var stack = rk ? [root[rk]] : [];
    for (var seen = 0; stack.length && seen < 60000; seen++) {
      var n = stack.pop();
      var p = (n.memoizedProps && n.memoizedProps.mediaPlayerInstance) ||
        (n.stateNode && n.stateNode.props && n.stateNode.props.mediaPlayerInstance);
      if (isPlayer(p)) return p;
      if (n.sibling) stack.push(n.sibling);
      if (n.child) stack.push(n.child);
    }
    return null;
  }

  function qualityList(player) {
    try { var q = player.getQualities(); return Array.isArray(q) ? q : []; } catch (e) { return []; }
  }

  function lowerQuality(d) {
    if (typeof d.group !== 'string' || !d.group) return;
    var player = findPlayer();
    if (!player) { say('no se pudo cambiar la calidad: reproductor no encontrado'); return; }
    var list = qualityList(player);
    var target = list.filter(function (q) { return q && q.group === d.group; })[0] ||
      list.filter(function (q) { return q && q.height === d.height && /^avc1/.test(q.codecs || ''); })[0];
    if (!target) { say('no se pudo cambiar la calidad: ' + d.group + ' no está en la lista'); return; }
    var now = null;
    try { now = player.getQuality(); } catch (e) { /* unknown */ }
    if (now && now.group === target.group) return;
    if (!saved) {
      var auto = false;
      try { auto = typeof player.isAutoQualityMode === 'function' && player.isAutoQualityMode(); } catch (e) { /* manual */ }
      saved = { auto: auto, group: now && now.group };
    }
    try { player.setQuality(target); } catch (e) { say('no se pudo cambiar la calidad'); return; }
    say('calidad bajada a ' + (target.name || target.group) + ' mientras dura el anuncio');
    clearTimeout(restoreTimer);
    restoreTimer = setTimeout(restoreQuality, RESTORE_MAX_MS);
  }

  function restoreQuality() {
    clearTimeout(restoreTimer);
    if (!saved) return;
    var s = saved;
    saved = null;
    var player = findPlayer();
    if (!player) return;
    try {
      if (s.auto && typeof player.setAutoQualityMode === 'function') { player.setAutoQualityMode(true); say('calidad devuelta a automática'); return; }
      var back = qualityList(player).filter(function (q) { return q && q.group === s.group; })[0];
      if (back) { player.setQuality(back); say('calidad devuelta a ' + (back.name || back.group)); }
    } catch (e) { /* leave it */ }
  }

  // ---------- cover ----------
  // When Twitch serves an ad on every version of the stream, the worker lets it play (cutting it froze the
  // video and a reload showed "offline"). By default the ad is simply shown; with "Cover Twitch ads that
  // can't be removed" on (settings page) the player is covered and muted until the break is over.
  var COVER_ATTR = 'data-blockbull-cover';
  var SAFETY_MS = 20000;   // the worker repeats "on" every playlist refresh; silence means it is gone
  var MAX_TAIL_MS = 30000; // never wait longer than this for the buffered end of the ad
  var cover = { on: false, safety: 0, off: 0, videos: [] };
  var savedMuted = new WeakMap();
  var watched = new WeakSet();

  function keepMuted() { if (cover.on && savedMuted.has(this) && !this.muted) this.muted = true; }

  function applyCover() {
    Array.prototype.forEach.call(document.querySelectorAll('video'), function (v) {
      if (!savedMuted.has(v)) { savedMuted.set(v, v.muted); cover.videos.push(v); }
      v.muted = true;
      if (!watched.has(v)) { watched.add(v); v.addEventListener('volumechange', keepMuted); }
      var box = v.parentElement;
      if (!box || box.querySelector(':scope > [' + COVER_ATTR + ']')) return;
      if (getComputedStyle(box).position === 'static') box.style.position = 'relative';
      var el = document.createElement('div');
      el.setAttribute(COVER_ATTR, '');
      el.style.cssText = 'position:absolute;inset:0;z-index:1;display:flex;flex-direction:column;align-items:center;' +
        'justify-content:center;gap:6px;padding:16px;background:#121212;color:#f3ede2;border-top:3px solid #e0313f;text-align:center;' +
        'font:600 16px/1.35 system-ui,"Segoe UI",sans-serif;pointer-events:none';
      var title = document.createElement('div');
      title.textContent = cfg.coverTitle;
      var text = document.createElement('div');
      text.style.cssText = 'font-weight:400;font-size:13px;color:#b8afa3;max-width:420px';
      text.textContent = cfg.coverText;
      el.appendChild(title);
      el.appendChild(text);
      box.appendChild(el);
    });
  }

  function uncover() {
    clearTimeout(cover.safety); clearTimeout(cover.off);
    cover.safety = cover.off = 0;
    if (!cover.on) return;
    cover.on = false;
    Array.prototype.forEach.call(document.querySelectorAll('[' + COVER_ATTR + ']'), function (el) { el.remove(); });
    cover.videos.forEach(function (v) { if (savedMuted.has(v)) { v.muted = savedMuted.get(v); savedMuted.delete(v); } });
    cover.videos = [];
  }

  function coverOn() {
    if (!cfg.ads || !cfg.cover) return;
    clearTimeout(cover.off); cover.off = 0;
    clearTimeout(cover.safety); cover.safety = setTimeout(uncover, SAFETY_MS);
    cover.on = true;
    applyCover(); // again on every refresh: Twitch may have rebuilt the player in between
  }

  // The playlist is ad-free again, but the player still has the end of the ad in its buffer.
  function coverOff() {
    if (!cover.on || cover.off) return;
    var tail = 0;
    Array.prototype.forEach.call(document.querySelectorAll('video'), function (v) {
      var b = v.buffered;
      if (b && b.length) tail = Math.max(tail, b.end(b.length - 1) - v.currentTime);
    });
    cover.off = setTimeout(uncover, Math.min(MAX_TAIL_MS, Math.max(0, tail) * 1000 + 1000));
  }

  // ---------- keep playing in a background tab ----------
  // Twitch lowers the quality (or pauses) when the tab is hidden. With "keepPlaying" the page is told
  // the tab is still visible. Added before Twitch's code runs, so this listener is the first to see it.
  var hiddenDesc = Object.getOwnPropertyDescriptor(Document.prototype, 'hidden');
  var stateDesc = Object.getOwnPropertyDescriptor(Document.prototype, 'visibilityState');
  if (hiddenDesc && hiddenDesc.get && stateDesc && stateDesc.get) {
    var realHidden = function (doc) { try { return hiddenDesc.get.call(doc); } catch (e) { return false; } };
    try {
      Object.defineProperty(document, 'hidden', {
        configurable: true, get: function () { return cfg.keepPlaying ? false : realHidden(this); }
      });
      Object.defineProperty(document, 'visibilityState', {
        configurable: true, get: function () { return cfg.keepPlaying ? 'visible' : stateDesc.get.call(this); }
      });
      window.addEventListener('visibilitychange', function (e) {
        if (cfg.keepPlaying && realHidden(document)) e.stopImmediatePropagation();
      }, true);
    } catch (e) { /* leave Twitch's normal behaviour */ }
  }

  // ---------- drops progress ----------
  // On the inventory page Twitch asks for your drops itself; a copy of that answer is read here (no
  // extra request, no token) and the progress goes to the popup through bridge.js.
  function isInventoryPage() { return location.pathname.replace(/\/+$/, '') === '/drops/inventory'; }
  function readInventory(input, promise) {
    if (!T || !isInventoryPage()) return;
    var u = typeof input === 'string' ? input : (input && input.url) || '';
    if (String(u).indexOf('https://gql.twitch.tv/') !== 0) return;
    promise.then(function (res) {
      if (!res || !res.ok) return;
      return res.clone().json().then(function (j) {
        var items = T.parseDropsProgress(j);
        if (items) window.postMessage({ __tsb: 'drops-progress', items: items }, ORIGIN);
      });
    }).catch(function () { /* not JSON, or failed: nothing to read */ });
  }

  function readText(url) {
    var x = new XMLHttpRequest();
    x.open('GET', url, false); // sync on purpose: Worker() must get its URL right away
    x.send();
    return (x.status === 200 || x.status === 0) ? x.responseText : null;
  }

  function wrapUrl(url) {
    try {
      var s = String(url);
      if (s.indexOf('blob:') !== 0) return null;
      var original = readText(s);
      if (!original || !/amazon-ivs|wasmworker/i.test(original)) return null;
      var init = { ads: cfg.ads, tabId: tabId, channelName: CHANNEL, primary: 'embed' };
      var code = '(' + workerMain.toString() + ')(' + JSON.stringify(init) + ', (' + factory.toString() + ')(), self);\n' + original;
      return URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
    } catch (e) {
      return null; // never break Twitch's player: fall back to the original worker
    }
  }

  // Client-side ads can also be requested by the page itself: fail those requests like a network
  // block would (Twitch then skips the ad). Only the two ad servers are touched.
  var H = null;
  try { H = factory(); } catch (e) { H = null; }
  function blockedAdUrl(input) {
    if (!cfg.ads || !H) return false;
    var u = typeof input === 'string' ? input : (input && input.url) || String(input);
    return H.isAdServerUrl(new URL(u, location.href).href);
  }
  var origFetch = window.fetch;
  if (typeof origFetch === 'function') {
    window.fetch = function (input, init) {
      try { if (blockedAdUrl(input)) return Promise.reject(new TypeError('Failed to fetch')); } catch (e) { /* fall through */ }
      var p = origFetch.apply(this, arguments);
      try { readInventory(input, p); } catch (e) { /* never break the page's request */ }
      return p;
    };
  }
  var XHR = window.XMLHttpRequest && window.XMLHttpRequest.prototype;
  if (XHR && typeof XHR.open === 'function' && typeof XHR.send === 'function') {
    var origOpen = XHR.open, origSend = XHR.send;
    var blockedXhr = new WeakSet();
    XHR.open = function (method, url) {
      try { if (blockedAdUrl(url)) blockedXhr.add(this); else blockedXhr.delete(this); } catch (e) { /* ignore */ }
      return origOpen.apply(this, arguments);
    };
    XHR.send = function () {
      if (!blockedXhr.has(this)) return origSend.apply(this, arguments);
      var x = this;
      setTimeout(function () {
        x.dispatchEvent(new ProgressEvent('error'));
        x.dispatchEvent(new ProgressEvent('loadend'));
      }, 0);
    };
  }

  var OrigWorker = window.Worker;
  if (typeof OrigWorker !== 'function') return;

  // Returning an object from the constructor lets us fall back to the untouched worker if starting
  // the filtered one throws (for example after a CSP change on Twitch's side).
  class TsbWorker extends OrigWorker {
    constructor(url, opts) {
      var wrapped = wrapUrl(url);
      var w = null;
      if (wrapped) {
        try { w = new OrigWorker(wrapped, opts); } catch (e) { w = null; }
        if (w) linkWorker(w);
        setTimeout(function () { URL.revokeObjectURL(wrapped); }, 30000);
      }
      if (!w) w = new OrigWorker(url, opts);
      Object.setPrototypeOf(w, new.target.prototype);
      return w;
    }
  }
  window.Worker = TsbWorker;
})();
