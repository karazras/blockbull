/*
 * Runs INSIDE Twitch's video worker (it is stringified and prepended to the worker code).
 * It wraps the worker's fetch so every media playlist is checked for ads before the player sees it.
 * Method taken from Twitch Soberano (Android):
 *   1. When a playlist has the "stitched" ad marker, ask Twitch for a new playback token with another
 *      player type (embed, popout, autoplay, picture-by-picture), which often comes without ads.
 *   2. Serve that ad-free playlist (same quality when possible) instead of the original.
 *   3. If every backup also has ads, remove the ad segments (the player waits instead of showing the ad).
 * Everything stays local: requests only go to Twitch's own servers, anonymously (no login token).
 * Must stay self-contained: no references outside this function.
 */
(function (root) {
  'use strict';

  function tsbWorkerMain(init, H, scope) {
    var CLIENT_ID = 'kimne78kx3ncx6brgo4mv6wki5h1ko'; // Twitch's public web client id (not a secret)
    var GQL_URL = 'https://gql.twitch.tv/gql';
    var BACKUP_TYPES = ['embed', 'popout', 'autoplay', 'picture-by-picture'];
    var BACKUP_TTL_MS = 4 * 60 * 1000;   // reuse a backup master playlist for a few minutes
    var RETRY_AFTER_FAIL_MS = 10 * 1000; // if every backup had ads, only strip for a while
    var WAIT_FOR_BACKUP_MS = 2000;       // never hold the player longer than this per playlist refresh
    var VIDEO_HOST_RE = /(^|\.)(ttvnw\.net|live-video\.net)$/;
    var LOGIN_RE = /^[a-z0-9_]{1,25}$/;
    var QUERY = 'query PlaybackAccessToken_Template($login: String!, $playerType: String!) {' +
      ' streamPlaybackAccessToken(channelName: $login, params: {platform: "web", playerBackend: "mediaplayer",' +
      ' playerType: $playerType}) { value signature __typename } }';

    if (!scope || typeof scope.fetch !== 'function' || scope.__tsbWorkerHooked) return null;
    scope.__tsbWorkerHooked = true;

    var state = { ads: !init || init.ads !== false };
    var tabId = init && init.tabId;
    var realFetch = scope.fetch.bind(scope);
    var channels = new Map(); // login -> {usherUrl, inAd, backup, lastType, failAt}
    var media = new Map();    // media playlist url -> {login, variant}

    var bc = null;
    try {
      if (init && init.channelName && typeof scope.BroadcastChannel === 'function') {
        bc = new scope.BroadcastChannel(init.channelName);
        bc.onmessage = function (e) {
          var d = e && e.data;
          if (d && d.type === 'cfg' && d.tabId === tabId) state.ads = d.ads !== false;
        };
      }
    } catch (e) { bc = null; }

    function notify(type, login) {
      if (!bc) return;
      try { bc.postMessage({ type: type, tabId: tabId, login: login }); } catch (e) { /* channel closed */ }
    }

    function usherLogin(url) {
      var u;
      try { u = new URL(url); } catch (e) { return null; }
      if (u.protocol !== 'https:' || u.hostname !== 'usher.ttvnw.net') return null;
      var m = u.pathname.match(/^\/api\/(?:v\d+\/)?channel\/hls\/([^/]+)\.m3u8$/);
      if (!m) return null;
      var login;
      try { login = decodeURIComponent(m[1]).toLowerCase(); } catch (e) { return null; }
      return LOGIN_RE.test(login) ? login : null;
    }

    function isVideoHost(url) {
      try {
        var u = new URL(url);
        return u.protocol === 'https:' && VIDEO_HOST_RE.test(u.hostname);
      } catch (e) { return false; }
    }

    // New response with changed text that still looks like the original (same url, status, headers).
    function rebuild(res, text) {
      var headers = new Headers();
      res.headers.forEach(function (v, k) {
        if (k !== 'content-length' && k !== 'content-encoding') headers.set(k, v);
      });
      var r = new Response(text, { status: res.status, statusText: res.statusText, headers: headers });
      try { Object.defineProperty(r, 'url', { value: res.url }); } catch (e) { /* keep default */ }
      return r;
    }

    function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

    async function getToken(login, playerType) {
      var r = await realFetch(GQL_URL, {
        method: 'POST',
        credentials: 'omit',
        headers: { 'Client-ID': CLIENT_ID, 'Content-Type': 'text/plain;charset=UTF-8' },
        body: JSON.stringify({
          operationName: 'PlaybackAccessToken_Template',
          query: QUERY,
          variables: { login: login, playerType: playerType }
        })
      });
      if (!r.ok) return null;
      var j = await r.json();
      var t = j && j.data && j.data.streamPlaybackAccessToken;
      if (!t || typeof t.value !== 'string' || typeof t.signature !== 'string') return null;
      return t;
    }

    function failKey(variant) { return (variant && (variant.family || variant.url)) || '?'; }

    // One search at a time per quality; refreshes of the same playlist share it. A search started for
    // one quality is never handed to another (it could be a different video format).
    function backupPlaylist(login, ch, variant) {
      var key = failKey(variant);
      var failedAt = ch.failAt.get(key) || 0;
      if (failedAt && Date.now() - failedAt < RETRY_AFTER_FAIL_MS) return Promise.resolve(null);
      var id = variant ? variant.url : '';
      var p = ch.pending.get(id);
      if (!p) {
        p = searchBackup(login, ch, variant).finally(function () { ch.pending.delete(id); });
        ch.pending.set(id, p);
      }
      return p;
    }

    async function searchBackup(login, ch, variant) {
      var now = Date.now();
      var key = failKey(variant);
      var order = ch.lastType
        ? [ch.lastType].concat(BACKUP_TYPES.filter(function (t) { return t !== ch.lastType; }))
        : BACKUP_TYPES;
      for (var i = 0; i < order.length; i++) {
        var type = order[i];
        try {
          var b = ch.backup && ch.backup.type === type && now - ch.backup.at < BACKUP_TTL_MS ? ch.backup : null;
          if (!b) {
            var tok = await getToken(login, type);
            if (!tok) continue;
            var mu = new URL(ch.usherUrl);
            mu.searchParams.set('token', tok.value);
            mu.searchParams.set('sig', tok.signature);
            var mr = await realFetch(mu.href, { credentials: 'omit' });
            if (!mr.ok) continue;
            var vars = H.parseMaster(await mr.text(), mu.href);
            if (!vars.length) continue;
            b = { type: type, variants: vars, at: now };
            ch.backup = b;
          }
          var pick = H.pickVariant(b.variants, variant);
          if (!pick) continue; // this backup has no rendition in the same format: keep it for other qualities
          if (!isVideoHost(pick.url)) { ch.backup = null; continue; }
          var pr = await realFetch(pick.url, { credentials: 'omit' });
          if (!pr.ok) { ch.backup = null; continue; }
          var text = await pr.text();
          if (!H.hasAd(text)) {
            ch.lastType = type;
            ch.failAt.delete(key);
            return H.absolutize(text, pick.url);
          }
          ch.backup = null;
        } catch (e) {
          ch.backup = null;
        }
      }
      ch.failAt.set(key, Date.now());
      return null;
    }

    async function onMaster(input, opts, url, login) {
      var res = await realFetch(input, opts);
      if (!res.ok) return res;
      var text = await res.clone().text();
      var variants = H.parseMaster(text, url);
      media.forEach(function (v, k) { if (v.login === login) media.delete(k); });
      variants.forEach(function (v) { media.set(v.url, { login: login, variant: v }); });
      var prev = channels.get(login);
      channels.set(login, {
        usherUrl: url, backup: null, pending: new Map(),
        inAd: prev ? prev.inAd : false,            // a master refetch mid-break is still the same break
        lastType: prev ? prev.lastType : null,
        failAt: prev ? prev.failAt : new Map()
      });
      return res; // master playlist is never changed
    }

    async function onMedia(input, opts, ctx) {
      var res = await realFetch(input, opts);
      if (!state.ads || !res.ok) return res;
      var text = await res.clone().text();
      var ch = channels.get(ctx.login);
      if (!ch || !H.hasAd(text)) {
        if (ch && ch.inAd) { ch.inAd = false; notify('ad-end', ctx.login); }
        return res; // no ad: hand back Twitch's own response untouched
      }
      if (!ch.inAd) { ch.inAd = true; notify('ad-start', ctx.login); }
      var clean = await Promise.race([backupPlaylist(ctx.login, ch, ctx.variant), wait(WAIT_FOR_BACKUP_MS)]);
      if (typeof clean !== 'string') {
        var stripped = H.stripAds(text);
        // if the whole window is ads, keep the original rather than risk freezing the player
        clean = stripped.kept > 0 ? stripped.text : text;
      }
      return rebuild(res, clean);
    }

    scope.fetch = function (input, opts) {
      var url = typeof input === 'string' ? input : (input && input.url) || String(input);
      if (url.indexOf('.m3u8') === -1) return realFetch(input, opts);
      var login = usherLogin(url);
      if (login) return onMaster(input, opts, url, login).catch(function () { return realFetch(input, opts); });
      var ctx = media.get(url);
      if (ctx) return onMedia(input, opts, ctx).catch(function () { return realFetch(input, opts); });
      return realFetch(input, opts);
    };

    return { state: state, channels: channels, media: media };
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = tsbWorkerMain;
  else root.__tsbWorkerMain = tsbWorkerMain;
})(typeof globalThis !== 'undefined' ? globalThis : this);
