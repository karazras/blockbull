'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const T = require('../src/twitch-tools.js');

test('notes: newest first, capped, repeated text only refreshes its time', () => {
  let l = [];
  l = T.addNote(l, 'a', 1000);
  l = T.addNote(l, 'b', 2000);
  l = T.addNote(l, 'b', 3000);
  assert.deepEqual(l, [{ t: 3000, text: 'b' }, { t: 1000, text: 'a' }]);
  for (let i = 0; i < 50; i++) l = T.addNote(l, 'n' + i, 4000 + i);
  assert.equal(l.length, T.MAX_NOTES);
  assert.equal(l[0].text, 'n49');
});

test('notes: junk is dropped, long text and control characters are cut', () => {
  assert.deepEqual(T.cleanNotes('x'), []);
  assert.deepEqual(T.cleanNotes([null, { t: 'x', text: 'a' }, { t: 5, text: '' }, { t: 5, text: 42 }]), []);
  const l = T.addNote([], 'x'.repeat(500) + '\n<b>', 9);
  assert.equal(l[0].text.length, 160);
  assert.equal(T.addNote([], 'a\nb', 9)[0].text, 'a b');
  assert.deepEqual(T.addNote([], 'a', NaN), []);
});

const inventory = {
  data: { currentUser: { inventory: { dropCampaignsInProgress: [
    {
      name: 'Winter Drops', endAt: '2026-12-20T18:00:00Z', game: { displayName: 'Rust' },
      timeBasedDrops: [
        { name: 'Hat', requiredMinutesWatched: 60, self: { currentMinutesWatched: 60, isClaimed: true, hasPreconditionsMet: true } },
        { name: 'Coat', requiredMinutesWatched: 120, self: { currentMinutesWatched: 45, isClaimed: false, hasPreconditionsMet: true } },
        { name: 'Boots', requiredMinutesWatched: 240, self: { currentMinutesWatched: 45, isClaimed: false, hasPreconditionsMet: true } }
      ]
    },
    { name: 'All claimed', game: { name: 'x' }, timeBasedDrops: [{ name: 'A', requiredMinutesWatched: 10, self: { currentMinutesWatched: 10, isClaimed: true } }] },
    { name: 'Locked', timeBasedDrops: [{ name: 'B', requiredMinutesWatched: 10, self: { currentMinutesWatched: 0, hasPreconditionsMet: false } }] },
    { name: 'Benefit name', timeBasedDrops: [{ requiredMinutesWatched: 30, benefitEdges: [{ benefit: { name: 'Skin' } }], self: { currentMinutesWatched: 999 } }] }
  ] } } }
};

test('drops progress: current drop of each campaign from the Inventory answer', () => {
  const p = T.parseDropsProgress([{ data: {} }, inventory]); // batched answers come as an array
  assert.deepEqual(p, [
    { campaign: 'Winter Drops', game: 'Rust', drop: 'Coat', cur: 45, req: 120, endAt: Date.parse('2026-12-20T18:00:00Z') },
    { campaign: 'Benefit name', game: '', drop: 'Skin', cur: 30, req: 30, endAt: 0 }
  ]);
});

test('drops progress: other answers give null, an inventory with nothing in progress gives []', () => {
  for (const x of [null, 'x', 42, {}, [], { data: { currentUser: null } }, { data: { currentUser: { inventory: { dropCampaignsInProgress: 'x' } } } }]) {
    assert.equal(T.parseDropsProgress(x), null);
  }
  assert.deepEqual(T.parseDropsProgress({ data: { currentUser: { inventory: { dropCampaignsInProgress: [] } } } }), []);
  assert.deepEqual(T.cleanDropsProgress([{ campaign: 'a', cur: 5, req: 0 }, { cur: 1, req: 2 }, 'x']), []);
  assert.equal(T.cleanDropsProgress(new Array(30).fill({ campaign: 'a', cur: 1, req: 2 })).length, T.MAX_DROPS);
});

