(function () {
  "use strict";

  var DEFAULT_REMOTE_EPISODES_URL =
    "https://raw.githubusercontent.com/Ali-Haider1l/salahuddin-ayyubi-playlist/main/webos-app/episodes.json";
  var ASPECT_MODES = ["contain", "fill", "cover"];
  var ASPECT_LABELS = { contain: "FIT", fill: "FILL", cover: "ZOOM" };

  var episodes = [];
  var selected = -1;
  var channels = [];
  var selectedChannel = -1;
  var favorites = {};
  var progressMap = {};
  var playlists = [];
  var activePlaylistId = "builtin";
  var remoteProfile = "auto";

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

  function $(id) { return document.getElementById(id); }

  var frame = $("provider");
  var wrap = $("player-wrap");
  var statusEl = $("status");
  var episodeVideo = $("episode-video");
  var video = $("iptv-video");
  var iptvWrap = $("iptv-player-wrap");
  var core = window.AshikaIptvCore;
  var remote = window.AshikaRemote;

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

  function formatTime(seconds) {
    if (!isFinite(seconds) || seconds < 0) return "0:00";
    var total = Math.floor(seconds);
    var h = Math.floor(total / 3600);
    var m = Math.floor((total % 3600) / 60);
    var s = total % 60;
    if (h > 0) return h + ":" + pad2(m) + ":" + pad2(s);
    return m + ":" + pad2(s);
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

  function showView(name) {
    $("episodes-view").classList.toggle("active", name === "episodes");
    $("iptv-view").classList.toggle("active", name === "iptv");
    $("settings-view").classList.toggle("active", name === "settings");
    $("tab-episodes").classList.toggle("active", name === "episodes");
    $("tab-iptv").classList.toggle("active", name === "iptv");
    $("tab-settings").classList.toggle("active", name === "settings");
    if (name !== "iptv") {
      try { video.pause(); } catch (e) {}
    }
    if (name !== "episodes") {
      try { episodeVideo.pause(); } catch (e) {}
      cancelCountdown();
    }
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
    setStatus("No alternate audio or subtitle tracks in this stream.");
  }

  function setSleepTimer(minutes) {
    if (sleepTimerId) {
      clearInterval(sleepTimerId);
      sleepTimerId = null;
    }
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
    if (countdownTimer) {
      clearInterval(countdownTimer);
      countdownTimer = null;
    }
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
      btn.textContent = pad2(ep.number) + " · " + ep.title;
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

      var number = document.createElement("span");
      number.className = "number";
      number.textContent = prog && prog.watched ? "✓" : String(ep.number);

      var body = document.createElement("span");
      body.className = "episode-body";

      var title = document.createElement("span");
      title.className = "ep-title";
      title.textContent = ep.title;
      body.appendChild(title);

      var meta = document.createElement("span");
      meta.className = "ep-meta" + (prog && prog.watched ? " watched" : "");
      if (prog && prog.watched) meta.textContent = "Watched";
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

      button.appendChild(number);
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
    var ep = episodes[index];
    pendingResumeTime = startAtSeconds && startAtSeconds > 5 ? startAtSeconds : 0;

    $("now-title").textContent = ep.title;
    $("previous").disabled = index === 0;
    $("next").disabled = index === episodes.length - 1;
    $("open-provider").disabled = !ep.providerUrl;
    $("open-provider").onclick = function () { openExternalUrl(ep.providerUrl); };

    frame.src = "about:blank";
    episodeVideo.pause();
    episodeVideo.removeAttribute("src");
    episodeVideo.load();
    episodeVideo.playbackRate = Number($("speed-select").value) || 1;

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
    showView("episodes");
    renderEpisodes($("search").value);
    updateResumeBar();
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

  function toggleFullscreen(element) {
    if (element.classList.contains("fullscreen")) {
      element.classList.remove("fullscreen");
      if (document.exitFullscreen && document.fullscreenElement) {
        try { document.exitFullscreen(); } catch (e) {}
      }
      return;
    }
    element.classList.add("fullscreen");
    var request = element.requestFullscreen || element.webkitRequestFullscreen;
    if (request) {
      try {
        var result = request.call(element);
        if (result && result.catch) result.catch(function () {});
      } catch (e) {}
    }
  }

  function back() {
    if (!$("remote-drawer").hidden) { $("remote-drawer").hidden = true; return; }
    if (!$("mini-guide").hidden) { $("mini-guide").hidden = true; return; }
    if (!$("countdown-overlay").hidden) { cancelCountdown(); return; }
    if (wrap.classList.contains("fullscreen")) { toggleFullscreen(wrap); return; }
    if (iptvWrap.classList.contains("fullscreen")) { toggleFullscreen(iptvWrap); return; }
    if (currentViewName() !== "episodes") { showView("episodes"); return; }
    if (wrap.classList.contains("active")) {
      var prevIdx = lastEpisodeFocusIndex;
      if (selected >= 0) {
        saveEpisodeProgress(selected, episodeVideo.currentTime || 0, episodeVideo.duration || 0, false);
      }
      frame.src = "about:blank";
      episodeVideo.pause();
      episodeVideo.removeAttribute("src");
      episodeVideo.load();
      wrap.classList.remove("active", "hls-active");
      selected = -1;
      $("now-title").textContent = "Select an episode";
      $("previous").disabled = true;
      $("next").disabled = true;
      $("open-provider").disabled = true;
      renderEpisodes($("search").value);
      updateResumeBar();
      var targetBtn = $("episodes").querySelector('[data-episode-index="' + prevIdx + '"]');
      if (targetBtn) targetBtn.focus();
      return;
    }
    if (window.webOS && window.webOS.platformBack) window.webOS.platformBack();
    else if (window.history.length > 1) window.history.back();
  }

  function favKey(ch) { return ch && ch.url ? core.stripQuery(ch.url) : ""; }
  function isFav(ch) { var k = favKey(ch); return !!(favorites[k] || favorites[ch.url]); }
  function toggleFav(ch) {
    var k = favKey(ch);
    if (!k) return;
    if (favorites[k] || favorites[ch.url]) { delete favorites[k]; delete favorites[ch.url]; }
    else favorites[k] = true;
    safeStore("ashika.iptv.favorites", favorites);
    renderChannels();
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
    btn.classList.toggle("selected", autoNext);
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

    channels.forEach(function (ch, index) {
      if (showFavorites && !isFav(ch)) return;
      if (group && ch.group !== group) return;
      if (search && ch.name.toLowerCase().indexOf(search) === -1) return;
      shown++;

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
      name.textContent = ch.name;
      var cat = document.createElement("span");
      cat.className = "channel-group";
      cat.textContent = ch.group || "Other";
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
    renderChannels();
    $("iptv-status").textContent = "Loaded " + channels.length + " channels.";
    safeStore("ashika.iptv.channels", channels);
    $("playlist-text").value = core.buildM3U(parsed);
    return true;
  }

  function playChannel(index) {
    if (index < 0 || index >= channels.length) return;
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

  function remoteFocusable() {
    var nodes = document.querySelectorAll('button:not([disabled]),input:not([disabled]),textarea:not([disabled]),select:not([disabled]),[tabindex]:not([tabindex="-1"])');
    return Array.prototype.slice.call(nodes).filter(function (el) {
      if (isHiddenAncestor(el)) return false;
      var style = window.getComputedStyle(el);
      var rect = el.getBoundingClientRect();
      return style.display !== "none" && style.visibility !== "hidden" && rect.width > 0 && rect.height > 0 && el.getAttribute("aria-hidden") !== "true";
    });
  }

  function moveRemoteFocus(direction) {
    var items = remoteFocusable();
    if (!items.length) return;
    var current = document.activeElement;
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
      candidates[0].el.focus();
      if (candidates[0].el.scrollIntoView) {
        try { candidates[0].el.scrollIntoView({ block: "nearest", inline: "nearest" }); } catch (e) {}
      }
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
      var activeEl = document.activeElement;
      if (activeEl && activeEl.click) activeEl.click();
      return;
    }
    if (a === "UP" || a === "DOWN" || a === "LEFT" || a === "RIGHT") {
      moveRemoteFocus(a.toLowerCase());
    }
  }

  bindMediaControls("episode", episodeVideo, wrap);
  bindMediaControls("iptv", video, iptvWrap);

  $("fullscreen").addEventListener("click", function () { toggleFullscreen(wrap); });
  $("iptv-fullscreen-top").addEventListener("click", function () { toggleFullscreen(iptvWrap); });
  $("aspect-btn").addEventListener("click", cycleAspect);
  $("guide-btn").addEventListener("click", function () { toggleMiniGuide(); });
  $("mini-guide-close").addEventListener("click", function () { toggleMiniGuide(false); });
  $("toggle-remote").addEventListener("click", function () { $("remote-drawer").hidden = !$("remote-drawer").hidden; });
  $("close-remote").addEventListener("click", function () { $("remote-drawer").hidden = true; });
  $("sync-remote").addEventListener("click", function () { syncFromGitHub(true); });
  $("countdown-cancel").addEventListener("click", cancelCountdown);
  $("speed-select").addEventListener("change", function () {
    episodeVideo.playbackRate = Number(this.value) || 1;
    setStatus("Playback speed: " + this.value + "x");
  });
  $("episode-track-btn").addEventListener("click", cycleSubtitleOrAudioTrack);
  $("sleep-select").addEventListener("change", function () { setSleepTimer(this.value); });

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
    $("playlist-text").value = "";
    refreshGroups();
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
        dispatchRemoteAction(digit !== null ? { action: action, digit: digit } : { action: action });
      });
    })(rBtns[i]);
  }

  // Settings tab wiring
  $("remote-profile-select").addEventListener("change", function () {
    remoteProfile = this.value;
    safeStore("ashika.remoteProfile", remoteProfile);
    var p = remote.PROFILES[remoteProfile] || remote.PROFILES.auto;
    $("remote-profile-desc").textContent = p.description;
    $("settings-status").textContent = "Remote profile saved: " + p.label;
  });
  $("save-remote-url").addEventListener("click", function () {
    var val = $("remote-url-input").value.trim();
    if (!/^https?:\/\//i.test(val)) {
      $("settings-status").textContent = "Enter a valid HTTP/HTTPS URL.";
      return;
    }
    safeStore("ashika.remoteEpisodesUrl", val);
    $("settings-status").textContent = "Custom sync URL saved.";
  });
  $("reset-remote-url").addEventListener("click", function () {
    safeStore("ashika.remoteEpisodesUrl", DEFAULT_REMOTE_EPISODES_URL);
    $("remote-url-input").value = DEFAULT_REMOTE_EPISODES_URL;
    $("settings-status").textContent = "Reset sync URL to default GitHub raw feed.";
  });
  $("export-backup").addEventListener("click", function () {
    var payload = {
      favorites: favorites,
      progress: progressMap,
      playlists: playlists,
      remoteProfile: remoteProfile,
      autoNext: autoNext,
      remoteEpisodesUrl: readStore("ashika.remoteEpisodesUrl", DEFAULT_REMOTE_EPISODES_URL)
    };
    $("backup-text").value = JSON.stringify(payload, null, 2);
    $("settings-status").textContent = "Backup JSON generated. Copy it somewhere safe.";
  });
  $("import-backup").addEventListener("click", function () {
    try {
      var parsed = JSON.parse($("backup-text").value);
      if (parsed.favorites) { favorites = parsed.favorites; safeStore("ashika.iptv.favorites", favorites); }
      if (parsed.progress) { progressMap = parsed.progress; safeStore("ashika.progress", progressMap); }
      if (Array.isArray(parsed.playlists)) { playlists = parsed.playlists; safeStore("ashika.playlists", playlists); refreshPlaylistSelector(); }
      if (parsed.remoteProfile && remote.PROFILES[parsed.remoteProfile]) {
        remoteProfile = parsed.remoteProfile;
        safeStore("ashika.remoteProfile", remoteProfile);
        $("remote-profile-select").value = remoteProfile;
      }
      renderEpisodes($("search").value);
      renderChannels();
      updateResumeBar();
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
    $("iptv-status").textContent = "Playing: " + (channels[selectedChannel] ? channels[selectedChannel].name : "channel");
  });
  video.addEventListener("waiting", function () {
    $("iptv-status").textContent = "Buffering…";
  });

  document.addEventListener("fullscreenchange", function () {
    if (!document.fullscreenElement) {
      wrap.classList.remove("fullscreen");
      iptvWrap.classList.remove("fullscreen");
    }
  });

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
    var xhr = new XMLHttpRequest();
    xhr.open("GET", "episodes.json", true);
    xhr.onreadystatechange = function () {
      if (xhr.readyState !== 4) return;
      if ((xhr.status >= 200 && xhr.status < 300) || (xhr.status === 0 && xhr.responseText)) {
        try {
          applyEpisodesData(JSON.parse(xhr.responseText), "bundled");
          var first = $("episodes").firstChild;
          if (first && first.focus) first.focus();
          syncFromGitHub(false);
          return;
        } catch (e) {}
      }
      if (Array.isArray(cached) && cached.length) applyEpisodesData(cached, "cached");
      else if (Array.isArray(window.ASHIKA_EPISODES) && window.ASHIKA_EPISODES.length) {
        applyEpisodesData(window.ASHIKA_EPISODES, "offline bundle");
      } else {
        setStatus("Could not load episode list.");
      }
      var firstBtn = $("episodes").firstChild;
      if (firstBtn && firstBtn.focus) firstBtn.focus();
      syncFromGitHub(false);
    };
    try { xhr.send(); } catch (e) {
      if (Array.isArray(cached) && cached.length) applyEpisodesData(cached, "cached");
      else if (Array.isArray(window.ASHIKA_EPISODES) && window.ASHIKA_EPISODES.length) {
        applyEpisodesData(window.ASHIKA_EPISODES, "offline bundle");
      }
      syncFromGitHub(false);
    }
  }

  // Initialize state from localStorage
  favorites = readStore("ashika.iptv.favorites", {});
  progressMap = readStore("ashika.progress", {});
  playlists = readStore("ashika.playlists", []);
  remoteProfile = readStore("ashika.remoteProfile", "auto");
  autoNext = readStore("ashika.autoNext", true);

  $("auto-next").textContent = "AUTO-NEXT: " + (autoNext ? "ON" : "OFF");
  $("auto-next").classList.toggle("selected", autoNext);
  $("auto-next").setAttribute("aria-pressed", autoNext ? "true" : "false");
  $("remote-profile-select").value = remoteProfile;
  $("remote-profile-desc").textContent = (remote.PROFILES[remoteProfile] || remote.PROFILES.auto).description;
  $("remote-url-input").value = readStore("ashika.remoteEpisodesUrl", DEFAULT_REMOTE_EPISODES_URL);

  applyAspectMode();
  loadInitialEpisodes();
})();
