/*
 * Runs in the Twitch page itself (MAIN world) before Twitch's own code.
 * Twitch plays video inside a Web Worker; we wrap window.Worker so that worker starts with our
 * playlist filter (worker-core.js + hls-utils.js) in front of Twitch's code.
 * Talks to the extension (bridge.js) with window.postMessage and to the worker with a BroadcastChannel.
 */
(function () {
  'use strict';
  if (window.__tsbHooked) return;
  try { Object.defineProperty(window, '__tsbHooked', { value: true }); } catch (e) { return; }

  var factory = window.__tsbHlsFactory;
  var workerMain = window.__tsbWorkerMain;
  try { delete window.__tsbHlsFactory; delete window.__tsbWorkerMain; } catch (e) { /* non-configurable */ }
  if (typeof factory !== 'function' || typeof workerMain !== 'function') return;

  var TAG = '__tsb';
  var CHANNEL = 'tsb-worker-v1';
  var ORIGIN = location.origin;
  var tabId = (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : String(Math.random()).slice(2);
  var cfg = { ads: true };

  var bc = null;
  try {
    bc = new BroadcastChannel(CHANNEL);
    bc.onmessage = function (e) {
      var d = e.data;
      if (!d || d.tabId !== tabId) return;
      if (d.type === 'ad-start') window.postMessage({ __tsb: 'stat', kind: 'ad' }, ORIGIN);
    };
  } catch (e) { bc = null; }

  // settings from bridge.js (extension storage)
  window.addEventListener('message', function (e) {
    if (e.source !== window || e.origin !== ORIGIN) return;
    var d = e.data;
    if (!d || d[TAG] !== 'cfg' || typeof d.ads !== 'boolean') return;
    cfg.ads = d.ads;
    if (bc) bc.postMessage({ type: 'cfg', tabId: tabId, ads: cfg.ads });
  });
  window.postMessage({ __tsb: 'hello' }, ORIGIN); // ask bridge.js for settings in case it loaded first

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
        setTimeout(function () { URL.revokeObjectURL(wrapped); }, 30000);
      }
      if (!w) w = new OrigWorker(url, opts);
      Object.setPrototypeOf(w, new.target.prototype);
      return w;
    }
  }
  window.Worker = TsbWorker;
})();
