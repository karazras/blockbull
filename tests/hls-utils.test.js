'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const H = require('../src/hls-utils.js')();

const MASTER = [
  '#EXTM3U',
  '#EXT-X-TWITCH-INFO:NODE="video-edge"',
  '#EXT-X-MEDIA:TYPE=VIDEO,GROUP-ID="chunked",NAME="1080p60 (source)",AUTOSELECT=YES,DEFAULT=YES',
  '#EXT-X-STREAM-INF:BANDWIDTH=6000000,RESOLUTION=1920x1080,CODECS="avc1.64002A,mp4a.40.2",VIDEO="chunked",FRAME-RATE=60.000',
  'https://video-weaver.example.hls.ttvnw.net/v1/playlist/AAA.m3u8',
  '#EXT-X-STREAM-INF:BANDWIDTH=3000000,RESOLUTION=1280x720,CODECS="avc1.4D401F,mp4a.40.2",VIDEO="720p60",FRAME-RATE=60.000',
  'https://video-weaver.example.hls.ttvnw.net/v1/playlist/BBB.m3u8',
  '#EXT-X-STREAM-INF:BANDWIDTH=1400000,RESOLUTION=852x480,CODECS="avc1.4D401F,mp4a.40.2",VIDEO="480p30",FRAME-RATE=30.000',
  'https://video-weaver.example.hls.ttvnw.net/v1/playlist/CCC.m3u8',
  '#EXT-X-STREAM-INF:BANDWIDTH=160000,CODECS="mp4a.40.2",VIDEO="audio_only"',
  'https://video-weaver.example.hls.ttvnw.net/v1/playlist/DDD.m3u8'
].join('\n');

const MEDIA_CLEAN = [
  '#EXTM3U',
  '#EXT-X-VERSION:3',
  '#EXT-X-TARGETDURATION:6',
  '#EXT-X-MEDIA-SEQUENCE:100',
  '#EXT-X-PROGRAM-DATE-TIME:2026-12-02T10:00:00.000Z',
  '#EXTINF:2.000,live',
  'https://edge.example/seg100.ts',
  '#EXT-X-PROGRAM-DATE-TIME:2026-12-02T10:00:02.000Z',
  '#EXTINF:2.000,live',
  'https://edge.example/seg101.ts',
  '#EXT-X-TWITCH-PREFETCH:https://edge.example/seg102.ts'
].join('\n');

const MEDIA_AD = [
  '#EXTM3U',
  '#EXT-X-VERSION:3',
  '#EXT-X-TARGETDURATION:6',
  '#EXT-X-MEDIA-SEQUENCE:200',
  '#EXT-X-DATERANGE:ID="stitched-ad-1",CLASS="twitch-stitched-ad",START-DATE="2026-12-02T10:00:00Z",DURATION=30',
  '#EXT-X-PROGRAM-DATE-TIME:2026-12-02T10:00:00.000Z',
  '#EXTINF:2.000,Amazon|123',
  'https://ads.example/ad1.ts',
  '#EXT-X-PROGRAM-DATE-TIME:2026-12-02T10:00:02.000Z',
  '#EXTINF:2.000,Amazon|123',
  'https://ads.example/ad2.ts',
  '#EXT-X-DISCONTINUITY',
  '#EXT-X-PROGRAM-DATE-TIME:2026-12-02T10:00:04.000Z',
  '#EXTINF:2.000,live',
  'https://edge.example/seg202.ts',
  '#EXT-X-TWITCH-PREFETCH:https://ads.example/ad3.ts'
].join('\n');

test('hasAd detects the stitched ad marker only', () => {
  assert.equal(H.hasAd(MEDIA_AD), true);
  assert.equal(H.hasAd(MEDIA_CLEAN), false);
  assert.equal(H.hasAd(null), false);
});

test('parseMaster reads every variant with resolution and fps', () => {
  const v = H.parseMaster(MASTER, 'https://usher.ttvnw.net/api/channel/hls/x.m3u8');
  assert.equal(v.length, 4);
  assert.deepEqual(
    v.map((x) => [x.height, x.fps, x.video]),
    [[1080, 60, 'chunked'], [720, 60, '720p60'], [480, 30, '480p30'], [0, 0, 'audio_only']]
  );
  assert.equal(v[1].url, 'https://video-weaver.example.hls.ttvnw.net/v1/playlist/BBB.m3u8');
});

