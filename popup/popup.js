(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var t = function (key) { return chrome.i18n.getMessage(key) || key; };
  var settings = TSBSettings.clean(null);
  var stats = { ads: 0, drops: 0 };
  // the active tab: kind is 'web', 'twitch' or 'none' (browser pages, new tab...)
  var site = { tabId: null, host: '', kind: 'none', off: false };
  var siteRules = {};      // all sites' own settings (chrome.storage.local "siteRules")
  var globalRules = TSBSiteRules.cleanGlobal(null); // advanced mode's "All" column ("globalRules")
  var pageDomains = null;  // { host: requests } other sites this page loaded from
  var notes = [];          // Twitch ad history ("twitchNotes"), newest first
  var dropsProgress = null; // { at, items } read from the drops inventory ("dropsProgress")
  var logItems = [];       // what the rules did in this tab (session storage "log:<tabId>")
  var HAS_LOG = !!(chrome.declarativeNetRequest && chrome.declarativeNetRequest.onRuleMatchedDebug);

  document.documentElement.lang = chrome.i18n.getUILanguage().split('-')[0];
  Array.prototype.forEach.call(document.querySelectorAll('[data-i18n]'), function (el) {
    el.textContent = t(el.getAttribute('data-i18n'));
  });
  Array.prototype.forEach.call(document.querySelectorAll('[data-i18n-title]'), function (el) {
    el.title = t(el.getAttribute('data-i18n-title'));
    if (el.tagName !== 'TH') el.setAttribute('aria-label', el.title);
  });
  $('ver').textContent = 'v' + chrome.runtime.getManifest().version;

  var MESSAGES = {
    started: t('msgStarted'),
    'inventory-open': t('msgInventoryOpen'),
    'no-twitch': t('msgNoTwitch'),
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
    renderSitePanel(state);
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
    renderHistory();
    renderDrops();
    renderLog(state);
  }

  // ---------- ad history, drops progress, request log ----------

  function hhmm(ms) {
    return new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  }

  function li(cls) { var el = document.createElement('li'); if (cls) el.className = cls; return el; }
  function span(cls, text, tag) { var el = document.createElement(tag || 'span'); el.className = cls; el.textContent = text; return el; }

  function renderHistory() {
    var list = TSBTools.cleanNotes(notes);
    var ul = $('history');
    ul.textContent = '';
    list.forEach(function (n) {
      var el = li();
      el.appendChild(span('meta', hhmm(n.t), 'time'));
      el.appendChild(document.createTextNode(n.text));
      ul.appendChild(el);
    });
    $('historyEmpty').hidden = list.length > 0;
  }

  function renderDrops() {
    var box = $('dropsProgress');
    var items = dropsProgress && TSBTools.cleanDropsProgress(dropsProgress.items);
    box.hidden = !settings.drops || !items || !items.length;
    box.textContent = '';
    if (box.hidden) return;
    items.forEach(function (d) {
      var row = document.createElement('div');
      row.className = 'drop';
      row.appendChild(span('', d.campaign || d.drop, 'b'));
      var pct = Math.floor(d.cur * 100 / d.req);
      var left = d.req - d.cur;
      var line = (d.drop && d.drop !== d.campaign ? d.drop + ' · ' : '') + (d.game ? d.game + ' · ' : '') +
        pct + ' % · ' + (left > 0 ? left + ' ' + t('dropsLeft') : t('dropsReady'));
      row.appendChild(span('', line, 'small'));
      var bar = document.createElement('progress');
      bar.max = d.req; bar.value = d.cur;
      row.appendChild(bar);
      box.appendChild(row);
    });
    var at = new Date(Number(dropsProgress.at) || 0).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    box.appendChild(span('when', t('dropsUpdated') + ' ' + at, 'p'));
  }

  function listName(id) {
    if (id === '_dynamic') return t('logMine');
    if (id === '_session') return t('logSite');
    return chrome.i18n.getMessage('list_' + id) || id;
  }

  function renderLog(state) {
    var panel = $('logPanel');
    // The store build has no request log (the browser only gives it to extensions loaded by hand).
    panel.hidden = !HAS_LOG || (state !== 'on' && state !== 'off');
    if (panel.hidden) return;
    var ul = $('log');
    ul.textContent = '';
    var kinds = { block: t('logBlocked'), allow: t('logAllowed'), clean: t('logCleaned') };
    logItems.slice(0, TSBTools.MAX_LOG).forEach(function (e) {
      if (!e || typeof e.url !== 'string') return;
      var kind = kinds[e.kind] ? e.kind : 'block';
      var el = li(kind);
      el.appendChild(span('meta', hhmm(Number(e.t) || 0), 'time'));
      el.appendChild(span('kind', kinds[kind]));
      el.appendChild(span('meta', listName(String(e.list || '')) + (e.type ? ' · ' + e.type : '')));
      el.appendChild(span('url', e.url));
      ul.appendChild(el);
    });
    var n = ul.children.length;
    $('logCount').hidden = !n;
    $('logCount').textContent = String(n);
    $('logEmpty').hidden = n > 0;
    $('logBar').hidden = !n;
  }

  // ---------- settings for this site ----------

  function entry() { return TSBSiteRules.cleanEntry(siteRules[site.host]); }

  function saveEntry(e) {
    var next = Object.assign({}, siteRules);
    next[site.host] = e;
    siteRules = TSBSiteRules.cleanSiteRules(next);
    chrome.storage.local.set({ siteRules: siteRules });
    $('applyBar').hidden = false;
    renderSitePanel(heroState());
  }

  function saveGlobal(g) {
    globalRules = TSBSiteRules.cleanGlobal(g);
    chrome.storage.local.set({ globalRules: globalRules });
    $('applyBar').hidden = false;
    renderSitePanel(heroState());
  }

  function renderSitePanel(state) {
    var panel = $('sitePanel');
    panel.hidden = state !== 'on';
    if (panel.hidden) return;
    var e = entry();
    var adv = settings.advanced;
    var count = TSBSiteRules.SWITCHES.filter(function (k) { return e[k]; }).length + Object.keys(e.types).length +
      e.block.length + e.allow.length;
    $('siteCount').hidden = !count;
    $('siteCount').textContent = String(count);

    var box = $('siteSwitches');
    var mode = adv ? 'adv' : 'simple';
    if (box.dataset.mode !== mode) {
      box.textContent = '';
      box.dataset.mode = mode;
      // in advanced mode the 3rd-party scripts/frames switches are rows of the table
      TSBSiteRules.UI_SWITCHES.filter(function (k) { return !adv || TSBSiteRules.SWITCHES.indexOf(k) !== -1; }).forEach(function (k) {
        var label = document.createElement('label');
        label.className = 'row';
        var b = document.createElement('b');
        b.textContent = t('siteSw_' + k);
        var sw = document.createElement('input');
        sw.type = 'checkbox';
        sw.setAttribute('role', 'switch');
        sw.dataset.key = k;
        sw.addEventListener('change', function () {
          saveEntry(TSBSiteRules.setSwitch(entry(), k, sw.checked));
        });
        label.append(b, sw);
        box.append(label);
      });
    }
    box.querySelectorAll('input').forEach(function (sw) { sw.checked = TSBSiteRules.switchOn(e, sw.dataset.key); });
    $('domainsTitle').hidden = adv;
    $('domains').hidden = adv;
    $('gridWrap').hidden = !adv;
    if (adv) { $('domainsEmpty').hidden = true; renderGrid(e); } else renderDomains(e);
  }

  // Other sites this page used, most requests first, plus any named in the rules shown.
  function domainNames(lists) {
    var counts = Object.assign({}, pageDomains || {});
    lists.forEach(function (d) { if (!(d in counts)) counts[d] = 0; });
    return {
      counts: counts,
      names: Object.keys(counts).sort(function (a, b) { return counts[b] - counts[a] || (a < b ? -1 : 1); }).slice(0, 60)
    };
  }

  // ---------- advanced mode: uBlock Origin-style table ----------

  var NEXT = { '': 'block', block: 'allow', allow: '' };
  function domainState(e, d) { return e.block.indexOf(d) !== -1 ? 'block' : e.allow.indexOf(d) !== -1 ? 'allow' : ''; }
  function setDomain(e, d, v) {
    e.block = e.block.filter(function (x) { return x !== d; });
    e.allow = e.allow.filter(function (x) { return x !== d; });
    if (v) e[v].push(d);
    return e;
  }

  function cell(label, col, state, onPick) {
    var td = document.createElement('td');
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'cell' + (state ? ' ' + state : '');
    b.setAttribute('aria-label', label + ' – ' + t(col) + ': ' + t(state === 'block' ? 'siteBlock' : state === 'allow' ? 'siteAllow' : 'gridNone'));
    b.addEventListener('click', function () { onPick(NEXT[state]); });
    td.append(b);
    return td;
  }

  function gridRow(label, title, n, cells) {
    var tr = document.createElement('tr');
    var th = document.createElement('th');
    th.scope = 'row';
    th.textContent = label;
    if (title) th.title = title;
    if (n) { var s = document.createElement('span'); s.className = 'n'; s.textContent = ' ' + n; th.append(s); }
    tr.append(th);
    cells.forEach(function (c) { tr.append(c); });
    return tr;
  }

  function renderGrid(e) {
    var body = $('grid');
    body.textContent = '';
    var g = globalRules;
    TSBSiteRules.TYPE_ROWS.forEach(function (row) {
      var label = t('gridRow_' + row.replace('-', ''));
      body.append(gridRow(label, '', 0, [
        cell(label, 'gridAllTitle', g.types[row] || '', function (v) {
          var next = TSBSiteRules.cleanGlobal(globalRules);
          if (v) next.types[row] = v; else delete next.types[row];
          saveGlobal(next);
        }),
        cell(label, 'gridHereTitle', e.types[row] || '', function (v) {
          var cur = entry();
          if (v) cur.types[row] = v; else delete cur.types[row];
          saveEntry(cur);
        })
      ]));
    });
    var d = domainNames(e.block.concat(e.allow, g.block, g.allow));
    d.names.forEach(function (name) {
      var tr = gridRow(name, name, d.counts[name], [
        cell(name, 'gridAllTitle', domainState(g, name), function (v) { saveGlobal(setDomain(TSBSiteRules.cleanGlobal(globalRules), name, v)); }),
        cell(name, 'gridHereTitle', domainState(e, name), function (v) { saveEntry(setDomain(entry(), name, v)); })
      ]);
      tr.className = 'site';
      body.append(tr);
    });
  }

  function renderDomains(e) {
    var ul = $('domains');
    ul.textContent = '';
    var d = domainNames(e.block.concat(e.allow));
    var counts = d.counts, names = d.names;
    names.forEach(function (d) {
      var li = document.createElement('li');
      var state = e.block.indexOf(d) !== -1 ? 'blocked' : e.allow.indexOf(d) !== -1 ? 'allowed' : '';
      li.className = state;
      var name = document.createElement('span');
      name.className = 'name';
      name.textContent = d;
      name.title = d;
      var n = document.createElement('span');
      n.className = 'n';
      n.textContent = counts[d] ? String(counts[d]) : '';
      li.append(name, n);
      [['block', 'blocked'], ['allow', 'allowed']].forEach(function (p) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'dbtn ' + p[0];
        btn.textContent = t(p[0] === 'block' ? 'siteBlock' : 'siteAllow');
        btn.setAttribute('aria-pressed', String(state === p[1]));
        btn.addEventListener('click', function () {
          var cur = entry();
          var on = state !== p[1];
          cur.block = cur.block.filter(function (x) { return x !== d; });
          cur.allow = cur.allow.filter(function (x) { return x !== d; });
          if (on) cur[p[0]].push(d);
          saveEntry(cur);
        });
        li.append(btn);
      });
      ul.append(li);
    });
    $('domainsEmpty').hidden = names.length > 0 || pageDomains === null;
  }

  // Other sites this page loaded something from (read in the page; only host names come back).
  function readPageDomains() {
    if (heroState() !== 'on' || site.tabId === null) return;
    chrome.scripting.executeScript({
      target: { tabId: site.tabId, frameIds: [0] },
      func: function () {
        var m = {};
        performance.getEntriesByType('resource').forEach(function (e) {
          try { var h = new URL(e.name).hostname; m[h] = (m[h] || 0) + 1; } catch (x) { /* not a URL */ }
        });
        return m;
      }
    }).then(function (res) {
      var raw = res && res[0] && res[0].result && typeof res[0].result === 'object' ? res[0].result : {};
      var own = TSBSiteRules.siteOf(site.host);
      pageDomains = {};
      Object.keys(raw).slice(0, 2000).forEach(function (h) {
        var host = TSBWeb.normalizeHost(h);
        if (host && host.indexOf('.') !== -1 && TSBSiteRules.siteOf(host) !== own) pageDomains[host] = Number(raw[h]) || 0;
      });
      renderSitePanel(heroState());
    }).catch(function () { pageDomains = {}; renderSitePanel(heroState()); });
  }

  $('reloadTab').addEventListener('click', function () {
    if (site.tabId === null) return;
    chrome.tabs.reload(site.tabId).then(function () { window.close(); }).catch(function () { /* tab closed */ });
  });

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
    settings = TSBSettings.clean(Object.assign({}, settings, { // what only the settings page sets stays as is
      ads: $('ads').checked,
      web: $('web').checked,
      drops: $('drops').checked,
      intervalMin: parseInt($('interval').value, 10)
    }));
    chrome.storage.local.set({ settings: settings });
    render();
  }

  // ---------- load ----------

  Promise.all([
    chrome.storage.local.get(['settings', 'stats', 'sitesOff', 'siteRules', 'globalRules', 'twitchNotes', 'dropsProgress']),
    chrome.tabs.query({ active: true, currentWindow: true }).catch(function () { return []; })
  ]).then(function (res) {
    var r = res[0], tab = res[1] && res[1][0];
    settings = TSBSettings.clean(r.settings);
    stats = r.stats || stats;
    notes = r.twitchNotes || [];
    dropsProgress = r.dropsProgress || null;
    siteRules = TSBSiteRules.cleanSiteRules(r.siteRules);
    globalRules = TSBSiteRules.cleanGlobal(r.globalRules);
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
    readPageDomains();
    loadLog();
  });

  function logKey() { return 'log:' + site.tabId; }
  function loadLog() {
    if (site.tabId === null) return;
    chrome.storage.session.get(logKey()).then(function (r) {
      logItems = Array.isArray(r[logKey()]) ? r[logKey()] : [];
      renderLog(heroState());
    }).catch(function () { /* no session storage */ });
  }

  chrome.storage.onChanged.addListener(function (changes, area) {
    if (area === 'session' && site.tabId !== null && changes[logKey()]) {
      logItems = changes[logKey()].newValue || [];
      renderLog(heroState());
      return;
    }
    if (area !== 'local') return;
    if (changes.stats) stats = changes.stats.newValue || stats;
    if (changes.settings) settings = TSBSettings.clean(changes.settings.newValue);
    if (changes.twitchNotes) notes = changes.twitchNotes.newValue || [];
    if (changes.dropsProgress) dropsProgress = changes.dropsProgress.newValue || null;
    // changed in Settings or by sync while this panel is open: keep them, so the next click here doesn't undo it
    if (changes.siteRules) siteRules = TSBSiteRules.cleanSiteRules(changes.siteRules.newValue);
    if (changes.globalRules) globalRules = TSBSiteRules.cleanGlobal(changes.globalRules.newValue);
    if (changes.stats || changes.settings || changes.twitchNotes || changes.dropsProgress) render();
    else if (changes.siteRules || changes.globalRules) renderSitePanel(heroState());
  });

  $('logClear').addEventListener('click', function () {
    chrome.runtime.sendMessage({ type: 'log-clear', tabId: site.tabId }).catch(function () { /* worker asleep */ });
  });

  // ---------- actions ----------

  // "Protected on this site": the worker stores the switched-off host, puts its rule in place and
  // only then reloads the tab, so the page never loads again with the old setting.
  $('power').addEventListener('click', function () {
    if (heroState() !== 'on' && heroState() !== 'off') return;
    var turnOff = !site.off;
    $('power').disabled = true;
    chrome.runtime.sendMessage({ type: 'site-off', tabId: site.tabId, off: turnOff }).then(function (r) {
      if (!r || !r.ok) throw new Error('not switched');
      site.off = turnOff;
      render();
      $('status').textContent = turnOff ? t('msgSiteOff') : t('msgSiteOn');
    }).catch(function () { $('status').textContent = MESSAGES.error; })
      .then(function () { $('power').disabled = false; });
  });

  if (TSBSettings.DONATE_URL) { $('donate').href = TSBSettings.DONATE_URL; $('donate').hidden = false; }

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
