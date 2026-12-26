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
  {
    id: 'in-app-update-notice',
    severity: 'Medium',
    file: 'webos-app/version.json + app.js',
    line: 'v1.5.0 upgrade',
    title: 'In-app update notice via version.json',
    problem:
      'Users on TV had no way to know when a newer IPK build was released on GitHub.',
    fix:
      'Added version.json manifest and semver comparison on startup and from Settings, showing a dismissible update banner with a release link.',
  },
  {
    id: 'season-language-switcher',
    severity: 'Medium',
    file: 'webos-app/index.html + app.js',
    line: 'v1.5.0 upgrade',
    title: 'Season & language pack switcher (Urdu, Bangla Dubbed, Custom)',
    problem:
      'The app only supported a single hardcoded episode feed with no switcher for dubbed editions or future seasons.',
    fix:
      'Added a Series Pack dropdown (Urdu S1, Bangla Dub, plus user-added custom JSON packs saved in localStorage).',
  },
  {
    id: 'artwork-and-xmltv-epg',
    severity: 'Medium',
    file: 'webos-app/ep-artwork.js + iptv-core.js',
    line: 'v1.5.0 upgrade',
    title: 'Offline SVG episode artwork & XMLTV EPG Now/Next guide',
    problem:
      'Text-only episode rows lacked visual artwork and IPTV channels had no program schedule.',
    fix:
      'Added an offline SVG poster generator (zero broken thumbnails) and an ES5-safe XMLTV parser powering inline Now/Next lines and a full EPG modal.',
  },
  {
    id: 'pin-parental-lock',
    severity: 'High',
    file: 'webos-app/index.html + app.js',
    line: 'v1.5.0 upgrade',
    title: '4-digit PIN parental lock with TV remote numpad unlock',
    problem:
      'Families had no way to lock Settings or sensitive IPTV groups on a shared living-room TV.',
    fix:
      'Added salted-hash 4-digit PIN protection for Settings and keyword-matched IPTV groups (Adult, 18+, Locked), unlockable with physical remote 0–9 keys.',
  },
  {
    id: 'lan-phone-remote-bridge',
    severity: 'High',
    file: 'scripts/phone-remote-bridge.mjs + app.js',
    line: 'v1.5.0 upgrade',
    title: 'Zero-dependency LAN Phone Remote Bridge (Wi-Fi controller)',
    problem:
      'Typing long URLs or navigating from across the room is tedious without a smartphone remote option.',
    fix:
      'Added a standalone Node.js SSE bridge serving a mobile web remote on local Wi-Fi, paired directly inside TV Settings with optional room code.',
  },
  {
    id: 'external-subtitles-customizer',
    severity: 'Medium',
    file: 'webos-app/iptv-core.js + app.js',
    line: 'v1.5.0 upgrade',
    title: 'External .SRT / .VTT subtitle loader & appearance customizer',
    problem:
      'Streams without embedded captions offered no way to attach external subtitles or adjust readability.',
    fix:
      'Added an ES5-safe SRT/VTT cue parser with customizable size (Small/Medium/Large), color (White/Yellow/Cyan), and background opacity (0%/45%/80%).',
  },
  {
    id: 'skip-intro-dimmer-picture',
    severity: 'Medium',
    file: 'webos-app/app.js + style.css',
    line: 'v1.5.0 upgrade',
    title: 'Skip Intro button, Night Dimmer / Audio Mode & Picture Presets',
    problem:
      'Viewers had to scrub past long intros manually and had no late-night dimming or picture tint controls.',
    fix:
      'Added configurable Skip Intro (+85s default), 0/25/50/75/95% Night Dimmer overlay, and CSS Picture Presets (Normal, Cinema Warm, Vivid, Low-Blue).',
  },
  {
    id: 'history-stats-quickbar',
    severity: 'Medium',
    file: 'webos-app/app.js + index.html',
    line: 'v1.5.0 upgrade',
    title: 'Watch history, viewing stats & Quick Favourites Bar (1–9)',
    problem:
      'There was no consolidated recent-play log or quick-launch strip for favorite live channels.',
    fix:
      'Added a 40-entry watch history log with tracked minutes and a top Quick Bar pinning up to 9 favourite channels for one-click access.',
  },
  {
    id: 'tv-diagnostics-overscan',
    severity: 'Medium',
    file: 'webos-app/app.js + style.css',
    line: 'v1.5.0 upgrade',
    title: 'TV Diagnostics panel & 5% overscan safe-area calibration guide',
    problem:
      'Troubleshooting codec support, storage usage, CDN latency, or TV edge clipping required developer tools.',
    fix:
      'Added an in-app Diagnostics card with live CDN latency ping test and a toggleable 5% overscan calibration frame.',
  },
  {
    id: 'webos-legacy-css-grid-fix',
    severity: 'Critical',
    file: 'webos-app/style.css + index.html + app.js',
    line: 'v1.5.1 hotfix',
    title: 'Fixed blank TV screen on older LG webOS TVs & added + ADD PLAYLIST button',
    problem:
      'Older LG webOS TV browsers (< Chromium 57) drop display: grid, leaving .view.active stuck at display: none so no episodes appear. inset: 0 and 2-arg classList.toggle also fail on older firmware, and header/tab spacing clipped on 1280x720 TV screens.',
    fix:
      'Replaced all CSS Grid and inset: rules with -webkit-flex Flexbox and explicit top/right/bottom/left offsets, added instant synchronous window.ASHIKA_EPISODES rendering, replaced 2-arg classList.toggle, compacted header/tab sizing, and added + ADD PLAYLIST buttons and modal across all views.',
  },
  {
    id: 'lg-32lm636bptb-webos5-tuning',
    severity: 'High',
    file: 'webos-app/appinfo.json + style.css + ep-artwork.js',
    line: 'v1.5.2 TV profile',
    title: 'Tuned for LG 32LM636BPTB (webOS 5, SDK 4.10.0, ARMv7 M3R_DVB_EU)',
    problem:
      'Running a 1920x1080 webOS canvas on a 1366x768 HD panel wastes ARMv7 RAM/GPU memory, main flex: 1 1 auto with absolute views can collapse main to 0px on Chromium 53/68, and inline SVG data URIs without explicit width/height can fail to paint.',
    fix:
      'Set native resolution to 1280x720 with tuned sidebars (340px/320px), switched main/views to normal-flow column flex propagation, and added explicit width="160" height="90" on SVG episode thumbnails. Verified H.264/AAC 720p HLS streams match hardware decode 1:1.',
  },
  {
    id: 'back-button-and-search-focus-fix',
    severity: 'Critical',
    file: 'webos-app/app.js + remote-control.js',
    line: 'v1.5.3 hotfix',
    title: 'Fixed Back button stuck/blank screen & Universal Remote search-box focus trap',
    problem:
      'Pressing Back on LG webOS 5 could trigger window.history.back() after iframe resets or leave webkitFullscreenElement active, causing a blank stuck screen. On the Universal Remote, D-pad arrows returned null inside <input type="search">, trapping focus inside the search box.',
    fix:
      'Removed window.history.back(), added history-safe iframe replacement and full webkit fullscreen exit/events, made Back blur search boxes cleanly before returning to lists, allowed D-pad Up/Down and boundary Left/Right keys to escape single-line inputs, and tracked lastContentFocus for the on-screen Remote Drawer.',
  },
  {
    id: 'mini-screen-video-and-fs-exit',
    severity: 'Critical',
    file: 'webos-app/index.html + style.css + app.js',
    line: 'v1.5.4 hotfix',
    title: 'Fixed blank mini-screen video & fullscreen exit trap on LG webOS 5',
    problem:
      'On Chromium 68 / LG webOS 5 hardware video hole-punching, placing <video> as a flex child with opaque backgrounds collapsed or hid the mini video box, while native requestFullscreen()/controls trapped playback in fullscreen without a visible exit button.',
    fix:
      'Isolated video/iframe inside dedicated .video-stage and .iptv-stage containers with absolute 100% sizing and transparent active backgrounds, switched to reliable CSS viewport fullscreen, removed duplicate native <video controls>, added visible ✕ EXIT FULLSCREEN buttons with dynamic labels, click/double-click toggles, and forced video-plane repaints.',
  },
  {
    id: 'playlist-url-import-fix',
    severity: 'High',
    file: 'webos-app/iptv-core.js + app.js + server.ts + PlaylistEditor.tsx',
    line: 'v1.5.5 hotfix',
    title: 'Fixed adding new playlists by URL (share links, bare URLs, direct .m3u8, CORS & redirects)',
    problem:
      'GitHub blob, Pastebin, Dropbox, Google Drive, and protocol-less links failed to fetch raw M3U data; single-quoted attributes, bare URL lists, and direct .m3u8 live stream links were rejected by parseM3U(); Studio overwrote previous custom channels and capped playlists at 2 MB with a custom User-Agent blocked by some hosts.',
    fix:
      'Added normalizePlaylistUrl() and isHlsMediaPlaylist() on TV and server, upgraded parseM3U() for single/unquoted attributes and bare URLs, added direct .m3u8 and episodes.json auto-detection, raised server fetch limit to 10 MB with safe redirect handling and VLC-compatible User-Agent, merged Studio imports without wiping existing channels, and added Enter-key submit + TV storage quota warning.',
  },
  {
    id: 'major-v160-upgrades',
    severity: 'Medium',
    file: 'webos-app/index.html + style.css + app.js + iptv-core.js + remote-control.js',
    line: 'v1.6.0 major upgrade',
    title: 'v1.6.0: Paged big playlists, zap banner, HLS quality/low-buffer, auto-refresh, dead-link scan, continue shelf, profiles, PiP dock & perf mode',
    problem:
      'Large M3U lists slowed down DOM rendering on ARMv7 LG 32LM636BPTB, switching tabs stopped live video playback, single-tier playback lacked manual quality/low-buffer control, shared households had no separate profiles or Continue Watching shelf, and stale playlists or dead links cluttered the channel list.',
    fix:
      'Shipped 60-row playlist pagination, TV Zap Banner & Last Channel Recall (LAST/Z/459/460/10190), master .m3u8 HLS quality picker with Low-Buffer auto-select, 24h playlist auto-refresh and concurrent 4-slot dead-link scanner with Hide Dead toggle, Home/Kids/Guest profiles (auto-restricting sensitive groups in Kids mode) with Continue Watching shelf, CSS .view.pip-host/.pip-docked Corner Mini-Player with zero DOM re-parenting, and body.perf-mode for lightweight ARMv7 rendering.',
  },
  {
    id: 'youtube-playlist-support',
    severity: 'Medium',
    file: 'server.ts + PlaylistEditor.tsx + webos-app/iptv-core.js + app.js + index.html + style.css',
    line: 'v1.6.1 feature',
    title: 'v1.6.1: YouTube playlist & video import and embedded playback',
    problem:
      'YouTube playlists cannot be fetched directly by the TV due to CORS and cannot play inside native <video> HLS elements.',
    fix:
      'Added server-side YouTube playlist extractor (/api/fetch-youtube and auto-routing inside /api/fetch-m3u) using ytInitialData with RSS XML and oEmbed fallbacks (no API key required), smart YouTube deduplication in Studio, dedicated #iptv-yt-frame iframe stage on the TV with safe Back cleanup, instant videoseries embed when pasting directly on TV, and an OPEN YOUTUBE fallback button.',
  },
  {
    id: 's2-yt-pack-and-subs',
    severity: 'Medium',
    file: 'webos-app/episodes-s2-yt-data.js + app.js + index.html + server.ts',
    line: 'v1.6.2 feature',
    title: 'v1.6.2: Bundled Salahuddin Season 2 YouTube pack (100 eps), lockupViewModel fix & Bangla subtitle file picker',
    problem:
      'Modern YouTube playlists use lockupViewModel (missed by the legacy playlistVideoRenderer parser), and onubadmedia.com is behind an Altcha anti-bot verification page so subtitles cannot be scraped automatically.',
    fix:
      'Added lockupViewModel support in server.ts, bundled 100 sorted Season 2 HUM TV episodes in episodes-s2-yt-data.js as a built-in Series Pack with cc_load_policy=1, and added a local .srt/.vtt file picker plus OPEN BANGLA SUBS link in Settings → Subtitles.',
  },
  {
    id: 'github-bangla-subtitles',
    severity: 'Medium',
    file: 'webos-app/episodes-s2-yt-data.js + app.js + index.html + style.css',
    line: 'v1.6.3 feature',
    title: 'v1.6.3: Auto-linked 28 GitHub Bangla Season 2 SRT subtitles with YouTube postMessage sync & offset controls',
    problem:
      'Season 2 episodes lacked attached Bangla subtitle URLs, and full Turkish Season 2 SRT files (~2.5h) differ in timing from split HUM TV YouTube uploads (~37m).',
    fix:
      'Auto-linked all 28 verified raw.githubusercontent.com Bangla SRT files (s02e01-bn.srt–s02e30-bn.srt, excluding missing e17/e23) to episodes-s2-yt-data.js, added in-memory caching, enablejsapi=1 postMessage timing sync with manual ▶ SYNC clock fallback, -30s/-2s/+2s/+30s offset controls, and Bengali font fallbacks.',
  },
  {
    id: 'yt-controls-and-first-line-sync',
    severity: 'High',
    file: 'src/components/TvPreview.tsx + webos-app/app.js + index.html',
    line: 'v1.6.4 fix',
    title: 'v1.6.4: YouTube player bar controls & one-click Bangla subtitle intro-skip sync',
    problem:
      'Player bar buttons (Play/Pause, Seek, ±10s, Speed, Volume, Mute) only targeted the hidden <video> tag during YouTube playback, and GitHub Bangla SRT files begin with a ~2:18 onubadmedia.com credit banner so subtitles appeared late relative to HUM TV uploads.',
    fix:
      'Wired player bar and remote actions to YouTube IFrame API postMessage commands with initialDelivery/onReady/onLoad handshakes, added a one-click SYNC 1ST LINE button that skips credit banners, added -5m/+5m offset nudges, mm:ss offset formatting, and saved per-episode offsets in localStorage.',
  },
  {
    id: 'webos5-yt-hls-playback-fix',
    severity: 'Critical',
    file: 'webos-app/app.js + style.css + index.html',
    line: 'v1.6.5 fix',
    title: 'v1.6.5: Fixed YouTube/HLS playback conflict, hidden YouTube controls, Error 153 & native YouTube TV launch',
    problem:
      'Switching episodes cleared <video> src and fired error events that caused attemptReconnect() to load YouTube URLs inside <video> and trigger GitHub Season 1 sync. style.css hid #episode-controls and #iptv-controls during YouTube playback, and strict referrerpolicy caused YouTube Error 153 inside file:// IPKs.',
    fix:
      'Guarded attemptReconnect() and error handlers against empty src and YouTube URLs, removed strict referrerpolicy on iframes, added .yt-active control-bar visibility rules, prevented low-buffer reload on single-variant HLS streams, handled YouTube onError events, and wired OPEN IN YOUTUBE TV ↗ to launch LG native youtube.leanback.v4 with browser fallback.',
  },
  {
    id: 'lg-channels-startup-mode',
    severity: 'Medium',
    file: 'webos-app/app.js + index.html + CodeAndBuild.tsx',
    line: 'v1.7.0 feature',
    title: 'v1.7.0: LG Channels Live Boot mode, launchParams/webOSRelaunch & boot auto-launch script generator',
    problem:
      'The app always opened on the Episode list instead of resuming live TV automatically, and users had no ready-made way to pass startup channel parameters from a rooted TV boot script.',
    fix:
      'Added Settings → LG Channels / Live Boot (Off, Last Live Channel, Startup Channel #, Resume Last Episode, Start Fullscreen, Test Live Start), persisted last watched channel in localStorage, parsed PalmSystem.launchParams and webOSRelaunch events, and added a downloadable 99-ashika-autolaunch.sh Homebrew Channel script generator in Studio → Build & Code.',
  },
  {
    id: 'lg-channels-full-ui',
    severity: 'Medium',
    file: 'webos-app/index.html + style.css + ep-artwork.js + app.js + TvPreview.tsx',
    line: 'v1.8.0 redesign',
    title: 'v1.8.0: Full LG Channels UI redesign across TV app & Studio preview',
    problem:
      'The previous gold/slate two-bar layout with an always-open M3U import box crowded the 1280x720 TV viewport and looked like a utility dashboard instead of LG Channels.',
    fix:
      'Redesigned both the webOS TV app and Studio preview with LG Channels obsidian (#090a0d) + heritage crimson (#d81f56), a single-row 54px top bar with real-time clock, Live TV as the default view, flush numbered Channel Guide rows (001, 002…), collapsible M3U drawer so live video stays full-height, and matching crimson SVG episode posters.',
  },
  {
    id: 'bdix-iptv-autostart',
    severity: 'Medium',
    file: 'webos-app/bdix-channels-data.js + app.js + index.html + server/ipkBuilder.ts',
    line: 'v1.8.1 playlist & boot default',
    title: 'v1.8.1: Bundled BDIX-IPTV (1,473 HLS channels) & default Live TV fullscreen auto-play',
    problem:
      'Live TV defaulted to the 30 Salahuddin episodes instead of a real live TV channel guide, and fresh installs defaulted startupMode to "off" instead of auto-playing live TV immediately.',
    fix:
      'Filtered the BDIX-IPTV playlist to 1,473 unique native-compatible HLS (.m3u8) channels (dropping raw .ts streams), bundled them synchronously in bdix-channels-data.js (offline-safe on file://, zero localStorage quota pressure), set bdix-iptv as the default Live TV guide, and defaulted startupMode to "last-channel" with fullscreen auto-play enabled on launch.',
  },
  {
    id: 'lg-channels-plus-v190',
    severity: 'Medium',
    file: 'webos-app/bdix-epg-data.js + app.js + style.css + index.html + TvPreview.tsx',
    line: 'v1.9.0 upgrade',
    title: 'v1.9.0: Smart backup failover, 71KB compact 24h EPG (355 ch), category ribbon, Recent tab & auto-skip',
    problem:
      'Stock LG Channels and generic IPTV apps lack automatic mirror failover, the raw BDIX XMLTV EPG is 26.4 MB (too heavy for ARMv7 TV browsers), and flipping between 15 categories via dropdown is slow on a TV remote.',
    fix:
      'Filtered the 26.4 MB XMLTV feed down to a 71 KB instant 24h bundle (bdix-epg-data.js, 355 matched channels) with live Now/Next and progress bars; added normalized backup mirror grouping across 279 channels (832 streams) with automatic failover, manual Source 1/N switcher, and optional Auto-Skip dead channels; added scrollable Category Ribbon, Recent Live Channels tab, channel logos, and upgraded Zap Banner.',
  },
  {
    id: 'lg-channels-v200',
    severity: 'Medium',
    file: 'webos-app/index.html + style.css + app.js + TvPreview.tsx',
    line: 'v2.0.0 upgrade',
    title: 'v2.0.0: Quick Surf dock, searchable 24h EPG + reminders, freeze watchdog, Set Home & Favs M3U export',
    problem:
      'Switching channels while watching fullscreen required leaving the video, the 355-channel EPG modal was not searchable or actionable, live HLS streams could silently stall on one frame without throwing an error, and users could not pin their active channel as the startup home channel or export starred favourites.',
    fix:
      'Added slide-up Quick Surf dock (Favorites, Recent, nearby channels with 6s auto-hide), searchable 24h EPG guide with direct Watch buttons and persistent upcoming-show Remind toast notifications, a 15s live freeze watchdog with one-click Live reload, Set Home channel pinning, and Export Favs M3U backup.',
  },
  {
    id: 'iptv-org-epg-exact-merge',
    severity: 'Medium',
    file: 'webos-app/bdix-epg-data.js',
    line: 'v2.0.0 EPG refresh',
    title: 'Expanded exact-match 24h EPG from 355 → 431 channels (764/1,473 stream rows) via iptv-org/epg',
    problem:
      '805 live TV channels lacked EPG schedules and 12 entries from the earlier bundle had expired; naive fuzzy matching risks attaching wrong regional/language schedules.',
    fix:
      'Queried iptv-org/epg GUIDES.md (broadcastatlas, kanya-us) plus epgshare01 regional/sports XMLTV feeds using exact xmltv_id, base id, and strict country+name matching (with manual audit rejecting false positives like 4K Travel, NTV Malayalam, Sport5, Hollywood, and Muzyka Kino). Merged 81 new exact channels and refreshed 8 stale entries (152.2 KB compact bundle). Local BD/PK channels not present in iptv-org/epg were intentionally left unmatched rather than guessed.',
  },
];

