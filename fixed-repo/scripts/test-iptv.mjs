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

console.log("PASS: v1.5.3 M3U, XMLTV EPG, SRT/VTT subtitles, semver, PIN hash, SVG artwork & remote search-escape tests passed");
