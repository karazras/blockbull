'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('../src/sync-data.js');
const B = require('../src/backup.js');

const backup = () => B.makeBackup({ userFilters: 'españa.example##.anuncio\n"quoted"\back', sitesOff: ['news.example'] }, '1.6.0');

test('sync: a save comes back exactly, accents and quotes included', () => {
  const items = S.toItems(backup(), 'dev-a', 123);
  const back = S.fromItems(items);
  assert.equal(back.meta.device, 'dev-a');
  assert.equal(back.meta.at, 123);
  assert.deepEqual(B.parseBackup(back.text).userFilters, 'españa.example##.anuncio\n"quoted"\back');
});

test('sync: every piece fits the browser limit of 8 KB', () => {
  const big = B.makeBackup({ userFilters: '"é'.repeat(5000) }, '1.6.0');
  const items = S.toItems(big, 'd', 1);
  for (const [k, v] of Object.entries(items)) assert.ok(Buffer.byteLength(k + JSON.stringify(v)) < 8192, k);
  const total = Object.entries(items).reduce((n, [k, v]) => n + Buffer.byteLength(k + JSON.stringify(v)), 0);
  assert.ok(total < 102400);
});

test('sync: too much data is refused instead of half-saved', () => {
  const huge = B.makeBackup({ userFilters: 'é'.repeat(99000) }, '1.6.0');
  assert.throws(() => S.toItems(huge, 'd', 1), /too-big/);
});

test('sync: the hash ignores export time and version', () => {
  const a = backup(), b = { ...backup(), exported: 'later', version: '9' };
  assert.equal(S.hashOf(a), S.hashOf(b));
  assert.notEqual(S.hashOf(a), S.hashOf({ ...a, sitesOff: [] }));
  const c = B.makeBackup({ settings: { ads: false }, siteRules: { 'a.com': { fonts: true } } }, '1');
  const d = B.makeBackup({ settings: { ads: true }, siteRules: { 'a.com': { fonts: true } } }, '1');
  const e = B.makeBackup({ settings: { ads: true }, siteRules: { 'a.com': { media: true } } }, '1');
  assert.notEqual(S.hashOf(c), S.hashOf(d), 'nested settings count');
  assert.notEqual(S.hashOf(d), S.hashOf(e), 'per-site settings count');
  assert.equal(S.hashOf({ x: { b: 1, a: 2 } }), S.hashOf({ x: { a: 2, b: 1 } }), 'key order does not');
});

test('sync: missing, mixed or damaged pieces give nothing', () => {
  const items = S.toItems(backup(), 'd', 1);
  const two = S.toItems(B.makeBackup({ userFilters: 'x'.repeat(9000) }, '1'), 'd', 2);
  assert.equal(S.fromItems({ ...items, bbSync0: undefined }), null);
  assert.equal(S.fromItems({ ...two, bbSyncMeta: { ...two.bbSyncMeta, hash: items.bbSyncMeta.hash } }), null);
  assert.equal(S.fromItems({ ...items, bbSync0: '!!!' }), null);
  assert.equal(S.fromItems({}), null);
  assert.equal(S.fromItems(null), null);
  assert.deepEqual(S.staleKeys(14), ['bbSync14']);
});
