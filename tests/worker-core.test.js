'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const H = require('../src/hls-utils.js')();
const workerMain = require('../src/worker-core.js');

const USHER = 'https://usher.ttvnw.net/api/channel/hls/somechannel.m3u8?token=orig&sig=origsig&allow_source=true';
const masterFor = (id) => [
  '#EXTM3U',
  '#EXT-X-STREAM-INF:BANDWIDTH=6000000,RESOLUTION=1920x1080,VIDEO="chunked",FRAME-RATE=60.000',
  `https://weaver.hls.ttvnw.net/${id}-1080.m3u8`,
  '#EXT-X-STREAM-INF:BANDWIDTH=3000000,RESOLUTION=1280x720,VIDEO="720p60",FRAME-RATE=60.000',
  `https://weaver.hls.ttvnw.net/${id}-720.m3u8`
].join('\n');
const CLEAN = (tag) => `#EXTM3U\n#EXT-X-MEDIA-SEQUENCE:5\n#EXTINF:2.000,live\nhttps://edge.example/${tag}.ts\n`;
const ADS = '#EXTM3U\n#EXT-X-MEDIA-SEQUENCE:9\n#EXT-X-DATERANGE:ID="stitched-ad-x",CLASS="twitch-stitched-ad"\n' +
  '#EXTINF:2.000,Amazon\nhttps://ads.example/a.ts\n#EXTINF:2.000,live\nhttps://edge.example/live9.ts\n';

// Fake worker scope: routes URLs to canned answers and records every request.
function makeScope(routes) {
  const calls = [];
  const posted = [];
  const notes = []; // console notes also go to the page for the popup's ad history
  class FakeBC {
    constructor() { FakeBC.last = this; }
    postMessage(m) { if (m.type === 'note') notes.push(m.text); else posted.push(m); }
  }
  const scope = {
    BroadcastChannel: FakeBC,
    fetch: async (input, opts) => {
      const url = typeof input === 'string' ? input : input.url;
      calls.push({ url, opts });
      for (const [match, reply] of routes) {
        if (url.startsWith(match)) {
          const r = typeof reply === 'function' ? await reply(url, opts) : reply;
          return new Response(r.body, { status: r.status || 200 });
        }
      }
      return new Response('not found', { status: 404 });
    }
  };
  return { scope, calls, posted, notes, FakeBC };
}

function tokenReply(_url, opts) {
  const { variables } = JSON.parse(opts.body);
  const app = variables.platform && variables.platform !== 'web' ? '-' + variables.platform : '';
  return { body: JSON.stringify({ data: { streamPlaybackAccessToken: { value: `tok-${variables.playerType}${app}`, signature: 's' } } }) };
}

const INIT = { ads: true, tabId: 'tab1', channelName: 'tsb-test' };

test('clean playlists pass through untouched', async () => {
  const { scope, calls } = makeScope([
    ['https://usher.ttvnw.net/', { body: masterFor('orig') }],
    ['https://weaver.hls.ttvnw.net/orig-720', { body: CLEAN('a') }]
  ]);
  workerMain(INIT, H, scope);
  await (await scope.fetch(USHER)).text();
  const out = await (await scope.fetch('https://weaver.hls.ttvnw.net/orig-720.m3u8')).text();
  assert.equal(out, CLEAN('a'));
  assert.equal(calls.some((c) => c.url.includes('gql.twitch.tv')), false);
});

test('ad playlist is swapped for an ad-free backup of the same quality', async () => {
  const { scope, calls, posted, notes } = makeScope([
    ['https://gql.twitch.tv/gql', tokenReply],
    ['https://usher.ttvnw.net/', (url) => ({ body: url.includes('tok-embed') ? masterFor('embed') : masterFor('orig') })],
    ['https://weaver.hls.ttvnw.net/orig-720', { body: ADS }],
    ['https://weaver.hls.ttvnw.net/embed-720', { body: CLEAN('backup') }]
  ]);
  workerMain(INIT, H, scope);
  await (await scope.fetch(USHER)).text();
  const out = await (await scope.fetch('https://weaver.hls.ttvnw.net/orig-720.m3u8')).text();
  assert.match(out, /backup\.ts/);
  assert.equal(H.hasAd(out), false);
  const gql = calls.find((c) => c.url.includes('gql.twitch.tv'));
  assert.equal(gql.opts.credentials, 'omit');
  assert.equal(gql.opts.headers.Authorization, undefined);
  assert.deepEqual(posted.map((p) => p.type), ['ad-start']);
  assert.ok(notes.some((n) => /ad replaced with the \w+ version/.test(n)), 'the swap is noted for the ad history');
});

test('if every backup has ads, Twitch\'s playlist plays and the page is told to cover the player', async () => {
  const { scope, posted } = makeScope([
    ['https://gql.twitch.tv/gql', tokenReply],
    ['https://usher.ttvnw.net/', { body: masterFor('x') }],
    ['https://weaver.hls.ttvnw.net/x-720', { body: ADS }]
  ]);
  workerMain(INIT, H, scope);
  await (await scope.fetch(USHER)).text();
  const out = await (await scope.fetch('https://weaver.hls.ttvnw.net/x-720.m3u8')).text();
  assert.equal(out, ADS); // never cut: cutting froze the video, and on reload Twitch showed "offline"
  assert.deepEqual(posted.map((p) => [p.type, p.on]), [['ad-start', false], ['cover', true]]);
});

test('turning ads off from the page disables filtering', async () => {
  const { scope, FakeBC } = makeScope([
    ['https://usher.ttvnw.net/', { body: masterFor('orig') }],
    ['https://weaver.hls.ttvnw.net/orig-720', { body: ADS }]
  ]);
  workerMain(INIT, H, scope);
  FakeBC.last.onmessage({ data: { type: 'cfg', tabId: 'other-tab', ads: false } });
  await (await scope.fetch(USHER)).text();
  FakeBC.last.onmessage({ data: { type: 'cfg', tabId: 'tab1', ads: false } });
  const out = await (await scope.fetch('https://weaver.hls.ttvnw.net/orig-720.m3u8')).text();
  assert.equal(out, ADS);
});

