/*
 * Content script (isolated world): links the page hook (main-world.js) with extension storage.
 * Sends the "block ads" setting to the page and forwards ad counters to the service worker.
 */
(function () {
  'use strict';
  var ORIGIN = location.origin;
  var current = TSBSettings.clean(null);
  var lastStat = 0;

  function postCfg() {
    window.postMessage({
      __tsb: 'cfg', ads: current.ads, cover: current.coverAds,
      coverTitle: chrome.i18n.getMessage('coverTitle'), coverText: chrome.i18n.getMessage('coverText')
    }, ORIGIN);
  }

  chrome.storage.local.get('settings').then(function (r) {
    current = TSBSettings.clean(r.settings);
    postCfg();
  }).catch(function () { /* storage unavailable: page keeps its default (ads blocked) */ });

  chrome.storage.onChanged.addListener(function (changes, area) {
    if (area !== 'local' || !changes.settings) return;
    current = TSBSettings.clean(changes.settings.newValue);
    postCfg();
  });

  window.addEventListener('message', function (e) {
    if (e.source !== window || e.origin !== ORIGIN) return;
    var d = e.data;
    if (!d || typeof d !== 'object') return;
    if (d.__tsb === 'hello') { postCfg(); return; }
    // page scripts can post this too, so at most one count every 5 s (an ad break lasts longer)
    if (d.__tsb === 'stat' && d.kind === 'ad' && Date.now() - lastStat > 5000) {
      lastStat = Date.now();
      try {
        chrome.runtime.sendMessage({ type: 'stat', kind: 'ad' }).catch(function () { /* worker asleep */ });
      } catch (err) { /* extension reloaded: context gone */ }
    }
  });
})();
