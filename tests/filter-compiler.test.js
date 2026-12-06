'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { compileNetwork, compileCosmetic, mergeCosmetic } = require('../src/filter-compiler.js');

function rulesOf(text) { return compileNetwork(text).rules; }

test('plain domain filters merge into one requestDomains rule', () => {
  const r = rulesOf('||ads.example.com^\n||track.example.net^\n! comment\n[Adblock Plus 2.0]\n');
  assert.equal(r.length, 1);
  assert.equal(r[0].action.type, 'block');
  assert.deepEqual(r[0].condition.requestDomains.sort(), ['ads.example.com', 'track.example.net']);
  assert.equal(r[0].condition.urlFilter, undefined);
});

test('domain filters with different options stay in separate rules', () => {
  const r = rulesOf('||a.com^\n||b.com^$third-party\n||c.com^$third-party\n');
  assert.equal(r.length, 2);
  const tp = r.find((x) => x.condition.domainType === 'thirdParty');
  assert.deepEqual(tp.condition.requestDomains.sort(), ['b.com', 'c.com']);
});

test('path filters keep their urlFilter and map options', () => {
  const [r] = rulesOf('/banner/ads.$script,image,domain=foo.com|~bar.foo.com,third-party\n');
  assert.equal(r.condition.urlFilter, '/banner/ads.');
  assert.deepEqual(r.condition.resourceTypes.sort(), ['image', 'script']);
  assert.deepEqual(r.condition.initiatorDomains, ['foo.com']);
  assert.deepEqual(r.condition.excludedInitiatorDomains, ['bar.foo.com']);
  assert.equal(r.condition.domainType, 'thirdParty');
});

test('negated types become excludedResourceTypes', () => {
  const [r] = rulesOf('||x.com/ad^$~xmlhttprequest,~first-party\n');
  assert.deepEqual(r.condition.excludedResourceTypes, ['xmlhttprequest']);
  assert.equal(r.condition.domainType, 'thirdParty');
});

test('exceptions become allow rules that win over blocks of the same priority', () => {
  const r = rulesOf('||x.com/ads/\n@@||x.com/ads/ok.js$script\n');
  const allow = r.find((x) => x.action.type === 'allow');
  const block = r.find((x) => x.action.type === 'block');
  assert.ok(allow.priority >= block.priority);
  assert.equal(allow.condition.urlFilter, '||x.com/ads/ok.js');
});

test('$document exception becomes allowAllRequests on frames', () => {
  const [r] = rulesOf('@@||safe.com^$document\n');
  assert.equal(r.action.type, 'allowAllRequests');
  assert.deepEqual(r.condition.resourceTypes.sort(), ['main_frame', 'sub_frame']);
  assert.deepEqual(r.condition.requestDomains, ['safe.com']);
});

test('$important blocks outrank exceptions', () => {
  const r = rulesOf('||x.com^$important\n@@||x.com^\n');
  const block = r.find((x) => x.action.type === 'block');
  const allow = r.find((x) => x.action.type === 'allow');
  assert.ok(block.priority > allow.priority);
});

test('unsupported or risky filters are skipped, never broadened', () => {
  const r = rulesOf([
    '||pop.com^$popup',
    '||x.com/a.js$redirect=noopjs',
    '||x.com^$csp=script-src none',
    '/^https?:\\/\\/[a-z]+\\.com\\/ad/',
    '||x.com^$unknownoption',
    '@@||x.com^$generichide',
    '||x.com^$elemhide',
    '*$script',
    '',
    'ads.',
    'ünïcode-path',
    '||x.com^$domain=foo.*'
  ].join('\n'));
  assert.equal(r.length, 1, JSON.stringify(r));
  assert.equal(r[0].condition.urlFilter, 'ads.');
});

test('popup is dropped when other types remain', () => {
  const [r] = rulesOf('||x.com/p^$popup,script\n');
  assert.deepEqual(r.condition.resourceTypes, ['script']);
});

test('$badfilter removes the matching filter', () => {
  const r = rulesOf('||bad.com^$third-party\n||bad.com^$third-party,badfilter\n||good.com^\n');
  assert.equal(r.length, 1);
  assert.deepEqual(r[0].condition.requestDomains, ['good.com']);
});

test('$document block filter targets the page itself', () => {
  const [r] = rulesOf('||scam.com^$document\n');
  assert.deepEqual(r.condition.resourceTypes.sort(), ['main_frame', 'sub_frame']);
});

test('aliases and match-case are understood', () => {
  const [r] = rulesOf('/Ad/x.$xhr,3p,match-case,frame\n');
  assert.deepEqual(r.condition.resourceTypes.sort(), ['sub_frame', 'xmlhttprequest']);
  assert.equal(r.condition.domainType, 'thirdParty');
  assert.equal(r.condition.isUrlFilterCaseSensitive, true);
});

