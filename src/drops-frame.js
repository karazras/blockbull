/*
 * Page script (main world) in the hidden drops frame only (see src/drops.js): the Twitch page loaded
 * there can't take the keyboard focus from the tab you are watching (it focuses its own dialogs, which
 * would stop your typing in the chat). Everywhere else it does nothing.
 */
(function () {
  'use strict';
  if (window === window.top || new URLSearchParams(location.search).get('tsb') !== 'auto') return;
  var none = function () { /* no focus from the hidden frame */ };
  [window.HTMLElement, window.SVGElement, window.MathMLElement].forEach(function (C) {
    try { if (C && C.prototype) C.prototype.focus = none; } catch (e) { /* frozen */ }
  });
  try { window.focus = none; } catch (e) { /* frozen */ }
})();
