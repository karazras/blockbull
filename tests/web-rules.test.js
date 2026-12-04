'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const W = require('../src/web-rules.js');
const { compileCosmetic } = require('../scripts/filter-compiler.js');

const db = compileCosmetic([
  '##.ad-banner',
  '###top_ad',
  '##a[href^="https://ads.example/"]',
  'news.com##.promo',
  'google.*##.g-ad',
  'shop.news.com#@#.promo',
  '~safe.com##.side-ad',
  '@@||clean.com^$generichide',
  '@@||nohide.com^$elemhide'
].join('\n'));

test('normalizeHost accepts real hosts and rejects junk', () => {
  assert.equal(W.normalizeHost('WWW.Example.COM.'), 'www.example.com');
  assert.equal(W.normalizeHost('localhost'), 'localhost');
  assert.equal(W.normalizeHost('bad host'), '');
  assert.equal(W.normalizeHost('a/b'), '');
  assert.equal(W.normalizeHost(42), '');
  assert.equal(W.normalizeHost('x'.repeat(300) + '.com'), '');
});

test('isTwitchHost matches twitch.tv and its subdomains only', () => {
  assert.ok(W.isTwitchHost('www.twitch.tv'));
  assert.ok(W.isTwitchHost('player.twitch.tv'));
  assert.ok(W.isTwitchHost('twitch.tv'));
  assert.ok(!W.isTwitchHost('nottwitch.tv'));
  assert.ok(!W.isTwitchHost('twitch.tv.evil.com'));
});

test('hostCandidates walks up the labels and adds entity forms', () => {
  const c = W.hostCandidates('www.google.co.uk');
  assert.ok(c.includes('www.google.co.uk'));
  assert.ok(c.includes('google.co.uk'));
  assert.ok(c.includes('google.*'));
});

test('entity forms do not match look-alike hosts', () => {
  assert.ok(W.hostCandidates('www.google.es').includes('google.*'));
  assert.ok(W.hostCandidates('google.com.br').includes('google.*'));
  assert.ok(!W.hostCandidates('google.attacker.com').includes('google.*'));
  assert.ok(!W.hostCandidates('amazon.evil.co.uk').includes('amazon.*'));
});

test('cssForTokens ignores oversized tokens', () => {
  assert.equal(W.cssForTokens(db, 'blog.org', ['.' + 'a'.repeat(5000)]), '');
});

test('cssForHost: site selectors + complex generic, minus exceptions', () => {
  const css = W.cssForHost(db, 'www.news.com');
  assert.match(css, /\.promo\{display:none!important\}/);
  assert.match(css, /a\[href\^="https:\/\/ads\.example\/"\]\{display:none!important\}/);
  assert.doesNotMatch(W.cssForHost(db, 'shop.news.com'), /\.promo/);
  assert.match(W.cssForHost(db, 'www.google.es'), /\.g-ad/);
});

test('cssForHost honours generichide and elemhide', () => {
  assert.doesNotMatch(W.cssForHost(db, 'clean.com'), /ads\.example/);
  assert.equal(W.cssForHost(db, 'nohide.com'), '');
});

test('cssForTokens returns only selectors for tokens present in the page', () => {
  const css = W.cssForTokens(db, 'blog.org', ['.ad-banner', '.nothing', '#top_ad', 'bad token', '.constructor', '#__proto__']);
  assert.match(css, /^\.ad-banner\{display:none!important\}$/m);
  assert.match(css, /^#top_ad\{display:none!important\}$/m);
  assert.equal(css.split('\n').length, 2);
});

test('cssForTokens respects ~domain exclusions and generichide', () => {
  assert.match(W.cssForTokens(db, 'blog.org', ['.side-ad']), /side-ad/);
  assert.equal(W.cssForTokens(db, 'www.safe.com', ['.side-ad']), '');
  assert.equal(W.cssForTokens(db, 'clean.com', ['.ad-banner']), '');
});

test('prototype keys never leak in', () => {
  assert.equal(W.cssForHost(db, 'constructor').indexOf('function'), -1);
  assert.doesNotThrow(() => W.cssForHost(db, '__proto__'));
});

test('cleanSites keeps unique valid hosts and caps the list', () => {
  assert.deepEqual(W.cleanSites(['A.com', 'a.com', 'bad host', null, 'b.org']), ['a.com', 'b.org']);
  assert.deepEqual(W.cleanSites('nope'), []);
  const many = Array.from({ length: 1500 }, (_, i) => 's' + i + '.com');
  assert.equal(W.cleanSites(many).length, 1000);
});
