(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var settings = TSBSettings.clean(null);

  var t = function (key) { return chrome.i18n.getMessage(key) || key; };

  document.documentElement.lang = chrome.i18n.getUILanguage().split('-')[0];
  Array.prototype.forEach.call(document.querySelectorAll('[data-i18n]'), function (el) {
    el.textContent = t(el.getAttribute('data-i18n'));
  });

  var MESSAGES = {
    opened: t('msgOpened'),
    'inventory-open': t('msgInventoryOpen'),
    busy: t('msgBusy'),
    off: t('msgOff'),
    error: t('msgError')
  };

  TSBSettings.INTERVALS.forEach(function (m) {
    var o = document.createElement('option');
    o.value = String(m);
    o.textContent = m + ' ' + t('minutes');
    $('interval').appendChild(o);
  });

  function render(stats) {
    $('ads').checked = settings.ads;
    $('drops').checked = settings.drops;
    $('interval').value = String(settings.intervalMin);
    $('interval').disabled = !settings.drops;
    if (stats) {
      $('nAds').textContent = String(Number(stats.ads) || 0);
      $('nDrops').textContent = String(Number(stats.drops) || 0);
    }
  }

  function save() {
    settings = TSBSettings.clean({
      ads: $('ads').checked,
      drops: $('drops').checked,
      intervalMin: parseInt($('interval').value, 10)
    });
    chrome.storage.local.set({ settings: settings });
    render();
  }

  chrome.storage.local.get(['settings', 'stats']).then(function (r) {
    settings = TSBSettings.clean(r.settings);
    render(r.stats || {});
  });

  chrome.storage.onChanged.addListener(function (changes, area) {
    if (area === 'local' && changes.stats) render(changes.stats.newValue || {});
  });

  $('ads').addEventListener('change', function () {
    save();
    $('status').textContent = settings.ads ? t('msgAdsOn') : t('msgAdsOff');
  });
  $('drops').addEventListener('change', save);
  $('interval').addEventListener('change', save);

  $('checkNow').addEventListener('click', function () {
    $('status').textContent = t('msgChecking');
    chrome.runtime.sendMessage({ type: 'check-now' }).then(function (r) {
      $('status').textContent = MESSAGES[r && r.result] || MESSAGES.error;
    }).catch(function () { $('status').textContent = MESSAGES.error; });
  });

  $('reset').addEventListener('click', function () {
    chrome.runtime.sendMessage({ type: 'reset-stats' }).then(function (r) {
      $('status').textContent = r && r.ok ? t('msgReset') : MESSAGES.error;
    }).catch(function () { $('status').textContent = MESSAGES.error; });
  });
})();
