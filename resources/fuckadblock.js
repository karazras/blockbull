/* BlockBull stub for the FuckAdBlock / BlockAdBlock detectors: they always report "no ad blocker". */
(function () {
  'use strict';
  function Detector() {}
  var p = Detector.prototype;
  p.check = function () { this._run(false); return true; };
  p.emitEvent = function () { return this; };
  p.clearEvent = function () { this._done = []; this._found = []; };
  p.setOption = function () { return this; };
  p.onDetected = function (fn) { (this._found || (this._found = [])).push(fn); return this; };
  p.onNotDetected = function (fn) { var self = this; (this._done || (this._done = [])).push(fn); setTimeout(function () { self._run(false); }, 1); return this; };
  p._run = function () { (this._done || []).splice(0).forEach(function (fn) { try { fn(); } catch (e) { /* page code */ } }); };
  ['fuckAdBlock', 'blockAdBlock', 'sniffAdBlock'].forEach(function (n) { window[n] = new Detector(); });
  window.FuckAdBlock = window.BlockAdBlock = window.SniffAdBlock = Detector;
})();
