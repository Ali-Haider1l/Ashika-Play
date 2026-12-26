import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

function loadCommonJsModule(relPath) {
  const code = fs.readFileSync(relPath, "utf8");
  const mod = { exports: {} };
  const context = vm.createContext({ module: mod, exports: mod.exports, console });
  vm.runInContext(code, context, { filename: relPath });
  return mod.exports;
}

const core = loadCommonJsModule("webos-app/iptv-core.js");
const artwork = loadCommonJsModule("webos-app/ep-artwork.js");

const sample = [
  "#EXTM3U",
  '#EXTINF:-1 tvg-id="news1" tvg-name="News, HD" group-title="News, Live" tvg-logo="https://example.com/logo.png",News, HD (1080p)',
  "https://example.com/news.m3u8?token=abc",
  "#EXTINF:-1,Sports One",
  "#EXTGRP:Sports",
  "http://example.com/sports.m3u8",
  "#EXTINF:-1,Invalid Protocol",
  "rtmp://example.com/bad",
  "#EXTINF:-1,No Url At End"
].join("\n");

const parsed = core.parseM3U(sample);
assert.equal(parsed.length, 2);
assert.equal(parsed[0].name, "News, HD (1080p)");
assert.equal(parsed[0].group, "News, Live");
assert.equal(parsed[0].tvgId, "news1");
assert.equal(parsed[0].logo, "https://example.com/logo.png");
assert.equal(parsed[1].name, "Sports One");
assert.equal(parsed[1].group, "Sports");

assert.equal(core.stripQuery(parsed[0].url), "https://example.com/news.m3u8");

const rebuilt = core.buildM3U(parsed);
assert.ok(rebuilt.includes("\n"), "buildM3U must output real newlines");
assert.ok(!rebuilt.includes("\\n"), "buildM3U must not output literal \\n");
const reparsed = core.parseM3U(rebuilt);
assert.equal(reparsed.length, 2);
assert.equal(reparsed[0].group, "News, Live");

// v1.5.0: semver comparison
assert.equal(core.compareSemver("1.5.0", "1.4.9"), 1);
assert.equal(core.compareSemver("1.5.0", "1.5.0"), 0);
assert.equal(core.compareSemver("1.4.0", "1.5.0"), -1);

// v1.5.0: XMLTV EPG parser
const xml = `
<tv>
  <programme start="20261221120000 +0000" stop="20261221130000 +0000" channel="news1">
    <title>World &amp; Tech News</title>
    <desc>Hourly briefing</desc>
  </programme>
  <programme start="20261221130000 +0000" stop="20261221140000 +0000" channel="news1">
    <title>Evening Debate</title>
  </programme>
</tv>`;
const epg = core.parseXmltv(xml);
assert.equal(epg.news1.length, 2);
assert.equal(epg.news1[0].title, "World & Tech News");
const nn = core.getNowNext(epg, "news1", Date.UTC(2026, 11, 21, 12, 30, 0));
assert.equal(nn.now.title, "World & Tech News");
assert.equal(nn.next.title, "Evening Debate");

// v1.5.0: SRT/VTT subtitle parser
const srt = [
  "1",
  "00:00:01,000 --> 00:00:04,500",
  "Welcome to Salahuddin Ayyubi",
  "",
  "2",
  "00:00:05,000 --> 00:00:08,000",
  "Episode 01 begins"
].join("\n");
const cues = core.parseSubtitles(srt);
assert.equal(cues.length, 2);
assert.equal(core.findActiveCue(cues, 2.5), "Welcome to Salahuddin Ayyubi");
assert.equal(core.findActiveCue(cues, 4.7), "");

// v1.5.0: PIN hash deterministic & non-plaintext
const h1 = core.hashPin("1234");
const h2 = core.hashPin("1234");
const h3 = core.hashPin("4321");
assert.equal(h1, h2);
assert.notEqual(h1, "1234");
assert.notEqual(h1, h3);

// v1.5.0: Episode artwork data URI
const uri = artwork.episodePosterUri(7, "SALAHUDDIN");
assert.ok(uri.startsWith("data:image/svg+xml;charset=utf-8,"));
assert.ok(decodeURIComponent(uri).includes("EP 07"));