export const TRACKED_FILES = [
  { key: 'appinfo.json', label: 'webos-app/appinfo.json', original: 'appinfo.json', fixed: 'webos-app/appinfo.json' },
  { key: 'index.html', label: 'webos-app/index.html', original: 'index.html', fixed: 'webos-app/index.html' },
  { key: 'style.css', label: 'webos-app/style.css', original: 'style.css', fixed: 'webos-app/style.css' },
  { key: 'iptv-core.js', label: 'webos-app/iptv-core.js', original: 'iptv-core.js', fixed: 'webos-app/iptv-core.js' },
  { key: 'ep-artwork.js', label: 'webos-app/ep-artwork.js', original: 'ep-artwork.js', fixed: 'webos-app/ep-artwork.js' },
  { key: 'remote-control.js', label: 'webos-app/remote-control.js', original: 'remote-control.js', fixed: 'webos-app/remote-control.js' },
  { key: 'version.json', label: 'webos-app/version.json', original: 'version.json', fixed: 'webos-app/version.json' },
  { key: 'app.js', label: 'webos-app/app.js', original: 'app.js', fixed: 'webos-app/app.js' },
  { key: 'phone-remote-bridge.mjs', label: 'scripts/phone-remote-bridge.mjs', original: 'phone-remote-bridge.mjs', fixed: 'scripts/phone-remote-bridge.mjs' },
  { key: 'validate-webos.mjs', label: 'scripts/validate-webos.mjs', original: 'validate-webos.mjs', fixed: 'scripts/validate-webos.mjs' },
  { key: 'test-iptv.mjs', label: 'scripts/test-iptv.mjs', original: 'test-iptv.mjs', fixed: 'scripts/test-iptv.mjs' },
  { key: 'refresh-hls.mjs', label: 'scripts/refresh-hls.mjs', original: 'refresh-hls.mjs', fixed: 'scripts/refresh-hls.mjs' },
  { key: 'build-salahuddin-webos.yml', label: '.github/workflows/build-salahuddin-webos.yml', original: 'build-salahuddin-webos.yml', fixed: '.github/workflows/build-salahuddin-webos.yml' },
];
