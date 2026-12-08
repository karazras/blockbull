/*
 * Service worker: counters, settings, the periodic drop check and web-wide blocking.
 * While you watch a Twitch channel, every N minutes it opens the drops inventory in a muted
 * background tab; drops.js presses "Claim" there and the tab is closed again.
 * Web-wide blocking: the browser applies the bundled rulesets (rules/*.json); this worker only
 * switches them on/off, keeps the "off on this site" rule and injects the hiding CSS for cosmetic.js.
 * "My filters" (written in the settings page or picked with the element picker) are compiled here
 * into dynamic rules and extra hiding selectors.
 */
importScripts('settings.js', 'web-rules.js', 'filter-compiler.js', 'site-rules.js', 'custom-lists.js', 'bg-custom-lists.js',
  'backup.js', 'sync-data.js', 'bg-sync.js', 'twitch-tools.js');

var INVENTORY_URL = 'https://www.twitch.tv/drops/inventory?tsb=auto';
var TWITCH_TABS = 'https://www.twitch.tv/*';
var CLOSE_AFTER_MIN = 3;   // safety net if the inventory page never reports back
var NOT_CHANNELS = new Set([
  '', 'directory', 'drops', 'settings', 'subscriptions', 'wallet', 'inventory', 'search', 'downloads',
  'p', 'jobs', 'turbo', 'friends', 'messages', 'payments', 'prime', 'store', 'videos', 'popout', 'moderator',
  'u', 'login', 'signup', 'following', 'manager', 'broadcast', 'team', 'clips', 'bits', 'help', 'collections',
  'activate', 'redeem', 'privacy', 'legal', 'creatorcamp', 'event', 'twitchcon'
]);

var SITES_RULE_ID = 1;
var MALWARE_RULE_ID = 2;     // sends page loads of malware sites to the warning page
var PROCEED_RULE_BASE = 100; // session rules for "Enter anyway" (100-199, gone when the browser closes)
var USER_RULE_BASE = 1000;   // dynamic rule ids for "My filters" start here
var MAX_USER_RULES = 5000;   // the browser's guaranteed budget for dynamic rules
var PICKER_TTL_MS = 10 * 60 * 1000;

async function getSettings() {
  var r = await chrome.storage.local.get('settings');
  return TSBSettings.clean(r.settings);
}

function parse(url) {
  try { return new URL(url); } catch (e) { return null; }
}

function isTwitch(u) { return !!u && u.protocol === 'https:' && u.hostname === 'www.twitch.tv'; }
// Twitch's player inside other sites (an iframe) runs the same ad filter
function isTwitchPlayer(u) { return !!u && u.protocol === 'https:' && u.hostname === 'player.twitch.tv'; }

function isChannel(url) {
  var u = parse(url);
  if (!isTwitch(u)) return false;
  var parts = u.pathname.split('/').filter(Boolean);
  return parts.length >= 1 && parts.length <= 2 && !NOT_CHANNELS.has(parts[0].toLowerCase());
}

function isInventory(url) {
  var u = parse(url);
  return isTwitch(u) && u.pathname.replace(/\/+$/, '') === '/drops/inventory';
}

async function schedule() {
  var s = await getSettings();
  await chrome.alarms.clear('drops');
  if (s.drops) chrome.alarms.create('drops', { delayInMinutes: 1, periodInMinutes: s.intervalMin });
}

// Alarms can be lost when the extension is disabled and enabled again: recreate on every start.
async function ensureAlarm() {
  var s = await getSettings();
  var a = await chrome.alarms.get('drops');
  if (s.drops && (!a || a.periodInMinutes !== s.intervalMin)) await schedule();
  if (!s.drops && a) await chrome.alarms.clear('drops');
}

// Everything that touches the counters or the auto tab runs one after another.
var queue = Promise.resolve();
function serial(fn) {
  var run = queue.then(fn);
  queue = run.catch(function () { /* keep the queue alive */ });
  return run;
}
// For events nobody waits on: a step that fails stays quiet instead of an "Uncaught (in promise)"
// on the extensions page (what matters is recorded where it happens).
function serialQuiet(fn) { serial(fn).catch(function () { /* see above */ }); }

function bump(kind) {
  return serial(async function () {
    var r = await chrome.storage.local.get('stats');
    var st = r.stats && typeof r.stats === 'object' ? r.stats : {};
    var next = { ads: Number(st.ads) || 0, drops: Number(st.drops) || 0 };
    next[kind] += 1;
    await chrome.storage.local.set({ stats: next });
  });
}

async function autoTab() {
  var r = await chrome.storage.session.get('autoTabId');
  if (typeof r.autoTabId !== 'number') return null;
  try { return await chrome.tabs.get(r.autoTabId); } catch (e) {
    await chrome.storage.session.remove('autoTabId');
    return null;
  }
}

// Only ever closes the tab the extension opened, and only if it is still the inventory in the background.
async function closeAutoTab(tabId) {
  var tab = await autoTab();
  if (!tab || (tabId !== undefined && tabId !== tab.id)) return;
  await chrome.storage.session.remove('autoTabId');
  await chrome.alarms.clear('drops-close');
  // If you switched to it, it's yours now: leave it. Otherwise close it, even if Twitch redirected it
  // (e.g. to the login page), as long as it is still on twitch.tv.
  if (tab.active || !isTwitch(parse(tab.url || tab.pendingUrl))) return;
  await chrome.tabs.remove(tab.id).catch(function () { /* already closed */ });
}