test('internationalized domains are converted to punycode', () => {
  const [r] = rulesOf('||españa.com^\n');
  assert.deepEqual(r.condition.requestDomains, ['xn--espaa-rta.com']);
});

test('rule ids are unique and sequential', () => {
  const r = rulesOf('||a.com^\n/x/ad.\n/y/ad.\n@@/y/ad.ok\n');
  assert.deepEqual(r.map((x) => x.id), r.map((_, i) => i + 1));
});

test('$document exception mixed with other types is skipped, not widened', () => {
  assert.equal(rulesOf('@@||x.com^$script,document\n').length, 0);
});

// ---------- cosmetic ----------

test('checkSelector rejects anything that could swallow neighbouring CSS rules', () => {
  const { checkSelector } = require('../src/filter-compiler.js');
  for (const bad of ['a\\', 'a[(]]', 'a[(])', 'a:not([x)]', 'a{color:red}', 'a /* x', 'a[x="y]', 'a)', 'a\nb']) {
    assert.equal(checkSelector(bad).ok, false, bad);
  }
  for (const good of ['a[href^="x)"]', '.a:not([b="]"])', 'div > .x ~ p', 'a\\:b', '[style*="width:1px;"]']) {
    assert.equal(checkSelector(good).ok, true, good);
  }
});

test('generic rules that would hide the whole page are dropped', () => {
  const db = compileCosmetic('##html\n##body\n##*\n##:root\n##.ok\nads.com##HTML\n');
  assert.deepEqual(db.complex, []);
  assert.deepEqual(Object.keys(db.keyed), ['.ok']);
  assert.deepEqual(db.specific['ads.com'], ['HTML']); // site-specific is the list's decision
});

test('generic class/id selectors are keyed by their first token', () => {
  const db = compileCosmetic('##.ad-banner\n###top_ad\n##.ob_right > .ob_ads ~ div\n##div.sponsor\n');
  assert.deepEqual(db.keyed['.ad-banner'], ['.ad-banner']);
  assert.deepEqual(db.keyed['#top_ad'], ['#top_ad']);
  assert.deepEqual(db.keyed['.ob_right'], ['.ob_right > .ob_ads ~ div']);
  assert.deepEqual(db.keyed['.sponsor'], ['div.sponsor']);
  assert.deepEqual(db.complex, []);
});

test('generic selectors without a simple key go to complex', () => {
  const db = compileCosmetic('##a[href^="https://ads.example/"]\n##[data-ad]\n');
  assert.deepEqual(db.complex.sort(), ['[data-ad]', 'a[href^="https://ads.example/"]']);
});

test('site specific selectors and ~domain exclusions', () => {
  const db = compileCosmetic('foo.com,~sub.foo.com##.promo\n~bar.com##.side-ad\n');
  assert.deepEqual(db.specific['foo.com'], ['.promo']);
  assert.deepEqual(db.except['sub.foo.com'], ['.promo']);
  assert.deepEqual(db.keyed['.side-ad'], ['.side-ad']);
  assert.deepEqual(db.except['bar.com'], ['.side-ad']);
});

test('exceptions: domain #@# goes to except, generic #@# removes the generic selector', () => {
  const db = compileCosmetic('##.ad\n##.keep\nfoo.com#@#.keep\n#@#.ad\n');
  assert.equal(db.keyed['.ad'], undefined);
  assert.deepEqual(db.keyed['.keep'], ['.keep']);
  assert.deepEqual(db.except['foo.com'], ['.keep']);
});

test('procedural filters, scriptlets and HTML filters are skipped', () => {
  const db = compileCosmetic([
    'foo.com#?#div:has-text(Ad)',
    'foo.com##div:-abp-has(.ad)',
    'foo.com##+js(nobab)',
    'foo.com#$#abort-on-property-read x',
    'foo.com##^script:has-text(ad)',
    'foo.com##.x:upward(2)',
    'foo.com##.x:style(color:red)',
    'foo.com#%#window.x=1',
    'foo.com##.ok'
  ].join('\n'));
  assert.deepEqual(db.specific['foo.com'], ['.ok']);
});

test('generichide/elemhide exceptions are recorded per domain', () => {
  const db = compileCosmetic('@@||news.com^$generichide\n@@||full.com^$elemhide\n');
  assert.deepEqual(db.genericHide.sort(), ['full.com', 'news.com']);
  assert.deepEqual(db.elemHide, ['full.com']);
});

