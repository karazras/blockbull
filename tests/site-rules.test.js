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
  const { rules } = R.compileSiteRules({ 'a.com': { nojs: true } }, []);
  const header = [{ header: 'content-security-policy', operation: 'append', value: "script-src 'none'" }];
  assert.deepEqual(rules.map((r) => [r.priority, r.action, r.condition]), [
    [29, { type: 'modifyHeaders', responseHeaders: header }, { requestDomains: ['a.com'], resourceTypes: ['main_frame', 'sub_frame'] }],
    [29, { type: 'modifyHeaders', responseHeaders: header }, { initiatorDomains: ['a.com'], resourceTypes: ['sub_frame'] }]
  ]);
});

test('site rules: entryFor finds the settings of a parent domain', () => {
  const rules = { 'a.com': { nocosmetic: true }, 'www.a.com': { fonts: true } };
  assert.equal(R.entryFor(rules, 'shop.a.com').nocosmetic, true);
  assert.equal(R.entryFor(rules, 'www.a.com').fonts, true);
  assert.equal(R.entryFor(rules, 'b.com'), null);
  assert.equal(R.entryFor(rules, 'xa.com'), null);
});
