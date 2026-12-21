import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const code = fs.readFileSync(new URL("../webos-app/iptv-core.js", import.meta.url), "utf8");
const sandbox = { module: { exports: {} }, exports: {}, window: {} };
sandbox.globalThis = sandbox;
vm.runInNewContext(code, sandbox, { filename: "iptv-core.js" });
const core = sandbox.module.exports && sandbox.module.exports.parseM3U
  ? sandbox.module.exports
  : sandbox.window.AshikaIptvCore;

const sample = [
  "\uFEFF#EXTM3U",
  '#EXTINF:-1 tvg-id="news.one" tvg-name="News, One" tvg-logo="https://cdn.example/logo.png" group-title="News",News, One HD',
  "https://cdn.example/live/news/index.m3u8",
  "#EXTINF:-1,Sports 1",
  "#EXTGRP:Sports",
  "https://cdn.example/sports.m3u8",
  "#EXTVLCOPT:http-user-agent=Test",
  "#EXTINF:-1,Ignored without URL"
].join("\n");

const items = core.parseM3U(sample);
assert.equal(items.length, 2);
assert.equal(items[0].name, "News, One HD");
assert.equal(items[0].group, "News");
assert.equal(items[0].logo, "https://cdn.example/logo.png");
assert.equal(items[0].url, "https://cdn.example/live/news/index.m3u8");
assert.equal(items[1].group, "Sports");

const rebuilt = core.buildM3U(items);
assert.ok(rebuilt.includes("\n"), "buildM3U must output real newlines");
assert.ok(!rebuilt.includes("\\n"), "buildM3U must not output literal backslash-n");
assert.equal(core.parseM3U(rebuilt).length, 2);

assert.equal(
  core.stripQuery("https://cdn4.niazitv.pk/ep1/index.m3u8?token=abc123"),
  "https://cdn4.niazitv.pk/ep1/index.m3u8"
);
assert.equal(core.parseM3U("#EXTM3U\n#EXTINF:-1,Invalid\nfile:///etc/passwd").length, 0);
assert.equal(core.parseM3U("#EXTM3U\n#EXTINF:-1,Only title").length, 0);
assert.equal(core.parseM3U("#EXTM3U").length, 0);

console.log("PASS: M3U parser and serializer handle quoted commas, EXTGRP, BOM, real newlines, and reject non-HTTP URLs");
