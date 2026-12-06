/* BlockBull stub for Google Tag Manager: pages waiting for a tag to finish ("eventCallback") carry on. */
(function () {
  'use strict';
  var w = window;
  function run(item) {
    if (item && typeof item === 'object' && typeof item.eventCallback === 'function') {
      setTimeout(function () { try { item.eventCallback(); } catch (e) { /* page code */ } }, 1);
    }
  }
  var dl = Array.isArray(w.dataLayer) ? w.dataLayer : [];
  dl.forEach(run);
  dl.push = function () {
    for (var i = 0; i < arguments.length; i++) run(arguments[i]);
    return Array.prototype.push.apply(this, arguments);
  };
  w.dataLayer = dl;
  w.ga = w.ga || function () {};
  w.google_tag_manager = w.google_tag_manager || {};
})();