// force = true from the popup button: check even if no channel is open.
async function checkDrops(force) {
  var s = await getSettings();
  if (!s.drops) return 'off';
  if (await autoTab() !== null) return 'busy';
  var tabs = await chrome.tabs.query({ url: TWITCH_TABS });
  if (tabs.some(function (t) { return isInventory(t.url); })) return 'inventory-open';
  if (!force && !tabs.some(function (t) { return isChannel(t.url); })) return 'not-watching';
  var tab = await chrome.tabs.create({ url: INVENTORY_URL, active: false });
  await chrome.storage.session.set({ autoTabId: tab.id });
  chrome.tabs.update(tab.id, { muted: true }).catch(function () { /* fine */ });
  await chrome.alarms.clear('drops-close');
  chrome.alarms.create('drops-close', { delayInMinutes: CLOSE_AFTER_MIN });
  return 'opened';
}

// ---------- web-wide blocking ----------

async function getSitesOff() {
  var r = await chrome.storage.local.get('sitesOff');
  return TSBWeb.cleanSites(r.sitesOff);
}

// Lists the browser had no room for are saved in listsNoRoom (the settings page shows them).
async function syncRulesets() {
  var s = await getSettings();
  var on = s.web ? TSBSettings.enabledLists(s) : [];
  var off = TSBSettings.LIST_IDS.filter(function (id) { return on.indexOf(id) === -1; });
  var noRoom = [];
  try {
    await chrome.declarativeNetRequest.updateEnabledRulesets({ enableRulesetIds: on, disableRulesetIds: off });
  } catch (e) {
    // Too many rules all together: switch them on one by one, in order, skipping the ones that don't fit.
    await chrome.declarativeNetRequest.updateEnabledRulesets({ disableRulesetIds: off }).catch(function () { /* keep going */ });
    for (var i = 0; i < on.length; i++) {
      try { await chrome.declarativeNetRequest.updateEnabledRulesets({ enableRulesetIds: [on[i]] }); } catch (e2) { noRoom.push(on[i]); }
    }
  }
  var r = await chrome.storage.local.get('listsNoRoom');
  var before = Array.isArray(r.listsNoRoom) ? r.listsNoRoom : [];
  if (before.join() !== noRoom.join()) await chrome.storage.local.set({ listsNoRoom: noRoom });
}

async function getUserFilters() {
  var r = await chrome.storage.local.get('userFilters');
  return TSBSettings.cleanUserFilters(r.userFilters);
}

// "My filters" -> dynamic rules (ids from USER_RULE_BASE). A rule the browser refuses is skipped alone.
async function syncUserRules() {
  var s = await getSettings();
  var text = s.web ? await getUserFilters() : '';
  var rules = BBFilters.compileNetwork(text, { strict: true }).rules.slice(0, MAX_USER_RULES);
  rules.forEach(function (r, i) { r.id = USER_RULE_BASE + i; });
  var old = (await chrome.declarativeNetRequest.getDynamicRules())
    .map(function (r) { return r.id; })
    .filter(function (id) { return id >= USER_RULE_BASE && id < USER_RULE_BASE + MAX_USER_RULES; });
  try {
    await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds: old, addRules: rules });
  } catch (e) {
    await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds: old });
    await addRulesSafely(rules); // in halves, so one refused rule doesn't take thousands of calls
  }
}

// One dynamic rule lets everything through on the sites you switched off.
async function syncSites() {
  var sites = await getSitesOff();
  await chrome.declarativeNetRequest.updateDynamicRules({
    removeRuleIds: [SITES_RULE_ID],
    addRules: sites.length ? [{
      id: SITES_RULE_ID,
      priority: 1000,
      action: { type: 'allowAllRequests' },
      condition: { requestDomains: sites, resourceTypes: ['main_frame', 'sub_frame'] }
    }] : []
  });
}

// ---------- per-site settings (popup "Settings for this site") ----------

var POPUP_SCRIPT_ID = 'bb-no-popups';

async function syncSiteRules() {
  var s = await getSettings();
  var r = await chrome.storage.local.get(['siteRules', 'sitesOff', 'globalRules']);
  var out = s.web ? TSBSiteRules.compileSiteRules(r.siteRules, r.sitesOff, r.globalRules) : { rules: [], popupHosts: [] };
  var old = (await chrome.declarativeNetRequest.getDynamicRules())
    .map(function (x) { return x.id; })
    .filter(function (id) { return id >= TSBSiteRules.RULE_BASE && id < TSBSiteRules.RULE_BASE + 10000; });
  try {
    await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds: old, addRules: out.rules });
  } catch (e) { // one rule the browser refuses (e.g. no room left) must not cost all the others
    await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds: old });
    await addRulesSafely(out.rules);
  }
  var had = await chrome.scripting.getRegisteredContentScripts({ ids: [POPUP_SCRIPT_ID] });
  if (had.length) await chrome.scripting.unregisterContentScripts({ ids: [POPUP_SCRIPT_ID] });
  if (out.popupHosts.length) {
    await chrome.scripting.registerContentScripts([{
      id: POPUP_SCRIPT_ID, js: ['src/no-popups.js'], matches: TSBSiteRules.matchPatterns(out.popupHosts),
      runAt: 'document_start', allFrames: true, world: 'MAIN'
    }]);
  }
}

