/* BlockBull stub for the old Google Analytics (ga.js / _gaq). */
(function () {
  'use strict';
  var noop = function () {};
  var tracker = new Proxy({}, { get: function (t, k) { return k === '_getName' ? function () { return ''; } : noop; } });
  var gat = { _createTracker: function () { return tracker; }, _getTracker: function () { return tracker; }, _getTrackerByName: function () { return tracker; },
    _anonymizeIp: noop, _forceSSL: noop };
  function push() {
    for (var i = 0; i < arguments.length; i++) {
      var a = arguments[i];
      if (typeof a === 'function') { try { a(); } catch (e) { /* page code */ } }
      else if (Array.isArray(a) && a[0] === '_link' && typeof a[1] === 'string') { try { location.href = a[1]; } catch (e) { /* bad url */ } }
    }
  }
  var old = window._gaq;
  window._gat = gat;
  window._gaq = { push: push };
  if (Array.isArray(old)) push.apply(null, old);
})();
