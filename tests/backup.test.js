'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const B = require('../src/backup.js');

const data = {
  settings: { ads: false, web: true, drops: true, intervalMin: 30, lists: { cookies: true } },
  userFilters: '||ads.example.com^\nexample.com##.banner\n',
  sitesOff: ['example.org'],
  siteRules: { 'news.example.com': { fonts: true, block: ['cdn.tracker.com'] } }
};

test('backup: export then import gives the same settings back', () => {
  const file = B.makeBackup(data, '1.5.0', new Date('2026-12-06T10:00:00Z'));
  assert.equal(file.app, 'BlockBull');
  assert.equal(file.format, 1);
  assert.equal(file.version, '1.5.0');
  assert.equal(file.exported, '2026-12-06T10:00:00.000Z');
  const back = B.parseBackup(JSON.stringify(file));
  assert.equal(back.settings.ads, false);
  assert.equal(back.settings.intervalMin, 30);
  assert.equal(back.settings.lists.cookies, true);
  assert.equal(back.userFilters, data.userFilters);
  assert.deepEqual(back.sitesOff, ['example.org']);
  assert.equal(back.siteRules['news.example.com'].fonts, true);
  assert.deepEqual(back.siteRules['news.example.com'].block, ['cdn.tracker.com']);
});

test('backup: damaged, foreign or oversized files are refused', () => {
  assert.equal(B.parseBackup('not json'), null);
  assert.equal(B.parseBackup(JSON.stringify({ app: 'Other', format: 1 })), null);
  assert.equal(B.parseBackup(JSON.stringify({ app: 'BlockBull', format: 99 })), null);
  assert.equal(B.parseBackup('x'.repeat(B.MAX_BYTES + 1)), null);
  assert.equal(B.parseBackup(42), null);
});

test('backup: every field is cleaned on import', () => {
  const back = B.parseBackup(JSON.stringify({
    app: 'BlockBull', format: 1,
    settings: { intervalMin: 7, lists: { evil: true }, web: 'yes' },
    userFilters: 12,
    sitesOff: ['ok.com', 'bad host', '__proto__'],
    siteRules: { '__proto__': { fonts: true }, 'a.com': { fonts: 'yes', block: ['x.com', 'not a host'] } }
  }));
  assert.equal(back.settings.intervalMin, 15);
  assert.equal(back.settings.web, true);
  assert.equal('evil' in back.settings.lists, false);
  assert.equal(back.userFilters, '');
  assert.deepEqual(back.sitesOff, ['ok.com']);
  assert.equal(Object.keys(back.siteRules).join(), 'a.com');
  assert.equal(back.siteRules['a.com'].fonts, false);
  assert.deepEqual(back.siteRules['a.com'].block, ['x.com']);
});

test('a backup cannot switch off a whole ending such as "com"', () => {
  const back = B.parseBackup(JSON.stringify({ app: 'BlockBull', format: 1, sitesOff: ['com', 'news.example'], siteRules: { com: { popups: true }, 'a.example': { popups: true } } }));
  assert.deepEqual(back.sitesOff, ['news.example']);
  assert.deepEqual(Object.keys(back.siteRules), ['a.example']);
});

test('a backup or synced data cannot switch off a country ending such as "co.uk" either', () => {
  const back = B.parseBackup(JSON.stringify({ app: 'BlockBull', format: 1, sitesOff: ['co.uk', 'com.br', 'news.co.uk', 'example.com'],
    siteRules: { 'co.uk': { popups: true }, 'shop.com.br': { popups: true } } }));
  assert.deepEqual(back.sitesOff, ['news.co.uk', 'example.com']);
  assert.deepEqual(Object.keys(back.siteRules), ['shop.com.br']);
});

test('a backup carries the advanced Everywhere rules', () => {
  const file = B.makeBackup({ globalRules: { types: { '3p-script': 'block' }, block: ['ads.example'] } }, '1.6.0');
  const back = B.parseBackup(JSON.stringify(file));
  assert.deepEqual(back.globalRules, { types: { '3p-script': 'block' }, block: ['ads.example'], allow: [] });
  const old = B.parseBackup(JSON.stringify({ app: 'BlockBull', format: 1 }));
  assert.deepEqual(old.globalRules, { types: {}, block: [], allow: [] });
});

test('a backup or synced data cannot allow a whole ending such as "co.uk" everywhere', () => {
  const back = B.parseBackup(JSON.stringify({ app: 'BlockBull', format: 1,
    globalRules: { allow: ['co.uk', 'com', 'cdn.shop.co.uk'] }, siteRules: { 'a.example': { allow: ['com.br', 'img.example'] } } }));
  assert.deepEqual(back.globalRules.allow, ['cdn.shop.co.uk']);
  assert.deepEqual(back.siteRules['a.example'].allow, ['img.example']);
});

test('a backup keeps only the addresses of lists added by web address', () => {
  const file = B.makeBackup({ customLists: [{ url: 'https://a.example/l.txt', title: 'A', rules: 9 }, { url: 'http://bad.example/x' }] }, '1.6.0');
  assert.deepEqual(file.customLists, ['https://a.example/l.txt']);
  const back = B.parseBackup(JSON.stringify({ ...file, customLists: ['https://a.example/l.txt', 'javascript:x', 5] }));
  assert.deepEqual(back.customLists, ['https://a.example/l.txt']);
});