test('look-alike hosts and odd channel names are ignored', async () => {
  const { scope, calls } = makeScope([['https://', { body: masterFor('z') }]]);
  workerMain(INIT, H, scope);
  await scope.fetch('https://usher.ttvnw.net.evil.example/api/channel/hls/a.m3u8');
  await scope.fetch('https://usher.ttvnw.net/api/channel/hls/bad%2Fname.m3u8');
  await scope.fetch('https://weaver.hls.ttvnw.net/z-720.m3u8');
  assert.equal(calls.length, 3);
  assert.equal(calls.some((c) => c.url.includes('gql')), false);
});

test('current Twitch v2 usher path is recognised, also with Request input', async () => {
  const V2 = 'https://usher.ttvnw.net/api/v2/channel/hls/somechannel.m3u8?token=t&sig=s';
  const { scope } = makeScope([
    ['https://gql.twitch.tv/gql', tokenReply],
    ['https://usher.ttvnw.net/', (url) => ({ body: url.includes('tok-embed') ? masterFor('embed') : masterFor('orig') })],
    ['https://weaver.hls.ttvnw.net/orig-1080', { body: ADS }],
    ['https://weaver.hls.ttvnw.net/embed-1080', { body: CLEAN('v2backup') }]
  ]);
  const hook = workerMain(INIT, H, scope);
  await (await scope.fetch(new Request(V2))).text();
  assert.equal(hook.media.size, 2);
  const out = await (await scope.fetch(new Request('https://weaver.hls.ttvnw.net/orig-1080.m3u8'))).text();
  assert.match(out, /v2backup\.ts/);
});

test('backup playlists from unknown hosts are refused', async () => {
  const evilMaster = '#EXTM3U\n#EXT-X-STREAM-INF:RESOLUTION=1280x720,FRAME-RATE=60.000\nhttps://evil.example/x.m3u8\n';
  const { scope, calls } = makeScope([
    ['https://gql.twitch.tv/gql', tokenReply],
    ['https://usher.ttvnw.net/', (url) => ({ body: url.includes('tok-') ? evilMaster : masterFor('orig') })],
    ['https://weaver.hls.ttvnw.net/orig-720', { body: ADS }]
  ]);
  workerMain(INIT, H, scope);
  await (await scope.fetch(USHER)).text();
  await (await scope.fetch('https://weaver.hls.ttvnw.net/orig-720.m3u8')).text();
  assert.equal(calls.some((c) => c.url.startsWith('https://evil.example')), false);
});

const ONLY_ADS = '#EXTM3U\n#EXT-X-MEDIA-SEQUENCE:1\n#EXT-X-DATERANGE:ID="stitched-ad-y",CLASS="twitch-stitched-ad"\n' +
  '#EXTINF:2.000,Amazon\nhttps://ads.example/a.ts\n';

