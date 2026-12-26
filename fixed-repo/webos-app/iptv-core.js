(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.AshikaIptvCore = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : (typeof window !== "undefined" ? window : this), function () {
  "use strict";

  function attr(line, name) {
    var reDouble = new RegExp("(?:^|\\s)" + name + '="([^"]*)"', "i");
    var m = line.match(reDouble);
    if (m) return m[1].trim();
    var reSingle = new RegExp("(?:^|\\s)" + name + "='([^']*)'", "i");
    m = line.match(reSingle);
    if (m) return m[1].trim();
    var reBare = new RegExp("(?:^|\\s)" + name + '=([^\\s,"]+)', "i");
    m = line.match(reBare);
    return m ? m[1].trim() : "";
  }

  function escapeAttr(value) {
    return String(value || "").replace(/["\r\n]/g, " ").trim();
  }

  function findExtInfComma(line) {
    var inDouble = false;
    var inSingle = false;
    for (var i = 0; i < line.length; i++) {
      var ch = line.charAt(i);
      if (ch === '"' && !inSingle) {
        inDouble = !inDouble;
      } else if (ch === "'" && !inDouble) {
        inSingle = !inSingle;
      } else if (ch === "," && !inDouble && !inSingle) {
        return i;
      }
    }
    return -1;
  }

  function normalizePlaylistUrl(rawUrl) {
    var url = String(rawUrl || "").replace(/[\u200B-\u200D\uFEFF]/g, "").trim();
    url = url.replace(/^["'<]+|["'>]+$/g, "").trim();
    if (!url) return "";
    if (!/^https?:\/\//i.test(url)) {
      if (/^[a-z0-9.-]+\.[a-z]{2,}(\/|$)/i.test(url)) {
        url = "https://" + url;
      } else {
        return url;
      }
    }
    // GitHub blob page -> raw file
    var ghBlob = url.match(/^https?:\/\/github\.com\/([^\/]+)\/([^\/]+)\/blob\/(.+)$/i);
    if (ghBlob) {
      return "https://raw.githubusercontent.com/" + ghBlob[1] + "/" + ghBlob[2] + "/" + ghBlob[3];
    }
    // GitHub gist page -> raw
    var ghGist = url.match(/^https?:\/\/gist\.github\.com\/([^\/]+)\/([a-f0-9]+)\/?$/i);
    if (ghGist) {
      return "https://gist.githubusercontent.com/" + ghGist[1] + "/" + ghGist[2] + "/raw";
    }
    // Pastebin page -> raw
    var pb = url.match(/^https?:\/\/(?:www\.)?pastebin\.com\/([A-Za-z0-9]+)\/?$/i);
    if (pb && pb[1].toLowerCase() !== "raw") {
      return "https://pastebin.com/raw/" + pb[1];
    }
    // Google Drive file share -> direct download
    var gd = url.match(/^https?:\/\/drive\.google\.com\/file\/d\/([^\/?#]+)/i);
    if (gd) {
      return "https://drive.google.com/uc?export=download&id=" + gd[1];
    }
    // Dropbox share link -> force direct download
    if (/^https?:\/\/(?:www\.)?dropbox\.com\//i.test(url)) {
      if (/[?&]dl=0\b/i.test(url)) return url.replace(/([?&])dl=0\b/i, "$1dl=1");
      if (!/[?&]dl=1\b/i.test(url)) return url + (url.indexOf("?") >= 0 ? "&dl=1" : "?dl=1");
    }
    return url;
  }

  function isHlsMediaPlaylist(text) {
    var s = String(text || "");
    return /#EXT-X-TARGETDURATION|#EXT-X-STREAM-INF|#EXT-X-MEDIA-SEQUENCE/i.test(s);
  }

  function stripQuery(url) {
    var idx = String(url || "").indexOf("?");
    return idx >= 0 ? url.slice(0, idx) : String(url || "");
  }

  function compareSemver(a, b) {
    var pa = String(a || "0.0.0").split(".");
    var pb = String(b || "0.0.0").split(".");
    for (var i = 0; i < 3; i++) {
      var na = parseInt(pa[i], 10) || 0;
      var nb = parseInt(pb[i], 10) || 0;
      if (na > nb) return 1;
      if (na < nb) return -1;
    }
    return 0;
  }

  function channelNameFromUrl(url, index) {
    try {
      var clean = stripQuery(url).replace(/\/+$/, "");
      var parts = clean.split("/");
      var last = parts[parts.length - 1] || "";
      last = last.replace(/\.(m3u8?|ts|mp4)$/i, "").replace(/[_-]+/g, " ").trim();
      if (last && last.toLowerCase() !== "index" && last.toLowerCase() !== "master" && last.toLowerCase() !== "playlist") {
        return last;
      }
      if (parts.length >= 2 && parts[parts.length - 2]) {
        return parts[parts.length - 2].replace(/[_-]+/g, " ");
      }
    } catch (e) {}
    return "Channel " + (index + 1);
  }

  function parseM3U(text) {
    if (typeof text !== "string") {
      throw new TypeError("Playlist must be text");
    }
    if (isHlsMediaPlaylist(text)) {
      return [];
    }
    var lines = text.replace(/^\uFEFF/, "").split(/\r?\n/);
    var pending = null;
    var items = [];

    for (var i = 0; i < lines.length; i++) {
      var line = lines[i].trim();
      if (!line) continue;

      if (line.indexOf("#EXTINF:") === 0) {
        var comma = findExtInfComma(line);
        var title = comma >= 0 ? line.slice(comma + 1).trim() : "";
        pending = {
          name: title || attr(line, "tvg-name") || "Channel " + (items.length + 1),
          group: attr(line, "group-title") || "",
          logo: attr(line, "tvg-logo"),
          tvgId: attr(line, "tvg-id"),
          catchup: attr(line, "catchup"),
          catchupDays: parseInt(attr(line, "catchup-days") || "0", 10) || 0,
          catchupSource: attr(line, "catchup-source"),
          timeshift: parseInt(attr(line, "timeshift") || "0", 10) || 0
        };
        continue;
      }

      if (line.indexOf("#EXTGRP:") === 0) {
        if (pending && !pending.group) {
          pending.group = line.slice(8).trim();
        }
        continue;
      }

      if (line.charAt(0) === "#") continue;

      if (/^https?:\/\/\S+$/i.test(line)) {
        if (pending) {
          items.push({
            id: String(items.length + 1),
            name: pending.name,
            group: pending.group || "Other",
            logo: pending.logo,
            tvgId: pending.tvgId,
            catchup: pending.catchup,
            catchupDays: pending.catchupDays,
            catchupSource: pending.catchupSource,
            timeshift: pending.timeshift,
            url: line
          });
          pending = null;
        } else {
          items.push({
            id: String(items.length + 1),
            name: channelNameFromUrl(line, items.length),
            group: "Imported",
            logo: "",
            tvgId: "",
            url: line
          });
        }
      } else {
        pending = null;
      }
    }
    return items;
  }

  function buildM3U(items) {
    var list = Array.isArray(items) ? items : [];
    var lines = ["#EXTM3U"];
    for (var i = 0; i < list.length; i++) {
      var ch = list[i];
      if (!ch || !/^https?:\/\//i.test(String(ch.url || ""))) continue;
      var name = escapeAttr(ch.name || "Channel " + (i + 1));
      var group = escapeAttr(ch.group || "Other");
      var attrs = 'tvg-name="' + name + '" group-title="' + group + '"';
      if (ch.tvgId) attrs = 'tvg-id="' + escapeAttr(ch.tvgId) + '" ' + attrs;
      if (ch.logo) attrs += ' tvg-logo="' + escapeAttr(ch.logo) + '"';
      if (ch.catchup) attrs += ' catchup="' + escapeAttr(ch.catchup) + '"';
      if (ch.catchupDays) attrs += ' catchup-days="' + Math.max(0, Math.floor(Number(ch.catchupDays) || 0)) + '"';
      if (ch.catchupSource) attrs += ' catchup-source="' + escapeAttr(ch.catchupSource) + '"';
      if (ch.timeshift) attrs += ' timeshift="' + Math.floor(Number(ch.timeshift) || 0) + '"';
      lines.push("#EXTINF:-1 " + attrs + "," + name);
      lines.push(String(ch.url).trim());
    }
    return lines.join("\n") + "\n";
  }

  function parseXmltvTime(raw) {
    var m = String(raw || "").trim().match(/^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})(?:\s*([+-])(\d{2})(\d{2}))?/);
    if (!m) return 0;
    var utc = Date.UTC(
      parseInt(m[1], 10),
      parseInt(m[2], 10) - 1,
      parseInt(m[3], 10),
      parseInt(m[4], 10),
      parseInt(m[5], 10),
      parseInt(m[6], 10)
    );
    if (m[7]) {
      var sign = m[7] === "+" ? -1 : 1;
      var offMin = parseInt(m[8], 10) * 60 + parseInt(m[9], 10);
      utc += sign * offMin * 60000;
    }
    return utc;
  }

  function decodeXmlEntities(str) {
    return String(str || "")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&apos;/g, "'")
      .replace(/&amp;/g, "&");
  }

  function parseXmltv(xmlText) {
    var result = {};
    if (typeof xmlText !== "string" || !xmlText.trim()) return result;

    var progRe = /<programme\b([^>]*)>([\s\S]*?)<\/programme>/gi;
    var match;
    while ((match = progRe.exec(xmlText)) !== null) {
      var attrs = match[1];
      var body = match[2];
      var channelMatch = attrs.match(/\bchannel=["']([^"']+)["']/i);
      var startMatch = attrs.match(/\bstart=["']([^"']+)["']/i);
      var stopMatch = attrs.match(/\bstop=["']([^"']+)["']/i);
      if (!channelMatch || !startMatch || !stopMatch) continue;

      var chId = decodeXmlEntities(channelMatch[1]).trim();
      var start = parseXmltvTime(startMatch[1]);
      var stop = parseXmltvTime(stopMatch[1]);
      if (!chId || !start || !stop || stop <= start) continue;

      var titleMatch = body.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
      var descMatch = body.match(/<desc\b[^>]*>([\s\S]*?)<\/desc>/i);
      var title = titleMatch ? decodeXmlEntities(titleMatch[1].replace(/<[^>]+>/g, "")).trim() : "Program";
      var desc = descMatch ? decodeXmlEntities(descMatch[1].replace(/<[^>]+>/g, "")).trim() : "";

      if (!result[chId]) result[chId] = [];
      result[chId].push({ start: start, stop: stop, title: title, desc: desc });
    }

    var keys = Object.keys(result);
    for (var i = 0; i < keys.length; i++) {
      result[keys[i]].sort(function (a, b) { return a.start - b.start; });
    }
    return result;
  }

  function getNowNext(epgMap, tvgId, nowMs) {
    if (!epgMap || !tvgId || !epgMap[tvgId]) return { now: null, next: null };
    var now = typeof nowMs === "number" ? nowMs : Date.now();
    var items = epgMap[tvgId];
    var current = null;
    var next = null;
    for (var i = 0; i < items.length; i++) {
      var item = items[i];
      if (item.start <= now && item.stop > now) {
        current = item;
        next = items[i + 1] || null;
        break;
      }
      if (item.start > now) {
        next = item;
        break;
      }
    }
    return { now: current, next: next };
  }

  function buildCatchupUrl(channel, startMs, stopMs, nowMs) {
    if (!channel || !channel.url || !channel.catchup || !channel.catchupSource) return "";
    var start = Number(startMs);
    var stop = Number(stopMs);
    var now = typeof nowMs === "number" ? nowMs : Date.now();
    if (!isFinite(start) || !isFinite(stop) || stop <= start || stop > now || start >= now) return "";
    var maxDays = Math.max(0, Number(channel.catchupDays) || 0);
    if (maxDays && now - start > maxDays * 86400000) return "";
    var template = String(channel.catchupSource);
    if (!/\{(?:utc|lutc|duration|start|end)\}/i.test(template)) return "";
    var startSec = Math.floor(start / 1000);
    var stopSec = Math.floor(stop / 1000);
    var duration = Math.max(1, stopSec - startSec);
    var source = template.replace(/\{utc\}/gi, String(startSec))
      .replace(/\{lutc\}/gi, String(stopSec))
      .replace(/\{duration\}/gi, String(duration))
      .replace(/\{start\}/gi, new Date(start).toISOString())
      .replace(/\{end\}/gi, new Date(stop).toISOString());
    if (channel.catchup === "append") return String(channel.url) + source;
    if (channel.catchup === "default" || channel.catchup === "shift" || channel.catchup === "flussonic") {
      return source.indexOf("http://") === 0 || source.indexOf("https://") === 0 ? source : String(channel.url) + source;
    }
    return "";
  }

  function getEpgCoverage(channels, epgMap) {
    var list = Array.isArray(channels) ? channels : [];
    var map = epgMap && typeof epgMap === "object" ? epgMap : {};
    var matched = 0;
    var missing = 0;
    var withoutId = 0;
    var missingIds = {};
    for (var i = 0; i < list.length; i++) {
      var id = String(list[i] && list[i].tvgId || "").trim();
      if (!id) { withoutId++; continue; }
      if (Array.isArray(map[id]) && map[id].length) matched++;
      else { missing++; missingIds[id] = true; }
    }
    var total = list.length;
    return {
      total: total,
      matched: matched,
      missing: missing,
      withoutId: withoutId,
      percent: total ? Math.round(matched / total * 1000) / 10 : 0,
      missingIds: Object.keys(missingIds)
    };
  }

  function rankMirrors(mirrors, latencyMap, failureMap) {
    var list = Array.isArray(mirrors) ? mirrors.slice() : [];
    var latency = latencyMap || {};
    var failures = failureMap || {};
    list.sort(function (a, b) {
      var ah = latency[a.url] || {};
      var bh = latency[b.url] || {};
      var af = Math.max(0, Number(failures[a.url]) || 0) + (ah.ok === false ? 100 : 0);
      var bf = Math.max(0, Number(failures[b.url]) || 0) + (bh.ok === false ? 100 : 0);
      var ag = /backup|review/i.test(a.group || "") ? 1 : 0;
      var bg = /backup|review/i.test(b.group || "") ? 1 : 0;
      var as = af * 100000 + ag * 10000 + (ah.ok ? Math.max(0, Number(ah.ms) || 0) : 9999);
      var bs = bf * 100000 + bg * 10000 + (bh.ok ? Math.max(0, Number(bh.ms) || 0) : 9999);
      return as - bs;
    });
    return list;
  }

  function formatLocalWatermarkTime(parts, timezone, use24Hour) {
    if (!parts || !isFinite(Number(parts.hour)) || !isFinite(Number(parts.minute))) return "--:--";
    var h = Math.max(0, Math.min(23, Number(parts.hour)));
    var m = Math.max(0, Math.min(59, Number(parts.minute)));
    var text;
    if (use24Hour) text = (h < 10 ? "0" : "") + h + ":" + (m < 10 ? "0" : "") + m;
    else {
      var h12 = h % 12 || 12;
      text = h12 + ":" + (m < 10 ? "0" : "") + m + (h >= 12 ? " PM" : " AM");
    }
    return text + (timezone ? " " + String(timezone) : "");
  }

  function parseTimestampSec(raw) {
    var m = String(raw || "").trim().match(/^(?:(\d{1,2}):)?(\d{1,2}):(\d{2})[.,](\d{1,3})$/);
    if (!m) return 0;
    var h = parseInt(m[1] || "0", 10);
    var min = parseInt(m[2], 10);
    var s = parseInt(m[3], 10);
    var ms = parseInt((m[4] + "00").slice(0, 3), 10);
    return h * 3600 + min * 60 + s + ms / 1000;
  }

  function parseSubtitles(text) {
    if (typeof text !== "string" || !text.trim()) return [];
    var clean = text.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
    var blocks = clean.split(/\n{2,}/);
    var cues = [];
    for (var i = 0; i < blocks.length; i++) {
      var lines = blocks[i].split("\n").map(function (l) { return l.trim(); }).filter(Boolean);
      if (!lines.length) continue;
      if (lines[0].indexOf("WEBVTT") === 0 || lines[0].indexOf("NOTE") === 0) continue;
      var timeIdx = lines[0].indexOf("-->") >= 0 ? 0 : (lines.length > 1 && lines[1].indexOf("-->") >= 0 ? 1 : -1);
      if (timeIdx < 0) continue;
      var parts = lines[timeIdx].split("-->");
      if (parts.length < 2) continue;
      var start = parseTimestampSec(parts[0].trim());
      var endRaw = parts[1].trim().split(/\s+/)[0];
      var end = parseTimestampSec(endRaw);
      var cueText = lines.slice(timeIdx + 1).join("\n").replace(/<[^>]+>/g, "").trim();
      if (cueText && end > start) {
        cues.push({ start: start, end: end, text: cueText });
      }
    }
    return cues;
  }

  function findActiveCue(cues, timeSec) {
    if (!Array.isArray(cues) || !cues.length) return "";
    for (var i = 0; i < cues.length; i++) {
      if (timeSec >= cues[i].start && timeSec <= cues[i].end) return cues[i].text;
    }
    return "";
  }

  function hashPin(pin) {
    var s = "ashika.v15.salt:" + String(pin || "");
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h += (h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24);
    }
    return (h >>> 0).toString(16);
  }

  function resolveRelativeUrl(baseUrl, rel) {
    var target = String(rel || "").trim();
    if (!target) return "";
    if (/^https?:\/\//i.test(target)) return target;
    var base = String(baseUrl || "").trim();
    if (!base) return target;
    var m = base.match(/^(https?:\/\/[^\/?#]+)(\/[^?#]*)?/i);
    if (!m) return target;
    var origin = m[1];
    var basePath = m[2] || "/";
    if (target.charAt(0) === "/") return origin + target;
    var dir = basePath.slice(0, basePath.lastIndexOf("/") + 1);
    var suffixIdx = target.search(/[?#]/);
    var relPath = suffixIdx >= 0 ? target.slice(0, suffixIdx) : target;
    var suffix = suffixIdx >= 0 ? target.slice(suffixIdx) : "";
    var rawParts = (dir + relPath).split("/");
    var stack = [];
    for (var i = 0; i < rawParts.length; i++) {
      var seg = rawParts[i];
      if (!seg || seg === ".") continue;
      if (seg === "..") {
        if (stack.length > 0) stack.pop();
      } else {
        stack.push(seg);
      }
    }
    return origin + "/" + stack.join("/") + suffix;
  }

  function parseHlsVariants(text, baseUrl) {
    var lines = String(text || "").replace(/^\uFEFF/, "").split(/\r?\n/);
    var found = [];
    var seenLabel = {};
    for (var i = 0; i < lines.length; i++) {
      var line = lines[i].trim();
      if (line.indexOf("#EXT-X-STREAM-INF:") === 0) {
        var bwMatch = line.match(/BANDWIDTH=(\d+)/i);
        var resMatch = line.match(/RESOLUTION=(\d+)x(\d+)/i);
        var bw = bwMatch ? parseInt(bwMatch[1], 10) : 0;
        var width = resMatch ? parseInt(resMatch[1], 10) : 0;
        var height = resMatch ? parseInt(resMatch[2], 10) : 0;
        var nextUrl = "";
        for (var j = i + 1; j < lines.length; j++) {
          var cand = lines[j].trim();
          if (!cand) continue;
          if (cand.charAt(0) === "#") continue;
          nextUrl = resolveRelativeUrl(baseUrl, cand);
          i = j;
          break;
        }
        if (nextUrl && /^https?:\/\//i.test(nextUrl)) {
          var label = height > 0 ? (height + "p") : (bw > 0 ? (Math.round(bw / 1000) + "k") : ("Alt " + (found.length + 1)));
          if (!seenLabel[label]) {
            seenLabel[label] = true;
            found.push({
              label: label,
              height: height,
              width: width,
              bandwidth: bw,
              url: nextUrl
            });
          }
        }
      }
    }
    found.sort(function (a, b) {
      if (b.height !== a.height) return b.height - a.height;
      return b.bandwidth - a.bandwidth;
    });
    return found;
  }

  function isYouTubeUrl(url) {
    return /^https?:\/\/(?:www\.|m\.|music\.)?(?:youtube\.com|youtu\.be|youtube-nocookie\.com)\//i.test(String(url || "").trim());
  }

  function extractYouTubePlaylistId(url) {
    var s = String(url || "").trim();
    if (!isYouTubeUrl(s)) return "";
    var m = s.match(/[?&]list=([A-Za-z0-9_-]{10,})/i);
    return m ? m[1] : "";
  }

  function extractYouTubeVideoId(url) {
    var s = String(url || "").trim();
    if (!isYouTubeUrl(s)) return "";
    var m = s.match(/(?:youtu\.be\/|\/embed\/|\/shorts\/|\/live\/|[?&]v=)([A-Za-z0-9_-]{11})(?:[?&#\/]|$)/i);
    if (m && m[1] !== "videoseries") return m[1];
    return "";
  }

  function buildYouTubeEmbedUrl(id, isPlaylist) {
    var clean = String(id || "").trim();
    if (!clean) return "";
    if (isPlaylist) {
      return "https://www.youtube.com/embed/videoseries?list=" + encodeURIComponent(clean) + "&autoplay=1&rel=0&playsinline=1";
    }
    return "https://www.youtube.com/embed/" + encodeURIComponent(clean) + "?autoplay=1&rel=0&playsinline=1";
  }

  function resolveYouTubeEmbedUrl(url) {
    var vid = extractYouTubeVideoId(url);
    if (vid) return buildYouTubeEmbedUrl(vid, false);
    var pid = extractYouTubePlaylistId(url);
    if (pid) return buildYouTubeEmbedUrl(pid, true);
    return "";
  }

  function buildYouTubeWatchUrl(url) {
    var vid = extractYouTubeVideoId(url);
    if (vid) return "https://www.youtube.com/watch?v=" + encodeURIComponent(vid);
    var pid = extractYouTubePlaylistId(url);
    if (pid) return "https://www.youtube.com/playlist?list=" + encodeURIComponent(pid);
    return String(url || "").trim();
  }

  function matchesChannelSearch(channel, query) {
    var q = String(query || "").toLowerCase().trim();
    if (!q) return true;
    var ch = channel && channel.ch ? channel.ch : (channel || {});
    var fields = [ch.name, ch.group, ch.tvgId, ch.tvgName];
    for (var i = 0; i < fields.length; i++) {
      if (String(fields[i] || "").toLowerCase().indexOf(q) >= 0) return true;
    }
    return false;
  }

  function sortChannels(items, mode) {
    var list = Array.isArray(items) ? items.slice() : [];
    var sortMode = String(mode || "default");
    if (sortMode === "default" || !list.length) return list;
    function channelOf(item) { return item && item.ch ? item.ch : (item || {}); }
    function value(item, key) { return String(channelOf(item)[key] || "").toLowerCase().trim(); }
    list = list.map(function (item, index) { return { item: item, index: index }; });
    list.sort(function (a, b) {
      var primary = 0;
      if (sortMode === "name-asc" || sortMode === "name-desc") {
        primary = value(a.item, "name") < value(b.item, "name") ? -1 : (value(a.item, "name") > value(b.item, "name") ? 1 : 0);
        if (sortMode === "name-desc") primary *= -1;
      } else if (sortMode === "group-asc" || sortMode === "group-desc") {
        primary = value(a.item, "group") < value(b.item, "group") ? -1 : (value(a.item, "group") > value(b.item, "group") ? 1 : 0);
        if (sortMode === "group-desc") primary *= -1;
        if (!primary) {
          var an = value(a.item, "name"), bn = value(b.item, "name");
          primary = an < bn ? -1 : (an > bn ? 1 : 0);
        }
      }
      return primary || a.index - b.index;
    });
    return list.map(function (entry) { return entry.item; });
  }

  return {
    parseM3U: parseM3U,
    buildM3U: buildM3U,
    stripQuery: stripQuery,
    normalizePlaylistUrl: normalizePlaylistUrl,
    isHlsMediaPlaylist: isHlsMediaPlaylist,
    channelNameFromUrl: channelNameFromUrl,
    parseHlsVariants: parseHlsVariants,
    isYouTubeUrl: isYouTubeUrl,
    extractYouTubePlaylistId: extractYouTubePlaylistId,
    extractYouTubeVideoId: extractYouTubeVideoId,
    buildYouTubeEmbedUrl: buildYouTubeEmbedUrl,
    resolveYouTubeEmbedUrl: resolveYouTubeEmbedUrl,
    buildYouTubeWatchUrl: buildYouTubeWatchUrl,
    compareSemver: compareSemver,
    parseXmltv: parseXmltv,
    getNowNext: getNowNext,
    buildCatchupUrl: buildCatchupUrl,
    getEpgCoverage: getEpgCoverage,
    rankMirrors: rankMirrors,
    sortChannels: sortChannels,
    matchesChannelSearch: matchesChannelSearch,
    formatLocalWatermarkTime: formatLocalWatermarkTime,
    parseSubtitles: parseSubtitles,
    findActiveCue: findActiveCue,
    hashPin: hashPin
  };
});
