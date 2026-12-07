'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../src/site-rules.js');

test('site rules: switches become rules for that site only', () => {
  const { rules, popupHosts } = R.compileSiteRules({
    'news.com': { fonts: true, media: true, scripts3p: true, popups: true },
    'shop.com': { frames3p: true, block: ['ads.net'], allow: ['cdn.net'] }
  }, []);
  assert.deepEqual(popupHosts, ['news.com']);
  const fonts = rules.find((r) => r.condition.resourceTypes && r.condition.resourceTypes.includes('font'));
  assert.deepEqual(fonts.condition, { initiatorDomains: ['news.com'], resourceTypes: ['font', 'media'] });
  const third = rules.filter((r) => r.condition.domainType === 'thirdParty');
  assert.deepEqual(third.map((r) => r.condition.resourceTypes), [['script'], ['sub_frame']]);
  const allow = rules.find((r) => r.action.type === 'allow');
  assert.deepEqual(allow.condition, { initiatorDomains: ['shop.com'], requestDomains: ['cdn.net'] });
  assert.ok(allow.priority > rules.find((r) => r.condition.requestDomains && r.action.type === 'block').priority);
  assert.deepEqual(rules.map((r) => r.id), [10000, 10001, 10002, 10003, 10004]);
});

test('site rules: sites switched off get nothing', () => {
  const out = R.compileSiteRules({ 'www.news.com': { fonts: true, popups: true } }, ['news.com']);
  assert.equal(out.rules.length, 0);
  assert.equal(out.popupHosts.length, 0);
});

test('site rules: empty entries vanish and the same domain cannot be blocked and allowed', () => {
  const c = R.cleanSiteRules({ 'a.com': { fonts: false }, 'b.com': { block: ['x.com'], allow: ['x.com', 'y.com'] } });
  assert.deepEqual(Object.keys(c), ['b.com']);
  assert.deepEqual(c['b.com'].allow, ['y.com']);
  assert.deepEqual(R.cleanSiteRules([1, 2]), {});
});

test('site rules: helpers', () => {
  assert.deepEqual(R.matchPatterns(['a.com']), ['*://a.com/*', '*://*.a.com/*']);
  assert.equal(R.siteOf('a.b.example.co.uk'), 'example.co.uk');
  assert.equal(R.siteOf('cdn.example.com'), 'example.com');
  assert.equal(R.siteOf('localhost'), 'localhost');
});

test('site rules: no JavaScript adds a header that stops the page scripts', () => {
  assert.deepEqual(R.compileSiteRules({ 'twitch.tv': { nojs: true }, 'www.twitch.tv': { fonts: true } }, []).rules, []);
  const { rules } = R.compileSiteRules({ 'a.com': { nojs: true } }, []);
  const header = [{ header: 'content-security-policy', operation: 'append', value: "script-src 'none'" }];
  assert.deepEqual(rules.map((r) => [r.priority, r.action, r.condition]), [
    [39, { type: 'modifyHeaders', responseHeaders: header }, { requestDomains: ['a.com'], resourceTypes: ['main_frame', 'sub_frame'] }],
    [39, { type: 'modifyHeaders', responseHeaders: header }, { initiatorDomains: ['a.com'], resourceTypes: ['sub_frame'] }]
  ]);
});

test('site rules: entryFor finds the settings of a parent domain', () => {
  const rules = { 'a.com': { nocosmetic: true }, 'www.a.com': { fonts: true } };
  assert.equal(R.entryFor(rules, 'shop.a.com').nocosmetic, true);
  assert.equal(R.entryFor(rules, 'www.a.com').fonts, true);
  assert.equal(R.entryFor(rules, 'b.com'), null);
  assert.equal(R.entryFor(rules, 'xa.com'), null);
});

test('advanced: old scripts3p/frames3p switches become grid rows', () => {
  const c = R.cleanSiteRules({ 'a.com': { scripts3p: true, frames3p: true } });
  assert.deepEqual(c['a.com'].types, { '3p-script': 'block', '3p-frame': 'block' });
  assert.equal('scripts3p' in c['a.com'], false);
  assert.equal(R.switchOn(c['a.com'], 'scripts3p'), true);
  R.setSwitch(c['a.com'], 'scripts3p', false);
  assert.deepEqual(c['a.com'].types, { '3p-frame': 'block' });
  assert.deepEqual(R.cleanSiteRules({ 'b.com': { types: { image: 'maybe', bogus: 'block' } } }), {});
});

test('advanced: each row becomes the right condition, this site over every site, sites over kinds', () => {
  const { rules } = R.compileSiteRules(
    { 'a.com': { types: { image: 'block', '1p-script': 'allow' }, allow: ['cdn.net'] } }, [],
    { types: { '3p-script': 'block' }, block: ['ads.net'] });
  const by = (f) => rules.find(f);
  const g = by((r) => r.condition.excludedInitiatorDomains && r.condition.resourceTypes);
  assert.deepEqual(g.condition, { excludedInitiatorDomains: ['twitch.tv'], domainType: 'thirdParty', resourceTypes: ['script'] });
  const gd = by((r) => r.condition.excludedInitiatorDomains && r.condition.requestDomains);
  assert.deepEqual(gd.condition, { requestDomains: ['ads.net'], excludedInitiatorDomains: ['twitch.tv'] });
  const img = by((r) => r.condition.initiatorDomains && r.condition.resourceTypes && r.condition.resourceTypes[0] === 'image');
  const own = by((r) => r.condition.domainType === 'firstParty');
  const dom = by((r) => r.condition.initiatorDomains && r.condition.requestDomains);
  assert.equal(own.action.type, 'allow');
  assert.ok(g.priority < gd.priority && gd.priority < img.priority && img.priority < own.priority && own.priority < dom.priority);
  assert.ok(dom.priority < 30, 'stays under important list rules');
});

test('advanced: "everything from other sites" leaves out kinds set on their own row', () => {
  const { rules } = R.compileSiteRules({ 'a.com': { fonts: true, types: { '3p': 'block', '3p-script': 'allow' } } }, []);
  const all = rules.find((r) => r.condition.domainType === 'thirdParty' && !r.condition.resourceTypes);
  assert.deepEqual(all.condition.excludedResourceTypes, ['main_frame', 'font', 'script']);
  assert.equal(all.action.type, 'block');
});

test('advanced: the Everywhere column is cleaned like a site', () => {
  assert.deepEqual(R.cleanGlobal({ types: { '3p': 'allow', x: 'block' }, block: ['com', 'ads.net'], allow: ['ads.net'] }),
    { types: { '3p': 'allow' }, block: ['ads.net'], allow: [] });
  assert.deepEqual(R.cleanGlobal('junk'), { types: {}, block: [], allow: [] });
  assert.equal(R.compileSiteRules({}, [], null).rules.length, 0);
});