test('loading the page during a break with no backup never hands the player an empty playlist', async () => {
  const { scope } = makeScope([
    ['https://gql.twitch.tv/gql', { body: '{"data":{}}' }],
    ['https://usher.ttvnw.net/', { body: masterFor('o') }],
    ['https://weaver.hls.ttvnw.net/o-720', { body: ONLY_ADS }]
  ]);
  workerMain(INIT, H, scope);
  await (await scope.fetch(USHER)).text();
  const out = await (await scope.fetch('https://weaver.hls.ttvnw.net/o-720.m3u8')).text();
  assert.match(out, /^#EXTINF/m); // an empty list made Twitch show the channel as offline
});

test('cover: repeated "on" while the break lasts, a single "off" when the playlist is clean again', async () => {
  let body = ONLY_ADS;
  const { scope, posted } = makeScope([
    ['https://gql.twitch.tv/gql', { body: '{"data":{}}' }],
    ['https://usher.ttvnw.net/', { body: masterFor('o') }],
    ['https://weaver.hls.ttvnw.net/o-720', () => ({ body })]
  ]);
  workerMain(INIT, H, scope);
  await (await scope.fetch(USHER)).text();
  const url = 'https://weaver.hls.ttvnw.net/o-720.m3u8';
  await (await scope.fetch(url)).text();
  await (await scope.fetch(url)).text();
  body = CLEAN('after');
  assert.equal(await (await scope.fetch(url)).text(), CLEAN('after'));
  await (await scope.fetch(url)).text();
  const covers = posted.filter((p) => p.type === 'cover').map((p) => p.on);
  assert.deepEqual(covers, [true, true, false]);
  assert.equal(posted.filter((p) => p.type === 'ad-start').length, 1);
});

test('cover is lifted when an ad-free backup turns up later in the break', async () => {
  let backupOk = false;
  const { scope, posted } = makeScope([
    ['https://gql.twitch.tv/gql', tokenReply],
    ['https://usher.ttvnw.net/', (url) => ({ body: url.includes('tok-') ? masterFor('bk') : masterFor('o') })],
    ['https://weaver.hls.ttvnw.net/o-720', { body: ADS }],
    ['https://weaver.hls.ttvnw.net/bk-720', () => ({ body: backupOk ? CLEAN('bk') : ADS })]
  ]);
  const hook = workerMain(INIT, H, scope);
  await (await scope.fetch(USHER)).text();
  const url = 'https://weaver.hls.ttvnw.net/o-720.m3u8';
  assert.equal(await (await scope.fetch(url)).text(), ADS);
  backupOk = true;
  hook.channels.get('somechannel').failAt.clear(); // skip the 10 s retry pause
  assert.match(await (await scope.fetch(url)).text(), /bk\.ts/);
  assert.deepEqual(posted.filter((p) => p.type === 'cover').map((p) => p.on), [true, false]);
});

test('with primary "embed", the embed version plays from the start when it has the same qualities', async () => {
  const { scope } = makeScope([
    ['https://gql.twitch.tv/gql', tokenReply],
    ['https://usher.ttvnw.net/', (url) => ({ body: url.includes('tok-embed') ? masterFor('embed') : masterFor('orig') })],
    ['https://weaver.hls.ttvnw.net/embed-720', { body: CLEAN('embed') }]
  ]);
  workerMain({ ...INIT, primary: 'embed' }, H, scope);
  const master = await (await scope.fetch(USHER)).text();
  assert.match(master, /embed-1080/);
  assert.equal(master.includes('orig-'), false);
  const out = await (await scope.fetch('https://weaver.hls.ttvnw.net/embed-720.m3u8')).text();
  assert.equal(out, CLEAN('embed'));
});

test('with primary "embed", Twitch\'s own version is kept when embed lacks a quality (no lost 1440p)', async () => {
  const orig = '#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=9000000,RESOLUTION=2560x1440,CODECS="hev1.1.6.L150.90,mp4a.40.2",' +
    'VIDEO="chunked",FRAME-RATE=60.000\nhttps://weaver.hls.ttvnw.net/orig-1440.m3u8\n';
  const embed = '#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=6000000,RESOLUTION=1920x1080,CODECS="avc1.64002A,mp4a.40.2",' +
    'VIDEO="chunked",FRAME-RATE=60.000\nhttps://weaver.hls.ttvnw.net/embed-1080.m3u8\n';
  const { scope } = makeScope([
    ['https://gql.twitch.tv/gql', tokenReply],
    ['https://usher.ttvnw.net/', (url) => ({ body: url.includes('tok-embed') ? embed : orig })]
  ]);
  workerMain({ ...INIT, primary: 'embed' }, H, scope);
  const master = await (await scope.fetch(USHER)).text();
  assert.equal(master, orig);
});

test('with primary "embed", viewers Twitch shows no ads to keep their own version', async () => {
  const { scope, calls } = makeScope([
    ['https://gql.twitch.tv/gql', tokenReply],
    ['https://usher.ttvnw.net/', { body: masterFor('orig') }]
  ]);
  workerMain({ ...INIT, primary: 'embed' }, H, scope);
  const noAds = 'https://usher.ttvnw.net/api/v2/channel/hls/somechannel.m3u8?token=' +
    encodeURIComponent('{"show_ads":false}') + '&sig=x';
  const master = await (await scope.fetch(noAds)).text();
  assert.equal(master, masterFor('orig'));
  assert.equal(calls.some((c) => c.url.includes('gql.twitch.tv')), false);
});

test('during an ad on 1440p HEVC, an H.264-only backup is not used (ad covered instead)', async () => {
  const hevcMaster = '#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=9000000,RESOLUTION=2560x1440,CODECS="hev1.1.6.L150.90,mp4a.40.2",' +
    'VIDEO="chunked",FRAME-RATE=60.000\nhttps://weaver.hls.ttvnw.net/orig-1440.m3u8\n';
  const h264Backup = '#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=6000000,RESOLUTION=1920x1080,CODECS="avc1.64002A,mp4a.40.2",' +
    'VIDEO="chunked",FRAME-RATE=60.000\nhttps://weaver.hls.ttvnw.net/bk-1080.m3u8\n';
  const { scope, calls } = makeScope([
    ['https://gql.twitch.tv/gql', tokenReply],
    ['https://usher.ttvnw.net/', (url) => ({ body: url.includes('tok-') ? h264Backup : hevcMaster })],
    ['https://weaver.hls.ttvnw.net/orig-1440', { body: ADS }],
    ['https://weaver.hls.ttvnw.net/bk-1080', { body: CLEAN('wrongcodec') }]
  ]);
  workerMain(INIT, H, scope);
  await (await scope.fetch(USHER)).text();
  const out = await (await scope.fetch('https://weaver.hls.ttvnw.net/orig-1440.m3u8')).text();
  assert.equal(out.includes('wrongcodec'), false);
  assert.equal(calls.some((c) => c.url.includes('bk-1080')), false);
  assert.equal(out, ADS);
});

test('switching quality during an ad never reuses a search made for another quality', async () => {
  const twoFormats = '#EXTM3U\n' +
    '#EXT-X-STREAM-INF:BANDWIDTH=9000000,RESOLUTION=2560x1440,CODECS="hev1.1.6.L150.90,mp4a.40.2",VIDEO="chunked",FRAME-RATE=60.000\n' +
    'https://weaver.hls.ttvnw.net/o-1440.m3u8\n' +
    '#EXT-X-STREAM-INF:BANDWIDTH=3000000,RESOLUTION=1280x720,CODECS="avc1.4D401F,mp4a.40.2",VIDEO="720p60",FRAME-RATE=60.000\n' +
    'https://weaver.hls.ttvnw.net/o-720.m3u8\n';
  const backupMaster = '#EXTM3U\n' +
    '#EXT-X-STREAM-INF:BANDWIDTH=3000000,RESOLUTION=1280x720,CODECS="avc1.4D401F,mp4a.40.2",VIDEO="720p60",FRAME-RATE=60.000\n' +
    'https://weaver.hls.ttvnw.net/b-720.m3u8\n';
  const { scope } = makeScope([
    ['https://gql.twitch.tv/gql', tokenReply],
    ['https://usher.ttvnw.net/', (url) => ({ body: url.includes('tok-') ? backupMaster : twoFormats })],
    ['https://weaver.hls.ttvnw.net/o-', { body: ADS }],
    ['https://weaver.hls.ttvnw.net/b-720', { body: CLEAN('avc720') }]
  ]);
  workerMain(INIT, H, scope);
  await (await scope.fetch(USHER)).text();
  const [p720, p1440] = [scope.fetch('https://weaver.hls.ttvnw.net/o-720.m3u8'), scope.fetch('https://weaver.hls.ttvnw.net/o-1440.m3u8')];
  const out720 = await (await p720).text();
  const out1440 = await (await p1440).text();
  assert.match(out720, /avc720\.ts/);
  assert.equal(out1440.includes('avc720'), false); // the HEVC rendition never gets the H.264 playlist
});

test('ad detection matches the app: ad tag OR any segment not titled "live"', () => {
  const marker = '#EXTM3U\n#EXT-X-DATERANGE:ID="stitched-ad-1",CLASS="twitch-stitched-ad"\n#EXTINF:2.000,live\nhttps://e/1.ts\n';
  assert.equal(H.hasAd(marker), true);
  assert.equal(H.hasAd('#EXTM3U\n#EXTINF:2.000,Amazon|123\nhttps://e/1.ts\n'), true);
  assert.equal(H.hasAd('#EXTM3U\n#EXTINF:2.000,live\r\nhttps://e/1.ts\r\n'), false);
  assert.equal(H.hasAd('#EXTM3U\n#EXTINF:2.000,\nhttps://e/1.ts\n'), false);
});

test('the word "stitched" outside an ad tag does not count as an ad', () => {
  assert.equal(H.hasAd('#EXTM3U\n#EXT-X-TWITCH-INFO:NOTE="stitched"\n#EXTINF:2.000,live\nseg.ts\n'), false);
});

test('hook installs only once per worker', () => {
  const { scope } = makeScope([]);
  assert.ok(workerMain(INIT, H, scope));
  assert.equal(workerMain(INIT, H, scope), null);
});

test('an ad playlist from a video server the filter never saw in a master list is still covered', async () => {
  let body = CLEAN('known-before');
  const { scope, posted } = makeScope([
    ['https://video-weaver.example.hls.ttvnw.net/unknown', () => ({ body })]
  ]);
  workerMain(INIT, H, scope);
  const url = 'https://video-weaver.example.hls.ttvnw.net/unknown/index.m3u8';
  assert.equal(await (await scope.fetch(url)).text(), CLEAN('known-before'));
  body = ADS;
  assert.equal(await (await scope.fetch(url)).text(), ADS);
  body = ONLY_ADS;
  assert.equal(await (await scope.fetch(url)).text(), ONLY_ADS);
  body = CLEAN('after');
  await (await scope.fetch(url)).text();
  assert.deepEqual(posted.filter((p) => p.type === 'cover').map((p) => p.on), [true, true, false]);
  assert.equal(posted.filter((p) => p.type === 'ad-start').length, 1);
});

test('playlists from other hosts are never touched', async () => {
  const { scope } = makeScope([['https://elsewhere.example/', { body: ADS }]]);
  workerMain(INIT, H, scope);
  assert.equal(await (await scope.fetch('https://elsewhere.example/x.m3u8')).text(), ADS);
});

const MAF_LINE = '#EXT-X-DATERANGE:ID="maf-ad-77",CLASS="twitch-maf-ad",START-DATE="2026-12-03T15:10:40.906Z"';
const CLEAN_WITH_MAF = `#EXTM3U\n#EXT-X-MEDIA-SEQUENCE:5\n${MAF_LINE}\n#EXTINF:2.000,live\nhttps://edge.example/m.ts\n`;

test('client-side ad cue is removed from a live playlist, video untouched, counted once', async () => {
  const { scope, calls, posted } = makeScope([
    ['https://usher.ttvnw.net/', { body: masterFor('o') }],
    ['https://weaver.hls.ttvnw.net/o-720', { body: CLEAN_WITH_MAF }]
  ]);
  workerMain(INIT, H, scope);
  await (await scope.fetch(USHER)).text();
  const out1 = await (await scope.fetch('https://weaver.hls.ttvnw.net/o-720.m3u8')).text();
  const out2 = await (await scope.fetch('https://weaver.hls.ttvnw.net/o-720.m3u8')).text();
  assert.equal(out1, CLEAN_WITH_MAF.replace(MAF_LINE + '\n', ''));
  assert.equal(out2, out1);
  assert.equal(calls.some((c) => c.url.includes('gql.twitch.tv')), false); // no backup stream needed
  assert.equal(posted.filter((m) => m.type === 'ad-start').length, 1);
});

test('client-side ad cue is removed from playlists the filter did not list too', async () => {
  const { scope } = makeScope([['https://video-weaver.x.hls.ttvnw.net/', { body: CLEAN_WITH_MAF }]]);
  workerMain(INIT, H, scope);
  const out = await (await scope.fetch('https://video-weaver.x.hls.ttvnw.net/v1/playlist/a.m3u8')).text();
  assert.equal(out.includes('twitch-maf-ad'), false);
});

test('requests to the ad servers fail like a blocked request; off switch lets them through', async () => {
  const { scope, calls } = makeScope([['https://edge.ads.twitch.tv/', { body: '<VAST/>' }]]);
  workerMain(INIT, H, scope);
  await assert.rejects(scope.fetch('https://edge.ads.twitch.tv/ads?bp=midroll'), TypeError);
  assert.equal(calls.length, 0);
  const off = makeScope([['https://edge.ads.twitch.tv/', { body: '<VAST/>' }]]);
  workerMain({ ...INIT, ads: false }, H, off.scope);
  assert.equal(await (await off.scope.fetch('https://edge.ads.twitch.tv/ads')).text(), '<VAST/>');
});

// --- ad-free version found fast (parallel search, popout first, timeouts, bridge) ---

const delay = (ms) => new Promise((r) => setTimeout(r, ms));

test('backup search asks every player type at once, popout first', async () => {
  const asked = [];
  const { scope } = makeScope([
    ['https://gql.twitch.tv/gql', (url, opts) => { asked.push(JSON.parse(opts.body).variables.playerType); return tokenReply(url, opts); }],
    ['https://usher.ttvnw.net/', (url) => {
      const m = url.match(/tok-([a-z-]+)/);
      return { body: masterFor(m ? m[1] : 'orig') };
    }],
    ['https://weaver.hls.ttvnw.net/orig-720', { body: ADS }],
    ['https://weaver.hls.ttvnw.net/', (url) => ({ body: CLEAN(url.split('/').pop().replace('.m3u8', '')) })]
  ]);
  workerMain(INIT, H, scope);
  await (await scope.fetch(USHER)).text();
  const out = await (await scope.fetch('https://weaver.hls.ttvnw.net/orig-720.m3u8')).text();
  assert.match(out, /popout-720\.ts/);
  assert.equal(asked[0], 'popout');
  assert.ok(asked.length >= 4, 'all types started together: ' + asked.join(','));
});

test('a backup type that hangs does not hold up the others', async () => {
  const { scope } = makeScope([
    ['https://gql.twitch.tv/gql', async (url, opts) => {
      const type = JSON.parse(opts.body).variables.playerType;
      if (type === 'popout') await delay(6000); // answers far too late
      return tokenReply(url, opts);
    }],
    ['https://usher.ttvnw.net/', (url) => {
      const m = url.match(/tok-([a-z-]+)/);
      return { body: masterFor(m ? m[1] : 'orig') };
    }],
    ['https://weaver.hls.ttvnw.net/orig-720', { body: ADS }],
    ['https://weaver.hls.ttvnw.net/', (url) => ({ body: CLEAN(url.split('/').pop().replace('.m3u8', '')) })]
  ]);
  workerMain(INIT, H, scope);
  await (await scope.fetch(USHER)).text();
  const t0 = Date.now();
  const out = await (await scope.fetch('https://weaver.hls.ttvnw.net/orig-720.m3u8')).text();
  assert.equal(H.hasAd(out), false);
  assert.ok(Date.now() - t0 < 2000, 'took ' + (Date.now() - t0) + ' ms');
});

test('while the search is still running the ad segments are held back, not played', async () => {
  let slow = true;
  const { scope, posted } = makeScope([
    ['https://gql.twitch.tv/gql', async (url, opts) => { if (slow) await delay(2500); return tokenReply(url, opts); }],
    ['https://usher.ttvnw.net/', (url) => ({ body: url.includes('tok-') ? masterFor('bk') : masterFor('o') })],
    ['https://weaver.hls.ttvnw.net/o-720', { body: ADS }],
    ['https://weaver.hls.ttvnw.net/bk-720', { body: CLEAN('bk') }]
  ]);
  workerMain(INIT, H, scope);
  await (await scope.fetch(USHER)).text();
  const url = 'https://weaver.hls.ttvnw.net/o-720.m3u8';
  const first = await (await scope.fetch(url)).text();
  assert.equal(H.hasAd(first), false);       // no ad segment reaches the player
  assert.match(first, /live9\.ts/);          // the live part is kept
  await delay(1500);
  slow = false;
  const second = await (await scope.fetch(url)).text();
  assert.match(second, /bk\.ts/);
  assert.equal(posted.some((p) => p.type === 'cover' && p.on), false);
});

test('a break with only ad segments waits for the search instead of serving an empty playlist', async () => {
  const { scope } = makeScope([
    ['https://gql.twitch.tv/gql', async (url, opts) => { await delay(2200); return tokenReply(url, opts); }],
    ['https://usher.ttvnw.net/', (url) => ({ body: url.includes('tok-') ? masterFor('bk') : masterFor('o') })],
    ['https://weaver.hls.ttvnw.net/o-720', { body: ONLY_ADS }],
    ['https://weaver.hls.ttvnw.net/bk-720', { body: CLEAN('late') }]
  ]);
  workerMain(INIT, H, scope);
  await (await scope.fetch(USHER)).text();
  const out = await (await scope.fetch('https://weaver.hls.ttvnw.net/o-720.m3u8')).text();
  assert.match(out, /late\.ts/);
});

test('after every backup failed, a new search starts within a few seconds', async () => {
  const hookScope = makeScope([
    ['https://gql.twitch.tv/gql', tokenReply],
    ['https://usher.ttvnw.net/', { body: masterFor('x') }],
    ['https://weaver.hls.ttvnw.net/x-720', { body: ADS }]
  ]);
  const hook = workerMain(INIT, H, hookScope.scope);
  await (await hookScope.scope.fetch(USHER)).text();
  await (await hookScope.scope.fetch('https://weaver.hls.ttvnw.net/x-720.m3u8')).text();
  const failed = [...hook.channels.get('somechannel').failAt.values()][0];
  assert.ok(failed.at > 0 && failed.n === 1);
  assert.ok(hook.retryAfterFailMs <= 4000, 'retry pause ' + hook.retryAfterFailMs);
});

test('a break with no ad-free version anywhere: each new search waits longer, and the next break starts fresh', async () => {
  let body = ADS;
  const { scope, calls } = makeScope([
    ['https://gql.twitch.tv/gql', tokenReply],
    ['https://usher.ttvnw.net/', { body: masterFor('x') }],
    ['https://weaver.hls.ttvnw.net/x-720', () => ({ body })]
  ]);
  const hook = workerMain(INIT, H, scope);
  await (await scope.fetch(USHER)).text();
  const url = 'https://weaver.hls.ttvnw.net/x-720.m3u8';
  const gql = () => calls.filter((c) => c.url.includes('gql.twitch.tv')).length;
  await (await scope.fetch(url)).text();
  const first = gql();
  const fail = hook.channels.get('somechannel').failAt;
  const key = [...fail.keys()][0];
  fail.get(key).at -= 3500;                 // first pause (3 s) over: one more search
  await (await scope.fetch(url)).text();
  assert.equal(fail.get(key).n, 2);
  const second = gql();
  assert.ok(second > first);
  fail.get(key).at -= 3500;                 // second pause is 6 s: not over yet, no new search
  await (await scope.fetch(url)).text();
  assert.equal(gql(), second);
  body = CLEAN('end');                      // break over
  await (await scope.fetch(url)).text();
  assert.equal(fail.size, 0);
});

test('playlists of an older master list are still filtered after Twitch sends a new one', async () => {
  let n = 0;
  const { scope } = makeScope([
    ['https://gql.twitch.tv/gql', tokenReply],
    ['https://usher.ttvnw.net/', (url) => ({ body: url.includes('tok-') ? masterFor('bk') : masterFor('m' + (n++)) })],
    ['https://weaver.hls.ttvnw.net/m0-720', { body: ADS }],
    ['https://weaver.hls.ttvnw.net/bk-720', { body: CLEAN('bk') }]
  ]);
  workerMain(INIT, H, scope);
  await (await scope.fetch(USHER)).text();
  await (await scope.fetch(USHER)).text(); // new master: m1-*
  const out = await (await scope.fetch('https://weaver.hls.ttvnw.net/m0-720.m3u8?player=x')).text();
  assert.match(out, /bk\.ts/);
});

test('if Twitch never answers, the search gives up after a few seconds and the video goes on', async () => {
  const { scope } = makeScope([
    ['https://gql.twitch.tv/gql', async (url, opts) => { await delay(6000); return tokenReply(url, opts); }],
    ['https://usher.ttvnw.net/', { body: masterFor('o') }],
    ['https://weaver.hls.ttvnw.net/o-720', { body: ONLY_ADS }]
  ]);
  workerMain(INIT, H, scope);
  await (await scope.fetch(USHER)).text();
  const t0 = Date.now();
  const out = await (await scope.fetch('https://weaver.hls.ttvnw.net/o-720.m3u8')).text();
  const took = Date.now() - t0;
  assert.equal(out, ONLY_ADS);
  assert.ok(took >= 3500 && took < 4800, 'took ' + took + ' ms');
});

// --- 1440p HEVC (only the version already playing has that format) ---
const HEVC_MASTER = (id) => '#EXTM3U\n' +
  '#EXT-X-STREAM-INF:BANDWIDTH=9000000,RESOLUTION=2560x1440,CODECS="hev1.1.6.L150.90,mp4a.40.2",VIDEO="chunked",FRAME-RATE=60.000\n' +
  `https://weaver.hls.ttvnw.net/${id}-1440.m3u8\n` +
  '#EXT-X-STREAM-INF:BANDWIDTH=6000000,RESOLUTION=1920x1080,CODECS="avc1.64002A,mp4a.40.2",VIDEO="1080p60",FRAME-RATE=60.000\n' +
  `https://weaver.hls.ttvnw.net/${id}-1080.m3u8\n`;
const AVC_MASTER = (id) => '#EXTM3U\n' +
  '#EXT-X-STREAM-INF:BANDWIDTH=6000000,RESOLUTION=1920x1080,CODECS="avc1.64002A,mp4a.40.2",VIDEO="1080p60",FRAME-RATE=60.000\n' +
  `https://weaver.hls.ttvnw.net/${id}-1080.m3u8\n`;

test('1440p HEVC on the embed version: a new embed request is tried too (the other types lack that format)', async () => {
  let embedAsked = 0;
  const { scope } = makeScope([
    ['https://gql.twitch.tv/gql', tokenReply],
    ['https://usher.ttvnw.net/', (url) => {
      if (url.includes('tok-embed')) return { body: HEVC_MASTER('embed' + (++embedAsked)) };
      if (url.includes('tok-')) return { body: AVC_MASTER('other') };
      return { body: HEVC_MASTER('site') };
    }],
    ['https://weaver.hls.ttvnw.net/embed1-1440', { body: ADS }],
    ['https://weaver.hls.ttvnw.net/embed2-1440', { body: CLEAN('fresh-embed') }],
    ['https://weaver.hls.ttvnw.net/other-1080', { body: CLEAN('avc') }]
  ]);
  workerMain({ ...INIT, primary: 'embed' }, H, scope);
  await (await scope.fetch(USHER)).text();
  const out = await (await scope.fetch('https://weaver.hls.ttvnw.net/embed1-1440.m3u8')).text();
  assert.match(out, /fresh-embed\.ts/);
  assert.equal(out.includes('avc.ts'), false); // never the H.264 playlist for the HEVC rendition
});

test('a clean playlist of another quality does not end the break of the one with the ad', async () => {
  const { scope, posted } = makeScope([
    ['https://gql.twitch.tv/gql', tokenReply],
    ['https://usher.ttvnw.net/', { body: masterFor('x') }],
    ['https://weaver.hls.ttvnw.net/x-720', { body: ADS }],
    ['https://weaver.hls.ttvnw.net/x-1080', { body: CLEAN('other') }]
  ]);
  const hook = workerMain(INIT, H, scope);
  await (await scope.fetch(USHER)).text();
  await (await scope.fetch('https://weaver.hls.ttvnw.net/x-720.m3u8')).text();
  await (await scope.fetch('https://weaver.hls.ttvnw.net/x-1080.m3u8')).text();
  assert.equal(posted.filter((p) => p.type === 'ad-end').length, 0);
  assert.equal(hook.channels.get('somechannel').failAt.size, 1); // the retry pause is kept
});

test('1440p HEVC with no ad-free HEVC anywhere: the page is asked to drop to 1080p60 and the ad is held back', async () => {
  const { scope, posted } = makeScope([
    ['https://gql.twitch.tv/gql', tokenReply],
    ['https://usher.ttvnw.net/', (url) => ({ body: url.includes('tok-') ? AVC_MASTER('bk') : HEVC_MASTER('o') })],
    ['https://weaver.hls.ttvnw.net/o-1440', { body: ADS }],
    ['https://weaver.hls.ttvnw.net/o-1080', { body: ADS }],
    ['https://weaver.hls.ttvnw.net/bk-1080', { body: CLEAN('bk1080') }]
  ]);
  workerMain(INIT, H, scope);
  await (await scope.fetch(USHER)).text();
  const out = await (await scope.fetch('https://weaver.hls.ttvnw.net/o-1440.m3u8')).text();
  assert.equal(H.hasAd(out), false);               // ad held back, not played
  const ask = posted.find((p) => p.type === 'quality');
  assert.ok(ask, 'quality request sent');
  assert.equal(ask.group, '1080p60');
  assert.equal(ask.height, 1080);
  assert.equal(posted.some((p) => p.type === 'cover' && p.on), false);
  // the player switches: its 1080p playlist gets the ad-free backup
  const after = await (await scope.fetch('https://weaver.hls.ttvnw.net/o-1080.m3u8')).text();
  assert.match(after, /bk1080\.ts/);
});

test('the H.264 quality to switch to may have another height than the ad-free versions have (936p vs 1080p)', async () => {
  const OWN = '#EXTM3U\n' +
    '#EXT-X-STREAM-INF:BANDWIDTH=9000000,RESOLUTION=2560x1440,CODECS="hev1.1.6.L150.90,mp4a.40.2",VIDEO="chunked",FRAME-RATE=60.000\n' +
    'https://weaver.hls.ttvnw.net/o-1440.m3u8\n' +
    '#EXT-X-STREAM-INF:BANDWIDTH=5000000,RESOLUTION=1664x936,CODECS="avc1.64002A,mp4a.40.2",VIDEO="936p60",FRAME-RATE=60.000\n' +
    'https://weaver.hls.ttvnw.net/o-936.m3u8\n';
  const { scope, posted } = makeScope([
    ['https://gql.twitch.tv/gql', tokenReply],
    ['https://usher.ttvnw.net/', (url) => ({ body: url.includes('tok-') ? AVC_MASTER('bk') : OWN })],
    ['https://weaver.hls.ttvnw.net/o-1440', { body: ADS }],
    ['https://weaver.hls.ttvnw.net/o-936', { body: ADS }],
    ['https://weaver.hls.ttvnw.net/bk-1080', { body: CLEAN('bk1080') }]
  ]);
  workerMain(INIT, H, scope);
  await (await scope.fetch(USHER)).text();
  const out = await (await scope.fetch('https://weaver.hls.ttvnw.net/o-1440.m3u8')).text();
  assert.equal(H.hasAd(out), false);
  const ask = posted.find((p) => p.type === 'quality');
  assert.ok(ask, 'quality request sent');
  assert.equal(ask.group, '936p60');
  const after = await (await scope.fetch('https://weaver.hls.ttvnw.net/o-936.m3u8')).text();
  assert.match(after, /bk1080\.ts/);
});

test('current Twitch master lists without VIDEO=: 1440p HEVC ad still switches the player to 1080p60', async () => {
  // Real shape seen on 2026-12-08: the quality name is only in STABLE-VARIANT-ID / IVS-NAME.
  const row = (h, w, codecs, name, id) => `#EXT-X-STREAM-INF:BANDWIDTH=5000000,RESOLUTION=${w}x${h},CODECS="${codecs}",FRAME-RATE=60.000,` +
    `STABLE-VARIANT-ID="${name}",IVS-NAME="${name}",IVS-VARIANT-SOURCE="transcode"\nhttps://weaver.hls.ttvnw.net/${id}.m3u8\n`;
  const OWN = '#EXTM3U\n' + row(1440, 2560, 'hev1.1.6.L150.90,mp4a.40.2', '1440p60', 'o-1440') + row(1080, 1920, 'avc1.4D401F,mp4a.40.2', '1080p60', 'o-1080');
  const BK = '#EXTM3U\n' + row(1080, 1920, 'avc1.4D401F,mp4a.40.2', '1080p60', 'bk-1080');
  const { scope, posted } = makeScope([
    ['https://gql.twitch.tv/gql', tokenReply],
    ['https://usher.ttvnw.net/', (url) => ({ body: url.includes('tok-') ? BK : OWN })],
    ['https://weaver.hls.ttvnw.net/o-', { body: ADS }],
    ['https://weaver.hls.ttvnw.net/bk-1080', { body: CLEAN('bk1080') }]
  ]);
  workerMain(INIT, H, scope);
  await (await scope.fetch(USHER)).text();
  const out = await (await scope.fetch('https://weaver.hls.ttvnw.net/o-1440.m3u8')).text();
  assert.equal(H.hasAd(out), false, 'the ad is held back while the player switches');
  const ask = posted.find((p) => p.type === 'quality');
  assert.ok(ask, 'quality request sent');
  assert.deepEqual([ask.group, ask.height], ['1080p60', 1080]);
  assert.match(await (await scope.fetch('https://weaver.hls.ttvnw.net/o-1080.m3u8')).text(), /bk1080\.ts/);
});

test('only HEVC in the player and none ad-free: no quality request, a note says why, the ad plays', async () => {
  const OWN = '#EXTM3U\n' +
    '#EXT-X-STREAM-INF:BANDWIDTH=9000000,RESOLUTION=2560x1440,CODECS="hev1.1.6.L150.90,mp4a.40.2",VIDEO="chunked",FRAME-RATE=60.000\n' +
    'https://weaver.hls.ttvnw.net/o-1440.m3u8\n';
  const { scope, posted } = makeScope([
    ['https://gql.twitch.tv/gql', tokenReply],
    ['https://usher.ttvnw.net/', (url) => ({ body: url.includes('tok-') ? AVC_MASTER('bk') : OWN })],
    ['https://weaver.hls.ttvnw.net/o-1440', { body: ADS }]
  ]);
  const notes = [];
  scope.console = { info: (m) => notes.push(m) };
  workerMain(INIT, H, scope);
  await (await scope.fetch(USHER)).text();
  assert.ok(notes.some((n) => /qualities: 1440p60 hevc/.test(n)), notes.join('\n'));
  await (await scope.fetch('https://weaver.hls.ttvnw.net/o-1440.m3u8')).text();
  assert.equal(posted.some((p) => p.type === 'quality'), false);
  assert.ok(notes.some((n) => /cannot switch quality either/.test(n)), notes.join('\n'));
});

// In another site's frame the BroadcastChannel never reaches the page: the page hands the worker a port.
function addPortSupport(scope) {
  const listeners = [];
  scope.addEventListener = (type, fn) => { if (type === 'message') listeners.push(fn); };
  scope.dispatch = (data, ports) => {
    let stopped = false;
    const e = { data, ports: ports || [], stopImmediatePropagation() { stopped = true; } };
    for (const fn of listeners) { if (stopped) break; fn(e); }
    return stopped;
  };
  return scope;
}
class FakePort {
  constructor() { this.sent = []; }
  postMessage(m) { this.sent.push(m); }
}

test('the page\'s port is taken once, hidden from Twitch, and used instead of the BroadcastChannel', async () => {
  const { scope, posted } = makeScope([
    ['https://gql.twitch.tv/gql', tokenReply],
    ['https://usher.ttvnw.net/', { body: masterFor('x') }],
    ['https://weaver.hls.ttvnw.net/x-720', { body: ADS }]
  ]);
  addPortSupport(scope);
  workerMain(INIT, H, scope);
  const twitchSaw = [];
  scope.addEventListener('message', (e) => twitchSaw.push(e.data)); // Twitch's own listener comes later
  const port = new FakePort();
  assert.equal(scope.dispatch({ __tsbPort: 'other-tab' }, [new FakePort()]), false, 'another tab id is not ours');
  assert.equal(scope.dispatch('hello'), false);
  assert.equal(scope.dispatch({ __tsbPort: 'tab1' }, [port]), true);
  assert.equal(scope.dispatch({ __tsbPort: 'tab1' }, [new FakePort()]), true, 'a second port is swallowed, not taken');
  assert.deepEqual(twitchSaw, [{ __tsbPort: 'other-tab' }, 'hello']);
  await (await scope.fetch(USHER)).text();
  await (await scope.fetch('https://weaver.hls.ttvnw.net/x-720.m3u8')).text();
  assert.deepEqual(posted, [], 'nothing more on the BroadcastChannel');
  assert.deepEqual(port.sent.filter((m) => m.type !== 'note').map((m) => [m.type, m.tabId]), [['ad-start', 'tab1'], ['cover', 'tab1']]);
  assert.ok(port.sent.some((m) => m.type === 'note'), 'notes go through the port too');
});

test('settings sent through the port turn filtering off', async () => {
  const { scope } = makeScope([
    ['https://usher.ttvnw.net/', { body: masterFor('orig') }],
    ['https://weaver.hls.ttvnw.net/orig-720', { body: ADS }]
  ]);
  addPortSupport(scope);
  workerMain(INIT, H, scope);
  const port = new FakePort();
  scope.dispatch({ __tsbPort: 'tab1' }, [port]);
  port.onmessage({ data: { type: 'cfg', tabId: 'tab1', ads: false } });
  await (await scope.fetch(USHER)).text();
  const out = await (await scope.fetch('https://weaver.hls.ttvnw.net/orig-720.m3u8')).text();
  assert.equal(out, ADS);
});

// Since late November 2026 Twitch can put the ad in every web version during a break.
function appScope(cleanName) {
  const asked = [];
  const made = makeScope([
    ['https://gql.twitch.tv/gql', (url, opts) => {
      const v = JSON.parse(opts.body).variables;
      asked.push(v.playerType + '/' + (v.platform || 'web'));
      return tokenReply(url, opts);
    }],
    ['https://usher.ttvnw.net/', (url) => {
      const m = url.match(/tok-([a-z0-9-]+)/);
      return { body: masterFor(m ? m[1] : 'orig') };
    }],
    ['https://weaver.hls.ttvnw.net/', (url) => {
      const name = url.split('/').pop().replace('-720.m3u8', '').replace('-1080.m3u8', '');
      return { body: cleanName(name) ? CLEAN(name) : ADS };
    }]
  ]);
  return Object.assign(made, { asked });
}

test('every web version has the ad: the Android, iOS and PS4 versions are asked as a second try', async () => {
  const { scope, asked, notes } = appScope((name) => name === 'site-ps4');
  workerMain(INIT, H, scope);
  await (await scope.fetch(USHER)).text();
  const out = await (await scope.fetch('https://weaver.hls.ttvnw.net/orig-720.m3u8')).text();
  assert.match(out, /site-ps4\.ts/);
  assert.equal(H.hasAd(out), false);
  const web = asked.filter((a) => a.endsWith('/web'));
  assert.equal(web.length, 6, 'the six web versions first: ' + asked.join(','));
  assert.ok(asked.indexOf('site/ps4') > asked.lastIndexOf(web[web.length - 1]), 'apps only after the web ones: ' + asked.join(','));
  for (const a of ['site/android', 'site/ios', 'site/ps4']) assert.ok(asked.includes(a), a + ' asked: ' + asked.join(','));
  assert.ok(notes.some((n) => /ad replaced with the site-ps4 version/.test(n)), notes.join(' | '));
});

test('the app versions are not asked when a web version is clean', async () => {
  const { scope, asked } = appScope((name) => name === 'embed');
  workerMain(INIT, H, scope);
  await (await scope.fetch(USHER)).text();
  const out = await (await scope.fetch('https://weaver.hls.ttvnw.net/orig-720.m3u8')).text();
  assert.match(out, /embed\.ts/);
  assert.deepEqual(asked.filter((a) => !a.endsWith('/web')), []);
});

test('the version that worked is tried first next time, also an app one', async () => {
  const { scope, asked } = appScope((name) => name === 'site-android');
  const hook = workerMain(INIT, H, scope);
  await (await scope.fetch(USHER)).text();
  const url = 'https://weaver.hls.ttvnw.net/orig-720.m3u8';
  await (await scope.fetch(url)).text();
  assert.equal(hook.channels.get('somechannel').lastType, 'site-android');
  asked.length = 0;
  hook.channels.get('somechannel').pending.clear();
  const out = await (await scope.fetch(url)).text();
  assert.match(out, /site-android\.ts/);
  assert.deepEqual(asked, [], 'its list is still fresh: no new token needed');
});

test('when even the app versions have the ad, the page is told to cover the player', async () => {
  const { scope, posted, notes } = appScope(() => false);
  workerMain(INIT, H, scope);
  await (await scope.fetch(USHER)).text();
  const out = await (await scope.fetch('https://weaver.hls.ttvnw.net/orig-720.m3u8')).text();
  assert.equal(out, ADS);
  assert.ok(posted.some((p) => p.type === 'cover' && p.on));
  assert.ok(notes.some((n) => /site-ps4: has an ad too/.test(n)), 'the note names the app versions too');
});
