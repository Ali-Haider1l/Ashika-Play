(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.AshikaRemote = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : (typeof window !== "undefined" ? window : this), function () {
  "use strict";

  var PROFILES = {
    auto: {
      id: "auto",
      label: "Auto-Detect (Universal)",
      description: "Works with LG webOS, Samsung Tizen, Android TV, Hisense, CEC & keyboards."
    },
    webos: {
      id: "webos",
      label: "LG webOS / Magic Remote",
      description: "Key 461 Back, 403-406 Color, 412/413/415/417 Media, 427/428 CH±."
    },
    tizen: {
      id: "tizen",
      label: "Samsung Tizen",
      description: "Key 10009 Return, 10252 Play/Pause, 403-406 Color, 427/428 CH±."
    },
    androidtv: {
      id: "androidtv",
      label: "Android TV / Google TV",
      description: "Key 4 Back, 85 Play/Pause, 89/90 RW/FF, D-pad & Number Keys."
    },
    keyboard: {
      id: "keyboard",
      label: "PC / Bluetooth Keyboard",
      description: "Arrows, Enter, Esc, Space, J/K/L, R/G/Y/B, M, +/-, 0-9, U."
    }
  };

  function resolveAction(event, profileId) {
    var key = event.keyCode || event.which || 0;
    var name = event.key || "";
    var target = event.target;
    var tag = target && target.tagName ? target.tagName.toUpperCase() : "";
    var isTextField = tag === "TEXTAREA" || (tag === "INPUT" && target.type !== "range");

    // Digit keys (0-9) including numpad when not typing in inputs
    if (!isTextField) {
      if (key >= 48 && key <= 57 && !event.ctrlKey && !event.metaKey && !event.altKey) {
        return { action: "DIGIT", digit: String(key - 48) };
      }
      if (key >= 96 && key <= 105 && !event.ctrlKey && !event.metaKey) {
        return { action: "DIGIT", digit: String(key - 96) };
      }
    }

    // Universal Back / Return across LG, Samsung, Android TV, Desktop
    if (
      key === 461 ||
      key === 10009 ||
      key === 27 ||
      name === "Escape" ||
      name === "GoBack" ||
      name === "BrowserBack" ||
      (profileId === "androidtv" && key === 4) ||
      ((key === 8 || name === "Backspace") && !isTextField)
    ) {
      return { action: "BACK" };
    }

    // Play / Pause / Stop / Rewind / Fast-Forward
    if (key === 415 || key === 19 || key === 179 || key === 10252 || key === 85 || name === "MediaPlayPause" || name === "MediaPlay" || name === "MediaPause") {
      return { action: "PLAY_PAUSE" };
    }
    if (key === 412 || key === 89 || name === "MediaRewind") {
      return { action: "REWIND" };
    }
    if (key === 417 || (key === 90 && name !== "z" && name !== "Z") || name === "MediaFastForward") {
      return { action: "FORWARD" };
    }
    if (key === 413 || (key === 86 && name !== "v" && name !== "V") || name === "MediaStop") {
      return { action: "STOP" };
    }

    // Channel Up / Down
    if (key === 427 || key === 33 || name === "ChannelUp" || name === "PageUp") {
      return { action: "CH_UP" };
    }
    if (key === 428 || key === 34 || name === "ChannelDown" || name === "PageDown") {
      return { action: "CH_DOWN" };
    }

    // Volume & Mute (TV remotes & keyboard)
    if (key === 449 || name === "AudioVolumeMute" || (!isTextField && (name === "m" || name === "M"))) {
      return { action: "MUTE" };
    }
    if (key === 447 || name === "AudioVolumeUp" || (!isTextField && (name === "+" || name === "="))) {
      return { action: "VOL_UP" };
    }
    if (key === 448 || name === "AudioVolumeDown" || (!isTextField && (name === "-" || name === "_"))) {
      return { action: "VOL_DOWN" };
    }

    // Color keys across LG/Samsung/Android + keyboard fallbacks
    if (key === 403 || key === 183 || (!isTextField && (name === "r" || name === "R"))) {
      return { action: "COLOR_RED" };
    }
    if (key === 404 || key === 184 || (!isTextField && (name === "g" || name === "G"))) {
      return { action: "COLOR_GREEN" };
    }
    if (key === 405 || key === 185 || (!isTextField && (name === "y" || name === "Y"))) {
      return { action: "COLOR_YELLOW" };
    }
    if (key === 406 || key === 186 || (!isTextField && (name === "b" || name === "B"))) {
      return { action: "COLOR_BLUE" };
    }

    // Info / Guide / Menu / Universal Remote drawer
    if (key === 457 || key === 458 || name === "Guide" || name === "Info" || (!isTextField && (name === "i" || name === "I"))) {
      return { action: "MINI_GUIDE" };
    }
    if (key === 10182 || key === 18 || name === "Menu" || (!isTextField && (name === "u" || name === "U"))) {
      return { action: "REMOTE_PANEL" };
    }

    // Channel Recall / Last Channel
    if (key === 459 || key === 460 || key === 10190 || (!isTextField && (name === "z" || name === "Z"))) {
      return { action: "LAST_CHANNEL" };
    }

    // Keyboard player shortcuts when not inside text inputs
    if (!isTextField) {
      if (name === " " || name === "k" || name === "K") return { action: "PLAY_PAUSE" };
      if (name === "j" || name === "J") return { action: "REWIND" };
      if (name === "l" || name === "L") return { action: "FORWARD" };
      if (name === "s" || name === "S") return { action: "STOP" };
      if (name === "f" || name === "F") return { action: "FULLSCREEN" };
      if (name === "a" || name === "A") return { action: "ASPECT" };
      if (name === "n" || name === "N") return { action: "SKIP_INTRO" };
      if (name === "d" || name === "D") return { action: "DIMMER" };
      if (name === "p" || name === "P") return { action: "PICTURE" };
      if (name === "e" || name === "E") return { action: "EPG" };
      if (name === "v" || name === "V") return { action: "PIP" };
      if (name === "t" || name === "T") return { action: "AD_BREAK" };
      if (name === "w" || name === "W") return { action: "DUAL_PIP" };
      if (name === "h" || name === "H") return { action: "STATS_HUD" };
      if (name === "q" || name === "Q") return { action: "SHARE_QR" };
      if (name === "x" || name === "X") return { action: "NORMALIZER" };
      if (name === "c" || name === "C") return { action: "CORNER_CLOCK" };
    }

    // D-pad navigation (never trap universal remote inside single-line search/text boxes)
    if (key === 37 || key === 38 || key === 39 || key === 40) {
      if (tag === "TEXTAREA") return null;
      if (tag === "INPUT") {
        var inputType = String(target.type || "text").toLowerCase();
        if (inputType === "range" && (key === 37 || key === 39)) return null;
        if (inputType !== "range" && inputType !== "button" && inputType !== "submit" && inputType !== "checkbox" && inputType !== "radio") {
          var val = String(target.value || "");
          var canReadSelection = typeof target.selectionStart === "number" && typeof target.selectionEnd === "number";
          if (key === 37 && canReadSelection && val.length > 0 && target.selectionStart > 0) return null;
          if (key === 39 && canReadSelection && val.length > 0 && target.selectionEnd < val.length) return null;
        }
      }
      if (tag === "SELECT" && (key === 38 || key === 40)) return null;
      return {
        action: key === 37 ? "LEFT" : key === 38 ? "UP" : key === 39 ? "RIGHT" : "DOWN"
      };
    }

    if (key === 13 && tag === "VIDEO") {
      return { action: "PLAY_PAUSE" };
    }

    return null;
  }

  return {
    PROFILES: PROFILES,
    resolveAction: resolveAction
  };
});
