(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var settings = TSBSettings.clean(null);
  var site = { tabId: null, host: '' }; // the active tab, for "On for this site"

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
    $('web').checked = settings.web;
    $('site').disabled = !settings.web || !site.host || TSBWeb.isTwitchHost(site.host);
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
      web: $('web').checked,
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
  $('web').addEventListener('change', function () {
    save();
    $('status').textContent = settings.web ? t('msgWebOn') : t('msgWebOff');
  });

  // "On for this site": stored as a list of switched-off hosts; the worker turns it into one rule.
  function covers(entry, host) { return host === entry || host.slice(-(entry.length + 1)) === '.' + entry; }

  chrome.tabs.query({ active: true, currentWindow: true }).then(function (tabs) {
    var tab = tabs && tabs[0];
    var u = null;
    try { u = tab && new URL(tab.url); } catch (e) { u = null; }
    if (!u || (u.protocol !== 'https:' && u.protocol !== 'http:')) return;
    site.tabId = tab.id;
    site.host = TSBWeb.normalizeHost(u.hostname);
    if (!site.host) return;
    $('siteRow').hidden = false;
    if (TSBWeb.isTwitchHost(site.host)) {
      $('siteHost').textContent = t('popupSiteTwitch');
      $('site').checked = true;
      render();
      return;
    }
    $('siteHost').textContent = site.host;
    return chrome.storage.local.get('sitesOff').then(function (r) {
      var list = TSBWeb.cleanSites(r.sitesOff);
      $('site').checked = !list.some(function (e) { return covers(e, site.host); });
      render();
    });
  }).catch(function () { /* no tab info */ });

  $('site').addEventListener('change', function () {
    var on = $('site').checked;
    chrome.storage.local.get('sitesOff').then(function (r) {
      var list = TSBWeb.cleanSites(r.sitesOff).filter(function (e) { return !covers(e, site.host); });
      if (!on) list.unshift(site.host); // newest first, so a full list never drops it
      return chrome.storage.local.set({ sitesOff: TSBWeb.cleanSites(list) });
    }).then(function () {
      $('status').textContent = on ? t('msgSiteOn') : t('msgSiteOff');
      // give the worker a moment to update its rule, then reload so the change applies
      setTimeout(function () { chrome.tabs.reload(site.tabId).catch(function () { /* tab closed */ }); }, 300);
    }).catch(function () { $('status').textContent = MESSAGES.error; });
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
