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

// ---------- YouTube's "ad blockers violate..." wall ----------

// A page with inline scripts: those already there, plus page.add() for the ones the parser brings later.
function pageWithScripts(texts, trustedTypes) {
  const mk = (t) => {
    let text = t;
    return { nodeType: 1, localName: 'script', nodeName: 'SCRIPT', firstElementChild: null,
      get textContent() { return text; },
      set textContent(v) {
        if (trustedTypes && !(v && typeof v.trusted === 'string')) throw new TypeError('This document requires TrustedScript');
        text = trustedTypes ? v.trusted : String(v);
      } };
  };
  const list = texts.map(mk);
  const watchers = [];
  globalThis.document = { readyState: 'loading', addEventListener() {},
    documentElement: { nodeType: 1, localName: 'html', nodeName: 'HTML', firstElementChild: list[0] || null, getElementsByTagName: () => list } };
  globalThis.MutationObserver = class { constructor(cb) { this.cb = cb; } observe() { watchers.push(this.cb); } disconnect() { const i = watchers.indexOf(this.cb); if (i !== -1) watchers.splice(i, 1); } };
  if (trustedTypes) globalThis.trustedTypes = { createPolicy: (_n, r) => ({ createScript: (x) => ({ trusted: r.createScript(x) }) }) }; else delete globalThis.trustedTypes;
  return { list, add(t) { const n = mk(t); list.push(n); watchers.slice().forEach((w) => w([{ addedNodes: [n] }])); return n; } };
}

test('scriptlets: replace-node-text keeps $1, and follows condition, excludes and sedCount', () => {
  let page = pageWithScripts(['go(); var a = 1;']);
  let lib = freshPage('');
  lib['replace-node-text']('script', '/(var a)/', 'first();$1');
  assert.equal(page.list[0].textContent, 'go(); first();var a = 1;');

  page = pageWithScripts(['start(); // other', 'start(); // wanted done', 'start(); // wanted']);
  lib = freshPage('');
  lib['replace-node-text']('script', 'start()', 'mine();start()', 'sedCount', '1', 'excludes', 'done', 'condition', '/wanted|needed/');
  assert.deepEqual(page.list.map((n) => n.textContent), ['start(); // other', 'start(); // wanted done', 'mine();start(); // wanted']);
  assert.equal(page.add('start(); // wanted again').textContent, 'start(); // wanted again', 'only sedCount times');
});

test('scriptlets: replace-node-text: "^" is the start of any line, as in uBlock', () => {
  const page = pageWithScripts(['\nif (window.ytcsi) {}']);
  freshPage('')['replace-node-text']('script', '/^if \\(window\\.ytcsi/', 'x();$&');
  assert.equal(page.list[0].textContent, '\nx();if (window.ytcsi) {}');
});

test('scriptlets: page scripts can be changed on sites that only take "trusted" scripts (YouTube)', () => {
  const page = pageWithScripts([], true);
  const lib = freshPage('');
  lib['replace-node-text']('script', 'serverContract()', 'mine();serverContract()');
  lib['remove-node-text']('script', 'window,"fetch"');
  assert.equal(page.add('serverContract()').textContent, 'mine();serverContract()');
  assert.equal(page.add('x(window,"fetch")').textContent, '');
});

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; channel) AppleWebKit/537.36';
function inbound(queries) {
  pageWithScripts([]);
  const real = JSON.stringify;
  const lib = freshPage('');
  for (const q of queries) lib['trusted-edit-inbound-object']('JSON.stringify', '0', q);
  return { run: (o) => JSON.parse(JSON.stringify(o)), restore: () => { JSON.stringify = real; } };
}

