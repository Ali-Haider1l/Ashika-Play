import { useEffect, useMemo, useRef, useState } from 'react';
import Hls from 'hls.js';
import {
  Activity,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  Gamepad2,
  ListVideo,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Search,
  Star,
  X,
} from 'lucide-react';
import type { ChannelItem, EpisodeRecord, StreamHealthEntry } from '../types';
import { formatTime, isIncompatibleStream, stripQuery } from '../utils/m3u';
import { UniversalRemote, type RemoteActionType } from './UniversalRemote';

interface TvPreviewProps {
  episodes: EpisodeRecord[];
  channels: ChannelItem[];
  favorites: Record<string, boolean>;
  onToggleFavorite: (url: string) => void;
  healthMap: Record<number, StreamHealthEntry>;
  checkingStreams: boolean;
  refreshingStreams: boolean;
  onCheckStreams: () => void;
  onRefreshStreams: () => void;
  onDownloadM3u: () => void;
  onOpenPlaylist?: () => void;
  lastRefreshedAt: string | null;
}

const ASPECT_MODES = ['object-contain', 'object-fill', 'object-cover'] as const;
const ASPECT_LABELS = ['Fit', 'Fill', 'Zoom'] as const;
const DIMMER_LEVELS = [0, 0.25, 0.5, 0.75, 0.95] as const;
const PICTURE_MODES = ['none', 'contrast(1.06) saturate(0.95) sepia(0.14)', 'contrast(1.12) saturate(1.25) brightness(1.04)', 'sepia(0.28) brightness(0.9) contrast(1.02)'] as const;
const PICTURE_LABELS = ['Normal', 'Cinema', 'Vivid', 'Low-Blue'] as const;

