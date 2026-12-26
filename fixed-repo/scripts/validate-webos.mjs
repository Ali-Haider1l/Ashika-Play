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
assert.ok(fs.existsSync(root + "/episodes-s2-yt-data.js"), "missing episodes-s2-yt-data.js Season 2 pack");
assert.ok(fs.existsSync(root + "/bdix-channels-data.js"), "missing bdix-channels-data.js BDIX-IPTV playlist");
assert.ok(fs.existsSync(root + "/bdix-epg-data.js"), "missing bdix-epg-data.js compact EPG");
assert.ok(fs.existsSync(root + "/ep-artwork.js"), "missing ep-artwork.js artwork module");
assert.ok(fs.existsSync(root + "/remote-control.js"), "missing remote-control.js module");
assert.ok(fs.existsSync(root + "/qr.js"), "missing qr.js offline QR module");
assert.ok(fs.existsSync(root + "/webOSTV.js"), "missing webOSTV.js LG service library");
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
  "iptv-exit-fs",
  "profile-select",
  "continue-row",
  "zap-banner",
  "channel-pager",
  "last-ch-btn",
  "hide-dead-btn",
  "check-dead-btn",
  "episode-quality-select",
  "iptv-quality-select",
  "perf-mode-btn",
  "low-buffer-btn",
  "pip-enabled-btn",
  "auto-refresh-btn",
  "episode-pip-bar",
  "iptv-pip-bar",
  "iptv-yt-frame",
  "iptv-open-yt",
  "bn-sub-bar",
  "bn-sub-select",
  "bn-sub-toggle",
  "bn-sub-firstline",
  "bn-sub-back300",
  "bn-sub-fwd300",
  "bn-sub-sync-btn",
  "startup-mode-select",
  "startup-channel-input",
  "startup-fullscreen-btn",
  "startup-test-btn",
  "tv-clock",
  "group-ribbon",
  "show-recent",
  "iptv-backup-btn",
  "auto-skip-btn",
  "zap-logo",
  "zap-next",
  "zap-progress",
  "iptv-set-home-btn",
  "live-surf-dock",
  "live-surf-close",
  "live-surf-row",
  "iptv-reload-btn",
  "iptv-surf-btn",
  "export-favs-btn",
  "reminder-toast",
  "reminder-tune-btn",
  "reminder-dismiss-btn",
  "epg-search",
  "auto-ch-url-input",
  "auto-epg-url-input",
  "auto-studio-url-input",
  "auto-update-interval",
  "auto-update-save-btn",
  "auto-update-now-btn",
  "auto-update-status",
  "fav-first-btn",
  "fs-guide-overlay",
  "fs-guide-search",
  "fs-guide-cats",
  "fs-guide-list",
  "fs-osd-bar",
  "iptv-audio-btn",
  "iptv-cc-btn",
  "screen-off-btn",
  "screen-off-overlay",
  "volume-osd",
  "epg-mode-list",
  "epg-mode-timeline",
  "epg-cat-bar",
  "show-mytop-btn",
  "iptv-dial-btn",
  "iptv-dual-btn",
  "ad-break-btn",
  "ad-break-pill",
  "dual-pip-box",
  "iptv-pip2-video",
  "dual-pip-swap",
  "dual-pip-next",
  "dual-pip-close",
  "fs-osd-dual",
  "fs-osd-adbreak",
  "bridge-qr-box",
  "speed-dial-grid",
  "cust-ch-select",
  "cust-ch-save-btn",
  "cust-ch-top-btn",
  "cust-ch-hide-btn",
  "cust-show-hidden-btn",
  "ch-mem-toggle-btn",
  "precheck-favs-btn",
  "alarm-time-input",
  "alarm-ch-input",
  "alarm-add-btn",
  "alarm-list",
  "night-mode-btn",
  "serverless-sync-btn",
  "backup-file-download",
  "backup-file-upload",
  "backup-file-input",
  "episode-watermark",
  "iptv-watermark",
  "stage-clock-overlay",
  "stats-hud",
  "screen-off-drift",
  "screen-off-clock",
  "share-modal",
  "share-qr-box",
  "radar-ticker",
  "iptv-stats-btn",
  "iptv-share-btn",
  "fs-osd-stats",
  "fs-osd-share",
  "anti-buffer-btn",
  "live-guard-btn",
  "audio-norm-btn",
  "voice-boost-btn",
  "theme-select",
  "corner-clock-btn",
  "ticker-toggle-btn",
  "storage-summary",
  "storage-refresh-btn",
  "storage-clear-snaps-btn",
  "storage-compact-btn"
]) {
  assert.ok(seenIds.has(id), "missing control id " + id);
}
assert.match(html, /src="episodes-data\.js"/);
assert.match(html, /src="bdix-channels-data\.js"/);
assert.match(html, /src="bdix-epg-data\.js"/);
assert.match(html, /src="ep-artwork\.js"/);
assert.match(html, /src="remote-control\.js"/);
assert.match(html, /src="qr\.js"/);
assert.match(html, /src="webOSTV\.js"/);
assert.ok(html.indexOf('src="webOSTV.js"') < html.indexOf('src="app.js"'), "webOSTV.js must load before app.js");

const css = fs.readFileSync(root + "/style.css", "utf8");
assert.ok(!/display\s*:\s*grid/i.test(css), "avoid CSS display: grid for older LG webOS TVs");
assert.ok(!/\binset\s*:/i.test(css), "avoid CSS inset: shorthand for older LG webOS TVs");
const forYouCss = /\.for-you-row\s*\{([^}]+)\}/.exec(css);
assert.ok(forYouCss, "For You shelf styles must exist");
assert.ok(!forYouCss[1].includes("gap:"), "avoid flex gap unsupported by Chromium 68 on webOS 5");
assert.ok(css.includes(".for-you-card {\n  margin: 0 6px 6px 0;"), "For You cards must use legacy-compatible margins");

