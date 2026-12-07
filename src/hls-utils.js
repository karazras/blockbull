/*
 * Pure helpers to read and clean Twitch HLS playlists.
 * Loaded in the page (MAIN world) and also stringified into the video worker,
 * so this factory must stay self-contained (no outside references).
 * Same ad marker as Twitch Soberano (Android): "stitched" in #EXT-X-DATERANGE.
 * Also handles Twitch's client-side ads: a "twitch-maf-ad" #EXT-X-DATERANGE tells the player to fetch
 * and show an ad on its own while the live video keeps flowing.
 */
(function (root) {
  'use strict';

  function tsbHlsFactory() {
    var AD_MARK = 'stitched';
    var SEGMENT_TAGS = ['#EXTINF', '#EXT-X-PROGRAM-DATE-TIME', '#EXT-X-DISCONTINUITY', '#EXT-X-BYTERANGE', '#EXT-X-DATERANGE'];

    // Ad, same rule as the app: a "stitched" ad tag OR any segment whose title is not "live".
    var AD_RE = /^#EXT-X-DATERANGE:.*stitched/m;
    var NON_LIVE_RE = /^#EXTINF:[^,\r\n]*,[ \t]*(?!live[ \t]*\r?$)[^\s].*$/im;
    function hasAd(text) {
      return typeof text === 'string' && (AD_RE.test(text) || NON_LIVE_RE.test(text));
    }

    // Client-side ad cue. Removing the line means the player never asks for that ad.
    var CLIENT_AD_LINE_RE = /^#EXT-X-DATERANGE:[^\r\n]*CLASS="twitch-maf-ad"[^\r\n]*(\r?\n|$)/gm;
    function hasClientAd(text) {
      return typeof text === 'string' && text.indexOf('twitch-maf-ad') !== -1 && text.search(CLIENT_AD_LINE_RE) !== -1;
    }
    function stripClientAdMarkers(text) {
      return hasClientAd(text) ? text.replace(CLIENT_AD_LINE_RE, '') : text;
    }

    // Servers that hand the player its client-side ads.
    var AD_HOSTS = ['edge.ads.twitch.tv', 'vaes.amazon-adsystem.com'];
    function isAdServerUrl(url) {
      try {
        var u = new URL(String(url));
        return u.protocol === 'https:' && AD_HOSTS.indexOf(u.hostname.replace(/\.$/, '')) !== -1;
      } catch (e) { return false; }
    }

    function parseAttrs(s) {
      var out = {};
      var re = /([A-Z0-9-]+)=("[^"]*"|[^,]*)/g;
      var m;
      while ((m = re.exec(s)) !== null) out[m[1]] = m[2].replace(/^"|"$/g, '');
      return out;
    }

    // Video format family from an HLS CODECS list. Renditions of different families can't be swapped:
    // the player would get e.g. H.264 data where it expects HEVC, fail to decode it and then block that
    // quality as "not supported by your device" (this is what greyed out 1440p).
    function videoFamily(codecs) {
      var c = String(codecs || '').toLowerCase();
      if (/(^|,)\s*(hvc1|hev1)/.test(c)) return 'hevc';
      if (/(^|,)\s*av01/.test(c)) return 'av1';
      if (/(^|,)\s*(avc1|avc3)/.test(c)) return 'avc';
      if (/mp4a|opus|ac-3|ec-3/.test(c)) return 'audio';
      return '';
    }

    // Master playlist -> [{url, width, height, fps, bandwidth, video, codecs, family}]
    function parseMaster(text, baseUrl) {
      var lines = String(text || '').split(/\r?\n/);
      var out = [];
      for (var i = 0; i < lines.length; i++) {
        if (lines[i].indexOf('#EXT-X-STREAM-INF:') !== 0) continue;
        var a = parseAttrs(lines[i].slice(18));
        var uri = null;
        for (var j = i + 1; j < lines.length; j++) {
          var l = lines[j].trim();
          if (l && l.charAt(0) !== '#') { uri = l; break; }
        }
        if (!uri) continue;
        var res = (a.RESOLUTION || '').split('x');
        var url;
        try { url = new URL(uri, baseUrl).href; } catch (e) { continue; }
        // Quality name: VIDEO= in older lists, only STABLE-VARIANT-ID / IVS-NAME in current ones.
        var name = a.VIDEO || a['STABLE-VARIANT-ID'] || a['IVS-NAME'] || '';
        out.push({
          url: url,
          width: parseInt(res[0], 10) || 0,
          height: parseInt(res[1], 10) || 0,
          fps: parseFloat(a['FRAME-RATE']) || 0,
          bandwidth: parseInt(a.BANDWIDTH, 10) || 0,
          video: name,
          codecs: a.CODECS || '',
          family: name === 'audio_only' ? 'audio' : videoFamily(a.CODECS)
        });
      }
      return out;
    }

    // Closest variant to the one Twitch's player was playing, always with the same video format.
    // Returns null when the backup has no compatible rendition (then the caller strips ads instead).
    function pickVariant(variants, target) {
      if (!variants || !variants.length) return null;
      if (!target) return variants[0];
      if (target.video === 'audio_only') {
        for (var k = 0; k < variants.length; k++) if (variants[k].video === 'audio_only') return variants[k];
        return null;
      }
      var want = target.family || videoFamily(target.codecs);
      var best = null, bestScore = Infinity;
      for (var i = 0; i < variants.length; i++) {
        var v = variants[i];
        if (v.video === 'audio_only') continue;
        var fam = v.family || videoFamily(v.codecs);
        if (fam !== want) continue; // unknown format only matches unknown format
        var score = Math.abs(v.height - target.height) * 10 + Math.abs(v.fps - target.fps);
        if (score < bestScore) { best = v; bestScore = score; }
      }
      return best;
    }

    function isSegmentTag(line) {
      for (var i = 0; i < SEGMENT_TAGS.length; i++) if (line.indexOf(SEGMENT_TAGS[i]) === 0) return true;
      return false;
    }

    // Fallback when no ad-free backup exists: drop ad segments (EXTINF title other than "live").
    // Returns {text, removed}. The player waits on screen instead of showing the ad.
    function stripAds(text) {
      var lines = String(text || '').split(/\r?\n/);
      var head = [], body = [], pending = [];
      var seqIdx = -1, seq = 0, leading = 0, kept = 0, removed = 0;
      for (var i = 0; i < lines.length; i++) {
        var line = lines[i];
        if (line.indexOf('#EXT-X-TWITCH-PREFETCH:') === 0) continue;
        if (line.indexOf('#EXT-X-DATERANGE:') === 0 && line.indexOf(AD_MARK) !== -1) continue;
        if (line.trim() === '') continue;
        if (line.charAt(0) === '#') {
          if (isSegmentTag(line)) { pending.push(line); continue; }
          if (line.indexOf('#EXT-X-MEDIA-SEQUENCE:') === 0) { seqIdx = head.length; seq = parseInt(line.slice(22), 10) || 0; }
          (kept || removed ? body : head).push(line);
          continue;
        }
        // segment URI: decide using its EXTINF
        var inf = null;
        for (var p = 0; p < pending.length; p++) if (pending[p].indexOf('#EXTINF') === 0) inf = pending[p];
        var title = inf ? inf.slice(inf.indexOf(',') + 1).trim().toLowerCase() : 'live';
        var isAd = title !== '' && title !== 'live'; // same rule as hasAd()
        if (isAd) {
          removed++;
          if (!kept) leading++;
        } else {
          for (var q = 0; q < pending.length; q++) body.push(pending[q]);
          body.push(line);
          kept++;
        }
        pending = [];
      }
      if (seqIdx >= 0 && leading) head[seqIdx] = '#EXT-X-MEDIA-SEQUENCE:' + (seq + leading);
      return { text: head.concat(body).join('\n') + '\n', removed: removed, kept: kept };
    }

    // Make segment URIs absolute so a playlist from another server can be served in place of the original.
    function absolutize(text, baseUrl) {
      return String(text || '').split(/\r?\n/).map(function (line) {
        var l = line.trim();
        if (!l || l.charAt(0) === '#' || /^https?:\/\//i.test(l)) return line;
        try { return new URL(l, baseUrl).href; } catch (e) { return line; }
      }).join('\n');
    }

    return {
      hasAd: hasAd, hasClientAd: hasClientAd, stripClientAdMarkers: stripClientAdMarkers, isAdServerUrl: isAdServerUrl,
      parseMaster: parseMaster, pickVariant: pickVariant,
      stripAds: stripAds, absolutize: absolutize, videoFamily: videoFamily, AD_MARK: AD_MARK
    };
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = tsbHlsFactory;
  else root.__tsbHlsFactory = tsbHlsFactory;
})(typeof globalThis !== 'undefined' ? globalThis : this);
