/*
 * "Block pop-ups" for one site (switch in the popup's "Settings for this site"). Registered by the
 * service worker only for the sites where you switched it on; runs in the page before its scripts.
 * Scripts can't open new windows; links you click yourself still work.
 */
(function () {
  'use strict';
  var none = function () { return null; };
  try { Object.defineProperty(window, 'open', { value: none, writable: false, configurable: false }); }
  catch (e) { try { window.open = none; } catch (e2) { /* page froze it first */ } }
  // a script "clicking" a link that opens a new tab
  document.addEventListener('click', function (e) {
    if (e.isTrusted) return;
    var a = e.target && e.target.closest ? e.target.closest('a[target], area[target]') : null;
    if (a && a.target && a.target.toLowerCase() !== '_self' && a.target.toLowerCase() !== '_top' && a.target.toLowerCase() !== '_parent') e.preventDefault();
  }, true);
})();
