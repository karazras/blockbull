/* BlockBull stub for Google Publisher Tag: the page's ad setup code runs, no ad is ever requested. */
(function () {
  'use strict';
  var noop = function () {};
  function chain(names, extra) {
    var o = extra || {};
    names.forEach(function (n) { if (!(n in o)) o[n] = function () { return o; }; });
    return o;
  }
  var SLOT = ['addService', 'clearCategoryExclusions', 'clearTargeting', 'defineSizeMapping', 'set', 'setCategoryExclusion',
    'setClickUrl', 'setCollapseEmptyDiv', 'setConfig', 'setForceSafeFrame', 'setSafeFrameConfig', 'setTargeting', 'updateTargetingFromMap'];
  function slot(path, div) {
    return chain(SLOT, {
      getAdUnitPath: function () { return path || ''; }, getSlotElementId: function () { return div || ''; },
      getTargeting: function () { return []; }, getTargetingKeys: function () { return []; },
      getResponseInformation: function () { return null; }, getSizes: function () { return []; },
      get: function () { return null; }, getAttributeKeys: function () { return []; }
    });
  }
  var listeners = [];
  var pubads = chain(['clear', 'clearCategoryExclusions', 'clearTagForChildDirectedTreatment', 'clearTargeting', 'collapseEmptyDivs',
    'defineOutOfPagePassback', 'definePassback', 'disableInitialLoad', 'display', 'enableAsyncRendering', 'enableLazyLoad',
    'enableSingleRequest', 'enableSyncRendering', 'enableVideoAds', 'refresh', 'removeEventListener', 'set', 'setCategoryExclusion',
    'setCentering', 'setCookieOptions', 'setForceSafeFrame', 'setLocation', 'setPrivacySettings', 'setPublisherProvidedId',
    'setRequestNonPersonalizedAds', 'setSafeFrameConfig', 'setTagForChildDirectedTreatment', 'setTargeting', 'setVideoContent',
    'updateCorrelator'], {
    addEventListener: function (type, fn) { listeners.push([type, fn]); return pubads; },
    get: function () { return null; }, getAttributeKeys: function () { return []; }, getTargeting: function () { return []; },
    getTargetingKeys: function () { return []; }, getSlots: function () { return []; }, isInitialLoadDisabled: function () { return true; }
  });
  var gt = window.googletag || {};
  var queue = Array.isArray(gt.cmd) ? gt.cmd : [];
  gt.apiReady = true;
  gt.pubadsReady = true;
  gt.pubads = function () { return pubads; };
  gt.companionAds = function () { return chain(['addEventListener', 'enableSyncLoading', 'setRefreshUnfilledSlots']); };
  gt.content = function () { return chain(['addEventListener', 'setContent']); };
  gt.defineSlot = function (path, size, div) { return slot(path, div); };
  gt.defineOutOfPageSlot = function (path, div) { return slot(path, div); };
  gt.destroySlots = function () { return true; };
  gt.disablePublisherConsole = noop;
  gt.display = noop;
  gt.enableServices = noop;
  gt.getVersion = function () { return ''; };
  gt.openConsole = noop;
  gt.setAdIframeTitle = noop;
  gt.setConfig = noop;
  gt.sizeMapping = function () { var b = chain(['addSize']); b.build = function () { return []; }; return b; };
  gt.secureSignalProviders = { push: noop, clearAllCache: noop };
  gt.cmd = { push: function (fn) { try { if (typeof fn === 'function') fn.call(window); } catch (e) { /* page code */ } return 1; } };
  window.googletag = gt;
  queue.forEach(function (fn) { gt.cmd.push(fn); });
})();
