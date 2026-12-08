/*
 * Content script (isolated world) on Twitch and on Twitch players inside other sites: presses
 * "Start watching" on content classification warnings (autoStart). The 18+ warning is never accepted
 * for you. It is the same button you would click; nothing else on the page is touched.
 */
(function () {
  'use strict';
  var GATES = [
    { key: 'autoStart', sel: '[data-a-target="content-classification-gate-overlay-start-watching-button"]' }
  ];
  var current = TSBSettings.clean(null);
  var clicked = new WeakSet();
  var pending = 0;

  function sweep() {
    pending = 0;
    GATES.forEach(function (g) {
      if (!current[g.key]) return;
      Array.prototype.forEach.call(document.querySelectorAll(g.sel), function (b) {
        if (clicked.has(b) || b.disabled || !b.getClientRects().length) return;
        clicked.add(b);
        b.click();
      });
    });
  }

  function soon() { if (!pending) pending = setTimeout(sweep, 250); }

  chrome.storage.local.get('settings').then(function (r) {
    current = TSBSettings.clean(r.settings);
    soon();
  }).catch(function () { /* storage unavailable: defaults */ });

  chrome.storage.onChanged.addListener(function (changes, area) {
    if (area === 'local' && changes.settings) { current = TSBSettings.clean(changes.settings.newValue); soon(); }
  });

  new MutationObserver(function () {
    if (current.autoStart) soon();
  }).observe(document, { childList: true, subtree: true });
})();