// v1.5.3: Universal Remote must escape single-line search boxes without trapping focus
const remote = loadCommonJsModule("webos-app/remote-control.js");
const searchInputEmpty = { tagName: "INPUT", type: "search", value: "", selectionStart: 0, selectionEnd: 0 };
assert.equal(remote.resolveAction({ keyCode: 38, target: searchInputEmpty }, "auto")?.action, "UP");
assert.equal(remote.resolveAction({ keyCode: 40, target: searchInputEmpty }, "auto")?.action, "DOWN");
assert.equal(remote.resolveAction({ keyCode: 37, target: searchInputEmpty }, "auto")?.action, "LEFT");
assert.equal(remote.resolveAction({ keyCode: 39, target: searchInputEmpty }, "auto")?.action, "RIGHT");
assert.equal(remote.resolveAction({ keyCode: 461, target: searchInputEmpty }, "webos")?.action, "BACK");

const searchInputMid = { tagName: "INPUT", type: "search", value: "ep 1", selectionStart: 2, selectionEnd: 2 };
assert.equal(remote.resolveAction({ keyCode: 38, target: searchInputMid }, "auto")?.action, "UP");
assert.equal(remote.resolveAction({ keyCode: 40, target: searchInputMid }, "auto")?.action, "DOWN");
assert.equal(remote.resolveAction({ keyCode: 37, target: searchInputMid }, "auto"), null);
assert.equal(remote.resolveAction({ keyCode: 39, target: searchInputMid }, "auto"), null);

const searchInputEnd = { tagName: "INPUT", type: "search", value: "ep 1", selectionStart: 4, selectionEnd: 4 };
assert.equal(remote.resolveAction({ keyCode: 39, target: searchInputEnd }, "auto")?.action, "RIGHT");

// v1.5.5: Playlist URL normalization, single quotes, bare URLs, HLS media manifest detection
assert.equal(
  core.normalizePlaylistUrl("https://github.com/user/repo/blob/main/list.m3u"),
  "https://raw.githubusercontent.com/user/repo/main/list.m3u"
);
assert.equal(
  core.normalizePlaylistUrl("https://pastebin.com/AbCd1234"),
  "https://pastebin.com/raw/AbCd1234"
);
assert.equal(
  core.normalizePlaylistUrl("https://www.dropbox.com/s/abc/list.m3u?dl=0"),
  "https://www.dropbox.com/s/abc/list.m3u?dl=1"
);
assert.equal(
  core.normalizePlaylistUrl("example.com/channels.m3u"),
  "https://example.com/channels.m3u"
);
const singleQuoteAndBare = [
  "#EXTM3U",
  "#EXTINF:-1 tvg-name='Alpha HD' group-title='News',Alpha News",
  "https://example.com/alpha.m3u8",
  "https://example.com/live/sports_hd.m3u8"
].join("\n");
const parsedFlex = core.parseM3U(singleQuoteAndBare);
assert.equal(parsedFlex.length, 2);
assert.equal(parsedFlex[0].group, "News");
assert.equal(parsedFlex[1].url, "https://example.com/live/sports_hd.m3u8");
assert.equal(core.isHlsMediaPlaylist("#EXTM3U\n#EXT-X-TARGETDURATION:6\nseg0.ts"), true);
assert.deepEqual(core.parseM3U("#EXTM3U\n#EXT-X-TARGETDURATION:6\nseg0.ts").length, 0);

// v1.6.0: HLS master playlist variant parser & remote LAST_CHANNEL/PIP actions
const masterPlaylist = [
  "#EXTM3U",
  "#EXT-X-STREAM-INF:BANDWIDTH=800000,RESOLUTION=640x360",
  "low/index.m3u8",
  "#EXT-X-STREAM-INF:BANDWIDTH=4500000,RESOLUTION=1920x1080",
  "https://cdn.example.com/1080/index.m3u8",
  "#EXT-X-STREAM-INF:BANDWIDTH=2200000,RESOLUTION=1280x720",
  "../720/index.m3u8"
].join("\n");
const variants = core.parseHlsVariants(masterPlaylist, "https://cdn.example.com/live/master.m3u8");
assert.equal(variants.length, 3);
assert.equal(variants[0].height, 1080);
assert.equal(variants[0].url, "https://cdn.example.com/1080/index.m3u8");
assert.equal(variants[1].height, 720);
assert.equal(variants[1].url, "https://cdn.example.com/720/index.m3u8");
assert.equal(variants[2].height, 360);
assert.equal(variants[2].url, "https://cdn.example.com/live/low/index.m3u8");
assert.equal(remote.resolveAction({ keyCode: 90, key: "z", target: { tagName: "DIV" } }, "auto")?.action, "LAST_CHANNEL");
assert.equal(remote.resolveAction({ keyCode: 459, target: { tagName: "DIV" } }, "webos")?.action, "LAST_CHANNEL");
assert.equal(remote.resolveAction({ keyCode: 86, key: "v", target: { tagName: "DIV" } }, "auto")?.action, "PIP");