test('request log: entry kinds, url cut, newest first and capped', () => {
  const allow = new Set([7]);
  const info = (id, set) => ({ request: { url: 'https://ads.example/' + 'x'.repeat(400), type: 'script', tabId: 3 }, rule: { ruleId: id, rulesetId: set } });
  assert.equal(T.logEntry(info(1, 'ads'), allow, 5).kind, 'block');
  assert.equal(T.logEntry(info(7, 'ads'), allow, 5).kind, 'allow');
  assert.equal(T.logEntry(info(1, 'urlclean'), null, 5).kind, 'clean');
  assert.equal(T.logEntry(info(1, 'ads'), null, 5).url.length, 300);
  assert.equal(T.logEntry({ request: {} }, null, 5), null);
  let l = [];
  for (let i = 0; i < 150; i++) l = T.pushLog(l, [{ t: i }]);
  assert.equal(l.length, T.MAX_LOG);
  assert.equal(l[0].t, 149);
});

test('drops: channel and inventory addresses', () => {
  for (const u of ['https://www.twitch.tv/ibai', 'https://www.twitch.tv/ibai/', 'https://www.twitch.tv/ibai/videos']) assert.equal(T.isChannelUrl(u), true, u);
  for (const u of ['https://www.twitch.tv/', 'https://www.twitch.tv/directory/all', 'https://www.twitch.tv/Drops/inventory', 'https://www.twitch.tv/a/b/c',
    'http://www.twitch.tv/ibai', 'https://m.twitch.tv/ibai', 'https://player.twitch.tv/?channel=ibai', 'not a url', undefined]) assert.equal(T.isChannelUrl(u), false, String(u));
  assert.equal(T.isInventoryUrl('https://www.twitch.tv/drops/inventory'), true);
  assert.equal(T.isInventoryUrl('https://www.twitch.tv/drops/inventory/?tsb=auto'), true);
  for (const u of ['https://www.twitch.tv/drops/campaigns', 'https://evil.example/drops/inventory', 'http://www.twitch.tv/drops/inventory', null]) assert.equal(T.isInventoryUrl(u), false, String(u));
});

test('drops: the hidden inventory goes into a channel tab, the one playing first; other Twitch pages only from the button', () => {
  const tabs = [
    { id: 1, url: 'https://www.twitch.tv/directory' },
    { id: 2, url: 'https://www.twitch.tv/a' },
    { id: 3, url: 'https://www.twitch.tv/b', audible: true },
    { id: 4, url: 'https://www.twitch.tv/c', discarded: true },
    { id: 5, url: 'https://www.twitch.tv/d', active: true },
    { url: 'https://www.twitch.tv/e' },
    { id: 6, url: 'https://example.com/f', audible: true }
  ];
  assert.deepEqual(T.dropsHosts(tabs, false), { result: 'try', hosts: [3, 5, 2] });
  assert.deepEqual(T.dropsHosts(tabs, true), { result: 'try', hosts: [3, 5, 2, 1] });
});

test('drops: nothing to do without a Twitch tab, or while your inventory is open', () => {
  const dir = [{ id: 1, url: 'https://www.twitch.tv/directory' }];
  assert.deepEqual(T.dropsHosts(dir, false), { result: 'not-watching', hosts: [] });
  assert.deepEqual(T.dropsHosts([], true), { result: 'no-twitch', hosts: [] });
  assert.deepEqual(T.dropsHosts(null, true), { result: 'no-twitch', hosts: [] });
  assert.deepEqual(T.dropsHosts([{ id: 9, url: 'https://www.twitch.tv/a', discarded: true }], true), { result: 'no-twitch', hosts: [] });
  const inv = { id: 2, url: 'https://www.twitch.tv/drops/inventory' };
  assert.deepEqual(T.dropsHosts([inv, { id: 3, url: 'https://www.twitch.tv/a' }], true), { result: 'inventory-open', hosts: [] });
  // an inventory tab the browser unloaded claims nothing
  assert.deepEqual(T.dropsHosts([Object.assign({ discarded: true }, inv), { id: 3, url: 'https://www.twitch.tv/a' }], false), { result: 'try', hosts: [3] });
});