const js = fs.readFileSync(root + "/app.js", "utf8");
assert.match(js, /&token=/, "TV event stream must pass the pairing token");
assert.match(js, /setRequestHeader\("Authorization"/, "TV backup sync must authenticate requests");
const bridge = fs.readFileSync("scripts/phone-remote-bridge.mjs", "utf8");
assert.match(bridge, /timingSafeEqual/, "bridge pairing token comparison must be timing-safe");
assert.match(bridge, /function isAuthorized/, "bridge endpoints must enforce authentication");
assert.match(bridge, /ASHIKA_ALLOWED_ORIGINS/, "bridge must support an explicit CORS allowlist");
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
assert.match(js, /function switchProfile/);
assert.match(js, /function renderContinueRow/);
assert.match(js, /function showZapBanner/);
assert.match(js, /function recallLastChannel/);
assert.match(js, /function probeHlsVariants/);
assert.match(js, /function refreshAllSavedPlaylists/);
assert.match(js, /function checkChannelsDead/);
assert.match(js, /function dockPlayer/);
assert.match(js, /function addYouTubePlaylistOrVideo/);
assert.match(js, /function resetYtFrame/);
assert.match(js, /function parseLaunchParams/);
assert.match(js, /function applyStartupAutoPlay/);
assert.match(js, /function updateTvClock/);
assert.match(js, /function buildBdixChannels/);
assert.match(js, /function loadBundledBdixEpg/);
assert.match(js, /function switchToMirrorIndex/);
assert.match(js, /function renderGroupRibbon/);
assert.match(js, /function toggleLiveSurfDock/);
assert.match(js, /function toggleReminder/);
assert.match(js, /function reloadLiveStream/);
assert.match(js, /function checkDueReminders/);
assert.match(js, /function startFreezeWatchdog/);
assert.match(js, /function jumpOverBufferGap/);
assert.match(js, /function autoStepDownVariant/);
assert.match(js, /function toggleStatsHud/);
assert.match(js, /function openShareQrModal/);
assert.match(js, /function captureChannelSnapshot/);
assert.match(js, /function applyAudioProcessing/);
assert.ok(js.includes("Native audio only (cross-origin stream)"), "cross-origin streams must bypass Web Audio processing");
assert.match(js, /mediaOrigin\.host !== window\.location\.host/, "audio processing must be same-origin only");
for (const id of [
  "anti-buffer-btn",
  "live-guard-btn",
  "audio-norm-btn",
  "voice-boost-btn",
  "theme-select",
  "corner-clock-btn",
  "ticker-toggle-btn",
  "storage-refresh-btn",
  "storage-clear-snaps-btn",
  "storage-compact-btn"
]) {
  const bindingPattern = new RegExp('\\$\\("' + id + '"\\)\\.addEventListener', "g");
  assert.equal((js.match(bindingPattern) || []).length, 1, id + " must have exactly one event binding");
}
assert.match(js, /function renderStorageInspector/);
assert.match(js, /function compactTvStorage/);
assert.match(js, /function handleWakeRecovery/);
assert.match(js, /function renderRadarTicker/);
assert.match(js, /function applyThemePreset/);
assert.match(js, /function applyAutoUpdateUi/);
assert.match(js, /function saveAutoUpdatePrefs/);
assert.match(js, /function runTvAutoUpdate/);
assert.match(js, /function toggleFsGuideOverlay/);
assert.match(js, /function showFsOsd/);
assert.match(js, /function showVolumeOsd/);
assert.match(js, /function setScreenOffMode/);
assert.match(js, /function cycleAudioTrack/);
assert.match(js, /function cycleCaptionTrack/);
assert.match(js, /function assignSpeedDial/);
assert.match(js, /function isLiveEventShow/);
assert.match(js, /function saveChannelPrefs/);
assert.match(js, /function restoreChannelPrefs/);
assert.match(js, /function precheckFavoriteMirrors/);
assert.match(js, /function triggerAdBreak/);
assert.match(js, /function toggleDualPip/);
assert.match(js, /function swapDualPip/);
assert.match(js, /function checkAlarms/);
assert.match(js, /function applyNightModeSchedule/);
assert.match(js, /function prewarmNeighborChannels/);
assert.match(js, /function renderBridgeQr/);
assert.match(js, /ASHIKA_BDIX_CHANNELS/);
assert.match(js, /ASHIKA_BDIX_EPG/);
assert.match(js, /DEFAULT_BDIX_PLAYLIST_URL/);

const iptvCoreJs = fs.readFileSync(root + "/iptv-core.js", "utf8");
assert.match(iptvCoreJs, /function parseHlsVariants/);
assert.match(iptvCoreJs, /function resolveYouTubeEmbedUrl/);

const fullscreenBindings = (js.match(/\$\("iptv-fullscreen"\)\.addEventListener/g) || []).length;
assert.equal(fullscreenBindings, 0, "iptv-fullscreen should only be bound once inside bindMediaControls");

console.log(
  "PASS: v" + meta.version + " YouTube playlists, paged playlists, zap banner, last channel, HLS quality/low-buffer, auto-refresh, dead-link checker, continue watching, family profiles, PiP dock, perf mode & ES5 checks"
);
