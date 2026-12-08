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
  assert.equal(s.coverAds, false); // Twitch ads that can't be removed are shown, not covered
  assert.equal(S.clean({ coverAds: true }).coverAds, true);
  assert.equal(S.clean({ coverAds: 'yes' }).coverAds, false);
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

test('every text used by the extension exists in every language', () => {
  const root = path.join(__dirname, '..');
  const en = JSON.parse(fs.readFileSync(path.join(root, '_locales', 'en', 'messages.json'), 'utf8'));
  const langs = fs.readdirSync(path.join(root, '_locales'));
  assert.deepEqual(langs.sort(), ['de', 'en', 'es', 'fr', 'it', 'pt_BR']);
  for (const lang of langs) {
    const m = JSON.parse(fs.readFileSync(path.join(root, '_locales', lang, 'messages.json'), 'utf8'));
    assert.deepEqual(Object.keys(m).sort(), Object.keys(en).sort(), lang);
    for (const k of Object.keys(en)) {
      assert.ok(typeof m[k].message === 'string' && m[k].message.trim(), lang + ' ' + k);
      assert.deepEqual(m[k].placeholders, en[k].placeholders, lang + ' placeholders ' + k);
      for (const ph of m[k].message.match(/\$[A-Z]+\$/g) || []) assert.ok(en[k].message.includes(ph), lang + ' ' + k + ' ' + ph);
    }
    assert.ok(m.extDesc.message.length <= 132, lang + ' extDesc too long for the store');
  }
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

test('Twitch extras: on by default, no 18+ switch at all; non-booleans fall back', () => {
  const s = S.clean(null);
  assert.equal(s.keepPlaying, true);
  assert.equal(s.autoStart, true);
  const t = S.clean({ keepPlaying: false, autoMature: true, autoStart: 'no' });
  assert.equal(t.keepPlaying, false);
  assert.equal(t.autoStart, true);
  assert.equal('autoMature' in t, false, 'an old stored 18+ switch is dropped');
});

test('drop claiming is off until you switch it on (store single-purpose rule); a saved choice is kept', () => {
  assert.equal(S.clean(null).drops, false);
  assert.equal(S.clean({ drops: true }).drops, true);
});

test('donate link: empty (hidden), or a PayPal https address that the README and the GitHub button also use', () => {
  const u = S.DONATE_URL;
  if (u === '') return;
  const url = new URL(u);
  assert.equal(url.protocol, 'https:');
  assert.ok(['paypal.me', 'www.paypal.me', 'paypal.com', 'www.paypal.com'].includes(url.hostname), url.hostname);
  const root = path.join(__dirname, '..');
  for (const f of ['README.md', 'docs/store-listing.md', '.github/FUNDING.yml']) {
    assert.ok(fs.readFileSync(path.join(root, f), 'utf8').includes(u), f + ' has the same address');
  }
});
