(function () {
  "use strict";

  var APP_VERSION = "1.5.4";
  var DEFAULT_REMOTE_EPISODES_URL =
    "https://raw.githubusercontent.com/Ali-Haider1l/salahuddin-ayyubi-playlist/main/webos-app/episodes.json";
  var DEFAULT_VERSION_URL =
    "https://raw.githubusercontent.com/Ali-Haider1l/salahuddin-ayyubi-playlist/main/webos-app/version.json";
  var DEFAULT_BANGLA_URL =
    "https://raw.githubusercontent.com/Ali-Haider1l/salahuddin-ayyubi-playlist/main/webos-app/episodes-bangla.json";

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
  var activePlaylistId = "builtin";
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

  function $(id) { return document.getElementById(id); }

  var frame = $("provider");
  var wrap = $("player-wrap");
  var statusEl = $("status");
  var episodeVideo = $("episode-video");
  var video = $("iptv-video");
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

  function currentViewName() {
    if ($("iptv-view").classList.contains("active")) return "iptv";
    if ($("settings-view").classList.contains("active")) return "settings";
    return "episodes";
  }

  function showViewInternal(name) {
    toggleClass($("episodes-view"), "active", name === "episodes");
    toggleClass($("iptv-view"), "active", name === "iptv");
    toggleClass($("settings-view"), "active", name === "settings");
    toggleClass($("tab-episodes"), "active", name === "episodes");
    toggleClass($("tab-iptv"), "active", name === "iptv");
    toggleClass($("tab-settings"), "active", name === "settings");
    if (name !== "iptv") {
      try { video.pause(); } catch (e) {}
    }
    if (name !== "episodes") {
      try { episodeVideo.pause(); } catch (e) {}
      cancelCountdown();
    }
    if (name === "settings") {
      renderDiagnostics();
      renderHistory();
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
    if (!pinConfig.enabled) return false;
    var g = String(groupName || "").toLowerCase();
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

  function updateSubtitleOverlay(timeSec) {
    var ov = $("sub-overlay");
    if (!subtitleCues.length) { ov.hidden = true; return; }
    var text = core.findActiveCue(subtitleCues, timeSec || 0);
    if (text) {
      ov.textContent = text;
      ov.hidden = false;
    } else {
      ov.hidden = true;
    }
  }

  function loadSubtitleText(raw) {
    subtitleCues = core.parseSubtitles(raw || "");
    if (!subtitleCues.length) {
      $("sub-status").textContent = "No valid SRT/VTT cues found.";
      $("sub-overlay").hidden = true;
      return;
    }
    $("sub-status").textContent = "Loaded " + subtitleCues.length + " subtitle cues.";
    updateSubtitleOverlay(episodeVideo.currentTime || 0);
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

  function cycleSubtitleOrAudioTrack() {
    var v = activeVideo();
    var textTracks = v.textTracks || [];
    if (textTracks.length > 0) {
      currentTrackIndex = (currentTrackIndex + 1) % (textTracks.length + 1);
      for (var i = 0; i < textTracks.length; i++) {
        textTracks[i].mode = i === currentTrackIndex ? "showing" : "disabled";
      }
      var label = currentTrackIndex < textTracks.length
        ? "Subtitles: " + (textTracks[currentTrackIndex].label || textTracks[currentTrackIndex].language || "Track " + (currentTrackIndex + 1))
        : "Subtitles: Off";
      setStatus(label);
      return;
    }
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
      setStatus("Audio: " + (audioTracks[nextIdx].label || audioTracks[nextIdx].language || "Track " + (nextIdx + 1)));
      return;
    }
    if (subtitleCues.length) {
      var ov = $("sub-overlay");
      ov.hidden = !ov.hidden;
      setStatus(ov.hidden ? "External subtitles hidden." : "External subtitles shown.");
      return;
    }
    setStatus("No alternate tracks. Load external .srt/.vtt in Settings.");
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
      { id: "bangla-dub", name: "Salahuddin Ayyubi · Bangla Dub", url: DEFAULT_BANGLA_URL }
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
    for (var i = 0; i < seriesPacks.length; i++) {
      if (seriesPacks[i].id === id) return seriesPacks[i];
    }
    return null;
  }

  function switchSeriesPack(id) {
    activeSeriesId = id;
    safeStore("ashika.activeSeries", id);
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

  function renderEpgModal() {
    var grid = $("epg-grid");
    grid.innerHTML = "";
    var keys = Object.keys(epgMap);
    if (!keys.length) {
      var empty = document.createElement("p");
      empty.className = "empty";
      empty.textContent = "No XMLTV EPG guide loaded yet. Go to Settings → XMLTV EPG Guide Source to load a guide.xml URL or paste XMLTV text.";
      grid.appendChild(empty);
      return;
    }
    var now = Date.now();
    keys.sort().forEach(function (tvgId) {
      var nn = core.getNowNext(epgMap, tvgId, now);
      var row = document.createElement("div");
      row.className = "epg-row";
      var h = document.createElement("strong");
      h.textContent = tvgId;
      var line1 = document.createElement("span");
      line1.textContent = nn.now
        ? "NOW: " + nn.now.title + " (" + formatClock(nn.now.start) + "–" + formatClock(nn.now.stop) + ")"
        : "NOW: No current listing";
      var line2 = document.createElement("span");
      line2.textContent = nn.next
        ? "NEXT: " + nn.next.title + " (" + formatClock(nn.next.start) + ")"
        : "NEXT: —";
      row.appendChild(h);
      row.appendChild(line1);
      row.appendChild(line2);
      grid.appendChild(row);
    });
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
    var room = encodeURIComponent(String(code || "default").trim() || "default");
    var streamUrl = clean + "/events?room=" + room;
    safeStore("ashika.bridge", { url: clean, code: code || "" });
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
    safeStore("ashika.history", watchHistory);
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

    if (reconnectAttempts < 3) {
      reconnectAttempts++;
      var delay = reconnectAttempts === 1 ? 1500 : reconnectAttempts === 2 ? 3000 : 5000;
      var msg = "Stream dropped. Reconnecting (" + reconnectAttempts + "/3)…";
      if (isEpisode) setStatus(msg);
      else $("iptv-status").textContent = msg;
      setTimeout(function () {
        if (isEpisode && selected >= 0) {
          var resumeAt = targetVideo.currentTime || 0;
          pendingResumeTime = resumeAt > 5 ? resumeAt : 0;
          targetVideo.src = episodes[selected].streamUrl;
          targetVideo.load();
          var p = targetVideo.play();
          if (p && p.catch) p.catch(function () {});
        } else if (!isEpisode && selectedChannel >= 0) {
          targetVideo.src = channels[selectedChannel].url;
          targetVideo.load();
          var p2 = targetVideo.play();
          if (p2 && p2.catch) p2.catch(function () {});
        }
      }, delay);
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
    safeStore("ashika.progress", progressMap);
    safeStore("ashika.lastEpisode", { number: ep.number, time: Math.floor(cur), watched: watched });
  }

  function updateResumeBar() {
    var bar = $("resume-bar");
    if (!bar || !episodes.length) return;
    var last = readStore("ashika.lastEpisode", null);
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

      if (artwork && artwork.episodePosterUri) {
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

    if (ep.streamUrl) {
      wrap.classList.add("active", "hls-active");
      episodeVideo.src = ep.streamUrl;
      episodeVideo.load();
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
      wrap.classList.remove("hls-active");
      frame.src = ep.providerUrl;
      wrap.classList.add("active");
      setStatus("Opened provider player for " + ep.title + ".");
    }
    showViewInternal("episodes");
    renderEpisodes($("search").value);
    updateResumeBar();
  }

  function skipIntro() {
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
    var exitBtn = element === iptvWrap ? $("iptv-exit-fs") : $("episode-exit-fs");
    if (exitBtn && exitBtn.focus) exitBtn.focus();
    setStatus("Fullscreen mode. Press BACK or ✕ EXIT FULLSCREEN for mini screen.");
  }

  function back() {
    if (!$("pin-modal").hidden) { closePinModal(); return; }
    if (!$("add-playlist-modal").hidden) { $("add-playlist-modal").hidden = true; return; }
    if (!$("epg-modal").hidden) { $("epg-modal").hidden = true; return; }
    if (!$("remote-drawer").hidden) { $("remote-drawer").hidden = true; return; }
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
            safeStore("ashika.history", watchHistory);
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
  function isFav(ch) { var k = favKey(ch); return !!(favorites[k] || favorites[ch.url]); }
  function toggleFav(ch) {
    var k = favKey(ch);
    if (!k) return;
    if (favorites[k] || favorites[ch.url]) { delete favorites[k]; delete favorites[ch.url]; }
    else favorites[k] = true;
    safeStore("ashika.iptv.favorites", favorites);
    renderQuickBar();
    renderChannels();
  }

  function renderQuickBar() {
    var bar = $("quick-bar");
    bar.innerHTML = "";
    var pinned = [];
    for (var i = 0; i < channels.length && pinned.length < 9; i++) {
      if (isFav(channels[i])) pinned.push({ ch: channels[i], idx: i });
    }
    if (!pinned.length) { bar.hidden = true; return; }
    pinned.forEach(function (item, n) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "quick-btn";
      btn.textContent = (n + 1) + " " + item.ch.name;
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
    select.value = activePlaylistId;
    $("delete-playlist").disabled = activePlaylistId === "builtin";
  }

  function switchPlaylist(id) {
    activePlaylistId = id;
    selectedChannel = -1;
    if (id === "builtin") {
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
    renderChannels();
  }

  function saveNamedPlaylist(name, parsedChannels) {
    var cleanName = String(name || "").trim() || ("Playlist " + (playlists.length + 1));
    var id = "pl-" + Date.now();
    playlists.push({ id: id, name: cleanName, channels: parsedChannels });
    activePlaylistId = id;
    safeStore("ashika.playlists", playlists);
    refreshPlaylistSelector();
  }

  function renderChannels() {
    var list = $("channel-list");
    var search = $("channel-search").value.toLowerCase();
    var group = $("group-filter").value;
    list.innerHTML = "";
    var shown = 0;
    var nowMs = Date.now();

    channels.forEach(function (ch, index) {
      if (showFavorites && !isFav(ch)) return;
      if (group && ch.group !== group) return;
      if (search && ch.name.toLowerCase().indexOf(search) === -1) return;
      shown++;

      var locked = isRestrictedGroup(ch.group);
      var row = document.createElement("div");
      row.className = "channel-row" + (index === selectedChannel ? " active" : "");

      var selectBtn = document.createElement("button");
      selectBtn.type = "button";
      selectBtn.className = "channel-select";
      if (ch.logo) {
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
      name.textContent = (locked ? "[PIN] " : "") + ch.name;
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
      starBtn.setAttribute("aria-label", (starred ? "Remove " : "Add ") + ch.name + " favourites");
      starBtn.setAttribute("aria-pressed", starred ? "true" : "false");
      starBtn.addEventListener("click", function () { toggleFav(ch); });

      row.appendChild(selectBtn);
      row.appendChild(starBtn);
      list.appendChild(row);
    });

    $("channel-count").textContent = shown + " / " + channels.length + " CHANNELS";
    if (!shown) {
      var empty = document.createElement("p");
      empty.className = "empty";
      empty.textContent = channels.length ? "No channels match this filter." : "Import an M3U playlist to start watching.";
      list.appendChild(empty);
    }
  }

  function refreshGroups() {
    var select = $("group-filter");
    var current = select.value;
    var groups = {};
    channels.forEach(function (ch) { groups[ch.group || "Other"] = true; });
    select.innerHTML = '<option value="">All groups</option>';
    Object.keys(groups).sort().forEach(function (group) {
      var option = document.createElement("option");
      option.value = group;
      option.textContent = group;
      select.appendChild(option);
    });
    select.value = groups[current] ? current : "";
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

  function importText(text, saveAsNamed) {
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
    if (saveAsNamed) {
      saveNamedPlaylist($("playlist-name").value, parsed);
      $("playlist-name").value = "";
    }
    refreshGroups();
    renderQuickBar();
    renderChannels();
    $("iptv-status").textContent = "Loaded " + channels.length + " channels.";
    safeStore("ashika.iptv.channels", channels);
    $("playlist-text").value = core.buildM3U(parsed);
    return true;
  }

  function startChannelPlayback(index) {
    reconnectAttempts = 0;
    var ch = channels[index];
    var url = ch.url;
    if (/\.ts(?:$|[?#])/i.test(url) || /^udp:/i.test(url)) {
      $("iptv-status").textContent = "Raw MPEG-TS (.ts) and UDP streams are not supported by native LG webOS. Use an HLS .m3u8 URL.";
      return;
    }
    selectedChannel = index;
    $("channel-title").textContent = ch.name;
    $("channel-subtitle").textContent = ch.group || "Live channel";
    updateChannelEpgLine(ch);
    addHistoryEntry("iptv", ch.name, 0);
    video.pause();
    video.removeAttribute("src");
    video.load();
    video.src = url;
    iptvWrap.classList.add("playing");
    $("iptv-status").textContent = "Loading " + ch.name + "…";
    try {
      var result = video.play();
      if (result && result.catch) {
        result.catch(function () {
          $("iptv-status").textContent = "Press Play on the TV remote or press GREEN to sync fresh links.";
        });
      }
    } catch (e) {
      $("iptv-status").textContent = "Playback could not start. Check the stream URL and format.";
    }
    renderChannels();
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

  function loadPlaylistUrl() {
    var url = $("playlist-url").value.trim();
    if (!/^https?:\/\//i.test(url)) {
      $("iptv-status").textContent = "Enter a valid HTTP or HTTPS playlist URL.";
      return;
    }
    $("iptv-status").textContent = "Downloading playlist…";
    var xhr = new XMLHttpRequest();
    xhr.open("GET", url, true);
    xhr.timeout = 20000;
    xhr.onload = function () {
      if (xhr.status >= 200 && xhr.status < 300) importText(xhr.responseText, true);
      else $("iptv-status").textContent = "Playlist server returned HTTP " + xhr.status + ".";
    };
    xhr.onerror = function () {
      $("iptv-status").textContent = "Could not fetch playlist (network or CORS blocked). Paste the M3U text instead.";
    };
    xhr.ontimeout = function () {
      $("iptv-status").textContent = "Playlist request timed out.";
    };
    xhr.send();
  }

  function bindMediaControls(prefix, media, container) {
    var playBtn = $(prefix + "-play");
    var seek = $(prefix + "-seek");
    var timeEl = $(prefix + "-time");

    function update() {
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
      try { media.currentTime = Math.max(0, (media.currentTime || 0) - 10); } catch (e) {}
    });
    $(prefix + "-forward").addEventListener("click", function () {
      try {
        var limit = media.duration && isFinite(media.duration) ? media.duration : Infinity;
        media.currentTime = Math.min(limit, (media.currentTime || 0) + 10);
      } catch (e) {}
    });
    playBtn.addEventListener("click", function () {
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
    var index = selectedChannel < 0 ? 0 : selectedChannel + delta;
    if (index < 0) index = 0;
    if (index >= channels.length) index = channels.length - 1;
    playChannel(index);
  }

  function activeVideo() {
    return currentViewName() === "iptv" ? video : episodeVideo;
  }

  function adjustVolume(delta) {
    var v = activeVideo();
    var next = Math.max(0, Math.min(1, (isFinite(v.volume) ? v.volume : 1) + delta));
    v.volume = next;
    v.muted = next === 0;
    setStatus("Volume: " + Math.round(next * 100) + "%");
  }

  function toggleMute() {
    var v = activeVideo();
    v.muted = !v.muted;
    setStatus(v.muted ? "Muted" : "Unmuted (" + Math.round((v.volume || 1) * 100) + "%)");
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
    if (a === "COLOR_RED") { toggleCurrentFavorite(); return; }
    if (a === "COLOR_GREEN") { syncFromGitHub(true); return; }
    if (a === "COLOR_YELLOW") { toggleAutoNext(); return; }
    if (a === "COLOR_BLUE") {
      var cur = currentViewName();
      showView(cur === "episodes" ? "iptv" : cur === "iptv" ? "settings" : "episodes");
      return;
    }
    if (a === "MINI_GUIDE") { toggleMiniGuide(); return; }
    if (a === "REMOTE_PANEL") { $("remote-drawer").hidden = !$("remote-drawer").hidden; return; }
    if (a === "SETTINGS") { showView("settings"); return; }
    if (a === "FULLSCREEN") {
      toggleFullscreen(currentViewName() === "iptv" ? iptvWrap : wrap);
      return;
    }
    if (a === "ASPECT") { cycleAspect(); return; }
    if (a === "OK") {
      if (digitBuffer) { commitDigitJump(); return; }
      var activeEl = cmd.fromDrawer && isInsideRemoteDrawer(document.activeElement) && lastContentFocus
        ? lastContentFocus
        : document.activeElement;
      if (activeEl && activeEl.click) {
        activeEl.focus && activeEl.focus();
        activeEl.click();
      }
      return;
    }
    if (a === "UP" || a === "DOWN" || a === "LEFT" || a === "RIGHT") {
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
    var url = $("add-pl-url").value.trim();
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
      var ok = importText(text, true);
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
    if (!/^https?:\/\//i.test(url)) {
      $("add-pl-status").textContent = "Enter an M3U playlist URL or paste M3U text.";
      return;
    }
    $("add-pl-status").textContent = "Downloading playlist…";
    var xhr = new XMLHttpRequest();
    xhr.open("GET", url, true);
    xhr.timeout = 20000;
    xhr.onload = function () {
      if (xhr.status >= 200 && xhr.status < 300) {
        $("playlist-name").value = name;
        if (importText(xhr.responseText, true)) {
          $("add-pl-name").value = "";
          $("add-pl-url").value = "";
          closeAddPlaylistModal();
          showViewInternal("iptv");
        } else {
          $("add-pl-status").textContent = "No valid channels found in downloaded file.";
        }
      } else {
        $("add-pl-status").textContent = "Server returned HTTP " + xhr.status + ".";
      }
    };
    xhr.onerror = function () {
      $("add-pl-status").textContent = "Could not fetch URL (network/CORS). Paste the M3U text instead.";
    };
    xhr.ontimeout = function () {
      $("add-pl-status").textContent = "Request timed out.";
    };
    try { xhr.send(); } catch (e) { $("add-pl-status").textContent = "Could not send request."; }
  }
  $("open-add-playlist-btn").addEventListener("click", function () { openAddPlaylistModal("m3u"); });
  $("iptv-add-playlist-btn").addEventListener("click", function () { openAddPlaylistModal("m3u"); });
  $("series-add-pack-btn").addEventListener("click", function () { openAddPlaylistModal("m3u"); });
  $("add-pl-close-btn").addEventListener("click", closeAddPlaylistModal);
  $("add-pl-cancel-btn").addEventListener("click", closeAddPlaylistModal);
  $("add-pl-save-btn").addEventListener("click", savePlaylistFromModal);
  $("add-pl-type").addEventListener("change", function () {
    $("add-pl-text-wrap").hidden = this.value === "series";
  });

  $("speed-select").addEventListener("change", function () {
    episodeVideo.playbackRate = Number(this.value) || 1;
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
  $("channel-search").addEventListener("input", renderChannels);
  $("group-filter").addEventListener("change", renderChannels);
  $("playlist-select").addEventListener("change", function () { switchPlaylist(this.value); });
  $("delete-playlist").addEventListener("click", function () {
    if (activePlaylistId === "builtin") return;
    playlists = playlists.filter(function (pl) { return pl.id !== activePlaylistId; });
    safeStore("ashika.playlists", playlists);
    switchPlaylist("builtin");
  });

  $("show-all").addEventListener("click", function () {
    showFavorites = false;
    $("show-all").classList.add("selected");
    $("show-favs").classList.remove("selected");
    renderChannels();
  });
  $("show-favs").addEventListener("click", function () {
    showFavorites = true;
    $("show-favs").classList.add("selected");
    $("show-all").classList.remove("selected");
    renderChannels();
  });
  $("load-url").addEventListener("click", loadPlaylistUrl);
  $("import-m3u").addEventListener("click", function () { importText($("playlist-text").value, true); });
  $("save-m3u").addEventListener("click", function () {
    safeStore("ashika.iptv.channels", channels);
    safeStore("ashika.iptv.favorites", favorites);
    $("iptv-status").textContent = "Playlist and favourites saved on this TV.";
  });
  $("export-m3u").addEventListener("click", function () { switchPlaylist("builtin"); });
  $("clear-m3u").addEventListener("click", function () {
    channels = [];
    selectedChannel = -1;
    video.pause();
    video.removeAttribute("src");
    video.load();
    iptvWrap.classList.remove("playing");
    $("channel-title").textContent = "IPTV Player";
    $("channel-subtitle").textContent = "Load your own M3U or M3U8 playlist.";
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
    $("sub-paste-input").value = "";
    $("sub-overlay").hidden = true;
    $("sub-status").textContent = "Subtitles cleared.";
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

  // Diagnostics & history
  $("diag-refresh-btn").addEventListener("click", function () { renderDiagnostics(); });
  $("diag-ping-btn").addEventListener("click", pingCdn);
  $("overscan-toggle-btn").addEventListener("click", toggleOverscan);
  $("clear-history-btn").addEventListener("click", function () {
    watchHistory = [];
    safeStore("ashika.history", []);
    renderHistory();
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

  $("export-backup").addEventListener("click", function () {
    var payload = {
      version: APP_VERSION,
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
      remoteEpisodesUrl: readStore("ashika.remoteEpisodesUrl", DEFAULT_REMOTE_EPISODES_URL),
      versionUrl: readStore("ashika.versionUrl", DEFAULT_VERSION_URL)
    };
    $("backup-text").value = JSON.stringify(payload, null, 2);
    $("settings-status").textContent = "Backup JSON generated. Copy it somewhere safe.";
  });
  $("import-backup").addEventListener("click", function () {
    try {
      var parsed = JSON.parse($("backup-text").value);
      if (parsed.favorites) { favorites = parsed.favorites; safeStore("ashika.iptv.favorites", favorites); }
      if (parsed.progress) { progressMap = parsed.progress; safeStore("ashika.progress", progressMap); }
      if (Array.isArray(parsed.history)) { watchHistory = parsed.history; safeStore("ashika.history", watchHistory); }
      if (Array.isArray(parsed.playlists)) { playlists = parsed.playlists; safeStore("ashika.playlists", playlists); refreshPlaylistSelector(); }
      if (Array.isArray(parsed.seriesPacks)) { seriesPacks = parsed.seriesPacks; safeStore("ashika.seriesPacks", seriesPacks); refreshSeriesSelector(); }
      if (parsed.remoteProfile && remote.PROFILES[parsed.remoteProfile]) {
        remoteProfile = parsed.remoteProfile;
        safeStore("ashika.remoteProfile", remoteProfile);
        $("remote-profile-select").value = remoteProfile;
      }
      if (parsed.skipIntroSec) { skipIntroSec = Number(parsed.skipIntroSec) || 85; safeStore("ashika.skipIntroSec", skipIntroSec); $("skip-intro-btn").textContent = "SKIP +" + skipIntroSec + "s"; }
      if (parsed.pictureMode) { pictureMode = parsed.pictureMode; safeStore("ashika.pictureMode", pictureMode); applyPictureMode(); }
      if (typeof parsed.dimmerLevel === "number") { dimmerLevel = parsed.dimmerLevel; safeStore("ashika.dimmer", dimmerLevel); applyDimmer(); }
      if (parsed.subPrefs) { subPrefs = parsed.subPrefs; safeStore("ashika.subPrefs", subPrefs); applySubtitlePrefs(); }
      renderEpisodes($("search").value);
      renderQuickBar();
      renderChannels();
      updateResumeBar();
      renderHistory();
      $("settings-status").textContent = "Backup restored successfully.";
    } catch (e) {
      $("settings-status").textContent = "Invalid backup JSON.";
    }
  });
  $("reset-progress").addEventListener("click", function () {
    progressMap = {};
    safeStore("ashika.progress", {});
    safeStore("ashika.lastEpisode", null);
    renderEpisodes($("search").value);
    updateResumeBar();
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
    }
  });
  episodeVideo.addEventListener("error", function () {
    if (selected >= 0) attemptReconnect(true);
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
    }
    if (autoNext && selected >= 0 && selected < episodes.length - 1) {
      startCountdown(selected + 1);
    }
  });

  video.addEventListener("error", function () {
    if (selectedChannel >= 0) attemptReconnect(false);
  });
  video.addEventListener("playing", function () {
    reconnectAttempts = 0;
    repaintVideoLayer(iptvWrap);
    $("iptv-status").textContent = "Playing: " + (channels[selectedChannel] ? channels[selectedChannel].name : "channel");
  });
  video.addEventListener("waiting", function () {
    $("iptv-status").textContent = "Buffering…";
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
  favorites = readStore("ashika.iptv.favorites", {});
  progressMap = readStore("ashika.progress", {});
  watchHistory = readStore("ashika.history", []);
  playlists = readStore("ashika.playlists", []);
  seriesPacks = readStore("ashika.seriesPacks", []);
  activeSeriesId = readStore("ashika.activeSeries", "urdu-s1");
  remoteProfile = readStore("ashika.remoteProfile", "auto");
  autoNext = readStore("ashika.autoNext", true);
  epgMap = readStore("ashika.epgCache", {});
  subPrefs = readStore("ashika.subPrefs", { size: "medium", color: "white", bg: "45" });
  skipIntroSec = readStore("ashika.skipIntroSec", 85);
  dimmerLevel = readStore("ashika.dimmer", 0);
  pictureMode = readStore("ashika.pictureMode", "normal");
  pinConfig = readStore("ashika.pin", { enabled: false, hash: "", lockSettings: false, keywords: "adult, 18+, locked" });

  var savedBridge = readStore("ashika.bridge", null);
  if (savedBridge && savedBridge.url) {
    $("bridge-url-input").value = savedBridge.url;
    $("bridge-code-input").value = savedBridge.code || "";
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

  try {
    applyAspectMode();
    applyDimmer();
    applyPictureMode();
    applySubtitlePrefs();
    updatePinButtons();
    refreshSeriesSelector();
    loadInitialEpisodes();
  } catch (e) {
    setStatus("Startup error: " + (e && e.message ? e.message : String(e)));
  }
})();
