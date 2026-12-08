'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { compileNetwork, compileCosmetic, mergeCosmetic, analyzeFilters, PRIORITY } = require('../src/filter-compiler.js');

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
    '||x.com/a.js$redirect=google-ima.js',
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

// ---------- stubs ($redirect) ----------

test('redirect: blocks and serves the bundled stub instead', () => {
  const r = rulesOf('||ads.com/gpt.js$script,redirect=googletagservices_gpt.js\n');
  const block = r.find((x) => x.action.type === 'block');
  const red = r.find((x) => x.action.type === 'redirect');
  assert.ok(block && red);
  assert.equal(red.action.redirect.extensionPath, '/resources/googletagservices_gpt.js');
  assert.deepEqual(red.condition.resourceTypes, ['script']);
  assert.ok(red.priority > block.priority);
});

test('redirect: aliases, ABP rewrite names and missing types', () => {
  const [red] = rulesOf('||t.com/pixel$redirect=1x1-transparent.gif:5\n').filter((x) => x.action.type === 'redirect');
  assert.equal(red.action.redirect.extensionPath, '/resources/1x1.gif');
  assert.deepEqual(red.condition.resourceTypes, ['image']);
  const [abp] = rulesOf('||t.com/ad.js$script,rewrite=abp-resource:blank-js\n').filter((x) => x.action.type === 'redirect');
  assert.equal(abp.action.redirect.extensionPath, '/resources/noop.js');
});

test('redirect: unknown stubs and redirect-rule are skipped, exceptions still win', () => {
  assert.equal(rulesOf('||x.com/ima3.js$script,redirect=google-ima.js\n||y.com/a.js$redirect-rule=noop.js\n').length, 0);
  const r = rulesOf('||ads.com/a.js$script,redirect=noop.js\n@@||ads.com/a.js$script\n');
  const allow = r.find((x) => x.action.type === 'allow');
  const red = r.find((x) => x.action.type === 'redirect');
  assert.ok(allow.priority > red.priority);
});

// ---------- procedural hiding filters ----------

const { parseProcedural, compileCosmetic: cc } = require('../src/filter-compiler.js');

test('procedural: has-text, upward and chains', () => {
  assert.deepEqual(parseProcedural('div.post:has-text(Sponsored)'), { sel: 'div.post', tasks: [['has-text', 'Sponsored']], action: null });
  assert.deepEqual(parseProcedural('span:has-text(/^Ad$/i):upward(2)'), { sel: 'span', tasks: [['has-text', '/^Ad$/i'], ['upward', 2]], action: null });
  assert.deepEqual(parseProcedural('a:upward(.card)').tasks, [['upward', '.card']]);
  assert.deepEqual(parseProcedural('.x:-abp-contains(promo)').tasks, [['has-text', 'promo']]);
  assert.deepEqual(parseProcedural('.feed > div:has-text(Ad) > .body').tasks, [['has-text', 'Ad'], ['spath', '> .body']]);
});

test('procedural: has/not with procedural inside, plain CSS :has/:not stays CSS', () => {
  const p = parseProcedural('article:has(.label:has-text(Promoted))');
  assert.equal(p.sel, 'article');
  assert.equal(p.tasks[0][0], 'has');
  assert.deepEqual(p.tasks[0][1], { sel: '.label', tasks: [['has-text', 'Promoted']], action: null });
  assert.equal(parseProcedural('div:not(.a):has-text(b)').sel, 'div:not(.a)');
  assert.equal(parseProcedural('div:has(> .ad)'), null); // plain CSS: not procedural
  assert.equal(parseProcedural('.a:not(:has-text(keep))').tasks[0][0], 'not');
});

test('procedural: other operators and actions', () => {
  assert.deepEqual(parseProcedural('div:matches-css(position: fixed)').tasks, [['matches-css', ['', 'position', 'fixed']]]);
  assert.deepEqual(parseProcedural('div:matches-css-before(content: /Ad/)').tasks, [['matches-css', ['::before', 'content', '/Ad/']]]);
  assert.deepEqual(parseProcedural(':xpath(//div[@id="a"])'), { sel: '', tasks: [['xpath', '//div[@id="a"]']], action: null });
  assert.deepEqual(parseProcedural('p:min-text-length(200)').tasks, [['min-text-length', 200]]);
  assert.deepEqual(parseProcedural('.x:matches-path(/news)').tasks, [['matches-path', '/news']]);
  assert.deepEqual(parseProcedural('.overlay:remove()'), { sel: '.overlay', tasks: [], action: ['remove'] });
  assert.deepEqual(parseProcedural('body:style(overflow: auto !important)').action, ['style', [['overflow', 'auto', true]]]);
});

