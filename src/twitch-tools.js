/*
 * Small pure helpers shared by the Twitch page hook, the content scripts, the service worker and the popup:
 * the ad-break history, the drops progress read from Twitch's own inventory response, the Twitch tab that
 * loads the drops inventory and the entries of the request log. No DOM, no chrome.* calls: everything here
 * is tested in Node.
 */
(function (root) {
  'use strict';
  var MAX_NOTES = 20;
  var MAX_NOTE_LEN = 160;
  var MAX_DROPS = 10;
  var MAX_LOG = 100;
  var MAX_URL = 300;

  function str(x, max) {
    return typeof x === 'string' ? x.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, max) : '';
  }
  function num(x) { return typeof x === 'number' && isFinite(x) ? x : NaN; }

  // ---------- ad-break history ----------

  function cleanNote(n) {
    if (!n || typeof n !== 'object') return null;
    var text = str(n.text, MAX_NOTE_LEN);
    var t = num(n.t);
    return text && t > 0 ? { t: Math.floor(t), text: text } : null;
  }

  function cleanNotes(list) {
    if (!Array.isArray(list)) return [];
    return list.map(cleanNote).filter(Boolean).slice(0, MAX_NOTES);
  }

  // Newest first; the same text twice in a row only refreshes its time.
  function addNote(list, text, now) {
    var n = cleanNote({ text: text, t: now });
    var out = cleanNotes(list);
    if (!n) return out;
    if (out.length && out[0].text === n.text) out.shift();
    out.unshift(n);
    return out.slice(0, MAX_NOTES);
  }

  // ---------- drops progress ----------

  function inventoryOf(json) {
    var parts = Array.isArray(json) ? json : [json];
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i];
      var inv = p && p.data && p.data.currentUser && p.data.currentUser.inventory;
      if (inv && typeof inv === 'object') return inv;
    }
    return null;
  }

  // The drop of a campaign that is being earned now: unclaimed, possible to earn, closest to done.
  function currentDrop(drops) {
    var best = null;
    (Array.isArray(drops) ? drops : []).forEach(function (d) {
      var self = d && d.self;
      var req = num(d && d.requiredMinutesWatched);
      if (!self || self.isClaimed === true || self.hasPreconditionsMet === false || !(req > 0)) return;
      var cur = Math.max(0, Math.min(req, num(self.currentMinutesWatched) || 0));
      if (!best || req - cur < best.req - best.cur) {
        var benefit = d.benefitEdges && d.benefitEdges[0] && d.benefitEdges[0].benefit;
        best = { drop: str(d.name, 80) || str(benefit && benefit.name, 80), cur: cur, req: req };
      }
    });
    return best;
  }

  // From Twitch's "Inventory" answer (the one the inventory page asks for itself) to a short list.
  // null when the answer is not an inventory (other requests of the page, or a changed shape).
  function parseDropsProgress(json) {
    var inv = inventoryOf(json);
    if (!inv || !Array.isArray(inv.dropCampaignsInProgress)) return null;
    var camps = inv.dropCampaignsInProgress;
    var out = [];
    camps.forEach(function (c) {
      if (!c || typeof c !== 'object' || out.length >= MAX_DROPS) return;
      var d = currentDrop(c.timeBasedDrops);
      if (!d) return;
      var end = Date.parse(c.endAt);
      out.push({
        campaign: str(c.name, 80), game: str(c.game && (c.game.displayName || c.game.name), 60),
        drop: d.drop, cur: Math.round(d.cur), req: Math.round(d.req), endAt: isFinite(end) ? end : 0
      });
    });
    return cleanDropsProgress(out);
  }

  function cleanDropsProgress(list) {
    if (!Array.isArray(list)) return [];
    return list.map(function (x) {
      if (!x || typeof x !== 'object') return null;
      var req = Math.round(num(x.req));
      var cur = Math.round(num(x.cur));
      if (!(req > 0) || !(cur >= 0)) return null;
      var item = {
        campaign: str(x.campaign, 80), game: str(x.game, 60), drop: str(x.drop, 80),
        cur: Math.min(cur, req), req: req, endAt: num(x.endAt) > 0 ? Math.floor(x.endAt) : 0
      };
      return item.campaign || item.drop ? item : null;
    }).filter(Boolean).slice(0, MAX_DROPS);
  }

  // ---------- where the drops inventory is loaded ----------

  // First part of www.twitch.tv addresses that are Twitch's own pages, not a channel.
  var NOT_CHANNELS = [
    '', 'directory', 'drops', 'settings', 'subscriptions', 'wallet', 'inventory', 'search', 'downloads',
    'p', 'jobs', 'turbo', 'friends', 'messages', 'payments', 'prime', 'store', 'videos', 'popout', 'moderator',
    'u', 'login', 'signup', 'following', 'manager', 'broadcast', 'team', 'clips', 'bits', 'help', 'collections',
    'activate', 'redeem', 'privacy', 'legal', 'creatorcamp', 'event', 'twitchcon'
  ];

  function twitchUrl(url) {
    var u;
    try { u = new URL(url); } catch (e) { return null; }
    return u.protocol === 'https:' && u.hostname === 'www.twitch.tv' ? u : null;
  }

  function isChannelUrl(url) {
    var u = twitchUrl(url);
    if (!u) return false;
    var parts = u.pathname.split('/').filter(Boolean);
    return parts.length >= 1 && parts.length <= 2 && NOT_CHANNELS.indexOf(parts[0].toLowerCase()) === -1;
  }

  function isInventoryUrl(url) {
    var u = twitchUrl(url);
    return !!u && u.pathname.replace(/\/+$/, '') === '/drops/inventory';
  }

  // tabs: what chrome.tabs.query gives. The inventory is loaded hidden inside one of these tabs (in this
  // order, until one takes it): channels you watch, the one playing first; with force (the popup button)
  // other Twitch pages too. Tabs the browser unloaded run no scripts, so they never count.
  function dropsHosts(tabs, force) {
    var live = (Array.isArray(tabs) ? tabs : []).filter(function (t) {
      return t && typeof t.id === 'number' && !t.discarded && twitchUrl(t.url);
    });
    if (live.some(function (t) { return isInventoryUrl(t.url); })) return { result: 'inventory-open', hosts: [] };
    function rank(t) { return t.audible ? 0 : t.active ? 1 : 2; }
    var channels = live.filter(function (t) { return isChannelUrl(t.url); })
      .map(function (t, i) { return { t: t, i: i }; })
      .sort(function (a, b) { return rank(a.t) - rank(b.t) || a.i - b.i; })
      .map(function (x) { return x.t; });
    var hosts = channels.concat(force ? live.filter(function (t) { return channels.indexOf(t) === -1; }) : []);
    if (!hosts.length) return { result: force ? 'no-twitch' : 'not-watching', hosts: [] };
    return { result: 'try', hosts: hosts.map(function (t) { return t.id; }) };
  }

  // ---------- request log ----------

  // info: what declarativeNetRequest.onRuleMatchedDebug passes. allowIds: Set of rule ids of that
  // ruleset that let a request through instead of blocking it.
  function logEntry(info, allowIds, now) {
    var req = info && info.request;
    var rule = info && info.rule;
    if (!req || !rule || typeof req.url !== 'string') return null;
    var list = str(rule.rulesetId, 40);
    var kind = 'block';
    if (allowIds && allowIds.has(rule.ruleId)) kind = 'allow';
    else if (list === 'urlclean') kind = 'clean';
    return { t: Math.floor(num(now) || 0), url: req.url.slice(0, MAX_URL), type: str(req.type, 20), list: list, kind: kind };
  }

  function pushLog(list, entries) {
    var out = Array.isArray(list) ? list.slice() : [];
    (Array.isArray(entries) ? entries : []).forEach(function (e) { if (e) out.unshift(e); });
    return out.slice(0, MAX_LOG);
  }

  var api = {
    MAX_NOTES: MAX_NOTES, MAX_DROPS: MAX_DROPS, MAX_LOG: MAX_LOG,
    addNote: addNote, cleanNotes: cleanNotes,
    parseDropsProgress: parseDropsProgress, cleanDropsProgress: cleanDropsProgress,
    isChannelUrl: isChannelUrl, isInventoryUrl: isInventoryUrl, dropsHosts: dropsHosts,
    logEntry: logEntry, pushLog: pushLog
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.TSBTools = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
