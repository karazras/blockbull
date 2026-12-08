(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var t = function (key) { return chrome.i18n.getMessage(key) || key; };
  var nf = new Intl.NumberFormat(chrome.i18n.getUILanguage());
  var MAX_NETWORK = 5000; // same budget as the service worker
  var settings = TSBSettings.clean(null);
  var savedFilters = '';

  document.documentElement.lang = chrome.i18n.getUILanguage().split('-')[0];
  document.querySelectorAll('[data-i18n]').forEach(function (el) { el.textContent = t(el.getAttribute('data-i18n')); });
  document.querySelectorAll('[data-i18n-placeholder]').forEach(function (el) { el.placeholder = t(el.getAttribute('data-i18n-placeholder')); });
  $('ver').textContent = 'v' + chrome.runtime.getManifest().version;
  document.title = 'BlockBull · ' + t('btnSettings');
  if (TSBSettings.DONATE_URL) { $('donate').href = TSBSettings.DONATE_URL; $('support').hidden = false; }

  var toastTimer = 0;
  function toast(msg) {
    $('toast').textContent = msg;
    $('toast').classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { $('toast').classList.remove('show'); }, 2200);
  }

  function saveSettings(patch) {
    settings = TSBSettings.clean(Object.assign({}, settings, patch));
    return chrome.storage.local.set({ settings: settings });
  }

  // ---------- filter lists ----------

  var meta = {};
  var noRoom = []; // lists switched on that the browser had no room for
  function renderLists() {
    $('web').checked = settings.web;
    $('listCards').textContent = '';
    $('regionalCards').textContent = '';
    TSBSettings.LIST_IDS.forEach(function (id) {
      var box = TSBSettings.REGIONAL_IDS.indexOf(id) === -1 ? $('listCards') : $('regionalCards');
      var label = document.createElement('label');
      label.className = 'card' + (settings.web ? '' : ' disabled');
      var text = document.createElement('span');
      var b = document.createElement('b');
      b.textContent = t('list_' + id);
      var small = document.createElement('small');
      small.textContent = t('list_' + id + '_desc');
      text.append(b, small);
      var m = meta[id];
      if (m) {
        var info = document.createElement('small');
        info.className = 'meta';
        var parts = [];
        if (m.filters) parts.push(nf.format(m.filters) + ' ' + t('optRules'));
        if (m.selectors) parts.push(nf.format(m.selectors) + ' ' + t('optSelectors'));
        info.textContent = parts.join(' · ');
        text.append(info);
      }
      if (settings.web && settings.lists[id] && noRoom.indexOf(id) !== -1) {
        var warn = document.createElement('small');
        warn.className = 'warn';
        warn.textContent = t('optNoRoom');
        text.append(warn);
      }
      var sw = document.createElement('input');
      sw.type = 'checkbox';
      sw.setAttribute('role', 'switch');
      sw.checked = settings.lists[id];
      sw.disabled = !settings.web;
      sw.addEventListener('change', function () {
        var lists = Object.assign({}, settings.lists);
        lists[id] = sw.checked;
        // the browser guarantees room for 30,000 rules; past that it depends on other extensions
        var room = sw.checked && m && m.rules ? chrome.declarativeNetRequest.getAvailableStaticRuleCount() : Promise.resolve(Infinity);
        room.then(function (n) {
          if (m && m.rules > n) { sw.checked = false; toast(t('optNoRoom')); return; }
          return saveSettings({ lists: lists }).then(function () { toast(t('optSaved')); });
        });
      });
      label.append(text, sw);
      box.append(label);
    });
  }

  $('web').addEventListener('change', function () {
    saveSettings({ web: $('web').checked }).then(function () {
      renderLists();
      toast(settings.web ? t('msgWebOn') : t('msgWebOff'));
    });
  });

  // ---------- my filters ----------

  function analyze() {
    var text = $('userFilters').value;
    var r = BBFilters.analyzeFilters(text, { strict: true });
    var info = nf.format(r.network) + ' ' + t('optFiltersNetwork') + ' · ' + nf.format(r.cosmetic) + ' ' + t('optFiltersCosmetic');
    if (r.bad.length) info += ' · ' + nf.format(r.bad.length) + ' ' + t('optFiltersBad');
    if (r.network > MAX_NETWORK) info += ' · ' + t('optFiltersTooMany');
    $('filtersInfo').textContent = info;
    var list = $('filtersBad');
    list.textContent = '';
    r.bad.slice(0, 5).forEach(function (line) {
      var li = document.createElement('li');
      var code = document.createElement('code');
      code.textContent = line.length > 160 ? line.slice(0, 160) + '…' : line;
      li.append(code);
      list.append(li);
    });
    list.hidden = !r.bad.length;
    var dirty = text !== savedFilters;
    $('filtersSave').disabled = !dirty || text.length > TSBSettings.MAX_USER_FILTERS;
    $('filtersUndo').disabled = !dirty;
  }

  var analyzeTimer = 0;
  $('userFilters').addEventListener('input', function () {
    clearTimeout(analyzeTimer);
    analyzeTimer = setTimeout(analyze, 250);
  });
  $('userFilters').maxLength = TSBSettings.MAX_USER_FILTERS;

  $('filtersSave').addEventListener('click', function () {
    var text = TSBSettings.cleanUserFilters($('userFilters').value);
    chrome.storage.local.set({ userFilters: text }).then(function () {
      savedFilters = text;
      analyze();
      toast(t('optFiltersSaved'));
    });
  });
  $('filtersUndo').addEventListener('click', function () {
    $('userFilters').value = savedFilters;
    analyze();
  });

  // ---------- sites switched off ----------

  function hostFromInput(value) {
    var v = String(value || '').trim();
    if (!v) return '';
    try { if (/^[a-z]+:\/\//i.test(v)) v = new URL(v).hostname; } catch (e) { return ''; }
    v = v.replace(/^\*\./, '').split('/')[0];
    return TSBWeb.normalizeHost(v);
  }

  function renderSites(list) {
    var ul = $('siteList');
    ul.textContent = '';
    list.forEach(function (site) {
      var li = document.createElement('li');
      var span = document.createElement('span');
      span.textContent = site;
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ghost';
      btn.textContent = t('optRemove');
      btn.addEventListener('click', function () {
        chrome.storage.local.get('sitesOff').then(function (r) {
          var next = TSBWeb.cleanSites(r.sitesOff).filter(function (s) { return s !== site; });
          return chrome.storage.local.set({ sitesOff: next });
        }).then(function () { toast(t('optSiteRemoved')); });
      });
      li.append(span, btn);
      ul.append(li);
    });
    $('sitesEmpty').hidden = list.length > 0;
  }

  // Sites with their own settings (set in the popup's "Settings for this site"), and the
  // advanced mode's "Everywhere" rules as the first row.
  var siteRulesNow = {}, globalNow = TSBSiteRules.cleanGlobal(null);

  // isSite: a site's entry (switches + grid); otherwise the Everywhere column (grid only).
  function describe(e, isSite) {
    var parts = !isSite ? [] : TSBSiteRules.UI_SWITCHES.filter(function (k) { return TSBSiteRules.switchOn(e, k); })
      .map(function (k) { return t('siteSw_' + k); });
    TSBSiteRules.TYPE_ROWS.forEach(function (row) {
      var v = e.types[row];
      if (!v || (isSite && v === 'block' && (row === '3p-script' || row === '3p-frame'))) return; // shown as a switch
      parts.push(t('gridRow_' + row.replace('-', '')) + ': ' + t(v === 'block' ? 'siteBlock' : 'siteAllow'));
    });
    if (e.block.length) parts.push(t('optSumBlocked') + ': ' + e.block.join(', '));
    if (e.allow.length) parts.push(t('optSumAllowed') + ': ' + e.allow.join(', '));
    return parts.join(' · ');
  }

  function renderSiteRules() {
    var rules = siteRulesNow;
    var ul = $('siteRuleList');
    ul.textContent = '';
    var hosts = Object.keys(rules).sort();
    var rows = hosts.map(function (h) { return { host: h, label: h, e: rules[h] }; });
    var g = globalNow;
    if (g.block.length || g.allow.length || Object.keys(g.types).length) rows.unshift({ host: '', label: t('optEverywhere'), e: g });
    rows.forEach(function (row) {
      var host = row.host;
      var li = document.createElement('li');
      var what = document.createElement('span');
      what.className = 'what';
      var name = document.createElement('span');
      name.textContent = row.label;
      var small = document.createElement('small');
      small.textContent = describe(row.e, !!host);
      what.append(name, small);
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ghost';
      btn.textContent = t('optRemove');
      btn.addEventListener('click', function () {
        if (!host) {
          chrome.storage.local.set({ globalRules: TSBSiteRules.cleanGlobal(null) }).then(function () { toast(t('optSiteRuleRemoved')); });
          return;
        }
        chrome.storage.local.get('siteRules').then(function (r) {
          var next = TSBSiteRules.cleanSiteRules(r.siteRules);
          delete next[host];
          return chrome.storage.local.set({ siteRules: next });
        }).then(function () { toast(t('optSiteRuleRemoved')); });
      });
      li.append(what, btn);
      ul.append(li);
    });
    $('siteRulesEmpty').hidden = rows.length > 0;
  }

  $('siteForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var host = hostFromInput($('siteInput').value);
    if (!host) { toast(t('optSiteInvalid')); return; }
    chrome.storage.local.get('sitesOff').then(function (r) {
      var list = TSBWeb.cleanSites(r.sitesOff).filter(function (s) { return s !== host; });
      list.unshift(host);
      return chrome.storage.local.set({ sitesOff: TSBWeb.cleanSites(list) });
    }).then(function () {
      $('siteInput').value = '';
      toast(t('optSiteAdded'));
    });
  });

  // ---------- backup ----------

  $('exportBtn').addEventListener('click', function () {
    chrome.storage.local.get(['settings', 'userFilters', 'sitesOff', 'siteRules', 'globalRules', 'customLists']).then(function (r) {
      var file = BBBackup.makeBackup(r, chrome.runtime.getManifest().version);
      var url = URL.createObjectURL(new Blob([JSON.stringify(file, null, 2)], { type: 'application/json' }));
      var a = document.createElement('a');
      a.href = url;
      a.download = 'blockbull-backup-' + file.exported.slice(0, 10) + '.json';
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
      toast(t('optExported'));
    });
  });

  $('importBtn').addEventListener('click', function () { $('importFile').click(); });
  $('importFile').addEventListener('change', function () {
    var f = $('importFile').files[0];
    $('importFile').value = '';
    if (!f) return;
    if (f.size > BBBackup.MAX_BYTES) { toast(t('optImportBad')); return; }
    f.text().then(function (text) {
      var data = BBBackup.parseBackup(text);
      if (!data) { toast(t('optImportBad')); return; }
      if (!window.confirm(t('optImportConfirm'))) return;
      var urls = data.customLists; // addresses only: the worker downloads them
      delete data.customLists;
      return chrome.storage.local.set(data).then(function () {
        toast(t('optImported'));
        return chrome.runtime.sendMessage({ type: 'custom-set', urls: urls });
      }).then(function (r) { if (r && !r.ok && r.failed.length) toast(errText('network')); });
    }).catch(function () { toast(t('optImportBad')); });
  });

  // ---------- Twitch ----------

  TSBSettings.INTERVALS.forEach(function (m) {
    var o = document.createElement('option');
    o.value = String(m);
    o.textContent = m + ' ' + t('minutes');
    $('interval').appendChild(o);
  });

  function renderTwitch(stats) {
    $('ads').checked = settings.ads;
    $('coverAds').checked = settings.coverAds;
    $('coverAds').disabled = !settings.ads;
    TSBSettings.TWITCH_SWITCHES.forEach(function (k) { $(k).checked = settings[k]; });
    $('drops').checked = settings.drops;
    $('interval').value = String(settings.intervalMin);
    $('interval').disabled = !settings.drops;
    stats = stats || {};
    $('adsInfo').textContent = nf.format(Number(stats.ads) || 0) + ' ' + t('statSkipped');
    $('dropsInfo').textContent = nf.format(Number(stats.drops) || 0) + ' ' + t('statClaimed');
  }

  $('ads').addEventListener('change', function () { saveSettings({ ads: $('ads').checked }); });
  $('coverAds').addEventListener('change', function () { saveSettings({ coverAds: $('coverAds').checked }); });
  TSBSettings.TWITCH_SWITCHES.forEach(function (k) {
    $(k).addEventListener('change', function () { var p = {}; p[k] = $(k).checked; saveSettings(p); });
  });
  $('drops').addEventListener('change', function () { saveSettings({ drops: $('drops').checked }); });
  $('interval').addEventListener('change', function () { saveSettings({ intervalMin: parseInt($('interval').value, 10) }); });
  $('reset').addEventListener('click', function () {
    chrome.runtime.sendMessage({ type: 'reset-stats' }).then(function (r) {
      toast(r && r.ok ? t('msgReset') : t('msgError'));
    });
  });

  // ---------- navigation highlight ----------

  var links = Array.prototype.slice.call(document.querySelectorAll('nav a'));
  function markNav() {
    var current = links[0];
    links.forEach(function (a) {
      var sec = document.querySelector(a.getAttribute('href'));
      if (sec && sec.getBoundingClientRect().top < 140) current = a;
    });
    links.forEach(function (a) { a.classList.toggle('active', a === current); });
  }
  window.addEventListener('scroll', markNav, { passive: true });

  $('advanced').addEventListener('change', function () {
    saveSettings({ advanced: $('advanced').checked }).then(function () { toast(t('optSaved')); });
  });

  // ---------- lists from other sources (added by web address) ----------

  function errText(code) { return t('customErr_' + String(code || 'network').replace(/-/g, '')); }

  function customAction(type, url, okKey, btn) {
    if (btn) btn.disabled = true;
    if (type !== 'custom-remove') toast(t('optCustomLoading'));
    return chrome.runtime.sendMessage({ type: type, url: url }).then(function (r) {
      toast(r && r.ok ? t(okKey) : errText(r && r.error));
      return !!(r && r.ok);
    }).catch(function () { toast(errText('network')); return false; })
      .finally(function () { if (btn) btn.disabled = false; });
  }

  function renderCustom(lists) {
    var ul = $('customLists');
    ul.textContent = '';
    lists.forEach(function (l) {
      var li = document.createElement('li');
      var what = document.createElement('span');
      what.className = 'what';
      var name = document.createElement('span');
      name.textContent = l.title || l.url;
      name.title = l.url;
      var small = document.createElement('small');
      var parts = [];
      if (l.title) parts.push(l.url);
      parts.push(nf.format(l.filters) + ' ' + t('optRules'), nf.format(l.cosmetic) + ' ' + t('optSelectors'));
      if (l.updated) parts.push(t('optCustomDate') + ' ' + new Date(l.updated).toLocaleDateString(chrome.i18n.getUILanguage()));
      small.textContent = parts.join(' · ');
      what.append(name, small);
      if (l.error) {
        var err = document.createElement('small');
        err.className = 'err';
        err.textContent = errText(l.error);
        what.append(err);
      }
      var upd = document.createElement('button');
      upd.type = 'button';
      upd.className = 'ghost';
      upd.textContent = t('optUpdate');
      upd.addEventListener('click', function () { customAction('custom-update', l.url, 'optCustomUpdated', upd); });
      var del = document.createElement('button');
      del.type = 'button';
      del.className = 'ghost';
      del.textContent = t('optRemove');
      del.addEventListener('click', function () { customAction('custom-remove', l.url, 'optCustomRemoved', del); });
      li.append(what, upd, del);
      ul.append(li);
    });
    $('customEmpty').hidden = lists.length > 0;
  }

  $('customForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var url = BBCustomLists.cleanListUrl($('customInput').value);
    if (!url) { toast(errText('not-https')); return; }
    customAction('custom-add', url, 'optCustomAdded', $('customAdd')).then(function (ok) { if (ok) $('customInput').value = ''; });
  });

  // ---------- sync between computers ----------

  function syncMsg(type, mode) {
    return chrome.runtime.sendMessage({ type: type, mode: mode }).catch(function () { return null; });
  }

  function renderSync(st) {
    if (!st) return;
    $('syncOn').checked = st.on;
    var info = '';
    if (st.on && st.error === 'too-big') info = t('optSyncTooBig');
    else if (st.on && st.at) info = t('optSyncLast') + ' ' + new Date(st.at).toLocaleString(chrome.i18n.getUILanguage());
    $('syncInfo').textContent = info;
  }

  function syncTurnOn(mode) {
    $('syncAsk').hidden = true;
    syncMsg('sync-enable', mode).then(function (st) {
      if (!st) { $('syncOn').checked = false; toast(t('msgError')); return; } // sync stays off
      renderSync(st);
      toast(t('optSyncOn'));
    });
  }

  $('syncOn').addEventListener('change', function () {
    if (!$('syncOn').checked) {
      $('syncAsk').hidden = true;
      syncMsg('sync-disable').then(function (st) { renderSync(st); toast(t('optSyncOff')); });
      return;
    }
    $('syncOn').checked = false; // on once you choose, if the account already has settings
    syncMsg('sync-status').then(function (st) {
      if (st && st.remoteAt) {
        $('syncAskText').textContent = t('optSyncAsk') + ' ' + new Date(st.remoteAt).toLocaleString(chrome.i18n.getUILanguage()) + '.';
        $('syncAsk').hidden = false;
      } else syncTurnOn('upload');
    });
  });
  $('syncUseRemote').addEventListener('click', function () { syncTurnOn('download'); });
  $('syncUpload').addEventListener('click', function () { syncTurnOn('upload'); });
  $('syncCancel').addEventListener('click', function () { $('syncAsk').hidden = true; });
  syncMsg('sync-status').then(renderSync);

  // ---------- keyboard shortcuts ----------

  function renderShortcuts() {
    if (!chrome.commands) return;
    chrome.commands.getAll().then(function (cmds) {
      var ul = $('shortcutList');
      ul.textContent = '';
      cmds.forEach(function (c) {
        if (!c.description) return;
        var li = document.createElement('li');
        var key = document.createElement('kbd');
        key.textContent = c.shortcut || t('optShortcutNone');
        var what = document.createElement('span');
        what.textContent = c.description;
        li.append(key, what);
        ul.append(li);
      });
    }).catch(function () { /* not available */ });
  }
  renderShortcuts();
  // coming back from brave://extensions/shortcuts
  document.addEventListener('visibilitychange', function () { if (!document.hidden) renderShortcuts(); });

  // ---------- load ----------

  Promise.all([
    chrome.storage.local.get(['settings', 'stats', 'sitesOff', 'userFilters', 'siteRules', 'globalRules', 'customLists', 'listsNoRoom']),
    fetch('../rules/lists.json').then(function (r) { return r.json(); }).catch(function () { return []; })
  ]).then(function (res) {
    var r = res[0];
    (Array.isArray(res[1]) ? res[1] : []).forEach(function (m) { if (m && typeof m.id === 'string') meta[m.id] = m; });
    settings = TSBSettings.clean(r.settings);
    noRoom = Array.isArray(r.listsNoRoom) ? r.listsNoRoom : [];
    savedFilters = TSBSettings.cleanUserFilters(r.userFilters);
    $('userFilters').value = savedFilters;
    renderLists();
    analyze();
    renderSites(TSBWeb.cleanSites(r.sitesOff));
    siteRulesNow = TSBSiteRules.cleanSiteRules(r.siteRules);
    globalNow = TSBSiteRules.cleanGlobal(r.globalRules);
    renderSiteRules();
    renderCustom(BBCustomLists.cleanCustomLists(r.customLists));
    $('advanced').checked = settings.advanced;
    renderTwitch(r.stats);
    markNav();
  });

  chrome.storage.onChanged.addListener(function (changes, area) {
    if (area !== 'local') return;
    if (changes.listsNoRoom) noRoom = Array.isArray(changes.listsNoRoom.newValue) ? changes.listsNoRoom.newValue : [];
    if (changes.settings) settings = TSBSettings.clean(changes.settings.newValue);
    if (changes.settings || changes.listsNoRoom) renderLists();
    if (changes.sitesOff) renderSites(TSBWeb.cleanSites(changes.sitesOff.newValue));
    if (changes.siteRules) siteRulesNow = TSBSiteRules.cleanSiteRules(changes.siteRules.newValue);
    if (changes.globalRules) globalNow = TSBSiteRules.cleanGlobal(changes.globalRules.newValue);
    if (changes.siteRules || changes.globalRules) renderSiteRules();
    if (changes.customLists) renderCustom(BBCustomLists.cleanCustomLists(changes.customLists.newValue));
    if (changes.syncOn || changes.syncAt || changes.syncError) syncMsg('sync-status').then(renderSync);
    if (changes.settings) $('advanced').checked = settings.advanced;
    if (changes.settings || changes.stats) {
      chrome.storage.local.get('stats').then(function (s) { renderTwitch(s.stats); });
    }
    // a filter added with the element picker while this page is open
    if (changes.userFilters) {
      var next = TSBSettings.cleanUserFilters(changes.userFilters.newValue);
      if ($('userFilters').value === savedFilters) $('userFilters').value = next;
      savedFilters = next;
      analyze();
    }
  });
})();
