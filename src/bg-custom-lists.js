/*
 * Service worker part of "Lists from other sources" (filter lists added by web address).
 * Loaded by background.js with importScripts; uses its getSettings/serial/resetCosmetic.
 * Storage (chrome.storage.local):
 *   customLists: [{ url, title, updated, rules, cosmetic, error }]   what the settings page shows
 *   customData:  { url: { network: [rules without ids], cosmetic: db } }   compiled, never the raw text
 * Network rules become dynamic rules with ids CUSTOM_RULE_BASE..+MAX_CUSTOM_RULES.
 */
var CUSTOM_RULE_BASE = 20000;
var MAX_CUSTOM_RULES = 15000;                // with My filters (5000) and per-site rules, under the browser's 30000
var MAX_CUSTOM_DATA = 7 * 1024 * 1024;       // compiled data of all lists (local storage holds 10 MB)
var FETCH_TIMEOUT_MS = 30000;

// Adding/updating/removing lists run one after another (downloads can take a while, so not in
// background.js's serial queue, which the counters and drop checks use).
var customQueue = Promise.resolve();
function customSerial(fn) {
  var run = customQueue.then(function () { return fn(); });
  customQueue = run.catch(function () { /* keep the queue alive */ });
  return run;
}

function listError(code) { var e = new Error(code); e.code = code; return e; }

async function getCustomLists() {
  var r = await chrome.storage.local.get('customLists');
  return BBCustomLists.cleanCustomLists(r.customLists);
}

async function getCustomData() {
  var r = await chrome.storage.local.get('customData');
  return r.customData && typeof r.customData === 'object' && !Array.isArray(r.customData) ? r.customData : {};
}

// The list's text, or throws an error with .code (see BBCustomLists ERRORS).
async function downloadList(url) {
  var ctl = new AbortController();
  var timer = setTimeout(function () { ctl.abort(); }, FETCH_TIMEOUT_MS);
  try {
    var res = await fetch(url, { credentials: 'omit', cache: 'no-store', redirect: 'manual', referrerPolicy: 'no-referrer', signal: ctl.signal });
    var code = BBCustomLists.checkListResponse({
      redirect: res.type === 'opaqueredirect' || res.redirected, url: res.url, status: res.status, type: res.headers.get('content-type'), size: Number(res.headers.get('content-length')) || 0
    });
    if (code !== 'ok') throw listError(code);
    // read with a size cap: the announced length can be missing or wrong
    var reader = res.body.getReader(), parts = [], size = 0;
    for (;;) {
      var x = await reader.read();
      if (x.done) break;
      size += x.value.length;
      if (size > BBCustomLists.MAX_BYTES) { ctl.abort(); throw listError('too-big'); }
      parts.push(x.value);
    }
    var all = new Uint8Array(size), at = 0;
    parts.forEach(function (p) { all.set(p, at); at += p.length; });
    var text = new TextDecoder('utf-8').decode(all);
    code = BBCustomLists.checkListText(text);
    if (code !== 'ok') throw listError(code);
    return text;
  } catch (e) {
    throw e && e.code ? e : listError('network');
  } finally {
    clearTimeout(timer);
  }
}

function compileList(text) {
  var filters = BBCustomLists.toFilterText(text);
  var out = BBFilters.compileNetwork(filters, { strict: true });
  var net = out.rules.map(function (r) {
    return { priority: r.priority, action: r.action, condition: r.condition };
  });
  return { network: net, filters: out.stats.converted, cosmetic: BBFilters.compileCosmetic(filters) };
}

function cosmeticCount(db) {
  var n = db.complex.length + db.unhide.length;
  ['keyed', 'specific', 'procedural'].forEach(function (k) {
    Object.keys(db[k] || {}).forEach(function (key) { n += db[k][key].length; });
  });
  return n;
}

// Add a list, or download it again. -> { ok, error }
async function customAddOrUpdate(rawUrl) {
  var url = BBCustomLists.cleanListUrl(rawUrl);
  if (!url) return { ok: false, error: 'not-https' };
  var lists = await getCustomLists();
  var entry = lists.find(function (l) { return l.url === url; });
  if (!entry && lists.length >= BBCustomLists.MAX_LISTS) return { ok: false, error: 'too-many' };
  var text, failed = null;
  try {
    text = await downloadList(url);
  } catch (e) {
    failed = e.code;
  }
  // The download can take a while and the rule sync may have saved the lists meanwhile: start again
  // from what is saved now, so that change isn't lost.
  lists = await getCustomLists();
  entry = lists.find(function (l) { return l.url === url; });
  if (failed) {
    if (entry) { entry.error = failed; await chrome.storage.local.set({ customLists: lists }); }
    return { ok: false, error: failed };
  }
  if (!entry && lists.length >= BBCustomLists.MAX_LISTS) return { ok: false, error: 'too-many' };
  var compiled;
  try {
    compiled = compileList(text);
  } catch (e) {
    if (entry) { entry.error = 'bad-list'; await chrome.storage.local.set({ customLists: lists }); }
    return { ok: false, error: 'bad-list' };
  }
  var data = await getCustomData();
  var used = 0;
  Object.keys(data).forEach(function (u) { if (u !== url) used += JSON.stringify(data[u]).length; });
  if (used + JSON.stringify(compiled).length > MAX_CUSTOM_DATA) {
    if (entry) { entry.error = 'no-room'; await chrome.storage.local.set({ customLists: lists }); }
    return { ok: false, error: 'no-room' };
  }
  data[url] = compiled;
  var next = {
    url: url, title: BBCustomLists.listTitle(text), updated: Date.now(),
    rules: compiled.network.length, filters: compiled.filters, cosmetic: cosmeticCount(compiled.cosmetic), error: ''
  };
  if (entry) lists[lists.indexOf(entry)] = next; else lists.push(next);
  await chrome.storage.local.set({ customData: data, customLists: lists });
  return { ok: true };
}