// ---------- scriptlets ----------
// Each list with scriptlets has page scripts (rules/scriptlets-<list>-N.js) for the sites it names.
// They are registered in the page's own world, before its scripts, only for those sites; never on
// Twitch (BlockBull has its own code there), on sites you switched off or on "site#@#+js()" in My filters.

var SCRIPTLET_PREFIX = 'bb-sl-';

async function scriptletExcludes() {
  var hosts = (await getSitesOff()).slice();
  var text = await getUserFilters();
  text.split(/\r?\n/).forEach(function (line) {
    var m = /^([^\s#]+)#@#\+js\(\)$/.exec(line.trim());
    if (m) m[1].split(',').forEach(function (h) { h = TSBWeb.normalizeHost(h); if (h && hosts.indexOf(h) === -1) hosts.push(h); });
  });
  return TSBSiteRules.matchPatterns(hosts).concat(['*://twitch.tv/*', '*://*.twitch.tv/*']);
}

// full = re-register everything (after install/update, when the shard files may have changed).
// Otherwise only the shards of lists switched on/off are added/removed, and the rest just get the
// new excluded sites: registering ~36,000 site patterns takes about 2 s, updating them ~60 ms.
async function syncScriptlets(full) {
  var s = await getSettings();
  var on = s.web ? TSBSettings.enabledLists(s) : [];
  var meta = await fetchJson('lists.json');
  var exclude = await scriptletExcludes();
  var want = [];
  for (var i = 0; i < meta.length; i++) {
    var m = meta[i];
    if (!m.scriptlets || on.indexOf(m.id) === -1) continue;
    var index = await fetchJson(m.scriptlets);
    index.forEach(function (shard) {
      if (!shard.hosts.length) return;
      want.push({
        id: SCRIPTLET_PREFIX + shard.file.replace(/\.js$/, ''), js: ['rules/' + shard.file],
        matches: TSBSiteRules.matchPatterns(shard.hosts), excludeMatches: exclude,
        runAt: 'document_start', allFrames: true, world: 'MAIN'
      });
    });
  }
  var old = (await chrome.scripting.getRegisteredContentScripts())
    .filter(function (c) { return c.id.indexOf(SCRIPTLET_PREFIX) === 0; });
  var wantIds = want.map(function (w) { return w.id; });
  var keep = full === true ? [] : old.filter(function (c) { return wantIds.indexOf(c.id) !== -1; });
  var keepIds = keep.map(function (c) { return c.id; });
  var drop = old.filter(function (c) { return keepIds.indexOf(c.id) === -1; }).map(function (c) { return c.id; });
  var add = want.filter(function (w) { return keepIds.indexOf(w.id) === -1; });
  var same = function (a, b) { return (a || []).slice().sort().join() === b.slice().sort().join(); };
  var update = keep.filter(function (c) { return !same(c.excludeMatches, exclude); })
    .map(function (c) { return { id: c.id, excludeMatches: exclude }; });
  if (drop.length) await chrome.scripting.unregisterContentScripts({ ids: drop });
  if (update.length) await chrome.scripting.updateContentScripts(update);
  if (add.length) await chrome.scripting.registerContentScripts(add);
}

// ---------- malware warning page ----------
// The malware list (rules/malware.json) blocks what a page loads from those sites; the page itself
// is sent to blocked/blocked.html, which shows the address and lets you go back or enter anyway.

var malwareDomains = null;
function getMalwareDomains() {
  if (!malwareDomains) {
    malwareDomains = fetchJson('malware.json').then(function (rules) {
      var set = new Set();
      rules.forEach(function (r) {
        if (r.action.type === 'block' && !r.condition.urlFilter && Array.isArray(r.condition.requestDomains)) {
          r.condition.requestDomains.forEach(function (d) { set.add(d); });
        }
      });
      return set;
    }).catch(function () { malwareDomains = null; return new Set(); });
  }
  return malwareDomains;
}

async function syncMalwarePage() {
  var s = await getSettings();
  var add = [];
  if (s.web && s.lists.malware) {
    var domains = Array.from(await getMalwareDomains());
    if (domains.length) {
      add.push({
        id: MALWARE_RULE_ID,
        priority: 40, // above every list rule; "Enter anyway" (50) and sites you switched off (1000) win
        action: { type: 'redirect', redirect: { regexSubstitution: chrome.runtime.getURL('blocked/blocked.html') + '#\\0' } },
        condition: { regexFilter: '^https?://.*$', requestDomains: domains, resourceTypes: ['main_frame'] }
      });
    }
  }
  await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds: [MALWARE_RULE_ID], addRules: add });
}