test('parseMaster resolves relative URIs and ignores junk', () => {
  const v = H.parseMaster('#EXTM3U\n#EXT-X-STREAM-INF:RESOLUTION=640x360\nlow.m3u8\n', 'https://a.example/dir/m.m3u8');
  assert.equal(v[0].url, 'https://a.example/dir/low.m3u8');
  assert.deepEqual(H.parseMaster('', 'https://a.example/'), []);
});

test('pickVariant keeps the same quality when possible', () => {
  const v = H.parseMaster(MASTER, 'https://u.example/');
  assert.equal(H.pickVariant(v, { height: 720, fps: 60, family: 'avc' }).video, '720p60');
  assert.equal(H.pickVariant(v, { height: 900, fps: 60, family: 'avc' }).video, 'chunked');
  assert.equal(H.pickVariant(v, { height: 720, fps: 60, family: '' }), null); // unknown format: no swap
  assert.equal(H.pickVariant(v, { height: 0, fps: 0, video: 'audio_only' }).video, 'audio_only');
  assert.equal(H.pickVariant([], { height: 720 }), null);
});

test('videoFamily tells H.264, HEVC, AV1 and audio apart', () => {
  assert.equal(H.videoFamily('avc1.64002A,mp4a.40.2'), 'avc');
  assert.equal(H.videoFamily('hev1.1.6.L150.90,mp4a.40.2'), 'hevc');
  assert.equal(H.videoFamily('hvc1.2.4.L153.B0'), 'hevc');
  assert.equal(H.videoFamily('av01.0.08M.08,mp4a.40.2'), 'av1');
  assert.equal(H.videoFamily('mp4a.40.2'), 'audio');
  assert.equal(H.videoFamily(''), '');
});

test('pickVariant never swaps a 1440p HEVC rendition for an H.264 one', () => {
  const original = H.parseMaster([
    '#EXTM3U',
    '#EXT-X-STREAM-INF:BANDWIDTH=9000000,RESOLUTION=2560x1440,CODECS="hev1.1.6.L150.90,mp4a.40.2",VIDEO="chunked",FRAME-RATE=60.000',
    'https://a.ttvnw.net/1440.m3u8',
    '#EXT-X-STREAM-INF:BANDWIDTH=6000000,RESOLUTION=1920x1080,CODECS="avc1.64002A,mp4a.40.2",VIDEO="1080p60",FRAME-RATE=60.000',
    'https://a.ttvnw.net/1080.m3u8'
  ].join('\n'), 'https://u.example/');
  const backupH264Only = H.parseMaster([
    '#EXTM3U',
    '#EXT-X-STREAM-INF:BANDWIDTH=6000000,RESOLUTION=1920x1080,CODECS="avc1.64002A,mp4a.40.2",VIDEO="chunked",FRAME-RATE=60.000',
    'https://b.ttvnw.net/1080.m3u8'
  ].join('\n'), 'https://u.example/');
  assert.equal(original[0].family, 'hevc');
  assert.equal(H.pickVariant(backupH264Only, original[0]), null);
  assert.equal(H.pickVariant(backupH264Only, original[1]).url, 'https://b.ttvnw.net/1080.m3u8');
  assert.equal(H.pickVariant(original, original[0]).url, 'https://a.ttvnw.net/1440.m3u8');
});