test('mergeCosmetic joins two databases without duplicates', () => {
  const a = compileCosmetic('##.ad\nfoo.com##.x\n');
  const b = compileCosmetic('##.ad\n##.ad2\nfoo.com##.y\n');
  const m = mergeCosmetic(a, b);
  assert.deepEqual(m.keyed['.ad'], ['.ad']);
  assert.deepEqual(m.specific['foo.com'].sort(), ['.x', '.y']);
});

test('analyzeFilters: counts blocking and hiding lines and lists the ones it cannot use', () => {
  const { analyzeFilters } = require('../src/filter-compiler.js');
  const r = analyzeFilters([
    '! my notes',
    '||tracker.example^',
    '@@||good.example^',
    'news.example##.banner',
    '##.cookie-popup',
    '@@||site.example^$elemhide',
    'example.com##+js(nobab)',
    '/regex[0-9]/',
    ''
  ].join('\n'));
  assert.equal(r.network, 2);
  assert.equal(r.cosmetic, 3);
  assert.deepEqual(r.bad, ['example.com##+js(nobab)', '/regex[0-9]/']);
});

test('non-ASCII domains become punycode; paths or backslashes inside them are refused', () => {
  const ok = compileNetwork('||bücher.de^').rules;
  assert.deepEqual(ok[0].condition.requestDomains, ['xn--bcher-kva.de']);
  assert.equal(compileCosmetic('bü.com/x.org##.ad').specific['x.org'], undefined);
});

test('selectors that could load a file or start another CSS rule are refused', () => {
  const { checkSelector } = require('../src/filter-compiler.js');
  for (const bad of ['@import url(https://evil.example/x.css)', 'a;b', 'div:has(url(x))', '.x, image-set(y)']) {
    assert.equal(checkSelector(bad).ok, false, bad);
  }
  for (const good of ['a[href*="url(x)"]', 'img[src^="https://ads.example/"]', '.image-banner', 'a[href*="@"]']) {
    assert.equal(checkSelector(good).ok, true, good);
  }
  assert.equal(Object.keys(compileCosmetic('example.com##@import url(https://evil.example/x.css)').specific).length, 0);
});

// ---------- clean links ($removeparam) ----------

function removed(rule) { return rule.action.redirect.transform.queryTransform.removeParams; }

test('removeparam: generic filter strips the parameter from page loads', () => {
  const [r] = rulesOf('$removeparam=utm_source\n');
  assert.equal(r.action.type, 'redirect');
  assert.deepEqual(removed(r), ['utm_source']);
  assert.equal(r.condition.urlFilter, 'utm_source=');
  assert.deepEqual(r.condition.resourceTypes, ['main_frame', 'sub_frame']);
});

test('removeparam: per-site filters for the same parameter merge their domains', () => {
  const r = rulesOf('||a.com^$removeparam=ref\n||b.com^$removeparam=ref\n||a.com^$removeparam=src\n');
  assert.equal(r.length, 2);
  const ref = r.find((x) => removed(x)[0] === 'ref');
  assert.deepEqual(ref.condition.requestDomains, ['a.com', 'b.com']);
  assert.equal(ref.condition.urlFilter, 'ref=');
});

test('removeparam: a site exception keeps the parameter on that site', () => {
  const [r] = rulesOf('$removeparam=ref\n@@||shop.com^$removeparam=ref\n');
  assert.deepEqual(r.condition.excludedRequestDomains, ['shop.com']);
});

test('removeparam: an exception we cannot express drops the rule (never break a site)', () => {
  assert.equal(rulesOf('$removeparam=ref\n@@/checkout/*$removeparam=ref\n').length, 0);
  assert.equal(rulesOf('||a.com^$removeparam=ref\n@@||b.com^$removeparam\n')[0].condition.excludedRequestDomains[0], 'b.com');
});

test('removeparam: regex, negated or empty values are skipped', () => {
  assert.equal(rulesOf('$removeparam=/^utm_/\n$removeparam=~ref\n$removeparam\n$removeparam=a b\n').length, 0);
});

test('method option maps to requestMethods', () => {
  const [r] = rulesOf('||x.com/collect$method=post|~get\n');
  assert.deepEqual(r.condition.requestMethods, ['post']);
  assert.deepEqual(r.condition.excludedRequestMethods, ['get']);
  assert.equal(rulesOf('||x.com/a$method=bogus\n').length, 0);
});

test('removeparam: exceptions with a path or domain= keep the parameter on that whole site', () => {
  const r = rulesOf('$removeparam=utm_source\n@@||shop.com/cart?x$removeparam=utm_source\n@@$removeparam=utm_source,domain=b.com\n' +
    '@@||app.com^$app=foo.exe,removeparam=utm_source\n');
  assert.deepEqual(r[0].condition.excludedRequestDomains, ['b.com', 'shop.com']);
});
