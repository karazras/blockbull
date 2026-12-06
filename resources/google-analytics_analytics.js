/* BlockBull stub for Google Analytics (analytics.js): nothing is sent, but "hitCallback" and
   ready callbacks still run so links and forms that wait for them keep working. */
(function () {
  'use strict';
  var w = window;
  var name = typeof w.GoogleAnalyticsObject === 'string' && /^[A-Za-z_$][\w$]*$/.test(w.GoogleAnalyticsObject) ? w.GoogleAnalyticsObject : 'ga';
  var noop = function () {};
  function tracker() { return { get: noop, set: noop, send: noop }; }
  function ga() {
    var args = arguments;
    var last = args[args.length - 1];
    if (typeof args[0] === 'function') { try { args[0](tracker()); } catch (e) { /* page code */ } return; }
    if (last && typeof last === 'object' && typeof last.hitCallback === 'function') {
      try { last.hitCallback(); } catch (e) { /* page code */ }
    }
  }
  ga.create = tracker;
  ga.getByName = function () { return tracker(); };
  ga.getAll = function () { return []; };
  ga.remove = noop;
  ga.loaded = true;
  var old = w[name];
  w[name] = ga;
  var q = old && Array.isArray(old.q) ? old.q : [];
  q.forEach(function (args) { ga.apply(null, args); });
  // gtag.js style
  var dl = w.dataLayer;
  if (dl && typeof dl === 'object' && typeof dl.hide === 'object' && typeof dl.hide.end === 'function') {
    try { dl.hide.end(); } catch (e) { /* page code */ }
  }
})();