// v1.6.1: YouTube playlist & video URL helpers
assert.equal(core.isYouTubeUrl("https://www.youtube.com/playlist?list=PLrAXtmErZgOeiKm4sgNOknGvNjby9efdf"), true);
assert.equal(core.isYouTubeUrl("https://youtu.be/dQw4w9WgXcQ"), true);
assert.equal(core.isYouTubeUrl("https://example.com/live.m3u8"), false);
assert.equal(
  core.extractYouTubePlaylistId("https://www.youtube.com/playlist?list=PLrAXtmErZgOeiKm4sgNOknGvNjby9efdf"),
  "PLrAXtmErZgOeiKm4sgNOknGvNjby9efdf"
);
assert.equal(core.extractYouTubeVideoId("https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=PLrAXtmErZgOeiKm4sgNOknGvNjby9efdf"), "dQw4w9WgXcQ");
assert.equal(
  core.resolveYouTubeEmbedUrl("https://www.youtube.com/playlist?list=PLrAXtmErZgOeiKm4sgNOknGvNjby9efdf"),
  "https://www.youtube.com/embed/videoseries?list=PLrAXtmErZgOeiKm4sgNOknGvNjby9efdf&autoplay=1&rel=0&playsinline=1"
);
assert.equal(
  core.resolveYouTubeEmbedUrl("https://youtu.be/dQw4w9WgXcQ"),
  "https://www.youtube.com/embed/dQw4w9WgXcQ?autoplay=1&rel=0&playsinline=1"
);
assert.equal(
  core.buildYouTubeWatchUrl("https://www.youtube.com/embed/dQw4w9WgXcQ?rel=0"),
  "https://www.youtube.com/watch?v=dQw4w9WgXcQ"
);

// Features 6, 7, 10 & new shortcuts: Ad-Break (T), Dual-PiP (W), Stats (H), Share QR (Q), Normalizer (X), Clock (C), and Offline ES5 QR SVG generator
assert.equal(remote.resolveAction({ keyCode: 84, key: "t", target: { tagName: "DIV" } }, "auto")?.action, "AD_BREAK");
assert.equal(remote.resolveAction({ keyCode: 87, key: "w", target: { tagName: "DIV" } }, "auto")?.action, "DUAL_PIP");
assert.equal(remote.resolveAction({ keyCode: 72, key: "h", target: { tagName: "DIV" } }, "auto")?.action, "STATS_HUD");
assert.equal(remote.resolveAction({ keyCode: 81, key: "q", target: { tagName: "DIV" } }, "auto")?.action, "SHARE_QR");
assert.equal(remote.resolveAction({ keyCode: 88, key: "x", target: { tagName: "DIV" } }, "auto")?.action, "NORMALIZER");
assert.equal(remote.resolveAction({ keyCode: 67, key: "c", target: { tagName: "DIV" } }, "auto")?.action, "CORNER_CLOCK");
const qrCode = fs.readFileSync("webos-app/qr.js", "utf8");
const qrCtx = vm.createContext({});
vm.runInContext(qrCode, qrCtx, { filename: "webos-app/qr.js" });
const qrSvg = qrCtx.AshikaQr.renderSvg("http://192.168.1.50:8787/?token=ashika", 104);
const longPairingUrl = "http://255.255.255.255:65535/?token=" + "a".repeat(96);
assert.ok(Buffer.byteLength(longPairingUrl, "utf8") + 2 <= 136, "maximum pairing QR URL must fit the bundled version-6 QR encoder");
assert.equal(qrCtx.AshikaQr.encodeQr(longPairingUrl).length, 41, "maximum pairing URL must fit without truncation");
assert.ok(qrSvg.startsWith("<svg ") && qrSvg.includes("</svg>"), "AshikaQr.renderSvg must output valid inline SVG");

