'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const S = require('../src/settings.js');

test('defaults: ad, uBlock, tracker, ad-server, malware and clean-link lists on; cookies and annoyances off', () => {
  const s = S.clean(null);
  assert.deepEqual(s.lists, { ads: true, ublock: true, privacy: true, peterlowe: true, malware: true, urlclean: true, cookies: false, annoyances: false,
    germany: false, france: false, italy: false, portuguese: false, dutch: false, polish: false });
  assert.deepEqual(S.enabledLists(s), ['ads', 'ublock', 'privacy', 'peterlowe', 'malware', 'urlclean']);
});

test('lists: unknown ids and non-boolean values are dropped', () => {
  const s = S.clean({ lists: { cookies: true, ads: 'no', evil: true } });
  assert.equal(s.lists.cookies, true);
  assert.equal(s.lists.ads, true);
  assert.equal('evil' in s.lists, false);
});

test('old settings without lists keep working', () => {
  const s = S.clean({ ads: false, web: true, drops: false, intervalMin: 30 });
  assert.equal(s.ads, false);
  assert.equal(s.intervalMin, 30);
  assert.equal(S.enabledLists(s).length, 6);
});

test('user filters: only strings, capped in size', () => {
  assert.equal(S.cleanUserFilters(42), '');
  assert.equal(S.cleanUserFilters('x'.repeat(S.MAX_USER_FILTERS + 10)).length, S.MAX_USER_FILTERS);
});

test('every list id has a ruleset in the manifest and in rules/lists.json', () => {
  const root = path.join(__dirname, '..');
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
  const ids = manifest.declarative_net_request.rule_resources.map((r) => r.id);
  const meta = JSON.parse(fs.readFileSync(path.join(root, 'rules', 'lists.json'), 'utf8'));
  for (const id of S.LIST_IDS) {
    assert.ok(ids.includes(id), id + ' in manifest');
    const m = meta.find((x) => x.id === id);
    assert.ok(m, id + ' in lists.json');
    assert.ok(fs.existsSync(path.join(root, 'rules', m.cosmetic)), m.cosmetic + ' exists');
    const r = manifest.declarative_net_request.rule_resources.find((x) => x.id === id);
    assert.equal(r.enabled, S.DEFAULTS.lists[id], id + ' starts as in the defaults');
  }
});

test('every text used by the extension exists in both languages', () => {
  const root = path.join(__dirname, '..');
  const en = JSON.parse(fs.readFileSync(path.join(root, '_locales', 'en', 'messages.json'), 'utf8'));
  const es = JSON.parse(fs.readFileSync(path.join(root, '_locales', 'es', 'messages.json'), 'utf8'));
  assert.deepEqual(Object.keys(en).sort(), Object.keys(es).sort());
  const files = ['popup/popup.html', 'popup/popup.js', 'options/options.html', 'options/options.js', 'src/picker.js', 'src/bridge.js', 'blocked/blocked.html', 'blocked/blocked.js', 'src/background.js'];
  const keys = new Set();
  for (const f of files) {
    const src = fs.readFileSync(path.join(root, f), 'utf8');
    for (const m of src.matchAll(/data-i18n(?:-title|-placeholder)?="([A-Za-z_]+)"/g)) keys.add(m[1]);
    for (const m of src.matchAll(/\bt\('([A-Za-z_]+)'\)/g)) keys.add(m[1]);
    for (const m of src.matchAll(/getMessage\('([A-Za-z_]+)'\)/g)) keys.add(m[1]);
  }
  for (const id of S.LIST_IDS) { keys.add('list_' + id); keys.add('list_' + id + '_desc'); }
  for (const k of require('../src/site-rules.js').SWITCHES) keys.add('siteSw_' + k);
  for (const k of keys) assert.ok(en[k], 'missing text: ' + k);
});

test('regional list for the browser language', () => {
  assert.equal(S.listForLanguage('de'), 'germany');
  assert.equal(S.listForLanguage('pt-BR'), 'portuguese');
  assert.equal(S.listForLanguage('fr_CA'), 'france');
  assert.equal(S.listForLanguage('es'), null);   // Spanish is already in the "ads" list
  assert.equal(S.listForLanguage('en-US'), null);
  assert.equal(S.listForLanguage('__proto__'), null);
  assert.equal(S.listForLanguage(undefined), null);
  for (const id of S.REGIONAL_IDS) assert.ok(S.LIST_IDS.includes(id) && S.DEFAULTS.lists[id] === false, id);
});
