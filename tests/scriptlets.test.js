'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const F = require('../src/filter-compiler.js');

// A tiny page for the scriptlet library: window = globalThis, a fake server behind fetch and XHR.
const PLAYER = { videoDetails: { videoId: 'x' }, adPlacements: [{ ad: 1 }], adSlots: [{ s: 1 }], playerAds: [1], streamingData: { f: 1 } };
let served = '';
globalThis.window = globalThis;
globalThis.document = { readyState: 'complete', addEventListener() {}, documentElement: null };
globalThis.addEventListener = () => {};
class FakeXHR {
  open(method, url) { this._url = url; }
  send() { this._text = served; this.readyState = 4; if (this.onload) this.onload(); }
}
Object.defineProperty(FakeXHR.prototype, 'responseText', { configurable: true, get() { return this._text; } });
Object.defineProperty(FakeXHR.prototype, 'response', { configurable: true, get() { return this.responseType === 'json' ? JSON.parse(this._text) : this._text; } });
FakeXHR.prototype.responseType = '';

function freshPage(body) {
  served = body;
  globalThis.fetch = async (input) => new Response(served, { status: 200, headers: { 'content-type': 'application/json' } });
  globalThis.XMLHttpRequest = class extends FakeXHR {};
  delete require.cache[require.resolve('../src/scriptlets-lib.js')];
  return require('../src/scriptlets-lib.js')();
}
function xhrGet(url, type) {
  return new Promise((resolve) => {
    const x = new XMLHttpRequest();
    x.responseType = type || '';
    x.onload = () => resolve(x);
    x.open('POST', url);
    x.send();
  });
}

test('scriptlets: json-prune-fetch-response removes the ads from matching responses only', async () => {
  const lib = freshPage(JSON.stringify(PLAYER));
  lib['json-prune-fetch-response']('adPlacements adSlots playerResponse.adPlacements', '', 'propsToMatch', '/\\/player(\\?|$)/');
  const a = await (await fetch('https://www.youtube.com/youtubei/v1/player?prettyPrint=false', { method: 'POST' })).json();
  assert.equal(a.adPlacements, undefined);
  assert.equal(a.adSlots, undefined);
  assert.deepEqual(a.streamingData, { f: 1 });
  const b = await (await fetch('https://www.youtube.com/youtubei/v1/next')).json();
  assert.deepEqual(b.adPlacements, [{ ad: 1 }]);
  // not JSON: handed back as it came
  served = 'not json';
  assert.equal(await (await fetch('https://www.youtube.com/youtubei/v1/player')).text(), 'not json');
});

test('scriptlets: json-prune-xhr-response and the required paths', async () => {
  const lib = freshPage(JSON.stringify(PLAYER));
  lib['json-prune-xhr-response']('adPlacements', 'videoDetails', 'propsToMatch', '/player');
  const x = await xhrGet('https://www.youtube.com/youtubei/v1/player');
  assert.equal(JSON.parse(x.responseText).adPlacements, undefined);
  const j = await xhrGet('https://www.youtube.com/youtubei/v1/player', 'json');
  assert.equal(j.response.adPlacements, undefined);
  served = JSON.stringify({ adPlacements: [1] }); // required "videoDetails" missing: untouched
  assert.deepEqual(JSON.parse((await xhrGet('https://www.youtube.com/youtubei/v1/player')).responseText), { adPlacements: [1] });
  assert.deepEqual(JSON.parse((await xhrGet('https://www.youtube.com/other')).responseText), { adPlacements: [1] });
});

test('scriptlets: replace-fetch/xhr-response, plain text and regular expressions with $1', async () => {
  let lib = freshPage('{"adPlacements":[1],"adSlots":[2],"x":1}');
  lib['trusted-replace-fetch-response']('"adPlacements"', '"no_ads"', 'player?');
  assert.equal(await (await fetch('https://www.youtube.com/youtubei/v1/player?key=1')).text(), '{"no_ads":[1],"adSlots":[2],"x":1}');
  lib = freshPage('{"adPlacements":[{"a":1}],"adSlots":[2],"x":1}');
  lib['trusted-replace-xhr-response']('/"adPlacements.*?("adSlots"|"adBreakHeartbeatParams")/gms', '$1', '/\\/player(?:\\?.+)?$/');
  assert.equal((await xhrGet('https://www.youtube.com/youtubei/v1/player?a=1')).responseText, '{"adSlots":[2],"x":1}');
  assert.equal(lib['trusted-replace-xhr-response']('', 'x', ''), undefined); // no pattern: does nothing
});

test('scriptlets: several set-constant on the same not-yet-existing object all apply', () => {
  const lib = freshPage('');
  delete globalThis.ytInitialPlayerResponse;
  for (const p of ['playerAds', 'adPlacements', 'adSlots']) lib['set-constant']('ytInitialPlayerResponse.' + p, 'undefined');
  globalThis.ytInitialPlayerResponse = { playerAds: [1], adPlacements: [2], adSlots: [3], videoDetails: { v: 1 } };
  const r = globalThis.ytInitialPlayerResponse;
  assert.equal(r.playerAds, undefined);
  assert.equal(r.adPlacements, undefined);
  assert.equal(r.adSlots, undefined);
  assert.deepEqual(r.videoDetails, { v: 1 });
  delete globalThis.ytInitialPlayerResponse;
});

test('scriptlets: json-prune "[-]" drops whole array items', () => {
  const lib = freshPage('');
  const real = JSON.parse;
  lib['json-prune']('entries.[-].command.reelWatchEndpoint.adClientParams.isAd');
  const out = JSON.parse('{"entries":[{"command":{"reelWatchEndpoint":{"adClientParams":{"isAd":true}}}},{"command":{"reelWatchEndpoint":{}}}]}');
  assert.equal(out.entries.length, 1);
  JSON.parse = real;
});

test('scriptlets: a frame added to the page gets the page\'s fetch', () => {
  freshPage('');
  class Node { appendChild(n) { return n; } }
  globalThis.Node = Node;
  const lib = require('../src/scriptlets-lib.js')();
  const frameWin = { fetch: 'pristine' };
  lib['trusted-prevent-dom-bypass']('Node.prototype.appendChild', 'fetch');
  new Node().appendChild({ nodeType: 1, nodeName: 'IFRAME', contentWindow: frameWin });
  assert.equal(frameWin.fetch, globalThis.fetch);
  // only the methods of the list, only plain property names
  lib['trusted-prevent-dom-bypass']('window.eval', 'fetch');
  lib['trusted-prevent-dom-bypass']('Node.prototype.appendChild', 'a.b');
});

test('filter compiler: response-changing scriptlets only from uBlock\'s own lists', () => {
  assert.deepEqual(F.parseScriptlet('+js(trusted-rpfr, \'"adSlots"\', \'"no_ads"\', player?)', { trusted: true }), ['trusted-replace-fetch-response', '"adSlots"', '"no_ads"', 'player?']);
  assert.equal(F.parseScriptlet('+js(trusted-rpfr, a, b, player?)'), null);
  assert.deepEqual(F.parseScriptlet('+js(json-prune-fetch-response, adPlacements, , propsToMatch, /player?)'), ['json-prune-fetch-response', 'adPlacements', '', 'propsToMatch', '/player?']);
  const text = 'www.youtube.com##+js(trusted-replace-xhr-response, "x", "y", /player/)\nwww.youtube.com##+js(json-prune-xhr-response, adPlacements, , propsToMatch, /player/)';
  assert.equal(F.compileScriptlets(text).calls.length, 1);
  assert.equal(F.compileScriptlets(text, { trusted: true }).calls.length, 2);
});