// Bundled playlist and EPG integrity: validate every channel record and report mapping coverage.
const channelContext = vm.createContext({ window: {} });
vm.runInContext(fs.readFileSync("webos-app/bdix-channels-data.js", "utf8"), channelContext, { filename: "webos-app/bdix-channels-data.js" });
const epgContext = vm.createContext({ window: {} });
vm.runInContext(fs.readFileSync("webos-app/bdix-epg-data.js", "utf8"), epgContext, { filename: "webos-app/bdix-epg-data.js" });
const bundledChannels = channelContext.window.ASHIKA_BDIX_CHANNELS;
const bundledEpg = epgContext.window.ASHIKA_BDIX_EPG;
assert.ok(Array.isArray(bundledChannels) && bundledChannels.length > 0, "bundled channel list must not be empty");
assert.ok(bundledEpg && typeof bundledEpg === "object", "bundled EPG map must be present");
const seenChannelUrls = new Set();
for (const channel of bundledChannels) {
  assert.ok(channel && typeof channel.name === "string" && channel.name.trim(), "every channel needs a name");
  assert.ok(channel.url && (channel.url.indexOf("http://") === 0 || channel.url.indexOf("https://") === 0), "every channel needs an HTTP(S) URL");
  assert.ok(!seenChannelUrls.has(channel.url), "duplicate channel URL: " + channel.url);
  seenChannelUrls.add(channel.url);
}
let mappedChannelRows = 0;
for (const channel of bundledChannels) {
  if (channel.tvgId && Array.isArray(bundledEpg[channel.tvgId])) mappedChannelRows++;
}
for (const [tvgId, programmes] of Object.entries(bundledEpg)) {
  assert.ok(Array.isArray(programmes), "EPG programmes must be arrays for " + tvgId);
  for (const programme of programmes) {
    assert.ok(Array.isArray(programme) && programme.length === 3, "EPG row must be [start, stop, title]");
    assert.ok(Number.isFinite(programme[0]) && Number.isFinite(programme[1]) && programme[1] > programme[0], "EPG times must be valid");
    assert.ok(typeof programme[2] === "string" && programme[2].trim(), "EPG title must not be empty");
  }
}
const coveragePct = bundledChannels.length ? (mappedChannelRows / bundledChannels.length * 100) : 0;
console.log("Bundled playlist integrity: " + bundledChannels.length + " channels, " + seenChannelUrls.size + " unique URLs.");
console.log("Bundled EPG mapping coverage: " + mappedChannelRows + "/" + bundledChannels.length + " channel rows (" + coveragePct.toFixed(1) + "%).");

// Feature upgrades: EPG coverage, provider-supported catch-up, mirror health ranking and TV local clock formatting.
const catchupPlaylist = core.parseM3U([
  "#EXTM3U",
  '#EXTINF:-1 tvg-id="news1" catchup="append" catchup-days="3" catchup-source="?utc={utc}&lutc={lutc}&duration={duration}",News Catchup',
  "https://iptv.example/live/news/index.m3u8"
].join("\n"));
assert.equal(catchupPlaylist[0].catchup, "append");
assert.equal(catchupPlaylist[0].catchupDays, 3);
const catchupRoundTrip = core.parseM3U(core.buildM3U(catchupPlaylist));
assert.equal(catchupRoundTrip[0].catchupSource, catchupPlaylist[0].catchupSource);
assert.equal(catchupRoundTrip[0].catchupDays, 3);
assert.equal(
  core.buildCatchupUrl(catchupPlaylist[0], Date.UTC(2026, 11, 26, 10, 0), Date.UTC(2026, 11, 26, 11, 0), Date.UTC(2026, 11, 26, 12, 0)),
  "https://iptv.example/live/news/index.m3u8?utc=1798279200&lutc=1798282800&duration=3600"
);
assert.equal(core.buildCatchupUrl({ url: "https://example.com/live.m3u8" }, Date.now()-3600000, Date.now()-1800000, Date.now()), "");
const coverage = core.getEpgCoverage([
  { tvgId: "news1" }, { tvgId: "sports1" }, { tvgId: "" }
], { news1: [{ start: 1, stop: 2, title: "News" }] });
assert.equal(coverage.total, 3);
assert.equal(coverage.matched, 1);
assert.equal(coverage.missing, 1);
assert.equal(coverage.withoutId, 1);
assert.equal(coverage.percent, 33.3);
const ranked = core.rankMirrors(
  [{ url: "slow" }, { url: "fast" }, { url: "dead" }],
  { slow: { ok: true, ms: 900 }, fast: { ok: true, ms: 120 }, dead: { ok: false, ms: 50 } },
  { dead: 3 }
);
assert.deepEqual(ranked.map((item) => item.url), ["fast", "slow", "dead"]);
assert.equal(core.formatLocalWatermarkTime({ hour: 17, minute: 5 }, "BST", false), "5:05 PM BST");
assert.equal(core.formatLocalWatermarkTime({ hour: 17, minute: 5 }, "Asia/Dhaka", true), "17:05 Asia/Dhaka");