test('stripAds removes ad segments, ad markers and prefetch, and fixes the sequence', () => {
  const r = H.stripAds(MEDIA_AD);
  assert.equal(r.removed, 2);
  assert.equal(r.text.includes('ads.example'), false);
  assert.equal(H.hasAd(r.text), false);
  assert.match(r.text, /#EXT-X-MEDIA-SEQUENCE:202/);
  assert.match(r.text, /seg202\.ts/);
  assert.match(r.text, /#EXT-X-TARGETDURATION:6/);
});

test('stripAds leaves a clean playlist untouched except prefetch', () => {
  const r = H.stripAds(MEDIA_CLEAN);
  assert.equal(r.removed, 0);
  assert.match(r.text, /#EXT-X-MEDIA-SEQUENCE:100/);
  assert.match(r.text, /seg100\.ts[\s\S]*seg101\.ts/);
});

const MAF = '#EXT-X-DATERANGE:ID="maf-ad-1796310700",CLASS="twitch-maf-ad",START-DATE="2026-12-03T15:10:40.906Z",X-TV-TWITCH-AD-ROLL-TYPE="MIDROLL"';

test('client-side ad marker (twitch-maf-ad) is removed and nothing else', () => {
  const live = '#EXTM3U\n#EXT-X-MEDIA-SEQUENCE:5\n#EXT-X-DATERANGE:ID="source-1",CLASS="twitch-stream-source",X-TV-TWITCH-STREAM-SOURCE="live"\n' +
    MAF + '\n#EXTINF:2.000,live\nhttps://edge.example/a.ts\n';
  const out = H.stripClientAdMarkers(live);
  assert.equal(out.includes('twitch-maf-ad'), false);
  assert.equal(out, live.replace(MAF + '\n', ''));
  const crlf = live.replace(/\n/g, '\r\n');
  assert.equal(H.stripClientAdMarkers(crlf), crlf.replace(MAF + '\r\n', ''));
  assert.equal(H.stripClientAdMarkers('#EXTM3U\n#EXTINF:2.000,live\na.ts\n'), '#EXTM3U\n#EXTINF:2.000,live\na.ts\n');
  assert.equal(H.hasClientAd(live), true);
  assert.equal(H.hasClientAd(out), false);
  assert.equal(H.hasAd(live), false); // the video itself is clean: no backup stream needed
});

test('ad server addresses are recognised exactly', () => {
  assert.equal(H.isAdServerUrl('https://edge.ads.twitch.tv/ads?bp=midroll'), true);
  assert.equal(H.isAdServerUrl('https://vaes.amazon-adsystem.com/x'), true);
  assert.equal(H.isAdServerUrl('https://edge.ads.twitch.tv.evil.example/x'), false);
  assert.equal(H.isAdServerUrl('https://gql.twitch.tv/gql'), false);
  assert.equal(H.isAdServerUrl('https://www.twitch.tv/?u=edge.ads.twitch.tv'), false);
  assert.equal(H.isAdServerUrl('not a url'), false);
  assert.equal(H.isAdServerUrl('https://edge.ads.twitch.tv./x'), true);
});

test('current Twitch master lists (no VIDEO=, quality name in STABLE-VARIANT-ID / IVS-NAME) keep the name', () => {
  const NEW = [
    '#EXTM3U',
    '#EXT-X-STREAM-INF:BANDWIDTH=8042999,RESOLUTION=1920x1080,CODECS="avc1.4D401F,mp4a.40.2",FRAME-RATE=60.000,STABLE-VARIANT-ID="1080p60",IVS-NAME="1080p60",IVS-VARIANT-SOURCE="transcode"',
    'https://a.playlist.ttvnw.net/v1/playlist/x1080.m3u8',
    '#EXT-X-STREAM-INF:BANDWIDTH=3322199,RESOLUTION=1280x720,CODECS="avc1.4D401F,mp4a.40.2",FRAME-RATE=60.000,IVS-NAME="720p60"',
    'https://a.playlist.ttvnw.net/v1/playlist/x720.m3u8',
    '#EXT-X-STREAM-INF:BANDWIDTH=160000,CODECS="mp4a.40.2",STABLE-VARIANT-ID="audio_only",IVS-NAME="audio_only"',
    'https://a.playlist.ttvnw.net/v1/playlist/xaudio.m3u8'
  ].join('\n');
  const v = H.parseMaster(NEW, 'https://usher.ttvnw.net/x.m3u8');
  assert.deepEqual(v.map((x) => [x.video, x.family]), [['1080p60', 'avc'], ['720p60', 'avc'], ['audio_only', 'audio']]);
  assert.equal(H.pickVariant(v, { video: 'audio_only' }).url, 'https://a.playlist.ttvnw.net/v1/playlist/xaudio.m3u8');
});
