export interface AuditIssue {
  id: string;
  severity: 'Critical' | 'High' | 'Medium';
  file: string;
  line: string;
  title: string;
  problem: string;
  fix: string;
}

export const AUDIT_ISSUES: AuditIssue[] = [
  {
    id: 'duplicate-fullscreen-id',
    severity: 'Critical',
    file: 'webos-app/index.html + app.js',
    line: 'index.html · app.js:128, 147',
    title: 'Duplicate iptv-fullscreen ID breaks IPTV fullscreen toggle',
    problem:
      'Two buttons share id="iptv-fullscreen". Both bindMediaControls() and a standalone listener attach click handlers to the first button, so clicking it opens and immediately closes fullscreen in the same click, while the second button inside the control bar has no handler.',
    fix:
      'Renamed the header button to id="iptv-fullscreen-top" with its own single listener and kept id="iptv-fullscreen" uniquely bound inside bindMediaControls().',
  },
  {
    id: 'literal-escaped-m3u',
    severity: 'Critical',
    file: 'webos-app/app.js',
    line: 'app.js:212',
    title: 'Built-in M3U textarea uses literal \\n instead of real newlines',
    problem:
      'Double-escaped "\\\\n" wrote the entire 30-episode M3U playlist onto one line with literal backslash-n characters. Clicking Import M3U or copying the playlist failed to parse.',
    fix:
      'Added core.buildM3U() in iptv-core.js using real "\\n" newlines and attribute escaping, and replaced the inline string concatenation in app.js.',
  },
  {
    id: 'file-protocol-fetch',
    severity: 'Critical',
    file: 'webos-app/app.js',
    line: 'app.js:203',
    title: 'fetch("episodes.json") fails inside file:// IPK packages on older webOS TVs',
    problem:
      'Packaged webOS apps run from file://. Older LG webOS TV engines (Chromium 38–68) reject fetch() on local file URLs, leaving the app with 0 episodes and an empty playlist.',
    fix:
      'Switched local loading to XMLHttpRequest (handling status 0 for file://) and added a synchronous episodes-data.js fallback bundle inside the IPK.',
  },
  {
    id: 'es2017-webos-crash',
    severity: 'High',
    file: 'webos-app/app.js',
    line: 'app.js:113, 120, 164',
    title: 'padStart, Element.closest, and Element.matches break older webOS browsers',
    problem:
      'String.prototype.padStart throws a TypeError on webOS 3.x/4.x during bindMediaControls(), aborting startup before remote navigation and click handlers finish binding.',
    fix:
      'Replaced with ES5-safe pad2(), manual ancestor hidden check, and explicit seek drag tracking flags, plus H:MM:SS formatting for full TV episodes.',
  },
  {
    id: 'svg-icon-ci-and-largeicon',
    severity: 'High',
    file: 'webos-app/appinfo.json + workflow',
    line: 'build-salahuddin-webos.yml',
    title: 'Missing largeIcon.png (130x130) and fragile SVG conversion in CI',
    problem:
      'appinfo.json lacked largeIcon, iconColor, bgColor, and disableBackHistoryAPI (causing Back to close the app abruptly). Ubuntu ImageMagick without librsvg2-bin fails to rasterize icon.svg.',
    fix:
      'Pre-generated crisp 80x80 icon.png and 130x130 largeIcon.png directly in webos-app/, added launcher metadata and disableBackHistoryAPI: true, and updated CI to install librsvg2-bin and read version dynamically.',
  },
  {
    id: 'stale-token-duplicates',
    severity: 'High',
    file: 'webos-app/app.js',
    line: 'app.js:209–215',
    title: 'Rotated HLS tokens create permanent duplicate channels in localStorage',
    problem:
      'Channels were deduplicated by full URL including ?token=. Every 4 hours when tokens rotate, old expired episodes remained in the saved list forever alongside the new ones.',
    fix:
      'Deduplicated built-in channels by id and base URL (stripQuery) and keyed favourites by token-free URL so stars survive every token refresh.',
  },
  {
    id: 'remote-navigation-bugs',
    severity: 'Medium',
    file: 'webos-app/app.js + index.html',
    line: 'app.js:183–195',
    title: 'TV remote D-pad, favourites, seek bar, and external browser launch gaps',
    problem:
      'Favourite stars were non-focusable <span> elements; Left/Right left the seek slider; Up/Down left group <select>; CH+/CH- always targeted IPTV instead of active tab; window.open fails on webOS TV.',
    fix:
      'Converted favourites into real <button> controls, preserved range/select arrow behavior, added scrollIntoView on focus, routed provider links through luna://com.webos.applicationManager/launch, and made CH+/CH- tab-aware with auto-next.',
  },
  {
    id: 'm3u-parser-quoted-commas',
    severity: 'Medium',
    file: 'webos-app/iptv-core.js',
    line: 'iptv-core.js:8–15',
    title: 'M3U parser cuts titles on commas inside quotes and ignores #EXTGRP',
    problem:
      'Using line.indexOf(",") splits #EXTINF titles when tvg-name or group-title contains a comma, and #EXTGRP lines were silently skipped.',
    fix:
      'Implemented quote-aware findExtInfComma() and #EXTGRP fallback parsing, plus buildM3U() and stripQuery() helpers verified in the upgraded test suite.',
  },
  {
    id: 'placeholder-overlap-and-copy',
    severity: 'Medium',
    file: 'webos-app/style.css + index.html',
    line: 'style.css · index.html',
    title: 'IPTV placeholder overlays media controls and notice text is outdated',
    problem:
      '#iptv-placeholder used position: absolute; inset: 0 inside the flex column wrapping both <video> and #iptv-controls, obscuring the bottom control bar before playback started.',
    fix:
      'Wrapped <video> and #iptv-placeholder inside a dedicated .iptv-stage container, updated player copy to reflect direct HLS playback, and added an auto-next toggle and Reset Built-in button.',
  },
  {
    id: 'github-auto-sync',
    severity: 'High',
    file: 'webos-app/app.js + index.html',
    line: 'v1.3.0 upgrade',
    title: 'Auto-fetch fresh episode links from GitHub on TV startup',
    problem:
      'Baked-in tokenized stream URLs expire after several hours, requiring users to rebuild and reinstall the IPK.',
    fix:
      'Added syncFromGitHub() with automatic launch refresh, a Sync Playlist button, Green remote key (404), and localStorage/bundle offline fallback.',
  },
  {
    id: 'resume-watching-and-watched',
    severity: 'Medium',
    file: 'webos-app/app.js + style.css',
    line: 'v1.3.0 upgrade',
    title: 'Resume watching & watched episode indicators',
    problem:
      'Closing an episode lost the playback position with no indication of which episodes had already been completed.',
    fix:
      'Saved per-episode progress and completion (≥90%) in localStorage, added a Continue Watching banner on launch, inline progress bars, and ✓ watched indicators.',
  },
  {
    id: 'full-remote-media-color-keys',
    severity: 'Medium',
    file: 'webos-app/app.js + index.html',
    line: 'v1.3.0 upgrade',
    title: 'Full LG remote media & color shortcut keys',
    problem:
      'Dedicated LG TV remote buttons (Rewind, Fast-Forward, Stop, and Red/Green/Yellow/Blue) were unhandled.',
    fix:
      'Bound Rewind (412), Fast-Forward (417), Stop (413), Red (403 Favourite), Green (404 Sync), Yellow (405 Auto-Next), and Blue (406 Switch Tab) with a subtle bottom legend bar.',
  },
  {
    id: 'resilient-refresh-workflow',
    severity: 'Medium',
    file: 'scripts/refresh-hls.mjs',
    line: 'v1.3.0 upgrade',
    title: 'Resilient HLS token refresh workflow',
    problem:
      'A temporary timeout on even one of the 30 episodes aborted the entire refresh job, leaving all other episodes stale.',
    fix:
      'Updated refresh-hls.mjs to keep cached URLs for failed episodes, log warnings, regenerate episodes-data.js, and only abort if all 30 episodes fail.',
  },
  {
    id: 'tv-overscan-and-splash',
    severity: 'Medium',
    file: 'webos-app/splashBackground.png + style.css',
    line: 'v1.3.0 upgrade',
    title: '10-foot TV overscan layout & 1920x1080 splash screen',
    problem:
      'Tight viewport margins and small text made couch reading difficult, and appinfo.json lacked a splashBackground launch image.',
    fix:
      'Added a 1920x1080 obsidian-and-gold splashBackground.png, 4.5% overscan-safe margins, larger 16–20px typography, and 44px+ focus targets.',
  },
  {
    id: 'repo-cleanup-and-tv-tip',
    severity: 'Medium',
    file: 'repo root + webos-app/index.html',
    line: 'v1.3.0 upgrade',
    title: 'Duplicate playlist cleanup & easy TV import guidance',
    problem:
      'playlist-direct-temporary.m3u duplicated playlist.m3u with older expired tokens, and BANGla-DUBBING-BATCH.md had inconsistent filename casing.',
    fix:
      'Removed playlist-direct-temporary.m3u, renamed BANGLA-DUBBING-BATCH.md, and added an Easy TV Tip explaining GitHub Raw hosting for custom IPTV lists.',
  },
  {
    id: 'universal-remote-system',
    severity: 'High',
    file: 'webos-app/remote-control.js + index.html',
    line: 'v1.4.0 upgrade',
    title: 'Universal Remote Control System (multi-brand + on-screen remote)',
    problem:
      'Hardcoded LG-only keycodes do not translate cleanly across Samsung Tizen, Android TV, Hisense/CEC, or Bluetooth keyboards, and pointer/touch users lacked an on-screen remote.',
    fix:
      'Created AshikaRemote with Auto-Detect, LG webOS, Samsung Tizen, Android TV, and Keyboard profiles plus a slide-over on-screen remote drawer (D-pad, OK, Back, Media, Vol/Mute, CH±, R/G/Y/B, Numpad).',
  },
  {
    id: 'digit-jump-and-miniguide',
    severity: 'Medium',
    file: 'webos-app/app.js + index.html',
    line: 'v1.4.0 upgrade',
    title: 'Number-key jumping (0–9) & fullscreen Quick Episode Guide',
    problem:
      'Scrolling through 30 episodes one by one with arrow keys was slow, and switching episodes required leaving fullscreen.',
    fix:
      'Added a floating Jump OSD for typing episode/channel numbers directly (e.g. 14) and a translucent Mini-Guide overlay accessible via the GUIDE button or key I.',
  },
  {
    id: 'auto-reconnect-and-sync',
    severity: 'High',
    file: 'webos-app/app.js',
    line: 'v1.4.0 upgrade',
    title: 'Auto-reconnect on dropped streams & expired-token auto-sync',
    problem:
      'Temporary network blips or rotated HLS tokens left playback stopped until the user restarted manually.',
    fix:
      'Added 3x retry backoff reconnection while keeping playback timestamp, followed by an automatic background GitHub token sync if an episode still errors.',
  },
  {
    id: 'countdown-sleep-speed-aspect',
    severity: 'Medium',
    file: 'webos-app/app.js + index.html',
    line: 'v1.4.0 upgrade',
    title: '10s Up Next countdown, Sleep Timer, Speed, Aspect Ratio & Tracks',
    problem:
      'Episodes jumped abruptly at the end and offered no sleep timer, screen fit mode, speed adjustment, or track selector.',
    fix:
      'Added a cancellable 10s Up Next overlay, 15/30/60/90m sleep timer with header countdown, 0.75x–2.0x playback speed, Fit/Fill/Zoom toggle, and embedded subtitle/audio track cycling.',
  },
  {
    id: 'multi-playlist-and-settings',
    severity: 'Medium',
    file: 'webos-app/index.html + app.js',
    line: 'v1.4.0 upgrade',
    title: 'Multiple named IPTV playlists & Settings/Backup panel',
    problem:
      'Importing a new M3U overwrote the active list, and users could not customize the GitHub sync URL or back up favourites/history.',
    fix:
      'Added named playlist save/switch/delete controls plus a dedicated Settings tab with custom sync URL, remote profile selector, JSON backup/restore, and watched history reset.',
  },
];

