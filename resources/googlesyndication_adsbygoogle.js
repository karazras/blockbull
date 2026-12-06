/* BlockBull stub for Google AdSense: accepts ad slots and marks them as filled with nothing. */
(function () {
  'use strict';
  var mark = function () {
    document.querySelectorAll('ins.adsbygoogle').forEach(function (ins) {
      ins.setAttribute('data-adsbygoogle-status', 'done');
      ins.setAttribute('data-ad-status', 'unfilled');
    });
  };
  var api = { loaded: true, push: function () { mark(); } };
  var old = window.adsbygoogle;
  window.adsbygoogle = api;
  if (Array.isArray(old)) old.forEach(function () { mark(); });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mark, { once: true });
  else mark();
})();
