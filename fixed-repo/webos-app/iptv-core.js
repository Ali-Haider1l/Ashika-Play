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

  return {
    parseM3U: parseM3U,
    buildM3U: buildM3U,
    stripQuery: stripQuery
  };
});