const appHtml = fs.readFileSync("webos-app/index.html", "utf8");
const appJs = fs.readFileSync("webos-app/app.js", "utf8");
assert.ok(appJs.includes('"?token="'), "TV pairing QR must include the token only once to fit QR capacity");
assert.equal((appHtml.match(/data-watermark-clock/g) || []).length, 2, "both live and on-demand players must show local-time watermark");
assert.ok(appHtml.includes('id="watermark-clock-btn"'), "time watermark must be configurable");
assert.ok(appJs.includes("time/getSystemTime"), "TV clock must subscribe to LG system time");
assert.ok(appJs.includes("syncBackupToPhone") && appJs.includes("syncBackupFromPhone"), "phone sync actions must be present");
assert.ok(appJs.includes("profileStates") && appJs.includes("activeProfile"), "phone sync must carry all family profiles");
assert.ok(appJs.includes("watermarkClockEnabled"), "watermark preference must sync between TV and phone");
assert.ok(appJs.includes("renderForYouRow"), "profile-aware For You shelf must be present");
assert.ok(appJs.includes("startCatchupPlayback"), "provider-supported catch-up playback must be wired");
assert.ok(appHtml.includes('id="audio-profile-select"'), "audio studio presets must be available");

console.log("PASS: v2.0.0 YouTube, M3U, URL normalization, HLS variants, XMLTV EPG, SRT/VTT subtitles, semver, PIN, QR SVG, remote shortcuts passed");

// Stability-first channel sorting: deterministic, stable and non-mutating.
const sortableChannels = [
  { name: "Zeta", group: "Sports", url: "https://example.com/z.m3u8" },
  { name: "Alpha", group: "News", url: "https://example.com/a.m3u8" },
  { name: "Beta", group: "News", url: "https://example.com/b.m3u8" }
];
const originalOrder = sortableChannels.map((channel) => channel.name);
assert.deepEqual(core.sortChannels(sortableChannels, "name-asc").map((channel) => channel.name), ["Alpha", "Beta", "Zeta"]);
assert.deepEqual(core.sortChannels(sortableChannels, "name-desc").map((channel) => channel.name), ["Zeta", "Beta", "Alpha"]);
assert.deepEqual(core.sortChannels(sortableChannels, "group-asc").map((channel) => channel.name), ["Alpha", "Beta", "Zeta"]);
assert.deepEqual(core.sortChannels(sortableChannels, "default").map((channel) => channel.name), originalOrder);
assert.deepEqual(sortableChannels.map((channel) => channel.name), originalOrder, "sorting must not mutate the original channel array");
assert.deepEqual(core.sortChannels([], "name-asc"), [], "empty channel lists should remain empty");

// Phone remote voice search must degrade gracefully when browser speech recognition is unavailable.
const phoneBridgeSource = fs.readFileSync("scripts/phone-remote-bridge.mjs", "utf8");
assert.ok(phoneBridgeSource.includes("SpeechRecognition") && phoneBridgeSource.includes("webkitSpeechRecognition"), "phone remote should detect standard and WebKit speech recognition");
assert.ok(phoneBridgeSource.includes("recognition.start()"), "voice search should start microphone recognition only after a user action");
assert.ok(phoneBridgeSource.includes("send('SEARCH_CHANNEL'"), "recognized speech should use the existing TV channel-search command");

// Channel search covers guide metadata as well as the display name.
assert.equal(core.matchesChannelSearch({ name: "Bangla News", group: "News", tvgId: "bd.news.hd" }, "news"), true);
assert.equal(core.matchesChannelSearch({ name: "Bangla News", group: "News", tvgId: "bd.news.hd" }, "bd.news"), true);
assert.equal(core.matchesChannelSearch({ name: "Bangla News", group: "News", tvgId: "bd.news.hd" }, "sports"), false);
assert.equal(core.matchesChannelSearch({ name: "Bangla News", group: "News", tvgId: "bd.news.hd" }, "  "), true);