// "Enter anyway" from the warning page: lets that site through until the browser is closed.
async function proceedToMalware(sender, href) {
  // Only the warning page itself, as the whole tab (not framed by another page), and only for the
  // address it shows: the one after "#" in its own URL.
  var page = parse(sender.url);
  if (!sender.tab || typeof sender.tab.id !== 'number' || sender.frameId !== 0 || !page ||
      page.protocol !== 'chrome-extension:' || page.pathname !== '/blocked/blocked.html') return false;
  var u = parse(href);
  var shown = parse(sender.url.slice(sender.url.indexOf('#') + 1));
  if (!u || !shown || shown.href !== u.href) return false;
  if (!u || (u.protocol !== 'http:' && u.protocol !== 'https:')) return false;
  var host = TSBWeb.normalizeHost(u.hostname);
  var domains = await getMalwareDomains();
  var listed = TSBWeb.hostCandidates(host).some(function (c) { return domains.has(c); });
  if (!host || !listed) return false;
  var old = (await chrome.declarativeNetRequest.getSessionRules()).filter(function (r) {
    return r.id >= PROCEED_RULE_BASE && r.id < PROCEED_RULE_BASE + 100;
  });
  var used = new Set(old.map(function (r) { return r.id; }));
  var id = PROCEED_RULE_BASE;
  while (used.has(id) && id < PROCEED_RULE_BASE + 99) id++;
  await chrome.declarativeNetRequest.updateSessionRules({
    removeRuleIds: [id],
    addRules: [{ id: id, priority: 50, action: { type: 'allowAllRequests' }, condition: { requestDomains: [host], resourceTypes: ['main_frame', 'sub_frame'] } }]
  });
  await chrome.tabs.update(sender.tab.id, { url: u.href });
  return true;
}

function setupBadge() {
  chrome.declarativeNetRequest.setExtensionActionOptions({ displayActionCountAsBadgeText: true }).catch(function () { /* old browser */ });
  chrome.action.setBadgeBackgroundColor({ color: '#c8283a' }).catch(function () { /* fine */ });
}

function fetchJson(file) {
  return fetch(chrome.runtime.getURL('rules/' + file)).then(function (r) { return r.json(); });
}

// Hiding selectors of the lists that are on, plus "My filters", merged once and kept until either changes.
var cosmeticDb = null;
function getCosmeticDb() {
  if (!cosmeticDb) {
    var p = Promise.all([getSettings(), getUserFilters(), fetchJson('lists.json'), customCosmeticDbs()]).then(function (res) {
      var on = TSBSettings.enabledLists(res[0]);
      var files = res[2].filter(function (m) { return on.indexOf(m.id) !== -1; }).map(function (m) { return m.cosmetic; });
      return Promise.all(files.map(fetchJson)).then(function (dbs) {
        dbs = dbs.concat(res[3]); // lists added by web address
        dbs.push(BBFilters.compileCosmetic(res[1]));
        return BBFilters.mergeCosmetic.apply(null, dbs);
      });
    }).catch(function () { if (cosmeticDb === p) cosmeticDb = null; return null; });
    cosmeticDb = p;
    return p;
  }
  return cosmeticDb;
}

function resetCosmetic() { cosmeticDb = null; }

function hostOf(url) {
  var u = parse(url);
  return u && (u.protocol === 'https:' || u.protocol === 'http:') ? TSBWeb.normalizeHost(u.hostname) : '';
}

function isOffFor(host, sites) {
  if (!host) return true;
  return sites.some(function (site) { return host === site || host.slice(-(site.length + 1)) === '.' + site; });
}

// Decides from the sender (never from the message) which page and frame the CSS is for.
async function cosmeticTarget(sender) {
  if (!sender.tab || typeof sender.tab.id !== 'number' || typeof sender.frameId !== 'number') return null;
  var host = hostOf(sender.url);
  var top = hostOf(sender.tab.url);
  if (!host || !top || TSBWeb.isTwitchHost(host) || TSBWeb.isTwitchHost(top)) return null;
  var s = await getSettings();
  if (!s.web) return null;
  var sites = await getSitesOff();
  if (isOffFor(host, sites) || isOffFor(top, sites)) return null;
  var own = TSBSiteRules.entryFor(await getSiteRules(), top) || {};
  if (own.nocosmetic) return { skip: true, nojs: own.nojs === true }; // "Don't hide elements on this site"
  var target = { tabId: sender.tab.id };
  if (typeof sender.documentId === 'string') target.documentIds = [sender.documentId];
  else target.frameIds = [sender.frameId];
  return { host: host, target: target, doc: docState(sender), nojs: own.nojs === true };
}

// Per-site settings, read once and kept until they change.
var siteRulesCache = null;
function getSiteRules() {
  if (!siteRulesCache) {
    var p = chrome.storage.local.get('siteRules').then(function (r) { return TSBSiteRules.cleanSiteRules(r.siteRules); })
      .catch(function () { if (siteRulesCache === p) siteRulesCache = null; return {}; });
    siteRulesCache = p;
  }
  return siteRulesCache;
}

// Per-document bookkeeping: one host request and at most MAX_DOC_TOKENS tokens per page/frame,
// so a hostile page can't make the worker repeat work.
var MAX_DOC_TOKENS = 20000;
var docs = new Map();
function docState(sender) {
  var key = typeof sender.documentId === 'string' ? sender.documentId : sender.tab.id + ':' + sender.frameId + ':' + sender.url;
  var d = docs.get(key);
  if (!d) {
    if (docs.size >= 500) docs.delete(docs.keys().next().value);
    d = { hostDone: false, tokens: new Set() };
    docs.set(key, d);
  }
  return d;
}

