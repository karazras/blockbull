'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../src/custom-lists.js');
const F = require('../src/filter-compiler.js');

test('list address: only plain https addresses of real sites', () => {
  assert.equal(L.cleanListUrl(' https://example.com/list.txt '), 'https://example.com/list.txt');
  assert.equal(L.cleanListUrl('http://example.com/list.txt'), null);
  assert.equal(L.cleanListUrl('https://user:pw@example.com/l.txt'), null);
  assert.equal(L.cleanListUrl('https://localhost/l.txt'), null);
  assert.equal(L.cleanListUrl('https://192.168.1.1/l.txt'), null);
  // names that only exist on a home or office network: a backup or sync can't send a download there
  assert.equal(L.cleanListUrl('https://router.lan/l.txt'), null);
  assert.equal(L.cleanListUrl('https://nas.local/l.txt'), null);
  assert.equal(L.cleanListUrl('https://wiki.intranet/l.txt'), null);
  assert.equal(L.cleanListUrl('https://lists.corp./l.txt'), null);
  assert.equal(L.cleanListUrl('https://[::1]/l.txt'), null);
  assert.equal(L.cleanListUrl('javascript:alert(1)'), null);
  assert.equal(L.cleanListUrl('https://example.com/' + 'a'.repeat(2100)), null);
  assert.equal(L.cleanListUrl(42), null);
  assert.equal(L.cleanListUrl('https://Example.COM/l.txt#x'), 'https://example.com/l.txt');
});

test('list download: refuses http after redirects, errors, huge files and web pages', () => {
  const ok = { url: 'https://a.com/l.txt', status: 200, type: 'text/plain; charset=utf-8', size: 1000 };
  assert.equal(L.checkListResponse(ok), 'ok');
  assert.equal(L.checkListResponse({ ...ok, url: 'http://a.com/l.txt' }), 'not-https');
  assert.equal(L.checkListResponse({ ...ok, redirect: true }), 'redirect');
  assert.equal(L.cleanCustomLists([{ url: 'https://a.com/l', error: 'redirect' }])[0].error, 'redirect');
  assert.equal(L.checkListResponse({ ...ok, status: 404 }), 'http-error');
  assert.equal(L.checkListResponse({ ...ok, size: L.MAX_BYTES + 1 }), 'too-big');
  assert.equal(L.checkListResponse({ ...ok, type: 'text/html' }), 'not-text');
  assert.equal(L.checkListResponse({ ...ok, type: 'image/png' }), 'not-text');
  assert.equal(L.checkListResponse({ ...ok, type: '' }), 'ok');
  assert.equal(L.checkListText('<!DOCTYPE html><html>'), 'not-text');
  assert.equal(L.checkListText('   '), 'empty');
  assert.equal(L.checkListText('! Title: x\n||ads.com^'), 'ok');
});

test('list text: hosts files work and uBlock directives are followed', () => {
  const out = L.toFilterText([
    '# hosts file', '#', '##.generic-ad', '0.0.0.0 ads.example.com', '127.0.0.1  track.example.net # comment', '0.0.0.0 localhost', '0.0.0.0 0.0.0.0',
    '!#if env_firefox', 'firefox.example##.x', '!#else', 'chrome.example##.y', '!#endif',
    '!#include other.txt', '||plain.example^'
  ].join('\n'));
  assert.deepEqual(out.split('\n'), ['##.generic-ad', '||ads.example.com^', '||track.example.net^', 'chrome.example##.y', '||plain.example^']);
  const net = F.compileNetwork(out);
  assert.equal(net.stats.converted, 3);
});

test('list text: page scripts from a downloaded list are never used', () => {
  const db = F.compileCosmetic(L.toFilterText('example.com##+js(set-constant, x, 1)\nexample.com##.ad'));
  assert.deepEqual(db.specific['example.com'], ['.ad']);
});

test('list title and saved list entries', () => {
  assert.equal(L.listTitle('[Adblock Plus 2.0]\n! Title: My <b>list</b>\n'), 'My <b>list</b>');
  assert.equal(L.listTitle('||a.com^'), '');
  const many = [1, 2, 3, 4, 5, 6].map((i) => ({ url: 'https://a.com/' + i + '.txt', title: 'x'.repeat(300), rules: 5, updated: 7, error: 'too-big' }));
  const clean = L.cleanCustomLists(many.concat([{ url: 'https://a.com/1.txt' }, { url: 'http://b.com/x' }, null]));
  assert.equal(clean.length, L.MAX_LISTS);
  assert.equal(clean[0].title.length, 100);
  assert.deepEqual(Object.keys(clean[0]).sort(), ['cosmetic', 'error', 'filters', 'rules', 'title', 'updated', 'url']);
  assert.equal(L.cleanCustomLists([{ url: 'https://a.com/l', error: '<img onerror>' }])[0].error, '');
  assert.deepEqual(L.cleanCustomLists('junk'), []);
});