test('procedural: unsafe or unknown pieces are refused', () => {
  for (const bad of ['div:style(background: url(http://x/y.png))', 'div:style(color: red; @import x)', 'div:style(width: expression(1))',
    'div:others()', 'div:watch-attr(class)', 'div:has-text(/(a+)+$/', 'div:upward(0)', 'div:upward(300)', 'div:remove(x)',
    'div:remove():has-text(a)', 'div{}:has-text(a)', ':has-text(a)', 'div:has-text(a)x']) {
    assert.equal(parseProcedural(bad), null, bad);
  }
});

test('procedural: only site-specific ones are kept, exceptions apply', () => {
  const db = cc('example.com##div:has-text(Ad)\nexample.com#?#.box:-abp-has(.sponsor)\n##div:has-text(Ad)\nexample.com#@#div:has-text(Ad)\nother.com##.x:remove()\n');
  assert.deepEqual(db.procedural['example.com'], ['div:has-text(Ad)', '.box:-abp-has(.sponsor)']);
  assert.deepEqual(db.except['example.com'], ['div:has-text(Ad)']);
  assert.deepEqual(db.procedural['other.com'], ['.x:remove()']);
  assert.equal(Object.keys(db.keyed).length + db.complex.length, 0);
});

// ---------- scriptlets ----------

const { parseScriptlet, compileScriptlets, SCRIPTLETS } = require('../src/filter-compiler.js');

test('scriptlets: names, aliases and arguments', () => {
  assert.deepEqual(parseScriptlet('+js(set, adsOk, true)'), ['set-constant', 'adsOk', 'true']);
  assert.deepEqual(parseScriptlet('+js(aopr.js, document.write)'), ['abort-on-property-read', 'document.write']);
  assert.deepEqual(parseScriptlet("+js(acs, $, '/ad,block/')"), ['abort-current-script', '$', '/ad,block/']);
  assert.deepEqual(parseScriptlet('+js(nostif, a\\, b, 1000)'), ['no-setTimeout-if', 'a, b', '1000']);
  assert.equal(parseScriptlet('+js(trusted-set, x, 1)'), null);       // not in our library
  assert.equal(parseScriptlet('+js(set, a, b'), null);                // broken
  assert.equal(parseScriptlet('+js()'), null);
});

test('scriptlets: only site-specific, exceptions per call or for all', () => {
  const d = compileScriptlets([
    'a.com,b.com##+js(set, x, true)',
    'a.com##+js(aopr, y)',
    '##+js(set, z, false)',               // generic: skipped
    'google.*##+js(set, g, 1)',           // entity: skipped
    'sub.a.com#@#+js(aopr, y)',
    'c.com#@#+js()',
    '#@#+js(set, x, true)\nd.com##+js(set, x, true)\n'.split('\n')[1]
  ].join('\n'));
  assert.deepEqual(d.calls, [['set-constant', 'x', 'true'], ['abort-on-property-read', 'y']]);
  assert.deepEqual(d.specific['a.com'], [0, 1]);
  assert.deepEqual(d.specific['b.com'], [0]);
  assert.deepEqual(d.specific['d.com'], [0]);
  assert.deepEqual(d.except['sub.a.com'], [1]);
  assert.deepEqual(d.except['c.com'], [-1]);
  assert.equal(d.specific['google.*'], undefined);
});

test('scriptlets: a generic exception switches that call off everywhere', () => {
  const d = compileScriptlets('a.com##+js(set, x, true)\n#@#+js(set, x, true)\n');
  assert.equal(Object.keys(d.specific).length, 0);
});

test('scriptlets: every name the compiler accepts exists in the library', () => {
  global.window = { addEventListener() {}, setTimeout };
  global.document = {};
  const lib = require('../src/scriptlets-lib.js')();
  for (const name of new Set(Object.values(SCRIPTLETS))) assert.equal(typeof lib[name], 'function', name);
  delete global.window; delete global.document;
});

