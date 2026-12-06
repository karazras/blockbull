(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var t = function (key) { return chrome.i18n.getMessage(key) || key; };
  var settings = TSBSettings.clean(null);
  var stats = { ads: 0, drops: 0 };
  // the active tab: kind is 'web', 'twitch' or 'none' (browser pages, new tab...)
  var site = { tabId: null, host: '', kind: 'none', off: false };

  document.documentElement.lang = chrome.i18n.getUILanguage().split('-')[0];
  Array.prototype.forEach.call(document.querySelectorAll('[data-i18n]'), function (el) {
    el.textContent = t(el.getAttribute('data-i18n'));
  });
  Array.prototype.forEach.call(document.querySelectorAll('[data-i18n-title]'), function (el) {
    el.title = t(el.getAttribute('data-i18n-title'));
    el.setAttribute('aria-label', el.title);
  });
  $('ver').textContent = 'v' + chrome.runtime.getManifest().version;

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

  function covers(entry, host) { return host === entry || host.slice(-(entry.length + 1)) === '.' + entry; }

  // ---------- render ----------

  function heroState() {
    if (site.kind === 'twitch') return 'twitch';
    if (site.kind !== 'web') return 'none';
    if (!settings.web) return 'paused';
    return site.off ? 'off' : 'on';
  }

  function render() {
    var state = heroState();
    $('hero').dataset.state = state;
    $('host').textContent = site.kind === 'none' ? t('popupNoSite') : site.host;
    var power = $('power');
    power.hidden = state === 'none';
    $('pick').hidden = state !== 'on';
    $('zap').hidden = state === 'none';
    power.disabled = state === 'paused' || state === 'twitch';
    power.setAttribute('aria-pressed', String(state === 'on'));
    $('powerText').textContent = {
      on: t('popupSiteOn'), off: t('popupSiteOff'), paused: t('popupWebPaused'), twitch: t('popupSiteTwitch')
    }[state] || '';
    if (state === 'twitch') {
      $('count').textContent = String(Number(stats.ads) || 0);
      $('countLabel').textContent = t('ringTwitch');
    } else {
      $('countLabel').textContent = t('ringBlocked');
      if (state !== 'on') $('count').textContent = '–';
    }

    $('web').checked = settings.web;
    $('ads').checked = settings.ads;
    $('drops').checked = settings.drops;
    $('interval').value = String(settings.intervalMin);
    $('interval').disabled = !settings.drops;
    var nLists = TSBSettings.enabledLists(settings).length;
    $('webInfo').textContent = nLists + ' ' + t(nLists === 1 ? 'popupListOne' : 'popupListMany');
    $('adsInfo').textContent = (Number(stats.ads) || 0) + ' ' + t('statSkipped');
    $('dropsInfo').textContent = (Number(stats.drops) || 0) + ' ' + t('statClaimed');
  }

  // Requests blocked on this page by the list rulesets (exceptions from the lists don't count).
  // Needs activeTab, granted when the popup is opened; the browser allows ~20 reads per 10 min.
  function loadCount() {
    if (heroState() !== 'on' || site.tabId === null) return;
    Promise.all([
      chrome.declarativeNetRequest.getMatchedRules({ tabId: site.tabId }),
      fetch('../rules/allow-ids.json').then(function (r) { return r.json(); })
    ]).then(function (res) {
      var allow = res[1] || {};
      var sets = {};
      Object.keys(allow).forEach(function (id) { sets[id] = new Set(Array.isArray(allow[id]) ? allow[id] : []); });
      var n = res[0].rulesMatchedInfo.filter(function (m) {
        return sets[m.rule.rulesetId] && !sets[m.rule.rulesetId].has(m.rule.ruleId);
      }).length;
      if (heroState() === 'on') $('count').textContent = String(n);
    }).catch(function () { /* over the read limit: keep the dash */ });
  }

  function save() {
    settings = TSBSettings.clean({
      lists: settings.lists, // set in the settings page: keep as is
      ads: $('ads').checked,
      web: $('web').checked,
      drops: $('drops').checked,
      intervalMin: parseInt($('interval').value, 10)
    });
    chrome.storage.local.set({ settings: settings });
    render();
  }

  // ---------- load ----------

  Promise.all([
    chrome.storage.local.get(['settings', 'stats', 'sitesOff']),
    chrome.tabs.query({ active: true, currentWindow: true }).catch(function () { return []; })
  ]).then(function (res) {
    var r = res[0], tab = res[1] && res[1][0];
    settings = TSBSettings.clean(r.settings);
    stats = r.stats || stats;
    var u = null;
    try { u = tab && new URL(tab.url); } catch (e) { u = null; }
    var host = u && (u.protocol === 'https:' || u.protocol === 'http:') ? TSBWeb.normalizeHost(u.hostname) : '';
    if (host) {
      site.tabId = tab.id;
      site.host = host;
      site.kind = TSBWeb.isTwitchHost(host) ? 'twitch' : 'web';
      site.off = TSBWeb.cleanSites(r.sitesOff).some(function (e) { return covers(e, host); });
    }
    render();
    loadCount();
  });

  chrome.storage.onChanged.addListener(function (changes, area) {
    if (area !== 'local') return;
    if (changes.stats) stats = changes.stats.newValue || stats;
    if (changes.settings) settings = TSBSettings.clean(changes.settings.newValue);
    if (changes.stats || changes.settings) render();
  });

  // ---------- actions ----------

  // "Protected on this site": stored as a list of switched-off hosts; the worker turns it into one rule.
  $('power').addEventListener('click', function () {
    if (heroState() !== 'on' && heroState() !== 'off') return;
    var turnOff = !site.off;
    chrome.storage.local.get('sitesOff').then(function (r) {
      var list = TSBWeb.cleanSites(r.sitesOff).filter(function (e) { return !covers(e, site.host); });
      if (turnOff) list.unshift(site.host); // newest first, so a full list never drops it
      return chrome.storage.local.set({ sitesOff: TSBWeb.cleanSites(list) });
    }).then(function () {
      site.off = turnOff;
      render();
      $('status').textContent = turnOff ? t('msgSiteOff') : t('msgSiteOn');
      // give the worker a moment to update its rule, then reload so the change applies
      setTimeout(function () { chrome.tabs.reload(site.tabId).catch(function () { /* tab closed */ }); }, 300);
    }).catch(function () { $('status').textContent = MESSAGES.error; });
  });

  $('openSettings').addEventListener('click', function () {
    chrome.runtime.openOptionsPage().then(function () { window.close(); });
  });

  // Element picker: the service worker injects it into this tab; the popup closes so you can click the page.
  $('pick').addEventListener('click', function () {
    if (heroState() !== 'on') return;
    chrome.runtime.sendMessage({ type: 'picker-start', tabId: site.tabId }).then(function (r) {
      if (r && r.result === 'ok') window.close();
      else $('status').textContent = t('msgPickFailed');
    }).catch(function () { $('status').textContent = t('msgPickFailed'); });
  });

  // Temporary removal: click things away until the page reloads (nothing is saved).
  $('zap').addEventListener('click', function () {
    if (site.tabId === null) return;
    chrome.runtime.sendMessage({ type: 'zapper-start', tabId: site.tabId }).then(function (r) {
      if (r && r.result === 'ok') window.close();
      else $('status').textContent = t('msgPickFailed');
    }).catch(function () { $('status').textContent = t('msgPickFailed'); });
  });

  $('web').addEventListener('change', function () {
    save();
    $('status').textContent = settings.web ? t('msgWebOn') : t('msgWebOff');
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