export const TRACKED_FILES = [
  { key: 'appinfo.json', label: 'webos-app/appinfo.json', original: 'appinfo.json', fixed: 'webos-app/appinfo.json' },
  { key: 'index.html', label: 'webos-app/index.html', original: 'index.html', fixed: 'webos-app/index.html' },
  { key: 'style.css', label: 'webos-app/style.css', original: 'style.css', fixed: 'webos-app/style.css' },
  { key: 'iptv-core.js', label: 'webos-app/iptv-core.js', original: 'iptv-core.js', fixed: 'webos-app/iptv-core.js' },
  { key: 'remote-control.js', label: 'webos-app/remote-control.js', original: 'remote-control.js', fixed: 'webos-app/remote-control.js' },
  { key: 'app.js', label: 'webos-app/app.js', original: 'app.js', fixed: 'webos-app/app.js' },
  { key: 'validate-webos.mjs', label: 'scripts/validate-webos.mjs', original: 'validate-webos.mjs', fixed: 'scripts/validate-webos.mjs' },
  { key: 'test-iptv.mjs', label: 'scripts/test-iptv.mjs', original: 'test-iptv.mjs', fixed: 'scripts/test-iptv.mjs' },
  { key: 'refresh-hls.mjs', label: 'scripts/refresh-hls.mjs', original: 'refresh-hls.mjs', fixed: 'scripts/refresh-hls.mjs' },
  { key: 'build-salahuddin-webos.yml', label: '.github/workflows/build-salahuddin-webos.yml', original: 'build-salahuddin-webos.yml', fixed: '.github/workflows/build-salahuddin-webos.yml' },
];