function episodePosterUri(num: number): string {
  const ep = String(num).padStart(2, '0');
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 90">` +
    `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">` +
    `<stop offset="0%" stop-color="#172130"/><stop offset="100%" stop-color="#0b1017"/>` +
    `</linearGradient></defs>` +
    `<rect width="160" height="90" fill="url(#g)"/>` +
    `<rect x="0" y="0" width="160" height="3" fill="#d5a34a"/>` +
    `<text x="12" y="25" fill="#d6b56e" font-family="Arial,sans-serif" font-size="9" font-weight="bold" letter-spacing="1.2">SALAHUDDIN</text>` +
    `<text x="12" y="64" fill="#f5e9cc" font-family="Arial,sans-serif" font-size="30" font-weight="bold">EP ${ep}</text>` +
    `<rect x="12" y="72" width="38" height="3" rx="1.5" fill="#d5a34a"/>` +
    `</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function TvPreview({
  episodes,
  channels,
  favorites,
  onToggleFavorite,
  healthMap,
  checkingStreams,
  refreshingStreams,
  onCheckStreams,
  onRefreshStreams,
  onDownloadM3u,
  onOpenPlaylist,
  lastRefreshedAt,
}: TvPreviewProps) {
  const [sidebarMode, setSidebarMode] = useState<'episodes' | 'iptv'>('episodes');
  const [search, setSearch] = useState('');
  const [groupFilter, setGroupFilter] = useState('');
  const [onlyFavorites, setOnlyFavorites] = useState(false);

  const [selectedEpIdx, setSelectedEpIdx] = useState<number>(-1);
  const [selectedChIdx, setSelectedChIdx] = useState<number>(-1);
  const [progressMap, setProgressMap] = useState<
    Record<number, { time: number; duration: number; watched: boolean }>
  >(() => {
    try {
      const raw = localStorage.getItem('ashika.studio.progress');
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });
  const pendingResumeRef = useRef<number>(0);
  const lastTickRef = useRef<number>(0);
  const reconnectCountRef = useRef<number>(0);
  const reconnectTimerRef = useRef<number | null>(null);

  const [autoNext, setAutoNext] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('ashika.studio.autoNext');
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });

  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1);
  const [aspectIndex, setAspectIndex] = useState<number>(0);
  const [dimmerIdx, setDimmerIdx] = useState<number>(0);
  const [pictureIdx, setPictureIdx] = useState<number>(0);
  const [showOverscan, setShowOverscan] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState(
    'Select an episode or type a number (0–9) using the Universal Remote.'
  );
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isSeeking, setIsSeeking] = useState(false);

  const [showRemote, setShowRemote] = useState(false);
  const [remoteProfile, setRemoteProfile] = useState<string>(() => {
    try {
      return localStorage.getItem('ashika.studio.remoteProfile') || 'auto';
    } catch {
      return 'auto';
    }
  });
  const [lastCommandLabel, setLastCommandLabel] = useState('');
  const [showMiniGuide, setShowMiniGuide] = useState(false);

  const [digitBuffer, setDigitBuffer] = useState('');
  const digitTimerRef = useRef<number | null>(null);

  const [countdownNextIdx, setCountdownNextIdx] = useState<number | null>(null);
  const [countdownSec, setCountdownSec] = useState<number>(10);

  const [sleepMinutes, setSleepMinutes] = useState<number>(0);
  const [sleepLeftSec, setSleepLeftSec] = useState<number>(0);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);

  const activeEpisode = sidebarMode === 'episodes' && selectedEpIdx >= 0 ? episodes[selectedEpIdx] : null;
  const activeChannel = sidebarMode === 'iptv' && selectedChIdx >= 0 ? channels[selectedChIdx] : null;
  const activeUrl = activeEpisode?.streamUrl || activeChannel?.url || '';
  const activeTitle = activeEpisode?.title || activeChannel?.name || 'Select an episode';
  const activeSubtitle = activeEpisode
    ? 'Salahuddin Ayyubi · Direct HLS'
    : activeChannel
    ? activeChannel.group || 'IPTV Channel'
    : 'LG webOS 16:9 Player Preview';

  const groups = useMemo(() => {
    const set = new Set<string>();
    channels.forEach((ch) => set.add(ch.group || 'Other'));
    return Array.from(set).sort();
  }, [channels]);

  const filteredEpisodes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return episodes
      .map((ep, idx) => ({ ep, idx }))
      .filter(({ ep }) => !q || ep.title.toLowerCase().includes(q));
  }, [episodes, search]);

  const filteredChannels = useMemo(() => {
    const q = search.trim().toLowerCase();
    return channels
      .map((ch, idx) => ({ ch, idx }))
      .filter(({ ch }) => {
        if (onlyFavorites && !favorites[stripQuery(ch.url)]) return false;
        if (groupFilter && (ch.group || 'Other') !== groupFilter) return false;
        if (q && !ch.name.toLowerCase().includes(q)) return false;
        return true;
      });
  }, [channels, search, onlyFavorites, groupFilter, favorites]);

  const healthyCount = useMemo(
    () => Object.values(healthMap).filter((h) => h.ok).length,
    [healthMap]
  );
  const checkedCount = Object.keys(healthMap).length;

  const resumeCandidate = useMemo((): { idx: number; ep: EpisodeRecord; time: number } | null => {
    for (let idx = episodes.length - 1; idx >= 0; idx--) {
      const ep = episodes[idx];
      const p = progressMap[ep.number];
      if (p && !p.watched && p.time >= 15) {
        return { idx, ep, time: p.time };
      }
    }
    return null;
  }, [episodes, progressMap]);

  function startSource(url: string, title: string) {
    const video = videoRef.current;
    if (!video) return;

    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    if (!url) {
      video.pause();
      video.removeAttribute('src');
      video.load();
      setIsPlaying(false);
      setCurrentTime(0);
      setDuration(0);
      return;
    }

    if (isIncompatibleStream(url)) {
      video.pause();
      video.removeAttribute('src');
      video.load();
      setStatusMessage(
        'Raw MPEG-TS (.ts) and UDP streams are not supported on native LG webOS. Use an HLS .m3u8 URL.'
      );
      return;
    }

    setStatusMessage(`Loading ${title}…`);
    const isHls = /\.m3u8(?:$|[?#])/i.test(url);

    if (isHls && Hls.isSupported()) {
      const hls = new Hls({ enableWorker: true, lowLatencyMode: false });
      hlsRef.current = hls;
      hls.loadSource(url);
      hls.attachMedia(video);
      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        reconnectCountRef.current = 0;
        video.playbackRate = playbackSpeed;
        video.play().catch(() => {
          setStatusMessage(`Ready: press Play to start ${title}.`);
        });
      });
      hls.on(Hls.Events.ERROR, (_event, data) => {
        if (!data.fatal) return;
        if (reconnectCountRef.current < 3) {
          reconnectCountRef.current += 1;
          const attempt = reconnectCountRef.current;
          setStatusMessage(`Stream interrupted. Reconnecting (${attempt}/3)…`);
          if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current);
          reconnectTimerRef.current = window.setTimeout(() => {
            startSource(url, title);
          }, attempt * 1500);
        } else {
          setStatusMessage(
            'Stream error after 3 retries. Click Refresh HLS tokens or open the provider page.'
          );
        }
      });
    } else {
      video.src = url;
      video.playbackRate = playbackSpeed;
      video.load();
      video.play().catch(() => {
        setStatusMessage(`Ready: press Play to start ${title}.`);
      });
    }
  }

  useEffect(() => {
    reconnectCountRef.current = 0;
    if (reconnectTimerRef.current) {
      window.clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    startSource(activeUrl, activeTitle);
    return () => {
      if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current);
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
    };
  }, [activeUrl, activeTitle]);

  useEffect(() => {
    if (videoRef.current) videoRef.current.playbackRate = playbackSpeed;
  }, [playbackSpeed]);

  // Countdown timer effect
  useEffect(() => {
    if (countdownNextIdx === null) return;
    const id = window.setInterval(() => {
      setCountdownSec((prev) => {
        if (prev <= 1) {
          const target = countdownNextIdx;
          setCountdownNextIdx(null);
          startEpisode(target, 0);
          return 10;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [countdownNextIdx]);

  // Sleep timer effect
  useEffect(() => {
    if (sleepMinutes <= 0) {
      setSleepLeftSec(0);
      return;
    }
    setSleepLeftSec(sleepMinutes * 60);
    const id = window.setInterval(() => {
      setSleepLeftSec((prev) => {
        if (prev <= 1) {
          setSleepMinutes(0);
          stopPlayback();
          setStatusMessage('Sleep timer ended. Playback paused.');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [sleepMinutes]);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  function commitJump(rawDigits: string) {
    if (digitTimerRef.current) {
      window.clearTimeout(digitTimerRef.current);
      digitTimerRef.current = null;
    }
    setDigitBuffer('');
    const num = parseInt(rawDigits, 10);
    if (!num || num < 1) return;
    if (sidebarMode === 'iptv') {
      if (num <= channels.length) {
        setSelectedChIdx(num - 1);
        setLastCommandLabel(`Jumped to channel ${num}`);
      } else {
        setStatusMessage(`Channel ${num} not found.`);
      }
    } else {
      const idx = episodes.findIndex((ep) => ep.number === num);
      if (idx >= 0) {
        startEpisode(idx, 0);
        setLastCommandLabel(`Jumped to Episode ${num}`);
      } else {
        setStatusMessage(`Episode ${num} not found.`);
      }
    }
  }

  function pushDigit(d: string) {
    const next = `${digitBuffer}${d}`.slice(-3);
    setDigitBuffer(next);
    setLastCommandLabel(`Jump: ${next}`);
    if (digitTimerRef.current) window.clearTimeout(digitTimerRef.current);
    digitTimerRef.current = window.setTimeout(() => commitJump(next), 1200);
  }

  function saveProgress(epNumber: number, cur: number, dur: number, forceWatched = false) {
    setProgressMap((prev) => {
      const existing = prev[epNumber];
      const watched = forceWatched || Boolean(existing?.watched) || (dur > 0 && cur / dur >= 0.9);
      const next = {
        ...prev,
        [epNumber]: {
          time: watched ? 0 : Math.floor(Math.max(0, cur)),
          duration: Math.floor(dur > 0 ? dur : existing?.duration || 0),
          watched,
        },
      };
      try {
        localStorage.setItem('ashika.studio.progress', JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }

  function startEpisode(idx: number, resumeSeconds = 0) {
    setCountdownNextIdx(null);
    pendingResumeRef.current = resumeSeconds > 5 ? resumeSeconds : 0;
    setSidebarMode('episodes');
    setSelectedEpIdx(idx);
  }

  function togglePlay() {
    const video = videoRef.current;
    if (!video || !activeUrl) return;
    if (video.paused) {
      video.play().catch(() => {
        setStatusMessage('Playback could not start. Press Play or refresh tokens.');
      });
    } else {
      video.pause();
    }
  }

  function stopPlayback() {
    setCountdownNextIdx(null);
    const video = videoRef.current;
    if (!video) return;
    video.pause();
    if (activeEpisode && video.currentTime > 5) {
      saveProgress(activeEpisode.number, video.currentTime, video.duration || 0);
    }
    video.currentTime = 0;
    setCurrentTime(0);
    setStatusMessage('Playback stopped.');
  }

  function seekBy(delta: number) {
    const video = videoRef.current;
    if (!video || !activeUrl) return;
    const limit = Number.isFinite(video.duration) ? video.duration : Infinity;
    video.currentTime = Math.max(0, Math.min(limit, (video.currentTime || 0) + delta));
  }

  function adjustVolume(delta: number) {
    const video = videoRef.current;
    if (!video) return;
    const next = Math.max(0, Math.min(1, video.volume + delta));
    video.volume = next;
    video.muted = next === 0;
    setIsMuted(next === 0);
    setStatusMessage(`Volume: ${Math.round(next * 100)}%`);
    setLastCommandLabel(`Volume ${Math.round(next * 100)}%`);
  }

  function toggleMute() {
    const video = videoRef.current;
    if (!video) return;
    video.muted = !video.muted;
    setIsMuted(video.muted);
    setStatusMessage(video.muted ? 'Audio muted' : `Volume: ${Math.round(video.volume * 100)}%`);
    setLastCommandLabel(video.muted ? 'Muted' : 'Unmuted');
  }

  function toggleFullscreen() {
    const container = stageRef.current;
    if (!container) return;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else if (container.requestFullscreen) {
      container.requestFullscreen().catch(() => {});
    }
  }

  function stepSelection(delta: number) {
    if (sidebarMode === 'episodes') {
      if (!episodes.length) return;
      const next = selectedEpIdx < 0 ? 0 : selectedEpIdx + delta;
      if (next >= 0 && next < episodes.length) startEpisode(next, 0);
    } else {
      if (!channels.length) return;
      const next = selectedChIdx < 0 ? 0 : selectedChIdx + delta;
      if (next >= 0 && next < channels.length) setSelectedChIdx(next);
    }
  }

  function toggleAutoNext() {
    const next = !autoNext;
    setAutoNext(next);
    try {
      localStorage.setItem('ashika.studio.autoNext', String(next));
    } catch {
      // ignore storage errors
    }
    setStatusMessage(`Auto-Next ${next ? 'enabled' : 'disabled'}.`);
  }

  function handleRemoteCommand(action: RemoteActionType, digit?: string) {
    switch (action) {
      case 'DIGIT':
        if (digit) pushDigit(digit);
        break;
      case 'PLAY_PAUSE':
        togglePlay();
        setLastCommandLabel(isPlaying ? 'Pause' : 'Play');
        break;
      case 'REWIND':
        seekBy(-10);
        setLastCommandLabel('Rewind 10s');
        break;
      case 'FORWARD':
        seekBy(10);
        setLastCommandLabel('Forward 10s');
        break;
      case 'STOP':
        stopPlayback();
        setLastCommandLabel('Stop');
        break;
      case 'VOL_UP':
        adjustVolume(0.1);
        break;
      case 'VOL_DOWN':
        adjustVolume(-0.1);
        break;
      case 'MUTE':
        toggleMute();
        break;
      case 'CH_UP':
        stepSelection(1);
        setLastCommandLabel('Next (CH+)');
        break;
      case 'CH_DOWN':
        stepSelection(-1);
        setLastCommandLabel('Previous (CH−)');
        break;
      case 'UP':
        stepSelection(-1);
        setLastCommandLabel('Up');
        break;
      case 'DOWN':
        stepSelection(1);
        setLastCommandLabel('Down');
        break;
      case 'LEFT':
        seekBy(-10);
        setLastCommandLabel('Left / −10s');
        break;
      case 'RIGHT':
        seekBy(10);
        setLastCommandLabel('Right / +10s');
        break;
      case 'OK':
        if (digitBuffer) commitJump(digitBuffer);
        else togglePlay();
        break;
      case 'BACK':
        if (showMiniGuide) setShowMiniGuide(false);
        else if (countdownNextIdx !== null) setCountdownNextIdx(null);
        else if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
        else if (showRemote) setShowRemote(false);
        setLastCommandLabel('Back');
        break;
      case 'MINI_GUIDE':
        setShowMiniGuide((v) => !v);
        setLastCommandLabel('Mini-Guide');
        break;
      case 'ASPECT':
        setAspectIndex((i) => {
          const next = (i + 1) % ASPECT_MODES.length;
          setStatusMessage(`Aspect ratio: ${ASPECT_LABELS[next]}`);
          setLastCommandLabel(`Aspect: ${ASPECT_LABELS[next]}`);
          return next;
        });
        break;
      case 'FULLSCREEN':
        toggleFullscreen();
        setLastCommandLabel('Fullscreen');
        break;
      case 'COLOR_RED':
        if (activeUrl) {
          onToggleFavorite(activeUrl);
          setLastCommandLabel('Red: Toggle Favourite');
        }
        break;
      case 'COLOR_GREEN':
        onRefreshStreams();
        setLastCommandLabel('Green: Refresh HLS');
        break;
      case 'COLOR_YELLOW':
        toggleAutoNext();
        setLastCommandLabel('Yellow: Auto-Next');
        break;
      case 'COLOR_BLUE':
        setSidebarMode((m) => (m === 'episodes' ? 'iptv' : 'episodes'));
        setLastCommandLabel('Blue: Switch Tab');
        break;
      case 'SKIP_INTRO':
        seekBy(85);
        setLastCommandLabel('Skip Intro (+85s)');
        break;
      case 'DIMMER':
        setDimmerIdx((i) => {
          const next = (i + 1) % DIMMER_LEVELS.length;
          const pct = Math.round(DIMMER_LEVELS[next] * 100);
          setLastCommandLabel(pct > 0 ? `Dimmer ${pct}%` : 'Dimmer Off');
          return next;
        });
        break;
      case 'PICTURE':
        setPictureIdx((i) => {
          const next = (i + 1) % PICTURE_MODES.length;
          setLastCommandLabel(`Picture: ${PICTURE_LABELS[next]}`);
          return next;
        });
        break;
      case 'OVERSCAN':
        setShowOverscan((v) => {
          setLastCommandLabel(!v ? '5% Safe Area On' : '5% Safe Area Off');
          return !v;
        });
        break;
    }
  }

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toUpperCase() || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (/^[0-9]$/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        pushDigit(e.key);
      } else if (e.key === 'PageDown') {
        e.preventDefault();
        handleRemoteCommand('CH_UP');
      } else if (e.key === 'PageUp') {
        e.preventDefault();
        handleRemoteCommand('CH_DOWN');
      } else if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        handleRemoteCommand('FULLSCREEN');
      } else if (e.key === 'u' || e.key === 'U') {
        e.preventDefault();
        setShowRemote((v) => !v);
      } else if (e.key === 'i' || e.key === 'I') {
        e.preventDefault();
        handleRemoteCommand('MINI_GUIDE');
      } else if (e.key === 'm' || e.key === 'M') {
        e.preventDefault();
        handleRemoteCommand('MUTE');
      } else if (e.key === 'n' || e.key === 'N') {
        e.preventDefault();
        handleRemoteCommand('SKIP_INTRO');
      } else if (e.key === 'd' || e.key === 'D') {
        e.preventDefault();
        handleRemoteCommand('DIMMER');
      } else if (e.key === 'p' || e.key === 'P') {
        e.preventDefault();
        handleRemoteCommand('PICTURE');
      } else if (e.key === ' ' && activeUrl) {
        e.preventDefault();
        handleRemoteCommand('PLAY_PAUSE');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const seekValue = duration > 0 && Number.isFinite(duration) ? Math.round((currentTime / duration) * 1000) : 0;

  return (
    <div className="space-y-6">
      <div
        className={`grid grid-cols-1 gap-6 items-stretch ${
          showRemote
            ? 'xl:grid-cols-[minmax(0,1fr)_320px_256px] lg:grid-cols-[minmax(0,1fr)_320px]'
            : 'lg:grid-cols-[minmax(0,1fr)_360px]'
        }`}
      >
        {/* Left: Authentic TV Player Stage */}
        <section className="flex flex-col bg-[#141a23] border border-[#252e3b] rounded-xl p-5 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div className="min-w-0">
              <h1 className="text-lg font-semibold tracking-tight text-[#f3efe6] truncate">
                {activeTitle}
              </h1>
              <p className="text-xs text-[#94a3b8] mt-0.5 truncate">
                {activeSubtitle}
                {sleepLeftSec > 0 ? ` · Sleep ${formatTime(sleepLeftSec)}` : ''}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0 flex-wrap">
              <button
                type="button"
                onClick={() => handleRemoteCommand('DIMMER')}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  dimmerIdx > 0
                    ? 'bg-[#2a2318] border-[#d5a34a] text-[#f3d18d]'
                    : 'bg-[#1a222e] border-[#2e394a] text-[#e2e8f0] hover:border-[#d5a34a]'
                }`}
              >
                {dimmerIdx > 0 ? `Dim ${Math.round(DIMMER_LEVELS[dimmerIdx] * 100)}%` : 'Dim'}
              </button>
              <button
                type="button"
                onClick={() => handleRemoteCommand('PICTURE')}
                className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-[#2e394a] bg-[#1a222e] text-[#e2e8f0] hover:border-[#d5a34a] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {PICTURE_LABELS[pictureIdx]}
              </button>
              <button
                type="button"
                onClick={() => handleRemoteCommand('ASPECT')}
                className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-[#2e394a] bg-[#1a222e] text-[#e2e8f0] hover:border-[#d5a34a] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {ASPECT_LABELS[aspectIndex]}
              </button>
              <button
                type="button"
                onClick={() => setShowMiniGuide((v) => !v)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-[#2e394a] bg-[#1a222e] text-[#e2e8f0] hover:border-[#d5a34a] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ListVideo className="w-3.5 h-3.5" />
                <span>Guide</span>
              </button>
              <button
                type="button"
                onClick={() => setShowRemote((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  showRemote
                    ? 'bg-[#2a2318] border-[#d5a34a] text-[#f3d18d]'
                    : 'bg-[#1a222e] border-[#2e394a] text-[#e2e8f0] hover:border-[#d5a34a]'
                }`}
              >
                <Gamepad2 className="w-3.5 h-3.5" />
                <span>Remote</span>
              </button>
              <button
                type="button"
                onClick={toggleFullscreen}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-[#2e394a] bg-[#1a222e] text-[#e2e8f0] hover:border-[#d5a34a] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                aria-label="Toggle fullscreen"
              >
                {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                <span>Fullscreen</span>
              </button>
            </div>
          </div>

          {resumeCandidate && selectedEpIdx < 0 && (
            <div className="flex items-center justify-between gap-3 mb-3 px-3.5 py-2.5 rounded-lg bg-[#221d14] border border-[#6e5629]">
              <span className="text-xs text-[#f3d18d] truncate">
                Continue {resumeCandidate.ep.title} at {formatTime(resumeCandidate.time)}
              </span>
              <button
                type="button"
                onClick={() => startEpisode(resumeCandidate.idx, resumeCandidate.time)}
                className="px-3 py-1.5 text-xs font-semibold rounded-md bg-[#d5a34a] text-[#14100b] hover:bg-[#e3b65d] cursor-pointer whitespace-nowrap shrink-0"
              >
                Resume
              </button>
            </div>
          )}

          <div
            ref={stageRef}
            className="flex flex-col rounded-lg overflow-hidden bg-[#05070a] border border-[#1f2836]"
          >
            <div className="relative aspect-video w-full bg-black">
              <video
                ref={videoRef}
                playsInline
                style={{ filter: PICTURE_MODES[pictureIdx] }}
                className={`w-full h-full ${ASPECT_MODES[aspectIndex]} bg-black`}
                onPlay={() => {
                  setIsPlaying(true);
                  setStatusMessage(`Playing: ${activeTitle}`);
                }}
                onPause={(e) => {
                  setIsPlaying(false);
                  if (activeEpisode && e.currentTarget.currentTime > 5) {
                    saveProgress(
                      activeEpisode.number,
                      e.currentTarget.currentTime,
                      e.currentTarget.duration || 0
                    );
                  }
                }}
                onWaiting={() => setStatusMessage(`Buffering ${activeTitle}…`)}
                onTimeUpdate={(e) => {
                  const t = e.currentTarget.currentTime || 0;
                  if (!isSeeking) setCurrentTime(t);
                  const now = Date.now();
                  if (activeEpisode && now - lastTickRef.current >= 4000) {
                    lastTickRef.current = now;
                    saveProgress(activeEpisode.number, t, e.currentTarget.duration || 0);
                  }
                }}
                onDurationChange={(e) => setDuration(e.currentTarget.duration || 0)}
                onLoadedMetadata={(e) => {
                  const dur = e.currentTarget.duration || 0;
                  setDuration(dur);
                  if (
                    pendingResumeRef.current > 0 &&
                    Number.isFinite(dur) &&
                    pendingResumeRef.current < dur - 10
                  ) {
                    e.currentTarget.currentTime = pendingResumeRef.current;
                  }
                  pendingResumeRef.current = 0;
                }}
                onEnded={() => {
                  if (activeEpisode) saveProgress(activeEpisode.number, duration, duration, true);
                  if (autoNext && sidebarMode === 'episodes' && selectedEpIdx < episodes.length - 1) {
                    setCountdownSec(10);
                    setCountdownNextIdx(selectedEpIdx + 1);
                  }
                }}
              />

              {!activeUrl && (
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-6 bg-[#070a0f]">
                  <button
                    type="button"
                    onClick={() => startEpisode(0, 0)}
                    className="w-16 h-16 rounded-full bg-[#d5a34a] text-[#14100b] flex items-center justify-center hover:bg-[#e3b65d] transition-colors cursor-pointer"
                    aria-label="Play Episode 1"
                  >
                    <Play className="w-7 h-7 fill-current ml-0.5" />
                  </button>
                  <p className="mt-4 text-base font-semibold text-[#f3efe6]">
                    Ready to preview Episode 01
                  </p>
                  <p className="mt-1.5 text-sm text-[#94a3b8] max-w-md">
                    Click Remote to open the on-screen Universal Remote, or press 0–9 to jump to
                    any episode.
                  </p>
                </div>
              )}

              {digitBuffer && (
                <div className="absolute top-4 right-4 px-4 py-2 rounded-lg bg-[#0d1117]/95 border-2 border-[#d5a34a] font-mono text-xl font-bold text-[#f3d18d] tabular-nums">
                  Jump: {digitBuffer}
                </div>
              )}

              {countdownNextIdx !== null && episodes[countdownNextIdx] && (
                <div className="absolute bottom-4 right-4 max-w-xs p-4 rounded-xl bg-[#0d1117]/95 border border-[#d5a34a] space-y-2.5">
                  <p className="text-sm font-semibold text-[#f3d18d]">
                    Up next: {episodes[countdownNextIdx].title}
                  </p>
                  <p className="text-xs text-[#cbd5e1] tabular-nums">
                    Starting in {countdownSec}s…
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const target = countdownNextIdx;
                        setCountdownNextIdx(null);
                        startEpisode(target, 0);
                      }}
                      className="px-3 py-1.5 text-xs font-semibold rounded-md bg-[#d5a34a] text-[#14100b] cursor-pointer"
                    >
                      Play now
                    </button>
                    <button
                      type="button"
                      onClick={() => setCountdownNextIdx(null)}
                      className="px-3 py-1.5 text-xs font-medium rounded-md border border-[#334155] text-[#cbd5e1] cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              {showMiniGuide && (
                <div className="absolute inset-y-0 right-0 w-72 max-w-[85%] bg-[#0d1117]/95 border-l border-[#2c3645] flex flex-col p-3 z-20">
                  <div className="flex items-center justify-between pb-2 mb-2 border-b border-[#1f2836]">
                    <span className="text-xs font-semibold text-[#f3efe6]">Quick Episode Guide</span>
                    <button
                      type="button"
                      onClick={() => setShowMiniGuide(false)}
                      aria-label="Close guide"
                      className="p-1 text-[#94a3b8] hover:text-[#f3efe6] cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="flex-1 overflow-y-auto space-y-1">
                    {episodes.map((ep, idx) => (
                      <button
                        key={ep.number}
                        type="button"
                        onClick={() => {
                          setShowMiniGuide(false);
                          startEpisode(idx, 0);
                        }}
                        className={`w-full text-left px-2.5 py-2 rounded-md text-xs transition-colors cursor-pointer ${
                          idx === selectedEpIdx
                            ? 'bg-[#2a2318] border border-[#d5a34a] text-[#f3d18d]'
                            : 'hover:bg-[#1a222e] text-[#cbd5e1]'
                        }`}
                      >
                        {String(ep.number).padStart(2, '0')} · {ep.title}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {dimmerIdx > 0 && (
                <div
                  className="absolute inset-0 bg-black pointer-events-none z-10"
                  style={{ opacity: DIMMER_LEVELS[dimmerIdx] }}
                />
              )}

              {showOverscan && (
                <div className="absolute inset-[5%] border-2 border-dashed border-[#e8bd69] pointer-events-none z-30 flex items-start justify-center pt-1.5">
                  <span className="px-2 py-0.5 rounded bg-[#0d1117]/90 text-[10px] font-semibold text-[#f3d18d]">
                    5% TV Overscan Safe Area
                  </span>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 px-3.5 py-2.5 bg-[#0f141c] border-t border-[#1e2733]">
              <button
                type="button"
                onClick={() => seekBy(-10)}
                disabled={!activeUrl}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md bg-[#1a222e] border border-[#2c3645] text-[#e2e8f0] hover:border-[#d5a34a] disabled:opacity-40 cursor-pointer whitespace-nowrap shrink-0"
                aria-label="Rewind 10 seconds"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>10s</span>
              </button>
              <button
                type="button"
                onClick={togglePlay}
                disabled={!activeUrl}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-md bg-[#d5a34a] text-[#14100b] hover:bg-[#e3b65d] disabled:opacity-40 cursor-pointer whitespace-nowrap shrink-0"
                aria-label="Play or pause"
              >
                {isPlaying ? <Pause className="w-3.5 h-3.5 fill-current" /> : <Play className="w-3.5 h-3.5 fill-current" />}
                <span>{isPlaying ? 'Pause' : 'Play'}</span>
              </button>
              <button
                type="button"
                onClick={() => seekBy(10)}
                disabled={!activeUrl}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md bg-[#1a222e] border border-[#2c3645] text-[#e2e8f0] hover:border-[#d5a34a] disabled:opacity-40 cursor-pointer whitespace-nowrap shrink-0"
                aria-label="Forward 10 seconds"
              >
                <span>10s</span>
                <RotateCw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => handleRemoteCommand('SKIP_INTRO')}
                disabled={!activeUrl}
                className="px-2.5 py-1.5 text-xs font-medium rounded-md bg-[#1a222e] border border-[#6e5629] text-[#f3d18d] hover:border-[#d5a34a] disabled:opacity-40 cursor-pointer whitespace-nowrap shrink-0"
              >
                Skip +85s
              </button>

              <span className="font-mono text-xs text-[#e5c47c] tabular-nums whitespace-nowrap shrink-0 px-1">
                {formatTime(currentTime)} / {formatTime(duration)}
              </span>

              <input
                type="range"
                min={0}
                max={1000}
                value={seekValue}
                disabled={!activeUrl}
                aria-label="Seek video"
                onMouseDown={() => setIsSeeking(true)}
                onMouseUp={() => setIsSeeking(false)}
                onTouchStart={() => setIsSeeking(true)}
                onTouchEnd={() => setIsSeeking(false)}
                onChange={(e) => {
                  const v = videoRef.current;
                  const val = Number(e.target.value);
                  if (v && Number.isFinite(v.duration) && v.duration > 0) {
                    const nextTime = v.duration * (val / 1000);
                    v.currentTime = nextTime;
                    setCurrentTime(nextTime);
                  }
                }}
                className="flex-1 min-w-[90px] accent-[#d5a34a] h-1.5 cursor-pointer disabled:opacity-40"
              />

              <select
                value={playbackSpeed}
                onChange={(e) => setPlaybackSpeed(Number(e.target.value))}
                aria-label="Playback speed"
                className="px-2 py-1 text-xs font-mono bg-[#1a222e] border border-[#2c3645] rounded-md text-[#e5c47c]"
              >
                <option value={0.75}>0.75x</option>
                <option value={1}>1.0x</option>
                <option value={1.25}>1.25x</option>
                <option value={1.5}>1.5x</option>
                <option value={2}>2.0x</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 mt-4 pt-3 border-t border-[#1f2836]">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => stepSelection(-1)}
                disabled={sidebarMode === 'episodes' ? selectedEpIdx <= 0 : selectedChIdx <= 0}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#2c3645] bg-[#1a222e] text-[#e2e8f0] hover:border-[#d5a34a] disabled:opacity-35 cursor-pointer whitespace-nowrap shrink-0"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Previous</span>
              </button>
              <button
                type="button"
                onClick={() => stepSelection(1)}
                disabled={
                  sidebarMode === 'episodes'
                    ? selectedEpIdx >= episodes.length - 1
                    : selectedChIdx >= channels.length - 1
                }
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#2c3645] bg-[#1a222e] text-[#e2e8f0] hover:border-[#d5a34a] disabled:opacity-35 cursor-pointer whitespace-nowrap shrink-0"
              >
                <span>Next</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={toggleAutoNext}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  autoNext
                    ? 'bg-[#2a2318] border-[#d5a34a] text-[#f3d18d]'
                    : 'bg-[#1a222e] border-[#2e394a] text-[#94a3b8] hover:text-[#f3efe6]'
                }`}
              >
                Auto-Next: {autoNext ? 'On' : 'Off'}
              </button>
            </div>

            <div className="flex items-center gap-3 text-xs text-[#94a3b8] min-w-0">
              <span className="truncate max-w-[300px] text-[#e5c47c]" role="status">
                {statusMessage}
              </span>
              {activeEpisode?.providerUrl && (
                <a
                  href={activeEpisode.providerUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[#d5a34a] hover:text-[#e8bd69] whitespace-nowrap shrink-0"
                >
                  <span>Provider</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
          </div>
          <p className="text-xs text-[#7c899c] mt-2">
            Shortcuts: 0–9 (Jump) · N (Skip Intro) · D (Dimmer) · P (Picture) · U (Remote) · I (Guide) · M (Mute) · Space (Play/Pause) · F (Fullscreen) · PageUp/Down (CH±).
          </p>
        </section>

        {/* Middle: Episodes / IPTV Channels List */}
        <aside className="flex flex-col bg-[#141a23] border border-[#252e3b] rounded-xl p-4 min-h-0 max-h-[680px]">
          <div className="flex items-center gap-1 p-1 bg-[#0d1117] rounded-lg border border-[#222b38] mb-3">
            <button
              type="button"
              onClick={() => {
                setSidebarMode('episodes');
                setSearch('');
              }}
              className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                sidebarMode === 'episodes'
                  ? 'bg-[#202938] text-[#f3efe6]'
                  : 'text-[#8b98aa] hover:text-[#f3efe6]'
              }`}
            >
              Episodes ({episodes.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setSidebarMode('iptv');
                setSearch('');
              }}
              className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                sidebarMode === 'iptv'
                  ? 'bg-[#202938] text-[#f3efe6]'
                  : 'text-[#8b98aa] hover:text-[#f3efe6]'
              }`}
            >
              IPTV ({channels.length})
            </button>
          </div>

          {onOpenPlaylist && (
            <button
              type="button"
              onClick={onOpenPlaylist}
              className="w-full mb-2.5 py-1.5 px-3 text-xs font-semibold rounded-lg bg-[#d5a34a] text-[#14100b] hover:bg-[#e3b65d] transition-colors cursor-pointer whitespace-nowrap"
            >
              + Add Playlist
            </button>
          )}

          <div className="relative mb-2.5">
            <Search className="w-3.5 h-3.5 text-[#7c899c] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={sidebarMode === 'episodes' ? 'Search episode…' : 'Search channels…'}
              aria-label={sidebarMode === 'episodes' ? 'Search episodes' : 'Search channels'}
              className="w-full pl-8 pr-3 py-2 text-xs bg-[#0d1117] border border-[#2a3444] rounded-lg text-[#f3efe6] placeholder:text-[#6f7c8f]"
            />
          </div>

          {sidebarMode === 'iptv' && (
            <div className="flex items-center gap-2 mb-2.5">
              <select
                value={groupFilter}
                onChange={(e) => setGroupFilter(e.target.value)}
                aria-label="Filter by group"
                className="flex-1 min-w-0 px-2.5 py-1.5 text-xs bg-[#0d1117] border border-[#2a3444] rounded-lg text-[#f3efe6]"
              >
                <option value="">All groups</option>
                {groups.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => setOnlyFavorites((v) => !v)}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  onlyFavorites
                    ? 'border-[#d5a34a] bg-[#2a2318] text-[#f3d18d]'
                    : 'border-[#2a3444] bg-[#0d1117] text-[#94a3b8] hover:text-[#f3efe6]'
                }`}
              >
                <Star className={`w-3 h-3 ${onlyFavorites ? 'fill-current' : ''}`} />
                <span>Saved</span>
              </button>
            </div>
          )}

          <div className="flex-1 overflow-y-auto pr-1 space-y-1.5">
            {sidebarMode === 'episodes' ? (
              filteredEpisodes.length > 0 ? (
                filteredEpisodes.map(({ ep, idx }) => {
                  const health = healthMap[ep.number];
                  const prog = progressMap[ep.number];
                  const pct =
                    prog && !prog.watched && prog.duration > 0 && prog.time > 0
                      ? Math.max(2, Math.min(99, Math.round((prog.time / prog.duration) * 100)))
                      : 0;
                  const active = idx === selectedEpIdx;
                  return (
                    <button
                      key={ep.number}
                      type="button"
                      onClick={() => startEpisode(idx, 0)}
                      className={`w-full flex items-center gap-3 px-2.5 py-2 rounded-lg border text-left transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#2a2318] border-[#d5a34a] text-[#f3efe6]'
                          : 'bg-[#1a222e] border-[#252f3e] text-[#dbe2eb] hover:border-[#3c4a60]'
                      }`}
                    >
                      <img
                        src={episodePosterUri(ep.number)}
                        alt=""
                        className="w-14 h-8 rounded object-cover border border-[#334155] shrink-0"
                      />
                      <span className="flex-1 min-w-0">
                        <span className="block text-xs font-medium truncate">{ep.title}</span>
                        <span className="block text-[11px] text-[#8b98aa] tabular-nums mt-0.5">
                          {health
                            ? health.ok
                              ? `HTTP ${health.status} · OK`
                              : `Error · ${health.error || health.status}`
                            : prog?.watched
                            ? 'Watched'
                            : prog && prog.time >= 15
                            ? `Resume at ${formatTime(prog.time)}`
                            : 'Direct HLS stream'}
                        </span>
                        {pct > 0 && (
                          <span className="block mt-1 h-1 rounded-full bg-[#2a3444] overflow-hidden">
                            <span
                              className="block h-full bg-[#d5a34a]"
                              style={{ width: `${pct}%` }}
                            />
                          </span>
                        )}
                      </span>
                    </button>
                  );
                })
              ) : (
                <p className="text-xs text-[#8b98aa] py-6 text-center">No episodes match your search.</p>
              )
            ) : filteredChannels.length > 0 ? (
              filteredChannels.map(({ ch, idx }) => {
                const fav = Boolean(favorites[stripQuery(ch.url)]);
                const active = idx === selectedChIdx;
                return (
                  <div
                    key={`${ch.id}-${idx}`}
                    className={`flex items-center gap-1 p-1 rounded-lg border transition-colors ${
                      active
                        ? 'bg-[#2a2318] border-[#d5a34a]'
                        : 'bg-[#1a222e] border-[#252f3e] hover:border-[#3c4a60]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedChIdx(idx)}
                      className="flex-1 min-w-0 text-left px-2 py-1.5 rounded-md cursor-pointer"
                    >
                      <span className="block text-xs font-medium text-[#f3efe6] truncate">
                        {ch.name}
                      </span>
                      <span className="block text-[11px] text-[#8b98aa] truncate mt-0.5">
                        {ch.group || 'Other'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleFavorite(ch.url)}
                      aria-label={fav ? `Remove ${ch.name} from favourites` : `Add ${ch.name} to favourites`}
                      className="w-8 h-8 flex items-center justify-center rounded-md text-[#e5c47c] hover:bg-[#263142] cursor-pointer shrink-0"
                    >
                      <Star className={`w-3.5 h-3.5 ${fav ? 'fill-current' : ''}`} />
                    </button>
                  </div>
                );
              })
            ) : (
              <p className="text-xs text-[#8b98aa] py-6 text-center">No channels match this filter.</p>
            )}
          </div>
        </aside>

        {/* Optional right column: On-screen Universal Remote */}
        {showRemote && (
          <UniversalRemote
            profile={remoteProfile}
            onChangeProfile={(p) => {
              setRemoteProfile(p);
              try {
                localStorage.setItem('ashika.studio.remoteProfile', p);
              } catch {
                // ignore storage errors
              }
              setLastCommandLabel(`Profile: ${p}`);
            }}
            isPlaying={isPlaying}
            isMuted={isMuted}
            aspectLabel={ASPECT_LABELS[aspectIndex]}
            sleepMinutes={sleepMinutes}
            onChangeSleep={(mins) => {
              setSleepMinutes(mins);
              setLastCommandLabel(mins > 0 ? `Sleep: ${mins}m` : 'Sleep: Off');
            }}
            onCommand={handleRemoteCommand}
            onClose={() => setShowRemote(false)}
            lastCommandLabel={lastCommandLabel}
          />
        )}
      </div>

      {/* Full-width action strip below split */}
      <div className="flex flex-wrap items-center justify-between gap-4 py-4 px-5 bg-[#141a23] border border-[#252e3b] rounded-xl">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#94a3b8]">
          <span className="tabular-nums text-[#f3efe6] font-medium">
            {episodes.length} episodes bundled
          </span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">
            {checkedCount > 0 ? `${healthyCount}/${checkedCount} streams live` : 'Stream health unchecked'}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            {lastRefreshedAt
              ? `Refreshed ${new Date(lastRefreshedAt).toLocaleTimeString()}`
              : 'Tokens from repository'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onCheckStreams}
            disabled={checkingStreams}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-[#2c3645] bg-[#1a222e] text-[#e2e8f0] hover:border-[#d5a34a] disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Activity className="w-3.5 h-3.5" />
            <span>{checkingStreams ? 'Checking…' : 'Check all streams'}</span>
          </button>
          <button
            type="button"
            onClick={onRefreshStreams}
            disabled={refreshingStreams}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-[#2c3645] bg-[#1a222e] text-[#e2e8f0] hover:border-[#d5a34a] disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshingStreams ? 'animate-spin' : ''}`} />
            <span>{refreshingStreams ? 'Refreshing tokens…' : 'Refresh HLS tokens'}</span>
          </button>
          <button
            type="button"
            onClick={onDownloadM3u}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-[#2c3645] bg-[#1a222e] text-[#e2e8f0] hover:border-[#d5a34a] cursor-pointer whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download playlist.m3u</span>
          </button>
        </div>
      </div>
    </div>
  );
}