test('procedural: regexes that can freeze the page are refused', () => {
  assert.deepEqual(compileCosmetic('a.com##div:has-text(/(a+)+$/)').procedural, {});
  assert.deepEqual(compileCosmetic('a.com##div:has-text(/(\w*)*x/)').procedural, {});
  assert.deepEqual(compileCosmetic('a.com##div:has-text(/' + 'a'.repeat(201) + '/)').procedural, {});
  assert.deepEqual(compileCosmetic('a.com##div:has-text(/^Promo(ted)?$/)').procedural, { 'a.com': ['div:has-text(/^Promo(ted)?$/)'] });
  // overlapping alternatives repeated, and many wildcards, are just as slow
  assert.deepEqual(compileCosmetic('a.com##div:has-text(/(a|a)+$/)').procedural, {});
  assert.deepEqual(compileCosmetic('a.com##div:has-text(/(a|aa)+b/)').procedural, {});
  assert.deepEqual(compileCosmetic('a.com##div:matches-css(color: /.*.*.*x/)').procedural, {});
  assert.deepEqual(compileCosmetic('a.com##div:has-text(/^(Ad|Sponsored)$/)').procedural, { 'a.com': ['div:has-text(/^(Ad|Sponsored)$/)'] });
  // two open-ended repeats grow with the cube of the text (.*.*x took hours on 10,000 characters),
  // unless the regex is anchored with ^, which keeps it to one starting point
  assert.deepEqual(compileCosmetic('a.com##div:has-text(/Ad.*by.+x/)').procedural, {});
  assert.deepEqual(compileCosmetic('a.com##div:has-text(/\\s*\\s*\\s*\\s*\\s*\\s*x/)').procedural, {});
  assert.deepEqual(compileCosmetic('a.com##div:has-text(/.*.*x/)').procedural, {});
  assert.deepEqual(compileCosmetic('a.com##div:has-text(/(\\w\\w?)+$/)').procedural, {}); // a ? inside counts too
  assert.deepEqual(compileCosmetic('a.com##div:has-text(/((a)+)+/)').procedural, {});
  assert.deepEqual(compileCosmetic('a.com##div:has-text(/^\\s*Sponsored\\s*$/)').procedural, { 'a.com': ['div:has-text(/^\\s*Sponsored\\s*$/)'] });
  assert.deepEqual(compileCosmetic('a.com##div:has-text(/\\d+ views/)').procedural, { 'a.com': ['div:has-text(/\\d+ views/)'] });
  assert.deepEqual(compileCosmetic('a.com##div:has-text(/(?:ab)+c/)').procedural, { 'a.com': ['div:has-text(/(?:ab)+c/)'] });
});

test('lists added by address and My filters: exceptions must name a site and cannot use $important', () => {
  const strict = (line) => compileNetwork(line, { strict: true }).rules;
  // every address, or a whole ending: refused (the bundled lists, not strict, still get them)
  assert.deepEqual(strict('@@|http$document'), []);
  assert.deepEqual(strict('@@^$document'), []);
  assert.deepEqual(strict('@@||co.uk^$document'), []);
  assert.deepEqual(strict('@@||com^'), []);
  assert.deepEqual(strict('@@/ads.js'), []);
  assert.deepEqual(strict('@@/ads.js$domain=co.uk'), []);
  assert.equal(compileNetwork('@@|http$document').rules.length, 1);
  // a site is fine; $important only reaches the normal exception strength
  assert.deepEqual(strict('@@||shop.com^$document')[0].condition.requestDomains, ['shop.com']);
  assert.equal(strict('@@||ads.shop.com^$important')[0].priority, PRIORITY.allow);
  assert.equal(strict('@@||shop.com/x.js')[0].condition.urlFilter, '||shop.com/x.js');
  assert.deepEqual(strict('@@/ads.js$domain=shop.com|co.uk')[0].condition.initiatorDomains, ['shop.com']);
  // blocking filters are untouched
  assert.equal(strict('||ads.com^$important')[0].priority, PRIORITY.important);
  assert.equal(analyzeFilters('@@|http$document', { strict: true }).bad.length, 1);
});

test('a huge list of different filters compiles quickly (no slow duplicate check)', () => {
  const lines = [];
  // selectors with a top-level comma all land in one list: the old check took ~30 s here
  for (let i = 0; i < 60000; i++) lines.push('##.x' + i + ', .y' + i);
  lines.push('##.x5, .y5', 'a.com##.y', 'a.com##.y');
  const t0 = Date.now();
  const db = compileCosmetic(lines.join('\n'));
  const ms = Date.now() - t0;
  assert.equal(db.complex.length, 60000);
  assert.deepEqual(db.specific['a.com'], ['.y']);
  assert.ok(ms < 3000, 'took ' + ms + ' ms');
});
