(function () {
  "use strict";

  var APP_VERSION = "2.0.0";
  var BANGLA_SUBTITLE_SITE_URL = "https://onubadmedia.com/category/selahaddin-eyyubi-season-2-bangla/";
  var BANGLA_SUB_BASE_URL = "https://raw.githubusercontent.com/Ali-Haider1l/salahuddin-ayyubi-playlist/main/subtitles/";
  var BANGLA_SUB_EPISODES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 18, 19, 20, 21, 22, 24, 25, 26, 27, 28, 29, 30];
  var CHANNEL_PAGE_SIZE = 60;
  var PROFILE_LIST = ["home", "kids", "guest"];
  var DEFAULT_REMOTE_EPISODES_URL =
    "https://raw.githubusercontent.com/Ali-Haider1l/salahuddin-ayyubi-playlist/main/webos-app/episodes.json";
  var DEFAULT_VERSION_URL =
    "https://raw.githubusercontent.com/Ali-Haider1l/salahuddin-ayyubi-playlist/main/webos-app/version.json";
  var DEFAULT_BANGLA_URL =
    "https://raw.githubusercontent.com/Ali-Haider1l/salahuddin-ayyubi-playlist/main/webos-app/episodes-bangla.json";
  var DEFAULT_BDIX_PLAYLIST_URL =
    window.ASHIKA_BDIX_PLAYLIST_URL || "https://raw.githubusercontent.com/saeidrahmanbd/BDIX-IPTV/main/IPTV-Playlist.m3u";

  var ASPECT_MODES = ["contain", "fill", "cover"];
  var ASPECT_LABELS = { contain: "FIT", fill: "FILL", cover: "ZOOM" };
  var DIMMER_LEVELS = [0, 0.25, 0.5, 0.75, 0.95];
  var PICTURE_MODES = ["normal", "cinema", "vivid", "lowblue"];
  var PICTURE_LABELS = { normal: "NORMAL", cinema: "CINEMA", vivid: "VIVID", lowblue: "LOW-BLUE" };

  var episodes = [];
  var selected = -1;
  var channels = [];
  var selectedChannel = -1;
  var favorites = {};
  var progressMap = {};
  var watchHistory = [];
  var playlists = [];
  var seriesPacks = [];
  var activeSeriesId = "urdu-s1";
  var activePlaylistId = "bdix-iptv";
  var remoteProfile = "auto";
  var epgMap = {};
  var subtitleCues = [];
  var subPrefs = { size: "medium", color: "white", bg: "45" };
  var skipIntroSec = 85;
  var dimmerLevel = 0;
  var pictureMode = "normal";
  var overscanOn = false;

  var pinConfig = { enabled: false, hash: "", lockSettings: false, keywords: "adult, 18+, locked" };
  var pinBuffer = "";
  var pinCallback = null;
  var lastContentFocus = null;
  var pinSessionUnlocked = false;

  var bridgeSource = null;
  var bridgeConnected = false;
  var updateDownloadUrl = "";

  var lastSavedTick = 0;
  var pendingResumeTime = 0;
  var showFavorites = false;
  var autoNext = true;
  var lastEpisodeFocusIndex = 0;
  var seekingFlags = { episode: false, iptv: false };

  var aspectIndex = 0;
  var digitBuffer = "";
  var digitTimer = null;
  var countdownTimer = null;
  var countdownLeft = 0;
  var sleepTimerId = null;
  var sleepEndsAt = 0;
  var reconnectAttempts = 0;
  var autoSyncAttemptedForError = false;
  var currentTrackIndex = -1;
  var sessionStartMs = 0;

  // v1.6.0 state
  var channelPage = 0;
  var channelSortMode = "default";
  var lastChannelIndex = -1;
  var zapTimer = null;
  var hideDeadChannels = false;
  var deadChannelMap = {};
  var deadScanRunning = false;
  var perfMode = false;
  var lowBufferMode = false;
  var pipEnabled = true;
  var autoRefreshPlaylists = true;
  var activeProfile = "home";
  var episodeVariants = [];
  var iptvVariants = [];
  var episodeBaseUrl = "";
  var iptvBaseUrl = "";
  var subtitleCache = {};
  var bnSubsEnabled = true;
  var subOffsetSec = 0;
  var subOffsetsMap = {};
  var activeSubUrl = "";
  var ytSubCurrentSec = 0;
  var ytDurationSec = 0;
  var ytVolume = 100;
  var ytMuted = false;
  var ytSubPlaying = false;
  var ytSubGotApi = false;
  var iptvYtCurrentSec = 0;
  var iptvYtDurationSec = 0;
  var iptvYtPlaying = false;
  var subManualRunning = false;
  var subManualTimer = null;
  var ytListenTimer = null;

  // v1.7.0 / v1.8.1 / v1.9.0 LG Channels+ state
  var startupMode = "last-channel";
  var startupChannelNum = 1;
  var startupFullscreen = true;
  var startupAutoPlayed = false;
  var lastChannelMeta = null;
  var autoSkipDead = true;
  var showRecent = false;
  var recentChannelUrls = [];
  var channelMirrorMap = {};
  var activeMirrorList = [];
  var activeMirrorIdx = 0;

  // v2.0.0 Quick Surf, Reminders & Freeze Watchdog state
  var liveSurfTimer = null;
  var reminders = [];
  var activeReminder = null;
  var freezeLastTime = -1;
  var freezeStallTicks = 0;
  var freezeTimerId = null;

  // v2.0.0 Auto-Update Channels & EPG state
  var DEFAULT_AUTO_EPG_URL = "https://raw.githubusercontent.com/saeidrahmanbd/BDIX-IPTV/main/epg/epg.xml";
  var autoUpdateCfg = {
    channelUrl: DEFAULT_BDIX_PLAYLIST_URL,
    epgUrl: DEFAULT_AUTO_EPG_URL,
    studioUrl: "",
    intervalHours: 12,
    lastRunAt: 0
  };
  var autoUpdateRunning = false;

  // LG Channels+ Flagship overlay, EPG Timeline, Audio-Only & Sort state
  var epgViewMode = "list";
  var epgCatFilter = "";
  var surfCatFilter = "mix";
  var fsGuideCat = "";
  var favFirstMode = false;
  var screenOffActive = false;
  var fsOsdTimer = null;
  var volumeOsdTimer = null;

  // Features 1-11 state (ES5)
  var speedDials = {};
  var hiddenChannels = {};
  var customNames = {};
  var customTopList = [];
  var showHiddenMode = false;
  var showMyTopOnly = false;
  var channelPrefsEnabled = true;
  var channelPrefsMap = {};
  var channelMirrorLatency = {};
  var mirrorFailureMap = {};
  var mirrorPrecheckRunning = false;
  var adBreakMode = 0; // 0=off, 1=mute90, 2=mute120, 3=bounce120
  var adBreakEndsAt = 0;
  var adBreakOriginIdx = -1;
  var adBreakTimerId = null;
  var dualPipActive = false;
  var dualPipIdx = -1;
  var alarms = [];
  var nightModeCfg = { enabled: false, start: "23:00", end: "06:00", maxVol: 35 };
  var nightAppliedActive = false;
  var nightPrevSnapshot = null;
  var prewarmCache = {};
  var prewarmOrder = [];
  var LIVE_EVENT_RE = /\b(cricket|ipl|bpl|psl|t20|odi|test match|football|soccer|premier league|champions league|la liga|world cup|ufc|f1|grand prix|breaking|live match|semi[- ]?final|final)\b/i;

  // Anti-Buffer Fix + Features 3, 4, 7, 9, 10, 11, 14, 15, 16, 20, 23 (ES5)
  var antiBufferEnabled = true;
  var liveGuardEnabled = true;
  var bufferStallTimes = [];
  var liveEdgeLagSec = 0;
  var autoStepDownTried = false;
  var statsHudOpen = false;
  var statsHudTimer = null;
  var cornerClockEnabled = false;
  var watermarkClockEnabled = true;
  var tvSystemTimeUtc = 0;
  var tvSystemTimeReceivedAt = 0;
  var tvSystemTimeOffset = 0;
  var tvSystemTimeZone = "";
  var radarTickerEnabled = true;
  var themePreset = "crimson";
  var audioNormEnabled = false;
  var voiceBoostEnabled = false;
  var audioCtxRef = null;
  var audioSourceRef = null;
  var audioCompRef = null;
  var audioVoiceRef = null;
  var audioNormStatus = "Bypass";
  var channelSnaps = {};
  var consecFailMap = {};
  var screenOffDriftTimer = null;
  var screenOffDriftStep = 0;
  var idlePauseSince = 0;
  var idleSaverShown = false;

  function $(id) { return document.getElementById(id); }

  var frame = $("provider");
  var ytFrame = $("iptv-yt-frame");
  var wrap = $("player-wrap");
  var statusEl = $("status");
  var episodeVideo = $("episode-video");
  var video = $("iptv-video");
  var pip2Video = $("iptv-pip2-video");
  var iptvWrap = $("iptv-player-wrap");
  var core = window.AshikaIptvCore;
  var remote = window.AshikaRemote;
  var artwork = window.AshikaArtwork;

  function setStatus(message) { statusEl.textContent = message || ""; }

  function safeStore(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) {}
  }

  function readStore(key, fallback) {
    try {
      var value = localStorage.getItem(key);
      return value ? JSON.parse(value) : fallback;
    } catch (e) {
      return fallback;
    }
  }

  function pad2(n) {
    var s = String(Math.floor(Math.abs(n)));
    return s.length < 2 ? "0" + s : s;
  }

  function toggleClass(el, cls, force) {
    if (!el || !el.classList) return;
    if (force) el.classList.add(cls);
    else el.classList.remove(cls);
  }

  function formatTime(seconds) {
    if (!isFinite(seconds) || seconds < 0) return "0:00";
    var total = Math.floor(seconds);
    var h = Math.floor(total / 3600);
    var m = Math.floor((total % 3600) / 60);
    var s = total % 60;
    if (h > 0) return h + ":" + pad2(m) + ":" + pad2(s);
    return m + ":" + pad2(s);
  }

  function formatClock(ms) {
    var d = new Date(ms);
    return pad2(d.getHours()) + ":" + pad2(d.getMinutes());
  }

  function isHiddenAncestor(el) {
    var node = el;
    while (node && node.nodeType === 1) {
      if (node.hasAttribute && node.hasAttribute("hidden")) return true;
      node = node.parentElement;
    }
    return false;
  }

  function openExternalUrl(url) {
    if (!/^https?:\/\//i.test(url || "")) return;
    if (window.webOS && window.webOS.service && window.webOS.service.request) {
      try {
        window.webOS.service.request("luna://com.webos.applicationManager", {
          method: "launch",
          parameters: { id: "com.webos.app.browser", params: { target: url } },
          onFailure: function () {
            try { window.open(url, "_blank"); } catch (e) {}
          }
        });
        return;
      } catch (e) {}
    }
    try { window.open(url, "_blank"); } catch (e) {}
  }

  function openYouTubeOnTv(url) {
    var watchUrl = (core && core.buildYouTubeWatchUrl) ? core.buildYouTubeWatchUrl(url) : String(url || "");
    if (!/^https?:\/\//i.test(watchUrl)) return;
    if (window.webOS && window.webOS.service && window.webOS.service.request) {
      try {
        window.webOS.service.request("luna://com.webos.applicationManager", {
          method: "launch",
          parameters: { id: "youtube.leanback.v4", params: { contentTarget: watchUrl } },
          onFailure: function () {
            openExternalUrl(watchUrl);
          }
        });
        return;
      } catch (e) {}
    }
    openExternalUrl(watchUrl);
  }

  function currentViewName() {
    if ($("iptv-view").classList.contains("active")) return "iptv";
    if ($("settings-view").classList.contains("active")) return "settings";
    return "episodes";
  }

  function profileKey(base) {
    return "ashika.p." + activeProfile + "." + base;
  }

  function migrateLegacyProfileKeys() {
    var migrated = readStore("ashika.p.migrated", false);
    if (migrated) return;
    var legacyFavs = readStore("ashika.iptv.favorites", null);
    var legacyProg = readStore("ashika.progress", null);
    var legacyHist = readStore("ashika.history", null);
    var legacyLast = readStore("ashika.lastEpisode", null);
    if (legacyFavs && !readStore("ashika.p.home.favorites", null)) safeStore("ashika.p.home.favorites", legacyFavs);
    if (legacyProg && !readStore("ashika.p.home.progress", null)) safeStore("ashika.p.home.progress", legacyProg);
    if (legacyHist && !readStore("ashika.p.home.history", null)) safeStore("ashika.p.home.history", legacyHist);
    if (legacyLast && !readStore("ashika.p.home.lastEpisode", null)) safeStore("ashika.p.home.lastEpisode", legacyLast);
    safeStore("ashika.p.migrated", true);
  }

  function loadProfileState() {
    favorites = readStore(profileKey("favorites"), {});
    progressMap = readStore(profileKey("progress"), {});
    watchHistory = readStore(profileKey("history"), []);
    recentChannelUrls = readStore(profileKey("recentChannels"), []);
    if (!Array.isArray(recentChannelUrls)) recentChannelUrls = [];
    speedDials = readStore(profileKey("speedDials"), {}) || {};
    hiddenChannels = readStore(profileKey("hiddenChannels"), {}) || {};
    customNames = readStore(profileKey("customNames"), {}) || {};
    customTopList = readStore(profileKey("customTopList"), []);
    if (!Array.isArray(customTopList)) customTopList = [];
  }

  function updateV16Status(msg) {
    var el = $("v16-status");
    if (el) el.textContent = msg;
  }

  function applyPerfMode() {
    toggleClass(document.body, "perf-mode", perfMode);
  }

  function applyV16ToggleButtons() {
    if ($("perf-mode-btn")) {
      $("perf-mode-btn").textContent = "PERF MODE: " + (perfMode ? "ON" : "OFF");
      toggleClass($("perf-mode-btn"), "selected", perfMode);
    }
    if ($("low-buffer-btn")) {
      $("low-buffer-btn").textContent = "LOW-BUFFER: " + (lowBufferMode ? "ON" : "OFF");
      toggleClass($("low-buffer-btn"), "selected", lowBufferMode);
    }
    if ($("pip-enabled-btn")) {
      $("pip-enabled-btn").textContent = "CORNER PIP: " + (pipEnabled ? "ON" : "OFF");
      toggleClass($("pip-enabled-btn"), "selected", pipEnabled);
    }
    if ($("auto-refresh-btn")) {
      $("auto-refresh-btn").textContent = "AUTO-REFRESH: " + (autoRefreshPlaylists ? "ON" : "OFF");
      toggleClass($("auto-refresh-btn"), "selected", autoRefreshPlaylists);
    }
    if ($("hide-dead-btn")) {
      $("hide-dead-btn").textContent = "HIDE DEAD: " + (hideDeadChannels ? "ON" : "OFF");
      toggleClass($("hide-dead-btn"), "selected", hideDeadChannels);
    }
  }

  function applyStartupUi() {
    if ($("startup-mode-select")) $("startup-mode-select").value = startupMode;
    if ($("startup-channel-input")) $("startup-channel-input").value = String(startupChannelNum);
    if ($("startup-fullscreen-btn")) {
      $("startup-fullscreen-btn").textContent = "START FULLSCREEN: " + (startupFullscreen ? "ON" : "OFF");
      toggleClass($("startup-fullscreen-btn"), "selected", startupFullscreen);
    }
    if ($("auto-skip-btn")) {
      $("auto-skip-btn").textContent = "AUTO-SKIP DEAD: " + (autoSkipDead ? "ON" : "OFF");
      toggleClass($("auto-skip-btn"), "selected", autoSkipDead);
    }
  }

  function normalizeChannelKey(name) {
    return String(name || "")
      .toLowerCase()
      .replace(/\([^)]*\)|\[[^\]]*\]/g, " ")
      .replace(/\b(hd|fhd|sd|4k|uhd|backup|bdix|alt|mirror|server|live|tv|channel)\b/g, " ")
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
  }

  function rebuildChannelMirrorMap() {
    channelMirrorMap = {};
    for (var i = 0; i < channels.length; i++) {
      var ch = channels[i];
      if (!ch || !ch.url) continue;
      if (core.isYouTubeUrl && core.isYouTubeUrl(ch.url)) continue;
      var k = normalizeChannelKey(ch.name);
      if (!k) continue;
      if (!channelMirrorMap[k]) channelMirrorMap[k] = [];
      var exists = false;
      for (var j = 0; j < channelMirrorMap[k].length; j++) {
        if (channelMirrorMap[k][j].url === ch.url) { exists = true; break; }
      }
      if (!exists) channelMirrorMap[k].push({ index: i, url: ch.url, group: ch.group || "", name: ch.name || "" });
    }
    var keys = Object.keys(channelMirrorMap);
    for (var m = 0; m < keys.length; m++) {
      if (core.rankMirrors) channelMirrorMap[keys[m]] = core.rankMirrors(channelMirrorMap[keys[m]], channelMirrorLatency, mirrorFailureMap);
      else channelMirrorMap[keys[m]].sort(function (a, b) { return a.index - b.index; });
    }
  }

  function getMirrorsForChannel(ch) {
    if (!ch) return [];
    var k = normalizeChannelKey(ch.name);
    var list = k && channelMirrorMap[k] ? channelMirrorMap[k] : [];
    return list.length > 1 ? list : [];
  }

  function updateBackupButtonUi() {
    var btn = $("iptv-backup-btn");
    if (!btn) return;
    if (activeMirrorList.length > 1) {
      btn.hidden = false;
      btn.textContent = "↻ SOURCE " + (activeMirrorIdx + 1) + "/" + activeMirrorList.length;
    } else {
      btn.hidden = true;
    }
  }

  function switchToMirrorIndex(mirrorPos, reasonPrefix) {
    if (!activeMirrorList.length || selectedChannel < 0 || !channels[selectedChannel]) return false;
    var nextPos = mirrorPos % activeMirrorList.length;
    if (nextPos < 0) nextPos = 0;
    activeMirrorIdx = nextPos;
    var mirror = activeMirrorList[nextPos];
    reconnectAttempts = 0;
    updateBackupButtonUi();
    video.pause();
    video.removeAttribute("src");
    video.load();
    video.src = mirror.url;
    iptvWrap.classList.add("playing");
    probeHlsVariants(mirror.url, false);
    var chName = channels[selectedChannel].name || "channel";
    $("iptv-status").textContent = (reasonPrefix || "Switched to") + " source " + (nextPos + 1) + "/" + activeMirrorList.length + " (" + (mirror.group || "Live") + ") for " + chName + "…";
    try {
      var p = video.play();
      if (p && p.catch) p.catch(function () {});
    } catch (e) {}
    return true;
  }

  function pushRecentChannel(ch) {
    if (!ch || !ch.url) return;
    var key = core.stripQuery ? core.stripQuery(ch.url) : ch.url;
    var next = [key];
    for (var i = 0; i < recentChannelUrls.length; i++) {
      if (recentChannelUrls[i] !== key) next.push(recentChannelUrls[i]);
      if (next.length >= 15) break;
    }
    recentChannelUrls = next;
    safeStore(profileKey("recentChannels"), recentChannelUrls);
  }

  function loadBundledBdixEpg() {
    var compact = window.ASHIKA_BDIX_EPG;
    if (!compact || typeof compact !== "object") return 0;
    var keys = Object.keys(compact);
    var loaded = 0;
    for (var i = 0; i < keys.length; i++) {
      var id = keys[i];
      if (epgMap[id] && epgMap[id].length) continue;
      var rawArr = compact[id];
      if (!Array.isArray(rawArr) || !rawArr.length) continue;
      var expanded = [];
      for (var j = 0; j < rawArr.length; j++) {
        var item = rawArr[j];
        if (!Array.isArray(item) || item.length < 3) continue;
        expanded.push({ start: item[0] * 1000, stop: item[1] * 1000, title: item[2], desc: "" });
      }
      if (expanded.length) {
        epgMap[id] = expanded;
        loaded++;
      }
    }
    return loaded;
  }

  function parseLaunchParams(raw) {
    var source = raw;
    if (source === undefined || source === null || source === "") {
      try {
        if (window.PalmSystem && window.PalmSystem.launchParams) {
          source = window.PalmSystem.launchParams;
        }
      } catch (e) {
        return null;
      }
    }
    if (!source) return null;
    var parsed = source;
    if (typeof source === "string") {
      try {
        parsed = JSON.parse(source);
      } catch (e) {
        return null;
      }
    }
    if (!parsed || typeof parsed !== "object") return null;
    var out = {};
    if (parsed.autostart !== undefined) out.autostart = String(parsed.autostart).toLowerCase();
    if (parsed.mode !== undefined) out.mode = String(parsed.mode).toLowerCase();
    if (parsed.channel !== undefined) {
      var chNum = parseInt(parsed.channel, 10);
      if (isFinite(chNum) && chNum >= 1) out.channel = chNum;
    }
    if (parsed.fullscreen !== undefined) out.fullscreen = !!parsed.fullscreen;
    if (out.autostart === undefined && out.mode === undefined && out.channel === undefined && out.fullscreen === undefined) {
      return null;
    }
    return out;
  }

  function findLastChannelIndex() {
    if (!channels.length) return -1;
    if (lastChannelMeta && lastChannelMeta.url) {
      var targetBase = core.stripQuery ? core.stripQuery(lastChannelMeta.url) : lastChannelMeta.url;
      for (var i = 0; i < channels.length; i++) {
        var chBase = core.stripQuery ? core.stripQuery(channels[i].url) : channels[i].url;
        if (chBase === targetBase) return i;
      }
    }
    if (lastChannelMeta && typeof lastChannelMeta.index === "number" && lastChannelMeta.index >= 0 && lastChannelMeta.index < channels.length) {
      return lastChannelMeta.index;
    }
    return 0;
  }

  function applyStartupAutoPlay(overrideParams, forceRun) {
    if (!forceRun && startupAutoPlayed) return false;
    var mode = startupMode;
    var targetChNum = startupChannelNum;
    var useFs = startupFullscreen;

    if (overrideParams) {
      if (overrideParams.mode) {
        mode = overrideParams.mode;
      } else if (overrideParams.autostart === "live" || overrideParams.autostart === "iptv" || overrideParams.autostart === "channel") {
        mode = overrideParams.channel ? "first-channel" : "last-channel";
      } else if (overrideParams.autostart === "episode" || overrideParams.autostart === "last-episode") {
        mode = "last-episode";
      } else if (overrideParams.autostart === "off") {
        mode = "off";
      }
      if (overrideParams.channel && overrideParams.channel >= 1) {
        targetChNum = overrideParams.channel;
        if (!overrideParams.mode && !overrideParams.autostart) {
          mode = "first-channel";
        }
      }
      if (overrideParams.fullscreen !== undefined) {
        useFs = !!overrideParams.fullscreen;
      }
    }

    if (mode !== "last-channel" && mode !== "first-channel" && mode !== "last-episode") {
      return false;
    }

    if (mode === "last-episode") {
      if (!episodes.length) return false;
      startupAutoPlayed = true;
      var lastEp = readStore(profileKey("lastEpisode"), null);
      var epIdx = 0;
      var resumeSec = 0;
      if (lastEp && lastEp.number) {
        for (var e = 0; e < episodes.length; e++) {
          if (episodes[e].number === lastEp.number) {
            epIdx = e;
            if (!lastEp.watched && lastEp.time >= 15) resumeSec = lastEp.time;
            break;
          }
        }
      }
      showViewInternal("episodes");
      playEpisode(epIdx, resumeSec);
      if (useFs && !wrap.classList.contains("fullscreen")) {
        toggleFullscreen(wrap);
      }
      return true;
    }

    if (!channels.length) return false;
    startupAutoPlayed = true;
    var chIdx = mode === "last-channel" ? findLastChannelIndex() : Math.min(Math.max(0, targetChNum - 1), channels.length - 1);
    if (chIdx < 0 || chIdx >= channels.length) chIdx = 0;
    showViewInternal("iptv");
    playChannel(chIdx);
    if (useFs && !iptvWrap.classList.contains("fullscreen") && !isRestrictedGroup(channels[chIdx].group)) {
      toggleFullscreen(iptvWrap);
    }
    return true;
  }

  function switchProfile(profileId) {
    var next = PROFILE_LIST.indexOf(profileId) >= 0 ? profileId : "home";
    activeProfile = next;
    safeStore("ashika.activeProfile", activeProfile);
    if ($("profile-select")) $("profile-select").value = activeProfile;
    loadProfileState();
    renderEpisodes($("search").value);
    updateResumeBar();
    renderContinueRow();
    refreshGroups();
    renderQuickBar();
    renderSpeedDialGrid();
    populateChannelCustomizerSelect();
    updateCustomizerButtons();
    channelPage = 0;
    renderChannels();
    renderHistory();
    var msg = "Switched to " + activeProfile.toUpperCase() + " profile." + (activeProfile === "kids" ? " Sensitive groups auto-restricted." : "");
    setStatus(msg);
    updateV16Status(msg);
  }

  function clearPipClasses(viewEl, wrapEl) {
    if (viewEl) viewEl.classList.remove("pip-host");
    if (wrapEl) wrapEl.classList.remove("pip-docked");
  }

  function undockPlayer(which, pauseVideo) {
    if (which === "episode") {
      clearPipClasses($("episodes-view"), wrap);
      if (pauseVideo) {
        try { episodeVideo.pause(); } catch (e) {}
      }
      repaintVideoLayer(wrap);
    } else if (which === "iptv") {
      clearPipClasses($("iptv-view"), iptvWrap);
      if (pauseVideo) {
        try { video.pause(); } catch (e) {}
        if (iptvWrap.classList.contains("yt-active")) {
          resetYtFrame();
          iptvWrap.classList.remove("yt-active");
          if ($("iptv-open-yt")) $("iptv-open-yt").hidden = true;
        }
      }
      repaintVideoLayer(iptvWrap);
    }
  }

  function dockPlayer(which) {
    if (which === "episode") {
      if (wrap.classList.contains("fullscreen")) toggleFullscreen(wrap);
      undockPlayer("iptv", true);
      $("episodes-view").classList.add("pip-host");
      wrap.classList.add("pip-docked");
      if ($("episode-pip-title")) {
        $("episode-pip-title").textContent = (selected >= 0 && episodes[selected]) ? episodes[selected].title : "Episode";
      }
      repaintVideoLayer(wrap);
    } else if (which === "iptv") {
      if (iptvWrap.classList.contains("fullscreen")) toggleFullscreen(iptvWrap);
      undockPlayer("episode", true);
      $("iptv-view").classList.add("pip-host");
      iptvWrap.classList.add("pip-docked");
      if ($("iptv-pip-title")) {
        $("iptv-pip-title").textContent = (selectedChannel >= 0 && channels[selectedChannel]) ? channels[selectedChannel].name : "Live TV";
      }
      repaintVideoLayer(iptvWrap);
    }
  }

  function togglePipDock() {
    var cur = currentViewName();
    if (wrap.classList.contains("pip-docked")) {
      showViewInternal("episodes");
      return;
    }
    if (iptvWrap.classList.contains("pip-docked")) {
      showViewInternal("iptv");
      return;
    }
    if (cur === "episodes" && wrap.classList.contains("hls-active") && !episodeVideo.paused) {
      showViewInternal("iptv");
      return;
    }
    if (cur === "iptv" && iptvWrap.classList.contains("playing") && !video.paused) {
      showViewInternal("episodes");
      return;
    }
    setStatus("Play a video first, then switch tabs or press V for Corner Mini-Player.");
  }

  function showViewInternal(name) {
    var prev = currentViewName();
    var keepIptvPip = false;
    var keepEpisodePip = false;

    if (name !== "iptv") {
      if (pipEnabled && iptvWrap.classList.contains("playing") && !video.paused && (prev === "iptv" || iptvWrap.classList.contains("pip-docked"))) {
        keepIptvPip = true;
      } else {
        undockPlayer("iptv", true);
      }
      if (dualPipActive) stopDualPip();
    } else {
      undockPlayer("iptv", false);
    }

    if (name !== "episodes") {
      cancelCountdown();
      if (pipEnabled && wrap.classList.contains("hls-active") && !episodeVideo.paused && (prev === "episodes" || wrap.classList.contains("pip-docked"))) {
        keepEpisodePip = true;
      } else {
        undockPlayer("episode", true);
      }
    } else {
      undockPlayer("episode", false);
    }

    toggleClass($("episodes-view"), "active", name === "episodes");
    toggleClass($("iptv-view"), "active", name === "iptv");
    toggleClass($("settings-view"), "active", name === "settings");
    toggleClass($("tab-episodes"), "active", name === "episodes");
    toggleClass($("tab-iptv"), "active", name === "iptv");
    toggleClass($("tab-settings"), "active", name === "settings");

    if (keepIptvPip) dockPlayer("iptv");
    else if (keepEpisodePip) dockPlayer("episode");

    if (name === "settings") {
      renderDiagnostics();
      renderHistory();
    }
    if (name === "episodes") {
      renderContinueRow();
    }
  }

  function showView(name) {
    if (name === "settings" && pinConfig.enabled && pinConfig.lockSettings && !pinSessionUnlocked) {
      requestPin("Unlock Settings", function () {
        pinSessionUnlocked = true;
        showViewInternal("settings");
      });
      return;
    }
    showViewInternal(name);
  }

  // ---- PIN Parental Lock ----
  function isRestrictedGroup(groupName) {
    var g = String(groupName || "").toLowerCase();
    if (activeProfile === "kids") {
      var kidsKw = String(pinConfig.keywords || "adult,18+,locked") + ",xxx,nsfw,mature,horror";
      var kp = kidsKw.split(",");
      for (var k = 0; k < kp.length; k++) {
        var word = kp[k].trim().toLowerCase();
        if (word && g.indexOf(word) >= 0) return true;
      }
    }
    if (!pinConfig.enabled) return false;
    var parts = String(pinConfig.keywords || "adult,18+,locked").split(",");
    for (var i = 0; i < parts.length; i++) {
      var kw = parts[i].trim().toLowerCase();
      if (kw && g.indexOf(kw) >= 0) return true;
    }
    return false;
  }

  function updatePinDots() {
    var out = [];
    for (var i = 0; i < 4; i++) out.push(i < pinBuffer.length ? "●" : "○");
    $("pin-dots").textContent = out.join(" ");
  }

  function requestPin(title, onSuccess) {
    pinBuffer = "";
    pinCallback = onSuccess;
    $("pin-modal-title").textContent = title || "Enter 4-Digit PIN";
    $("pin-modal-msg").textContent = "Use your TV remote 0–9 keys or the buttons below.";
    updatePinDots();
    $("pin-modal").hidden = false;
  }

  function closePinModal() {
    pinBuffer = "";
    pinCallback = null;
    $("pin-modal").hidden = true;
  }

  function pushPinDigit(d) {
    if (pinBuffer.length >= 4) return;
    pinBuffer += String(d);
    updatePinDots();
    if (pinBuffer.length === 4) {
      if (core.hashPin(pinBuffer) === pinConfig.hash) {
        var cb = pinCallback;
        closePinModal();
        if (cb) cb();
      } else {
        $("pin-modal-msg").textContent = "Incorrect PIN. Try again.";
        pinBuffer = "";
        updatePinDots();
      }
    }
  }

  function updatePinButtons() {
    $("pin-lock-settings-btn").textContent = "LOCK SETTINGS: " + (pinConfig.lockSettings ? "ON" : "OFF");
    toggleClass($("pin-lock-settings-btn"), "selected", !!pinConfig.lockSettings);
    $("pin-keywords-input").value = pinConfig.keywords || "adult, 18+, locked";
    $("pin-status").textContent = pinConfig.enabled
      ? "PIN protection is ENABLED."
      : "PIN protection is disabled.";
  }

  // ---- Dimmer, Picture & Overscan ----
  function applyDimmer() {
    var ov = $("dimmer-overlay");
    if (dimmerLevel <= 0) {
      ov.hidden = true;
      ov.style.opacity = "0";
      $("dimmer-btn").textContent = "DIM: OFF";
    } else {
      ov.hidden = false;
      ov.style.opacity = String(dimmerLevel);
      $("dimmer-btn").textContent = dimmerLevel >= 0.9 ? "AUDIO" : "DIM " + Math.round(dimmerLevel * 100) + "%";
    }
    $("dimmer-select").value = String(dimmerLevel);
  }

  function cycleDimmer() {
    var idx = 0;
    for (var i = 0; i < DIMMER_LEVELS.length; i++) {
      if (Math.abs(DIMMER_LEVELS[i] - dimmerLevel) < 0.05) { idx = i; break; }
    }
    dimmerLevel = DIMMER_LEVELS[(idx + 1) % DIMMER_LEVELS.length];
    safeStore("ashika.dimmer", dimmerLevel);
    applyDimmer();
    setStatus(dimmerLevel > 0 ? "Night dimmer: " + Math.round(dimmerLevel * 100) + "%" : "Night dimmer off.");
  }

  function applyPictureMode() {
    [episodeVideo, video].forEach(function (v) {
      v.classList.remove("pic-normal", "pic-cinema", "pic-vivid", "pic-lowblue");
      v.classList.add("pic-" + pictureMode);
    });
    $("picture-btn").textContent = PICTURE_LABELS[pictureMode] || "NORMAL";
    $("picture-select").value = pictureMode;
  }

  function cyclePictureMode() {
    var idx = PICTURE_MODES.indexOf(pictureMode);
    pictureMode = PICTURE_MODES[(idx + 1) % PICTURE_MODES.length];
    safeStore("ashika.pictureMode", pictureMode);
    applyPictureMode();
    setStatus("Picture preset: " + PICTURE_LABELS[pictureMode]);
  }

  function applyAspectMode() {
    var mode = ASPECT_MODES[aspectIndex];
    [episodeVideo, video].forEach(function (v) {
      v.classList.remove("fit-contain", "fit-fill", "fit-cover");
      v.classList.add("fit-" + mode);
    });
    $("aspect-btn").textContent = ASPECT_LABELS[mode];
  }

  function cycleAspect() {
    aspectIndex = (aspectIndex + 1) % ASPECT_MODES.length;
    applyAspectMode();
    if (currentViewName() === "iptv" && selectedChannel >= 0 && channels[selectedChannel]) {
      saveChannelPrefs(channels[selectedChannel]);
    }
    setStatus("Video aspect ratio: " + ASPECT_LABELS[ASPECT_MODES[aspectIndex]]);
  }

  function toggleOverscan() {
    overscanOn = !overscanOn;
    $("overscan-frame").hidden = !overscanOn;
    $("overscan-toggle-btn").textContent = "5% SAFE AREA: " + (overscanOn ? "ON" : "OFF");
    toggleClass($("overscan-toggle-btn"), "selected", overscanOn);
  }

  // ---- External Subtitles (.srt / .vtt) ----
  function applySubtitlePrefs() {
    var ov = $("sub-overlay");
    ov.className = "sub-overlay sub-" + subPrefs.size + " sub-" + subPrefs.color + " sub-bg-" + subPrefs.bg;
    $("sub-size-select").value = subPrefs.size;
    $("sub-color-select").value = subPrefs.color;
    $("sub-bg-select").value = subPrefs.bg;
  }

  function formatOffset(sec) {
    var v = Math.round(sec || 0);
    var sign = v >= 0 ? "+" : "-";
    var abs = Math.abs(v);
    if (abs < 60) return sign + abs + "s";
    var m = Math.floor(abs / 60);
    var s = abs % 60;
    return sign + m + ":" + pad2(s);
  }

  function currentSubOffsetKey() {
    var ep = selected >= 0 && episodes[selected] ? episodes[selected] : null;
    var subPart = activeSubUrl || (ep && ep.subtitleUrl ? ep.subtitleUrl : "none");
    return (activeSeriesId || "s1") + "-" + (ep ? ep.number : "0") + "-" + subPart;
  }

  function findFirstDialogueStart(cues) {
    var i;
    var max = Math.min(cues.length, 15);
    for (i = 0; i < max; i++) {
      var cue = cues[i];
      var txt = String(cue.text || "").trim();
      var isCredit = /onubadmedia|www\.|https?:|অনুবাদ|সহযোগীতায়|সাবটাইটেল/i.test(txt) || /^\[[^\]]{1,24}\]$/.test(txt);
      var isLongBanner = i === 0 && (cue.end - cue.start) >= 25;
      if (!isCredit && !isLongBanner) return cue.start;
    }
    return cues.length ? cues[0].start : 0;
  }

  function isEpisodeYouTubeActive() {
    return wrap.classList.contains("active") && !wrap.classList.contains("hls-active");
  }

  function isIptvYouTubeActive() {
    return iptvWrap.classList.contains("yt-active");
  }

  function sendYtCommand(targetFrame, func, args) {
    try {
      if (targetFrame && targetFrame.contentWindow && targetFrame.contentWindow.postMessage) {
        targetFrame.contentWindow.postMessage(
          JSON.stringify({ event: "command", func: func, args: args || [] }),
          "*"
        );
      }
    } catch (e) {}
  }

  function updateEpisodeYtControlsUi() {
    if (!isEpisodeYouTubeActive()) return;
    var timeEl = $("episode-time");
    var seek = $("episode-seek");
    var playBtn = $("episode-play");
    if (timeEl) timeEl.textContent = formatTime(ytSubCurrentSec) + " / " + formatTime(ytDurationSec);
    if (seek && !seekingFlags.episode) {
      seek.value = ytDurationSec > 0 ? String(Math.round((ytSubCurrentSec / ytDurationSec) * 1000)) : "0";
    }
    if (playBtn) playBtn.textContent = ytSubPlaying ? "Ⅱ PAUSE" : "▶ PLAY";
  }

  function updateIptvYtControlsUi() {
    if (!isIptvYouTubeActive()) return;
    var timeEl = $("iptv-time");
    var seek = $("iptv-seek");
    var playBtn = $("iptv-play");
    if (timeEl) timeEl.textContent = formatTime(iptvYtCurrentSec) + " / " + formatTime(iptvYtDurationSec);
    if (seek && !seekingFlags.iptv) {
      seek.value = iptvYtDurationSec > 0 ? String(Math.round((iptvYtCurrentSec / iptvYtDurationSec) * 1000)) : "0";
    }
    if (playBtn) playBtn.textContent = iptvYtPlaying ? "Ⅱ PAUSE" : "▶ PLAY";
  }

  function updateSubtitleOffsetUi() {
    if ($("bn-sub-offset")) $("bn-sub-offset").textContent = formatOffset(subOffsetSec);
    if ($("bn-sub-toggle")) {
      $("bn-sub-toggle").textContent = "BN SUBS: " + (bnSubsEnabled ? "ON" : "OFF");
      toggleClass($("bn-sub-toggle"), "selected", bnSubsEnabled);
    }
    if ($("bn-sub-sync-btn")) {
      $("bn-sub-sync-btn").textContent = subManualRunning ? "Ⅱ SYNC" : "▶ SYNC";
      toggleClass($("bn-sub-sync-btn"), "selected", subManualRunning);
    }
  }

  function currentSubtitleClock() {
    if (wrap.classList.contains("hls-active")) return episodeVideo.currentTime || 0;
    return ytSubCurrentSec || 0;
  }

  function updateSubtitleOverlay(timeSec) {
    var ov = $("sub-overlay");
    if (!bnSubsEnabled || !subtitleCues.length) { ov.hidden = true; return; }
    var text = core.findActiveCue(subtitleCues, (timeSec || 0) + subOffsetSec);
    if (text) {
      ov.textContent = text;
      ov.hidden = false;
    } else {
      ov.hidden = true;
    }
  }

  function stopManualSubClock() {
    subManualRunning = false;
    if (subManualTimer) { clearInterval(subManualTimer); subManualTimer = null; }
    updateSubtitleOffsetUi();
  }

  function toggleManualSubClock() {
    if (subManualRunning) {
      stopManualSubClock();
      return;
    }
    subManualRunning = true;
    updateSubtitleOffsetUi();
    subManualTimer = setInterval(function () {
      if (!ytSubGotApi) ytSubCurrentSec += 0.5;
      updateSubtitleOverlay(currentSubtitleClock());
    }, 500);
  }

  function setSubtitleOffset(nextSec) {
    subOffsetSec = Math.max(-14400, Math.min(14400, Math.round(nextSec || 0)));
    var key = currentSubOffsetKey();
    if (key) {
      subOffsetsMap[key] = subOffsetSec;
      safeStore("ashika.subOffsets", subOffsetsMap);
    }
    updateSubtitleOffsetUi();
    updateSubtitleOverlay(currentSubtitleClock());
  }

  function nudgeSubtitleOffset(delta) {
    setSubtitleOffset((subOffsetSec || 0) + delta);
  }

  function syncFirstDialogueLine() {
    if (!subtitleCues.length) {
      setStatus("Load a Bangla subtitle file first.");
      return;
    }
    var firstStart = findFirstDialogueStart(subtitleCues);
    var nowSec = currentSubtitleClock();
    setSubtitleOffset(firstStart - nowSec);
    setStatus("Synced first Bangla line (" + formatTime(firstStart) + ") to " + formatTime(nowSec) + ".");
  }

  function loadSubtitleText(raw) {
    subtitleCues = core.parseSubtitles(raw || "");
    if (!subtitleCues.length) {
      $("sub-status").textContent = "No valid SRT/VTT cues found.";
      $("sub-overlay").hidden = true;
      return;
    }
    $("sub-status").textContent = "Loaded " + subtitleCues.length + " subtitle cues.";
    updateSubtitleOverlay(currentSubtitleClock());
  }

  function loadRemoteSubtitle(url, label) {
    activeSubUrl = url || "";
    var savedKey = currentSubOffsetKey();
    if (savedKey && typeof subOffsetsMap[savedKey] === "number") {
      subOffsetSec = subOffsetsMap[savedKey];
    } else {
      subOffsetSec = 0;
    }
    updateSubtitleOffsetUi();
    if (!url) {
      subtitleCues = [];
      $("sub-overlay").hidden = true;
      $("sub-status").textContent = "Bangla subtitles turned off.";
      return;
    }
    if (subtitleCache[url]) {
      loadSubtitleText(subtitleCache[url]);
      $("sub-status").textContent = "Loaded " + (label || "subtitles") + " (" + subtitleCues.length + " cues, cached).";
      if ($("bn-sub-select")) $("bn-sub-select").value = url;
      if ($("bn-sub-settings-select")) $("bn-sub-settings-select").value = url;
      return;
    }
    $("sub-status").textContent = "Downloading " + (label || "subtitles") + "…";
    var xhr = new XMLHttpRequest();
    xhr.open("GET", url, true);
    xhr.timeout = 12000;
    xhr.onload = function () {
      if ((xhr.status >= 200 && xhr.status < 300) || (xhr.status === 0 && xhr.responseText)) {
        subtitleCache[url] = xhr.responseText;
        loadSubtitleText(xhr.responseText);
        $("sub-status").textContent = "Loaded " + (label || "subtitles") + " (" + subtitleCues.length + " cues).";
        if ($("bn-sub-select")) $("bn-sub-select").value = url;
        if ($("bn-sub-settings-select")) $("bn-sub-settings-select").value = url;
      } else {
        $("sub-status").textContent = "Subtitle download failed (HTTP " + xhr.status + ").";
      }
    };
    xhr.onerror = function () { $("sub-status").textContent = "Could not download Bangla subtitle file (network/CORS)."; };
    xhr.ontimeout = function () { $("sub-status").textContent = "Subtitle download timed out."; };
    try { xhr.send(); } catch (e) {}
  }

  function populateBanglaSubtitleSelects() {
    var ids = ["bn-sub-select", "bn-sub-settings-select"];
    for (var s = 0; s < ids.length; s++) {
      var sel = $(ids[s]);
      if (!sel) continue;
      sel.innerHTML = "";
      var offOpt = document.createElement("option");
      offOpt.value = "";
      offOpt.textContent = s === 0 ? "Bangla Sub: Off" : "Pick Season 2 Bangla (.srt from GitHub)…";
      sel.appendChild(offOpt);
      for (var i = 0; i < BANGLA_SUB_EPISODES.length; i++) {
        var epNum = BANGLA_SUB_EPISODES[i];
        var p = pad2(epNum);
        var opt = document.createElement("option");
        opt.value = BANGLA_SUB_BASE_URL + "s02e" + p + "-bn.srt";
        opt.textContent = "S02E" + p + " Bangla";
        sel.appendChild(opt);
      }
    }
  }

  function pingYouTubeIframeApi(targetFrame) {
    var tf = targetFrame || frame;
    try {
      if (tf && tf.contentWindow && tf.contentWindow.postMessage) {
        tf.contentWindow.postMessage(JSON.stringify({ event: "listening", id: 1, channel: "widget" }), "*");
        tf.contentWindow.postMessage(JSON.stringify({ event: "command", func: "addEventListener", args: ["onStateChange"] }), "*");
      }
    } catch (e) {}
  }

  function startYouTubeSubtitlePolling() {
    ytSubCurrentSec = 0;
    ytDurationSec = 0;
    ytSubPlaying = false;
    ytSubGotApi = false;
    stopManualSubClock();
    if (ytListenTimer) { clearInterval(ytListenTimer); ytListenTimer = null; }
    var pings = 0;
    ytListenTimer = setInterval(function () {
      if (!wrap.classList.contains("active") || wrap.classList.contains("hls-active")) {
        clearInterval(ytListenTimer);
        ytListenTimer = null;
        return;
      }
      pings++;
      if (!ytSubGotApi && pings <= 15) pingYouTubeIframeApi(frame);
      if (ytSubPlaying || subManualRunning) {
        updateSubtitleOverlay(ytSubCurrentSec);
      }
      updateEpisodeYtControlsUi();
    }, 600);
  }

  function loadSubtitleUrl() {
    var url = $("sub-url-input").value.trim();
    if (!/^https?:\/\//i.test(url)) {
      $("sub-status").textContent = "Enter a valid HTTP/HTTPS subtitle URL.";
      return;
    }
    $("sub-status").textContent = "Downloading subtitles…";
    var xhr = new XMLHttpRequest();
    xhr.open("GET", url, true);
    xhr.timeout = 12000;
    xhr.onload = function () {
      if (xhr.status >= 200 && xhr.status < 300) {
        $("sub-paste-input").value = xhr.responseText;
        loadSubtitleText(xhr.responseText);
      } else {
        $("sub-status").textContent = "Subtitle server returned HTTP " + xhr.status + ".";
      }
    };
    xhr.onerror = function () { $("sub-status").textContent = "Subtitle download failed (CORS/network). Paste text instead."; };
    xhr.send();
  }

  function cycleAudioTrack() {
    var v = activeVideo();
    var audioTracks = v.audioTracks || [];
    if (audioTracks.length > 1) {
      var activeIdx = 0;
      for (var j = 0; j < audioTracks.length; j++) {
        if (audioTracks[j].enabled) { activeIdx = j; break; }
      }
      var nextIdx = (activeIdx + 1) % audioTracks.length;
      for (var k = 0; k < audioTracks.length; k++) {
        audioTracks[k].enabled = k === nextIdx;
      }
      var msg = "Audio track: " + (audioTracks[nextIdx].label || audioTracks[nextIdx].language || "Track " + (nextIdx + 1));
      if (currentViewName() === "iptv") $("iptv-status").textContent = msg;
      else setStatus(msg);
      return;
    }
    if (currentViewName() === "iptv" && activeMirrorList.length > 1) {
      switchToMirrorIndex((activeMirrorIdx + 1) % activeMirrorList.length, "Audio/Source switched");
      return;
    }
    var noAudioMsg = "Single audio track on this stream.";
    if (currentViewName() === "iptv") $("iptv-status").textContent = noAudioMsg;
    else setStatus(noAudioMsg);
  }

  function cycleCaptionTrack() {
    var v = activeVideo();
    var textTracks = v.textTracks || [];
    if (textTracks.length > 0) {
      currentTrackIndex = (currentTrackIndex + 1) % (textTracks.length + 1);
      for (var i = 0; i < textTracks.length; i++) {
        textTracks[i].mode = i === currentTrackIndex ? "showing" : "disabled";
      }
      var label = currentTrackIndex < textTracks.length
        ? "Captions: " + (textTracks[currentTrackIndex].label || textTracks[currentTrackIndex].language || "Track " + (currentTrackIndex + 1))
        : "Captions: Off";
      if (currentViewName() === "iptv") $("iptv-status").textContent = label;
      else setStatus(label);
      return;
    }
    if (subtitleCues.length) {
      var ov = $("sub-overlay");
      ov.hidden = !ov.hidden;
      setStatus(ov.hidden ? "External subtitles hidden." : "External subtitles shown.");
      return;
    }
    var noCapMsg = "No embedded CC captions on this stream.";
    if (currentViewName() === "iptv") $("iptv-status").textContent = noCapMsg;
    else setStatus(noCapMsg);
  }

  function cycleSubtitleOrAudioTrack() {
    var v = activeVideo();
    if ((v.textTracks && v.textTracks.length > 0) || subtitleCues.length) {
      cycleCaptionTrack();
      return;
    }
    cycleAudioTrack();
  }

  function updateScreenOffDrift() {
    var box = $("screen-off-drift");
    if (!box) return;
    screenOffDriftStep = (screenOffDriftStep + 1) % 6;
    var offsets = [
      "translate(0px, 0px)",
      "translate(38px, -22px)",
      "translate(-42px, 18px)",
      "translate(28px, 26px)",
      "translate(-32px, -28px)",
      "translate(14px, -12px)"
    ];
    box.style.transform = offsets[screenOffDriftStep];
    box.style.webkitTransform = offsets[screenOffDriftStep];
  }

  function setScreenOffMode(on, customMsg) {
    screenOffActive = !!on;
    var ov = $("screen-off-overlay");
    if (!ov) return;
    if (screenOffActive) {
      var titleEl = $("screen-off-title");
      var activeName = (currentViewName() === "iptv" && selectedChannel >= 0 && channels[selectedChannel])
        ? chDisplayName(channels[selectedChannel])
        : ((selected >= 0 && episodes[selected]) ? episodes[selected].title : "Live TV");
      if (titleEl) {
        titleEl.textContent = customMsg || ("Playing audio: " + activeName + " · Press any remote key or tap to wake screen");
      }
      updateTvClock();
      updateScreenOffDrift();
      if (screenOffDriftTimer) clearInterval(screenOffDriftTimer);
      screenOffDriftTimer = setInterval(function () {
        updateTvClock();
        updateScreenOffDrift();
      }, 7000);
      ov.hidden = false;
    } else {
      ov.hidden = true;
      idleSaverShown = false;
      idlePauseSince = 0;
      if (screenOffDriftTimer) { clearInterval(screenOffDriftTimer); screenOffDriftTimer = null; }
    }
  }

  // ---- Update Check (version.json) ----
  function checkForUpdates(announce) {
    var url = readStore("ashika.versionUrl", DEFAULT_VERSION_URL);
    if (!url || !/^https?:\/\//i.test(url)) return;
    if (announce) $("settings-status").textContent = "Checking for updates…";
    var xhr = new XMLHttpRequest();
    var sep = url.indexOf("?") >= 0 ? "&" : "?";
    xhr.open("GET", url + sep + "t=" + Date.now(), true);
    xhr.timeout = 8000;
    xhr.onload = function () {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          var info = JSON.parse(xhr.responseText);
          if (info && info.version && core.compareSemver(info.version, APP_VERSION) > 0) {
            updateDownloadUrl = info.downloadUrl || "";
            $("update-text").textContent = "Update v" + info.version + " available (installed v" + APP_VERSION + ").";
            $("update-banner").hidden = false;
            if (announce) $("settings-status").textContent = "New version v" + info.version + " available!";
            return;
          }
          if (announce) $("settings-status").textContent = "You are on the latest version (v" + APP_VERSION + ").";
        } catch (e) {
          if (announce) $("settings-status").textContent = "Could not parse version.json.";
        }
      } else if (announce) {
        $("settings-status").textContent = "Update check returned HTTP " + xhr.status + ".";
      }
    };
    xhr.onerror = function () {
      if (announce) $("settings-status").textContent = "Update server unreachable.";
    };
    try { xhr.send(); } catch (e) {}
  }

  // ---- Series / Language Pack Switcher ----
  function refreshSeriesSelector() {
    var sel = $("series-select");
    sel.innerHTML = "";
    var defaults = [
      { id: "urdu-s1", name: "Salahuddin Ayyubi · Urdu (S1)", url: readStore("ashika.remoteEpisodesUrl", DEFAULT_REMOTE_EPISODES_URL) },
      { id: "bangla-dub", name: "Salahuddin Ayyubi · Bangla Dub", url: DEFAULT_BANGLA_URL },
      { id: "s2-yt", name: "Salahuddin Ayyubi · Season 2 (YouTube)", url: "" }
    ];
    var all = defaults.concat(seriesPacks);
    for (var i = 0; i < all.length; i++) {
      var opt = document.createElement("option");
      opt.value = all[i].id;
      opt.textContent = all[i].name;
      sel.appendChild(opt);
    }
    sel.value = activeSeriesId;
  }

  function findSeriesPack(id) {
    if (id === "urdu-s1") return { id: "urdu-s1", name: "Urdu S1", url: readStore("ashika.remoteEpisodesUrl", DEFAULT_REMOTE_EPISODES_URL) };
    if (id === "bangla-dub") return { id: "bangla-dub", name: "Bangla Dub", url: DEFAULT_BANGLA_URL };
    if (id === "s2-yt") return { id: "s2-yt", name: "Season 2 (YouTube)", url: "" };
    for (var i = 0; i < seriesPacks.length; i++) {
      if (seriesPacks[i].id === id) return seriesPacks[i];
    }
    return null;
  }

  function switchSeriesPack(id) {
    activeSeriesId = id;
    safeStore("ashika.activeSeries", id);
    if (id === "s2-yt") {
      if (Array.isArray(window.ASHIKA_S2_YT_EPISODES) && window.ASHIKA_S2_YT_EPISODES.length) {
        applyEpisodesData(window.ASHIKA_S2_YT_EPISODES, "Season 2 YouTube");
        setStatus("Loaded " + window.ASHIKA_S2_YT_EPISODES.length + " Season 2 episodes from YouTube.");
      } else {
        setStatus("Season 2 YouTube pack not found.");
      }
      return;
    }
    if (id === "urdu-s1") {
      syncFromGitHub(true);
      return;
    }
    var pack = findSeriesPack(id);
    if (!pack || !pack.url) return;
    setStatus("Loading series pack: " + pack.name + "…");
    var xhr = new XMLHttpRequest();
    xhr.open("GET", pack.url, true);
    xhr.timeout = 10000;
    xhr.onload = function () {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          var parsed = JSON.parse(xhr.responseText);
          if (Array.isArray(parsed) && parsed.length) {
            applyEpisodesData(parsed, pack.name);
            setStatus("Loaded " + parsed.length + " episodes from " + pack.name + ".");
            return;
          }
        } catch (e) {}
      }
      setStatus("Pack '" + pack.name + "' is not published at that URL yet. Add a custom pack URL in Settings.");
    };
    xhr.onerror = function () {
      setStatus("Could not reach pack '" + pack.name + "'. Check URL in Settings.");
    };
    try { xhr.send(); } catch (e) {}
  }

  // ---- XMLTV EPG Guide ----
  function updateChannelEpgLine(ch) {
    var el = $("channel-epg");
    if (!ch || !ch.tvgId) { el.textContent = ""; return; }
    var nn = core.getNowNext(epgMap, ch.tvgId, Date.now());
    if (!nn.now && !nn.next) { el.textContent = ""; return; }
    var parts = [];
    if (nn.now) parts.push("Now: " + nn.now.title + " (" + formatClock(nn.now.start) + "–" + formatClock(nn.now.stop) + ")");
    if (nn.next) parts.push("Next: " + nn.next.title + " (" + formatClock(nn.next.start) + ")");
    el.textContent = parts.join("  ·  ");
  }

  function findChannelIndexByTvgId(tvgId) {
    if (!tvgId) return -1;
    var target = String(tvgId).toLowerCase();
    for (var i = 0; i < channels.length; i++) {
      if (channels[i] && channels[i].tvgId && String(channels[i].tvgId).toLowerCase() === target) {
        return i;
      }
    }
    return -1;
  }

  function hasReminderFor(tvgId, startMs) {
    for (var i = 0; i < reminders.length; i++) {
      if (reminders[i].tvgId === tvgId && reminders[i].startMs === startMs) return true;
    }
    return false;
  }

  function toggleReminder(tvgId, chName, show) {
    if (!tvgId || !show || !show.start) return;
    var existingIdx = -1;
    for (var i = 0; i < reminders.length; i++) {
      if (reminders[i].tvgId === tvgId && reminders[i].startMs === show.start) {
        existingIdx = i;
        break;
      }
    }
    if (existingIdx >= 0) {
      reminders.splice(existingIdx, 1);
      safeStore("ashika.reminders", reminders);
      $("iptv-status").textContent = "Reminder removed: " + (show.title || chName);
    } else {
      reminders.push({
        tvgId: tvgId,
        channelName: chName || tvgId,
        title: show.title || "Upcoming show",
        startMs: show.start,
        notified: false
      });
      safeStore("ashika.reminders", reminders);
      $("iptv-status").textContent = "Reminder set for " + (show.title || "show") + " at " + formatClock(show.start) + ".";
    }
    renderEpgModal();
  }

  function checkDueReminders() {
    var now = Date.now();
    var changed = false;
    var kept = [];
    for (var i = 0; i < reminders.length; i++) {
      var r = reminders[i];
      if (!r || !r.startMs || (now - r.startMs) > 600000) {
        changed = true;
        continue;
      }
      if (!r.notified && r.startMs - now <= 60000) {
        r.notified = true;
        changed = true;
        activeReminder = r;
        var toast = $("reminder-toast");
        if (toast) {
          if ($("reminder-toast-title")) $("reminder-toast-title").textContent = r.title || "Show starting soon";
          if ($("reminder-toast-meta")) $("reminder-toast-meta").textContent = (r.channelName || r.tvgId) + " · " + formatClock(r.startMs);
          toast.hidden = false;
        }
      }
      kept.push(r);
    }
    if (changed) {
      reminders = kept;
      safeStore("ashika.reminders", reminders);
    }
  }

  function isLiveEventShow(ch, nowMs) {
    if (!ch) return false;
    var nn = ch.tvgId ? core.getNowNext(epgMap, ch.tvgId, nowMs || Date.now()) : { now: null };
    var hay = (chDisplayName(ch) + " " + (ch.group || "") + " " + (nn.now ? nn.now.title : "")).toLowerCase();
    return LIVE_EVENT_RE.test(hay);
  }

  function renderEpgCategoryBar() {
    var bar = $("epg-cat-bar");
    if (!bar) return;
    bar.innerHTML = "";
    var cats = [
      { id: "", label: "All" },
      { id: "__radar", label: "⚡ Live Matches" },
      { id: "__favs", label: "★ Favs" },
      { id: "__mytop", label: "★ My Top 20" },
      { id: "Bangladesh", label: "Bangladesh" },
      { id: "Pakistani", label: "Pakistani" },
      { id: "Indian Bangla", label: "Indian Bangla" },
      { id: "Sports", label: "Sports" },
      { id: "Indian Entertainment", label: "Entertainment" },
      { id: "Indian Movies", label: "Movies" },
      { id: "Indian Music", label: "Music" },
      { id: "Kids", label: "Kids" },
      { id: "Documentaries", label: "Docs" },
      { id: "Religious", label: "Religious" }
    ];
    for (var i = 0; i < cats.length; i++) {
      (function (cat) {
        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "epg-cat-btn" + (epgCatFilter === cat.id ? " selected" : "");
        btn.textContent = cat.label;
        btn.addEventListener("click", function () {
          epgCatFilter = cat.id;
          renderEpgModal();
        });
        bar.appendChild(btn);
      })(cats[i]);
    }
  }

  function renderEpgModal() {
    var grid = $("epg-grid");
    grid.innerHTML = "";
    renderEpgCategoryBar();
    if ($("epg-mode-list")) toggleClass($("epg-mode-list"), "selected", epgViewMode === "list");
    if ($("epg-mode-timeline")) toggleClass($("epg-mode-timeline"), "selected", epgViewMode === "timeline");

    var coverageEl = $("epg-coverage-summary");
    if (coverageEl && core.getEpgCoverage) {
      var coverage = core.getEpgCoverage(channels, epgMap);
      coverageEl.textContent = "EPG coverage: " + coverage.matched + "/" + coverage.total + " playlist rows (" + coverage.percent.toFixed(1) + "%). " +
        coverage.missing + " channel IDs have no guide data; " + coverage.withoutId + " channels have no tvg-id. Only verified mappings are counted.";
    }
    var keys = Object.keys(epgMap);
    if (!keys.length) {
      var empty = document.createElement("p");
      empty.className = "empty";
      empty.textContent = "No XMLTV EPG guide loaded yet. Go to Settings → XMLTV EPG Guide Source to load a guide.xml URL or paste XMLTV text.";
      grid.appendChild(empty);
      return;
    }
    var q = $("epg-search") ? String($("epg-search").value || "").toLowerCase().trim() : "";
    var now = Date.now();
    var rows = [];
    var sortedKeys = keys.slice().sort();
    for (var k = 0; k < sortedKeys.length; k++) {
      var tvgId = sortedKeys[k];
      var nn = core.getNowNext(epgMap, tvgId, now);
      var chIdx = findChannelIndexByTvgId(tvgId);
      var ch = chIdx >= 0 && channels[chIdx] ? channels[chIdx] : null;
      var chName = ch ? chDisplayName(ch) : tvgId;
      if (epgCatFilter === "__favs") {
        if (!ch || !isFav(ch)) continue;
      } else if (epgCatFilter === "__mytop") {
        if (!ch || !isMyTop(ch)) continue;
      } else if (epgCatFilter === "__radar") {
        var epgLive = nn.now && LIVE_EVENT_RE.test(nn.now.title || "");
        if (!epgLive && !(ch && isLiveEventShow(ch, now))) continue;
      } else if (epgCatFilter) {
        if (!ch || (ch.group || "") !== epgCatFilter) continue;
      }
      var hay = (tvgId + " " + chName + " " + (ch && ch.group ? ch.group : "") + " " + (nn.now ? nn.now.title : "") + " " + (nn.next ? nn.next.title : "")).toLowerCase();
      if (q && hay.indexOf(q) < 0) continue;
      rows.push({ tvgId: tvgId, nn: nn, chIdx: chIdx, chName: chName, list: epgMap[tvgId] || [] });
      if (rows.length >= 120) break;
    }

    if (!rows.length) {
      var none = document.createElement("p");
      none.className = "empty";
      none.textContent = "No programs or channels match \"" + q + "\".";
      grid.appendChild(none);
      return;
    }

    if (epgViewMode === "timeline") {
      var winStart = now - 15 * 60000;
      var winSpan = 180 * 60000;
      var tlHead = document.createElement("div");
      tlHead.className = "epg-tl-head";
      var headCh = document.createElement("div");
      headCh.className = "epg-tl-ch-col";
      headCh.textContent = "Channel (" + rows.length + ")";
      var headTrack = document.createElement("div");
      headTrack.className = "epg-tl-track-head";
      for (var t = 0; t < 6; t++) {
        var tick = document.createElement("span");
        tick.className = "epg-tl-tick";
        tick.textContent = t === 0 ? "Now" : formatClock(winStart + t * 30 * 60000);
        headTrack.appendChild(tick);
      }
      tlHead.appendChild(headCh);
      tlHead.appendChild(headTrack);
      grid.appendChild(tlHead);

      var nowLeftPct = Math.max(0, Math.min(100, ((now - winStart) / winSpan) * 100));
      for (var r = 0; r < rows.length; r++) {
        (function (entry) {
          var rowEl = document.createElement("div");
          rowEl.className = "epg-tl-row";
          var chBtn = document.createElement("button");
          chBtn.type = "button";
          chBtn.className = "epg-tl-ch-col epg-tl-ch-btn";
          chBtn.textContent = (entry.chIdx >= 0 ? (pad3(entry.chIdx + 1) + " ") : "") + entry.chName;
          if (entry.chIdx >= 0) {
            chBtn.addEventListener("click", function () {
              $("epg-modal").hidden = true;
              showViewInternal("iptv");
              playChannel(entry.chIdx);
            });
          } else {
            chBtn.disabled = true;
          }
          var track = document.createElement("div");
          track.className = "epg-tl-track";
          var nowLine = document.createElement("span");
          nowLine.className = "epg-tl-now-line";
          nowLine.style.left = nowLeftPct + "%";
          track.appendChild(nowLine);

          var items = entry.list;
          for (var p = 0; p < items.length; p++) {
            var prog = items[p];
            if (!prog || prog.stop <= winStart || prog.start >= winStart + winSpan) continue;
            var s = Math.max(winStart, prog.start);
            var e = Math.min(winStart + winSpan, prog.stop);
            var leftPct = ((s - winStart) / winSpan) * 100;
            var widthPct = Math.max(6, ((e - s) / winSpan) * 100);
            var isNow = prog.start <= now && prog.stop > now;
            var isRem = !isNow && prog.start > now && hasReminderFor(entry.tvgId, prog.start);
            var slot = document.createElement("button");
            slot.type = "button";
            slot.className = "epg-tl-slot" + (isNow ? " now" : "") + (isRem ? " reminded" : "");
            slot.style.left = leftPct + "%";
            slot.style.width = widthPct + "%";
            slot.title = prog.title + " (" + formatClock(prog.start) + "–" + formatClock(prog.stop) + ")";
            slot.textContent = (isRem ? "🔔 " : "") + prog.title;
            (function (progItem, liveNow) {
              slot.addEventListener("click", function () {
                if (liveNow && entry.chIdx >= 0) {
                  $("epg-modal").hidden = true;
                  showViewInternal("iptv");
                  playChannel(entry.chIdx);
                } else if (progItem.start > now) {
                  toggleReminder(entry.tvgId, entry.chName, progItem);
                } else if (entry.chIdx >= 0 && core.buildCatchupUrl && core.buildCatchupUrl(channels[entry.chIdx], progItem.start, progItem.stop, Date.now())) {
                  startCatchupPlayback(entry.chIdx, progItem);
                }
              });
            })(prog, isNow);
            track.appendChild(slot);
          }

          rowEl.appendChild(chBtn);
          rowEl.appendChild(track);
          grid.appendChild(rowEl);
        })(rows[r]);
      }
      return;
    }

    for (var idx = 0; idx < rows.length; idx++) {
      var entryRow = rows[idx];
      var row = document.createElement("div");
      row.className = "epg-row";
      var info = document.createElement("div");
      info.className = "epg-row-info";
      var h = document.createElement("strong");
      h.textContent = (entryRow.chIdx >= 0 ? (pad3(entryRow.chIdx + 1) + " · " + entryRow.chName) : entryRow.tvgId);
      var line1 = document.createElement("span");
      line1.textContent = entryRow.nn.now
        ? "NOW: " + entryRow.nn.now.title + " (" + formatClock(entryRow.nn.now.start) + "–" + formatClock(entryRow.nn.now.stop) + ")"
        : "NOW: No current listing";
      var line2 = document.createElement("span");
      line2.textContent = entryRow.nn.next
        ? "NEXT: " + entryRow.nn.next.title + " (" + formatClock(entryRow.nn.next.start) + ")"
        : "NEXT: —";
      info.appendChild(h);
      info.appendChild(line1);
      info.appendChild(line2);
      row.appendChild(info);

      var actions = document.createElement("div");
      actions.className = "epg-row-actions";
      if (entryRow.chIdx >= 0) {
        (function (targetIdx) {
          var watchBtn = document.createElement("button");
          watchBtn.type = "button";
          watchBtn.className = "control primary";
          watchBtn.textContent = "WATCH";
          watchBtn.addEventListener("click", function () {
            $("epg-modal").hidden = true;
            showViewInternal("iptv");
            playChannel(targetIdx);
          });
          actions.appendChild(watchBtn);
        })(entryRow.chIdx);
      }
      if (entryRow.chIdx >= 0 && core.buildCatchupUrl) {
        var catchupChannel = channels[entryRow.chIdx];
        var latestEnded = null;
        for (var cp = 0; cp < entryRow.list.length; cp++) {
          if (entryRow.list[cp] && entryRow.list[cp].stop <= now &&
              (!latestEnded || entryRow.list[cp].stop > latestEnded.stop)) latestEnded = entryRow.list[cp];
        }
        if (latestEnded && core.buildCatchupUrl(catchupChannel, latestEnded.start, latestEnded.stop, now)) {
          (function (targetIdx, show) {
            var catchBtn = document.createElement("button");
            catchBtn.type = "button";
            catchBtn.className = "control";
            catchBtn.textContent = "↶ CATCH UP";
            catchBtn.title = "Replay " + (show.title || "the previous programme") + " using the playlist provider's catch-up support";
            catchBtn.addEventListener("click", function () {
              $("epg-modal").hidden = true;
              showViewInternal("iptv");
              startCatchupPlayback(targetIdx, show);
            });
            actions.appendChild(catchBtn);
          })(entryRow.chIdx, latestEnded);
        }
      }
      if (entryRow.nn.next && entryRow.nn.next.start > now) {
        (function (idStr, nameStr, nextShow) {
          var isReminded = hasReminderFor(idStr, nextShow.start);
          var remBtn = document.createElement("button");
          remBtn.type = "button";
          remBtn.className = "control" + (isReminded ? " selected" : "");
          remBtn.textContent = isReminded ? "REMINDED" : "🔔 REMIND";
          remBtn.addEventListener("click", function () {
            toggleReminder(idStr, nameStr, nextShow);
          });
          actions.appendChild(remBtn);
        })(entryRow.tvgId, entryRow.chName, entryRow.nn.next);
      }
      row.appendChild(actions);
      grid.appendChild(row);
    }
  }

  function startCatchupPlayback(index, programme) {
    var ch = channels[index];
    var url = ch && programme && core.buildCatchupUrl
      ? core.buildCatchupUrl(ch, programme.start, programme.stop, Date.now())
      : "";
    if (!url) {
      $("iptv-status").textContent = "Catch-up is unavailable for this channel or programme.";
      return;
    }
    function beginCatchup() {
      startChannelPlayback(index);
      video.pause();
      video.removeAttribute("src");
      video.load();
      video.src = url;
      iptvWrap.classList.add("playing");
      probeHlsVariants(url, false);
      $("channel-title").textContent = chDisplayName(ch) + " · CATCH-UP";
      $("channel-subtitle").textContent = programme.title + " · " + formatClock(programme.start) + "–" + formatClock(programme.stop);
      $("iptv-status").textContent = "Replaying " + (programme.title || "previous programme") + "…";
      try {
        var p = video.play();
        if (p && p.catch) p.catch(function () {
          $("iptv-status").textContent = "Catch-up stream could not start. The provider may have expired this replay link.";
        });
      } catch (e) {
        $("iptv-status").textContent = "Catch-up stream could not start.";
      }
    }
    if (isRestrictedGroup(ch.group)) requestPin("Unlock " + (ch.group || "Channel"), beginCatchup);
    else beginCatchup();
  }

  function openEpgModal() {
    renderEpgModal();
    $("epg-modal").hidden = false;
  }

  function applyXmltvText(xmlText) {
    var parsed = core.parseXmltv(xmlText || "");
    var count = Object.keys(parsed).length;
    if (!count) {
      $("epg-status").textContent = "No <programme> entries found in XMLTV text.";
      return;
    }
    epgMap = parsed;
    safeStore("ashika.epgCache", epgMap);
    $("epg-status").textContent = "Loaded EPG schedule for " + count + " channel IDs.";
    if (selectedChannel >= 0 && channels[selectedChannel]) {
      updateChannelEpgLine(channels[selectedChannel]);
    }
    renderChannels();
  }

  function loadXmltvUrl() {
    var url = $("epg-url-input").value.trim();
    if (!/^https?:\/\//i.test(url)) {
      $("epg-status").textContent = "Enter a valid HTTP/HTTPS XMLTV URL.";
      return;
    }
    $("epg-status").textContent = "Downloading XMLTV guide…";
    var xhr = new XMLHttpRequest();
    xhr.open("GET", url, true);
    xhr.timeout = 20000;
    xhr.onload = function () {
      if (xhr.status >= 200 && xhr.status < 300) {
        applyXmltvText(xhr.responseText);
      } else {
        $("epg-status").textContent = "EPG server returned HTTP " + xhr.status + ".";
      }
    };
    xhr.onerror = function () {
      $("epg-status").textContent = "Could not load XMLTV (CORS/network). Paste XML text instead.";
    };
    xhr.send();
  }

  // ---- Auto-Update Channels & EPG Guide (ES5 / Chromium 68 safe) ----
  function formatAutoUpdateTime(ms) {
    if (!ms || !isFinite(ms)) return "never";
    var d = new Date(ms);
    return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate()) +
      " " + pad2(d.getHours()) + ":" + pad2(d.getMinutes());
  }

  function applyAutoUpdateUi() {
    if ($("auto-ch-url-input")) $("auto-ch-url-input").value = autoUpdateCfg.channelUrl || "";
    if ($("auto-epg-url-input")) $("auto-epg-url-input").value = autoUpdateCfg.epgUrl || "";
    if ($("auto-studio-url-input")) $("auto-studio-url-input").value = autoUpdateCfg.studioUrl || "";
    if ($("auto-update-interval")) $("auto-update-interval").value = String(autoUpdateCfg.intervalHours || 0);
    if ($("auto-update-status")) {
      var sched = autoUpdateCfg.intervalHours > 0 ? ("Every " + autoUpdateCfg.intervalHours + "h") : "Off";
      var lastTxt = autoUpdateCfg.lastRunAt ? ("Last updated " + formatAutoUpdateTime(autoUpdateCfg.lastRunAt)) : "Not updated yet";
      $("auto-update-status").textContent = "Schedule: " + sched + " · " + lastTxt + ".";
    }
  }

  function saveAutoUpdatePrefs() {
    var chUrl = $("auto-ch-url-input") ? $("auto-ch-url-input").value.trim() : autoUpdateCfg.channelUrl;
    var epgUrl = $("auto-epg-url-input") ? $("auto-epg-url-input").value.trim() : autoUpdateCfg.epgUrl;
    var studioUrl = $("auto-studio-url-input") ? $("auto-studio-url-input").value.trim().replace(/\/+$/, "") : autoUpdateCfg.studioUrl;
    var intervalVal = $("auto-update-interval") ? parseInt($("auto-update-interval").value, 10) : autoUpdateCfg.intervalHours;
    if (chUrl && !/^https?:\/\//i.test(chUrl)) {
      if ($("auto-update-status")) $("auto-update-status").textContent = "Channel URL must start with http:// or https://";
      return false;
    }
    if (epgUrl && !/^https?:\/\//i.test(epgUrl)) {
      if ($("auto-update-status")) $("auto-update-status").textContent = "EPG URL must start with http:// or https://";
      return false;
    }
    if (studioUrl && !/^https?:\/\//i.test(studioUrl)) {
      if ($("auto-update-status")) $("auto-update-status").textContent = "Studio Sync Server must start with http:// or https://";
      return false;
    }
    if (intervalVal !== 0 && intervalVal !== 6 && intervalVal !== 12 && intervalVal !== 24) intervalVal = 12;
    autoUpdateCfg.channelUrl = chUrl;
    autoUpdateCfg.epgUrl = epgUrl;
    autoUpdateCfg.studioUrl = studioUrl;
    autoUpdateCfg.intervalHours = intervalVal;
    safeStore("ashika.autoUpdate", autoUpdateCfg);
    applyAutoUpdateUi();
    return true;
  }

  function mergeCompactEpg(compact) {
    if (!compact || typeof compact !== "object") return 0;
    var keys = Object.keys(compact);
    var updated = 0;
    for (var i = 0; i < keys.length; i++) {
      var id = keys[i];
      var rawArr = compact[id];
      if (!Array.isArray(rawArr) || !rawArr.length) continue;
      var expanded = [];
      for (var j = 0; j < rawArr.length; j++) {
        var item = rawArr[j];
        if (!Array.isArray(item) || item.length < 3) continue;
        expanded.push({ start: item[0] * 1000, stop: item[1] * 1000, title: String(item[2] || ""), desc: "" });
      }
      if (expanded.length) {
        epgMap[id] = expanded;
        updated++;
      }
    }
    if (updated > 0) {
      safeStore("ashika.epgCache", epgMap);
      if ($("epg-status")) $("epg-status").textContent = "Auto-updated EPG guide (" + Object.keys(epgMap).length + " channel IDs).";
      if (selectedChannel >= 0 && channels[selectedChannel]) {
        updateChannelEpgLine(channels[selectedChannel]);
      }
      renderChannels();
    }
    return updated;
  }

  function applyFreshAutoChannels(list) {
    if (!Array.isArray(list) || !list.length) return 0;
    window.ASHIKA_BDIX_CHANNELS = list.slice();
    refreshPlaylistSelector();
    if (activePlaylistId === "bdix-iptv") {
      var currentUrl = (selectedChannel >= 0 && channels[selectedChannel]) ? channels[selectedChannel].url : "";
      channels = list.slice();
      if (currentUrl) {
        var foundIdx = -1;
        for (var i = 0; i < channels.length; i++) {
          if (channels[i] && channels[i].url === currentUrl) { foundIdx = i; break; }
        }
        selectedChannel = foundIdx;
      }
      refreshGroups();
      renderQuickBar();
      renderChannels();
    }
    return list.length;
  }

  function runTvAutoUpdate(announce) {
    if (autoUpdateRunning) {
      if (announce && $("auto-update-status")) $("auto-update-status").textContent = "Update already running…";
      return;
    }
    autoUpdateRunning = true;
    var notes = [];
    var pending = 0;

    function finishOne(msg) {
      if (msg) notes.push(msg);
      pending--;
      if (pending <= 0) {
        autoUpdateRunning = false;
        autoUpdateCfg.lastRunAt = Date.now();
        safeStore("ashika.autoUpdate", autoUpdateCfg);
        var summary = notes.length ? notes.join(" · ") : "Auto-update finished.";
        if ($("auto-update-status")) $("auto-update-status").textContent = summary;
        if (announce && typeof setStatus === "function") setStatus(summary);
      }
    }

    if ($("auto-update-status")) $("auto-update-status").textContent = "Updating channels & EPG guide…";

    var studioBase = (autoUpdateCfg.studioUrl || "").trim().replace(/\/+$/, "");
    if (/^https?:\/\//i.test(studioBase)) {
      pending = 2;
      var chXhr = new XMLHttpRequest();
      chXhr.open("GET", studioBase + "/api/channels-compact?t=" + Date.now(), true);
      chXhr.timeout = 20000;
      chXhr.onload = function () {
        if (chXhr.status >= 200 && chXhr.status < 300) {
          try {
            var chData = JSON.parse(chXhr.responseText);
            var nCh = applyFreshAutoChannels(chData && chData.channels ? chData.channels : []);
            finishOne(nCh ? ("Channels: " + nCh + " (Studio)") : "Channels: empty response");
          } catch (e) {
            finishOne("Channels: bad JSON");
          }
        } else {
          finishOne("Channels HTTP " + chXhr.status);
        }
      };
      chXhr.onerror = function () { finishOne("Channels: Studio unreachable"); };
      chXhr.ontimeout = chXhr.onerror;
      try { chXhr.send(); } catch (e) { finishOne("Channels: request failed"); }

      var epgXhr = new XMLHttpRequest();
      epgXhr.open("GET", studioBase + "/api/epg-compact?t=" + Date.now(), true);
      epgXhr.timeout = 20000;
      epgXhr.onload = function () {
        if (epgXhr.status >= 200 && epgXhr.status < 300) {
          try {
            var epgData = JSON.parse(epgXhr.responseText);
            var nEpg = mergeCompactEpg(epgData && epgData.epg ? epgData.epg : null);
            finishOne(nEpg ? ("EPG: " + nEpg + " channels (Studio)") : "EPG: no entries");
          } catch (e) {
            finishOne("EPG: bad JSON");
          }
        } else {
          finishOne("EPG HTTP " + epgXhr.status);
        }
      };
      epgXhr.onerror = function () { finishOne("EPG: Studio unreachable"); };
      epgXhr.ontimeout = epgXhr.onerror;
      try { epgXhr.send(); } catch (e) { finishOne("EPG: request failed"); }
      return;
    }

    var chUrl = (autoUpdateCfg.channelUrl || "").trim();
    var epgUrl = (autoUpdateCfg.epgUrl || "").trim();
    var hasCh = /^https?:\/\//i.test(chUrl);
    var hasEpg = /^https?:\/\//i.test(epgUrl);
    if (!hasCh && !hasEpg) {
      autoUpdateRunning = false;
      if ($("auto-update-status")) $("auto-update-status").textContent = "Add a Channel M3U URL, EPG URL, or Studio Sync Server.";
      return;
    }
    pending = (hasCh ? 1 : 0) + (hasEpg ? 1 : 0);

    if (hasCh) {
      var sep = chUrl.indexOf("?") >= 0 ? "&" : "?";
      var xhrCh = new XMLHttpRequest();
      xhrCh.open("GET", core.normalizePlaylistUrl(chUrl) + sep + "t=" + Date.now(), true);
      xhrCh.timeout = 20000;
      xhrCh.onload = function () {
        if ((xhrCh.status >= 200 && xhrCh.status < 300) || (xhrCh.status === 0 && xhrCh.responseText)) {
          var fresh = filterHlsChannels(core.parseM3U(xhrCh.responseText));
          if (fresh.length > 0) {
            applyFreshAutoChannels(fresh);
            finishOne("Channels: " + fresh.length + " updated");
            return;
          }
          finishOne("Channels: no HLS streams found");
        } else {
          finishOne("Channels HTTP " + xhrCh.status);
        }
      };
      xhrCh.onerror = function () { finishOne("Channels: offline/CORS"); };
      xhrCh.ontimeout = xhrCh.onerror;
      try { xhrCh.send(); } catch (e) { finishOne("Channels: request failed"); }
    }

    if (hasEpg) {
      if (/\.gz(\?|#|$)/i.test(epgUrl)) {
        finishOne("EPG (.xml.gz): set Studio Sync Server URL for TV decompression");
      } else {
        var eSep = epgUrl.indexOf("?") >= 0 ? "&" : "?";
        var xhrEpg = new XMLHttpRequest();
        xhrEpg.open("GET", epgUrl + eSep + "t=" + Date.now(), true);
        xhrEpg.timeout = 20000;
        xhrEpg.onload = function () {
          if (xhrEpg.status >= 200 && xhrEpg.status < 300) {
            var body = String(xhrEpg.responseText || "").trim();
            if (body.charAt(0) === "{") {
              try {
                var parsedJson = JSON.parse(body);
                var countJson = mergeCompactEpg(parsedJson && parsedJson.epg ? parsedJson.epg : parsedJson);
                finishOne(countJson ? ("EPG: " + countJson + " channels") : "EPG: empty JSON");
              } catch (e) {
                finishOne("EPG: invalid JSON");
              }
            } else {
              var parsedXml = core.parseXmltv(body);
              var countXml = Object.keys(parsedXml).length;
              if (countXml > 0) {
                for (var k in parsedXml) {
                  if (Object.prototype.hasOwnProperty.call(parsedXml, k)) epgMap[k] = parsedXml[k];
                }
                safeStore("ashika.epgCache", epgMap);
                if (selectedChannel >= 0 && channels[selectedChannel]) updateChannelEpgLine(channels[selectedChannel]);
                renderChannels();
                finishOne("EPG: " + countXml + " channels");
              } else {
                finishOne("EPG: no XMLTV programmes");
              }
            }
          } else {
            finishOne("EPG HTTP " + xhrEpg.status);
          }
        };
        xhrEpg.onerror = function () { finishOne("EPG: offline/CORS"); };
        xhrEpg.ontimeout = xhrEpg.onerror;
        try { xhrEpg.send(); } catch (e) { finishOne("EPG: request failed"); }
      }
    }
  }

  function renderBridgeQr() {
    var box = $("bridge-qr-box");
    if (!box) return;
    var urlEl = $("bridge-url-input");
    var codeEl = $("bridge-code-input");
    var hintEl = $("bridge-qr-hint");
    var rawUrl = urlEl ? String(urlEl.value || "").trim().replace(/\/+$/, "") : "";
    var room = codeEl ? String(codeEl.value || "").trim() : "";
    var pairing = room ? ("?room=" + encodeURIComponent(room) + "&token=" + encodeURIComponent(room)) : "";
    var target = /^https?:\/\//i.test(rawUrl)
      ? (rawUrl + (pairing ? ("/" + pairing) : ""))
      : ("http://192.168.1.50:8787" + (pairing ? ("/" + pairing) : ""));
    if (window.AshikaQr && window.AshikaQr.renderSvg) {
      box.innerHTML = window.AshikaQr.renderSvg(target, 104);
    }
    if (hintEl) {
      hintEl.textContent = /^https?:\/\//i.test(rawUrl)
        ? ("Phone URL: " + target + " — Supports Search, D-Pad & Send M3U/YouTube Link.")
        : ("Preview QR (" + target + ") — Enter your Bridge URL above and click Connect.");
    }
  }

  function bridgeStateEndpoint() {
    var clean = $("bridge-url-input") ? String($("bridge-url-input").value || "").trim().replace(/\/+$/, "") : "";
    if (!/^https?:\/\//i.test(clean)) {
      if ($("bridge-status")) $("bridge-status").textContent = "Enter a valid bridge URL (e.g. http://192.168.1.50:8787).";
      return "";
    }
    var room = $("bridge-code-input") ? String($("bridge-code-input").value || "").trim() : "";
    if (!room) {
      if ($("bridge-status")) $("bridge-status").textContent = "Enter the bridge pairing code shown in the bridge terminal.";
      return "";
    }
    return clean + "/state?room=" + encodeURIComponent(room);
  }

  function syncBackupToPhone() {
    var endpoint = bridgeStateEndpoint();
    if (!endpoint) {
      if ($("bridge-status")) $("bridge-status").textContent = "Enter and connect a valid LAN Bridge URL first.";
      return;
    }
    var xhr = new XMLHttpRequest();
    xhr.open("POST", endpoint, true);
    xhr.setRequestHeader("Content-Type", "application/json");
    xhr.setRequestHeader("Authorization", "Bearer " + String($("bridge-code-input").value || "").trim());
    xhr.timeout = 12000;
    xhr.onload = function () {
      if (xhr.status >= 200 && xhr.status < 300) {
        if ($("bridge-status")) $("bridge-status").textContent = "TV backup synced to phone bridge. Open the phone remote and choose TV BACKUP.";
      } else if ($("bridge-status")) $("bridge-status").textContent = "Phone sync failed (HTTP " + xhr.status + ").";
    };
    xhr.onerror = function () { if ($("bridge-status")) $("bridge-status").textContent = "Phone sync failed: bridge is unreachable."; };
    xhr.ontimeout = xhr.onerror;
    try { xhr.send(JSON.stringify(buildFullBackupPayload())); }
    catch (e) { if ($("bridge-status")) $("bridge-status").textContent = "Could not prepare TV backup."; }
  }

  function syncBackupFromPhone() {
    var endpoint = bridgeStateEndpoint();
    if (!endpoint) {
      if ($("bridge-status")) $("bridge-status").textContent = "Enter and connect a valid LAN Bridge URL first.";
      return;
    }
    var xhr = new XMLHttpRequest();
    xhr.open("GET", endpoint, true);
    xhr.setRequestHeader("Authorization", "Bearer " + String($("bridge-code-input").value || "").trim());
    xhr.timeout = 12000;
    xhr.onload = function () {
      if (xhr.status < 200 || xhr.status >= 300) {
        if ($("bridge-status")) $("bridge-status").textContent = "No phone backup found. Upload a JSON backup from the phone remote first.";
        return;
      }
      try {
        var response = JSON.parse(xhr.responseText || "{}");
        if (!response.payload) throw new Error("Backup payload is empty.");
        var raw = JSON.stringify(response.payload);
        restoreFromBackupJson(raw);
        if ($("settings-status") && $("settings-status").textContent === "Full backup restored successfully.") {
          if ($("bridge-status")) $("bridge-status").textContent = "Phone backup restored to this TV successfully.";
        } else if ($("bridge-status")) {
          $("bridge-status").textContent = "Phone backup could not be restored. Check the Settings status message.";
        }
      } catch (e) {
        if ($("bridge-status")) $("bridge-status").textContent = "Phone backup is invalid: " + (e.message || String(e));
      }
    };
    xhr.onerror = function () { if ($("bridge-status")) $("bridge-status").textContent = "Could not reach the phone bridge."; };
    xhr.ontimeout = xhr.onerror;
    try { xhr.send(); } catch (e) { if ($("bridge-status")) $("bridge-status").textContent = "Could not request phone backup."; }
  }

  // ---- LAN Phone Remote Bridge (SSE) ----
  function disconnectBridge() {
    if (bridgeSource) {
      try { bridgeSource.close(); } catch (e) {}
      bridgeSource = null;
    }
    bridgeConnected = false;
    $("bridge-indicator").hidden = true;
    $("bridge-status").textContent = "Status: Disconnected.";
  }

  function connectBridge(url, code) {
    disconnectBridge();
    var clean = String(url || "").trim().replace(/\/+$/, "");
    if (!/^https?:\/\//i.test(clean)) {
      $("bridge-status").textContent = "Enter a valid bridge URL (e.g. http://192.168.1.50:8787).";
      return;
    }
    if (typeof window.EventSource === "undefined") {
      $("bridge-status").textContent = "This TV browser does not support EventSource (SSE).";
      return;
    }
    var pairingCode = String(code || "").trim();
    if (!pairingCode) {
      $("bridge-status").textContent = "Enter the pairing code printed by phone-remote-bridge.mjs first.";
      return;
    }
    var room = encodeURIComponent(pairingCode);
    var streamUrl = clean + "/events?room=" + room + "&token=" + room;
    safeStore("ashika.bridge", { url: clean, code: code || "" });
    renderBridgeQr();
    $("bridge-status").textContent = "Connecting to " + clean + "…";
    try {
      bridgeSource = new EventSource(streamUrl);
      bridgeSource.onopen = function () {
        bridgeConnected = true;
        $("bridge-indicator").textContent = "PHONE: ON";
        $("bridge-indicator").hidden = false;
        $("bridge-status").textContent = "Connected to phone remote bridge (" + clean + ").";
      };
      bridgeSource.onmessage = function (ev) {
        try {
          var cmd = JSON.parse(ev.data);
          if (cmd && cmd.action) dispatchRemoteAction(cmd);
        } catch (e) {}
      };
      bridgeSource.onerror = function () {
        bridgeConnected = false;
        $("bridge-indicator").hidden = true;
        $("bridge-status").textContent = "Bridge unreachable. Ensure node scripts/phone-remote-bridge.mjs is running.";
      };
    } catch (e) {
      $("bridge-status").textContent = "Could not connect to bridge.";
    }
  }

  // ---- Watch History & Diagnostics ----
  function addHistoryEntry(kind, title, durationSec) {
    if (!title) return;
    watchHistory.unshift({
      kind: kind,
      title: title,
      at: Date.now(),
      duration: Math.floor(durationSec || 0)
    });
    watchHistory = watchHistory.slice(0, 40);
    safeStore(profileKey("history"), watchHistory);
  }

  function renderHistory() {
    var list = $("history-list");
    list.innerHTML = "";
    var totalSec = 0;
    for (var i = 0; i < watchHistory.length; i++) {
      totalSec += watchHistory[i].duration || 0;
    }
    var mins = Math.round(totalSec / 60);
    $("stats-summary").textContent = watchHistory.length
      ? watchHistory.length + " recent plays · ~" + mins + " min tracked watch time"
      : "No viewing history yet.";
    watchHistory.slice(0, 12).forEach(function (item) {
      var row = document.createElement("div");
      row.className = "history-row";
      var t = document.createElement("span");
      t.textContent = (item.kind === "iptv" ? "[TV] " : "[EP] ") + item.title;
      var tm = document.createElement("span");
      tm.textContent = formatClock(item.at);
      row.appendChild(t);
      row.appendChild(tm);
      list.appendChild(row);
    });
  }

  function storageUsageKb() {
    try {
      var total = 0;
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        total += (k.length + (localStorage.getItem(k) || "").length) * 2;
      }
      return (total / 1024).toFixed(1);
    } catch (e) {
      return "n/a";
    }
  }

  function renderDiagnostics(pingResult) {
    var testVideo = document.createElement("video");
    var nativeHls = testVideo.canPlayType ? (testVideo.canPlayType("application/vnd.apple.mpegurl") || "no") : "unknown";
    var mseSupport = typeof window.MediaSource !== "undefined" ? "yes" : "no";
    var lines = [
      "App Version: " + APP_VERSION,
      "Viewport: " + window.innerWidth + "x" + window.innerHeight + " (DPR " + (window.devicePixelRatio || 1) + ")",
      "Screen: " + (screen.width || 0) + "x" + (screen.height || 0),
      "Native HLS: " + nativeHls + " | MSE: " + mseSupport,
      "webOS API: " + (window.webOS ? "detected" : "browser/simulator"),
      "localStorage: " + storageUsageKb() + " KB used",
      "Episodes Loaded: " + episodes.length + " | Playlists: " + (playlists.length + 1),
      "Phone Bridge: " + (bridgeConnected ? "connected" : "disconnected"),
      "User Agent: " + String(navigator.userAgent || "").slice(0, 90)
    ];
    if (pingResult) lines.push("CDN Ping: " + pingResult);
    $("diag-output").textContent = lines.join("\n");
  }

  function pingCdn() {
    var sampleUrl = episodes.length && episodes[0].streamUrl ? episodes[0].streamUrl : DEFAULT_REMOTE_EPISODES_URL;
    var started = Date.now();
    renderDiagnostics("Testing…");
    var xhr = new XMLHttpRequest();
    xhr.open("GET", sampleUrl, true);
    xhr.timeout = 8000;
    xhr.onload = function () {
      var ms = Date.now() - started;
      renderDiagnostics("HTTP " + xhr.status + " in " + ms + " ms");
    };
    xhr.onerror = function () {
      renderDiagnostics("Network/CORS error after " + (Date.now() - started) + " ms");
    };
    xhr.ontimeout = function () { renderDiagnostics("Timed out after 8000 ms"); };
    try { xhr.send(); } catch (e) { renderDiagnostics("Request blocked"); }
  }

  // ---- Sleep Timer & Countdown ----
  function setSleepTimer(minutes) {
    if (sleepTimerId) { clearInterval(sleepTimerId); sleepTimerId = null; }
    var mins = Number(minutes) || 0;
    if (mins <= 0) {
      sleepEndsAt = 0;
      $("sleep-indicator").hidden = true;
      $("sleep-select").value = "0";
      setStatus("Sleep timer turned off.");
      return;
    }
    sleepEndsAt = Date.now() + mins * 60000;
    $("sleep-select").value = String(mins);
    function tick() {
      var leftSec = Math.max(0, Math.round((sleepEndsAt - Date.now()) / 1000));
      if (leftSec <= 0) {
        clearInterval(sleepTimerId);
        sleepTimerId = null;
        sleepEndsAt = 0;
        $("sleep-indicator").hidden = true;
        $("sleep-select").value = "0";
        stopPlayback();
        setStatus("Sleep timer ended. Playback paused.");
        return;
      }
      var m = Math.floor(leftSec / 60);
      var s = leftSec % 60;
      $("sleep-indicator").textContent = "Sleep " + m + ":" + pad2(s);
      $("sleep-indicator").hidden = false;
    }
    tick();
    sleepTimerId = setInterval(tick, 1000);
    setStatus("Sleep timer set for " + mins + " minutes.");
  }

  function cancelCountdown() {
    if (countdownTimer) { clearInterval(countdownTimer); countdownTimer = null; }
    $("countdown-overlay").hidden = true;
  }

  function startCountdown(nextIndex) {
    cancelCountdown();
    if (nextIndex < 0 || nextIndex >= episodes.length) return;
    countdownLeft = 10;
    $("countdown-title").textContent = "Up next: " + episodes[nextIndex].title;
    $("countdown-text").textContent = "Starting in " + countdownLeft + "s…";
    $("countdown-play-now").onclick = function () {
      cancelCountdown();
      playEpisode(nextIndex, 0);
    };
    $("countdown-overlay").hidden = false;
    countdownTimer = setInterval(function () {
      countdownLeft--;
      if (countdownLeft <= 0) {
        cancelCountdown();
        playEpisode(nextIndex, 0);
      } else {
        $("countdown-text").textContent = "Starting in " + countdownLeft + "s…";
      }
    }, 1000);
  }

  function renderMiniGuide() {
    var list = $("mini-guide-list");
    list.innerHTML = "";
    episodes.forEach(function (ep, idx) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "mini-guide-item" + (idx === selected ? " active" : "");
      if (artwork && artwork.episodePosterUri) {
        var img = document.createElement("img");
        img.src = artwork.episodePosterUri(ep.number, activeSeriesId === "bangla-dub" ? "BANGLA DUB" : "SALAHUDDIN");
        img.alt = "";
        btn.appendChild(img);
      }
      var label = document.createElement("span");
      label.textContent = pad2(ep.number) + " · " + ep.title;
      btn.appendChild(label);
      btn.addEventListener("click", function () {
        $("mini-guide").hidden = true;
        playEpisode(idx, 0);
      });
      list.appendChild(btn);
    });
  }

  function toggleMiniGuide(forceState) {
    var panel = $("mini-guide");
    var nextHidden = typeof forceState === "boolean" ? !forceState : !panel.hidden;
    if (!nextHidden) renderMiniGuide();
    panel.hidden = nextHidden;
    if (!nextHidden) {
      var activeBtn = panel.querySelector(".mini-guide-item.active") || panel.querySelector(".mini-guide-item");
      if (activeBtn && activeBtn.focus) activeBtn.focus();
    }
  }

  // ---- v2.0.0 Quick Surf Dock, LG Channels Fullscreen Overlay & Freeze Watchdog ----
  function renderLiveSurfCats() {
    var box = $("live-surf-cats");
    if (!box) return;
    box.innerHTML = "";
    var cats = [
      { id: "mix", label: "Smart Mix" },
      { id: "__radar", label: "⚡ Matches" },
      { id: "__favs", label: "★ Favs" },
      { id: "__mytop", label: "★ Top 20" },
      { id: "Bangladesh", label: "Bangladesh" },
      { id: "Pakistani", label: "Pakistani" },
      { id: "Sports", label: "Sports" },
      { id: "Indian Bangla", label: "Bangla" }
    ];
    for (var i = 0; i < cats.length; i++) {
      (function (cat) {
        var b = document.createElement("button");
        b.type = "button";
        b.className = "live-surf-cat" + (surfCatFilter === cat.id ? " selected" : "");
        b.textContent = cat.label;
        b.addEventListener("click", function () {
          surfCatFilter = cat.id;
          renderLiveSurfDock();
          resetLiveSurfTimer();
        });
        box.appendChild(b);
      })(cats[i]);
    }
  }

  function renderLiveSurfDock() {
    var row = $("live-surf-row");
    if (!row) return;
    row.innerHTML = "";
    renderLiveSurfCats();
    if (!channels.length) return;
    var picks = [];
    var seenIdx = {};
    var nowMs = Date.now();
    function pushIdx(idx) {
      if (idx < 0 || idx >= channels.length || seenIdx[idx] || picks.length >= 24) return;
      seenIdx[idx] = true;
      picks.push(idx);
    }
    if (surfCatFilter === "__favs") {
      for (var fi = 0; fi < channels.length && picks.length < 24; fi++) {
        if (isFav(channels[fi])) pushIdx(fi);
      }
    } else if (surfCatFilter === "__mytop") {
      for (var mti = 0; mti < channels.length && picks.length < 24; mti++) {
        if (isMyTop(channels[mti])) pushIdx(mti);
      }
    } else if (surfCatFilter === "__radar") {
      for (var ri = 0; ri < channels.length && picks.length < 24; ri++) {
        if (isLiveEventShow(channels[ri], nowMs)) pushIdx(ri);
      }
    } else if (surfCatFilter && surfCatFilter !== "mix") {
      for (var gi = 0; gi < channels.length && picks.length < 24; gi++) {
        if ((channels[gi].group || "") === surfCatFilter) pushIdx(gi);
      }
    } else {
      for (var f = 0; f < channels.length && picks.length < 8; f++) {
        if (isFav(channels[f])) pushIdx(f);
      }
      for (var r = 0; r < recentChannelUrls.length && picks.length < 14; r++) {
        var rKey = recentChannelUrls[r];
        for (var c = 0; c < channels.length; c++) {
          if (core.stripQuery(channels[c].url) === rKey) { pushIdx(c); break; }
        }
      }
      var start = selectedChannel >= 0 ? Math.max(0, selectedChannel - 4) : 0;
      for (var n = start; n < channels.length && picks.length < 24; n++) {
        pushIdx(n);
      }
    }
    for (var i = 0; i < picks.length; i++) {
      (function (chIdx) {
        var ch = channels[chIdx];
        var card = document.createElement("button");
        card.type = "button";
        card.className = "surf-card" + (chIdx === selectedChannel ? " active" : "");
        if (!perfMode && ch.url && channelSnaps[favKey(ch)]) {
          var snapImg = document.createElement("img");
          snapImg.className = "surf-snap";
          snapImg.src = channelSnaps[favKey(ch)];
          snapImg.alt = "";
          card.appendChild(snapImg);
        }
        var top = document.createElement("div");
        top.className = "surf-card-top";
        var num = document.createElement("span");
        num.className = "surf-card-num";
        num.textContent = pad3(chIdx + 1);
        top.appendChild(num);
        if (ch.logo) {
          var img = document.createElement("img");
          img.className = "surf-card-logo";
          img.src = ch.logo;
          img.alt = "";
          img.onerror = function () { this.style.display = "none"; };
          top.appendChild(img);
        }
        var title = document.createElement("strong");
        title.textContent = chDisplayName(ch) || "Channel";
        var sub = document.createElement("span");
        var nn = ch.tvgId ? core.getNowNext(epgMap, ch.tvgId, nowMs) : { now: null };
        sub.textContent = nn && nn.now ? nn.now.title : (ch.group || "Live");
        card.appendChild(top);
        card.appendChild(title);
        card.appendChild(sub);
        card.addEventListener("click", function () {
          playChannel(chIdx);
          toggleLiveSurfDock(false);
        });
        row.appendChild(card);
      })(picks[i]);
    }
  }

  function resetLiveSurfTimer() {
    if (liveSurfTimer) { clearTimeout(liveSurfTimer); liveSurfTimer = null; }
    liveSurfTimer = setTimeout(function () {
      var dock = $("live-surf-dock");
      if (dock) dock.hidden = true;
    }, 6000);
  }

  function toggleLiveSurfDock(forceState) {
    var dock = $("live-surf-dock");
    if (!dock) return;
    var nextHidden = typeof forceState === "boolean" ? !forceState : !dock.hidden;
    if (!nextHidden) {
      if ($("fs-guide-overlay")) $("fs-guide-overlay").hidden = true;
      renderLiveSurfDock();
      dock.hidden = false;
      resetLiveSurfTimer();
      var activeCard = dock.querySelector(".surf-card.active") || dock.querySelector(".surf-card");
      if (activeCard && activeCard.focus) activeCard.focus();
    } else {
      dock.hidden = true;
      if (liveSurfTimer) { clearTimeout(liveSurfTimer); liveSurfTimer = null; }
    }
  }

  function renderFsGuideCats() {
    var box = $("fs-guide-cats");
    if (!box) return;
    box.innerHTML = "";
    var cats = [
      { id: "", label: "All" },
      { id: "__radar", label: "⚡ Matches" },
      { id: "__favs", label: "★ Favs" },
      { id: "__mytop", label: "★ Top 20" },
      { id: "__recent", label: "◷ Recent" },
      { id: "Bangladesh", label: "Bangladesh" },
      { id: "Pakistani", label: "Pakistani" },
      { id: "Indian Bangla", label: "Indian Bangla" },
      { id: "Sports", label: "Sports" },
      { id: "Indian Entertainment", label: "Entertainment" },
      { id: "Indian Movies", label: "Movies" },
      { id: "Indian Music", label: "Music" }
    ];
    for (var i = 0; i < cats.length; i++) {
      (function (cat) {
        var b = document.createElement("button");
        b.type = "button";
        b.className = "fs-guide-cat" + (fsGuideCat === cat.id ? " selected" : "");
        b.textContent = cat.label;
        b.addEventListener("click", function () {
          fsGuideCat = cat.id;
          renderFsGuideOverlay();
        });
        box.appendChild(b);
      })(cats[i]);
    }
  }

  function renderFsGuideOverlay() {
    var list = $("fs-guide-list");
    if (!list) return;
    list.innerHTML = "";
    renderFsGuideCats();
    var q = $("fs-guide-search") ? String($("fs-guide-search").value || "").toLowerCase().trim() : "";
    var matches = [];
    var nowMs = Date.now();
    if (fsGuideCat === "__recent") {
      for (var r = 0; r < recentChannelUrls.length; r++) {
        var rk = recentChannelUrls[r];
        for (var j = 0; j < channels.length; j++) {
          if (core.stripQuery(channels[j].url) === rk) {
            if (!q || (chDisplayName(channels[j]) || "").toLowerCase().indexOf(q) >= 0) {
              matches.push({ idx: j, ch: channels[j] });
            }
            break;
          }
        }
      }
    } else {
      for (var i = 0; i < channels.length; i++) {
        var c = channels[i];
        if (!showHiddenMode && hiddenChannels[favKey(c)]) continue;
        if (fsGuideCat === "__favs" && !isFav(c)) continue;
        if (fsGuideCat === "__mytop" && !isMyTop(c)) continue;
        if (fsGuideCat === "__radar" && !isLiveEventShow(c, nowMs)) continue;
        if (fsGuideCat && fsGuideCat !== "__favs" && fsGuideCat !== "__mytop" && fsGuideCat !== "__radar" && (c.group || "") !== fsGuideCat) continue;
        var nn = c.tvgId ? core.getNowNext(epgMap, c.tvgId, nowMs) : { now: null };
        var hay = (chDisplayName(c) + " " + (c.group || "") + " " + (nn.now ? nn.now.title : "")).toLowerCase();
        if (q && hay.indexOf(q) < 0) continue;
        matches.push({ idx: i, ch: c, nn: nn });
      }
      if (favFirstMode) {
        matches.sort(function (a, b) {
          var fa = isFav(a.ch) ? 0 : 1;
          var fb = isFav(b.ch) ? 0 : 1;
          if (fa !== fb) return fa - fb;
          return a.idx - b.idx;
        });
      }
    }
    if ($("fs-guide-count")) $("fs-guide-count").textContent = matches.length + " CH";
    var limit = Math.min(80, matches.length);
    for (var m = 0; m < limit; m++) {
      (function (item) {
        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "fs-guide-item" + (item.idx === selectedChannel ? " active" : "");
        var num = document.createElement("span");
        num.className = "fs-guide-num";
        num.textContent = pad3(item.idx + 1);
        btn.appendChild(num);
        if (!perfMode && item.ch.logo) {
          var img = document.createElement("img");
          img.className = "fs-guide-logo";
          img.src = item.ch.logo;
          img.alt = "";
          img.onerror = function () { this.style.display = "none"; };
          btn.appendChild(img);
        }
        var body = document.createElement("div");
        body.className = "fs-guide-body";
        var nm = document.createElement("strong");
        nm.textContent = (isFav(item.ch) ? "★ " : "") + (item.ch.name || "Channel");
        var sub = document.createElement("span");
        var nnObj = item.nn || (item.ch.tvgId ? core.getNowNext(epgMap, item.ch.tvgId, Date.now()) : { now: null });
        sub.textContent = nnObj && nnObj.now ? ("Now: " + nnObj.now.title) : (item.ch.group || "Live TV");
        body.appendChild(nm);
        body.appendChild(sub);
        btn.appendChild(body);
        btn.addEventListener("click", function () {
          playChannel(item.idx);
          toggleFsGuideOverlay(false);
        });
        list.appendChild(btn);
      })(matches[m]);
    }
    if (!matches.length) {
      var emp = document.createElement("p");
      emp.className = "empty";
      emp.textContent = "No matching channels.";
      list.appendChild(emp);
    }
  }

  function toggleFsGuideOverlay(forceState) {
    var box = $("fs-guide-overlay");
    if (!box) return;
    if (!iptvWrap.classList.contains("fullscreen")) {
      toggleFullscreen(iptvWrap);
    }
    var nextHidden = typeof forceState === "boolean" ? !forceState : !box.hidden;
    if (!nextHidden) {
      if ($("live-surf-dock")) $("live-surf-dock").hidden = true;
      renderFsGuideOverlay();
      box.hidden = false;
      var activeBtn = box.querySelector(".fs-guide-item.active") || box.querySelector(".fs-guide-item");
      if (activeBtn && activeBtn.focus) activeBtn.focus();
    } else {
      box.hidden = true;
    }
  }

  function updateFsOsdContent() {
    var ch = selectedChannel >= 0 && channels[selectedChannel] ? channels[selectedChannel] : null;
    if (!ch) return;
    if ($("fs-osd-num")) $("fs-osd-num").textContent = pad3(selectedChannel + 1);
    if ($("fs-osd-title")) $("fs-osd-title").textContent = ch.name || "Live TV";
    var logo = $("fs-osd-logo");
    if (logo) {
      if (!perfMode && ch.logo) {
        logo.src = ch.logo;
        logo.hidden = false;
        logo.onerror = function () { this.hidden = true; };
      } else {
        logo.hidden = true;
      }
    }
    var nn = ch.tvgId ? core.getNowNext(epgMap, ch.tvgId, Date.now()) : { now: null, next: null };
    var nowLine = "LIVE · " + (nn.now ? (nn.now.title + " (" + formatClock(nn.now.start) + "–" + formatClock(nn.now.stop) + ")") : (ch.group || "Live TV"));
    if (nn.next) nowLine += "  |  Next: " + nn.next.title;
    if ($("fs-osd-now")) $("fs-osd-now").textContent = nowLine;
    if ($("fs-osd-progress") && $("fs-osd-progress-bar")) {
      if (nn.now && nn.now.stop > nn.now.start) {
        var pct = Math.max(2, Math.min(100, Math.round(((Date.now() - nn.now.start) / (nn.now.stop - nn.now.start)) * 100)));
        $("fs-osd-progress-bar").style.width = pct + "%";
        $("fs-osd-progress").hidden = false;
      } else {
        $("fs-osd-progress").hidden = true;
      }
    }
    if ($("fs-osd-fav")) {
      var starred = isFav(ch);
      $("fs-osd-fav").textContent = starred ? "★ FAVED" : "☆ FAV";
      toggleClass($("fs-osd-fav"), "selected", starred);
    }
  }

  function hideFsOsd() {
    var bar = $("fs-osd-bar");
    if (bar) bar.hidden = true;
    if (fsOsdTimer) { clearTimeout(fsOsdTimer); fsOsdTimer = null; }
  }

  function showFsOsd() {
    var bar = $("fs-osd-bar");
    if (!bar || !iptvWrap.classList.contains("fullscreen")) return;
    updateFsOsdContent();
    bar.hidden = false;
    if (fsOsdTimer) clearTimeout(fsOsdTimer);
    fsOsdTimer = setTimeout(function () {
      var guideOpen = $("fs-guide-overlay") && !$("fs-guide-overlay").hidden;
      if (!guideOpen) bar.hidden = true;
      fsOsdTimer = null;
    }, 5000);
  }

  function reloadLiveStream() {
    if (selectedChannel < 0 || !channels[selectedChannel]) {
      $("iptv-status").textContent = "Select a live channel first.";
      return;
    }
    var ch = channels[selectedChannel];
    if (core.isYouTubeUrl && core.isYouTubeUrl(ch.url)) {
      startChannelPlayback(selectedChannel);
      return;
    }
    var url = activeMirrorList.length > 0 && activeMirrorList[activeMirrorIdx]
      ? activeMirrorList[activeMirrorIdx].url
      : ch.url;
    freezeLastTime = -1;
    freezeStallTicks = 0;
    reconnectAttempts = 0;
    video.pause();
    video.removeAttribute("src");
    video.load();
    video.src = url;
    iptvWrap.classList.add("playing");
    $("iptv-status").textContent = "Reloading live edge for " + ch.name + "…";
    try {
      var p = video.play();
      if (p && p.catch) p.catch(function () {});
    } catch (e) {}
  }

  function jumpOverBufferGap(media) {
    if (!media || !media.buffered || !media.buffered.length) return false;
    var curT = media.currentTime || 0;
    for (var i = 0; i < media.buffered.length; i++) {
      var bStart = media.buffered.start(i);
      var bEnd = media.buffered.end(i);
      if (bStart > curT + 0.05 && bStart - curT < 8 && bEnd > bStart + 0.4) {
        try {
          media.currentTime = bStart + 0.08;
          var p = media.play();
          if (p && p.catch) p.catch(function () {});
          return true;
        } catch (e) {}
      }
    }
    return false;
  }

  function autoStepDownVariant(isEpisode) {
    var variants = isEpisode ? episodeVariants : iptvVariants;
    var sel = $(isEpisode ? "episode-quality-select" : "iptv-quality-select");
    if (!variants || variants.length < 2 || autoStepDownTried) return false;
    var targetIdx = pickLowBufferVariant(variants);
    if (targetIdx < 0 || !variants[targetIdx]) return false;
    autoStepDownTried = true;
    if (sel) sel.value = String(targetIdx);
    applyQualitySelection(isEpisode, String(targetIdx));
    if (!isEpisode && $("iptv-status")) {
      $("iptv-status").textContent = "Anti-buffer stepped down to smooth " + (variants[targetIdx].label || "SD/720p") + ".";
    }
    return true;
  }

  function getBufferedAheadSec(media) {
    if (!media || !media.buffered || !media.buffered.length) return 0;
    var cur = media.currentTime || 0;
    for (var i = 0; i < media.buffered.length; i++) {
      var s = media.buffered.start(i);
      var e = media.buffered.end(i);
      if (cur >= s - 0.5 && cur <= e) return Math.max(0, e - cur);
    }
    return 0;
  }

  function updateStatsHud() {
    var hud = $("stats-hud");
    if (!hud || hud.hidden) return;
    var v = activeVideo();
    var w = v && v.videoWidth ? v.videoWidth : 0;
    var h = v && v.videoHeight ? v.videoHeight : 0;
    var buf = getBufferedAheadSec(v).toFixed(1);
    var dropped = 0;
    var decoded = 0;
    try {
      if (v && v.getVideoPlaybackQuality) {
        var q = v.getVideoPlaybackQuality();
        dropped = q.droppedVideoFrames || 0;
        decoded = q.totalVideoFrames || 0;
      } else if (v) {
        decoded = v.webkitDecodedFrameCount || 0;
        dropped = v.webkitDroppedFrameCount || 0;
      }
    } catch (e) {}
    var chName = currentViewName() === "iptv" && selectedChannel >= 0 && channels[selectedChannel]
      ? chDisplayName(channels[selectedChannel])
      : (selected >= 0 && episodes[selected] ? episodes[selected].title : "Idle");
    var qSel = $(currentViewName() === "iptv" ? "iptv-quality-select" : "episode-quality-select");
    var qLabel = qSel && qSel.options[qSel.selectedIndex] ? qSel.options[qSel.selectedIndex].text : "Auto";
    var srcStr = activeMirrorList.length > 1 ? ((activeMirrorIdx + 1) + "/" + activeMirrorList.length) : "1/1";
    hud.textContent =
      "STREAM STATS HUD\n" +
      "Title: " + chName + "\n" +
      "Video: " + (w > 0 ? (w + "x" + h) : "Adaptive/Loading") + " · " + qLabel + "\n" +
      "Buffer: " + buf + "s ahead · Lag: " + Math.round(liveEdgeLagSec) + "s\n" +
      "Frames: " + decoded + " (" + dropped + " dropped)\n" +
      "Source: " + srcStr + " · Audio: " + audioNormStatus + "\n" +
      "Anti-Buffer: " + (antiBufferEnabled ? "ON" : "OFF") + " · Edge Guard: " + (liveGuardEnabled ? "ON" : "OFF");
  }

  function toggleStatsHud(force) {
    statsHudOpen = typeof force === "boolean" ? force : !statsHudOpen;
    var hud = $("stats-hud");
    if (hud) hud.hidden = !statsHudOpen;
    if ($("iptv-stats-btn")) toggleClass($("iptv-stats-btn"), "selected", statsHudOpen);
    if ($("fs-osd-stats")) toggleClass($("fs-osd-stats"), "selected", statsHudOpen);
    if (statsHudTimer) { clearInterval(statsHudTimer); statsHudTimer = null; }
    if (statsHudOpen) {
      updateStatsHud();
      statsHudTimer = setInterval(updateStatsHud, 1000);
    }
  }

  function openShareQrModal() {
    var ch = currentViewName() === "iptv" && selectedChannel >= 0 ? channels[selectedChannel] : null;
    var ep = !ch && selected >= 0 ? episodes[selected] : null;
    var url = ch
      ? (activeMirrorList.length && activeMirrorList[activeMirrorIdx] ? activeMirrorList[activeMirrorIdx].url : ch.url)
      : (ep ? (ep.streamUrl || ep.providerUrl) : "");
    if (!url) {
      $("iptv-status").textContent = "Start playing a channel or episode first to share via QR.";
      return;
    }
    var titleText = ch ? ("CH " + pad3(selectedChannel + 1) + " · " + chDisplayName(ch)) : (ep ? ep.title : "Live Stream");
    if ($("share-qr-title")) $("share-qr-title").textContent = "Scan on phone to watch: " + titleText;
    if ($("share-qr-url")) $("share-qr-url").textContent = url;
    var box = $("share-qr-box");
    if (box) {
      if (window.AshikaQr && window.AshikaQr.renderSvg) {
        box.innerHTML = window.AshikaQr.renderSvg(url, 180);
      } else {
        box.textContent = "QR generator ready";
      }
    }
    if ($("share-modal")) $("share-modal").hidden = false;
  }

  function captureChannelSnapshot(ch) {
    if (perfMode || !ch || !ch.url || !video || !video.videoWidth || !video.videoHeight) return;
    if (isIptvYouTubeActive() || selectedChannel < 0 || !channels[selectedChannel] || channels[selectedChannel].url !== ch.url) return;
    try {
      var canvas = document.createElement("canvas");
      canvas.width = 160;
      canvas.height = 90;
      var ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.drawImage(video, 0, 0, 160, 90);
      var dataUrl = canvas.toDataURL("image/jpeg", 0.55);
      if (!dataUrl || dataUrl.indexOf("data:image/") !== 0) return;
      var k = favKey(ch);
      if (!k) return;
      channelSnaps[k] = dataUrl;
      var keys = Object.keys(channelSnaps);
      if (keys.length > 24) {
        for (var i = 0; i < keys.length - 24; i++) delete channelSnaps[keys[i]];
      }
      safeStore("ashika.channelSnaps", channelSnaps);
    } catch (e) {
      // Skip silently if cross-origin canvas is tainted
    }
  }

  function ensureAudioNormalizer() {
    var mediaUrl = video.currentSrc || video.src || "";
    if (!mediaUrl) {
      audioNormStatus = "Play a channel before enabling audio effects";
      return false;
    }
    var mediaOrigin = document.createElement("a");
    mediaOrigin.href = mediaUrl;
    if (mediaOrigin.protocol !== window.location.protocol || mediaOrigin.host !== window.location.host) {
      audioNormStatus = "Native audio only (cross-origin stream)";
      return false;
    }
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) {
      audioNormStatus = "Unavailable";
      return false;
    }
    try {
      if (!audioCtxRef) audioCtxRef = new AC();
      if (audioCtxRef.state === "suspended" && audioCtxRef.resume) {
        audioCtxRef.resume().catch(function () {});
      }
      if (!audioSourceRef) {
        audioSourceRef = audioCtxRef.createMediaElementSource(video);
        audioCompRef = audioCtxRef.createDynamicsCompressor();
        audioCompRef.threshold.value = -24;
        audioCompRef.knee.value = 18;
        audioCompRef.ratio.value = 8;
        audioCompRef.attack.value = 0.005;
        audioCompRef.release.value = 0.25;
        audioVoiceRef = audioCtxRef.createBiquadFilter();
        audioVoiceRef.type = "peaking";
        audioVoiceRef.frequency.value = 2500;
        audioVoiceRef.Q.value = 1.1;
        audioVoiceRef.gain.value = 0;
        audioSourceRef.connect(audioVoiceRef);
        audioVoiceRef.connect(audioCompRef);
        audioCompRef.connect(audioCtxRef.destination);
      }
      return true;
    } catch (e) {
      audioNormStatus = "CORS Bypass";
      return false;
    }
  }

  function applyAudioProcessing() {
    if (!audioNormEnabled && !voiceBoostEnabled) {
      audioNormStatus = "Bypass";
      if (audioCompRef && audioCtxRef) {
        audioCompRef.ratio.value = 1;
        audioCompRef.threshold.value = 0;
      }
      if (audioVoiceRef) audioVoiceRef.gain.value = 0;
      updateEnhancementButtons();
      return;
    }
    if (!ensureAudioNormalizer()) {
      audioNormEnabled = false;
      voiceBoostEnabled = false;
      safeStore("ashika.audioNorm", false);
      safeStore("ashika.voiceBoost", false);
      updateEnhancementButtons();
      if ($("enhancements-status")) $("enhancements-status").textContent = audioNormStatus + ". Audio playback remains on the TV's native audio path.";
      return;
    }
    if (audioCompRef) {
      audioCompRef.threshold.value = audioNormEnabled ? -24 : 0;
      audioCompRef.ratio.value = audioNormEnabled ? 8 : 1;
    }
    if (audioVoiceRef) {
      audioVoiceRef.gain.value = voiceBoostEnabled ? 4.5 : 0;
    }
    audioNormStatus = (audioNormEnabled ? "Norm" : "") + (audioNormEnabled && voiceBoostEnabled ? "+" : "") + (voiceBoostEnabled ? "Voice" : "");
    updateEnhancementButtons();
  }

  function applyThemePreset() {
    document.body.classList.remove("theme-oled");
    document.body.classList.remove("theme-emerald");
    document.body.classList.remove("theme-gold");
    if (themePreset === "oled") document.body.classList.add("theme-oled");
    else if (themePreset === "emerald") document.body.classList.add("theme-emerald");
    else if (themePreset === "gold") document.body.classList.add("theme-gold");
    if ($("theme-select")) $("theme-select").value = themePreset;
  }

  function applyStageClockUi() {
    var sc = $("stage-clock-overlay");
    if (sc) sc.hidden = !cornerClockEnabled;
    if (cornerClockEnabled) updateTvClock();
  }

  function renderRadarTicker() {
    var bar = $("radar-ticker");
    var txt = $("radar-ticker-text");
    if (!bar || !txt) return;
    if (!radarTickerEnabled || !channels.length) {
      bar.hidden = true;
      return;
    }
    var nowMs = Date.now();
    var hits = [];
    for (var i = 0; i < channels.length && hits.length < 10; i++) {
      if (isLiveEventShow(channels[i], nowMs)) {
        var nn = channels[i].tvgId ? core.getNowNext(epgMap, channels[i].tvgId, nowMs) : { now: null };
        hits.push("CH " + pad3(i + 1) + " " + chDisplayName(channels[i]) + (nn && nn.now ? (": " + nn.now.title) : ""));
      }
    }
    if (!hits.length) {
      for (var j = 0; j < channels.length && hits.length < 6; j++) {
        if (channels[j].tvgId && epgMap[channels[j].tvgId]) {
          var nn2 = core.getNowNext(epgMap, channels[j].tvgId, nowMs);
          if (nn2 && nn2.now) hits.push("CH " + pad3(j + 1) + " " + chDisplayName(channels[j]) + ": " + nn2.now.title);
        }
      }
    }
    if (!hits.length) {
      bar.hidden = true;
      return;
    }
    txt.textContent = hits.join("   •   ");
    bar.hidden = false;
  }

  function updateEnhancementButtons() {
    if ($("anti-buffer-btn")) {
      $("anti-buffer-btn").textContent = "ANTI-BUFFER: " + (antiBufferEnabled ? "ON" : "OFF");
      toggleClass($("anti-buffer-btn"), "selected", antiBufferEnabled);
    }
    if ($("live-guard-btn")) {
      $("live-guard-btn").textContent = "LIVE EDGE GUARD: " + (liveGuardEnabled ? "ON" : "OFF");
      toggleClass($("live-guard-btn"), "selected", liveGuardEnabled);
    }
    if ($("audio-norm-btn")) {
      $("audio-norm-btn").textContent = "LOUDNESS NORM: " + (audioNormEnabled ? "ON" : "OFF");
      toggleClass($("audio-norm-btn"), "selected", audioNormEnabled);
    }
    if ($("voice-boost-btn")) {
      $("voice-boost-btn").textContent = "VOICE BOOST: " + (voiceBoostEnabled ? "ON" : "OFF");
      toggleClass($("voice-boost-btn"), "selected", voiceBoostEnabled);
    }
    if ($("audio-profile-select")) {
      $("audio-profile-select").value = audioNormEnabled && voiceBoostEnabled ? "balanced" : (audioNormEnabled ? "normalize" : (voiceBoostEnabled ? "dialogue" : "native"));
    }
    if ($("corner-clock-btn")) {
      $("corner-clock-btn").textContent = "STAGE CLOCK: " + (cornerClockEnabled ? "ON" : "OFF");
      toggleClass($("corner-clock-btn"), "selected", cornerClockEnabled);
    }
    if ($("ticker-toggle-btn")) {
      $("ticker-toggle-btn").textContent = "RADAR TICKER: " + (radarTickerEnabled ? "ON" : "OFF");
      toggleClass($("ticker-toggle-btn"), "selected", radarTickerEnabled);
    }
  }

  function renderStorageInspector() {
    var box = $("storage-summary");
    if (!box) return;
    var epgBytes = 0;
    var snapBytes = 0;
    var histBytes = 0;
    var plBytes = 0;
    var otherBytes = 0;
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i) || "";
        var v = localStorage.getItem(k) || "";
        var len = (k.length + v.length) * 2;
        if (k.indexOf("epg") >= 0 || k.indexOf("cachedEpisodes") >= 0) epgBytes += len;
        else if (k.indexOf("channelSnaps") >= 0) snapBytes += len;
        else if (k.indexOf("history") >= 0 || k.indexOf("progress") >= 0 || k.indexOf("recentChannels") >= 0) histBytes += len;
        else if (k.indexOf("playlists") >= 0 || k.indexOf("seriesPacks") >= 0) plBytes += len;
        else otherBytes += len;
      }
    } catch (e) {}
    var totalKb = ((epgBytes + snapBytes + histBytes + plBytes + otherBytes) / 1024).toFixed(1);
    box.textContent =
      "Total App Storage: " + totalKb + " KB (localStorage)\n" +
      "EPG & Episode Cache: " + (epgBytes / 1024).toFixed(1) + " KB\n" +
      "Channel Snapshots:   " + (snapBytes / 1024).toFixed(1) + " KB (" + Object.keys(channelSnaps).length + " thumbs)\n" +
      "Custom Playlists:    " + (plBytes / 1024).toFixed(1) + " KB\n" +
      "History & Progress:  " + (histBytes / 1024).toFixed(1) + " KB\n" +
      "Prefs, PIN, Alarms:  " + (otherBytes / 1024).toFixed(1) + " KB";
  }

  function compactTvStorage() {
    channelSnaps = {};
    safeStore("ashika.channelSnaps", {});
    try { localStorage.removeItem("ashika.epgCache"); } catch (e) {}
    try { localStorage.removeItem("ashika.cachedEpisodes"); } catch (e) {}
    if (watchHistory.length > 30) {
      watchHistory = watchHistory.slice(0, 30);
      safeStore(profileKey("history"), watchHistory);
    }
    epgMap = {};
    var epgLoaded = loadBundledBdixEpg();
    renderStorageInspector();
    renderChannels();
    if ($("enhancements-status")) {
      $("enhancements-status").textContent = "Compacted TV cache (" + epgLoaded + " bundled EPG guides kept; Favorites/Speed-Dials intact).";
    }
  }

  function startFreezeWatchdog() {
    if (freezeTimerId) clearInterval(freezeTimerId);
    freezeTimerId = setInterval(function () {
      if (currentViewName() !== "iptv") { freezeStallTicks = 0; return; }
      if (selectedChannel < 0 || !channels[selectedChannel]) { freezeStallTicks = 0; return; }
      if (isIptvYouTubeActive() || !video.getAttribute("src")) { freezeStallTicks = 0; return; }

      // Pause burn-in screensaver after 60s paused
      if (video.paused) {
        freezeStallTicks = 0;
        if (!idlePauseSince) idlePauseSince = Date.now();
        else if (!idleSaverShown && !screenOffActive && (Date.now() - idlePauseSince) >= 60000) {
          idleSaverShown = true;
          setScreenOffMode(true, "Paused idle saver (burn-in protection) · Press any key or tap to resume");
        }
        return;
      }
      idlePauseSince = 0;

      var curT = video.currentTime || 0;

      // Feature 3: Live Edge Catch-Up Guard (>26s lag behind seekable end)
      if (video.seekable && video.seekable.length > 0) {
        var edgeEnd = video.seekable.end(video.seekable.length - 1);
        liveEdgeLagSec = Math.max(0, edgeEnd - curT);
        if (liveGuardEnabled && liveEdgeLagSec > 26 && isFinite(edgeEnd) && edgeEnd > 4) {
          try {
            video.currentTime = Math.max(0, edgeEnd - 3);
            $("iptv-status").textContent = "Live Edge Guard: snapped back to live broadcast.";
          } catch (e) {}
        }
      } else {
        liveEdgeLagSec = 0;
      }

      if (video.readyState < 2) { freezeStallTicks = 0; return; }

      if (curT === freezeLastTime) {
        freezeStallTicks++;
        if (antiBufferEnabled && freezeStallTicks === 2) {
          if (jumpOverBufferGap(video)) {
            freezeStallTicks = 0;
            $("iptv-status").textContent = "Smoothed buffer gap — playing live.";
            return;
          }
        }
        if (freezeStallTicks >= 3) {
          freezeStallTicks = 0;
          freezeLastTime = -1;
          var now = Date.now();
          bufferStallTimes.push(now);
          bufferStallTimes = bufferStallTimes.filter(function (ts) { return now - ts <= 45000; });

          if (antiBufferEnabled && bufferStallTimes.length >= 2 && iptvVariants.length > 1 && !autoStepDownTried) {
            if (autoStepDownVariant(false)) return;
          }
          if (antiBufferEnabled && activeMirrorList.length > 1 && bufferStallTimes.length >= 2) {
            switchToMirrorIndex((activeMirrorIdx + 1) % activeMirrorList.length, "Anti-buffer switched to");
            return;
          }
          if (antiBufferEnabled && video.seekable && video.seekable.length > 0) {
            var seEnd = video.seekable.end(video.seekable.length - 1);
            if (isFinite(seEnd) && seEnd - curT > 2) {
              try {
                video.currentTime = Math.max(0, seEnd - 3);
                var rp = video.play();
                if (rp && rp.catch) rp.catch(function () {});
                $("iptv-status").textContent = "Recovered live edge cleanly.";
                return;
              } catch (e2) {}
            }
          }
          $("iptv-status").textContent = "Stream froze — auto-reloading live edge…";
          attemptReconnect(false);
        }
      } else {
        freezeLastTime = curT;
        freezeStallTicks = 0;
      }
    }, 2000);
  }

  function handleDigitInput(digit) {
    if (!$("pin-modal").hidden) {
      pushPinDigit(digit);
      return;
    }
    digitBuffer = (digitBuffer + digit).slice(-3);
    var osd = $("digit-osd");
    osd.textContent = "Jump: " + digitBuffer;
    osd.hidden = false;
    if (digitTimer) clearTimeout(digitTimer);
    digitTimer = setTimeout(commitDigitJump, 1300);
  }

  function commitDigitJump() {
    if (digitTimer) { clearTimeout(digitTimer); digitTimer = null; }
    var osd = $("digit-osd");
    osd.hidden = true;
    var num = parseInt(digitBuffer, 10);
    digitBuffer = "";
    if (!num || num < 1) return;
    if (currentViewName() === "iptv") {
      if (num <= channels.length) playChannel(num - 1);
      else $("iptv-status").textContent = "Channel " + num + " not found.";
    } else {
      for (var i = 0; i < episodes.length; i++) {
        if (episodes[i].number === num) {
          playEpisode(i, 0);
          return;
        }
      }
      setStatus("Episode " + num + " not found.");
    }
  }

  function attemptReconnect(isEpisode) {
    var targetVideo = isEpisode ? episodeVideo : video;
    var url = isEpisode
      ? (selected >= 0 && episodes[selected] ? episodes[selected].streamUrl : "")
      : (selectedChannel >= 0 && channels[selectedChannel] ? channels[selectedChannel].url : "");
    if (!url) return;
    if (core && core.isYouTubeUrl && core.isYouTubeUrl(url)) return;
    if (isEpisode && isEpisodeYouTubeActive()) return;
    if (!isEpisode && isIptvYouTubeActive()) return;
    if (!targetVideo || !targetVideo.getAttribute("src")) return;

    if (reconnectAttempts < 3) {
      reconnectAttempts++;
      var delay = reconnectAttempts === 1 ? 1500 : reconnectAttempts === 2 ? 3000 : 5000;
      var msg = "Stream dropped. Reconnecting (" + reconnectAttempts + "/3)…";
      if (isEpisode) setStatus(msg);
      else $("iptv-status").textContent = msg;
      setTimeout(function () {
        if (isEpisode && selected >= 0 && episodes[selected]) {
          var epUrl = episodes[selected].streamUrl || "";
          if (!epUrl || (core && core.isYouTubeUrl && core.isYouTubeUrl(epUrl)) || isEpisodeYouTubeActive()) return;
          var resumeAt = targetVideo.currentTime || 0;
          pendingResumeTime = resumeAt > 5 ? resumeAt : 0;
          targetVideo.src = epUrl;
          targetVideo.load();
          var p = targetVideo.play();
          if (p && p.catch) p.catch(function () {});
        } else if (!isEpisode && selectedChannel >= 0 && channels[selectedChannel]) {
          var chUrl = activeMirrorList.length > 0 && activeMirrorList[activeMirrorIdx]
            ? activeMirrorList[activeMirrorIdx].url
            : (channels[selectedChannel].url || "");
          if (!chUrl || (core && core.isYouTubeUrl && core.isYouTubeUrl(chUrl)) || isIptvYouTubeActive()) return;
          targetVideo.src = chUrl;
          targetVideo.load();
          var p2 = targetVideo.play();
          if (p2 && p2.catch) p2.catch(function () {});
        }
      }, delay);
      return;
    }

    // v1.9.0 Smart Auto-Failover across duplicate/backup BDIX mirrors
    if (!isEpisode && selectedChannel >= 0 && channels[selectedChannel] && activeMirrorList.length > 1) {
      var curMirror = activeMirrorList[activeMirrorIdx];
      if (curMirror && curMirror.url) {
        deadChannelMap[core.stripQuery(curMirror.url)] = true;
      }
      for (var m = 1; m < activeMirrorList.length; m++) {
        var candPos = (activeMirrorIdx + m) % activeMirrorList.length;
        var candUrl = activeMirrorList[candPos].url;
        if (!deadChannelMap[core.stripQuery(candUrl)]) {
          switchToMirrorIndex(candPos, "Auto-switched to backup");
          return;
        }
      }
    }

    // Optional Auto-Skip to next channel when all mirrors fail
    if (!isEpisode && autoSkipDead && selectedChannel >= 0 && channels.length > 1) {
      var failedCh = channels[selectedChannel];
      if (failedCh && failedCh.url) deadChannelMap[core.stripQuery(failedCh.url)] = true;
      var nextIdx = (selectedChannel + 1) % channels.length;
      $("iptv-status").textContent = "Channel offline — auto-skipping to " + (channels[nextIdx].name || "next channel") + "…";
      setTimeout(function () {
        playChannel(nextIdx);
      }, 900);
      return;
    }

    if (isEpisode && !autoSyncAttemptedForError) {
      autoSyncAttemptedForError = true;
      setStatus("Stream token may have expired. Auto-syncing fresh links from GitHub…");
      syncFromGitHub(true, function (ok) {
        if (ok && selected >= 0 && episodes[selected]) {
          reconnectAttempts = 0;
          playEpisode(selected, episodeVideo.currentTime || 0);
        }
      });
      return;
    }

    if (isEpisode) {
      setStatus("Stream error after retries. Press GREEN to sync links or OPEN PLAYER PAGE.");
    } else {
      $("iptv-status").textContent = "Stream error after retries. Check URL format (HLS .m3u8) or press GREEN to sync.";
    }
  }

  function saveEpisodeProgress(epIndex, currentTime, duration, forceWatched) {
    if (epIndex < 0 || !episodes[epIndex]) return;
    var ep = episodes[epIndex];
    var dur = isFinite(duration) && duration > 0 ? duration : 0;
    var cur = isFinite(currentTime) && currentTime > 0 ? currentTime : 0;
    var existing = progressMap[String(ep.number)] || {};
    var watched = !!forceWatched || !!existing.watched || (dur > 0 && cur / dur >= 0.9);
    progressMap[String(ep.number)] = {
      time: watched ? 0 : Math.floor(cur),
      duration: Math.floor(dur || existing.duration || 0),
      watched: watched,
      updatedAt: Date.now()
    };
    safeStore(profileKey("progress"), progressMap);
    safeStore(profileKey("lastEpisode"), { number: ep.number, time: Math.floor(cur), watched: watched });
  }

  function updateResumeBar() {
    var bar = $("resume-bar");
    if (!bar || !episodes.length) return;
    var last = readStore(profileKey("lastEpisode"), null);
    if (!last || !last.number || last.watched || last.time < 15) {
      bar.hidden = true;
      return;
    }
    var epIndex = -1;
    for (var i = 0; i < episodes.length; i++) {
      if (episodes[i].number === last.number) { epIndex = i; break; }
    }
    if (epIndex < 0) { bar.hidden = true; return; }
    $("resume-label").textContent = "Continue " + episodes[epIndex].title + " at " + formatTime(last.time);
    $("resume-btn").onclick = function () { playEpisode(epIndex, last.time); };
    bar.hidden = false;
  }

  function renderContinueRow() {
    var row = $("continue-row");
    if (!row) return;
    row.innerHTML = "";
    var cards = [];

    // Up to 4 unfinished episodes sorted by most recently updated
    var unfinished = [];
    for (var i = 0; i < episodes.length; i++) {
      var ep = episodes[i];
      var prog = progressMap[String(ep.number)];
      if (prog && !prog.watched && prog.time >= 15) {
        unfinished.push({ index: i, ep: ep, prog: prog });
      }
    }
    unfinished.sort(function (a, b) {
      return (b.prog.updatedAt || 0) - (a.prog.updatedAt || 0);
    });
    for (var j = 0; j < unfinished.length && j < 4; j++) {
      cards.push({ kind: "episode", data: unfinished[j] });
    }

    // Up to 2 recent live TV channels from profile history
    var seenCh = {};
    var chCount = 0;
    for (var h = 0; h < watchHistory.length && chCount < 2; h++) {
      var item = watchHistory[h];
      if (item && item.kind === "iptv" && item.title && !seenCh[item.title]) {
        for (var ci = 0; ci < channels.length; ci++) {
          if (channels[ci].name === item.title) {
            seenCh[item.title] = true;
            cards.push({ kind: "iptv", index: ci, ch: channels[ci] });
            chCount++;
            break;
          }
        }
      }
    }

    if (!cards.length) {
      row.hidden = true;
      return;
    }

    cards.forEach(function (card) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "continue-card";
      if (card.kind === "episode") {
        var d = card.data;
        var s1 = document.createElement("strong");
        s1.textContent = d.ep.title;
        var m1 = document.createElement("span");
        m1.textContent = "Resume · " + formatTime(d.prog.time);
        btn.appendChild(s1);
        btn.appendChild(m1);
        btn.addEventListener("click", function () { playEpisode(d.index, d.prog.time); });
      } else {
        var s2 = document.createElement("strong");
        s2.textContent = card.ch.name;
        var m2 = document.createElement("span");
        m2.textContent = "Live TV · " + (card.ch.group || "Channel");
        btn.appendChild(s2);
        btn.appendChild(m2);
        btn.addEventListener("click", function () {
          showViewInternal("iptv");
          playChannel(card.index);
        });
      }
      row.appendChild(btn);
    });
    row.hidden = false;
  }

  function populateQualitySelect(selectId, variants) {
    var sel = $(selectId);
    if (!sel) return;
    sel.innerHTML = "";
    var autoOpt = document.createElement("option");
    autoOpt.value = "auto";
    autoOpt.textContent = "Auto";
    sel.appendChild(autoOpt);
    for (var i = 0; i < variants.length; i++) {
      var opt = document.createElement("option");
      opt.value = String(i);
      opt.textContent = variants[i].label || ("Tier " + (i + 1));
      sel.appendChild(opt);
    }
    sel.value = "auto";
  }

  function pickLowBufferVariant(variants) {
    if (!variants || !variants.length) return -1;
    var best480 = -1;
    var best720 = -1;
    for (var i = 0; i < variants.length; i++) {
      var h = variants[i].height || 0;
      if (h > 0 && h <= 480) best480 = i;
      if (h > 0 && h <= 720) best720 = i;
    }
    if (best480 >= 0) return best480;
    if (best720 >= 0) return best720;
    return variants.length - 1;
  }

  function applyQualitySelection(isEpisode, value) {
    var media = isEpisode ? episodeVideo : video;
    var variants = isEpisode ? episodeVariants : iptvVariants;
    var baseUrl = isEpisode ? episodeBaseUrl : iptvBaseUrl;
    var targetWrap = isEpisode ? wrap : iptvWrap;
    if (!baseUrl) return;
    var nextUrl = baseUrl;
    var label = "Auto";
    if (value !== "auto") {
      var idx = Number(value);
      if (isFinite(idx) && variants[idx] && variants[idx].url) {
        nextUrl = variants[idx].url;
        label = variants[idx].label || "Selected";
      }
    }
    var resumeAt = 0;
    if (isEpisode && media.currentTime && isFinite(media.currentTime) && media.currentTime > 1) {
      resumeAt = media.currentTime;
    }
    try {
      media.pause();
      media.src = nextUrl;
      media.load();
      if (isEpisode && resumeAt > 0) pendingResumeTime = resumeAt;
      var p = media.play();
      if (p && p.catch) p.catch(function () {});
      repaintVideoLayer(targetWrap);
    } catch (e) {}
    setStatus("Quality switched to " + label + ".");
  }

  function probeHlsVariants(url, isEpisode) {
    var selectId = isEpisode ? "episode-quality-select" : "iptv-quality-select";
    if (isEpisode) { episodeBaseUrl = url; episodeVariants = []; }
    else { iptvBaseUrl = url; iptvVariants = []; }
    populateQualitySelect(selectId, []);
    if (!url || !/\.m3u8(?:$|[?#])/i.test(url)) return;
    var xhr = new XMLHttpRequest();
    xhr.open("GET", url, true);
    xhr.timeout = 7000;
    xhr.onload = function () {
      var currentBase = isEpisode ? episodeBaseUrl : iptvBaseUrl;
      if (currentBase !== url) return;
      if ((xhr.status >= 200 && xhr.status < 300) || (xhr.status === 0 && xhr.responseText)) {
        var found = core.parseHlsVariants ? core.parseHlsVariants(xhr.responseText, url) : [];
        if (isEpisode) episodeVariants = found;
        else iptvVariants = found;
        populateQualitySelect(selectId, found);
        if (lowBufferMode && found.length > 1) {
          var lowIdx = pickLowBufferVariant(found);
          if (lowIdx >= 0 && $(selectId)) {
            $(selectId).value = String(lowIdx);
            applyQualitySelection(isEpisode, String(lowIdx));
          }
        }
      }
    };
    xhr.onerror = function () {};
    xhr.ontimeout = function () {};
    try { xhr.send(); } catch (e) {}
  }

  function renderEpisodes(filter) {
    var list = $("episodes");
    var q = String(filter || "").toLowerCase();
    list.innerHTML = "";
    var packTag = activeSeriesId === "bangla-dub" ? "BANGLA DUB" : "SALAHUDDIN";
    episodes.forEach(function (ep, index) {
      if (q && ep.title.toLowerCase().indexOf(q) === -1) return;
      var prog = progressMap[String(ep.number)];
      var pct = 0;
      if (prog && prog.duration > 0 && prog.time > 0 && !prog.watched) {
        pct = Math.max(2, Math.min(99, Math.round((prog.time / prog.duration) * 100)));
      }

      var button = document.createElement("button");
      button.type = "button";
      button.className = "episode" + (index === selected ? " active" : "");
      button.setAttribute("data-episode-index", String(index));

      if (!perfMode && artwork && artwork.episodePosterUri) {
        var thumb = document.createElement("img");
        thumb.className = "ep-thumb";
        thumb.src = ep.artwork || artwork.episodePosterUri(ep.number, packTag);
        thumb.alt = "";
        button.appendChild(thumb);
      }

      var body = document.createElement("span");
      body.className = "episode-body";

      var title = document.createElement("span");
      title.className = "ep-title";
      title.textContent = ep.title;
      body.appendChild(title);

      var meta = document.createElement("span");
      meta.className = "ep-meta" + (prog && prog.watched ? " watched" : "");
      if (prog && prog.watched) meta.textContent = "✓ Watched";
      else if (prog && prog.time >= 15) meta.textContent = "Resume at " + formatTime(prog.time);
      else meta.textContent = "Episode " + ep.number;
      body.appendChild(meta);

      if (pct > 0) {
        var bar = document.createElement("span");
        bar.className = "ep-progress";
        var fill = document.createElement("span");
        fill.style.width = pct + "%";
        bar.appendChild(fill);
        body.appendChild(bar);
      }

      button.appendChild(body);
      button.addEventListener("click", function () {
        lastEpisodeFocusIndex = index;
        playEpisode(index, 0);
      });
      list.appendChild(button);
    });
  }

  function playEpisode(index, startAtSeconds) {
    if (index < 0 || index >= episodes.length) return;
    cancelCountdown();
    reconnectAttempts = 0;
    autoSyncAttemptedForError = false;
    selected = index;
    lastEpisodeFocusIndex = index;
    sessionStartMs = Date.now();
    var ep = episodes[index];
    pendingResumeTime = startAtSeconds && startAtSeconds > 5 ? startAtSeconds : 0;

    $("now-title").textContent = ep.title;
    $("previous").disabled = index === 0;
    $("next").disabled = index === episodes.length - 1;
    $("open-provider").disabled = !ep.providerUrl;
    $("open-provider").onclick = function () { openExternalUrl(ep.providerUrl); };

    resetProviderFrame();
    try {
      episodeVideo.pause();
      episodeVideo.removeAttribute("src");
      episodeVideo.load();
    } catch (e) {}
    episodeVideo.playbackRate = Number($("speed-select").value) || 1;
    addHistoryEntry("episode", ep.title, 0);

    if (ep.streamUrl && core.isYouTubeUrl && core.isYouTubeUrl(ep.streamUrl)) {
      var epYtEmbed = core.resolveYouTubeEmbedUrl(ep.streamUrl);
      if (epYtEmbed) {
        if (epYtEmbed.indexOf("enablejsapi=1") < 0) epYtEmbed += "&enablejsapi=1";
        if (ep.subtitleUrl && epYtEmbed.indexOf("cc_load_policy=") < 0) epYtEmbed += "&cc_load_policy=0";
        if (window.location && window.location.origin && /^https?:\/\//i.test(window.location.origin) && epYtEmbed.indexOf("origin=") < 0) {
          epYtEmbed += "&origin=" + encodeURIComponent(window.location.origin);
        }
        $("open-provider").textContent = "OPEN IN YOUTUBE TV ↗";
        $("open-provider").disabled = false;
        $("open-provider").onclick = function () { openYouTubeOnTv(ep.providerUrl || ep.streamUrl); };
        wrap.classList.remove("hls-active");
        wrap.classList.add("active", "yt-active");
        frame.hidden = false;
        frame.onload = function () { pingYouTubeIframeApi(frame); };
        frame.src = epYtEmbed;
        startYouTubeSubtitlePolling();
        if (bnSubsEnabled && ep.subtitleUrl) {
          loadRemoteSubtitle(ep.subtitleUrl, ep.subtitleLabel || ("Bangla S02E" + pad2(ep.number)));
        }
        setStatus("Opened YouTube: " + ep.title + " · If blank on TV, press OPEN IN YOUTUBE TV ↗.");
      }
    } else if (ep.streamUrl) {
      $("open-provider").textContent = "OPEN PLAYER PAGE ↗";
      $("open-provider").disabled = !ep.providerUrl;
      $("open-provider").onclick = function () { openExternalUrl(ep.providerUrl); };
      frame.hidden = true;
      wrap.classList.remove("yt-active");
      wrap.classList.add("active", "hls-active");
      stopManualSubClock();
      if (ytListenTimer) { clearInterval(ytListenTimer); ytListenTimer = null; }
      episodeVideo.src = ep.streamUrl;
      episodeVideo.load();
      probeHlsVariants(ep.streamUrl, true);
      if (bnSubsEnabled && ep.subtitleUrl) {
        loadRemoteSubtitle(ep.subtitleUrl, ep.subtitleLabel || ("Bangla S02E" + pad2(ep.number)));
      }
      setStatus(
        pendingResumeTime > 0
          ? "Resuming " + ep.title + " at " + formatTime(pendingResumeTime) + "…"
          : "Loading " + ep.title + "…"
      );
      try {
        var result = episodeVideo.play();
        if (result && result.catch) {
          result.catch(function () {
            setStatus("Press Play to start " + ep.title + ", or press GREEN to sync fresh links.");
          });
        }
      } catch (e) {
        setStatus("HLS playback could not start. Press GREEN to sync fresh links.");
      }
    } else if (ep.providerUrl) {
      $("open-provider").textContent = "OPEN PLAYER PAGE ↗";
      wrap.classList.remove("hls-active", "yt-active");
      frame.hidden = false;
      frame.src = ep.providerUrl;
      wrap.classList.add("active");
      setStatus("Opened provider player for " + ep.title + ".");
    }
    if ($("episode-pip-title")) $("episode-pip-title").textContent = ep.title;
    undockPlayer("iptv", true);
    showViewInternal("episodes");
    renderEpisodes($("search").value);
    updateResumeBar();
    renderContinueRow();
  }

  function skipIntro() {
    if (currentViewName() !== "iptv" && isEpisodeYouTubeActive()) {
      var target = ytDurationSec > 0 ? Math.min(ytDurationSec, ytSubCurrentSec + skipIntroSec) : ytSubCurrentSec + skipIntroSec;
      ytSubCurrentSec = target;
      sendYtCommand(frame, "seekTo", [target, true]);
      updateEpisodeYtControlsUi();
      updateSubtitleOverlay(target);
      setStatus("Skipped intro (+" + skipIntroSec + "s).");
      return;
    }
    if (currentViewName() === "iptv" && isIptvYouTubeActive()) {
      var itarget = iptvYtDurationSec > 0 ? Math.min(iptvYtDurationSec, iptvYtCurrentSec + skipIntroSec) : iptvYtCurrentSec + skipIntroSec;
      iptvYtCurrentSec = itarget;
      sendYtCommand(ytFrame, "seekTo", [itarget, true]);
      updateIptvYtControlsUi();
      return;
    }
    var v = activeVideo();
    if (!v) return;
    try {
      var lim = v.duration && isFinite(v.duration) ? v.duration : Infinity;
      v.currentTime = Math.min(lim, (v.currentTime || 0) + skipIntroSec);
      setStatus("Skipped intro (+" + skipIntroSec + "s).");
    } catch (e) {}
  }

  function moveEpisode(delta) {
    if (!episodes.length) return;
    var next = selected < 0 ? 0 : selected + delta;
    if (next >= 0 && next < episodes.length) playEpisode(next, 0);
  }

  function stopPlayback() {
    cancelCountdown();
    var active = activeVideo();
    try {
      active.pause();
      if (active === episodeVideo && selected >= 0) {
        saveEpisodeProgress(selected, episodeVideo.currentTime || 0, episodeVideo.duration || 0, false);
        renderEpisodes($("search").value);
        updateResumeBar();
      }
      active.currentTime = 0;
    } catch (e) {}
    setStatus("Playback stopped.");
  }

  function isNativeFullscreen() {
    return !!(
      document.fullscreenElement ||
      document.webkitFullscreenElement ||
      document.mozFullScreenElement ||
      (episodeVideo && episodeVideo.webkitDisplayingFullscreen) ||
      (video && video.webkitDisplayingFullscreen)
    );
  }

  function exitNativeFullscreen() {
    try { if (episodeVideo && episodeVideo.webkitDisplayingFullscreen && episodeVideo.webkitExitFullscreen) episodeVideo.webkitExitFullscreen(); } catch (e) {}
    try { if (video && video.webkitDisplayingFullscreen && video.webkitExitFullscreen) video.webkitExitFullscreen(); } catch (e) {}
    if (document.exitFullscreen && document.fullscreenElement) {
      try { document.exitFullscreen(); } catch (e) {}
    } else if (document.webkitExitFullscreen && document.webkitFullscreenElement) {
      try { document.webkitExitFullscreen(); } catch (e) {}
    } else if (document.mozCancelFullScreen && document.mozFullScreenElement) {
      try { document.mozCancelFullScreen(); } catch (e) {}
    }
  }

  function syncFullscreenLabels() {
    var epFs = wrap.classList.contains("fullscreen");
    var iptvFs = iptvWrap.classList.contains("fullscreen");
    if ($("fullscreen")) $("fullscreen").textContent = epFs ? "✕ MINI" : "⛶ FULLSCREEN";
    if ($("episode-fullscreen")) $("episode-fullscreen").textContent = epFs ? "✕ MINI" : "⛶ FULL";
    if ($("iptv-fullscreen-top")) $("iptv-fullscreen-top").textContent = iptvFs ? "✕ MINI" : "⛶ FULLSCREEN";
    if ($("iptv-fullscreen")) $("iptv-fullscreen").textContent = iptvFs ? "✕ MINI" : "⛶ FULL";
  }

  function repaintVideoLayer(element) {
    try {
      var vid = element === iptvWrap ? video : episodeVideo;
      if (element) { void element.offsetHeight; }
      if (vid) {
        vid.style.visibility = "hidden";
        void vid.offsetHeight;
        vid.style.visibility = "visible";
      }
    } catch (e) {}
  }

  function resetProviderFrame() {
    try {
      var curSrc = frame.getAttribute("src") || "";
      if (!curSrc || curSrc === "about:blank") return;
      if (frame.contentWindow && frame.contentWindow.location && frame.contentWindow.location.replace) {
        frame.contentWindow.location.replace("about:blank");
      } else {
        frame.removeAttribute("src");
      }
    } catch (e) {
      try { frame.removeAttribute("src"); } catch (e2) {}
    }
  }

  function resetYtFrame() {
    if (!ytFrame) return;
    try {
      var curSrc = ytFrame.getAttribute("src") || "";
      if (curSrc && curSrc !== "about:blank") {
        if (ytFrame.contentWindow && ytFrame.contentWindow.location && ytFrame.contentWindow.location.replace) {
          ytFrame.contentWindow.location.replace("about:blank");
        } else {
          ytFrame.removeAttribute("src");
        }
      }
    } catch (e) {
      try { ytFrame.removeAttribute("src"); } catch (e2) {}
    }
    ytFrame.hidden = true;
  }

  function focusFirstListItem() {
    var selector = currentViewName() === "iptv" ? "#channels .channel-btn, #channels button" : "#episodes button";
    var first = document.querySelector(selector);
    if (first && first.focus) {
      first.focus();
      return true;
    }
    var fallbackTab = currentViewName() === "iptv" ? $("tab-iptv") : $("tab-episodes");
    if (fallbackTab && fallbackTab.focus) fallbackTab.focus();
    return false;
  }

  function toggleFullscreen(element) {
    var wasFs = element.classList.contains("fullscreen") || isNativeFullscreen();
    if (wasFs) {
      wrap.classList.remove("fullscreen");
      iptvWrap.classList.remove("fullscreen");
      hideFsOsd();
      if ($("fs-guide-overlay")) $("fs-guide-overlay").hidden = true;
      exitNativeFullscreen();
      syncFullscreenLabels();
      repaintVideoLayer(element);
      var miniBtn = element === iptvWrap ? $("iptv-fullscreen-top") : $("fullscreen");
      if (miniBtn && miniBtn.focus) miniBtn.focus();
      setStatus("Returned to mini screen.");
      return;
    }
    wrap.classList.remove("fullscreen");
    iptvWrap.classList.remove("fullscreen");
    element.classList.add("fullscreen");
    syncFullscreenLabels();
    repaintVideoLayer(element);
    if (element === iptvWrap) showFsOsd();
    var exitBtn = element === iptvWrap ? $("iptv-exit-fs") : $("episode-exit-fs");
    if (exitBtn && exitBtn.focus) exitBtn.focus();
    setStatus("Fullscreen mode. Press BACK or ✕ EXIT FULLSCREEN for mini screen.");
  }

  function back() {
    if (screenOffActive) { setScreenOffMode(false); return; }
    if (!$("pin-modal").hidden) { closePinModal(); return; }
    if (!$("add-playlist-modal").hidden) { $("add-playlist-modal").hidden = true; return; }
    if (!$("epg-modal").hidden) { $("epg-modal").hidden = true; return; }
    if (!$("remote-drawer").hidden) { $("remote-drawer").hidden = true; return; }
    if ($("fs-guide-overlay") && !$("fs-guide-overlay").hidden) { toggleFsGuideOverlay(false); return; }
    if ($("live-surf-dock") && !$("live-surf-dock").hidden) { toggleLiveSurfDock(false); return; }
    if (!$("mini-guide").hidden) { $("mini-guide").hidden = true; return; }
    if (!$("countdown-overlay").hidden) { cancelCountdown(); return; }

    var activeEl = document.activeElement;
    if (activeEl && activeEl.tagName) {
      var activeTag = activeEl.tagName.toUpperCase();
      if (activeTag === "INPUT" || activeTag === "TEXTAREA") {
        var inputType = String(activeEl.type || "text").toLowerCase();
        if (inputType !== "range" && inputType !== "button" && inputType !== "submit") {
          try { activeEl.blur(); } catch (e) {}
          focusFirstListItem();
          setStatus("Left text box.");
          return;
        }
      }
    }

    if (wrap.classList.contains("fullscreen") || (isNativeFullscreen() && (document.fullscreenElement === wrap || document.webkitFullscreenElement === wrap))) {
      toggleFullscreen(wrap);
      return;
    }
    if (iptvWrap.classList.contains("fullscreen") || (isNativeFullscreen() && (document.fullscreenElement === iptvWrap || document.webkitFullscreenElement === iptvWrap))) {
      toggleFullscreen(iptvWrap);
      return;
    }
    if (isNativeFullscreen()) {
      exitNativeFullscreen();
      return;
    }
    if ($("zap-banner") && !$("zap-banner").hidden) { $("zap-banner").hidden = true; return; }
    if (currentViewName() !== "episodes") {
      showViewInternal("episodes");
      if (!$("episodes").children.length) renderEpisodes("");
      focusFirstListItem();
      return;
    }
    if (wrap.classList.contains("active")) {
      var prevIdx = lastEpisodeFocusIndex;
      if (selected >= 0) {
        try {
          saveEpisodeProgress(selected, episodeVideo.currentTime || 0, episodeVideo.duration || 0, false);
          if (sessionStartMs > 0 && watchHistory.length) {
            watchHistory[0].duration = Math.max(watchHistory[0].duration || 0, Math.round((Date.now() - sessionStartMs) / 1000));
            safeStore(profileKey("history"), watchHistory);
          }
        } catch (e) {}
      }
      resetProviderFrame();
      try {
        episodeVideo.pause();
        episodeVideo.removeAttribute("src");
        episodeVideo.load();
      } catch (e) {}
      wrap.classList.remove("active");
      wrap.classList.remove("hls-active");
      $("sub-overlay").hidden = true;
      selected = -1;
      $("now-title").textContent = "Select an episode";
      $("previous").disabled = true;
      $("next").disabled = true;
      $("open-provider").disabled = true;
      showViewInternal("episodes");
      renderEpisodes($("search").value);
      if (!$("episodes").children.length && episodes.length) {
        $("search").value = "";
        renderEpisodes("");
      }
      updateResumeBar();
      var targetBtn = $("episodes").querySelector('[data-episode-index="' + prevIdx + '"]');
      if (targetBtn && targetBtn.focus) targetBtn.focus();
      else focusFirstListItem();
      setStatus("Returned to episode list.");
      return;
    }
    if (window.webOS && window.webOS.platformBack) {
      try { window.webOS.platformBack(); return; } catch (e) {}
    }
    focusFirstListItem();
    setStatus("Already on episode list. Press Home on remote to exit.");
  }

  function favKey(ch) { return ch && ch.url ? core.stripQuery(ch.url) : ""; }
  function chDisplayName(ch) {
    if (!ch) return "";
    var k = favKey(ch);
    return (k && customNames[k]) ? customNames[k] : (ch.name || "");
  }
  function isFav(ch) { var k = favKey(ch); return !!(favorites[k] || favorites[ch.url]); }
  function isMyTop(ch) {
    var k = favKey(ch);
    return !!(k && customTopList.indexOf(k) >= 0);
  }
  function toggleMyTop(ch) {
    var k = favKey(ch);
    if (!k) return;
    var idx = customTopList.indexOf(k);
    if (idx >= 0) customTopList.splice(idx, 1);
    else {
      if (customTopList.length >= 20) customTopList.shift();
      customTopList.push(k);
    }
    safeStore(profileKey("customTopList"), customTopList);
    updateCustomizerButtons();
    renderChannels();
  }
  function toggleHiddenChannel(ch) {
    var k = favKey(ch);
    if (!k) return;
    if (hiddenChannels[k]) delete hiddenChannels[k];
    else hiddenChannels[k] = true;
    safeStore(profileKey("hiddenChannels"), hiddenChannels);
    updateCustomizerButtons();
    renderQuickBar();
    renderChannels();
  }
  function toggleFav(ch) {
    var k = favKey(ch);
    if (!k) return;
    if (favorites[k] || favorites[ch.url]) { delete favorites[k]; delete favorites[ch.url]; }
    else favorites[k] = true;
    safeStore(profileKey("favorites"), favorites);
    renderQuickBar();
    renderChannels();
  }

  function findChannelIndexByUrlKey(key) {
    if (!key) return -1;
    for (var i = 0; i < channels.length; i++) {
      if (favKey(channels[i]) === key) return i;
    }
    return -1;
  }

  function assignSpeedDial(slotNum, ch) {
    if (!ch || !ch.url) return;
    var key = favKey(ch);
    speedDials[String(slotNum)] = { url: key, name: chDisplayName(ch) };
    safeStore(profileKey("speedDials"), speedDials);
    renderSpeedDialGrid();
    renderQuickBar();
  }

  function clearSpeedDial(slotNum) {
    delete speedDials[String(slotNum)];
    safeStore(profileKey("speedDials"), speedDials);
    renderSpeedDialGrid();
    renderQuickBar();
  }

  function pinActiveChannelToNextDial() {
    if (selectedChannel < 0 || !channels[selectedChannel]) return;
    var ch = channels[selectedChannel];
    var key = favKey(ch);
    var slot = 0;
    for (var s = 1; s <= 9; s++) {
      if (speedDials[String(s)] && speedDials[String(s)].url === key) {
        clearSpeedDial(s);
        $("iptv-status").textContent = "Removed " + chDisplayName(ch) + " from Speed-Dial " + s + ".";
        return;
      }
      if (!slot && !speedDials[String(s)]) slot = s;
    }
    if (!slot) slot = 1;
    assignSpeedDial(slot, ch);
    $("iptv-status").textContent = "Pinned " + chDisplayName(ch) + " to Speed-Dial ⚡" + slot + "!";
  }

  function playSpeedDialSlot(slotNum) {
    var entry = speedDials[String(slotNum)];
    if (!entry || !entry.url) return false;
    var idx = findChannelIndexByUrlKey(entry.url);
    if (idx >= 0) {
      showViewInternal("iptv");
      playChannel(idx);
      return true;
    }
    return false;
  }

  function renderSpeedDialGrid() {
    var grid = $("speed-dial-grid");
    if (!grid) return;
    grid.innerHTML = "";
    for (var s = 1; s <= 9; s++) {
      (function (slot) {
        var entry = speedDials[String(slot)];
        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "dial-slot" + (entry ? " filled" : "");
        var h = document.createElement("strong");
        h.textContent = "⚡ SLOT " + slot + (entry ? " · ✕ CLEAR" : " · PIN CUR");
        var lbl = document.createElement("span");
        lbl.textContent = entry ? entry.name : "(Empty)";
        btn.appendChild(h);
        btn.appendChild(lbl);
        btn.addEventListener("click", function () {
          if (entry) {
            if (!playSpeedDialSlot(slot)) clearSpeedDial(slot);
          } else if (selectedChannel >= 0 && channels[selectedChannel]) {
            assignSpeedDial(slot, channels[selectedChannel]);
            if ($("cust-ch-status")) $("cust-ch-status").textContent = "Assigned " + chDisplayName(channels[selectedChannel]) + " to Speed-Dial " + slot + ".";
          } else if (channels.length > 0) {
            assignSpeedDial(slot, channels[0]);
          }
        });
        btn.addEventListener("contextmenu", function (ev) {
          ev.preventDefault();
          clearSpeedDial(slot);
        });
        grid.appendChild(btn);
      })(s);
    }
  }

  function populateChannelCustomizerSelect() {
    var sel = $("cust-ch-select");
    var alarmSel = $("alarm-ch-input");
    if (!sel && !alarmSel) return;
    var targets = [];
    if (sel) targets.push(sel);
    if (alarmSel) targets.push(alarmSel);
    for (var t = 0; t < targets.length; t++) {
      var el = targets[t];
      var prev = el.value;
      el.innerHTML = "";
      var limit = Math.min(channels.length, 300);
      for (var i = 0; i < limit; i++) {
        var opt = document.createElement("option");
        opt.value = String(i);
        opt.textContent = pad3(i + 1) + " · " + chDisplayName(channels[i]);
        el.appendChild(opt);
      }
      if (selectedChannel >= 0 && selectedChannel < limit) el.value = String(selectedChannel);
      else if (prev && Number(prev) < limit) el.value = prev;
    }
  }

  function updateCustomizerButtons() {
    var sel = $("cust-ch-select");
    if (!sel) return;
    var idx = parseInt(sel.value, 10);
    var ch = (isFinite(idx) && channels[idx]) ? channels[idx] : null;
    if ($("cust-ch-rename")) $("cust-ch-rename").value = ch ? chDisplayName(ch) : "";
    if ($("cust-ch-top-btn")) {
      var onTop = ch && isMyTop(ch);
      $("cust-ch-top-btn").textContent = onTop ? "★ IN TOP 20" : "★ MY TOP 20";
      toggleClass($("cust-ch-top-btn"), "selected", !!onTop);
    }
    if ($("cust-ch-hide-btn")) {
      var isHid = ch && !!hiddenChannels[favKey(ch)];
      $("cust-ch-hide-btn").textContent = isHid ? "UNHIDE CH" : "HIDE CH";
      toggleClass($("cust-ch-hide-btn"), "selected", !!isHid);
    }
    if ($("cust-show-hidden-btn")) {
      $("cust-show-hidden-btn").textContent = "SHOW HIDDEN: " + (showHiddenMode ? "ON" : "OFF");
      toggleClass($("cust-show-hidden-btn"), "selected", showHiddenMode);
    }
  }

  function renderQuickBar() {
    var bar = $("quick-bar");
    bar.innerHTML = "";
    var pinned = [];
    var seenKey = {};
    for (var s = 1; s <= 9 && pinned.length < 9; s++) {
      var sd = speedDials[String(s)];
      if (sd && sd.url) {
        var sdIdx = findChannelIndexByUrlKey(sd.url);
        if (sdIdx >= 0) {
          seenKey[sd.url] = true;
          pinned.push({ ch: channels[sdIdx], idx: sdIdx, slotLabel: "⚡" + s });
        }
      }
    }
    for (var i = 0; i < channels.length && pinned.length < 9; i++) {
      var k = favKey(channels[i]);
      if (isFav(channels[i]) && !seenKey[k] && !hiddenChannels[k]) {
        pinned.push({ ch: channels[i], idx: i, slotLabel: String(pinned.length + 1) });
      }
    }
    if (!pinned.length) { bar.hidden = true; return; }
    pinned.forEach(function (item) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "quick-btn";
      btn.textContent = item.slotLabel + " " + chDisplayName(item.ch);
      btn.addEventListener("click", function () { playChannel(item.idx); });
      bar.appendChild(btn);
    });
    bar.hidden = false;
  }

  function toggleCurrentFavorite() {
    var ch = selectedChannel >= 0 ? channels[selectedChannel] : null;
    if (!ch && episodes[selected]) ch = { url: episodes[selected].streamUrl, name: episodes[selected].title };
    if (!ch) return;
    toggleFav(ch);
    var msg = (isFav(ch) ? "Added to" : "Removed from") + " favourites: " + ch.name;
    if (currentViewName() === "iptv") $("iptv-status").textContent = msg;
    else setStatus(msg);
  }

  function toggleAutoNext() {
    autoNext = !autoNext;
    var btn = $("auto-next");
    btn.textContent = "AUTO-NEXT: " + (autoNext ? "ON" : "OFF");
    toggleClass(btn, "selected", autoNext);
    btn.setAttribute("aria-pressed", autoNext ? "true" : "false");
    safeStore("ashika.autoNext", autoNext);
    setStatus("Auto-Next " + (autoNext ? "enabled." : "disabled."));
  }

  function refreshPlaylistSelector() {
    var select = $("playlist-select");
    select.innerHTML = "";
    var bdixList = buildBdixChannels();
    if (bdixList.length > 0) {
      var optBdix = document.createElement("option");
      optBdix.value = "bdix-iptv";
      optBdix.textContent = "BDIX IPTV · Live TV (" + bdixList.length + ")";
      select.appendChild(optBdix);
    }
    var optBuiltIn = document.createElement("option");
    optBuiltIn.value = "builtin";
    optBuiltIn.textContent = "Salahuddin Ayyubi (Built-in)";
    select.appendChild(optBuiltIn);
    playlists.forEach(function (pl) {
      var opt = document.createElement("option");
      opt.value = pl.id;
      opt.textContent = pl.name + " (" + pl.channels.length + ")";
      select.appendChild(opt);
    });
    if (activePlaylistId === "bdix-iptv" && !bdixList.length) {
      activePlaylistId = "builtin";
    }
    select.value = activePlaylistId;
    $("delete-playlist").disabled = activePlaylistId === "builtin" || activePlaylistId === "bdix-iptv";
  }

  function switchPlaylist(id) {
    activePlaylistId = id;
    selectedChannel = -1;
    if (id === "bdix-iptv") {
      channels = buildBdixChannels();
      if ($("playlist-url")) $("playlist-url").value = DEFAULT_BDIX_PLAYLIST_URL;
      if ($("playlist-text")) $("playlist-text").value = "";
      $("iptv-status").textContent = "Loaded BDIX IPTV (" + channels.length + " live HLS channels).";
    } else if (id === "builtin") {
      channels = buildBuiltInChannels();
      $("playlist-text").value = core.buildM3U(channels);
      $("iptv-status").textContent = "Switched to built-in Salahuddin Ayyubi playlist.";
    } else {
      for (var i = 0; i < playlists.length; i++) {
        if (playlists[i].id === id) {
          channels = playlists[i].channels.slice();
          $("playlist-text").value = core.buildM3U(channels);
          $("iptv-status").textContent = "Switched to playlist: " + playlists[i].name + " (" + channels.length + " channels).";
          break;
        }
      }
    }
    refreshPlaylistSelector();
    refreshGroups();
    renderQuickBar();
    renderSpeedDialGrid();
    populateChannelCustomizerSelect();
    updateCustomizerButtons();
    renderChannels();
  }

  function saveNamedPlaylist(name, parsedChannels, sourceUrl) {
    var cleanName = String(name || "").trim() || ("Playlist " + (playlists.length + 1));
    var id = "pl-" + Date.now();
    var entry = { id: id, name: cleanName, channels: parsedChannels, updatedAt: Date.now() };
    if (sourceUrl) entry.url = sourceUrl;
    playlists.push(entry);
    activePlaylistId = id;
    var saved = true;
    try {
      localStorage.setItem("ashika.playlists", JSON.stringify(playlists));
    } catch (e) {
      saved = false;
    }
    refreshPlaylistSelector();
    return saved;
  }

  function pad3(n) {
    var s = String(Math.floor(Math.abs(n)));
    while (s.length < 3) s = "0" + s;
    return s;
  }

  function updateTvClock() {
    var d;
    if (tvSystemTimeUtc && tvSystemTimeReceivedAt) {
      d = new Date(tvSystemTimeUtc + (Date.now() - tvSystemTimeReceivedAt) + tvSystemTimeOffset * 60000);
    } else {
      d = new Date();
    }
    var h = tvSystemTimeUtc ? d.getUTCHours() : d.getHours();
    var m = tvSystemTimeUtc ? d.getUTCMinutes() : d.getMinutes();
    var ampm = h >= 12 ? "PM" : "AM";
    var h12 = h % 12;
    if (h12 === 0) h12 = 12;
    var text = h12 + ":" + pad2(m) + " " + ampm;
    var zone = tvSystemTimeZone || "";
    var watermarkText = core.formatLocalWatermarkTime
      ? core.formatLocalWatermarkTime({ hour: h, minute: m }, zone, false)
      : (text + (zone ? " " + zone : ""));
    if ($("tv-clock")) $("tv-clock").textContent = text;
    if ($("fs-osd-clock")) $("fs-osd-clock").textContent = text;
    if ($("stage-clock-overlay")) $("stage-clock-overlay").textContent = text;
    if ($("screen-off-clock")) $("screen-off-clock").textContent = text;
    var watermarkClocks = document.querySelectorAll("[data-watermark-clock]");
    for (var i = 0; i < watermarkClocks.length; i++) {
      watermarkClocks[i].textContent = watermarkText;
      watermarkClocks[i].hidden = !watermarkClockEnabled;
    }
  }

  function updateWatermarkClockUi() {
    var btn = $("watermark-clock-btn");
    if (btn) {
      btn.textContent = "TIME WATERMARK: " + (watermarkClockEnabled ? "ON" : "OFF");
      toggleClass(btn, "selected", watermarkClockEnabled);
    }
    updateTvClock();
  }

  function subscribeTvSystemTime() {
    if (!window.webOS || !window.webOS.service || !window.webOS.service.request) return;
    try {
      window.webOS.service.request("luna://com.palm.systemservice", {
        method: "time/getSystemTime",
        parameters: { subscribe: true },
        onSuccess: function (response) {
          if (!response || response.returnValue !== true || !isFinite(Number(response.utc))) return;
          tvSystemTimeUtc = Number(response.utc);
          tvSystemTimeReceivedAt = Date.now();
          tvSystemTimeOffset = isFinite(Number(response.offset)) ? Number(response.offset) : 0;
          tvSystemTimeZone = String(response.TZ || response.timezone || "");
          if (tvSystemTimeZone === "Asia/Dhaka") tvSystemTimeZone = "BDT";
          updateTvClock();
        },
        onFailure: function () {
          tvSystemTimeUtc = 0;
          tvSystemTimeReceivedAt = 0;
          updateTvClock();
        },
        subscribe: true,
        resubscribe: true
      });
    } catch (e) {
      tvSystemTimeUtc = 0;
      tvSystemTimeReceivedAt = 0;
    }
  }

  function showZapBanner(index, ch) {
    var banner = $("zap-banner");
    if (!banner || !ch) return;
    $("zap-num").textContent = pad3(index + 1);
    $("zap-title").textContent = ch.name || "Channel";
    var logoEl = $("zap-logo");
    if (logoEl) {
      if (!perfMode && ch.logo) {
        logoEl.src = ch.logo;
        logoEl.hidden = false;
        logoEl.onerror = function () { this.hidden = true; };
      } else {
        logoEl.hidden = true;
      }
    }
    var nn = ch.tvgId ? core.getNowNext(epgMap, ch.tvgId, Date.now()) : { now: null, next: null };
    var mirrors = getMirrorsForChannel(ch);
    var srcSuffix = mirrors.length > 1 ? (" · " + (activeMirrorIdx + 1) + "/" + mirrors.length + " sources") : "";
    $("zap-meta").textContent = "LIVE · " + (nn.now ? nn.now.title : (ch.group || "Live TV")) + srcSuffix;
    var nextEl = $("zap-next");
    if (nextEl) {
      if (nn.next) {
        nextEl.textContent = "Next: " + nn.next.title + " (" + formatClock(nn.next.start) + ")";
        nextEl.hidden = false;
      } else {
        nextEl.hidden = true;
      }
    }
    var progWrap = $("zap-progress");
    var progBar = $("zap-progress-bar");
    if (progWrap && progBar) {
      if (nn.now && nn.now.stop > nn.now.start) {
        var pct = Math.max(2, Math.min(100, Math.round(((Date.now() - nn.now.start) / (nn.now.stop - nn.now.start)) * 100)));
        progBar.style.width = pct + "%";
        progWrap.hidden = false;
      } else {
        progWrap.hidden = true;
      }
    }
    banner.hidden = false;
    if (zapTimer) clearTimeout(zapTimer);
    zapTimer = setTimeout(function () {
      banner.hidden = true;
      zapTimer = null;
    }, 4500);
  }

  function recallLastChannel() {
    if (lastChannelIndex >= 0 && lastChannelIndex < channels.length) {
      showViewInternal("iptv");
      channelPage = Math.floor(lastChannelIndex / CHANNEL_PAGE_SIZE);
      playChannel(lastChannelIndex);
    } else {
      $("iptv-status").textContent = "No previous channel yet.";
    }
  }

  function getFilteredChannelItems() {
    var search = $("channel-search").value.toLowerCase();
    var group = $("group-filter").value;
    var nowMs = Date.now();
    var items = [];
    if (showRecent) {
      for (var r = 0; r < recentChannelUrls.length; r++) {
        var key = recentChannelUrls[r];
        for (var j = 0; j < channels.length; j++) {
          var rc = channels[j];
          var rKey = favKey(rc);
          if (rKey === key) {
            if (!showHiddenMode && hiddenChannels[rKey]) break;
            if (search && !(core.matchesChannelSearch(rc, search) || chDisplayName(rc).toLowerCase().indexOf(search) >= 0)) break;
            items.push({ index: j, ch: rc, isDead: !!deadChannelMap[rKey] });
            break;
          }
        }
      }
      return core.sortChannels ? core.sortChannels(items, channelSortMode) : items;
    }
    for (var i = 0; i < channels.length; i++) {
      var ch = channels[i];
      var k = favKey(ch);
      if (!showHiddenMode && hiddenChannels[k]) continue;
      if (showFavorites && !isFav(ch)) continue;
      if (showMyTopOnly && !isMyTop(ch)) continue;
      if (group === "__radar") {
        if (!isLiveEventShow(ch, nowMs)) continue;
      } else if (group === "__epg") {
        if (!ch.tvgId || !epgMap[ch.tvgId] || !epgMap[ch.tvgId].length) continue;
      } else if (group === "__mirrored") {
        if (getMirrorsForChannel(ch).length < 2) continue;
      } else if (group === "__mytop") {
        if (!isMyTop(ch)) continue;
      } else if (group && ch.group !== group) {
        continue;
      }
      if (search && !(core.matchesChannelSearch(ch, search) || chDisplayName(ch).toLowerCase().indexOf(search) >= 0)) continue;
      var isDead = !!deadChannelMap[k];
      if (hideDeadChannels && isDead) continue;
      items.push({ index: i, ch: ch, isDead: isDead });
    }
    if (favFirstMode && !showFavorites && !showMyTopOnly) {
      items.sort(function (a, b) {
        var fa = isFav(a.ch) ? 0 : 1;
        var fb = isFav(b.ch) ? 0 : 1;
        if (fa !== fb) return fa - fb;
        return a.index - b.index;
      });
    }
    return core.sortChannels ? core.sortChannels(items, channelSortMode) : items;
  }

  function renderForYouRow() {
    var host = $("for-you-row");
    if (!host) return;
    host.innerHTML = "";
    if (!channels.length) { host.hidden = true; return; }
    var picks = [];
    var seen = {};
    function addIndex(index) {
      var ch = channels[index];
      if (!ch || !ch.url || seen[ch.url]) return;
      if (activeProfile === "kids" && isRestrictedGroup(ch.group)) return;
      seen[ch.url] = true;
      picks.push(index);
    }
    for (var r = 0; r < recentChannelUrls.length && picks.length < 4; r++) {
      var recentKey = recentChannelUrls[r];
      for (var i = 0; i < channels.length; i++) {
        var urlKey = core.stripQuery ? core.stripQuery(channels[i].url) : channels[i].url;
        if (urlKey === recentKey) { addIndex(i); break; }
      }
    }
    for (var f = 0; f < channels.length && picks.length < 7; f++) {
      if (isFav(channels[f])) addIndex(f);
    }
    if (!picks.length) { host.hidden = true; return; }
    var title = document.createElement("span");
    title.className = "for-you-title";
    title.textContent = "FOR YOU · " + String(activeProfile || "HOME").toUpperCase();
    host.appendChild(title);
    for (var p = 0; p < picks.length; p++) {
      (function (index) {
        var ch = channels[index];
        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "for-you-card";
        var name = document.createElement("strong");
        name.textContent = chDisplayName(ch);
        var meta = document.createElement("span");
        meta.textContent = isFav(ch) ? "★ FAVOURITE" : "◷ RECENT";
        btn.appendChild(name);
        btn.appendChild(meta);
        btn.addEventListener("click", function () { playChannel(index); });
        host.appendChild(btn);
      })(picks[p]);
    }
    host.hidden = false;
  }

  function renderChannels() {
    var list = $("channel-list");
    var pager = $("channel-pager");
    list.innerHTML = "";
    var filtered = getFilteredChannelItems();
    var totalShown = filtered.length;
    var totalPages = Math.max(1, Math.ceil(totalShown / CHANNEL_PAGE_SIZE));
    if (channelPage >= totalPages) channelPage = totalPages - 1;
    if (channelPage < 0) channelPage = 0;

    var start = channelPage * CHANNEL_PAGE_SIZE;
    var end = Math.min(totalShown, start + CHANNEL_PAGE_SIZE);
    var nowMs = Date.now();

    for (var k = start; k < end; k++) {
      (function (item) {
        var ch = item.ch;
        var index = item.index;
        var locked = isRestrictedGroup(ch.group);
        var row = document.createElement("div");
        row.className = "channel-row" + (index === selectedChannel ? " active" : "") + (item.isDead ? " dead" : "");

        var selectBtn = document.createElement("button");
        selectBtn.type = "button";
        selectBtn.className = "channel-select";
        var numEl = document.createElement("span");
        numEl.className = "channel-num";
        numEl.textContent = pad3(index + 1);
        selectBtn.appendChild(numEl);
        if (!perfMode && ch.logo) {
          var img = document.createElement("img");
          img.className = "channel-logo";
          img.src = ch.logo;
          img.alt = "";
          img.onerror = function () { this.style.display = "none"; };
          selectBtn.appendChild(img);
        }
        var info = document.createElement("span");
        info.style.minWidth = "0";
        info.style.flex = "1";
        var name = document.createElement("span");
        name.className = "channel-name";
        name.textContent = (locked ? "[PIN] " : "") + chDisplayName(ch);
        if (isLiveEventShow(ch, nowMs)) {
          var liveEvTag = document.createElement("span");
          liveEvTag.className = "live-event-badge";
          liveEvTag.textContent = "⚡ LIVE";
          name.appendChild(liveEvTag);
        }
        var mirrors = getMirrorsForChannel(ch);
        if (mirrors.length > 1) {
          var mirrorTag = document.createElement("span");
          mirrorTag.className = "channel-mirror-tag";
          mirrorTag.textContent = "×" + mirrors.length;
          name.appendChild(mirrorTag);
        }
        if (item.isDead) {
          var deadTag = document.createElement("span");
          deadTag.className = "channel-dead-tag";
          deadTag.textContent = "OFFLINE";
          name.appendChild(deadTag);
        }
        var cat = document.createElement("span");
        cat.className = "channel-group";
        var nn = ch.tvgId ? core.getNowNext(epgMap, ch.tvgId, nowMs) : { now: null };
        cat.textContent = nn.now ? "Now: " + nn.now.title : (ch.group || "Other");
        info.appendChild(name);
        info.appendChild(cat);
        selectBtn.appendChild(info);
        selectBtn.addEventListener("click", function () { playChannel(index); });

        var starBtn = document.createElement("button");
        starBtn.type = "button";
        starBtn.className = "channel-fav";
        var starred = isFav(ch);
        starBtn.textContent = starred ? "★" : "☆";
        starBtn.setAttribute("aria-label", (starred ? "Remove " : "Add ") + chDisplayName(ch) + " favourites");
        starBtn.setAttribute("aria-pressed", starred ? "true" : "false");
        starBtn.addEventListener("click", function () { toggleFav(ch); });

        row.appendChild(selectBtn);
        row.appendChild(starBtn);
        list.appendChild(row);
      })(filtered[k]);
    }

    if (pager) {
      pager.hidden = totalPages <= 1;
      if ($("channel-page-label")) $("channel-page-label").textContent = (channelPage + 1) + " / " + totalPages;
      if ($("ch-prev-page")) $("ch-prev-page").disabled = channelPage <= 0;
      if ($("ch-next-page")) $("ch-next-page").disabled = channelPage >= totalPages - 1;
    }

    $("channel-count").textContent = totalShown + " / " + channels.length + " CHANNELS";
    if (!totalShown) {
      var empty = document.createElement("p");
      empty.className = "empty";
      empty.textContent = channels.length ? "No channels match this filter." : "Import an M3U playlist to start watching.";
      list.appendChild(empty);
    }
    renderForYouRow();
  }

  function filterHlsChannels(parsed) {
    var seen = {};
    var out = [];
    for (var i = 0; i < parsed.length; i++) {
      var ch = parsed[i];
      if (!ch || !ch.url) continue;
      var u = String(ch.url).trim();
      var low = u.toLowerCase();
      var clean = low.split("?")[0].split("#")[0];
      if ((/\.m3u8$/.test(clean) || low.indexOf(".m3u8") >= 0) && /^https?:\/\//i.test(u) && !seen[u]) {
        seen[u] = true;
        out.push({
          id: String(out.length + 1),
          name: ch.name || ("Channel " + (out.length + 1)),
          group: ch.group || "Live TV",
          logo: ch.logo || "",
          tvgId: ch.tvgId || "",
          url: u
        });
      }
    }
    return out;
  }

  function refreshBdixPlaylist(announce) {
    if (!DEFAULT_BDIX_PLAYLIST_URL) return;
    if (announce) updateV16Status("Refreshing BDIX-IPTV live playlist from GitHub…");
    var xhr = new XMLHttpRequest();
    var sep = DEFAULT_BDIX_PLAYLIST_URL.indexOf("?") >= 0 ? "&" : "?";
    xhr.open("GET", DEFAULT_BDIX_PLAYLIST_URL + sep + "t=" + Date.now(), true);
    xhr.timeout = 15000;
    xhr.onload = function () {
      if ((xhr.status >= 200 && xhr.status < 300) || (xhr.status === 0 && xhr.responseText)) {
        var fresh = filterHlsChannels(core.parseM3U(xhr.responseText));
        if (fresh.length > 0) {
          window.ASHIKA_BDIX_CHANNELS = fresh;
          refreshPlaylistSelector();
          if (activePlaylistId === "bdix-iptv") {
            channels = fresh.slice();
            refreshGroups();
            renderQuickBar();
            renderChannels();
          }
          if (announce) updateV16Status("BDIX-IPTV refreshed (" + fresh.length + " live HLS channels).");
          return;
        }
      }
      if (announce) updateV16Status("Could not refresh BDIX-IPTV right now; using bundled list.");
    };
    xhr.onerror = function () {
      if (announce) updateV16Status("Offline or GitHub unreachable; using bundled BDIX-IPTV list.");
    };
    xhr.ontimeout = xhr.onerror;
    try { xhr.send(); } catch (e) {}
  }

  function refreshAllSavedPlaylists(announce) {
    if (announce) refreshBdixPlaylist(true);
    var targets = [];
    for (var i = 0; i < playlists.length; i++) {
      if (playlists[i] && playlists[i].url && /^https?:\/\//i.test(playlists[i].url)) {
        var age = Date.now() - (playlists[i].updatedAt || 0);
        if (announce || age > 24 * 60 * 60 * 1000) targets.push(i);
      }
    }
    if (!targets.length) {
      if (announce) updateV16Status("Refreshing built-in BDIX-IPTV playlist (no custom remote playlists saved).");
      return;
    }
    var done = 0;
    var updated = 0;
    if (announce) updateV16Status("Refreshing " + targets.length + " saved playlist(s)…");

    targets.forEach(function (plIdx) {
      var entry = playlists[plIdx];
      var xhr = new XMLHttpRequest();
      xhr.open("GET", core.normalizePlaylistUrl(entry.url), true);
      xhr.timeout = 12000;
      function finish() {
        done++;
        if (done === targets.length) {
          safeStore("ashika.playlists", playlists);
          refreshPlaylistSelector();
          if (announce || updated > 0) {
            updateV16Status("Refreshed " + updated + " of " + targets.length + " playlist(s).");
          }
        }
      }
      xhr.onload = function () {
        if ((xhr.status >= 200 && xhr.status < 300) || (xhr.status === 0 && xhr.responseText)) {
          var parsed = core.parseM3U(xhr.responseText);
          if (parsed.length > 0) {
            entry.channels = parsed;
            entry.updatedAt = Date.now();
            updated++;
            if (activePlaylistId === entry.id) {
              channels = parsed;
              refreshGroups();
              renderQuickBar();
              renderChannels();
            }
          }
        }
        finish();
      };
      xhr.onerror = finish;
      xhr.ontimeout = finish;
      try { xhr.send(); } catch (e) { finish(); }
    });
  }

  function checkChannelsDead() {
    if (deadScanRunning || !channels.length) return;
    var filtered = getFilteredChannelItems();
    var start = channelPage * CHANNEL_PAGE_SIZE;
    var batch = filtered.slice(start, Math.min(filtered.length, start + 60));
    if (!batch.length) return;

    deadScanRunning = true;
    var checked = 0;
    var deadFound = 0;
    var btn = $("check-dead-btn");
    if (btn) btn.disabled = true;
    $("iptv-status").textContent = "Checking " + batch.length + " channel(s) on this page…";

    var cursor = 0;
    var inFlight = 0;
    function nextBatch() {
      while (inFlight < 4 && cursor < batch.length) {
        inFlight++;
        (function (item) {
          var key = core.stripQuery(item.ch.url);
          var xhr = new XMLHttpRequest();
          var settled = false;
          xhr.open("HEAD", item.ch.url, true);
          xhr.timeout = 4500;
          function done(isDead) {
            if (settled) return;
            settled = true;
            if (isDead) { deadChannelMap[key] = true; deadFound++; }
            else if (xhr.status >= 200 && xhr.status < 400 && deadChannelMap[key]) { delete deadChannelMap[key]; }
            checked++;
            inFlight--;
            if (checked >= batch.length) {
              deadScanRunning = false;
              if (btn) btn.disabled = false;
              safeStore("ashika.deadChannels", deadChannelMap);
              renderChannels();
              $("iptv-status").textContent = "Link check done: " + deadFound + " offline out of " + batch.length + ".";
              updateV16Status("Checked " + batch.length + " channel(s); " + deadFound + " marked offline.");
            } else {
              nextBatch();
            }
          }
          xhr.onload = function () {
            done(xhr.status === 404 || xhr.status === 410 || xhr.status >= 500);
          };
          xhr.onerror = function () { done(false); };
          xhr.ontimeout = function () { done(false); };
          if (core.isYouTubeUrl && core.isYouTubeUrl(item.ch.url)) {
            done(false);
          } else {
            try { xhr.send(); } catch (e) { done(false); }
          }
        })(batch[cursor++]);
      }
    }
    nextBatch();
  }

  function renderGroupRibbon(groupCounts, activeGroup) {
    var ribbon = $("group-ribbon");
    if (!ribbon) return;
    ribbon.innerHTML = "";
    var ordered = Object.keys(groupCounts).sort(function (a, b) {
      var aBad = /backup|review/i.test(a) ? 1 : 0;
      var bBad = /backup|review/i.test(b) ? 1 : 0;
      if (aBad !== bBad) return aBad - bBad;
      if (a === "Bangladesh") return -1;
      if (b === "Bangladesh") return 1;
      return groupCounts[b] - groupCounts[a];
    });
    var items = [
      { label: "All", value: "" },
      { label: "⚡ Matches", value: "__radar" },
      { label: "★ Top 20", value: "__mytop" }
    ];
    for (var i = 0; i < ordered.length; i++) {
      items.push({ label: ordered[i], value: ordered[i] });
    }
    items.forEach(function (it) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "group-chip" + (it.value === activeGroup && !showRecent && !showFavorites && !showMyTopOnly ? " selected" : "");
      btn.textContent = it.label;
      btn.addEventListener("click", function () {
        showRecent = false;
        showFavorites = false;
        showMyTopOnly = it.value === "__mytop";
        if ($("show-all")) toggleClass($("show-all"), "selected", !showMyTopOnly);
        if ($("show-favs")) $("show-favs").classList.remove("selected");
        if ($("show-recent")) $("show-recent").classList.remove("selected");
        if ($("show-mytop-btn")) toggleClass($("show-mytop-btn"), "selected", showMyTopOnly);
        $("group-filter").value = it.value === "__mytop" ? "" : it.value;
        channelPage = 0;
        renderGroupRibbon(groupCounts, it.value);
        renderChannels();
      });
      ribbon.appendChild(btn);
    });
  }

  function refreshGroups() {
    rebuildChannelMirrorMap();
    var select = $("group-filter");
    var current = select.value;
    var groups = {};
    channels.forEach(function (ch) {
      var g = ch.group || "Other";
      groups[g] = (groups[g] || 0) + 1;
    });
    select.innerHTML = '<option value="">All groups</option><option value="__radar">⚡ Live Matches (Radar)</option>';
    Object.keys(groups).sort().forEach(function (group) {
      var option = document.createElement("option");
      option.value = group;
      option.textContent = group + " (" + groups[group] + ")";
      select.appendChild(option);
    });
    var activeVal = (current === "__radar" || groups[current]) ? current : "";
    select.value = activeVal;
    renderGroupRibbon(groups, activeVal);
  }

  function buildBdixChannels() {
    var list = Array.isArray(window.ASHIKA_BDIX_CHANNELS) ? window.ASHIKA_BDIX_CHANNELS : [];
    return list.slice();
  }

  function buildBuiltInChannels() {
    return episodes
      .filter(function (ep) { return /^https?:\/\//i.test(ep.streamUrl || ""); })
      .map(function (ep) {
        return {
          id: "salahuddin-" + ep.number,
          name: ep.title,
          group: "Salahuddin Ayyubi",
          logo: "",
          tvgId: "salahuddin-ep-" + ep.number,
          url: ep.streamUrl
        };
      });
  }

  function importText(text, saveAsNamed, sourceUrl) {
    var parsed = core.parseM3U(text);
    if (!parsed.length) {
      $("iptv-status").textContent = "No valid HTTP/HTTPS channel entries found. Check the M3U playlist format.";
      return false;
    }
    channels = parsed;
    selectedChannel = -1;
    showFavorites = false;
    $("show-all").classList.add("selected");
    $("show-favs").classList.remove("selected");
    var savedOk = true;
    if (saveAsNamed) {
      savedOk = saveNamedPlaylist($("playlist-name").value, parsed, sourceUrl || "");
      $("playlist-name").value = "";
    }
    refreshGroups();
    renderQuickBar();
    renderChannels();
    $("iptv-status").textContent = savedOk
      ? "Loaded " + channels.length + " channels."
      : "Loaded " + channels.length + " channels (TV storage full — list may not persist after close).";
    safeStore("ashika.iptv.channels", channels);
    $("playlist-text").value = core.buildM3U(parsed);
    return true;
  }

  function startChannelPlayback(index) {
    reconnectAttempts = 0;
    var ch = channels[index];
    var url = ch.url;
    var isYt = core.isYouTubeUrl && core.isYouTubeUrl(url);
    if (!isYt && (/\.ts(?:$|[?#])/i.test(url) || /^udp:/i.test(url))) {
      $("iptv-status").textContent = "Raw MPEG-TS (.ts) and UDP streams are not supported by native LG webOS. Use an HLS .m3u8 URL.";
      return;
    }
    if (selectedChannel >= 0 && selectedChannel !== index) {
      lastChannelIndex = selectedChannel;
    }
    selectedChannel = index;
    channelPage = Math.floor(index / CHANNEL_PAGE_SIZE);
    lastChannelMeta = { index: index, url: url, name: ch.name || "" };
    safeStore("ashika.lastChannel", lastChannelMeta);
    pushRecentChannel(ch);
    activeMirrorList = getMirrorsForChannel(ch);
    activeMirrorIdx = 0;
    for (var mi = 0; mi < activeMirrorList.length; mi++) {
      if (activeMirrorList[mi].url === url) { activeMirrorIdx = mi; break; }
    }
    updateBackupButtonUi();
    if ($("iptv-dial-btn")) $("iptv-dial-btn").hidden = false;
    if ($("iptv-set-home-btn")) $("iptv-set-home-btn").hidden = false;
    freezeLastTime = -1;
    freezeStallTicks = 0;
    bufferStallTimes = [];
    liveEdgeLagSec = 0;
    autoStepDownTried = false;
    idlePauseSince = 0;
    idleSaverShown = false;
    undockPlayer("episode", true);
    $("channel-title").textContent = chDisplayName(ch);
    $("channel-subtitle").textContent = (ch.group || (isYt ? "YouTube" : "Live channel")) + (activeMirrorList.length > 1 ? (" · " + activeMirrorList.length + " sources") : "");
    if ($("iptv-pip-title")) $("iptv-pip-title").textContent = chDisplayName(ch);
    updateChannelEpgLine(ch);
    addHistoryEntry("iptv", chDisplayName(ch), 0);
    restoreChannelPrefs(ch);
    populateChannelCustomizerSelect();

    var openYtBtn = $("iptv-open-yt");
    if (isYt) {
      var embedUrl = core.resolveYouTubeEmbedUrl(url);
      if (!embedUrl) {
        $("iptv-status").textContent = "Invalid YouTube video or playlist link.";
        return;
      }
      var watchUrl = core.buildYouTubeWatchUrl(url);
      try {
        video.pause();
        video.removeAttribute("src");
        video.load();
      } catch (e) {}
      iptvWrap.classList.remove("playing");
      iptvWrap.classList.add("yt-active");
      if (ytFrame) {
        if (embedUrl.indexOf("enablejsapi=1") < 0) embedUrl += "&enablejsapi=1";
        if (window.location && window.location.origin && /^https?:\/\//i.test(window.location.origin) && embedUrl.indexOf("origin=") < 0) {
          embedUrl += "&origin=" + encodeURIComponent(window.location.origin);
        }
        iptvYtCurrentSec = 0;
        iptvYtDurationSec = 0;
        iptvYtPlaying = false;
        ytFrame.hidden = false;
        ytFrame.onload = function () { pingYouTubeIframeApi(ytFrame); };
        ytFrame.src = embedUrl;
      }
      if (openYtBtn) {
        openYtBtn.hidden = false;
        openYtBtn.onclick = function () { openYouTubeOnTv(watchUrl); };
      }
      showZapBanner(index, ch);
      $("iptv-status").textContent = "Playing YouTube: " + chDisplayName(ch) + " (use OPEN YOUTUBE if embedding is disabled).";
      renderChannels();
      return;
    }

    resetYtFrame();
    iptvWrap.classList.remove("yt-active");
    if (openYtBtn) openYtBtn.hidden = true;
    video.pause();
    video.removeAttribute("src");
    video.load();
    video.src = url;
    iptvWrap.classList.add("playing");
    applyAudioProcessing();
    probeHlsVariants(url, false);
    showZapBanner(index, ch);
    $("iptv-status").textContent = "Loading " + chDisplayName(ch) + "…";
    if (iptvWrap.classList.contains("fullscreen")) showFsOsd();
    try {
      var result = video.play();
      if (result && result.catch) {
        result.catch(function () {
          // Cold-boot Chromium autoplay unlock fallback: start muted if unmuted autoplay blocked
          try {
            if (!video.muted) {
              video.muted = true;
              var mutedTry = video.play();
              if (mutedTry && mutedTry.catch) mutedTry.catch(function () {});
              $("iptv-status").textContent = "Started " + chDisplayName(ch) + " (muted for boot — press Mute/Vol to unmute).";
              return;
            }
          } catch (e2) {}
          $("iptv-status").textContent = "Press Play on the TV remote or press GREEN to sync fresh links.";
        });
      }
    } catch (e) {
      $("iptv-status").textContent = "Playback could not start. Check the stream URL and format.";
    }
    setTimeout(function () { prewarmNeighborChannels(index); }, 800);
    setTimeout(function () { captureChannelSnapshot(ch); }, 3600);
    renderChannels();
  }

  function addYouTubePlaylistOrVideo(rawUrl, name, onStatus, onSuccess) {
    var embedUrl = core.resolveYouTubeEmbedUrl(rawUrl);
    if (!embedUrl) {
      onStatus("Enter a valid YouTube playlist (?list=...) or video URL.");
      return false;
    }
    var pid = core.extractYouTubePlaylistId(rawUrl);
    var vid = core.extractYouTubeVideoId(rawUrl);
    var cleanName = String(name || "").trim() || (pid && !vid ? "YouTube Playlist" : "YouTube Video");
    var thumb = vid ? ("https://i.ytimg.com/vi/" + vid + "/hqdefault.jpg") : "";
    var safeName = cleanName.replace(/["\r\n,]/g, " ").trim();
    var m3u = "#EXTM3U\n#EXTINF:-1 tvg-name=\"" + safeName + "\" group-title=\"YouTube\"" +
      (thumb ? (" tvg-logo=\"" + thumb + "\"") : "") + "," + safeName + "\n" + embedUrl + "\n";
    $("playlist-name").value = cleanName;
    if (importText(m3u, true, rawUrl)) {
      if (onSuccess) onSuccess();
      $("iptv-status").textContent = "Added YouTube " + (pid && !vid ? "playlist" : "video") + ": " + cleanName + ". For every video listed separately, import this link in Studio Playlist tab.";
      playChannel(0);
      return true;
    }
    onStatus("Could not save YouTube entry.");
    return false;
  }

  function playChannel(index) {
    if (index < 0 || index >= channels.length) return;
    var ch = channels[index];
    if (isRestrictedGroup(ch.group)) {
      requestPin("Unlock " + (ch.group || "Channel"), function () {
        startChannelPlayback(index);
      });
      return;
    }
    startChannelPlayback(index);
  }

  function importDownloadedPlaylist(responseText, normalizedUrl, name, onStatus, onSuccess) {
    var raw = String(responseText || "").replace(/^\uFEFF/, "").trim();
    if (!raw) {
      onStatus("Downloaded playlist was empty.");
      return;
    }
    if (/^\s*<!doctype\s+html|^\s*<html/i.test(raw)) {
      onStatus("Link opened a webpage instead of an M3U file. Use a direct/raw .m3u or .m3u8 URL.");
      return;
    }
    // Auto-detect JSON episode packs even when M3U mode is selected
    if (raw.charAt(0) === "[" || raw.charAt(0) === "{") {
      try {
        var json = JSON.parse(raw);
        if (Array.isArray(json) && json.length && (json[0].streamUrl || json[0].providerUrl)) {
          var packId = "pack-" + Date.now();
          var packName = String(name || "").trim() || ("Series Pack " + (seriesPacks.length + 1));
          seriesPacks.push({ id: packId, name: packName, url: normalizedUrl });
          safeStore("ashika.seriesPacks", seriesPacks);
          activeSeriesId = packId;
          refreshSeriesSelector();
          applyEpisodesData(json, packName);
          showViewInternal("episodes");
          onSuccess();
          return;
        }
      } catch (e) {}
    }
    // Direct HLS stream link (.m3u8 media/master manifest)
    if (core.isHlsMediaPlaylist(raw)) {
      var streamName = String(name || "").trim() || core.channelNameFromUrl(normalizedUrl, 0);
      var singleM3u = "#EXTM3U\n#EXTINF:-1 group-title=\"Live Stream\"," + streamName.replace(/[\r\n,]/g, " ") + "\n" + normalizedUrl + "\n";
      $("playlist-name").value = streamName;
      if (importText(singleM3u, true, normalizedUrl)) {
        onSuccess();
        return;
      }
    }
    $("playlist-name").value = String(name || "").trim();
    if (importText(raw, true, normalizedUrl)) {
      onSuccess();
    } else {
      onStatus("No valid HTTP/HTTPS channel URLs found in downloaded file.");
    }
  }

  function loadPlaylistUrl() {
    var normalized = core.normalizePlaylistUrl($("playlist-url").value);
    if (!/^https?:\/\//i.test(normalized)) {
      $("iptv-status").textContent = "Enter a valid HTTP or HTTPS playlist URL.";
      return;
    }
    if (core.isYouTubeUrl && core.isYouTubeUrl(normalized)) {
      addYouTubePlaylistOrVideo(
        normalized,
        $("playlist-name").value,
        function (msg) { $("iptv-status").textContent = msg; },
        function () { $("playlist-url").value = ""; }
      );
      return;
    }
    $("playlist-url").value = normalized;
    $("iptv-status").textContent = "Downloading playlist…";
    var xhr = new XMLHttpRequest();
    xhr.open("GET", normalized, true);
    xhr.timeout = 20000;
    xhr.onload = function () {
      if ((xhr.status >= 200 && xhr.status < 300) || (xhr.status === 0 && xhr.responseText)) {
        importDownloadedPlaylist(
          xhr.responseText,
          normalized,
          $("playlist-name").value,
          function (msg) { $("iptv-status").textContent = msg; },
          function () { $("playlist-url").value = ""; }
        );
      } else {
        $("iptv-status").textContent = "Playlist server returned HTTP " + xhr.status + ".";
      }
    };
    xhr.onerror = function () {
      if (/\.m3u8(?:$|[?#])/i.test(normalized)) {
        var fallbackName = $("playlist-name").value.trim() || core.channelNameFromUrl(normalized, 0);
        var single = "#EXTM3U\n#EXTINF:-1 group-title=\"Live Stream\"," + fallbackName.replace(/[\r\n,]/g, " ") + "\n" + normalized + "\n";
        $("playlist-name").value = fallbackName;
        if (importText(single, true, normalized)) {
          $("playlist-url").value = "";
          $("iptv-status").textContent = "Added direct HLS stream: " + fallbackName;
          return;
        }
      }
      $("iptv-status").textContent = "Host blocked TV fetch (CORS/network). Import this link in Studio Playlist tab to bundle into the IPK, or paste M3U text below.";
    };
    xhr.ontimeout = function () {
      $("iptv-status").textContent = "Playlist request timed out.";
    };
    try { xhr.send(); } catch (e) {
      $("iptv-status").textContent = "Could not send request. Check URL format.";
    }
  }

  function bindMediaControls(prefix, media, container) {
    var playBtn = $(prefix + "-play");
    var seek = $(prefix + "-seek");
    var timeEl = $(prefix + "-time");

    function isYtMode() {
      return prefix === "episode" ? isEpisodeYouTubeActive() : isIptvYouTubeActive();
    }

    function update() {
      if (isYtMode()) {
        if (prefix === "episode") updateEpisodeYtControlsUi();
        else updateIptvYtControlsUi();
        return;
      }
      var duration = media.duration || 0;
      var current = media.currentTime || 0;
      timeEl.textContent = formatTime(current) + " / " + formatTime(duration);
      if (!seekingFlags[prefix]) {
        seek.value = duration && isFinite(duration) ? String(Math.round((current / duration) * 1000)) : "0";
      }
      playBtn.textContent = media.paused ? "▶ PLAY" : "Ⅱ PAUSE";
      if (prefix === "episode") updateSubtitleOverlay(current);
    }

    $(prefix + "-rewind").addEventListener("click", function () {
      if (isYtMode()) {
        if (prefix === "episode") {
          ytSubCurrentSec = Math.max(0, ytSubCurrentSec - 10);
          sendYtCommand(frame, "seekTo", [ytSubCurrentSec, true]);
          updateEpisodeYtControlsUi();
          updateSubtitleOverlay(ytSubCurrentSec);
        } else {
          iptvYtCurrentSec = Math.max(0, iptvYtCurrentSec - 10);
          sendYtCommand(ytFrame, "seekTo", [iptvYtCurrentSec, true]);
          updateIptvYtControlsUi();
        }
        return;
      }
      try { media.currentTime = Math.max(0, (media.currentTime || 0) - 10); } catch (e) {}
    });
    $(prefix + "-forward").addEventListener("click", function () {
      if (isYtMode()) {
        if (prefix === "episode") {
          var elim = ytDurationSec > 0 ? ytDurationSec : Infinity;
          ytSubCurrentSec = Math.min(elim, ytSubCurrentSec + 10);
          sendYtCommand(frame, "seekTo", [ytSubCurrentSec, true]);
          updateEpisodeYtControlsUi();
          updateSubtitleOverlay(ytSubCurrentSec);
        } else {
          var ilim = iptvYtDurationSec > 0 ? iptvYtDurationSec : Infinity;
          iptvYtCurrentSec = Math.min(ilim, iptvYtCurrentSec + 10);
          sendYtCommand(ytFrame, "seekTo", [iptvYtCurrentSec, true]);
          updateIptvYtControlsUi();
        }
        return;
      }
      try {
        var limit = media.duration && isFinite(media.duration) ? media.duration : Infinity;
        media.currentTime = Math.min(limit, (media.currentTime || 0) + 10);
      } catch (e) {}
    });
    playBtn.addEventListener("click", function () {
      if (isYtMode()) {
        if (prefix === "episode") {
          if (ytSubPlaying) { sendYtCommand(frame, "pauseVideo", []); ytSubPlaying = false; }
          else { sendYtCommand(frame, "playVideo", []); ytSubPlaying = true; }
          updateEpisodeYtControlsUi();
        } else {
          if (iptvYtPlaying) { sendYtCommand(ytFrame, "pauseVideo", []); iptvYtPlaying = false; }
          else { sendYtCommand(ytFrame, "playVideo", []); iptvYtPlaying = true; }
          updateIptvYtControlsUi();
        }
        return;
      }
      if (media.paused) {
        var p = media.play();
        if (p && p.catch) p.catch(function () {});
      } else media.pause();
    });
    seek.addEventListener("mousedown", function () { seekingFlags[prefix] = true; });
    seek.addEventListener("mouseup", function () { seekingFlags[prefix] = false; });
    seek.addEventListener("touchstart", function () { seekingFlags[prefix] = true; });
    seek.addEventListener("touchend", function () { seekingFlags[prefix] = false; });
    seek.addEventListener("input", function () {
      if (isYtMode()) {
        var frac = Number(seek.value) / 1000;
        if (prefix === "episode" && ytDurationSec > 0) {
          ytSubCurrentSec = ytDurationSec * frac;
          sendYtCommand(frame, "seekTo", [ytSubCurrentSec, true]);
          updateEpisodeYtControlsUi();
          updateSubtitleOverlay(ytSubCurrentSec);
        } else if (prefix === "iptv" && iptvYtDurationSec > 0) {
          iptvYtCurrentSec = iptvYtDurationSec * frac;
          sendYtCommand(ytFrame, "seekTo", [iptvYtCurrentSec, true]);
          updateIptvYtControlsUi();
        }
        return;
      }
      if (media.duration && isFinite(media.duration)) {
        media.currentTime = media.duration * (Number(seek.value) / 1000);
      }
    });
    seek.addEventListener("change", function () { seekingFlags[prefix] = false; });

    ["timeupdate", "durationchange", "loadedmetadata", "play", "pause", "ended", "seeking"].forEach(function (name) {
      media.addEventListener(name, update);
    });
    $(prefix + "-fullscreen").addEventListener("click", function () { toggleFullscreen(container); });
    update();
  }

  function channelMove(delta) {
    if (!channels.length) return;
    var step = delta >= 0 ? 1 : -1;
    var index = selectedChannel < 0 ? 0 : selectedChannel + step;
    var tries = 0;
    while (tries < channels.length) {
      if (index < 0) index = 0;
      if (index >= channels.length) index = channels.length - 1;
      var ch = channels[index];
      var k = favKey(ch);
      if (!autoSkipDead || !deadChannelMap[k]) break;
      if ((step > 0 && index >= channels.length - 1) || (step < 0 && index <= 0)) break;
      index += step;
      tries++;
    }
    playChannel(index);
  }

  function activeVideo() {
    return currentViewName() === "iptv" ? video : episodeVideo;
  }

  function showVolumeOsd(pct, muted) {
    var box = $("volume-osd");
    if (!box) return;
    if ($("volume-osd-icon")) $("volume-osd-icon").textContent = muted || pct <= 0 ? "🔇" : "🔊";
    if ($("volume-osd-pct")) $("volume-osd-pct").textContent = muted ? "MUTE" : (pct + "%");
    if ($("volume-osd-fill")) $("volume-osd-fill").style.height = (muted ? 0 : Math.max(0, Math.min(100, pct))) + "%";
    box.hidden = false;
    if (volumeOsdTimer) clearTimeout(volumeOsdTimer);
    volumeOsdTimer = setTimeout(function () {
      box.hidden = true;
      volumeOsdTimer = null;
    }, 2400);
  }

  // ---- Features 3, 4, 6, 7, 8, 9 Helpers (ES5 / Chromium 68 safe) ----
  function saveChannelPrefs(ch) {
    if (!channelPrefsEnabled || !ch || !ch.url) return;
    var k = favKey(ch);
    if (!k) return;
    var v = activeVideo();
    var volPct = Math.round((isFinite(v.volume) ? v.volume : 1) * 100);
    channelPrefsMap[k] = { vol: volPct, aspect: aspectIndex };
    safeStore("ashika.channelPrefs", channelPrefsMap);
  }

  function restoreChannelPrefs(ch) {
    if (!channelPrefsEnabled || !ch || !ch.url) return;
    var p = channelPrefsMap[favKey(ch)];
    if (!p || typeof p !== "object") return;
    if (typeof p.aspect === "number" && p.aspect >= 0 && p.aspect < ASPECT_MODES.length && p.aspect !== aspectIndex) {
      aspectIndex = p.aspect;
      applyAspectMode();
    }
    if (typeof p.vol === "number" && isFinite(p.vol)) {
      var targetVol = Math.max(0, Math.min(1, p.vol / 100));
      if (nightModeCfg.enabled && nightAppliedActive) {
        var maxNight = Math.max(0.1, Math.min(1, (nightModeCfg.maxVol || 35) / 100));
        if (targetVol > maxNight) targetVol = maxNight;
      }
      video.volume = targetVol;
      video.muted = targetVol === 0;
    }
  }

  function prewarmNeighborChannels(centerIdx) {
    if (!channels.length || centerIdx < 0) return;
    var cand = [];
    if (centerIdx + 1 < channels.length) cand.push(centerIdx + 1);
    if (centerIdx - 1 >= 0) cand.push(centerIdx - 1);
    if (lastChannelIndex >= 0 && lastChannelIndex < channels.length && lastChannelIndex !== centerIdx) {
      cand.push(lastChannelIndex);
    }
    var seen = {};
    var now = Date.now();
    for (var i = 0; i < cand.length; i++) {
      var ch = channels[cand[i]];
      if (!ch || !ch.url) continue;
      if (core.isYouTubeUrl && core.isYouTubeUrl(ch.url)) continue;
      var k = favKey(ch);
      if (!k || seen[k] || deadChannelMap[k]) continue;
      seen[k] = true;
      if (prewarmCache[k] && (now - prewarmCache[k]) < 180000) continue;
      prewarmCache[k] = now;
      prewarmOrder.push(k);
      if (prewarmOrder.length > 12) {
        var oldest = prewarmOrder.shift();
        if (oldest) delete prewarmCache[oldest];
      }
      (function (url) {
        try {
          var xhr = new XMLHttpRequest();
          xhr.open("GET", url, true);
          xhr.timeout = 4000;
          xhr.send();
        } catch (e) {}
      })(ch.url);
    }
  }

  function precheckFavoriteMirrors(announce) {
    if (mirrorPrecheckRunning || !channels.length) return;
    var probes = [];
    var seenUrl = {};
    for (var i = 0; i < channels.length && probes.length < 18; i++) {
      var ch = channels[i];
      if (!ch || !ch.url || !isFav(ch)) continue;
      if (core.isYouTubeUrl && core.isYouTubeUrl(ch.url)) continue;
      var mirrors = getMirrorsForChannel(ch);
      var list = mirrors.length > 1 ? mirrors : [{ url: ch.url, group: ch.group || "", name: ch.name || "" }];
      for (var m = 0; m < list.length && probes.length < 18; m++) {
        var u = list[m].url;
        if (!u || seenUrl[u]) continue;
        seenUrl[u] = true;
        probes.push({ normKey: normalizeChannelKey(ch.name), url: u });
      }
    }
    if (!probes.length) {
      if (announce && $("scheduler-status")) $("scheduler-status").textContent = "Star at least 1 channel first to pre-check its mirrors.";
      return;
    }
    mirrorPrecheckRunning = true;
    if (announce && $("scheduler-status")) $("scheduler-status").textContent = "Scanning " + probes.length + " favorite stream mirrors…";
    var idx = 0;
    var okCount = 0;
    function nextProbe() {
      if (idx >= probes.length) {
        mirrorPrecheckRunning = false;
        var normKeys = Object.keys(channelMirrorMap);
        for (var k = 0; k < normKeys.length; k++) {
          if (core.rankMirrors) channelMirrorMap[normKeys[k]] = core.rankMirrors(channelMirrorMap[normKeys[k]], channelMirrorLatency, mirrorFailureMap);
        }
        if (selectedChannel >= 0 && channels[selectedChannel]) {
          activeMirrorList = getMirrorsForChannel(channels[selectedChannel]);
          updateBackupButtonUi();
        }
        var msg = "Favorite mirror scan done: " + okCount + "/" + probes.length + " responsive.";
        if ($("scheduler-status")) $("scheduler-status").textContent = msg;
        if (announce && $("iptv-status")) $("iptv-status").textContent = msg;
        return;
      }
      var item = probes[idx++];
      var started = Date.now();
      var settled = false;
      var xhr = new XMLHttpRequest();
      function done(isOk) {
        if (settled) return;
        settled = true;
        var ms = Date.now() - started;
        channelMirrorLatency[item.url] = { ok: isOk, ms: ms };
        safeStore("ashika.mirrorLatency", channelMirrorLatency);
        if (isOk) okCount++;
        nextProbe();
      }
      xhr.open("HEAD", item.url, true);
      xhr.timeout = 3500;
      xhr.onload = function () { done(xhr.status >= 200 && xhr.status < 400); };
      xhr.onerror = function () { done(false); };
      xhr.ontimeout = function () { done(false); };
      try { xhr.send(); } catch (e) { done(false); }
    }
    nextProbe();
  }

  function updateAdBreakUi() {
    var pill = $("ad-break-pill");
    var btn = $("ad-break-btn");
    var osdBtn = $("fs-osd-adbreak");
    if (adBreakMode === 0) {
      if (pill) pill.hidden = true;
      if (btn) { btn.textContent = "⏸ AD 2m"; toggleClass(btn, "selected", false); }
      if (osdBtn) { osdBtn.textContent = "⏸ AD 2m"; toggleClass(osdBtn, "selected", false); }
      return;
    }
    var leftSec = Math.max(0, Math.round((adBreakEndsAt - Date.now()) / 1000));
    var lbl = adBreakMode === 3
      ? ("↩ BOUNCE " + pad3(adBreakOriginIdx + 1) + " · " + formatTime(leftSec))
      : ("🔇 AD MUTE · " + formatTime(leftSec) + " (CLICK CANCEL)");
    if (pill) {
      pill.textContent = lbl;
      pill.hidden = false;
    }
    if (btn) {
      btn.textContent = adBreakMode === 3 ? ("↩ " + formatTime(leftSec)) : ("🔇 " + formatTime(leftSec));
      toggleClass(btn, "selected", true);
    }
    if (osdBtn) {
      osdBtn.textContent = adBreakMode === 3 ? ("↩ " + formatTime(leftSec)) : ("🔇 " + formatTime(leftSec));
      toggleClass(osdBtn, "selected", true);
    }
  }

  function setActiveMuteState(muted) {
    if (currentViewName() !== "iptv" && isEpisodeYouTubeActive()) {
      ytMuted = !!muted;
      sendYtCommand(frame, ytMuted ? "mute" : "unMute", []);
      return;
    }
    if (currentViewName() === "iptv" && isIptvYouTubeActive()) {
      ytMuted = !!muted;
      sendYtCommand(ytFrame, ytMuted ? "mute" : "unMute", []);
      return;
    }
    var v = activeVideo();
    if (v) v.muted = !!muted;
  }

  function cancelAdBreak(silent) {
    if (adBreakTimerId) { clearInterval(adBreakTimerId); adBreakTimerId = null; }
    var wasMuteMode = adBreakMode === 1 || adBreakMode === 2;
    adBreakMode = 0;
    adBreakEndsAt = 0;
    adBreakOriginIdx = -1;
    if (wasMuteMode) setActiveMuteState(false);
    updateAdBreakUi();
    if (!silent) {
      var msg = "Ad-Break timer cancelled" + (wasMuteMode ? " — audio restored." : ".");
      if (currentViewName() === "iptv") $("iptv-status").textContent = msg;
      else setStatus(msg);
    }
  }

  function triggerAdBreak() {
    var nextMode = (adBreakMode + 1) % 4;
    if (nextMode === 0) {
      cancelAdBreak(false);
      return;
    }
    if (adBreakTimerId) { clearInterval(adBreakTimerId); adBreakTimerId = null; }
    adBreakMode = nextMode;
    if (nextMode === 1 || nextMode === 2) {
      var secs = nextMode === 1 ? 90 : 120;
      adBreakEndsAt = Date.now() + secs * 1000;
      adBreakOriginIdx = -1;
      setActiveMuteState(true);
      $("iptv-status").textContent = "Ad-Break Auto-Mute active for " + secs + "s (press T again for Bounce-Back or to cancel).";
    } else {
      if (selectedChannel < 0 || !channels[selectedChannel]) {
        cancelAdBreak(true);
        $("iptv-status").textContent = "Select a live channel first for Ad Bounce-Back.";
        return;
      }
      adBreakOriginIdx = selectedChannel;
      adBreakEndsAt = Date.now() + 120000;
      setActiveMuteState(false);
      $("iptv-status").textContent = "Ad Bounce-Back: feel free to surf for 2:00 — auto-returns to CH " + pad3(adBreakOriginIdx + 1) + " (" + chDisplayName(channels[adBreakOriginIdx]) + ").";
    }
    updateAdBreakUi();
    adBreakTimerId = setInterval(function () {
      var left = adBreakEndsAt - Date.now();
      if (left <= 0) {
        var modeDone = adBreakMode;
        var origin = adBreakOriginIdx;
        clearInterval(adBreakTimerId);
        adBreakTimerId = null;
        adBreakMode = 0;
        adBreakEndsAt = 0;
        adBreakOriginIdx = -1;
        updateAdBreakUi();
        if (modeDone === 3 && origin >= 0 && origin < channels.length) {
          showViewInternal("iptv");
          playChannel(origin);
          $("iptv-status").textContent = "Ad break finished — bounced back to " + chDisplayName(channels[origin]) + "!";
        } else {
          setActiveMuteState(false);
          $("iptv-status").textContent = "Ad-Break timer complete — audio unmuted!";
        }
        return;
      }
      updateAdBreakUi();
    }, 1000);
  }

  function stopDualPip() {
    dualPipActive = false;
    dualPipIdx = -1;
    if ($("dual-pip-box")) $("dual-pip-box").hidden = true;
    if (pip2Video) {
      try {
        pip2Video.pause();
        pip2Video.removeAttribute("src");
        pip2Video.load();
      } catch (e) {}
    }
    if ($("iptv-dual-btn")) toggleClass($("iptv-dual-btn"), "selected", false);
    if ($("fs-osd-dual")) toggleClass($("fs-osd-dual"), "selected", false);
  }

  function startDualPipChannel(idx) {
    if (!pip2Video || !$("dual-pip-box") || !channels.length) return false;
    var foundIdx = -1;
    for (var offset = 0; offset < channels.length; offset++) {
      var candIdx = (idx + offset) % channels.length;
      var ch = channels[candIdx];
      if (!ch || !ch.url || candIdx === selectedChannel) continue;
      if (core.isYouTubeUrl && core.isYouTubeUrl(ch.url)) continue;
      if (/\.ts(?:$|[?#])/i.test(ch.url) || /^udp:/i.test(ch.url)) continue;
      foundIdx = candIdx;
      break;
    }
    if (foundIdx < 0) {
      $("iptv-status").textContent = "Need another HLS live channel to open Dual-View corner PiP.";
      return false;
    }
    var targetCh = channels[foundIdx];
    dualPipIdx = foundIdx;
    dualPipActive = true;
    if ($("dual-pip-title")) $("dual-pip-title").textContent = pad3(foundIdx + 1) + " · " + chDisplayName(targetCh);
    $("dual-pip-box").hidden = false;
    pip2Video.muted = true;
    pip2Video.src = targetCh.url;
    pip2Video.load();
    try {
      var p = pip2Video.play();
      if (p && p.catch) p.catch(function () {});
    } catch (e) {}
    if ($("iptv-dual-btn")) toggleClass($("iptv-dual-btn"), "selected", true);
    if ($("fs-osd-dual")) toggleClass($("fs-osd-dual"), "selected", true);
    $("iptv-status").textContent = "Dual-View PiP watching CH " + pad3(foundIdx + 1) + " (" + chDisplayName(targetCh) + ") muted.";
    return true;
  }

  function toggleDualPip(forceState) {
    var wantOn = typeof forceState === "boolean" ? forceState : !dualPipActive;
    if (!wantOn) {
      stopDualPip();
      $("iptv-status").textContent = "Dual-View PiP closed.";
      return;
    }
    if (!channels.length) return;
    if (currentViewName() !== "iptv") showViewInternal("iptv");
    var pick = (lastChannelIndex >= 0 && lastChannelIndex < channels.length && lastChannelIndex !== selectedChannel)
      ? lastChannelIndex
      : ((selectedChannel >= 0 ? selectedChannel + 1 : 0) % channels.length);
    startDualPipChannel(pick);
  }

  function swapDualPip() {
    if (!dualPipActive || dualPipIdx < 0 || dualPipIdx >= channels.length) return;
    var oldMain = selectedChannel;
    var oldPip = dualPipIdx;
    playChannel(oldPip);
    if (oldMain >= 0 && oldMain < channels.length && oldMain !== oldPip) {
      startDualPipChannel(oldMain);
    }
  }

  function cycleDualPipChannel() {
    if (!channels.length) return;
    var next = (dualPipIdx >= 0 ? dualPipIdx + 1 : (selectedChannel + 1)) % channels.length;
    startDualPipChannel(next);
  }

  function isTimeInWindow(nowMin, startStr, endStr) {
    var sp = String(startStr || "23:00").split(":");
    var ep = String(endStr || "06:00").split(":");
    var sMin = (parseInt(sp[0], 10) || 0) * 60 + (parseInt(sp[1], 10) || 0);
    var eMin = (parseInt(ep[0], 10) || 0) * 60 + (parseInt(ep[1], 10) || 0);
    if (sMin === eMin) return false;
    if (sMin < eMin) return nowMin >= sMin && nowMin < eMin;
    return nowMin >= sMin || nowMin < eMin;
  }

  function applyNightModeSchedule() {
    var v = activeVideo();
    if (!nightModeCfg.enabled) {
      if (nightAppliedActive) {
        if (nightPrevSnapshot) {
          pictureMode = nightPrevSnapshot.pictureMode || "normal";
          dimmerLevel = typeof nightPrevSnapshot.dimmerLevel === "number" ? nightPrevSnapshot.dimmerLevel : 0;
          applyPictureMode();
          applyDimmer();
        }
        nightAppliedActive = false;
        nightPrevSnapshot = null;
      }
      return;
    }
    var now = new Date();
    var nowMin = now.getHours() * 60 + now.getMinutes();
    var inWin = isTimeInWindow(nowMin, nightModeCfg.start, nightModeCfg.end);
    if (inWin) {
      if (!nightAppliedActive) {
        nightPrevSnapshot = { pictureMode: pictureMode, dimmerLevel: dimmerLevel };
        pictureMode = "lowblue";
        if (dimmerLevel < 0.25) dimmerLevel = 0.25;
        applyPictureMode();
        applyDimmer();
        nightAppliedActive = true;
      }
      var maxCap = Math.max(0.1, Math.min(1, (nightModeCfg.maxVol || 35) / 100));
      if (v && isFinite(v.volume) && v.volume > maxCap) v.volume = maxCap;
      if (ytVolume > (nightModeCfg.maxVol || 35)) {
        ytVolume = nightModeCfg.maxVol || 35;
        if (isEpisodeYouTubeActive()) sendYtCommand(frame, "setVolume", [ytVolume]);
        if (isIptvYouTubeActive()) sendYtCommand(ytFrame, "setVolume", [ytVolume]);
      }
    } else if (nightAppliedActive) {
      if (nightPrevSnapshot) {
        pictureMode = nightPrevSnapshot.pictureMode || "normal";
        dimmerLevel = typeof nightPrevSnapshot.dimmerLevel === "number" ? nightPrevSnapshot.dimmerLevel : 0;
        applyPictureMode();
        applyDimmer();
      }
      nightAppliedActive = false;
      nightPrevSnapshot = null;
    }
  }

  function renderAlarms() {
    var box = $("alarm-list");
    if (!box) return;
    box.innerHTML = "";
    if (!alarms.length) {
      var empty = document.createElement("p");
      empty.className = "notice";
      empty.textContent = "No daily auto-switch alarms set.";
      box.appendChild(empty);
      return;
    }
    for (var i = 0; i < alarms.length; i++) {
      (function (al, idx) {
        var row = document.createElement("div");
        row.className = "alarm-row";
        var txt = document.createElement("span");
        txt.textContent = al.time + " → " + (al.name || "Channel");
        var del = document.createElement("button");
        del.type = "button";
        del.className = "control";
        del.textContent = "✕";
        del.addEventListener("click", function () {
          alarms.splice(idx, 1);
          safeStore("ashika.alarms", alarms);
          renderAlarms();
        });
        row.appendChild(txt);
        row.appendChild(del);
        box.appendChild(row);
      })(alarms[i], i);
    }
  }

  function checkAlarms() {
    if (!alarms.length || !channels.length) return;
    var now = new Date();
    var hhmm = pad2(now.getHours()) + ":" + pad2(now.getMinutes());
    var dayKey = now.getFullYear() + "-" + pad2(now.getMonth() + 1) + "-" + pad2(now.getDate());
    var changed = false;
    for (var i = 0; i < alarms.length; i++) {
      var al = alarms[i];
      if (al && al.time === hhmm && al.lastTriggeredDay !== dayKey) {
        al.lastTriggeredDay = dayKey;
        changed = true;
        var targetIdx = findChannelIndexByUrlKey(al.urlKey);
        if (targetIdx < 0 && typeof al.chIdx === "number" && al.chIdx >= 0 && al.chIdx < channels.length) {
          targetIdx = al.chIdx;
        }
        if (targetIdx >= 0) {
          showViewInternal("iptv");
          playChannel(targetIdx);
          $("iptv-status").textContent = "⏰ Scheduled switch (" + al.time + ") to " + chDisplayName(channels[targetIdx]);
        }
      }
    }
    if (changed) safeStore("ashika.alarms", alarms);
  }

  function updateSchedulerUi() {
    if ($("ch-mem-toggle-btn")) {
      $("ch-mem-toggle-btn").textContent = "CH MEMORY: " + (channelPrefsEnabled ? "ON" : "OFF");
      toggleClass($("ch-mem-toggle-btn"), "selected", channelPrefsEnabled);
    }
    if ($("night-start-input")) $("night-start-input").value = nightModeCfg.start || "23:00";
    if ($("night-end-input")) $("night-end-input").value = nightModeCfg.end || "06:00";
    if ($("night-vol-input")) $("night-vol-input").value = String(nightModeCfg.maxVol || 35);
    if ($("night-mode-btn")) {
      $("night-mode-btn").textContent = "AUTO NIGHT: " + (nightModeCfg.enabled ? "ON" : "OFF");
      toggleClass($("night-mode-btn"), "selected", !!nightModeCfg.enabled);
    }
  }

  function adjustVolume(delta) {
    if (currentViewName() !== "iptv" && isEpisodeYouTubeActive()) {
      ytVolume = Math.max(0, Math.min(100, Math.round(ytVolume + delta * 100)));
      if (nightModeCfg.enabled && nightAppliedActive && ytVolume > (nightModeCfg.maxVol || 35)) {
        ytVolume = nightModeCfg.maxVol || 35;
      }
      ytMuted = ytVolume === 0;
      sendYtCommand(frame, "setVolume", [ytVolume]);
      sendYtCommand(frame, ytMuted ? "mute" : "unMute", []);
      setStatus("Volume: " + ytVolume + "%");
      showVolumeOsd(ytVolume, ytMuted);
      return;
    }
    if (currentViewName() === "iptv" && isIptvYouTubeActive()) {
      ytVolume = Math.max(0, Math.min(100, Math.round(ytVolume + delta * 100)));
      if (nightModeCfg.enabled && nightAppliedActive && ytVolume > (nightModeCfg.maxVol || 35)) {
        ytVolume = nightModeCfg.maxVol || 35;
      }
      ytMuted = ytVolume === 0;
      sendYtCommand(ytFrame, "setVolume", [ytVolume]);
      sendYtCommand(ytFrame, ytMuted ? "mute" : "unMute", []);
      setStatus("Volume: " + ytVolume + "%");
      showVolumeOsd(ytVolume, ytMuted);
      return;
    }
    var v = activeVideo();
    var next = Math.max(0, Math.min(1, (isFinite(v.volume) ? v.volume : 1) + delta));
    if (nightModeCfg.enabled && nightAppliedActive) {
      var cap = Math.max(0.1, Math.min(1, (nightModeCfg.maxVol || 35) / 100));
      if (next > cap) next = cap;
    }
    v.volume = next;
    v.muted = next === 0;
    var pct = Math.round(next * 100);
    if (currentViewName() === "iptv" && selectedChannel >= 0 && channels[selectedChannel]) {
      saveChannelPrefs(channels[selectedChannel]);
    }
    setStatus("Volume: " + pct + "%");
    showVolumeOsd(pct, v.muted);
  }

  function toggleMute() {
    if (currentViewName() !== "iptv" && isEpisodeYouTubeActive()) {
      ytMuted = !ytMuted;
      sendYtCommand(frame, ytMuted ? "mute" : "unMute", []);
      setStatus(ytMuted ? "Muted" : "Unmuted (" + ytVolume + "%)");
      showVolumeOsd(ytVolume, ytMuted);
      return;
    }
    if (currentViewName() === "iptv" && isIptvYouTubeActive()) {
      ytMuted = !ytMuted;
      sendYtCommand(ytFrame, ytMuted ? "mute" : "unMute", []);
      setStatus(ytMuted ? "Muted" : "Unmuted (" + ytVolume + "%)");
      showVolumeOsd(ytVolume, ytMuted);
      return;
    }
    var v = activeVideo();
    v.muted = !v.muted;
    var pct = Math.round((v.volume || 1) * 100);
    setStatus(v.muted ? "Muted" : "Unmuted (" + pct + "%)");
    showVolumeOsd(pct, v.muted);
  }

  function isInsideRemoteDrawer(el) {
    var node = el;
    var drawer = $("remote-drawer");
    while (node && node.nodeType === 1) {
      if (node === drawer) return true;
      node = node.parentElement;
    }
    return false;
  }

  function remoteFocusable(excludeDrawer) {
    var nodes = document.querySelectorAll('button:not([disabled]),input:not([disabled]),textarea:not([disabled]),select:not([disabled]),[tabindex]:not([tabindex="-1"])');
    return Array.prototype.slice.call(nodes).filter(function (el) {
      if (excludeDrawer && isInsideRemoteDrawer(el)) return false;
      if (isHiddenAncestor(el)) return false;
      var style = window.getComputedStyle(el);
      var rect = el.getBoundingClientRect();
      return style.display !== "none" && style.visibility !== "hidden" && rect.width > 0 && rect.height > 0 && el.getAttribute("aria-hidden") !== "true";
    });
  }

  function moveRemoteFocus(direction, fromDrawer) {
    var items = remoteFocusable(!!fromDrawer);
    if (!items.length) return;
    var current = document.activeElement;
    if (fromDrawer && isInsideRemoteDrawer(current) && lastContentFocus && items.indexOf(lastContentFocus) >= 0) {
      current = lastContentFocus;
    }
    if (items.indexOf(current) < 0) { items[0].focus(); return; }
    var a = current.getBoundingClientRect();
    var ax = a.left + a.width / 2;
    var ay = a.top + a.height / 2;
    var candidates = items.filter(function (el) { return el !== current; }).map(function (el) {
      var r = el.getBoundingClientRect();
      var dx = r.left + r.width / 2 - ax;
      var dy = r.top + r.height / 2 - ay;
      var primary = direction === "left" ? -dx : direction === "right" ? dx : direction === "up" ? -dy : dy;
      var secondary = direction === "left" || direction === "right" ? Math.abs(dy) : Math.abs(dx);
      return { el: el, primary: primary, score: Math.max(0, primary) + secondary * 2 };
    }).filter(function (x) { return x.primary > 2; }).sort(function (x, y) { return x.score - y.score; });

    if (candidates.length) {
      if (current && current.tagName && (current.tagName.toUpperCase() === "INPUT" || current.tagName.toUpperCase() === "TEXTAREA")) {
        try { current.blur(); } catch (e) {}
      }
      candidates[0].el.focus();
      if (candidates[0].el.scrollIntoView) {
        try { candidates[0].el.scrollIntoView({ block: "nearest", inline: "nearest" }); } catch (e) {}
      }
    } else if (current && current.tagName && current.tagName.toUpperCase() === "INPUT" && (direction === "down" || direction === "up")) {
      try { current.blur(); } catch (e) {}
      focusFirstListItem();
    }
  }

  function dispatchRemoteAction(cmd) {
    if (!cmd || !cmd.action) return;
    if (screenOffActive) { setScreenOffMode(false); return; }
    var a = cmd.action;
    if (a === "DIGIT") { handleDigitInput(cmd.digit); return; }
    if (a === "BACK") { back(); return; }
    if (a === "PLAY_PAUSE") {
      var player = activeVideo();
      if (player.paused) {
        var p = player.play();
        if (p && p.catch) p.catch(function () {});
      } else player.pause();
      return;
    }
    if (a === "REWIND") {
      var rw = activeVideo();
      try { rw.currentTime = Math.max(0, (rw.currentTime || 0) - 10); } catch (e) {}
      return;
    }
    if (a === "FORWARD") {
      var ff = activeVideo();
      try {
        var lim = ff.duration && isFinite(ff.duration) ? ff.duration : Infinity;
        ff.currentTime = Math.min(lim, (ff.currentTime || 0) + 10);
      } catch (e) {}
      return;
    }
    if (a === "SKIP_INTRO") { skipIntro(); return; }
    if (a === "DIMMER") { cycleDimmer(); return; }
    if (a === "PICTURE") { cyclePictureMode(); return; }
    if (a === "EPG") { openEpgModal(); return; }
    if (a === "LAST_CHANNEL") { recallLastChannel(); return; }
    if (a === "PIP") { togglePipDock(); return; }
    if (a === "AD_BREAK") { triggerAdBreak(); return; }
    if (a === "DUAL_PIP") { toggleDualPip(); return; }
    if (a === "DUAL_SWAP") { swapDualPip(); return; }
    if (a === "STATS_HUD") { toggleStatsHud(); return; }
    if (a === "SHARE_QR") { openShareQrModal(); return; }
    if (a === "NORMALIZER") {
      audioNormEnabled = !audioNormEnabled;
      safeStore("ashika.audioNorm", audioNormEnabled);
      applyAudioProcessing();
      if ($("iptv-status")) $("iptv-status").textContent = "Loudness Normalizer " + (audioNormEnabled ? "ON" : "OFF");
      return;
    }
    if (a === "CORNER_CLOCK") {
      cornerClockEnabled = !cornerClockEnabled;
      safeStore("ashika.cornerClock", cornerClockEnabled);
      applyStageClockUi();
      updateEnhancementButtons();
      return;
    }
    if (a === "STATS_HUD") { toggleStatsHud(); return; }
    if (a === "SHARE_QR") { openShareQrModal(); return; }
    if (a === "NORMALIZER") {
      audioNormEnabled = !audioNormEnabled;
      safeStore("ashika.audioNorm", audioNormEnabled);
      applyAudioProcessing();
      if ($("iptv-status")) $("iptv-status").textContent = "Loudness Normalizer " + (audioNormEnabled ? "ON" : "OFF");
      return;
    }
    if (a === "CORNER_CLOCK") {
      cornerClockEnabled = !cornerClockEnabled;
      safeStore("ashika.cornerClock", cornerClockEnabled);
      applyStageClockUi();
      updateEnhancementButtons();
      return;
    }
    if (a === "SEARCH_CHANNEL") {
      showViewInternal("iptv");
      if ($("channel-search")) $("channel-search").value = String(cmd.text || "");
      channelPage = 0;
      renderChannels();
      $("iptv-status").textContent = cmd.text ? ("Phone search: " + cmd.text) : "Search cleared from phone.";
      return;
    }
    if (a === "PLAY_URL") {
      var rawPhoneUrl = String(cmd.text || "").trim();
      var normPhoneUrl = core.normalizePlaylistUrl ? core.normalizePlaylistUrl(rawPhoneUrl) : rawPhoneUrl;
      if (!/^https?:\/\//i.test(normPhoneUrl)) {
        $("iptv-status").textContent = "Phone sent invalid link (needs http:// or https://).";
        return;
      }
      showViewInternal("iptv");
      if (core.isYouTubeUrl && core.isYouTubeUrl(normPhoneUrl)) {
        addYouTubePlaylistOrVideo(normPhoneUrl, "Phone Cast", function (m) { $("iptv-status").textContent = m; });
      } else {
        var phoneChName = core.channelNameFromUrl ? core.channelNameFromUrl(normPhoneUrl, 0) : "Phone Link";
        var phoneM3u = "#EXTM3U\n#EXTINF:-1 group-title=\"Phone Cast\"," + phoneChName.replace(/[\r\n,]/g, " ") + "\n" + normPhoneUrl + "\n";
        if (importText(phoneM3u, true, normPhoneUrl)) {
          playChannel(0);
          $("iptv-status").textContent = "Playing phone link: " + phoneChName;
        }
      }
      return;
    }
    if (a === "STOP") { stopPlayback(); return; }
    if (a === "VOL_UP") { adjustVolume(0.1); return; }
    if (a === "VOL_DOWN") { adjustVolume(-0.1); return; }
    if (a === "MUTE") { toggleMute(); return; }
    if (a === "CH_UP") {
      if (currentViewName() === "iptv") channelMove(1);
      else moveEpisode(1);
      return;
    }
    if (a === "CH_DOWN") {
      if (currentViewName() === "iptv") channelMove(-1);
      else moveEpisode(-1);
      return;
    }
    if (a === "COLOR_RED") { toggleCurrentFavorite(); updateFsOsdContent(); return; }
    if (a === "COLOR_GREEN") { syncFromGitHub(true); return; }
    if (a === "COLOR_YELLOW") { toggleAutoNext(); return; }
    if (a === "COLOR_BLUE") {
      var cur = currentViewName();
      showView(cur === "episodes" ? "iptv" : cur === "iptv" ? "settings" : "episodes");
      return;
    }
    if (a === "MINI_GUIDE") {
      if (currentViewName() === "iptv") {
        if (iptvWrap.classList.contains("fullscreen")) toggleFsGuideOverlay();
        else toggleLiveSurfDock();
      } else {
        toggleMiniGuide();
      }
      return;
    }
    if (a === "REMOTE_PANEL") { $("remote-drawer").hidden = !$("remote-drawer").hidden; return; }
    if (a === "SETTINGS") { showView("settings"); return; }
    if (a === "FULLSCREEN") {
      toggleFullscreen(currentViewName() === "iptv" ? iptvWrap : wrap);
      return;
    }
    if (a === "ASPECT") { cycleAspect(); return; }
    if (a === "OK") {
      if (digitBuffer) { commitDigitJump(); return; }
      if (currentViewName() === "iptv" && iptvWrap.classList.contains("fullscreen") &&
          (!($("fs-guide-overlay") && !$("fs-guide-overlay").hidden)) &&
          (!($("live-surf-dock") && !$("live-surf-dock").hidden)) &&
          ($("fs-osd-bar") && $("fs-osd-bar").hidden)) {
        showFsOsd();
        var gBtn = $("fs-osd-guide");
        if (gBtn && gBtn.focus) gBtn.focus();
        return;
      }
      var activeEl = cmd.fromDrawer && isInsideRemoteDrawer(document.activeElement) && lastContentFocus
        ? lastContentFocus
        : document.activeElement;
      if (activeEl && activeEl.click) {
        activeEl.focus && activeEl.focus();
        activeEl.click();
      }
      return;
    }
    if (a === "LEFT" && currentViewName() === "iptv" && iptvWrap.classList.contains("fullscreen") &&
        $("fs-guide-overlay") && $("fs-guide-overlay").hidden &&
        $("epg-modal").hidden && $("remote-drawer").hidden &&
        (!$("fs-osd-bar") || $("fs-osd-bar").hidden)) {
      toggleFsGuideOverlay(true);
      return;
    }
    if (a === "UP" || a === "DOWN" || a === "LEFT" || a === "RIGHT") {
      if (iptvWrap.classList.contains("fullscreen") && $("fs-osd-bar") && !$("fs-osd-bar").hidden) showFsOsd();
      moveRemoteFocus(a.toLowerCase(), !!cmd.fromDrawer);
    }
  }

  bindMediaControls("episode", episodeVideo, wrap);
  bindMediaControls("iptv", video, iptvWrap);

  $("fullscreen").addEventListener("click", function () { toggleFullscreen(wrap); });
  $("iptv-fullscreen-top").addEventListener("click", function () { toggleFullscreen(iptvWrap); });
  $("episode-exit-fs").addEventListener("click", function () { toggleFullscreen(wrap); });
  $("iptv-exit-fs").addEventListener("click", function () { toggleFullscreen(iptvWrap); });
  episodeVideo.addEventListener("click", function () {
    if (episodeVideo.paused) {
      var p = episodeVideo.play();
      if (p && p.catch) p.catch(function () {});
    } else episodeVideo.pause();
  });
  episodeVideo.addEventListener("dblclick", function () { toggleFullscreen(wrap); });
  video.addEventListener("click", function () {
    if (video.paused) {
      var p = video.play();
      if (p && p.catch) p.catch(function () {});
    } else video.pause();
  });
  video.addEventListener("dblclick", function () { toggleFullscreen(iptvWrap); });
  $("aspect-btn").addEventListener("click", cycleAspect);
  $("picture-btn").addEventListener("click", cyclePictureMode);
  $("dimmer-btn").addEventListener("click", cycleDimmer);
  $("skip-intro-btn").addEventListener("click", skipIntro);
  $("guide-btn").addEventListener("click", function () { toggleMiniGuide(); });
  $("mini-guide-close").addEventListener("click", function () { toggleMiniGuide(false); });
  $("toggle-remote").addEventListener("click", function () { $("remote-drawer").hidden = !$("remote-drawer").hidden; });
  $("close-remote").addEventListener("click", function () { $("remote-drawer").hidden = true; });
  $("sync-remote").addEventListener("click", function () { syncFromGitHub(true); });
  $("countdown-cancel").addEventListener("click", cancelCountdown);
  $("epg-open-btn").addEventListener("click", openEpgModal);
  $("iptv-epg-btn").addEventListener("click", openEpgModal);
  $("epg-close-btn").addEventListener("click", function () { $("epg-modal").hidden = true; });
  if ($("epg-mode-list")) $("epg-mode-list").addEventListener("click", function () { epgViewMode = "list"; renderEpgModal(); });
  if ($("epg-mode-timeline")) $("epg-mode-timeline").addEventListener("click", function () { epgViewMode = "timeline"; renderEpgModal(); });
  if ($("epg-search")) $("epg-search").addEventListener("input", renderEpgModal);
  if ($("iptv-surf-btn")) $("iptv-surf-btn").addEventListener("click", function () { toggleLiveSurfDock(); });
  if ($("live-surf-close")) $("live-surf-close").addEventListener("click", function () { toggleLiveSurfDock(false); });
  if ($("live-surf-row")) $("live-surf-row").addEventListener("scroll", resetLiveSurfTimer);
  if ($("iptv-reload-btn")) $("iptv-reload-btn").addEventListener("click", reloadLiveStream);
  if ($("iptv-stats-btn")) $("iptv-stats-btn").addEventListener("click", function () { toggleStatsHud(); });
  if ($("iptv-share-btn")) $("iptv-share-btn").addEventListener("click", openShareQrModal);
  if ($("share-close-btn")) $("share-close-btn").addEventListener("click", function () { if ($("share-modal")) $("share-modal").hidden = true; });
  if ($("iptv-audio-btn")) $("iptv-audio-btn").addEventListener("click", cycleAudioTrack);
  if ($("iptv-cc-btn")) $("iptv-cc-btn").addEventListener("click", cycleCaptionTrack);
  if ($("screen-off-btn")) $("screen-off-btn").addEventListener("click", function () { setScreenOffMode(true); });
  if ($("screen-off-overlay")) $("screen-off-overlay").addEventListener("click", function () { setScreenOffMode(false); });
  if ($("fav-first-btn")) $("fav-first-btn").addEventListener("click", function () {
    favFirstMode = !favFirstMode;
    safeStore("ashika.favFirst", favFirstMode);
    $("fav-first-btn").textContent = "★ TOP: " + (favFirstMode ? "ON" : "OFF");
    toggleClass($("fav-first-btn"), "selected", favFirstMode);
    channelPage = 0;
    renderChannels();
  });
  if ($("fs-guide-close")) $("fs-guide-close").addEventListener("click", function () { toggleFsGuideOverlay(false); });
  if ($("fs-guide-search")) $("fs-guide-search").addEventListener("input", renderFsGuideOverlay);
  if ($("fs-osd-guide")) $("fs-osd-guide").addEventListener("click", function () { toggleFsGuideOverlay(); });
  if ($("fs-osd-surf")) $("fs-osd-surf").addEventListener("click", function () { toggleLiveSurfDock(); });
  if ($("fs-osd-ch-down")) $("fs-osd-ch-down").addEventListener("click", function () { channelMove(-1); showFsOsd(); });
  if ($("fs-osd-ch-up")) $("fs-osd-ch-up").addEventListener("click", function () { channelMove(1); showFsOsd(); });
  if ($("fs-osd-last")) $("fs-osd-last").addEventListener("click", function () { recallLastChannel(); showFsOsd(); });
  if ($("fs-osd-fav")) $("fs-osd-fav").addEventListener("click", function () { toggleCurrentFavorite(); showFsOsd(); });
  if ($("fs-osd-epg")) $("fs-osd-epg").addEventListener("click", openEpgModal);
  if ($("fs-osd-dual")) $("fs-osd-dual").addEventListener("click", function () { toggleDualPip(); showFsOsd(); });
  if ($("fs-osd-adbreak")) $("fs-osd-adbreak").addEventListener("click", function () { triggerAdBreak(); showFsOsd(); });
  if ($("fs-osd-audio")) $("fs-osd-audio").addEventListener("click", function () { cycleAudioTrack(); showFsOsd(); });
  if ($("fs-osd-reload")) $("fs-osd-reload").addEventListener("click", function () { reloadLiveStream(); showFsOsd(); });
  if ($("fs-osd-stats")) $("fs-osd-stats").addEventListener("click", function () { toggleStatsHud(); showFsOsd(); });
  if ($("fs-osd-share")) $("fs-osd-share").addEventListener("click", function () { openShareQrModal(); });
  if ($("fs-osd-screenoff")) $("fs-osd-screenoff").addEventListener("click", function () { setScreenOffMode(true); });
  if ($("iptv-dial-btn")) $("iptv-dial-btn").addEventListener("click", pinActiveChannelToNextDial);
  if ($("iptv-dual-btn")) $("iptv-dual-btn").addEventListener("click", function () { toggleDualPip(); });
  if ($("ad-break-btn")) $("ad-break-btn").addEventListener("click", triggerAdBreak);
  if ($("ad-break-pill")) $("ad-break-pill").addEventListener("click", function () { cancelAdBreak(false); });
  if ($("dual-pip-swap")) $("dual-pip-swap").addEventListener("click", swapDualPip);
  if ($("dual-pip-next")) $("dual-pip-next").addEventListener("click", cycleDualPipChannel);
  if ($("dual-pip-close")) $("dual-pip-close").addEventListener("click", stopDualPip);
  iptvWrap.addEventListener("mousemove", function () {
    if (iptvWrap.classList.contains("fullscreen")) showFsOsd();
  });
  if ($("iptv-set-home-btn")) $("iptv-set-home-btn").addEventListener("click", function () {
    if (selectedChannel < 0 || !channels[selectedChannel]) return;
    startupMode = "first-channel";
    startupChannelNum = selectedChannel + 1;
    safeStore("ashika.startupMode", startupMode);
    safeStore("ashika.startupChannel", startupChannelNum);
    applyStartupUi();
    $("iptv-status").textContent = "Pinned CH " + pad3(startupChannelNum) + " (" + channels[selectedChannel].name + ") as TV startup channel.";
  });
  if ($("reminder-tune-btn")) $("reminder-tune-btn").addEventListener("click", function () {
    var toast = $("reminder-toast");
    if (toast) toast.hidden = true;
    if (activeReminder && activeReminder.tvgId) {
      var idx = findChannelIndexByTvgId(activeReminder.tvgId);
      if (idx >= 0) {
        showViewInternal("iptv");
        playChannel(idx);
      }
    }
    activeReminder = null;
  });
  if ($("reminder-dismiss-btn")) $("reminder-dismiss-btn").addEventListener("click", function () {
    var toast = $("reminder-toast");
    if (toast) toast.hidden = true;
    activeReminder = null;
  });
  $("update-dismiss-btn").addEventListener("click", function () { $("update-banner").hidden = true; });
  $("update-open-btn").addEventListener("click", function () { openExternalUrl(updateDownloadUrl); });

  function openAddPlaylistModal(defaultType) {
    $("add-pl-type").value = defaultType || "m3u";
    $("add-pl-text-wrap").hidden = $("add-pl-type").value === "series";
    $("add-pl-status").textContent = "";
    $("add-playlist-modal").hidden = false;
    if ($("add-pl-name").focus) $("add-pl-name").focus();
  }
  function closeAddPlaylistModal() {
    $("add-playlist-modal").hidden = true;
  }
  function savePlaylistFromModal() {
    var mode = $("add-pl-type").value;
    var name = $("add-pl-name").value.trim();
    var rawUrl = $("add-pl-url").value.trim();
    var url = core.normalizePlaylistUrl(rawUrl);
    var text = $("add-pl-text").value.trim();
    if (mode === "series") {
      if (!name || !/^https?:\/\//i.test(url)) {
        $("add-pl-status").textContent = "Enter a name and valid HTTP/HTTPS episodes.json URL.";
        return;
      }
      var packId = "pack-" + Date.now();
      seriesPacks.push({ id: packId, name: name, url: url });
      safeStore("ashika.seriesPacks", seriesPacks);
      refreshSeriesSelector();
      $("add-pl-name").value = "";
      $("add-pl-url").value = "";
      closeAddPlaylistModal();
      switchSeriesPack(packId);
      return;
    }
    if (text) {
      $("playlist-name").value = name;
      var ok = importText(text, true, url || "");
      if (ok) {
        $("add-pl-name").value = "";
        $("add-pl-url").value = "";
        $("add-pl-text").value = "";
        closeAddPlaylistModal();
        showViewInternal("iptv");
      } else {
        $("add-pl-status").textContent = "No valid HTTP/HTTPS channel URLs found in M3U text.";
      }
      return;
    }
    if (mode === "youtube" || (core.isYouTubeUrl && core.isYouTubeUrl(url) && !text)) {
      addYouTubePlaylistOrVideo(
        url,
        name,
        function (msg) { $("add-pl-status").textContent = msg; },
        function () {
          $("add-pl-name").value = "";
          $("add-pl-url").value = "";
          closeAddPlaylistModal();
          showViewInternal("iptv");
        }
      );
      return;
    }
    if (!/^https?:\/\//i.test(url)) {
      $("add-pl-status").textContent = "Enter a valid M3U / M3U8 link, YouTube URL, or paste M3U text.";
      return;
    }
    $("add-pl-url").value = url;
    $("add-pl-status").textContent = "Downloading playlist…";
    var xhr = new XMLHttpRequest();
    xhr.open("GET", url, true);
    xhr.timeout = 20000;
    xhr.onload = function () {
      if ((xhr.status >= 200 && xhr.status < 300) || (xhr.status === 0 && xhr.responseText)) {
        importDownloadedPlaylist(
          xhr.responseText,
          url,
          name,
          function (msg) { $("add-pl-status").textContent = msg; },
          function () {
            $("add-pl-name").value = "";
            $("add-pl-url").value = "";
            closeAddPlaylistModal();
            showViewInternal("iptv");
          }
        );
      } else {
        $("add-pl-status").textContent = "Server returned HTTP " + xhr.status + ".";
      }
    };
    xhr.onerror = function () {
      // Direct .m3u8 live stream fallback when CORS blocks XHR
      if (/\.m3u8(?:$|[?#])/i.test(url)) {
        var streamName = name || core.channelNameFromUrl(url, 0);
        var single = "#EXTM3U\n#EXTINF:-1 group-title=\"Live Stream\"," + streamName.replace(/[\r\n,]/g, " ") + "\n" + url + "\n";
        $("playlist-name").value = streamName;
        if (importText(single, true, url)) {
          $("add-pl-name").value = "";
          $("add-pl-url").value = "";
          closeAddPlaylistModal();
          showViewInternal("iptv");
          $("iptv-status").textContent = "Added direct HLS stream: " + streamName;
          return;
        }
      }
      $("add-pl-status").textContent = "Blocked by server CORS/network. Tip: use Studio Playlist tab to bundle it into the IPK, or paste M3U text below.";
    };
    xhr.ontimeout = function () {
      $("add-pl-status").textContent = "Request timed out. Check your internet or try again.";
    };
    try { xhr.send(); } catch (e) { $("add-pl-status").textContent = "Could not send request."; }
  }
  $("open-add-playlist-btn").addEventListener("click", function () { openAddPlaylistModal("m3u"); });
  $("iptv-add-playlist-btn").addEventListener("click", function () { openAddPlaylistModal("m3u"); });
  $("series-add-pack-btn").addEventListener("click", function () { openAddPlaylistModal("m3u"); });
  $("add-pl-close-btn").addEventListener("click", closeAddPlaylistModal);
  $("add-pl-cancel-btn").addEventListener("click", closeAddPlaylistModal);
  $("add-pl-save-btn").addEventListener("click", savePlaylistFromModal);
  $("add-pl-url").addEventListener("keydown", function (e) {
    if ((e.keyCode || e.which) === 13) { e.preventDefault(); savePlaylistFromModal(); }
  });
  $("playlist-url").addEventListener("keydown", function (e) {
    if ((e.keyCode || e.which) === 13) { e.preventDefault(); loadPlaylistUrl(); }
  });
  $("add-pl-type").addEventListener("change", function () {
    $("add-pl-text-wrap").hidden = this.value === "series" || this.value === "youtube";
  });

  $("speed-select").addEventListener("change", function () {
    var rate = Number(this.value) || 1;
    if (isEpisodeYouTubeActive()) {
      sendYtCommand(frame, "setPlaybackRate", [rate]);
    } else {
      episodeVideo.playbackRate = rate;
    }
    setStatus("Playback speed: " + this.value + "x");
  });
  $("episode-track-btn").addEventListener("click", cycleSubtitleOrAudioTrack);
  $("sleep-select").addEventListener("change", function () { setSleepTimer(this.value); });
  $("skip-intro-input").addEventListener("change", function () {
    skipIntroSec = Math.max(15, Math.min(300, Number(this.value) || 85));
    safeStore("ashika.skipIntroSec", skipIntroSec);
    $("skip-intro-btn").textContent = "SKIP +" + skipIntroSec + "s";
  });
  $("dimmer-select").addEventListener("change", function () {
    dimmerLevel = Number(this.value) || 0;
    safeStore("ashika.dimmer", dimmerLevel);
    applyDimmer();
  });
  $("picture-select").addEventListener("change", function () {
    pictureMode = this.value;
    safeStore("ashika.pictureMode", pictureMode);
    applyPictureMode();
  });

  $("series-select").addEventListener("change", function () { switchSeriesPack(this.value); });
  $("tab-episodes").addEventListener("click", function () { showView("episodes"); });
  $("tab-iptv").addEventListener("click", function () { showView("iptv"); });
  $("tab-settings").addEventListener("click", function () { showView("settings"); });
  $("previous").addEventListener("click", function () { moveEpisode(-1); });
  $("next").addEventListener("click", function () { moveEpisode(1); });
  $("auto-next").addEventListener("click", toggleAutoNext);
  $("back-list").addEventListener("click", back);
  $("search").addEventListener("input", function () { renderEpisodes(this.value); });
  $("channel-search").addEventListener("input", function () { channelPage = 0; renderChannels(); });
  $("group-filter").addEventListener("change", function () { channelPage = 0; renderChannels(); });
  if ($("channel-sort")) $("channel-sort").addEventListener("change", function () {
    var allowed = ["default", "name-asc", "name-desc", "group-asc", "group-desc"];
    channelSortMode = allowed.indexOf(this.value) >= 0 ? this.value : "default";
    safeStore("ashika.channelSort", channelSortMode);
    channelPage = 0;
    renderChannels();
  });
  $("playlist-select").addEventListener("change", function () { channelPage = 0; switchPlaylist(this.value); });
  $("delete-playlist").addEventListener("click", function () {
    if (activePlaylistId === "builtin" || activePlaylistId === "bdix-iptv") return;
    playlists = playlists.filter(function (pl) { return pl.id !== activePlaylistId; });
    safeStore("ashika.playlists", playlists);
    channelPage = 0;
    switchPlaylist(buildBdixChannels().length ? "bdix-iptv" : "builtin");
  });

  $("show-all").addEventListener("click", function () {
    showFavorites = false;
    showRecent = false;
    showMyTopOnly = false;
    channelPage = 0;
    $("show-all").classList.add("selected");
    $("show-favs").classList.remove("selected");
    if ($("show-recent")) $("show-recent").classList.remove("selected");
    if ($("show-mytop-btn")) $("show-mytop-btn").classList.remove("selected");
    renderChannels();
  });
  $("show-favs").addEventListener("click", function () {
    showFavorites = true;
    showRecent = false;
    showMyTopOnly = false;
    channelPage = 0;
    $("show-favs").classList.add("selected");
    $("show-all").classList.remove("selected");
    if ($("show-recent")) $("show-recent").classList.remove("selected");
    if ($("show-mytop-btn")) $("show-mytop-btn").classList.remove("selected");
    renderChannels();
  });
  if ($("show-recent")) $("show-recent").addEventListener("click", function () {
    showFavorites = false;
    showRecent = true;
    showMyTopOnly = false;
    channelPage = 0;
    $("show-recent").classList.add("selected");
    $("show-all").classList.remove("selected");
    $("show-favs").classList.remove("selected");
    if ($("show-mytop-btn")) $("show-mytop-btn").classList.remove("selected");
    renderChannels();
  });
  if ($("show-mytop-btn")) $("show-mytop-btn").addEventListener("click", function () {
    showMyTopOnly = !showMyTopOnly;
    showFavorites = false;
    showRecent = false;
    channelPage = 0;
    toggleClass($("show-mytop-btn"), "selected", showMyTopOnly);
    toggleClass($("show-all"), "selected", !showMyTopOnly);
    $("show-favs").classList.remove("selected");
    if ($("show-recent")) $("show-recent").classList.remove("selected");
    renderChannels();
  });
  if ($("iptv-backup-btn")) $("iptv-backup-btn").addEventListener("click", function () {
    if (activeMirrorList.length > 1) {
      switchToMirrorIndex(activeMirrorIdx + 1, "Switched to");
    }
  });
  $("load-url").addEventListener("click", loadPlaylistUrl);
  $("import-m3u").addEventListener("click", function () { channelPage = 0; importText($("playlist-text").value, true); });
  $("save-m3u").addEventListener("click", function () {
    safeStore("ashika.iptv.channels", channels);
    safeStore(profileKey("favorites"), favorites);
    $("iptv-status").textContent = "Playlist and favourites saved on this TV.";
  });

  // v1.6.0 UI bindings
  if ($("profile-select")) $("profile-select").addEventListener("change", function () { switchProfile(this.value); });
  if ($("last-ch-btn")) $("last-ch-btn").addEventListener("click", recallLastChannel);
  if ($("hide-dead-btn")) $("hide-dead-btn").addEventListener("click", function () {
    hideDeadChannels = !hideDeadChannels;
    safeStore("ashika.hideDead", hideDeadChannels);
    channelPage = 0;
    applyV16ToggleButtons();
    renderChannels();
  });
  if ($("check-dead-btn")) $("check-dead-btn").addEventListener("click", checkChannelsDead);
  if ($("ch-prev-page")) $("ch-prev-page").addEventListener("click", function () {
    if (channelPage > 0) { channelPage--; renderChannels(); }
  });
  if ($("ch-next-page")) $("ch-next-page").addEventListener("click", function () {
    channelPage++; renderChannels();
  });
  if ($("episode-quality-select")) $("episode-quality-select").addEventListener("change", function () {
    applyQualitySelection(true, this.value);
  });
  if ($("iptv-quality-select")) $("iptv-quality-select").addEventListener("change", function () {
    applyQualitySelection(false, this.value);
  });
  if ($("episode-pip-play")) $("episode-pip-play").addEventListener("click", function () {
    if (episodeVideo.paused) { var p = episodeVideo.play(); if (p && p.catch) p.catch(function () {}); }
    else episodeVideo.pause();
  });
  if ($("episode-pip-open")) $("episode-pip-open").addEventListener("click", function () { showViewInternal("episodes"); });
  if ($("episode-pip-close")) $("episode-pip-close").addEventListener("click", function () { undockPlayer("episode", true); });
  if ($("iptv-pip-play")) $("iptv-pip-play").addEventListener("click", function () {
    if (video.paused) { var p = video.play(); if (p && p.catch) p.catch(function () {}); }
    else video.pause();
  });
  if ($("iptv-pip-open")) $("iptv-pip-open").addEventListener("click", function () { showViewInternal("iptv"); });
  if ($("iptv-pip-close")) $("iptv-pip-close").addEventListener("click", function () { undockPlayer("iptv", true); });
  if ($("perf-mode-btn")) $("perf-mode-btn").addEventListener("click", function () {
    perfMode = !perfMode;
    safeStore("ashika.perfMode", perfMode);
    applyPerfMode();
    applyV16ToggleButtons();
    renderEpisodes($("search").value);
    renderChannels();
    updateV16Status("Performance mode " + (perfMode ? "enabled (lightweight UI for ARMv7 TV)." : "disabled."));
  });
  if ($("low-buffer-btn")) $("low-buffer-btn").addEventListener("click", function () {
    lowBufferMode = !lowBufferMode;
    safeStore("ashika.lowBuffer", lowBufferMode);
    applyV16ToggleButtons();
    updateV16Status("Low-buffer mode " + (lowBufferMode ? "ON (auto-picks 480p/720p when available)." : "OFF (Auto quality)."));
  });
  if ($("pip-enabled-btn")) $("pip-enabled-btn").addEventListener("click", function () {
    pipEnabled = !pipEnabled;
    safeStore("ashika.pipEnabled", pipEnabled);
    if (!pipEnabled) { undockPlayer("episode", false); undockPlayer("iptv", false); }
    applyV16ToggleButtons();
    updateV16Status("Corner mini-player " + (pipEnabled ? "ON." : "OFF."));
  });
  if ($("auto-refresh-btn")) $("auto-refresh-btn").addEventListener("click", function () {
    autoRefreshPlaylists = !autoRefreshPlaylists;
    safeStore("ashika.autoRefresh", autoRefreshPlaylists);
    applyV16ToggleButtons();
    updateV16Status("Auto-refresh saved playlists " + (autoRefreshPlaylists ? "ON." : "OFF."));
  });
  if ($("refresh-playlists-btn")) $("refresh-playlists-btn").addEventListener("click", function () {
    refreshAllSavedPlaylists(true);
  });
  if ($("clear-dead-btn")) $("clear-dead-btn").addEventListener("click", function () {
    deadChannelMap = {};
    safeStore("ashika.deadChannels", {});
    renderChannels();
    updateV16Status("Cleared offline channel list.");
  });
  if ($("startup-mode-select")) $("startup-mode-select").addEventListener("change", function () {
    startupMode = this.value || "last-channel";
    safeStore("ashika.startupMode", startupMode);
    setStatus("Startup mode set to: " + startupMode);
  });
  if ($("startup-channel-input")) $("startup-channel-input").addEventListener("change", function () {
    var val = parseInt(this.value, 10);
    if (!isFinite(val) || val < 1) val = 1;
    startupChannelNum = val;
    this.value = String(val);
    safeStore("ashika.startupChannel", startupChannelNum);
  });
  if ($("startup-fullscreen-btn")) $("startup-fullscreen-btn").addEventListener("click", function () {
    startupFullscreen = !startupFullscreen;
    safeStore("ashika.startupFullscreen", startupFullscreen);
    applyStartupUi();
  });
  if ($("auto-skip-btn")) $("auto-skip-btn").addEventListener("click", function () {
    autoSkipDead = !autoSkipDead;
    safeStore("ashika.autoSkipDead", autoSkipDead);
    applyStartupUi();
    setStatus("Auto-skip offline channels " + (autoSkipDead ? "enabled." : "disabled."));
  });
  if ($("startup-test-btn")) $("startup-test-btn").addEventListener("click", function () {
    if (startupMode === "off") {
      applyStartupAutoPlay({ autostart: "live", channel: startupChannelNum, fullscreen: startupFullscreen }, true);
    } else {
      applyStartupAutoPlay(null, true);
    }
  });
  if ($("anti-buffer-btn")) $("anti-buffer-btn").addEventListener("click", function () {
    antiBufferEnabled = !antiBufferEnabled;
    safeStore("ashika.antiBuffer", antiBufferEnabled);
    updateEnhancementButtons();
  });
  if ($("live-guard-btn")) $("live-guard-btn").addEventListener("click", function () {
    liveGuardEnabled = !liveGuardEnabled;
    safeStore("ashika.liveGuard", liveGuardEnabled);
    updateEnhancementButtons();
  });
  if ($("audio-norm-btn")) $("audio-norm-btn").addEventListener("click", function () {
    audioNormEnabled = !audioNormEnabled;
    safeStore("ashika.audioNorm", audioNormEnabled);
    applyAudioProcessing();
  });
  if ($("voice-boost-btn")) $("voice-boost-btn").addEventListener("click", function () {
    voiceBoostEnabled = !voiceBoostEnabled;
    safeStore("ashika.voiceBoost", voiceBoostEnabled);
    applyAudioProcessing();
  });
  if ($("audio-profile-select")) $("audio-profile-select").addEventListener("change", function () {
    var preset = this.value || "native";
    audioNormEnabled = preset === "normalize" || preset === "balanced";
    voiceBoostEnabled = preset === "dialogue" || preset === "balanced";
    safeStore("ashika.audioNorm", audioNormEnabled);
    safeStore("ashika.voiceBoost", voiceBoostEnabled);
    applyAudioProcessing();
    updateEnhancementButtons();
  });
  if ($("theme-select")) $("theme-select").addEventListener("change", function () {
    themePreset = this.value || "crimson";
    safeStore("ashika.themePreset", themePreset);
    applyThemePreset();
  });
  if ($("watermark-clock-btn")) $("watermark-clock-btn").addEventListener("click", function () { watermarkClockEnabled = !watermarkClockEnabled; safeStore("ashika.watermarkClock", watermarkClockEnabled); updateWatermarkClockUi(); });
  if ($("corner-clock-btn")) $("corner-clock-btn").addEventListener("click", function () {
    cornerClockEnabled = !cornerClockEnabled;
    safeStore("ashika.cornerClock", cornerClockEnabled);
    applyStageClockUi();
    updateEnhancementButtons();
  });
  if ($("ticker-toggle-btn")) $("ticker-toggle-btn").addEventListener("click", function () {
    radarTickerEnabled = !radarTickerEnabled;
    safeStore("ashika.radarTicker", radarTickerEnabled);
    renderRadarTicker();
    updateEnhancementButtons();
  });
  if ($("storage-refresh-btn")) $("storage-refresh-btn").addEventListener("click", renderStorageInspector);
  if ($("storage-clear-snaps-btn")) $("storage-clear-snaps-btn").addEventListener("click", function () {
    channelSnaps = {};
    safeStore("ashika.channelSnaps", {});
    renderStorageInspector();
    if ($("enhancements-status")) $("enhancements-status").textContent = "Cleared saved channel snapshots.";
  });
  if ($("storage-compact-btn")) $("storage-compact-btn").addEventListener("click", compactTvStorage);

  $("export-m3u").addEventListener("click", function () {
    channelPage = 0;
    switchPlaylist(buildBdixChannels().length ? "bdix-iptv" : "builtin");
  });
  if ($("export-favs-btn")) $("export-favs-btn").addEventListener("click", function () {
    var favList = [];
    for (var i = 0; i < channels.length; i++) {
      if (isFav(channels[i])) favList.push(channels[i]);
    }
    if (!favList.length) {
      $("iptv-status").textContent = "Star at least one channel first to export favourites.";
      return;
    }
    var m3uText = core.buildM3U(favList);
    if ($("playlist-text")) $("playlist-text").value = m3uText;
    try {
      var blob = new Blob([m3uText], { type: "audio/x-mpegurl;charset=utf-8" });
      var dlUrl = URL.createObjectURL(blob);
      var a = document.createElement("a");
      a.href = dlUrl;
      a.download = "ashika-favorites.m3u";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(dlUrl); }, 1000);
    } catch (e) {}
    $("iptv-status").textContent = "Exported " + favList.length + " favourite channels to M3U.";
  });
  $("clear-m3u").addEventListener("click", function () {
    channels = [];
    selectedChannel = -1;
    resetYtFrame();
    video.pause();
    video.removeAttribute("src");
    video.load();
    iptvWrap.classList.remove("playing");
    iptvWrap.classList.remove("yt-active");
    if ($("iptv-open-yt")) $("iptv-open-yt").hidden = true;
    if ($("iptv-set-home-btn")) $("iptv-set-home-btn").hidden = true;
    $("channel-title").textContent = "IPTV Player";
    $("channel-subtitle").textContent = "Load your own M3U, M3U8, or YouTube playlist.";
    $("channel-epg").textContent = "";
    $("playlist-text").value = "";
    refreshGroups();
    renderQuickBar();
    renderChannels();
    $("iptv-status").textContent = "Playlist cleared.";
  });

  // On-screen Universal Remote button wiring
  var rBtns = document.querySelectorAll("[data-remote]");
  for (var i = 0; i < rBtns.length; i++) {
    (function (btn) {
      btn.addEventListener("click", function () {
        var action = btn.getAttribute("data-remote");
        var digit = btn.getAttribute("data-digit");
        dispatchRemoteAction(digit !== null ? { action: action, digit: digit, fromDrawer: true } : { action: action, fromDrawer: true });
      });
    })(rBtns[i]);
  }

  document.addEventListener("focusin", function (event) {
    var target = event.target;
    if (target && target.nodeType === 1 && !isInsideRemoteDrawer(target)) {
      lastContentFocus = target;
    }
  });

  // PIN pad button wiring
  var pinBtns = document.querySelectorAll("[data-pin]");
  for (var j = 0; j < pinBtns.length; j++) {
    (function (btn) {
      btn.addEventListener("click", function () {
        pushPinDigit(btn.getAttribute("data-pin"));
      });
    })(pinBtns[j]);
  }
  $("pin-clear-btn").addEventListener("click", function () { pinBuffer = ""; updatePinDots(); });
  $("pin-cancel-btn").addEventListener("click", closePinModal);

  $("pin-save-btn").addEventListener("click", function () {
    var val = $("pin-input").value.trim();
    if (!/^\d{4}$/.test(val)) {
      $("pin-status").textContent = "Enter exactly 4 digits (0–9).";
      return;
    }
    pinConfig.enabled = true;
    pinConfig.hash = core.hashPin(val);
    pinConfig.keywords = $("pin-keywords-input").value.trim() || "adult, 18+, locked";
    safeStore("ashika.pin", pinConfig);
    $("pin-input").value = "";
    updatePinButtons();
    renderChannels();
  });
  $("pin-lock-settings-btn").addEventListener("click", function () {
    pinConfig.lockSettings = !pinConfig.lockSettings;
    safeStore("ashika.pin", pinConfig);
    updatePinButtons();
  });
  $("pin-disable-btn").addEventListener("click", function () {
    pinConfig = { enabled: false, hash: "", lockSettings: false, keywords: pinConfig.keywords };
    pinSessionUnlocked = false;
    safeStore("ashika.pin", pinConfig);
    updatePinButtons();
    renderChannels();
  });

  // Bridge controls
  $("bridge-connect-btn").addEventListener("click", function () {
    connectBridge($("bridge-url-input").value, $("bridge-code-input").value);
  });
  $("bridge-disconnect-btn").addEventListener("click", disconnectBridge);
  if ($("bridge-sync-to-phone-btn")) $("bridge-sync-to-phone-btn").addEventListener("click", syncBackupToPhone);
  if ($("bridge-sync-from-phone-btn")) $("bridge-sync-from-phone-btn").addEventListener("click", syncBackupFromPhone);
  if ($("bridge-url-input")) $("bridge-url-input").addEventListener("input", renderBridgeQr);
  if ($("bridge-code-input")) $("bridge-code-input").addEventListener("input", renderBridgeQr);

  // Speed-Dial, Customizer & Schedulers (Features 1, 3, 4, 8)
  if ($("cust-ch-select")) $("cust-ch-select").addEventListener("change", updateCustomizerButtons);
  if ($("cust-ch-save-btn")) $("cust-ch-save-btn").addEventListener("click", function () {
    var sel = $("cust-ch-select");
    if (!sel) return;
    var idx = parseInt(sel.value, 10);
    if (!isFinite(idx) || !channels[idx]) return;
    var ch = channels[idx];
    var k = favKey(ch);
    if (!k) return;
    var nextName = $("cust-ch-rename") ? $("cust-ch-rename").value.trim() : "";
    if (!nextName || nextName === ch.name) delete customNames[k];
    else customNames[k] = nextName;
    safeStore(profileKey("customNames"), customNames);
    populateChannelCustomizerSelect();
    updateCustomizerButtons();
    renderQuickBar();
    renderChannels();
    if (selectedChannel === idx) $("channel-title").textContent = chDisplayName(ch);
    if ($("cust-ch-status")) $("cust-ch-status").textContent = "Saved channel name: " + chDisplayName(ch);
  });
  if ($("cust-ch-top-btn")) $("cust-ch-top-btn").addEventListener("click", function () {
    var sel = $("cust-ch-select");
    if (!sel) return;
    var idx = parseInt(sel.value, 10);
    if (isFinite(idx) && channels[idx]) {
      toggleMyTop(channels[idx]);
      if ($("cust-ch-status")) $("cust-ch-status").textContent = "Updated Top 20 list (" + customTopList.length + "/20).";
    }
  });
  if ($("cust-ch-hide-btn")) $("cust-ch-hide-btn").addEventListener("click", function () {
    var sel = $("cust-ch-select");
    if (!sel) return;
    var idx = parseInt(sel.value, 10);
    if (isFinite(idx) && channels[idx]) {
      toggleHiddenChannel(channels[idx]);
      if ($("cust-ch-status")) $("cust-ch-status").textContent = (hiddenChannels[favKey(channels[idx])] ? "Hidden: " : "Restored: ") + chDisplayName(channels[idx]);
    }
  });
  if ($("cust-show-hidden-btn")) $("cust-show-hidden-btn").addEventListener("click", function () {
    showHiddenMode = !showHiddenMode;
    updateCustomizerButtons();
    renderChannels();
    if ($("cust-ch-status")) $("cust-ch-status").textContent = showHiddenMode ? "Showing hidden channels in guide." : "Hidden channels concealed.";
  });
  if ($("ch-mem-toggle-btn")) $("ch-mem-toggle-btn").addEventListener("click", function () {
    channelPrefsEnabled = !channelPrefsEnabled;
    safeStore("ashika.channelPrefsEnabled", channelPrefsEnabled);
    updateSchedulerUi();
    if ($("scheduler-status")) $("scheduler-status").textContent = "Per-channel volume & aspect memory " + (channelPrefsEnabled ? "ON." : "OFF.");
  });
  if ($("precheck-favs-btn")) $("precheck-favs-btn").addEventListener("click", function () { precheckFavoriteMirrors(true); });
  if ($("alarm-add-btn")) $("alarm-add-btn").addEventListener("click", function () {
    var timeVal = $("alarm-time-input") ? String($("alarm-time-input").value || "").trim() : "";
    var chSel = $("alarm-ch-input");
    if (!/^\d{2}:\d{2}$/.test(timeVal) || !chSel) return;
    var chIdx = parseInt(chSel.value, 10);
    if (!isFinite(chIdx) || !channels[chIdx]) return;
    var ch = channels[chIdx];
    alarms.push({ id: "al-" + Date.now(), time: timeVal, urlKey: favKey(ch), chIdx: chIdx, name: chDisplayName(ch), lastTriggeredDay: "" });
    safeStore("ashika.alarms", alarms);
    renderAlarms();
    if ($("scheduler-status")) $("scheduler-status").textContent = "Daily alarm set: " + timeVal + " → " + chDisplayName(ch);
  });
  if ($("night-mode-btn")) $("night-mode-btn").addEventListener("click", function () {
    nightModeCfg.enabled = !nightModeCfg.enabled;
    nightModeCfg.start = ($("night-start-input") && $("night-start-input").value) || "23:00";
    nightModeCfg.end = ($("night-end-input") && $("night-end-input").value) || "06:00";
    nightModeCfg.maxVol = Math.max(10, Math.min(100, parseInt(($("night-vol-input") && $("night-vol-input").value) || "35", 10) || 35));
    safeStore("ashika.nightMode", nightModeCfg);
    applyNightModeSchedule();
    updateSchedulerUi();
    if ($("scheduler-status")) $("scheduler-status").textContent = "Auto Night Mode " + (nightModeCfg.enabled ? ("ON (" + nightModeCfg.start + "–" + nightModeCfg.end + ", max " + nightModeCfg.maxVol + "% vol)") : "OFF.");
  });
  ["night-start-input", "night-end-input", "night-vol-input"].forEach(function (id) {
    if ($(id)) $(id).addEventListener("change", function () {
      nightModeCfg.start = ($("night-start-input") && $("night-start-input").value) || "23:00";
      nightModeCfg.end = ($("night-end-input") && $("night-end-input").value) || "06:00";
      nightModeCfg.maxVol = Math.max(10, Math.min(100, parseInt(($("night-vol-input") && $("night-vol-input").value) || "35", 10) || 35));
      safeStore("ashika.nightMode", nightModeCfg);
      applyNightModeSchedule();
    });
  });

  // Subtitle controls
  $("sub-size-select").addEventListener("change", function () {
    subPrefs.size = this.value; safeStore("ashika.subPrefs", subPrefs); applySubtitlePrefs();
  });
  $("sub-color-select").addEventListener("change", function () {
    subPrefs.color = this.value; safeStore("ashika.subPrefs", subPrefs); applySubtitlePrefs();
  });
  $("sub-bg-select").addEventListener("change", function () {
    subPrefs.bg = this.value; safeStore("ashika.subPrefs", subPrefs); applySubtitlePrefs();
  });
  $("sub-load-url-btn").addEventListener("click", loadSubtitleUrl);
  $("sub-apply-btn").addEventListener("click", function () { loadSubtitleText($("sub-paste-input").value); });
  $("sub-clear-btn").addEventListener("click", function () {
    subtitleCues = [];
    stopManualSubClock();
    $("sub-paste-input").value = "";
    $("sub-overlay").hidden = true;
    if ($("bn-sub-select")) $("bn-sub-select").value = "";
    if ($("bn-sub-settings-select")) $("bn-sub-settings-select").value = "";
    $("sub-status").textContent = "Subtitles cleared.";
  });
  if ($("bn-sub-select")) $("bn-sub-select").addEventListener("change", function () {
    var val = this.value;
    if (!val) {
      subtitleCues = [];
      $("sub-overlay").hidden = true;
      $("sub-status").textContent = "Bangla subtitles turned off.";
      return;
    }
    var txt = this.options[this.selectedIndex] ? this.options[this.selectedIndex].text : "Bangla Subtitles";
    bnSubsEnabled = true;
    updateSubtitleOffsetUi();
    loadRemoteSubtitle(val, txt);
  });
  if ($("bn-sub-settings-load")) $("bn-sub-settings-load").addEventListener("click", function () {
    var sel = $("bn-sub-settings-select");
    if (!sel || !sel.value) { $("sub-status").textContent = "Choose a Season 2 Bangla episode first."; return; }
    var txt = sel.options[sel.selectedIndex] ? sel.options[sel.selectedIndex].text : "Bangla Subtitles";
    bnSubsEnabled = true;
    updateSubtitleOffsetUi();
    loadRemoteSubtitle(sel.value, txt);
  });
  if ($("bn-sub-toggle")) $("bn-sub-toggle").addEventListener("click", function () {
    bnSubsEnabled = !bnSubsEnabled;
    updateSubtitleOffsetUi();
    updateSubtitleOverlay(currentSubtitleClock());
  });
  if ($("bn-sub-firstline")) $("bn-sub-firstline").addEventListener("click", syncFirstDialogueLine);
  if ($("bn-sub-back300")) $("bn-sub-back300").addEventListener("click", function () { nudgeSubtitleOffset(-300); });
  if ($("bn-sub-back30")) $("bn-sub-back30").addEventListener("click", function () { nudgeSubtitleOffset(-30); });
  if ($("bn-sub-back2")) $("bn-sub-back2").addEventListener("click", function () { nudgeSubtitleOffset(-2); });
  if ($("bn-sub-fwd2")) $("bn-sub-fwd2").addEventListener("click", function () { nudgeSubtitleOffset(2); });
  if ($("bn-sub-fwd30")) $("bn-sub-fwd30").addEventListener("click", function () { nudgeSubtitleOffset(30); });
  if ($("bn-sub-fwd300")) $("bn-sub-fwd300").addEventListener("click", function () { nudgeSubtitleOffset(300); });
  if ($("bn-sub-reset")) $("bn-sub-reset").addEventListener("click", function () {
    ytSubCurrentSec = 0;
    setSubtitleOffset(0);
  });
  if ($("bn-sub-sync-btn")) $("bn-sub-sync-btn").addEventListener("click", toggleManualSubClock);

  window.addEventListener("message", function (ev) {
    if (!ev || typeof ev.data !== "string") return;
    if (!ev.origin || !/(youtube|youtube-nocookie)\.com$/i.test(String(ev.origin).replace(/^https?:\/\//i, ""))) return;
    try {
      var msg = JSON.parse(ev.data);
      if (msg && (msg.event === "infoDelivery" || msg.event === "initialDelivery") && msg.info) {
        var isIptvSource = ytFrame && ev.source === ytFrame.contentWindow;
        if (isIptvSource) {
          if (typeof msg.info.duration === "number" && isFinite(msg.info.duration) && msg.info.duration > 0) {
            iptvYtDurationSec = msg.info.duration;
          }
          if (typeof msg.info.currentTime === "number" && isFinite(msg.info.currentTime) && !seekingFlags.iptv) {
            iptvYtCurrentSec = msg.info.currentTime;
          }
          if (typeof msg.info.playerState === "number") {
            iptvYtPlaying = msg.info.playerState === 1;
          }
          updateIptvYtControlsUi();
        } else {
          if (typeof msg.info.duration === "number" && isFinite(msg.info.duration) && msg.info.duration > 0) {
            ytDurationSec = msg.info.duration;
          }
          if (typeof msg.info.currentTime === "number" && isFinite(msg.info.currentTime) && !seekingFlags.episode) {
            ytSubGotApi = true;
            ytSubCurrentSec = msg.info.currentTime;
            stopManualSubClock();
            updateSubtitleOverlay(ytSubCurrentSec);
          }
          if (typeof msg.info.playerState === "number") {
            ytSubPlaying = msg.info.playerState === 1;
          }
          if (typeof msg.info.muted === "boolean") ytMuted = msg.info.muted;
          if (typeof msg.info.volume === "number" && isFinite(msg.info.volume)) ytVolume = Math.round(msg.info.volume);
          updateEpisodeYtControlsUi();
        }
      } else if (msg && msg.event === "onError") {
        var errCode = Number(msg.info);
        var isIptvErr = ytFrame && ev.source === ytFrame.contentWindow;
        var errText = "YouTube blocked embedded playback (error " + errCode + ") on TV — press OPEN IN YOUTUBE TV ↗ to watch natively.";
        if (isIptvErr) $("iptv-status").textContent = errText;
        else setStatus(errText);
      } else if (msg && msg.event === "onReady") {
        var readyFrame = ytFrame && ev.source === ytFrame.contentWindow ? ytFrame : frame;
        pingYouTubeIframeApi(readyFrame);
        if (readyFrame === frame) {
          sendYtCommand(frame, "setPlaybackRate", [Number($("speed-select").value) || 1]);
        }
      }
    } catch (e) {}
  });
  if ($("open-sub-site-btn")) $("open-sub-site-btn").addEventListener("click", function () {
    openExternalUrl(BANGLA_SUBTITLE_SITE_URL);
  });
  if ($("sub-file-input")) $("sub-file-input").addEventListener("change", function () {
    var file = this.files && this.files[0];
    if (!file || typeof FileReader === "undefined") return;
    var reader = new FileReader();
    reader.onload = function () {
      var text = String(reader.result || "");
      loadSubtitleText(text);
      $("sub-status").textContent = "Loaded subtitle file: " + file.name + " (" + subtitleCues.length + " cues).";
    };
    reader.onerror = function () {
      $("sub-status").textContent = "Could not read selected subtitle file.";
    };
    reader.readAsText(file);
  });

  // EPG controls
  $("epg-load-url-btn").addEventListener("click", loadXmltvUrl);
  $("epg-apply-btn").addEventListener("click", function () { applyXmltvText($("epg-paste-input").value); });
  $("epg-clear-btn").addEventListener("click", function () {
    epgMap = {};
    safeStore("ashika.epgCache", {});
    $("channel-epg").textContent = "";
    $("epg-status").textContent = "EPG guide cleared.";
    renderChannels();
  });

  // Auto-Update Channels & EPG controls
  if ($("auto-update-save-btn")) {
    $("auto-update-save-btn").addEventListener("click", function () {
      if (saveAutoUpdatePrefs() && $("auto-update-status")) {
        $("auto-update-status").textContent = "Auto-update settings saved (every " + (autoUpdateCfg.intervalHours > 0 ? autoUpdateCfg.intervalHours + "h" : "manual") + ").";
      }
    });
  }
  if ($("auto-update-now-btn")) {
    $("auto-update-now-btn").addEventListener("click", function () {
      if (saveAutoUpdatePrefs()) runTvAutoUpdate(true);
    });
  }
  if ($("auto-update-interval")) {
    $("auto-update-interval").addEventListener("change", function () {
      saveAutoUpdatePrefs();
    });
  }
  if ($("serverless-sync-btn")) {
    $("serverless-sync-btn").addEventListener("click", function () {
      var epBase = DEFAULT_REMOTE_EPISODES_URL.replace(/\/webos-app\/episodes\.json(?:\?.*)?$/i, "/epg-compact.json");
      var studioVal = $("auto-studio-url-input") ? $("auto-studio-url-input").value.trim().replace(/\/+$/, "") : "";
      var compactUrl = /^https?:\/\//i.test(studioVal) ? (studioVal + "/api/epg-compact") : epBase;
      if ($("auto-epg-url-input")) $("auto-epg-url-input").value = compactUrl;
      if (saveAutoUpdatePrefs()) runTvAutoUpdate(true);
    });
  }

  // Diagnostics & history
  $("diag-refresh-btn").addEventListener("click", function () { renderDiagnostics(); });
  $("diag-ping-btn").addEventListener("click", pingCdn);
  $("overscan-toggle-btn").addEventListener("click", toggleOverscan);
  $("clear-history-btn").addEventListener("click", function () {
    watchHistory = [];
    safeStore(profileKey("history"), []);
    renderHistory();
    renderContinueRow();
  });

  // Settings sync & series pack controls
  $("remote-profile-select").addEventListener("change", function () {
    remoteProfile = this.value;
    safeStore("ashika.remoteProfile", remoteProfile);
    var p = remote.PROFILES[remoteProfile] || remote.PROFILES.auto;
    $("remote-profile-desc").textContent = p.description;
    $("settings-status").textContent = "Remote profile saved: " + p.label;
  });
  $("save-remote-url").addEventListener("click", function () {
    var val = $("remote-url-input").value.trim();
    var verVal = $("version-url-input").value.trim();
    if (!/^https?:\/\//i.test(val)) {
      $("settings-status").textContent = "Enter a valid HTTP/HTTPS episodes URL.";
      return;
    }
    safeStore("ashika.remoteEpisodesUrl", val);
    if (/^https?:\/\//i.test(verVal)) safeStore("ashika.versionUrl", verVal);
    $("settings-status").textContent = "Sync & update URLs saved.";
  });
  $("check-update-btn").addEventListener("click", function () { checkForUpdates(true); });
  $("reset-remote-url").addEventListener("click", function () {
    safeStore("ashika.remoteEpisodesUrl", DEFAULT_REMOTE_EPISODES_URL);
    safeStore("ashika.versionUrl", DEFAULT_VERSION_URL);
    $("remote-url-input").value = DEFAULT_REMOTE_EPISODES_URL;
    $("version-url-input").value = DEFAULT_VERSION_URL;
    $("settings-status").textContent = "Reset sync & update URLs to default GitHub raw feed.";
  });
  $("add-pack-btn").addEventListener("click", function () {
    var name = $("custom-pack-name").value.trim();
    var url = $("custom-pack-url").value.trim();
    if (!name || !/^https?:\/\//i.test(url)) {
      $("settings-status").textContent = "Enter both a pack name and valid HTTP/HTTPS JSON URL.";
      return;
    }
    var id = "pack-" + Date.now();
    seriesPacks.push({ id: id, name: name, url: url });
    safeStore("ashika.seriesPacks", seriesPacks);
    refreshSeriesSelector();
    $("custom-pack-name").value = "";
    $("custom-pack-url").value = "";
    $("settings-status").textContent = "Added series pack: " + name;
  });

  function buildFullBackupPayload() {
    var profileStates = {};
    var profileKeys = ["favorites", "progress", "history", "recentChannels", "speedDials", "hiddenChannels", "customNames", "customTopList"];
    for (var p = 0; p < PROFILE_LIST.length; p++) {
      var profileId = PROFILE_LIST[p];
      profileStates[profileId] = {};
      for (var k = 0; k < profileKeys.length; k++) {
        var profileData = readStore("ashika.p." + profileId + "." + profileKeys[k], null);
        if (profileData !== null) profileStates[profileId][profileKeys[k]] = profileData;
      }
    }
    return {
      version: APP_VERSION,
      exportedAt: new Date().toISOString(),
      activeProfile: activeProfile,
      profileStates: profileStates,
      watermarkClockEnabled: watermarkClockEnabled,
      cornerClockEnabled: cornerClockEnabled,
      audioNormEnabled: audioNormEnabled,
      voiceBoostEnabled: voiceBoostEnabled,
      channelMirrorLatency: channelMirrorLatency,
      mirrorFailureMap: mirrorFailureMap,
      favorites: favorites,
      progress: progressMap,
      history: watchHistory,
      playlists: playlists,
      seriesPacks: seriesPacks,
      remoteProfile: remoteProfile,
      autoNext: autoNext,
      skipIntroSec: skipIntroSec,
      pictureMode: pictureMode,
      dimmerLevel: dimmerLevel,
      subPrefs: subPrefs,
      speedDials: speedDials,
      hiddenChannels: hiddenChannels,
      customNames: customNames,
      customTopList: customTopList,
      channelPrefsEnabled: channelPrefsEnabled,
      channelPrefsMap: channelPrefsMap,
      alarms: alarms,
      nightModeCfg: nightModeCfg,
      autoUpdateCfg: autoUpdateCfg,
      startupMode: startupMode,
      startupChannelNum: startupChannelNum,
      startupFullscreen: startupFullscreen,
      autoSkipDead: autoSkipDead,
      remoteEpisodesUrl: readStore("ashika.remoteEpisodesUrl", DEFAULT_REMOTE_EPISODES_URL),
      versionUrl: readStore("ashika.versionUrl", DEFAULT_VERSION_URL)
    };
  }

  function restoreFromBackupJson(rawText) {
    try {
      var parsed = JSON.parse(rawText);
      if (parsed.activeProfile && PROFILE_LIST.indexOf(parsed.activeProfile) >= 0) {
        activeProfile = parsed.activeProfile;
        safeStore("ashika.activeProfile", activeProfile);
        if ($("profile-select")) $("profile-select").value = activeProfile;
      }
      if (parsed.profileStates && typeof parsed.profileStates === "object") {
        var allowedProfileKeys = ["favorites", "progress", "history", "recentChannels", "speedDials", "hiddenChannels", "customNames", "customTopList"];
        for (var profileId in parsed.profileStates) {
          if (PROFILE_LIST.indexOf(profileId) < 0 || !parsed.profileStates[profileId]) continue;
          for (var pk = 0; pk < allowedProfileKeys.length; pk++) {
            var profileKeyName = allowedProfileKeys[pk];
            if (typeof parsed.profileStates[profileId][profileKeyName] !== "undefined") {
              safeStore("ashika.p." + profileId + "." + profileKeyName, parsed.profileStates[profileId][profileKeyName]);
            }
          }
        }
        loadProfileState();
      }
      if (typeof parsed.watermarkClockEnabled === "boolean") {
        watermarkClockEnabled = parsed.watermarkClockEnabled;
        safeStore("ashika.watermarkClock", watermarkClockEnabled);
        updateWatermarkClockUi();
      }
      if (typeof parsed.cornerClockEnabled === "boolean") {
        cornerClockEnabled = parsed.cornerClockEnabled;
        safeStore("ashika.cornerClock", cornerClockEnabled);
        applyStageClockUi();
      }
      if (typeof parsed.audioNormEnabled === "boolean") {
        audioNormEnabled = parsed.audioNormEnabled;
        safeStore("ashika.audioNorm", audioNormEnabled);
      }
      if (typeof parsed.voiceBoostEnabled === "boolean") {
        voiceBoostEnabled = parsed.voiceBoostEnabled;
        safeStore("ashika.voiceBoost", voiceBoostEnabled);
        if (video.currentSrc || video.src) applyAudioProcessing();
        else updateEnhancementButtons();
      }
      if (parsed.channelMirrorLatency && typeof parsed.channelMirrorLatency === "object") {
        channelMirrorLatency = parsed.channelMirrorLatency;
        safeStore("ashika.mirrorLatency", channelMirrorLatency);
      }
      if (parsed.mirrorFailureMap && typeof parsed.mirrorFailureMap === "object") {
        mirrorFailureMap = parsed.mirrorFailureMap;
        safeStore("ashika.mirrorFailures", mirrorFailureMap);
      }
      if (parsed.favorites) { favorites = parsed.favorites; safeStore(profileKey("favorites"), favorites); }
      if (parsed.progress) { progressMap = parsed.progress; safeStore(profileKey("progress"), progressMap); }
      if (Array.isArray(parsed.history)) { watchHistory = parsed.history; safeStore(profileKey("history"), watchHistory); }
      if (Array.isArray(parsed.playlists)) { playlists = parsed.playlists; safeStore("ashika.playlists", playlists); refreshPlaylistSelector(); }
      if (Array.isArray(parsed.seriesPacks)) { seriesPacks = parsed.seriesPacks; safeStore("ashika.seriesPacks", seriesPacks); refreshSeriesSelector(); }
      if (typeof parsed.autoNext === "boolean") {
        autoNext = parsed.autoNext;
        safeStore("ashika.autoNext", autoNext);
        $("auto-next").textContent = "AUTO-NEXT: " + (autoNext ? "ON" : "OFF");
      }
      if (parsed.startupMode && ["off", "last-channel", "first-channel", "last-episode"].indexOf(parsed.startupMode) >= 0) {
        startupMode = parsed.startupMode;
        safeStore("ashika.startupMode", startupMode);
      }
      if (typeof parsed.startupChannelNum === "number" && parsed.startupChannelNum >= 1) {
        startupChannelNum = Math.floor(parsed.startupChannelNum);
        safeStore("ashika.startupChannel", startupChannelNum);
      }
      if (typeof parsed.startupFullscreen === "boolean") {
        startupFullscreen = parsed.startupFullscreen;
        safeStore("ashika.startupFullscreen", startupFullscreen);
      }
      if (typeof parsed.autoSkipDead === "boolean") {
        autoSkipDead = parsed.autoSkipDead;
        safeStore("ashika.autoSkipDead", autoSkipDead);
      }
      if (parsed.remoteProfile && remote.PROFILES[parsed.remoteProfile]) {
        remoteProfile = parsed.remoteProfile;
        safeStore("ashika.remoteProfile", remoteProfile);
        $("remote-profile-select").value = remoteProfile;
      }
      if (parsed.skipIntroSec) { skipIntroSec = Number(parsed.skipIntroSec) || 85; safeStore("ashika.skipIntroSec", skipIntroSec); $("skip-intro-btn").textContent = "SKIP +" + skipIntroSec + "s"; }
      if (parsed.pictureMode) { pictureMode = parsed.pictureMode; safeStore("ashika.pictureMode", pictureMode); applyPictureMode(); }
      if (typeof parsed.dimmerLevel === "number") { dimmerLevel = parsed.dimmerLevel; safeStore("ashika.dimmer", dimmerLevel); applyDimmer(); }
      if (parsed.subPrefs) { subPrefs = parsed.subPrefs; safeStore("ashika.subPrefs", subPrefs); applySubtitlePrefs(); }
      if (parsed.speedDials) { speedDials = parsed.speedDials; safeStore(profileKey("speedDials"), speedDials); }
      if (parsed.hiddenChannels) { hiddenChannels = parsed.hiddenChannels; safeStore(profileKey("hiddenChannels"), hiddenChannels); }
      if (parsed.customNames) { customNames = parsed.customNames; safeStore(profileKey("customNames"), customNames); }
      if (Array.isArray(parsed.customTopList)) { customTopList = parsed.customTopList; safeStore(profileKey("customTopList"), customTopList); }
      if (typeof parsed.channelPrefsEnabled === "boolean") { channelPrefsEnabled = parsed.channelPrefsEnabled; safeStore("ashika.channelPrefsEnabled", channelPrefsEnabled); }
      if (parsed.channelPrefsMap) { channelPrefsMap = parsed.channelPrefsMap; safeStore("ashika.channelPrefs", channelPrefsMap); }
      if (Array.isArray(parsed.alarms)) { alarms = parsed.alarms; safeStore("ashika.alarms", alarms); }
      if (parsed.nightModeCfg) { nightModeCfg = parsed.nightModeCfg; safeStore("ashika.nightMode", nightModeCfg); }
      if (parsed.autoUpdateCfg) { autoUpdateCfg = parsed.autoUpdateCfg; safeStore("ashika.autoUpdate", autoUpdateCfg); applyAutoUpdateUi(); }
      renderEpisodes($("search").value);
      renderQuickBar();
      renderSpeedDialGrid();
      populateChannelCustomizerSelect();
      updateCustomizerButtons();
      renderAlarms();
      updateSchedulerUi();
      renderChannels();
      updateResumeBar();
      renderContinueRow();
      renderHistory();
      $("settings-status").textContent = "Full backup restored successfully.";
    } catch (e) {
      $("settings-status").textContent = "Invalid backup JSON.";
    }
  }

  $("export-backup").addEventListener("click", function () {
    $("backup-text").value = JSON.stringify(buildFullBackupPayload(), null, 2);
    $("settings-status").textContent = "Full Backup JSON generated (includes Speed-Dials, Alarms, Customizer & Favourites).";
  });
  $("import-backup").addEventListener("click", function () {
    restoreFromBackupJson($("backup-text").value);
  });
  if ($("backup-file-download")) $("backup-file-download").addEventListener("click", function () {
    var jsonStr = JSON.stringify(buildFullBackupPayload(), null, 2);
    $("backup-text").value = jsonStr;
    try {
      var blob = new Blob([jsonStr], { type: "application/json;charset=utf-8" });
      var dlUrl = URL.createObjectURL(blob);
      var a = document.createElement("a");
      a.href = dlUrl;
      a.download = "ashika-tv-backup-v" + APP_VERSION + ".json";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(dlUrl); }, 1200);
      $("settings-status").textContent = "Downloaded backup .json file.";
    } catch (e) {
      $("settings-status").textContent = "Generated JSON in text box (file download unsupported on this browser).";
    }
  });
  if ($("backup-file-upload")) $("backup-file-upload").addEventListener("click", function () {
    if ($("backup-file-input")) $("backup-file-input").click();
  });
  if ($("backup-file-input")) $("backup-file-input").addEventListener("change", function () {
    var file = this.files && this.files[0];
    if (!file || typeof FileReader === "undefined") return;
    var reader = new FileReader();
    reader.onload = function () {
      var txt = String(reader.result || "");
      $("backup-text").value = txt;
      restoreFromBackupJson(txt);
    };
    reader.onerror = function () { $("settings-status").textContent = "Could not read selected backup file."; };
    reader.readAsText(file);
  });
  $("reset-progress").addEventListener("click", function () {
    progressMap = {};
    safeStore(profileKey("progress"), {});
    safeStore(profileKey("lastEpisode"), null);
    renderEpisodes($("search").value);
    updateResumeBar();
    renderContinueRow();
    $("settings-status").textContent = "Watched history cleared.";
  });

  episodeVideo.addEventListener("loadedmetadata", function () {
    if (pendingResumeTime > 0 && isFinite(episodeVideo.duration) && pendingResumeTime < episodeVideo.duration - 10) {
      try { episodeVideo.currentTime = pendingResumeTime; } catch (e) {}
    }
    pendingResumeTime = 0;
  });
  episodeVideo.addEventListener("timeupdate", function () {
    if (selected < 0) return;
    var now = Date.now();
    if (now - lastSavedTick >= 4000) {
      lastSavedTick = now;
      saveEpisodeProgress(selected, episodeVideo.currentTime || 0, episodeVideo.duration || 0, false);
    }
  });
  episodeVideo.addEventListener("pause", function () {
    if (selected >= 0 && (episodeVideo.currentTime || 0) > 5) {
      saveEpisodeProgress(selected, episodeVideo.currentTime || 0, episodeVideo.duration || 0, false);
      renderEpisodes($("search").value);
      updateResumeBar();
      renderContinueRow();
    }
  });
  episodeVideo.addEventListener("error", function () {
    if (selected >= 0 && episodeVideo.getAttribute("src") && !isEpisodeYouTubeActive()) {
      attemptReconnect(true);
    }
  });
  episodeVideo.addEventListener("playing", function () {
    reconnectAttempts = 0;
    repaintVideoLayer(wrap);
    if (selected >= 0 && episodes[selected]) setStatus("Playing: " + episodes[selected].title);
  });
  episodeVideo.addEventListener("waiting", function () {
    if (selected >= 0 && episodes[selected]) setStatus("Buffering " + episodes[selected].title + "…");
  });
  episodeVideo.addEventListener("ended", function () {
    if (selected >= 0) {
      saveEpisodeProgress(selected, episodeVideo.duration || 0, episodeVideo.duration || 0, true);
      renderEpisodes($("search").value);
      updateResumeBar();
      renderContinueRow();
    }
    if (autoNext && selected >= 0 && selected < episodes.length - 1) {
      startCountdown(selected + 1);
    }
  });

  video.addEventListener("error", function () {
    if (selectedChannel >= 0 && video.getAttribute("src") && !isIptvYouTubeActive()) {
      var chErr = channels[selectedChannel];
      if (chErr && chErr.url) {
        var ek = favKey(chErr);
        consecFailMap[ek] = (consecFailMap[ek] || 0) + 1;
        mirrorFailureMap[chErr.url] = (mirrorFailureMap[chErr.url] || 0) + 1;
        safeStore("ashika.mirrorFailures", mirrorFailureMap);
        if (consecFailMap[ek] >= 2) {
          deadChannelMap[ek] = true;
          safeStore("ashika.deadChannels", deadChannelMap);
        }
      }
      attemptReconnect(false);
    }
  });
  video.addEventListener("playing", function () {
    reconnectAttempts = 0;
    freezeStallTicks = 0;
    idlePauseSince = 0;
    if (selectedChannel >= 0 && channels[selectedChannel]) {
      var okKey = favKey(channels[selectedChannel]);
      if (okKey) { consecFailMap[okKey] = 0; }
      if (channels[selectedChannel].url) { mirrorFailureMap[channels[selectedChannel].url] = 0; safeStore("ashika.mirrorFailures", mirrorFailureMap); }
    }
    repaintVideoLayer(iptvWrap);
    $("iptv-status").textContent = "Playing: " + (channels[selectedChannel] ? chDisplayName(channels[selectedChannel]) : "channel");
    updateStatsHud();
  });
  video.addEventListener("waiting", function () {
    $("iptv-status").textContent = "Buffering…";
    if (antiBufferEnabled && !isIptvYouTubeActive() && selectedChannel >= 0) {
      var nowW = Date.now();
      bufferStallTimes.push(nowW);
      bufferStallTimes = bufferStallTimes.filter(function (ts) { return nowW - ts <= 45000; });
      setTimeout(function () {
        if (!video.paused && video.readyState < 3 && selectedChannel >= 0) {
          if (!jumpOverBufferGap(video) && bufferStallTimes.length >= 2 && iptvVariants.length > 1 && !autoStepDownTried) {
            autoStepDownVariant(false);
          }
        }
      }, 1700);
    }
  });

  function onFullscreenChange() {
    if (!isNativeFullscreen()) {
      wrap.classList.remove("fullscreen");
      iptvWrap.classList.remove("fullscreen");
      syncFullscreenLabels();
      repaintVideoLayer(currentViewName() === "iptv" ? iptvWrap : wrap);
    }
  }
  document.addEventListener("fullscreenchange", onFullscreenChange);
  document.addEventListener("webkitfullscreenchange", onFullscreenChange);
  document.addEventListener("mozfullscreenchange", onFullscreenChange);
  episodeVideo.addEventListener("webkitendfullscreen", onFullscreenChange);
  video.addEventListener("webkitendfullscreen", onFullscreenChange);

  document.addEventListener("keydown", function (event) {
    var cmd = remote.resolveAction(event, remoteProfile);
    if (!cmd) return;
    event.preventDefault();
    dispatchRemoteAction(cmd);
  });

  function applyEpisodesData(data, sourceLabel) {
    if (!Array.isArray(data) || !data.length) throw new Error("Episode list is empty");
    episodes = data;
    $("count").textContent = episodes.length + " EPISODES";
    renderEpisodes($("search").value);
    updateResumeBar();
    renderContinueRow();
    if (activePlaylistId === "builtin") {
      channels = buildBuiltInChannels();
      $("playlist-text").value = core.buildM3U(channels);
      refreshGroups();
      renderQuickBar();
      renderChannels();
    }
    refreshPlaylistSelector();
    $("iptv-status").textContent = "Loaded " + episodes.length + " episodes (" + sourceLabel + ").";
    safeStore("ashika.cachedEpisodes", data);
  }

  function syncFromGitHub(announce, callback) {
    if (!announce && activeSeriesId === "s2-yt") {
      if (callback) callback(false);
      return;
    }
    var remoteUrl = readStore("ashika.remoteEpisodesUrl", DEFAULT_REMOTE_EPISODES_URL);
    if (!remoteUrl || !/^https?:\/\//i.test(remoteUrl)) {
      if (callback) callback(false);
      return;
    }
    if (announce) setStatus("Syncing latest playlist links from GitHub…");

    var xhr = new XMLHttpRequest();
    var sep = remoteUrl.indexOf("?") >= 0 ? "&" : "?";
    xhr.open("GET", remoteUrl + sep + "t=" + Date.now(), true);
    xhr.timeout = 10000;
    xhr.onload = function () {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          var parsed = JSON.parse(xhr.responseText);
          if (Array.isArray(parsed) && parsed.length > 0) {
            applyEpisodesData(parsed, "synced from GitHub");
            setStatus("Synced " + parsed.length + " fresh episode links from GitHub.");
            if (callback) callback(true);
            return;
          }
        } catch (e) {}
      }
      if (announce) setStatus("Could not reach GitHub playlist right now. Using cached episodes.");
      if (callback) callback(false);
    };
    xhr.onerror = function () {
      if (announce) setStatus("Offline or GitHub unreachable. Using cached episodes.");
      if (callback) callback(false);
    };
    xhr.ontimeout = function () {
      if (announce) setStatus("GitHub sync timed out. Using cached episodes.");
      if (callback) callback(false);
    };
    try { xhr.send(); } catch (e) { if (callback) callback(false); }
  }

  function loadInitialEpisodes() {
    var cached = readStore("ashika.cachedEpisodes", null);
    var renderedImmediate = false;
    // Render synchronously immediately on boot so older LG webOS TVs never show a blank list
    if (Array.isArray(window.ASHIKA_EPISODES) && window.ASHIKA_EPISODES.length) {
      try {
        applyEpisodesData(window.ASHIKA_EPISODES, "bundled");
        renderedImmediate = true;
      } catch (e) {}
    } else if (Array.isArray(cached) && cached.length) {
      try {
        applyEpisodesData(cached, "cached");
        renderedImmediate = true;
      } catch (e) {}
    }
    if (renderedImmediate) {
      var firstImmediate = $("episodes").firstChild;
      if (firstImmediate && firstImmediate.focus) firstImmediate.focus();
    }

    var xhr = new XMLHttpRequest();
    try {
      xhr.open("GET", "episodes.json", true);
      xhr.onreadystatechange = function () {
        if (xhr.readyState !== 4) return;
        if ((xhr.status >= 200 && xhr.status < 300) || (xhr.status === 0 && xhr.responseText)) {
          try {
            applyEpisodesData(JSON.parse(xhr.responseText), "bundled");
            if (!renderedImmediate) {
              var first = $("episodes").firstChild;
              if (first && first.focus) first.focus();
            }
          } catch (e) {}
        } else if (!renderedImmediate) {
          setStatus("Could not load episode list.");
        }
        syncFromGitHub(false);
        checkForUpdates(false);
      };
      xhr.send();
    } catch (e) {
      syncFromGitHub(false);
      checkForUpdates(false);
    }
  }

  // Initialize state from localStorage
  migrateLegacyProfileKeys();
  activeProfile = readStore("ashika.activeProfile", "home");
  if (PROFILE_LIST.indexOf(activeProfile) < 0) activeProfile = "home";
  if ($("profile-select")) $("profile-select").value = activeProfile;
  loadProfileState();

  playlists = readStore("ashika.playlists", []);
  seriesPacks = readStore("ashika.seriesPacks", []);
  activeSeriesId = readStore("ashika.activeSeries", "urdu-s1");
  remoteProfile = readStore("ashika.remoteProfile", "auto");
  autoNext = readStore("ashika.autoNext", true);
  epgMap = readStore("ashika.epgCache", {});
  subPrefs = readStore("ashika.subPrefs", { size: "medium", color: "white", bg: "45" });
  skipIntroSec = readStore("ashika.skipIntroSec", 85);
  subOffsetsMap = readStore("ashika.subOffsets", {}) || {};
  dimmerLevel = readStore("ashika.dimmer", 0);
  pictureMode = readStore("ashika.pictureMode", "normal");
  pinConfig = readStore("ashika.pin", { enabled: false, hash: "", lockSettings: false, keywords: "adult, 18+, locked" });
  deadChannelMap = readStore("ashika.deadChannels", {});
  hideDeadChannels = !!readStore("ashika.hideDead", false);
  perfMode = !!readStore("ashika.perfMode", false);
  lowBufferMode = !!readStore("ashika.lowBuffer", false);
  pipEnabled = readStore("ashika.pipEnabled", true);
  autoRefreshPlaylists = readStore("ashika.autoRefresh", true);
  startupMode = readStore("ashika.startupMode", "last-channel");
  if (startupMode !== "off" && startupMode !== "last-channel" && startupMode !== "first-channel" && startupMode !== "last-episode") {
    startupMode = "last-channel";
  }
  startupChannelNum = parseInt(readStore("ashika.startupChannel", 1), 10);
  if (!isFinite(startupChannelNum) || startupChannelNum < 1) startupChannelNum = 1;
  startupFullscreen = readStore("ashika.startupFullscreen", true) !== false;
  autoSkipDead = readStore("ashika.autoSkipDead", true) !== false;
  favFirstMode = !!readStore("ashika.favFirst", false);
  channelSortMode = String(readStore("ashika.channelSort", "default") || "default");
  if (["default", "name-asc", "name-desc", "group-asc", "group-desc"].indexOf(channelSortMode) < 0) channelSortMode = "default";
  if ($("channel-sort")) $("channel-sort").value = channelSortMode;
  if ($("fav-first-btn")) {
    $("fav-first-btn").textContent = "★ TOP: " + (favFirstMode ? "ON" : "OFF");
    toggleClass($("fav-first-btn"), "selected", favFirstMode);
  }
  lastChannelMeta = readStore("ashika.lastChannel", null);
  var rawReminders = readStore("ashika.reminders", []);
  reminders = Array.isArray(rawReminders) ? rawReminders.filter(function (r) {
    return r && r.startMs && (Date.now() - r.startMs) <= 600000;
  }) : [];

  var savedBridge = readStore("ashika.bridge", null);
  if (savedBridge && savedBridge.url) {
    $("bridge-url-input").value = savedBridge.url;
    $("bridge-code-input").value = savedBridge.code || "";
  }
  channelPrefsEnabled = readStore("ashika.channelPrefsEnabled", true) !== false;
  channelPrefsMap = readStore("ashika.channelPrefs", {}) || {};
  channelMirrorLatency = readStore("ashika.mirrorLatency", {}) || {};
  mirrorFailureMap = readStore("ashika.mirrorFailures", {}) || {};
  var rawAlarms = readStore("ashika.alarms", []);
  alarms = Array.isArray(rawAlarms) ? rawAlarms : [];
  var savedNight = readStore("ashika.nightMode", null);
  if (savedNight && typeof savedNight === "object") {
    nightModeCfg.enabled = !!savedNight.enabled;
    if (savedNight.start) nightModeCfg.start = String(savedNight.start);
    if (savedNight.end) nightModeCfg.end = String(savedNight.end);
    if (typeof savedNight.maxVol === "number") nightModeCfg.maxVol = savedNight.maxVol;
  }

  var savedAutoUpdate = readStore("ashika.autoUpdate", null);
  if (savedAutoUpdate && typeof savedAutoUpdate === "object") {
    if (typeof savedAutoUpdate.channelUrl === "string") autoUpdateCfg.channelUrl = savedAutoUpdate.channelUrl;
    if (typeof savedAutoUpdate.epgUrl === "string") autoUpdateCfg.epgUrl = savedAutoUpdate.epgUrl;
    if (typeof savedAutoUpdate.studioUrl === "string") autoUpdateCfg.studioUrl = savedAutoUpdate.studioUrl;
    if (autoUpdateCfg.epgUrl === "https://epg.lat/files/in.xml.gz" && !autoUpdateCfg.studioUrl) {
      autoUpdateCfg.epgUrl = DEFAULT_AUTO_EPG_URL;
    }
    if (savedAutoUpdate.intervalHours === 0 || savedAutoUpdate.intervalHours === 6 || savedAutoUpdate.intervalHours === 12 || savedAutoUpdate.intervalHours === 24) {
      autoUpdateCfg.intervalHours = savedAutoUpdate.intervalHours;
    }
    if (typeof savedAutoUpdate.lastRunAt === "number") autoUpdateCfg.lastRunAt = savedAutoUpdate.lastRunAt;
  }

  $("auto-next").textContent = "AUTO-NEXT: " + (autoNext ? "ON" : "OFF");
  toggleClass($("auto-next"), "selected", autoNext);
  $("auto-next").setAttribute("aria-pressed", autoNext ? "true" : "false");
  $("skip-intro-input").value = String(skipIntroSec);
  $("skip-intro-btn").textContent = "SKIP +" + skipIntroSec + "s";
  $("remote-profile-select").value = remoteProfile;
  $("remote-profile-desc").textContent = (remote.PROFILES[remoteProfile] || remote.PROFILES.auto).description;
  $("remote-url-input").value = readStore("ashika.remoteEpisodesUrl", DEFAULT_REMOTE_EPISODES_URL);
  $("version-url-input").value = readStore("ashika.versionUrl", DEFAULT_VERSION_URL);

  antiBufferEnabled = readStore("ashika.antiBuffer", true) !== false;
  liveGuardEnabled = readStore("ashika.liveGuard", true) !== false;
  audioNormEnabled = !!readStore("ashika.audioNorm", false);
  voiceBoostEnabled = !!readStore("ashika.voiceBoost", false);
  cornerClockEnabled = !!readStore("ashika.cornerClock", false);
  watermarkClockEnabled = readStore("ashika.watermarkClock", true) !== false;
  radarTickerEnabled = readStore("ashika.radarTicker", true) !== false;
  themePreset = readStore("ashika.themePreset", "crimson");
  if (themePreset !== "crimson" && themePreset !== "oled" && themePreset !== "emerald" && themePreset !== "gold") {
    themePreset = "crimson";
  }
  channelSnaps = readStore("ashika.channelSnaps", {}) || {};

  function handleWakeRecovery() {
    if (document.hidden) return;
    if (startupMode === "off") return;
    if (currentViewName() === "iptv" && selectedChannel >= 0 && channels[selectedChannel] && !isIptvYouTubeActive()) {
      if (video.paused || video.readyState === 0 || !video.getAttribute("src")) {
        reloadLiveStream();
      }
    } else if (!startupAutoPlayed) {
      applyStartupAutoPlay(parseLaunchParams(), true);
    }
  }

  document.addEventListener("webOSRelaunch", function (event) {
    var relaunchParams = parseLaunchParams(event && event.detail ? event.detail : null);
    if (relaunchParams) {
      applyStartupAutoPlay(relaunchParams, true);
    } else if (startupMode !== "off") {
      applyStartupAutoPlay(parseLaunchParams(), true);
    }
  });
  document.addEventListener("visibilitychange", handleWakeRecovery);
  window.addEventListener("pageshow", handleWakeRecovery);
  window.addEventListener("focus", handleWakeRecovery);

  try {
    applyPerfMode();
    applyThemePreset();
    applyStageClockUi();
    updateEnhancementButtons();
    applyV16ToggleButtons();
    applyStartupUi();
    applyAutoUpdateUi();
    applyAspectMode();
    applyDimmer();
    applyPictureMode();
    applySubtitlePrefs();
    populateBanglaSubtitleSelects();
    updateSubtitleOffsetUi();
    updatePinButtons();
    refreshSeriesSelector();
    renderBridgeQr();
    renderAlarms();
    updateSchedulerUi();
    applyNightModeSchedule();
    var epgLoaded = loadBundledBdixEpg();
    if (epgLoaded > 0 && $("epg-status")) {
      $("epg-status").textContent = "Bundled 24h BDIX-IPTV EPG active (" + epgLoaded + " channels).";
    }
    if (buildBdixChannels().length > 0) {
      switchPlaylist("bdix-iptv");
    }
    renderRadarTicker();
    renderStorageInspector();
    renderSpeedDialGrid();
    populateChannelCustomizerSelect();
    updateCustomizerButtons();
    loadInitialEpisodes();
    updateWatermarkClockUi();
    subscribeTvSystemTime();
    setInterval(updateTvClock, 10000);
    setInterval(function () {
      checkDueReminders();
      checkAlarms();
      applyNightModeSchedule();
      renderRadarTicker();
    }, 20000);
    checkDueReminders();
    checkAlarms();
    startFreezeWatchdog();
    var initialLaunchParams = parseLaunchParams();
    setTimeout(function () {
      applyStartupAutoPlay(initialLaunchParams, false);
    }, 120);
    setTimeout(function () { precheckFavoriteMirrors(false); }, 6500);
    if (autoRefreshPlaylists) refreshAllSavedPlaylists(false);
    if (autoUpdateCfg.intervalHours > 0) {
      var autoDueMs = autoUpdateCfg.intervalHours * 3600000;
      if (!autoUpdateCfg.lastRunAt || (Date.now() - autoUpdateCfg.lastRunAt) >= autoDueMs) {
        setTimeout(function () { runTvAutoUpdate(false); }, 4000);
      }
      setInterval(function () {
        if (autoUpdateCfg.intervalHours > 0 && (!autoUpdateCfg.lastRunAt || (Date.now() - autoUpdateCfg.lastRunAt) >= autoUpdateCfg.intervalHours * 3600000)) {
          runTvAutoUpdate(false);
        }
      }, 900000);
    }
  } catch (e) {
    setStatus("Startup error: " + (e && e.message ? e.message : String(e)));
  }
})();
