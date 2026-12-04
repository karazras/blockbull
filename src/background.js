/*
 * Service worker: counters, settings, the periodic drop check and web-wide blocking.
 * While you watch a Twitch channel, every N minutes it opens the drops inventory in a muted
 * background tab; drops.js presses "Claim" there and the tab is closed again.
 * Web-wide blocking: the browser applies the bundled rulesets (rules/*.json); this worker only
 * switches them on/off, keeps the "off on this site" rule and injects the hiding CSS for cosmetic.js.
 */
importScripts('settings.js', 'web-rules.js');

var INVENTORY_URL = 'https://www.twitch.tv/drops/inventory?tsb=auto';
var TWITCH_TABS = 'https://www.twitch.tv/*';
var CLOSE_AFTER_MIN = 3;   // safety net if the inventory page never reports back
var NOT_CHANNELS = new Set([
  '', 'directory', 'drops', 'settings', 'subscriptions', 'wallet', 'inventory', 'search', 'downloads',
  'p', 'jobs', 'turbo', 'friends', 'messages', 'payments', 'prime', 'store', 'videos', 'popout', 'moderator',
  'u', 'login', 'signup', 'following', 'manager', 'broadcast', 'team', 'clips', 'bits', 'help', 'collections',
  'activate', 'redeem', 'privacy', 'legal', 'creatorcamp', 'event', 'twitchcon'
]);

var WEB_RULESETS = ['ads', 'privacy'];
var SITES_RULE_ID = 1;

async function getSettings() {
  var r = await chrome.storage.local.get('settings');
  return TSBSettings.clean(r.settings);
}

function parse(url) {
  try { return new URL(url); } catch (e) { return null; }
}

function isTwitch(u) { return !!u && u.protocol === 'https:' && u.hostname === 'www.twitch.tv'; }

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

async function syncRulesets() {
  var s = await getSettings();
  await chrome.declarativeNetRequest.updateEnabledRulesets(s.web
    ? { enableRulesetIds: WEB_RULESETS }
    : { disableRulesetIds: WEB_RULESETS });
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

function setupBadge() {
  chrome.declarativeNetRequest.setExtensionActionOptions({ displayActionCountAsBadgeText: true }).catch(function () { /* old browser */ });
  chrome.action.setBadgeBackgroundColor({ color: '#9147ff' }).catch(function () { /* fine */ });
}

var cosmeticDb = null;
function getCosmeticDb() {
  if (!cosmeticDb) {
    cosmeticDb = fetch(chrome.runtime.getURL('rules/cosmetic.json'))
      .then(function (r) { return r.json(); })
      .catch(function () { cosmeticDb = null; return null; });
  }
  return cosmeticDb;
}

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
  var target = { tabId: sender.tab.id };
  if (typeof sender.documentId === 'string') target.documentIds = [sender.documentId];
  else target.frameIds = [sender.frameId];
  return { host: host, target: target, doc: docState(sender) };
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

// Built CSS for the last hosts seen (same site in many frames/tabs).
var hostCss = new Map();
function cssForHostCached(db, host) {
  if (hostCss.has(host)) return hostCss.get(host);
  var css = TSBWeb.cssForHost(db, host);
  if (hostCss.size >= 100) hostCss.delete(hostCss.keys().next().value);
  hostCss.set(host, css);
  return css;
}

function insertCss(target, css) {
  if (!css) return Promise.resolve();
  return chrome.scripting.insertCSS({ target: target, css: css, origin: 'USER' }).catch(function () { /* page gone */ });
}

async function onCssHost(sender) {
  var t = await cosmeticTarget(sender);
  if (!t) return { off: true };
  var db = await getCosmeticDb();
  if (!db) return { off: true };
  if (!t.doc.hostDone) {
    t.doc.hostDone = true;
    await insertCss(t.target, cssForHostCached(db, t.host));
  }
  return { off: false };
}

async function onCssTokens(sender, tokens) {
  if (!Array.isArray(tokens) || tokens.length > 2000) return;
  var t = await cosmeticTarget(sender);
  if (!t) return;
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

chrome.runtime.onInstalled.addListener(function () {
  serial(async function () {
    var r = await chrome.storage.local.get(['settings', 'stats']);
    await chrome.storage.local.set({
      settings: TSBSettings.clean(r.settings),
      stats: r.stats || { ads: 0, drops: 0 }
    });
  }).then(function () { return serial(schedule); })
    .then(function () { return serial(syncRulesets); })
    .then(function () { return serial(syncSites); });
});

chrome.runtime.onStartup.addListener(function () { serial(ensureAlarm); serial(syncRulesets); });
serial(ensureAlarm);
setupBadge();

chrome.storage.onChanged.addListener(function (changes, area) {
  if (area !== 'local') return;
  if (changes.sitesOff) serial(syncSites);
  if (!changes.settings) return;
  var a = TSBSettings.clean(changes.settings.oldValue);
  var b = TSBSettings.clean(changes.settings.newValue);
  if (a.drops !== b.drops || a.intervalMin !== b.intervalMin) serial(schedule); // ads toggle keeps the timer
  if (a.web !== b.web) serial(syncRulesets);
});

chrome.alarms.onAlarm.addListener(function (a) {
  if (a.name === 'drops') serial(function () { return checkDrops(false); });
  else if (a.name === 'drops-close') serial(function () { return closeAutoTab(); });
});

chrome.runtime.onMessage.addListener(function (msg, sender, sendResponse) {
  if (sender.id !== chrome.runtime.id || !msg || typeof msg !== 'object') return false;
  var fromTwitch = !!sender.tab && isTwitch(parse(sender.url || sender.tab.url));
  var fromPopup = !sender.tab && typeof sender.url === 'string' && sender.url.indexOf(chrome.runtime.getURL('')) === 0;

  if (msg.type === 'css-host') {
    onCssHost(sender).then(sendResponse).catch(function () { sendResponse({ off: true }); });
    return true;
  }
  if (msg.type === 'css-tokens') {
    onCssTokens(sender, msg.tokens).catch(function () { /* ignore */ });
    return false;
  }
  if (msg.type === 'stat' && fromTwitch && (msg.kind === 'ad' || msg.kind === 'drop')) {
    bump(msg.kind === 'ad' ? 'ads' : 'drops');
    return false;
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
  if (msg.type === 'reset-stats' && fromPopup) {
    serial(function () { return chrome.storage.local.set({ stats: { ads: 0, drops: 0 } }); })
      .then(function () { sendResponse({ ok: true }); })
      .catch(function () { sendResponse({ ok: false }); });
    return true;
  }
  return false;
});
