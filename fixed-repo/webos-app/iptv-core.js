(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.AshikaIptvCore = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : (typeof window !== "undefined" ? window : this), function () {
  "use strict";

  function attr(line, name) {
    var re = new RegExp("(?:^|\\s)" + name + '="([^"]*)"', "i");
    var match = line.match(re);
    return match ? match[1].trim() : "";
  }

  function escapeAttr(value) {
    return String(value || "").replace(/["\r\n]/g, " ").trim();
  }

  function findExtInfComma(line) {
    var inQuotes = false;
    for (var i = 0; i < line.length; i++) {
      var ch = line.charAt(i);
      if (ch === '"') {
        inQuotes = !inQuotes;
      } else if (ch === "," && !inQuotes) {
        return i;
      }
    }
    return -1;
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

  function parseM3U(text) {
    if (typeof text !== "string") {
      throw new TypeError("Playlist must be text");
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
          tvgId: attr(line, "tvg-id")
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

      if (pending) {
        if (/^https?:\/\/\S+$/i.test(line)) {
          items.push({
            id: String(items.length + 1),
            name: pending.name,
            group: pending.group || "Other",
            logo: pending.logo,
            tvgId: pending.tvgId,
            url: line
          });
        }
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

  return {
    parseM3U: parseM3U,
    buildM3U: buildM3U,
    stripQuery: stripQuery,
    compareSemver: compareSemver,
    parseXmltv: parseXmltv,
    getNowNext: getNowNext,
    parseSubtitles: parseSubtitles,
    findActiveCue: findActiveCue,
    hashPin: hashPin
  };
});