// Built CSS for the last hosts seen (same site in many frames/tabs), per merged database:
// a new database (lists or "My filters" changed) starts with an empty cache.
var hostCss = new WeakMap();
function cssForHostCached(db, host) {
  var m = hostCss.get(db);
  if (!m) { m = new Map(); hostCss.set(db, m); }
  if (m.has(host)) return m.get(host);
  var proc = TSBWeb.proceduralForHost(db, host).slice(0, 300)
    .map(function (raw) { return BBFilters.parseProcedural(raw); })
    .filter(Boolean);
  var entry = { css: TSBWeb.cssForHost(db, host), procedural: proc };
  if (m.size >= 100) m.delete(m.keys().next().value);
  m.set(host, entry);
  return entry;
}

function insertCss(target, css) {
  if (!css) return Promise.resolve();
  return chrome.scripting.insertCSS({ target: target, css: css, origin: 'USER' }).catch(function () { /* page gone */ });
}

async function onCssHost(sender) {
  var t = await cosmeticTarget(sender);
  if (!t) return { off: true };
  if (t.skip) return { off: true, nojs: t.nojs };
  var db = await getCosmeticDb();
  if (!db) return { off: true };
  var forHost = cssForHostCached(db, t.host);
  if (!t.doc.hostDone) {
    t.doc.hostDone = true;
    await insertCss(t.target, forHost.css);
  }
  return { off: false, procedural: forHost.procedural, nojs: t.nojs };
}

async function onCssTokens(sender, tokens) {
  if (!Array.isArray(tokens) || tokens.length > 2000) return;
  var t = await cosmeticTarget(sender);
  if (!t || t.skip) return;
  var fresh = [];
  for (var i = 0; i < tokens.length && t.doc.tokens.size < MAX_DOC_TOKENS; i++) {
    var tok = tokens[i];
    if (typeof tok !== 'string' || tok.length > TSBWeb.MAX_TOKEN || t.doc.tokens.has(tok)) continue;
    t.doc.tokens.add(tok);
    fresh.push(tok);
  }
  if (!fresh.length) return;
  var db = await getCosmeticDb();
  if (db) await insertCss(t.target, TSBWeb.cssForTokens(db, t.host, fresh));
}

// ---------- element picker ----------
// The popup starts it on the active tab; the page script (src/picker.js) sends back one selector.
// Only a tab the picker was started on, on the same site, can add a filter, and only once.

// mode: "pick" (popup), "ctx" (right-click, starts on the clicked element) or "zap" (temporary removal:
// nothing is saved, so it works on any web page and needs no permission entry).
async function startPicker(tabId, mode) {
  if (mode !== 'ctx' && mode !== 'zap') mode = 'pick';
  var tab = await chrome.tabs.get(tabId);
  var host = hostOf(tab.url);
  if (!host) return 'unavailable';
  if (mode !== 'zap') {
    var s = await getSettings();
    if (TSBWeb.isTwitchHost(host) || !s.web || isOffFor(host, await getSitesOff())) return 'unavailable';
    var entry = {};
    entry['picker:' + tabId] = { host: host, at: Date.now() };
    await chrome.storage.session.set(entry);
  }
  var target = { tabId: tabId, frameIds: [0] };
  await chrome.scripting.executeScript({ target: target, func: function (m) { window.__bbPickerMode = m; }, args: [mode] });
  await chrome.scripting.executeScript({ target: target, files: ['src/picker.js'] });
  return 'ok';
}

// ---------- right-click menu ----------

function setupMenus() {
  chrome.contextMenus.removeAll(function () {
    var pages = ['http://*/*', 'https://*/*'];
    chrome.contextMenus.create({ id: 'bb-hide', title: chrome.i18n.getMessage('ctxHide'), contexts: ['all'], documentUrlPatterns: pages });
    chrome.contextMenus.create({ id: 'bb-zap', title: chrome.i18n.getMessage('ctxZap'), contexts: ['all'], documentUrlPatterns: pages });
  });
}

// Removes the element right-clicked in that frame (remembered by cosmetic.js); runs in the page.
function zapRightClicked() {
  var c = window.__bbCtx;
  if (c && c.el && c.el.isConnected && Date.now() - c.at < 10000 && c.el !== document.documentElement && c.el !== document.body) c.el.remove();
}

chrome.contextMenus.onClicked.addListener(function (info, tab) {
  if (!tab || typeof tab.id !== 'number') return;
  if (info.menuItemId === 'bb-zap') {
    var frameId = typeof info.frameId === 'number' ? info.frameId : 0;
    chrome.scripting.executeScript({ target: { tabId: tab.id, frameIds: [frameId] }, func: zapRightClicked }).catch(function () { /* page gone */ });
  } else if (info.menuItemId === 'bb-hide') {
    // the picker works in the top page; a right-click inside a frame starts the normal picker
    startPicker(tab.id, info.frameId ? 'pick' : 'ctx').catch(function () { /* not allowed here */ });
  }
});

// ---------- keyboard shortcuts (manifest "commands") ----------

