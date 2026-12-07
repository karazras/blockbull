/*
 * Settings sync through the browser's own sync (chrome.storage.sync), off by default.
 * Pure helpers (used by src/bg-sync.js and the tests). The data is the same object as a backup
 * file (src/backup.js), so it is cleaned the same way when it arrives from another device.
 * storage.sync allows ~100 KB in all and 8 KB per item, so the backup is stored as ASCII JSON,
 * base64-encoded and cut into pieces: bbSync0, bbSync1, ... plus bbSyncMeta { v, n, at, device, hash }.
 * The hash lets a device ignore pieces that arrive before the rest of the same save.
 */
(function (root) {
  'use strict';
  var META = 'bbSyncMeta';
  var PART = 'bbSync';
  var PIECE = 6000;          // characters per piece (base64: ASCII, nothing to escape)
  var MAX_CHARS = 90000;     // all pieces together, under the 102400-byte quota with room for keys
  var MAX_PIECES = Math.ceil(MAX_CHARS / PIECE);

  // Same data -> same text, whatever the key order; without the parts that change on every
  // save (export time, version).
  function sorted(v) {
    if (Array.isArray(v)) return v.map(sorted);
    if (!v || typeof v !== 'object') return v;
    var out = {};
    Object.keys(v).sort().forEach(function (k) { out[k] = sorted(v[k]); });
    return out;
  }
  function canonical(backup) {
    var copy = Object.assign({}, backup);
    delete copy.exported;
    delete copy.version;
    return JSON.stringify(sorted(copy));
  }

  // FNV-1a, enough to tell two saves apart.
  function hashOf(backup) {
    var s = canonical(backup), h = 0x811c9dc5;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    return ('0000000' + h.toString(16)).slice(-8) + ':' + s.length;
  }

  function toAscii(json) {
    return json.replace(/[^ -~]/g, function (c) { return '\\u' + ('000' + c.charCodeAt(0).toString(16)).slice(-4); });
  }

  // backup -> items for chrome.storage.sync.set. Throws Error('too-big').
  function toItems(backup, device, now) {
    var b64 = btoa(toAscii(JSON.stringify(backup)));
    if (b64.length > MAX_CHARS) throw new Error('too-big');
    var items = {}, n = 0;
    for (var i = 0; i < b64.length; i += PIECE) items[PART + n++] = b64.slice(i, i + PIECE);
    items[META] = { v: 1, n: n, at: now, device: String(device), hash: hashOf(backup) };
    return items;
  }

  // Keys of the pieces a previous, longer save left behind.
  function staleKeys(n) {
    var out = [];
    for (var i = n; i < MAX_PIECES; i++) out.push(PART + i);
    return out;
  }

  function allKeys() { return [META].concat(staleKeys(0)); }

  // items from chrome.storage.sync.get -> { meta, text } (text: the backup JSON) or null when
  // missing, damaged or not all pieces of the same save have arrived yet.
  function fromItems(items) {
    var meta = items && items[META];
    if (!meta || meta.v !== 1 || typeof meta.n !== 'number' || meta.n < 1 || meta.n > MAX_PIECES ||
        typeof meta.hash !== 'string' || typeof meta.device !== 'string') return null;
    var b64 = '';
    for (var i = 0; i < meta.n; i++) {
      var p = items[PART + i];
      if (typeof p !== 'string' || p.length > PIECE) return null;
      b64 += p;
    }
    var text, obj;
    try { text = atob(b64); obj = JSON.parse(text); } catch (e) { return null; }
    if (!obj || typeof obj !== 'object' || hashOf(obj) !== meta.hash) return null;
    return { meta: { n: meta.n, at: Number(meta.at) || 0, device: meta.device, hash: meta.hash }, text: text };
  }

  var api = { META: META, MAX_CHARS: MAX_CHARS, hashOf: hashOf, toItems: toItems, fromItems: fromItems, staleKeys: staleKeys, allKeys: allKeys };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.BBSync = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
