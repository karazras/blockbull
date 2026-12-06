/* BlockBull stub for Amazon's apstag: bid requests answer "no bids" at once. */
(function () {
  'use strict';
  var noop = function () {};
  var api = {
    fetchBids: function (cfg, cb) { if (typeof cb === 'function') setTimeout(function () { try { cb([]); } catch (e) { /* page code */ } }, 1); },
    init: noop, setDisplayBids: noop, targetingKeys: function () { return []; }, renderImp: noop, dpa: noop, rpa: noop, upa: noop
  };
  var old = window.apstag;
  window.apstag = api;
  if (old && Array.isArray(old._Q)) old._Q.forEach(function (c) { if (c && c[0] === 'f') api.fetchBids.apply(null, c[1] || []); });
})();