test('scriptlets: trusted-edit-inbound-object changes the request YouTube builds, and only that one', () => {
  const p = inbound([
    '[?.attestationRequest][?.context.client.userAgent*="channel"].context.client[?.clientName=="WEB"]+={"clientScreen":"CHANNEL"}',
    '[?.attestationRequest][?.context.client.userAgent*="oaeb"]+={"params":"oAEBogYBLg"}',
    '[?.attestationRequest][?.context.client.userAgent=/channel|oaeb|eafg|yaf4/].playbackContext.contentPlaybackContext.referer=repl({"regex":"(?:#reloadxhr)?$","replacement":"#reloadxhr"})'
  ]);
  try {
    const req = { context: { client: { clientName: 'WEB', userAgent: UA } }, attestationRequest: { a: 1 },
      playbackContext: { contentPlaybackContext: { referer: 'https://www.youtube.com/watch?v=x' } } };
    const copy = structuredClone(req);
    const out = p.run(req);
    assert.equal(out.context.client.clientScreen, 'CHANNEL');
    assert.equal(out.params, undefined, 'the "oaeb" filter does not match this browser name');
    assert.equal(out.playbackContext.contentPlaybackContext.referer, 'https://www.youtube.com/watch?v=x#reloadxhr');
    assert.deepEqual(req, copy, "the page's own object stays as it was");
    assert.equal(p.run(out).playbackContext.contentPlaybackContext.referer, 'https://www.youtube.com/watch?v=x#reloadxhr', 'twice adds it once');

    const noAttestation = { context: { client: { clientName: 'WEB', userAgent: UA } } };
    assert.deepEqual(p.run(noAttestation), noAttestation);
    const tv = structuredClone(copy); tv.context.client.clientName = 'TV';
    assert.equal(p.run(tv).context.client.clientScreen, undefined);
    for (const x of [null, 5, 'a', [1, { b: 2 }], { attestationRequest: null }]) assert.deepEqual(p.run(x), x);
  } finally { p.restore(); }
});

test('scriptlets: trusted-edit-inbound-object: removing, "..", "[*]", "!" and bad queries', () => {
  const cases = [
    ['..ads', { a: { ads: 1, b: [{ ads: 2, c: 3 }] } }, { a: { b: [{ c: 3 }] } }],
    ['.list[*].ad', { list: [{ ad: 1, x: 1 }, { x: 2 }] }, { list: [{ x: 1 }, { x: 2 }] }],
    ['.list[?.ad]', { list: [{ ad: 1 }, { x: 2 }, { ad: 3 }] }, { list: [{ x: 2 }] }],
    ['[?!.keep].x', { x: 1, y: 2 }, { y: 2 }],
    ['[?!.keep].x', { x: 1, keep: 2 }, { x: 1, keep: 2 }],
    ['.a.b="z"', { a: { b: 1 } }, { a: { b: 'z' } }]
  ];
  for (const [q, before, after] of cases) {
    const p = inbound([q]);
    try { assert.deepEqual(p.run(before), after, q); } finally { p.restore(); }
  }
  for (const q of ['', '.a[', '[?.a', '.a=call(["${obj}","x"])', '.a={bad', '.a+=1', '.__proto__.x=1']) {
    const p = inbound([q]);
    try { assert.deepEqual(p.run({ a: 1 }), { a: 1 }, 'ignored: ' + q); assert.equal({}.x, undefined); } finally { p.restore(); }
  }
});

test('scriptlets: trusted-edit-inbound-object on Object.keys does not call itself', () => {
  pageWithScripts([]);
  const real = Object.keys;
  let calls = 0;
  Object.keys = function (o) { calls++; return real(o); };
  const lib = freshPage('');
  lib['trusted-edit-inbound-object']('Object.keys', '0', '[?.context.bidRequestId].*');
  try {
    calls = 0;
    const bid = Object.keys({ context: { bidRequestId: 1 }, price: 2 }), other = Object.keys({ a: 1, b: 2 });
    const used = calls;
    Object.keys = real;
    assert.deepEqual([bid, other], [[], ['a', 'b']]);
    assert.ok(used < 10, used + ' calls');
  } finally { Object.keys = real; }
});

test('filter compiler: the long YouTube script and its request filters are kept, from uBlock\'s own lists only', () => {
  const long = 'www.youtube.com##+js(rpnt, script, /(serverContract)/, (()=>{' + 'a'.repeat(3400) + '})();$1, sedCount, 1, condition, serverContract)';
  const edit = 'www.youtube.com##+js(trusted-edit-inbound-object, JSON.stringify, 0, [?.a][?.b=/x|y/].c=repl({"regex":"(?:#r)?$"\\,"replacement":"#r"}))';
  const on = F.compileScriptlets(long + '\n' + edit, { trusted: true });
  assert.equal(on.calls.length, 2);
  assert.equal(on.calls[0][0], 'replace-node-text');
  assert.deepEqual(on.calls[0].slice(4), ['sedCount', '1', 'condition', 'serverContract']);
  assert.deepEqual(on.calls[1], ['trusted-edit-inbound-object', 'JSON.stringify', '0', '[?.a][?.b=/x|y/].c=repl({"regex":"(?:#r)?$","replacement":"#r"})']);
  assert.equal(F.compileScriptlets(long + '\n' + edit).calls.length, 0);
});