// Same as the popup's "Protected on this site" button: switch the site off/on, then reload it.
// Switches blocking off (off true) or back on (off false) for the tab's site, or flips it (off undefined:
// the keyboard shortcut), then reloads the tab once the rule is in place.
async function setSiteOff(tab, off) {
  var host = hostOf(tab.url);
  if (!host || TSBWeb.isTwitchHost(host)) return false;
  var s = await getSettings();
  if (!s.web) return false;
  var list = await getSitesOff();
  if (typeof off !== 'boolean') off = !isOffFor(host, list);
  list = list.filter(function (e) { return !isOffFor(host, [e]); });
  if (off) list.unshift(host); // newest first, so a full list never drops it
  await chrome.storage.local.set({ sitesOff: TSBWeb.cleanSites(list) });
  await serial(syncSites); // the rule must be in place before the page loads again
  await chrome.tabs.reload(tab.id);
  return true;
}
function toggleSite(tab) { return setSiteOff(tab); }

chrome.commands.onCommand.addListener(function (command, tab) {
  var got = tab && typeof tab.id === 'number' ? Promise.resolve(tab)
    : chrome.tabs.query({ active: true, currentWindow: true }).then(function (t) { return t[0]; });
  got.then(function (t) {
    if (!t || typeof t.id !== 'number') return null;
    if (command === 'pick-element') return startPicker(t.id, 'pick');
    if (command === 'zap-element') return startPicker(t.id, 'zap');
    if (command === 'toggle-site') return toggleSite(t);
    return null;
  }).catch(function () { /* not allowed on this page */ });
});

async function addPicked(sender, selector) {
  if (!sender.tab || typeof sender.tab.id !== 'number' || sender.frameId !== 0) return false;
  var key = 'picker:' + sender.tab.id;
  var r = await chrome.storage.session.get(key);
  var p = r[key];
  if (!p || Date.now() - p.at > PICKER_TTL_MS) return false;
  var host = hostOf(sender.url);
  if (!host || host !== p.host || typeof selector !== 'string') return false;
  var sel = selector.trim();
  if (!sel || sel.length > 500 || !BBFilters.checkSelector(sel).ok) return false;
  var line = host + '##' + sel;
  var db = BBFilters.compileCosmetic(line); // must come out as exactly this one rule for this site
  if (!db.specific[host] || db.specific[host].length !== 1 || db.specific[host][0] !== sel) return false;
  await chrome.storage.session.remove(key);
  var text = await getUserFilters();
  if (text.split(/\r?\n/).indexOf(line) !== -1) return true;
  if (text && !/\n$/.test(text)) text += '\n';
  text += line + '\n';
  if (text.length > TSBSettings.MAX_USER_FILTERS) return false;
  await chrome.storage.local.set({ userFilters: text });
  return true;
}

chrome.runtime.onInstalled.addListener(function () {
  setupMenus();
  serial(async function () {
    var r = await chrome.storage.local.get(['settings', 'stats']);
    var settings = TSBSettings.clean(r.settings);
    // First time with filter lists (new install or update from before 1.3): switch on the
    // regional list for the browser's language, e.g. EasyList Germany for German.
    if (!r.settings || !r.settings.lists) {
      var regional = TSBSettings.listForLanguage(chrome.i18n.getUILanguage());
      if (regional) settings.lists[regional] = true;
    }
    await chrome.storage.local.set({
      settings: settings,
      stats: r.stats || { ads: 0, drops: 0 }
    });
  }).catch(function () { /* the steps below still run with what is saved */ });
  // Each step on its own: one that fails (e.g. too many rules) doesn't skip the others.
  [schedule, syncRulesets, syncSites, syncUserRules, syncMalwarePage, syncSiteRules, syncCustomRules,
    function () { return syncScriptlets(true); }].forEach(function (step) {
    serial(step).catch(function () { /* already recorded where it matters */ });
  });
});

chrome.runtime.onStartup.addListener(function () { serialQuiet(ensureAlarm); serialQuiet(syncRulesets); });
serialQuiet(ensureAlarm);
setupBadge();

chrome.storage.onChanged.addListener(function (changes, area) {
  if (area === 'sync') {
    // pieces and the summary can arrive in any order: try again on each (syncPull waits for a complete save)
    if (Object.keys(changes).some(function (k) { return k.indexOf('bbSync') === 0; })) customSerial(syncPull).catch(function () { /* damaged: ignore */ });
    return;
  }
  if (area !== 'local') return;
  if (SYNC_KEYS.some(function (k) { return changes[k]; })) syncSoon();
  if (changes.sitesOff) serialQuiet(syncSites);
  if (changes.siteRules) siteRulesCache = null;
  if (changes.siteRules || changes.sitesOff || changes.globalRules) serialQuiet(syncSiteRules);
  if (changes.sitesOff || changes.userFilters) serialQuiet(function () { return syncScriptlets(false); });
  if (changes.userFilters) { resetCosmetic(); serialQuiet(syncUserRules); }
  if (changes.customData) { resetCosmetic(); serialQuiet(syncCustomRules); }
  if (!changes.settings) return;
  var a = TSBSettings.clean(changes.settings.oldValue);
  var b = TSBSettings.clean(changes.settings.newValue);
  if (a.drops !== b.drops || a.intervalMin !== b.intervalMin) serialQuiet(schedule); // ads toggle keeps the timer
  var listsChanged = TSBSettings.enabledLists(a).join() !== TSBSettings.enabledLists(b).join();
  if (a.web !== b.web || listsChanged) { serialQuiet(syncRulesets); serialQuiet(function () { return syncScriptlets(false); }); }
  if (a.web !== b.web) { serialQuiet(syncUserRules); serialQuiet(syncSiteRules); serialQuiet(syncCustomRules); }
  if (a.web !== b.web || a.lists.malware !== b.lists.malware) serialQuiet(syncMalwarePage);
  if (listsChanged) resetCosmetic();
});

