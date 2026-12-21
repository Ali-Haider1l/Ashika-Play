import fs from "node:fs";
import assert from "node:assert/strict";

const root = "webos-app";
const meta = JSON.parse(fs.readFileSync(root + "/appinfo.json", "utf8"));
const episodes = JSON.parse(fs.readFileSync(root + "/episodes.json", "utf8"));
const versionInfo = JSON.parse(fs.readFileSync(root + "/version.json", "utf8"));

assert.equal(meta.id, "com.ashika.salahuddin");
assert.equal(meta.main, "index.html");
assert.match(meta.version, /^\d+\.\d+\.\d+$/);
assert.equal(meta.version, versionInfo.version, "version.json must match appinfo.json");
assert.equal(meta.icon, "icon.png");
assert.equal(meta.largeIcon, "largeIcon.png");
assert.equal(meta.splashBackground, "splashBackground.png");
assert.equal(meta.disableBackHistoryAPI, true);
assert.ok(fs.existsSync(root + "/icon.png"), "missing icon.png");
assert.ok(fs.existsSync(root + "/largeIcon.png"), "missing largeIcon.png");
assert.ok(fs.existsSync(root + "/splashBackground.png"), "missing splashBackground.png");
assert.ok(fs.existsSync(root + "/episodes-data.js"), "missing episodes-data.js fallback");
assert.ok(fs.existsSync(root + "/ep-artwork.js"), "missing ep-artwork.js artwork module");
assert.ok(fs.existsSync(root + "/remote-control.js"), "missing remote-control.js module");
assert.ok(fs.existsSync(root + "/version.json"), "missing version.json manifest");
assert.ok(fs.existsSync("scripts/phone-remote-bridge.mjs"), "missing phone-remote-bridge.mjs");
assert.ok(!fs.existsSync("playlist-direct-temporary.m3u"), "obsolete playlist-direct-temporary.m3u should be removed");

assert.equal(episodes.length, 30);
assert.deepEqual(
  episodes.map((x) => x.number),
  Array.from({ length: 30 }, (_, i) => i + 1)
);
for (const ep of episodes) {
  assert.match(ep.providerUrl, /^https:\/\/play\.niazitv\.pk\/play\?data=/);
  assert.match(ep.streamUrl, /^https:\/\/cdn4\.niazitv\.pk\/.+\.m3u8\?token=/);
  assert.ok(ep.title && ep.title.length > 0);
}

const html = fs.readFileSync(root + "/index.html", "utf8");
const idMatches = [...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
const seenIds = new Set();
const duplicates = [];
for (const id of idMatches) {
  if (seenIds.has(id)) duplicates.push(id);
  seenIds.add(id);
}
assert.deepEqual(duplicates, [], "duplicate HTML ids found: " + duplicates.join(", "));

for (const id of [
  "episode-video",
  "iptv-video",
  "episode-rewind",
  "episode-forward",
  "episode-play",
  "episode-seek",
  "episode-fullscreen",
  "iptv-rewind",
  "iptv-forward",
  "iptv-play",
  "iptv-seek",
  "iptv-fullscreen",
  "iptv-fullscreen-top",
  "auto-next",
  "export-m3u",
  "sync-remote",
  "resume-bar",
  "resume-btn",
  "tab-settings",
  "remote-drawer",
  "mini-guide",
  "countdown-overlay",
  "digit-osd",
  "sleep-select",
  "speed-select",
  "aspect-btn",
  "playlist-select",
  "update-banner",
  "series-select",
  "pin-modal",
  "epg-modal",
  "bridge-connect-btn",
  "skip-intro-btn",
  "dimmer-btn",
  "picture-btn",
  "sub-overlay",
  "overscan-frame",
  "diag-output",
  "history-list",
  "quick-bar",
  "open-add-playlist-btn",
  "iptv-add-playlist-btn",
  "add-playlist-modal",
  "episode-stage",
  "episode-exit-fs",
  "iptv-exit-fs"
]) {
  assert.ok(seenIds.has(id), "missing control id " + id);
}
assert.match(html, /src="episodes-data\.js"/);
assert.match(html, /src="ep-artwork\.js"/);
assert.match(html, /src="remote-control\.js"/);

const css = fs.readFileSync(root + "/style.css", "utf8");
assert.ok(!/display\s*:\s*grid/i.test(css), "avoid CSS display: grid for older LG webOS TVs");
assert.ok(!/\binset\s*:/i.test(css), "avoid CSS inset: shorthand for older LG webOS TVs");

const js = fs.readFileSync(root + "/app.js", "utf8");
assert.ok(!js.includes("\\\\n"), "found literal double-escaped \\\\n in app.js");
assert.ok(!js.includes(".padStart("), "avoid ES2017 padStart for older webOS TVs");
assert.ok(!js.includes(".closest("), "avoid Element.closest for older webOS TVs");
assert.ok(!js.includes(".matches("), "avoid Element.matches for older webOS TVs");
assert.ok(!/\.classList\.toggle\([^,]+,/.test(js), "avoid 2-arg classList.toggle for older webOS TVs");
assert.match(js, /window\.AshikaRemote/);
assert.match(js, /window\.AshikaArtwork/);
assert.match(js, /remote\.resolveAction/);
assert.match(js, /function dispatchRemoteAction/);
assert.match(js, /function syncFromGitHub/);
assert.match(js, /function saveEpisodeProgress/);
assert.match(js, /function startCountdown/);
assert.match(js, /function setSleepTimer/);
assert.match(js, /function attemptReconnect/);
assert.match(js, /function checkForUpdates/);
assert.match(js, /function connectBridge/);
assert.match(js, /function requestPin/);

const fullscreenBindings = (js.match(/\$\("iptv-fullscreen"\)\.addEventListener/g) || []).length;
assert.equal(fullscreenBindings, 0, "iptv-fullscreen should only be bound once inside bindMediaControls");

console.log(
  "PASS: v" + meta.version + " update check, series packs, artwork, XMLTV EPG, PIN lock, LAN phone bridge, subtitles, dimmer, picture presets, skip intro, diagnostics, overscan & ES5 checks"
);