test('BlockBull YouTube list: every filter is understood, and the notice window is taken out of the video data', () => {
  const text = require('fs').readFileSync(require('path').join(__dirname, '..', 'filters', 'blockbull-youtube.txt'), 'utf8');
  const written = text.split(/\r?\n/).filter((l) => l.includes('##+js('));
  const { calls } = F.compileScriptlets(text, { trusted: true });
  assert.equal(calls.length, written.length);

  const notice = () => ({ auxiliaryUi: { messageRenderers: { enforcementMessageViewModel: { isVisible: true }, other: 1 } }, videoDetails: { videoId: 'x' } });
  const clean = { auxiliaryUi: { messageRenderers: { other: 1 } }, videoDetails: { videoId: 'x' } };
  const prune = calls.find((x) => x[0] === 'json-prune-fetch-response');
  const run = async (url, body) => {
    const lib = freshPage(JSON.stringify(body));
    lib[prune[0]](...prune.slice(1));
    return (await globalThis.window.fetch(url)).json();
  };
  return (async () => {
    assert.deepEqual(await run('https://www.youtube.com/youtubei/v1/player?prettyPrint=false', notice()), clean);
    assert.deepEqual(await run('https://www.youtube.com/youtubei/v1/get_watch?prettyPrint=false', [{ playerResponse: notice() }, { response: 1 }]), [{ playerResponse: clean }, { response: 1 }]);
    assert.deepEqual(await run('https://www.youtube.com/youtubei/v1/browse', notice()), notice(), 'other requests are left alone');
  })();
});

test('scriptlets: youtube-notice-retry asks for the video again, a few times at most, and only for this notice', () => {
  const keep = { setInterval: globalThis.setInterval, now: Date.now };
  let tick, now = 1e6, response, unavailable = true;
  const asked = [], on = {};
  const client = { userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' };
  try {
    const lib = freshPage('');
    globalThis.window.setInterval = (f) => { tick = f; };
    globalThis.window.location = { pathname: '/watch', search: '?v=abc&t=1m30s' };
    globalThis.window.ytcfg = { data_: { INNERTUBE_CONTEXT: { client } } };
    Date.now = () => now;
    let sheet;
    globalThis.window.CSSStyleSheet = class { constructor() { sheet = this; } replaceSync(t) { this.text = t; } };
    globalThis.document = { documentElement: null, adoptedStyleSheets: [], addEventListener: (n, f) => { on[n] = f; },
      querySelector: () => (unavailable ? {} : null),
      getElementById: () => ({ getPlayerResponse: () => response, loadVideoById: (id, t) => asked.push([id, t, (/channel|oaeb|eafg/.exec(client.userAgent) || [''])[0]]) }) };
    lib['youtube-notice-retry']();
    assert.deepEqual([globalThis.document.adoptedStyleSheets, sheet.disabled], [[sheet], false], 'invisible from the start');
    const run = () => { now += 5000; tick(); };

    response = { playabilityStatus: { status: 'ERROR', errorScreen: { playerErrorMessageRenderer: {} } } };
    run(); // a video that is really not available
    response = undefined; run();
    response = { playabilityStatus: { errorScreen: { enforcementMessageViewModel: {} } }, videoDetails: { videoId: 'the one before' } };
    run();
    assert.deepEqual(asked, []);

    response = { playabilityStatus: { status: 'ERROR', errorScreen: { enforcementMessageViewModel: {} } } };
    on['yt-navigate-finish']();
    run(); tick(); // the second one is too soon
    assert.equal(sheet.disabled, false, 'still invisible while it asks again');
    assert.deepEqual(asked, [['abc', 90, '']]);
    run(); run(); run(); run(); run();
    assert.deepEqual(asked.map((x) => x[2]), ['', 'channel', 'oaeb', 'eafg'], 'four tries, then it stops');
    assert.equal(client.userAgent, 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; eafg) AppleWebKit/537.36');

    assert.equal(sheet.disabled, true, 'every try refused: the notice is let through');

    on['yt-navigate-finish'](); // another video: starts over
    globalThis.window.location.search = '?v=def';
    tick();
    assert.deepEqual(asked[4].slice(0, 2), ['def', undefined]);
    assert.equal(sheet.disabled, false);
    unavailable = false; run();
    assert.equal(asked.length, 5);
  } finally { Date.now = keep.now; globalThis.setInterval = keep.setInterval; }
});