chrome.alarms.onAlarm.addListener(function (a) {
  if (a.name === 'drops') serialQuiet(function () { return checkDrops(false); });
  else if (a.name === 'drops-close') serialQuiet(function () { return closeAutoTab(); });
});

chrome.runtime.onMessage.addListener(function (msg, sender, sendResponse) {
  if (sender.id !== chrome.runtime.id || !msg || typeof msg !== 'object') return false;
  var senderUrl = parse(sender.url || (sender.tab && sender.tab.url));
  var fromTwitch = !!sender.tab && isTwitch(senderUrl);
  var fromPlayer = !!sender.tab && (fromTwitch || isTwitchPlayer(senderUrl));
  var fromPopup = !sender.tab && typeof sender.url === 'string' && sender.url.indexOf(chrome.runtime.getURL('')) === 0;
  // the settings page opens in a tab, so it has sender.tab; only that exact page counts
  var fromSettings = typeof sender.url === 'string' && sender.url.split(/[?#]/)[0] === chrome.runtime.getURL('options/options.html');

  if (msg.type === 'css-host') {
    onCssHost(sender).then(sendResponse).catch(function () { sendResponse({ off: true }); });
    return true;
  }
  if (msg.type === 'css-tokens') {
    onCssTokens(sender, msg.tokens).catch(function () { /* ignore */ });
    return false;
  }
  if (msg.type === 'stat' && ((fromPlayer && msg.kind === 'ad') || (fromTwitch && msg.kind === 'drop')) &&
      perMinute(statTimes, sender.tab.id, 10)) {
    bump(msg.kind === 'ad' ? 'ads' : 'drops');
    return false;
  }
  if (msg.type === 'note' && fromPlayer && typeof msg.text === 'string' && noteAllowed(sender.tab.id)) {
    addTwitchNote((fromTwitch ? '' : uiText('noteEmbed') + ': ') + msg.text);
    return false;
  }
  if (msg.type === 'drops-progress' && fromTwitch && isInventory(sender.url) && Array.isArray(msg.items)) {
    chrome.storage.local.set({ dropsProgress: { at: Date.now(), items: TSBTools.cleanDropsProgress(msg.items) } })
      .catch(function () { /* storage full: skip */ });
    return false;
  }
  if (msg.type === 'log-clear' && fromPopup && typeof msg.tabId === 'number') {
    logSerial(function () { return chrome.storage.session.remove('log:' + msg.tabId); })
      .then(function () { sendResponse({ ok: true }); });
    return true;
  }
  if (msg.type === 'site-off' && fromPopup && typeof msg.tabId === 'number' && typeof msg.off === 'boolean') {
    chrome.tabs.get(msg.tabId)
      .then(function (tab) { return setSiteOff(tab, msg.off); })
      .then(function (ok) { sendResponse({ ok: ok }); })
      .catch(function () { sendResponse({ ok: false }); });
    return true;
  }
  if (msg.type === 'drops-done' && fromTwitch) {
    serial(function () { return closeAutoTab(sender.tab.id); });
    return false;
  }
  if (msg.type === 'check-now' && fromPopup) {
    serial(function () { return checkDrops(true); })
      .then(function (res) { sendResponse({ result: res }); })
      .catch(function () { sendResponse({ result: 'error' }); });
    return true;
  }
  if ((msg.type === 'picker-start' || msg.type === 'zapper-start') && fromPopup && typeof msg.tabId === 'number') {
    startPicker(msg.tabId, msg.type === 'zapper-start' ? 'zap' : 'pick')
      .then(function (res) { sendResponse({ result: res }); })
      .catch(function () { sendResponse({ result: 'error' }); });
    return true;
  }
  if (msg.type === 'picker-add') {
    addPicked(sender, msg.selector)
      .then(function (ok) { sendResponse({ ok: ok }); })
      .catch(function () { sendResponse({ ok: false }); });
    return true;
  }
  if (msg.type === 'picker-cancel' && sender.tab && typeof sender.tab.id === 'number') {
    chrome.storage.session.remove('picker:' + sender.tab.id).catch(function () { /* fine */ });
    return false;
  }
  if (msg.type === 'malware-proceed' && typeof msg.url === 'string' && msg.url.length < 4096) {
    proceedToMalware(sender, msg.url)
      .then(function (ok) { sendResponse({ ok: ok }); })
      .catch(function () { sendResponse({ ok: false }); });
    return true;
  }
  if ((msg.type === 'custom-add' || msg.type === 'custom-update' || msg.type === 'custom-remove') && fromSettings &&
      typeof msg.url === 'string' && msg.url.length <= 4096) {
    customSerial(function () { return msg.type === 'custom-remove' ? customRemove(msg.url) : customAddOrUpdate(msg.url); })
      .then(sendResponse)
      .catch(function () { sendResponse({ ok: false, error: 'network' }); });
    return true;
  }
  if (msg.type === 'custom-set' && fromSettings && Array.isArray(msg.urls)) {
    customSerial(function () { return customSet(msg.urls.slice(0, 20)); })
      .then(sendResponse)
      .catch(function () { sendResponse({ ok: false, failed: [] }); });
    return true;
  }
  if ((msg.type === 'sync-status' || msg.type === 'sync-enable' || msg.type === 'sync-disable') && fromSettings) {
    customSerial(function () {
      if (msg.type === 'sync-enable') return syncEnable(msg.mode === 'download' ? 'download' : 'upload');
      if (msg.type === 'sync-disable') return syncDisable();
      return syncStatus();
    }).then(sendResponse).catch(function () { sendResponse(null); });
    return true;
  }
  if (msg.type === 'reset-stats' && (fromPopup || fromSettings)) {
    serial(function () { return chrome.storage.local.set({ stats: { ads: 0, drops: 0 } }); })
      .then(function () { sendResponse({ ok: true }); })
      .catch(function () { sendResponse({ ok: false }); });
    return true;
  }
  return false;
});

// ---------- Twitch ad history ----------
// Page scripts on Twitch can post notes and counter bumps too: a few a minute per tab, whatever the frame.
var noteTimes = new Map(); // tabId -> times of the last notes
var statTimes = new Map(); // tabId -> times of the last counter bumps
function perMinute(map, tabId, max) {
  var now = Date.now();
  var list = (map.get(tabId) || []).filter(function (x) { return now - x < 60000; });
  if (list.length >= max) { map.set(tabId, list); return false; }
  list.push(now);
  map.set(tabId, list);
  return true;
}
function noteAllowed(tabId) { return perMinute(noteTimes, tabId, 20); }
function uiText(key) { return chrome.i18n.getMessage(key) || key; }
// The notes the Twitch filter writes in the tab's console, kept for the popup (newest first, 20 at most).
function addTwitchNote(text) {
  return serial(async function () {
    var r = await chrome.storage.local.get('twitchNotes');
    await chrome.storage.local.set({ twitchNotes: TSBTools.addNote(r.twitchNotes, text, Date.now()) });
  });
}

// ---------- request log ----------
// What the rules did on each tab: blocked, let through or cleaned, with the address. The browser only
// reports this to extensions loaded in developer mode (onRuleMatchedDebug); elsewhere the popup says so.
// Kept in session storage (memory only, gone when the browser closes), 100 entries per tab.
var logBuf = new Map();   // tabId -> [match info] not written yet
var logTimer = 0;
var logQueue = Promise.resolve();
var staticAllow = null;   // promise of { rulesetId: Set(rule ids that let requests through) }
var dynamicAllow = null;  // { at, sets } for "My filters", site settings and lists added by address
var MAX_LOG_BUF = 200;

function logSerial(fn) {
  var run = logQueue.then(fn);
  logQueue = run.catch(function () { /* keep going */ });
  return run;
}

function allowSets() {
  if (!staticAllow) {
    staticAllow = fetch(chrome.runtime.getURL('rules/allow-ids.json')).then(function (r) { return r.json(); }).then(function (o) {
      var sets = {};
      Object.keys(o || {}).forEach(function (id) { sets[id] = new Set(Array.isArray(o[id]) ? o[id] : []); });
      return sets;
    }).catch(function () { return {}; });
  }
  return staticAllow;
}

async function dynamicAllowSets() {
  if (dynamicAllow && Date.now() - dynamicAllow.at < 10000) return dynamicAllow.sets;
  function allowIds(rules) {
    return new Set(rules.filter(function (r) { return r.action && /^allow/.test(r.action.type); }).map(function (r) { return r.id; }));
  }
  var res = await Promise.all([
    chrome.declarativeNetRequest.getDynamicRules().catch(function () { return []; }),
    chrome.declarativeNetRequest.getSessionRules().catch(function () { return []; })
  ]);
  dynamicAllow = { at: Date.now(), sets: { _dynamic: allowIds(res[0]), _session: allowIds(res[1]) } };
  return dynamicAllow.sets;
}

async function flushLog() {
  logTimer = 0;
  var batch = logBuf;
  logBuf = new Map();
  var sets = Object.assign({}, await allowSets(), await dynamicAllowSets());
  var now = Date.now();
  for (var [tabId, infos] of batch) {
    var key = 'log:' + tabId;
    var entries = infos.map(function (i) { return TSBTools.logEntry(i, sets[i.rule && i.rule.rulesetId], now); });
    var r = await chrome.storage.session.get(key);
    var out = {};
    out[key] = TSBTools.pushLog(r[key], entries);
    await chrome.storage.session.set(out);
  }
}

if (chrome.declarativeNetRequest.onRuleMatchedDebug) {
  chrome.declarativeNetRequest.onRuleMatchedDebug.addListener(function (info) {
    var tabId = info && info.request && info.request.tabId;
    if (typeof tabId !== 'number' || tabId < 0) return;
    var list = logBuf.get(tabId) || [];
    if (list.length >= MAX_LOG_BUF) list.shift();
    list.push(info);
    logBuf.set(tabId, list);
    if (!logTimer) logTimer = setTimeout(function () { logSerial(flushLog); }, 1000);
  });
}

chrome.tabs.onRemoved.addListener(function (tabId) {
  logBuf.delete(tabId);
  noteTimes.delete(tabId);
  statTimes.delete(tabId);
  chrome.storage.session.remove('picker:' + tabId).catch(function () { /* fine */ });
  logSerial(function () { return chrome.storage.session.remove('log:' + tabId); });
});