async function customRemove(rawUrl) {
  var url = BBCustomLists.cleanListUrl(rawUrl);
  var lists = (await getCustomLists()).filter(function (l) { return l.url !== url; });
  var data = await getCustomData();
  delete data[url];
  await chrome.storage.local.set({ customData: data, customLists: lists });
  return { ok: true };
}

// Make the lists exactly these addresses (a backup or another device): removes the others,
// downloads the missing ones. -> { ok, failed: [url] }
async function customSet(urls) {
  var want = BBCustomLists.cleanCustomLists((Array.isArray(urls) ? urls : []).map(function (u) { return { url: u }; }))
    .map(function (l) { return l.url; });
  var have = await getCustomLists();
  for (var i = 0; i < have.length; i++) if (want.indexOf(have[i].url) === -1) await customRemove(have[i].url);
  var failed = [];
  for (var j = 0; j < want.length; j++) {
    if (have.some(function (l) { return l.url === want[j] && !l.error; })) continue;
    var r = await customAddOrUpdate(want[j]);
    if (!r.ok) {
      failed.push(want[j]);
      // keep the address (with the reason) so it isn't lost and can be updated later
      var now = await getCustomLists();
      if (!now.some(function (l) { return l.url === want[j]; })) {
        now.push({ url: want[j], error: r.error });
        await chrome.storage.local.set({ customLists: now });
      }
    }
  }
  return { ok: !failed.length, failed: failed };
}

// Adds rules, splitting the batch when the browser refuses one, so a bad rule is skipped alone.
// -> number of rules added
async function addRulesSafely(rules) {
  if (!rules.length) return 0;
  try {
    await chrome.declarativeNetRequest.updateDynamicRules({ addRules: rules });
    return rules.length;
  } catch (e) {
    if (rules.length === 1) return 0;
    var half = Math.ceil(rules.length / 2);
    return (await addRulesSafely(rules.slice(0, half))) + (await addRulesSafely(rules.slice(half)));
  }
}

// Lists' network rules -> dynamic rules. Lists earlier in the list get room first; a list that
// didn't fit (completely) is marked "no-room".
async function syncCustomRules() {
  var s = await getSettings();
  var lists = await getCustomLists();
  var data = await getCustomData();
  var old = (await chrome.declarativeNetRequest.getDynamicRules())
    .map(function (r) { return r.id; })
    .filter(function (id) { return id >= CUSTOM_RULE_BASE && id < CUSTOM_RULE_BASE + MAX_CUSTOM_RULES; });
  if (old.length) await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds: old });
  if (!s.web) return;
  var id = CUSTOM_RULE_BASE;
  var result = {}; // url -> number of rules added
  for (var i = 0; i < lists.length; i++) {
    var d = data[lists[i].url];
    if (!d || !Array.isArray(d.network)) continue;
    var room = CUSTOM_RULE_BASE + MAX_CUSTOM_RULES - id;
    var take = d.network.slice(0, room).map(function (r) {
      return { id: id++, priority: r.priority, action: r.action, condition: r.condition };
    });
    result[lists[i].url] = { added: await addRulesSafely(take), total: d.network.length };
  }
  // Lists can be added or removed while the rules were being added: save over what is stored now.
  var now = await getCustomLists();
  var changed = false;
  now.forEach(function (l) {
    var x = result[l.url];
    if (!x) return;
    var error = x.added < x.total ? 'no-room' : (l.error === 'no-room' ? '' : l.error);
    if (l.rules !== x.added || l.error !== error) { l.rules = x.added; l.error = error; changed = true; }
  });
  if (changed) await chrome.storage.local.set({ customLists: now });
}

// Hiding filters of the lists that are added (for getCosmeticDb).
async function customCosmeticDbs() {
  var lists = await getCustomLists();
  var data = await getCustomData();
  return lists.map(function (l) { return data[l.url] && data[l.url].cosmetic; }).filter(function (db) {
    return db && typeof db === 'object' && Array.isArray(db.complex) && Array.isArray(db.unhide);
  });
}
