/*
 * Runs INSIDE Twitch's video worker (it is stringified and prepended to the worker code).
 * It wraps the worker's fetch so every media playlist is checked for ads before the player sees it.
 * Method taken from Twitch Soberano (Android):
 *   1. When a playlist has the "stitched" ad marker, ask Twitch for a new playback token with other
 *      player types (popout, embed, autoplay...), all at once, which often come without ads. If every one
 *      has the ad too, ask again as Twitch's PS4, Android and iOS apps.
 *   2. Serve that ad-free playlist (same quality when possible) instead of the original. While the search
 *      is still running, the ad segments are held back (the video waits a moment instead of showing the ad).
 *   3. If every backup also has ads, let Twitch's own playlist through and tell the page (which shows the ad,
 *      or covers and mutes the player until the break ends if the user chose that in the settings). (Cutting
 *      the ad segments for the whole break instead froze the video, and a reload during it showed the
 *      channel as offline.)
 * Everything stays local: requests only go to Twitch's own servers, anonymously (no login token).
 * Must stay self-contained: no references outside this function.
 */
(function (root) {
  'use strict';

  function tsbWorkerMain(init, H, scope) {
    var CLIENT_ID = 'kimne78kx3ncx6brgo4mv6wki5h1ko'; // Twitch's public web client id (not a secret)
    var GQL_URL = 'https://gql.twitch.tv/gql';
    // Player types asked for an ad-free version, best first. Popout (full quality) had no ads in every break
    // watched; embed/picture-by-picture/thunderdome sometimes do. All are asked at the same time, with a new
    // token each, also the type already playing: on some channels only embed/site carry the 1440p HEVC
    // rendition, and a new token of the same type usually comes without the ad.
    var BACKUP_TYPES = ['popout', 'embed', 'site', 'autoplay', 'picture-by-picture', 'thunderdome'];
    // Second try, only when every type above has the ad (Twitch does that in some breaks since late November
    // 2026): the same stream as Twitch's PS4, Android and iOS apps get it. Same qualities and video formats.
    var APP_TYPES = ['site-ps4', 'site-android', 'site-ios'];
    var APP_RE = /^(site)-(ps4|android|ios)$/;
    var PRIMARY_WAIT_MS = 3000;          // max extra wait at stream start to get the "embed" version
    var BACKUP_TTL_MS = 4 * 60 * 1000;   // reuse a backup master playlist for a few minutes
    var RETRY_AFTER_FAIL_MS = 3 * 1000;  // if every backup had ads, look again after this...
    var RETRY_MAX_MS = 30 * 1000;        // ...doubled after each failed search in the same break, up to this
    var FETCH_TIMEOUT_MS = 4000;         // one slow request to Twitch never blocks the search
    var PREFER_WAIT_MS = 600;            // a clean lower-ranked type waits this long for a better one
    var WAIT_FOR_BACKUP_MS = 1500;       // then the ad segments are held back while the search goes on
    var HOLD_MAX_MS = 3500;              // a playlist with nothing but ads waits this much more
    var MEDIA_MAX = 300;                 // playlists remembered (older master lists included)
    var AD_GONE_MS = 8000;               // a break also ends when no playlist had the ad for this long
    var SWITCH_WAIT_MS = 10000;          // after asking the page for another quality, hold the ad this long
    var VIDEO_HOST_RE = /(^|\.)(ttvnw\.net|live-video\.net)$/;
    var LOGIN_RE = /^[a-z0-9_]{1,25}$/;
    var QUERY = 'query PlaybackAccessToken_Template($login: String!, $playerType: String!, $platform: String!) {' +
      ' streamPlaybackAccessToken(channelName: $login, params: {platform: $platform, playerBackend: "mediaplayer",' +
      ' playerType: $playerType}) { value signature __typename } }';

    if (!scope || typeof scope.fetch !== 'function' || scope.__tsbWorkerHooked) return null;
    scope.__tsbWorkerHooked = true;

    var state = { ads: !init || init.ads !== false };
    // Like the app, play the "embed" version from the start (it gets far fewer ads). null = off.
    var primaryType = init && typeof init.primary === 'string' ? init.primary : null;
    var tabId = init && init.tabId;
    var realFetch = scope.fetch.bind(scope);
    var channels = new Map(); // login -> {usherUrl, inAd, covered, leaked, backups, lastType, failAt, pending, primary}
    var media = new Map();    // media playlist url (without query) -> {login, variant}
    var orphanAd = new Map(); // playlists not listed in any master we saw -> true while they carry an ad
    var seenClientAds = new Set(); // ids of client-side ad cues already counted

    // Link to the page: a BroadcastChannel at first, then a MessagePort the page hands over in its first
    // message, used alone from then on. (When the player sits in a frame of another site the browser keeps
    // that frame apart and the BroadcastChannel never reaches the page; a port always does.)
    var bc = null;
    var port = null;
    function onCfg(e) {
      var d = e && e.data;
      if (d && d.type === 'cfg' && d.tabId === tabId) state.ads = d.ads !== false;
    }
    try {
      if (init && init.channelName && typeof scope.BroadcastChannel === 'function') {
        bc = new scope.BroadcastChannel(init.channelName);
        bc.onmessage = onCfg;
      }
    } catch (e) { bc = null; }
    // Added before Twitch's code runs, so this listener comes first and Twitch never sees our message.
    if (typeof scope.addEventListener === 'function') {
      scope.addEventListener('message', function (e) {
        var d = e && e.data;
        if (!d || typeof d !== 'object' || d.__tsbPort !== tabId) return;
        e.stopImmediatePropagation();
        var p = e.ports && e.ports[0];
        if (port || !p || typeof p.postMessage !== 'function') return;
        port = p;
        port.onmessage = onCfg;
      });
    }
    function send(msg) {
      try {
        if (port) port.postMessage(msg);
        else if (bc) bc.postMessage(msg);
      } catch (e) { /* channel closed */ }
    }

    // Short notes (in English, shown in the popup's ad history too) in the tab's console (F12 > Console, filter "BlockBull")
    // so a missed ad can be explained. Only on changes: nothing is written while the stream plays normally.
    var lastNote = '';
    function note(msg) {
      if (msg === lastNote) return;
      lastNote = msg;
      try { scope.console.info('[BlockBull] ' + msg); } catch (e) { /* no console */ }
      post({ type: 'note', text: msg }); // also kept in the popup's ad history
    }
    function quality(v) { return v ? (v.height || '?') + 'p' + (v.fps ? Math.round(v.fps) : '') + ' ' + (v.family || v.video || '') : '?'; }

    function post(msg) {
      msg.tabId = tabId;
      send(msg);
    }

    function notify(type, login, on) {
      send({ type: type, tabId: tabId, login: login, on: on === true });
    }

    // The page covers and mutes the player while Twitch's own ad plays. Sent on every refresh of an ad
    // playlist (the page drops the cover by itself if these stop), and once when the ad is over.
    function setCover(holder, on, login) {
      if (on) { holder.covered = true; notify('cover', login, true); return; }
      if (holder.covered) { holder.covered = false; notify('cover', login, false); }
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

    // Client-side ads: the video stays live but a "twitch-maf-ad" line tells the player to fetch an ad.
    // Remove that line (counted once per ad) so the player never asks for it.
    function dropClientAds(text, login) {
      if (!H.hasClientAd(text)) return text;
      var ids = text.match(/^#EXT-X-DATERANGE:[^\r\n]*twitch-maf-ad[^\r\n]*/gm) || [];
      ids.forEach(function (line) {
        var m = line.match(/ID="([^"]*)"/);
        var id = m ? m[1] : line;
        if (seenClientAds.has(id)) return;
        if (seenClientAds.size > 200) seenClientAds.clear();
        seenClientAds.add(id);
        notify('ad-start', login);
        note((login || '?') + ': player ad notice removed');
      });
      return H.stripClientAdMarkers(text);
    }

    function wait(ms, value) { return new Promise(function (r) { setTimeout(function () { r(value); }, ms); }); }
    var PENDING = {}; // marker: the search has not finished yet

    // fetch that gives up after FETCH_TIMEOUT_MS (aborts the request when the browser supports it).
    function timedFetch(url, opts) {
      var ctl = typeof scope.AbortController === 'function' ? new scope.AbortController()
        : (typeof AbortController === 'function' ? new AbortController() : null);
      var o = Object.assign({}, opts || {});
      if (ctl) o.signal = ctl.signal;
      var timer;
      return Promise.race([
        realFetch(url, o),
        new Promise(function (_, reject) {
          timer = setTimeout(function () {
            if (ctl) { try { ctl.abort(); } catch (e) { /* already done */ } }
            reject(new Error('timeout'));
          }, FETCH_TIMEOUT_MS);
        })
      ]).finally(function () { clearTimeout(timer); });
    }

    // Body text with the same time limit as the request.
    function timedText(r) {
      var timer;
      return Promise.race([
        r.text(),
        new Promise(function (_, reject) { timer = setTimeout(function () { reject(new Error('timeout')); }, FETCH_TIMEOUT_MS); })
      ]).finally(function () { clearTimeout(timer); });
    }

    function mediaKey(url) { var i = url.indexOf('?'); return i === -1 ? url : url.slice(0, i); }

    function remember(url, value) {
      var k = mediaKey(url);
      media.delete(k); // re-insert so the newest are kept when trimming
      media.set(k, value);
      while (media.size > MEDIA_MAX) media.delete(media.keys().next().value);
    }

    // "site-ps4" -> player type "site" as the PS4 app; any other name is a player type of the website.
    function tokenParams(name) {
      var m = APP_RE.exec(name);
      return m ? { playerType: m[1], platform: m[2] } : { playerType: name, platform: 'web' };
    }

    async function getToken(login, name) {
      var p = tokenParams(name);
      var r = await timedFetch(GQL_URL, {
        method: 'POST',
        credentials: 'omit',
        headers: { 'Client-ID': CLIENT_ID, 'Content-Type': 'text/plain;charset=UTF-8' },
        body: JSON.stringify({
          operationName: 'PlaybackAccessToken_Template',
          query: QUERY,
          variables: { login: login, playerType: p.playerType, platform: p.platform }
        })
      });
      if (!r.ok) return null;
      var j = JSON.parse(await timedText(r));
      var t = j && j.data && j.data.streamPlaybackAccessToken;
      if (!t || typeof t.value !== 'string' || typeof t.signature !== 'string') return null;
      return t;
    }

    function failKey(variant) { return (variant && (variant.family || variant.url)) || '?'; }

    // One search at a time per quality; refreshes of the same playlist share it. A search started for
    // one quality is never handed to another (it could be a different video format).
    function backupPlaylist(login, ch, variant) {
      var key = failKey(variant);
      var f = ch.failAt.get(key);
      if (f && Date.now() - f.at < Math.min(RETRY_AFTER_FAIL_MS * Math.pow(2, f.n - 1), RETRY_MAX_MS)) return Promise.resolve(null);
      var id = variant ? variant.url : '';
      var p = ch.pending.get(id);
      if (!p) {
        p = searchBackup(login, ch, variant).finally(function () { ch.pending.delete(id); });
        ch.pending.set(id, p);
      }
      return p;
    }

    // One player type: its master list (kept a few minutes) -> playlist of the same quality -> clean or not.
    // Resolves with the absolute playlist text when it has no ad, otherwise null.
    async function tryType(login, ch, variant, type, why) {
      function no(reason) { why.push(type + ': ' + reason); return null; }
      try {
        var now = Date.now();
        var b = ch.backups.get(type);
        if (!b || now - b.at >= BACKUP_TTL_MS) {
          ch.backups.delete(type);
          var tok = await getToken(login, type);
          if (!tok) return no('no access token from Twitch');
          var mu = new URL(ch.usherUrl);
          mu.searchParams.set('token', tok.value);
          mu.searchParams.set('sig', tok.signature);
          var mr = await timedFetch(mu.href, { credentials: 'omit' });
          if (!mr.ok) return no('master list HTTP ' + mr.status);
          var vars = H.parseMaster(await timedText(mr), mu.href);
          if (!vars.length) return no('empty master list');
          b = { variants: vars, at: now };
          ch.backups.set(type, b);
        }
        var pick = H.pickVariant(b.variants, variant);
        if (!pick) return no('has no ' + quality(variant)); // keep the list for other qualities
        if (!isVideoHost(pick.url)) { ch.backups.delete(type); return no('unknown server'); }
        var pr = await timedFetch(pick.url, { credentials: 'omit' });
        if (!pr.ok) { ch.backups.delete(type); return no('playlist HTTP ' + pr.status); }
        var text = await timedText(pr);
        if (H.hasAd(text)) { ch.backups.delete(type); return no('has an ad too'); } // a new token may come without ads
        return H.absolutize(text, pick.url);
      } catch (e) {
        ch.backups.delete(type);
        return no(e && e.message === 'timeout' ? 'took too long' : 'failed');
      }
    }

    // Waits for the types in rank order: the best clean one wins; a clean lower-ranked one is taken if the
    // better ones are still busy PREFER_WAIT_MS later. Resolves {type, text} or null when all failed.
    function bestInOrder(types, tasks) {
      if (!tasks.length) return Promise.resolve(null);
      return new Promise(function (resolve) {
        var results = tasks.map(function () { return undefined; });
        var timer = null, finished = false;
        function settle(force) {
          if (finished) return;
          for (var i = 0; i < results.length; i++) {
            if (results[i] === undefined) { if (force) continue; return; }
            if (results[i]) { finished = true; clearTimeout(timer); resolve({ type: types[i], text: results[i] }); return; }
          }
          if (results.every(function (r) { return r !== undefined; })) { finished = true; clearTimeout(timer); resolve(null); }
        }
        tasks.forEach(function (p, i) {
          p.then(function (v) { results[i] = v || null; }, function () { results[i] = null; }).then(function () {
            if (results[i] && !timer) timer = setTimeout(function () { settle(true); }, PREFER_WAIT_MS);
            settle(false);
          });
        });
      });
    }

    async function searchBackup(login, ch, variant) {
      var key = failKey(variant);
      var found = null;
      var why = [];
      // The type that worked last time, if its list is still fresh, is checked alone first (one request).
      var last = ch.lastType && ch.backups.get(ch.lastType);
      if (last && Date.now() - last.at < BACKUP_TTL_MS) {
        var t = await tryType(login, ch, variant, ch.lastType, why);
        if (t) found = { type: ch.lastType, text: t };
      }
      function round(list) {
        var types = list.filter(function (x) { return !(last && x === ch.lastType); });
        return bestInOrder(types, types.map(function (x) { return tryType(login, ch, variant, x, why); }));
      }
      if (!found) found = await round(BACKUP_TYPES);
      // The app versions only when Twitch answered and the website ones had the ad (not when it is unreachable).
      if (!found && why.some(function (w) { return / has an ad too$/.test(w); })) found = await round(APP_TYPES);
      if (found) {
        ch.lastType = found.type;
        ch.failAt.delete(key);
        return found.text;
      }
      ch.lastWhy = why.join('; ') || 'no version to ask';
      var prevFail = ch.failAt.get(key);
      ch.failAt.set(key, { at: Date.now(), n: prevFail ? prevFail.n + 1 : 1 }); // wait longer each time
      return null;
    }

    // The best rendition of the player's own list in a format some ad-free version has, other than the one
    // playing (e.g. 1080p60 H.264 when no version without ads carries 1440p HEVC). The backup's closest
    // height of that format is used for it later. null if none.
    function reachableQuality(ch, variant) {
      var have = {};
      ch.backups.forEach(function (b) {
        b.variants.forEach(function (v) { if (v.family && v.family !== 'audio') have[v.family] = true; });
      });
      var best = null;
      (ch.variants || []).forEach(function (v) {
        if (!v.video || !v.family || v.family === 'audio' || (variant && v.family === variant.family)) return;
        if (!have[v.family]) return;
        if (!best || v.height > best.height || (v.height === best.height && v.fps > best.fps)) best = v;
      });
      return best;
    }

    // false when Twitch already decided this viewer gets no ads (Turbo, subscriber...): keep its version.
    function tokenShowsAds(usherUrl) {
      try {
        var v = JSON.parse(new URL(usherUrl).searchParams.get('token') || '{}');
        return v.show_ads !== false && v.hide_ads !== true;
      } catch (e) { return true; }
    }

    // Same quality list? Every original rendition needs one with the same height and video format.
    function sameRenditions(orig, alt) {
      return orig.every(function (o) {
        return alt.some(function (a) { return a.height === o.height && a.family === o.family; });
      });
    }

    async function primaryMaster(login, usherUrl, origVariants) {
      var tok = await getToken(login, primaryType);
      if (!tok) return { reason: 'no access token from Twitch' };
      var mu = new URL(usherUrl);
      mu.searchParams.set('token', tok.value);
      mu.searchParams.set('sig', tok.signature);
      var r = await timedFetch(mu.href, { credentials: 'omit' });
      if (!r.ok) return { reason: 'master list HTTP ' + r.status };
      var text = await timedText(r);
      var vars = H.parseMaster(text, mu.href);
      if (!vars.length || !vars.every(function (v) { return isVideoHost(v.url); })) return { reason: 'empty or from an unknown server' };
      if (!sameRenditions(origVariants, vars)) { // e.g. no 1440p there: keep Twitch's own
        return { reason: 'other qualities (Twitch: ' + origVariants.map(quality).join(', ') + ')' };
      }
      return { text: text, variants: vars };
    }

    async function onMaster(input, opts, url, login) {
      var res = await realFetch(input, opts);
      if (!res.ok) return res;
      var text = await res.clone().text();
      var variants = H.parseMaster(text, url);
      var usedPrimary = null;
      var whyNot = !state.ads ? 'filter off' : !primaryType ? 'option off' : !variants.length ? 'empty master list'
        : !tokenShowsAds(url) ? 'Twitch shows no ads to this account' : '';
      if (!whyNot) {
        try {
          var alt = await Promise.race([primaryMaster(login, url, variants), wait(PRIMARY_WAIT_MS, { reason: 'took too long' })]);
          if (alt && alt.text) { text = alt.text; variants = alt.variants; usedPrimary = primaryType; } else whyNot = alt.reason;
        } catch (e) { whyNot = 'failed'; }
      }
      note(login + ': watching the ' + (usedPrimary || 'site') + ' version' + (whyNot ? ' (' + primaryType + ' not used: ' + whyNot + ')' : '') +
        '; qualities: ' + variants.map(quality).join(', '));
      // Older lists stay known: the player may keep asking for them after a new master list.
      variants.forEach(function (v) { remember(v.url, { login: login, variant: v }); });
      var prev = channels.get(login);
      channels.set(login, {
        usherUrl: url, primary: usedPrimary, variants: variants,
        pending: prev ? prev.pending : new Map(),  // a search already running is shared, not started twice
        backups: prev ? prev.backups : new Map(),  // per player type, each kept BACKUP_TTL_MS
        inAd: prev ? prev.inAd : false,            // a master refetch mid-break is still the same break
        covered: prev ? prev.covered : false,
        leaked: prev ? prev.leaked : false,
        lastType: prev ? prev.lastType : null,
        failAt: prev ? prev.failAt : new Map()
      });
      return usedPrimary ? rebuild(res, text) : res;
    }

    async function onMedia(input, opts, ctx, key) {
      var res = await realFetch(input, opts);
      if (!state.ads || !res.ok) return res;
      var text = await res.clone().text();
      var ch = channels.get(ctx.login);
      if (!ch || !H.hasAd(text)) {
        var live = dropClientAds(text, ctx.login);
        // Over when the playlist that had the ad is clean again (another quality the player also loads
        // may have none), or when no playlist had it for a while.
        if (ch && ch.inAd && (key === ch.adKey || Date.now() - ch.adAt > AD_GONE_MS)) {
          ch.inAd = false; ch.leaked = false; ch.askedAt = 0; ch.failAt.clear();
          notify('ad-end', ctx.login);
          note(ctx.login + ': ad break over');
        }
        if (ch && !ch.inAd) setCover(ch, false, ctx.login);
        return live === text ? res : rebuild(res, live); // no ad: Twitch's own response untouched
      }
      ch.adKey = key;
      ch.adAt = Date.now();
      if (!ch.inAd) {
        ch.inAd = true;
        notify('ad-start', ctx.login);
        note(ctx.login + ': ad break on the ' + (ch.primary || 'site') + ' version, ' + quality(ctx.variant));
      }
      var search = backupPlaylist(ctx.login, ch, ctx.variant);
      var clean = await Promise.race([search, wait(WAIT_FOR_BACKUP_MS, PENDING)]);
      if (clean === PENDING && !ch.leaked) {
        // Still searching: hand over the live part only, so the player waits a moment instead of
        // starting the ad. With nothing but ads in the list, wait a bit longer for the search.
        var cut = H.stripAds(text);
        if (cut.kept > 0) { note(ctx.login + ': ad held back while looking for a clean version'); return rebuild(res, dropClientAds(cut.text, ctx.login)); }
        clean = await Promise.race([search, wait(HOLD_MAX_MS, PENDING)]);
      }
      if (typeof clean !== 'string') {
        // No ad-free version in this format, but there is one in another quality of the player's list:
        // ask the page to switch the player to it for the break, and hold the ad back meanwhile.
        var down = !ch.leaked && clean !== PENDING && reachableQuality(ch, ctx.variant);
        if (down) {
          if (!ch.askedAt) {
            ch.askedAt = Date.now();
            post({ type: 'quality', login: ctx.login, group: down.video, height: down.height, fps: down.fps || 0 });
            note(ctx.login + ': no ad-free version in ' + quality(ctx.variant) + '; asking the player for ' +
              quality(down) + ' during the ad');
          }
          if (Date.now() - ch.askedAt < SWITCH_WAIT_MS) {
            var held = H.stripAds(text);
            if (held.kept > 0) return rebuild(res, dropClientAds(held.text, ctx.login));
          }
        }
        // No ad-free version: keep the video flowing with Twitch's own playlist; the page shows the ad
        // (or hides it if the user chose that).
        if (!ch.leaked && clean !== PENDING && !down) {
          note(ctx.login + ': cannot switch quality either: none of the player qualities (' +
            (ch.variants || []).map(quality).join(', ') + ') has an ad-free version');
        }
        ch.leaked = true;
        note(ctx.login + ': ad shown, no ad-free version: ' + (clean === PENDING ? 'still searching' : (ch.lastWhy || 'waiting to search again')));
        setCover(ch, true, ctx.login);
        return passThrough(res, text, ctx.login);
      }
      note(ctx.login + ': ad replaced with the ' + ch.lastType + ' version');
      setCover(ch, false, ctx.login);
      return rebuild(res, dropClientAds(clean, ctx.login));
    }

    function passThrough(res, text, login) {
      var out = dropClientAds(text, login);
      return out === text ? res : rebuild(res, out);
    }

    // Safety net: a playlist from Twitch's video servers that we never saw in a master list (for
    // example the player reused an older list) still gets its ads covered.
    var orphanCover = { covered: false };
    async function onOrphan(input, opts, url) {
      var res = await realFetch(input, opts);
      if (!state.ads || !res.ok) return res;
      var text = await res.clone().text();
      if (!H.hasAd(text)) {
        orphanAd.delete(url);
        if (!orphanAd.size) setCover(orphanCover, false, null);
        return passThrough(res, text, null);
      }
      if (!orphanAd.has(url)) {
        if (orphanAd.size > 50) orphanAd.clear();
        orphanAd.set(url, true);
        notify('ad-start', null);
        note('ad shown in a playlist that was in no master list: ' + url.slice(0, 80));
      }
      setCover(orphanCover, true, null);
      return passThrough(res, text, null);
    }

    scope.fetch = function (input, opts) {
      var url = typeof input === 'string' ? input : (input && input.url) || String(input);
      // Fail ad-server requests the way a network block does (the player then skips the ad).
      if (state.ads && H.isAdServerUrl(url)) return Promise.reject(new TypeError('Failed to fetch'));
      if (url.indexOf('.m3u8') === -1) return realFetch(input, opts);
      var login = usherLogin(url);
      if (login) return onMaster(input, opts, url, login).catch(function () { return realFetch(input, opts); });
      var ctx = media.get(mediaKey(url));
      if (ctx) return onMedia(input, opts, ctx, mediaKey(url)).catch(function () { return realFetch(input, opts); });
      if (isVideoHost(url)) return onOrphan(input, opts, url).catch(function () { return realFetch(input, opts); });
      return realFetch(input, opts);
    };

    return { state: state, channels: channels, media: media, retryAfterFailMs: RETRY_AFTER_FAIL_MS };
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = tsbWorkerMain;
  else root.__tsbWorkerMain = tsbWorkerMain;
})(typeof globalThis !== 'undefined' ? globalThis : this);
