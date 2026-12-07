/*
 * Content script (isolated world): links the page hook (main-world.js) with extension storage.
 * Sends the Twitch settings to the page and forwards ad counters, the ad history and the drops progress
 * to the service worker. Page scripts can post these messages too, so they are limited and re-checked.
 */
(function () {
  'use strict';
  var ORIGIN = location.origin;
  var current = TSBSettings.clean(null);
  var lastStat = 0;
  var noteTimes = [];     // at most 10 history notes every 10 s
  var lastProgress = 0;   // at most one drops progress every 5 s

  function postCfg() {
    window.postMessage({
      __tsb: 'cfg', ads: current.ads, cover: current.coverAds, keepPlaying: current.keepPlaying,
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

  function send(msg) {
    try {
      chrome.runtime.sendMessage(msg).catch(function () { /* worker asleep */ });
    } catch (err) { /* extension reloaded: context gone */ }
  }

  window.addEventListener('message', function (e) {
    if (e.source !== window || e.origin !== ORIGIN) return;
    var d = e.data;
    if (!d || typeof d !== 'object') return;
    if (d.__tsb === 'hello') { postCfg(); return; }
    // page scripts can post this too, so at most one count every 5 s (an ad break lasts longer)
    if (d.__tsb === 'stat' && d.kind === 'ad' && Date.now() - lastStat > 5000) {
      lastStat = Date.now();
      send({ type: 'stat', kind: 'ad' });
      return;
    }
    var now = Date.now();
    if (d.__tsb === 'note' && typeof d.text === 'string' && d.text) {
      noteTimes = noteTimes.filter(function (t) { return now - t < 10000; });
      if (noteTimes.length >= 10) return;
      noteTimes.push(now);
      send({ type: 'note', text: d.text.slice(0, 200) });
      return;
    }
    if (d.__tsb === 'drops-progress' && Array.isArray(d.items) && now - lastProgress > 5000) {
      lastProgress = now;
      // the service worker checks each item (twitch-tools.js is injected once per page, in the MAIN world)
      send({ type: 'drops-progress', items: d.items.slice(0, 10) });
    }
  });
})();
