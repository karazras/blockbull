/*
 * Service worker: counters, settings and the periodic drop check.
 * While you watch a Twitch channel, every N minutes it opens the drops inventory in a muted
 * background tab; drops.js presses "Claim" there and the tab is closed again.
 */
importScripts('settings.js');

var INVENTORY_URL = 'https://www.twitch.tv/drops/inventory?tsb=auto';
var TWITCH_TABS = 'https://www.twitch.tv/*';
var CLOSE_AFTER_MIN = 3;   // safety net if the inventory page never reports back
var NOT_CHANNELS = new Set([
  '', 'directory', 'drops', 'settings', 'subscriptions', 'wallet', 'inventory', 'search', 'downloads',
  'p', 'jobs', 'turbo', 'friends', 'messages', 'payments', 'prime', 'store', 'videos', 'popout', 'moderator',
  'u', 'login', 'signup', 'following', 'manager', 'broadcast', 'team', 'clips', 'bits', 'help', 'collections',
  'activate', 'redeem', 'privacy', 'legal', 'creatorcamp', 'event', 'twitchcon'
]);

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

chrome.runtime.onInstalled.addListener(function () {
  serial(async function () {
    var r = await chrome.storage.local.get(['settings', 'stats']);
    await chrome.storage.local.set({
      settings: TSBSettings.clean(r.settings),
      stats: r.stats || { ads: 0, drops: 0 }
    });
  }).then(function () { return serial(schedule); });
});

chrome.runtime.onStartup.addListener(function () { serial(ensureAlarm); });
serial(ensureAlarm);

chrome.storage.onChanged.addListener(function (changes, area) {
  if (area !== 'local' || !changes.settings) return;
  var a = TSBSettings.clean(changes.settings.oldValue);
  var b = TSBSettings.clean(changes.settings.newValue);
  if (a.drops !== b.drops || a.intervalMin !== b.intervalMin) serial(schedule); // ads toggle keeps the timer
});

chrome.alarms.onAlarm.addListener(function (a) {
  if (a.name === 'drops') serial(function () { return checkDrops(false); });
  else if (a.name === 'drops-close') serial(function () { return closeAutoTab(); });
});

chrome.runtime.onMessage.addListener(function (msg, sender, sendResponse) {
  if (sender.id !== chrome.runtime.id || !msg || typeof msg !== 'object') return false;
  var fromTwitch = !!sender.tab && isTwitch(parse(sender.url || sender.tab.url));
  var fromPopup = !sender.tab && typeof sender.url === 'string' && sender.url.indexOf(chrome.runtime.getURL('')) === 0;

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
