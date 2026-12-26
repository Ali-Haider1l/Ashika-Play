import { useEffect, useMemo, useRef, useState } from 'react';
import Hls from 'hls.js';
import {
  Activity,
  BarChart3,
  Bell,
  Calendar,
  Captions,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  ExternalLink,
  Gamepad2,
  HardDrive,
  Home,
  LayoutGrid,
  List,
  ListVideo,
  Maximize2,
  Minimize2,
  Moon,
  Pause,
  PictureInPicture2,
  Play,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Search,
  Share2,
  Sliders,
  Star,
  Timer,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import type { ChannelItem, EpisodeRecord, StreamHealthEntry } from '../types';
import {
  findFirstDialogueCue,
  formatSignedOffset,
  formatTime,
  isIncompatibleStream,
  isYouTubeUrl,
  parseSubtitles,
  resolveYouTubeEmbedUrl,
  stripQuery,
  type SubtitleCue,
} from '../utils/m3u';
import { renderQrSvg } from '../utils/qr';
import { UniversalRemote, type RemoteActionType } from './UniversalRemote';

interface TvPreviewProps {
  episodes: EpisodeRecord[];
  s2Episodes: EpisodeRecord[];
  channels: ChannelItem[];
  bdixEpg?: Record<string, Array<[number, number, string]>>;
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

const BANGLA_SUB_BASE_URL =
  'https://raw.githubusercontent.com/Ali-Haider1l/salahuddin-ayyubi-playlist/main/subtitles/';
const BANGLA_SUB_EPISODES = [
  1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16,
  18, 19, 20, 21, 22, 24, 25, 26, 27, 28, 29, 30,
];
const SUB_OFFSETS_KEY = 'ashika.studio.subOffsets';

const ASPECT_MODES = ['object-contain', 'object-fill', 'object-cover'] as const;
const ASPECT_LABELS = ['Fit', 'Fill', 'Zoom'] as const;
const DIMMER_LEVELS = [0, 0.25, 0.5, 0.75, 0.95] as const;
const PICTURE_MODES = ['none', 'contrast(1.06) saturate(0.95) sepia(0.14)', 'contrast(1.12) saturate(1.25) brightness(1.04)', 'sepia(0.28) brightness(0.9) contrast(1.02)'] as const;
const PICTURE_LABELS = ['Normal', 'Cinema', 'Vivid', 'Low-Blue'] as const;
const LIVE_EVENT_RE =
  /\b(live|cricket|t20|odi|test match|ipl|bpl|psl|football|soccer|premier league|champions league|uefa|fifa|laliga|match|breaking|bulletin|news hour|headline|world cup|semi.?final|final)\b/i;

function episodePosterUri(num: number): string {
  const ep = String(num).padStart(2, '0');
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 90">` +
    `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">` +
    `<stop offset="0%" stop-color="#1a1d26"/><stop offset="100%" stop-color="#090a0d"/>` +
    `</linearGradient></defs>` +
    `<rect width="160" height="90" fill="url(#g)"/>` +
    `<rect x="0" y="0" width="160" height="3" fill="#d81f56"/>` +
    `<text x="12" y="25" fill="#ff8fb1" font-family="Arial,sans-serif" font-size="9" font-weight="bold" letter-spacing="1.2">SALAHUDDIN</text>` +
    `<text x="12" y="64" fill="#f5f6f8" font-family="Arial,sans-serif" font-size="30" font-weight="bold">EP ${ep}</text>` +
    `<rect x="12" y="72" width="38" height="3" rx="1.5" fill="#d81f56"/>` +
    `</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function TvPreview({
  episodes,
  s2Episodes,
  channels,
  bdixEpg = {},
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
  const [sidebarMode, setSidebarMode] = useState<'episodes' | 'iptv'>('iptv');
  const [seriesPack, setSeriesPack] = useState<'s2' | 's1'>(() =>
    s2Episodes.length > 0 ? 's2' : 's1'
  );
  const [search, setSearch] = useState('');
  const [groupFilter, setGroupFilter] = useState('');
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [onlyRecent, setOnlyRecent] = useState(false);
  const [channelPage, setChannelPage] = useState(0);
  const [activeMirrorIdx, setActiveMirrorIdx] = useState(0);
  const [recentUrls, setRecentUrls] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('ashika.studio.recentChannels');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  const [selectedEpIdx, setSelectedEpIdx] = useState<number>(-1);
  const [selectedChIdx, setSelectedChIdx] = useState<number>(-1);
  const [progressMap, setProgressMap] = useState<
    Record<string, { time: number; duration: number; watched: boolean }>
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
  const [showLiveSurf, setShowLiveSurf] = useState(false);
  const [surfCatFilter, setSurfCatFilter] = useState<'mix' | '__favs' | string>('mix');
  const [showEpgModal, setShowEpgModal] = useState(false);
  const [epgSearch, setEpgSearch] = useState('');
  const [epgViewMode, setEpgViewMode] = useState<'list' | 'timeline'>('list');
  const [epgCatFilter, setEpgCatFilter] = useState<string>('');
  const [favFirstMode, setFavFirstMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('ashika.studio.favFirst') === '1';
    } catch {
      return false;
    }
  });
  const [showFsGuide, setShowFsGuide] = useState(false);
  const [fsGuideCat, setFsGuideCat] = useState('');
  const [fsGuideSearch, setFsGuideSearch] = useState('');
  const [fsOsdVisible, setFsOsdVisible] = useState(false);
  const fsOsdTimerRef = useRef<number | null>(null);
  const [screenOffMode, setScreenOffMode] = useState(false);
  const [volumePct, setVolumePct] = useState(100);
  const [volumeOsdVisible, setVolumeOsdVisible] = useState(false);
  const volumeOsdTimerRef = useRef<number | null>(null);
  const prevChIdxRef = useRef<number>(-1);
  const [audioTracks, setAudioTracks] = useState<Array<{ id: number; label: string }>>([]);
  const [audioTrackIdx, setAudioTrackIdx] = useState<number>(0);
  const [subtitleTracks, setSubtitleTracks] = useState<Array<{ id: number; label: string }>>([]);
  const [subtitleTrackIdx, setSubtitleTrackIdx] = useState<number>(-1);
  const [startupChannelNum, setStartupChannelNum] = useState<number | null>(() => {
    try {
      const raw = localStorage.getItem('ashika.studio.startupChannel');
      const n = raw ? parseInt(raw, 10) : NaN;
      return Number.isFinite(n) && n >= 1 ? n : null;
    } catch {
      return null;
    }
  });
  type ReminderItem = { tvgId: string; channelName: string; title: string; startSec: number; notified?: boolean };
  const [reminders, setReminders] = useState<ReminderItem[]>(() => {
    try {
      const raw = localStorage.getItem('ashika.studio.reminders');
      const parsed = raw ? (JSON.parse(raw) as ReminderItem[]) : [];
      const nowSec = Math.floor(Date.now() / 1000);
      return Array.isArray(parsed) ? parsed.filter((r) => r && r.startSec && nowSec - r.startSec <= 600) : [];
    } catch {
      return [];
    }
  });
  const [activeReminder, setActiveReminder] = useState<ReminderItem | null>(null);
  const surfTimerRef = useRef<number | null>(null);
  const freezeLastTimeRef = useRef<number>(-1);
  const freezeStallTicksRef = useRef<number>(0);

  // Features 1-11: Speed-Dials, Customizer, Radar, Per-Channel Prefs, Mirror Pre-check, Ad-Break, Dual-PiP, Alarms & Night Mode, Pre-warming, Backup
  const [speedDials, setSpeedDials] = useState<Record<string, string>>(() => {
    try {
      const raw = localStorage.getItem('ashika.studio.speedDials');
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });
  const [hiddenChannels, setHiddenChannels] = useState<Record<string, boolean>>(() => {
    try {
      const raw = localStorage.getItem('ashika.studio.hiddenChannels');
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });
  const [customNames, setCustomNames] = useState<Record<string, string>>(() => {
    try {
      const raw = localStorage.getItem('ashika.studio.customNames');
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });
  const [customTopList, setCustomTopList] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('ashika.studio.customTopList');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const [showMyTopOnly, setShowMyTopOnly] = useState(false);
  const [showHiddenMode, setShowHiddenMode] = useState(false);
  const [chPrefsEnabled, setChPrefsEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem('ashika.studio.chPrefsEnabled') !== '0';
    } catch {
      return true;
    }
  });
  const [chPrefsMap, setChPrefsMap] = useState<Record<string, { vol: number; aspect: number }>>(() => {
    try {
      const raw = localStorage.getItem('ashika.studio.chPrefs');
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });
  const [adBreakMode, setAdBreakMode] = useState<0 | 1 | 2 | 3>(0);
  const [adBreakLeftSec, setAdBreakLeftSec] = useState(0);
  const [adBreakOriginIdx, setAdBreakOriginIdx] = useState<number | null>(null);
  const adBreakWasMutedRef = useRef(false);

  const [dualPipIdx, setDualPipIdx] = useState<number | null>(null);
  const dualPipVideoRef = useRef<HTMLVideoElement | null>(null);
  const dualPipHlsRef = useRef<Hls | null>(null);

  type AlarmItem = { id: string; hhmm: string; chIdx: number; label: string; enabled: boolean };
  const [alarms, setAlarms] = useState<AlarmItem[]>(() => {
    try {
      const raw = localStorage.getItem('ashika.studio.alarms');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const lastAlarmKeyRef = useRef('');
  const [newAlarmTime, setNewAlarmTime] = useState('20:00');
  type NightCfg = { enabled: boolean; start: string; end: string; maxVol: number };
  const [nightCfg, setNightCfg] = useState<NightCfg>(() => {
    try {
      const raw = localStorage.getItem('ashika.studio.nightMode');
      return raw ? JSON.parse(raw) : { enabled: false, start: '23:00', end: '06:00', maxVol: 35 };
    } catch {
      return { enabled: false, start: '23:00', end: '06:00', maxVol: 35 };
    }
  });
  const [nightAppliedNow, setNightAppliedNow] = useState(false);
  const [favMirrorStatus, setFavMirrorStatus] = useState('Idle');
  const [prewarmedCount, setPrewarmedCount] = useState(0);
  const prewarmedUrlsRef = useRef<string[]>([]);
  const [showToolsModal, setShowToolsModal] = useState(false);
  const [renameDraft, setRenameDraft] = useState('');
  const backupInputRef = useRef<HTMLInputElement | null>(null);

  // Anti-Buffer Guard, Stats HUD, Clock/Burn-In, Audio Normalizer, Share QR, Snapshots, Storage Inspector, Ticker & Themes
  const [antiBufferEnabled, setAntiBufferEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem('ashika.studio.antiBuffer') !== '0';
    } catch {
      return true;
    }
  });
  const [liveGuardEnabled, setLiveGuardEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem('ashika.studio.liveGuard') !== '0';
    } catch {
      return true;
    }
  });
  const [statsHudOpen, setStatsHudOpen] = useState(false);
  const [statsInfo, setStatsInfo] = useState({
    res: '—',
    bitrate: 'Auto',
    bufAhead: '0.0s',
    lag: '—',
    drops: 0,
    recoveries: 0,
  });
  const recoveryCountRef = useRef(0);
  const stallEventsRef = useRef<number[]>([]);
  const autoStepDownTriedRef = useRef(false);
  const consecFailRef = useRef<Record<string, number>>({});

  const [cornerClockEnabled, setCornerClockEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem('ashika.studio.cornerClock') !== '0';
    } catch {
      return true;
    }
  });
  const [clockText, setClockText] = useState(() =>
    new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  );
  const [screenOffDriftStep, setScreenOffDriftStep] = useState(0);
  const idlePauseSinceRef = useRef<number>(0);

  const [audioNormEnabled, setAudioNormEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem('ashika.studio.audioNorm') === '1';
    } catch {
      return false;
    }
  });
  const [voiceBoostEnabled, setVoiceBoostEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem('ashika.studio.voiceBoost') === '1';
    } catch {
      return false;
    }
  });
  const [audioNodeStatus, setAudioNodeStatus] = useState('Standard');
  const audioCtxRef = useRef<AudioContext | null>(null);
  const audioSrcRef = useRef<MediaElementAudioSourceNode | null>(null);
  const compressorRef = useRef<DynamicsCompressorNode | null>(null);
  const voiceFilterRef = useRef<BiquadFilterNode | null>(null);

  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);

  const [channelSnaps, setChannelSnaps] = useState<Record<string, { dataUrl: string; ts: number }>>(() => {
    try {
      const raw = localStorage.getItem('ashika.studio.snapshots');
      const parsed = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  });

  const [tickerEnabled, setTickerEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem('ashika.studio.ticker') !== '0';
    } catch {
      return true;
    }
  });

  type ThemePreset = 'crimson' | 'oled' | 'emerald' | 'gold';
  const [themePreset, setThemePreset] = useState<ThemePreset>(() => {
    try {
      const v = localStorage.getItem('ashika.studio.theme');
      return v === 'oled' || v === 'emerald' || v === 'gold' ? v : 'crimson';
    } catch {
      return 'crimson';
    }
  });
  const themeAccent =
    themePreset === 'emerald'
      ? '#10b981'
      : themePreset === 'gold'
      ? '#d5a34a'
      : themePreset === 'oled'
      ? '#e11d48'
      : '#d81f56';
  const [storageStats, setStorageStats] = useState({ totalKb: 0, keys: 0, snaps: 0 });

  // Anti-Buffer Guard, Stats HUD, Clock/Burn-In, Audio Normalizer, Share QR, Snapshots, Storage Inspector, Ticker & Themes
  const [antiBufferEnabled, setAntiBufferEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem('ashika.studio.antiBuffer') !== '0';
    } catch {
      return true;
    }
  });
  const [liveGuardEnabled, setLiveGuardEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem('ashika.studio.liveGuard') !== '0';
    } catch {
      return true;
    }
  });
  const [statsHudOpen, setStatsHudOpen] = useState(false);
  const [statsInfo, setStatsInfo] = useState({
    res: '—',
    bitrate: 'Auto',
    bufAhead: '0.0s',
    lag: '—',
    drops: 0,
    recoveries: 0,
  });
  const recoveryCountRef = useRef(0);
  const stallEventsRef = useRef<number[]>([]);
  const autoStepDownTriedRef = useRef(false);
  const consecFailRef = useRef<Record<string, number>>({});

  const [cornerClockEnabled, setCornerClockEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem('ashika.studio.cornerClock') !== '0';
    } catch {
      return true;
    }
  });
  const [clockText, setClockText] = useState(() =>
    new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  );
  const [screenOffDriftStep, setScreenOffDriftStep] = useState(0);
  const idlePauseSinceRef = useRef<number>(0);

  const [audioNormEnabled, setAudioNormEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem('ashika.studio.audioNorm') === '1';
    } catch {
      return false;
    }
  });
  const [voiceBoostEnabled, setVoiceBoostEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem('ashika.studio.voiceBoost') === '1';
    } catch {
      return false;
    }
  });
  const [audioNodeStatus, setAudioNodeStatus] = useState('Standard');
  const audioCtxRef = useRef<AudioContext | null>(null);
  const audioSrcRef = useRef<MediaElementAudioSourceNode | null>(null);
  const compressorRef = useRef<DynamicsCompressorNode | null>(null);
  const voiceFilterRef = useRef<BiquadFilterNode | null>(null);

  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);

  const [channelSnaps, setChannelSnaps] = useState<Record<string, { dataUrl: string; ts: number }>>(() => {
    try {
      const raw = localStorage.getItem('ashika.studio.snapshots');
      const parsed = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  });

  const [tickerEnabled, setTickerEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem('ashika.studio.ticker') !== '0';
    } catch {
      return true;
    }
  });

  type ThemePreset = 'crimson' | 'oled' | 'emerald' | 'gold';
  const [themePreset, setThemePreset] = useState<ThemePreset>(() => {
    try {
      const v = localStorage.getItem('ashika.studio.theme');
      return v === 'oled' || v === 'emerald' || v === 'gold' ? v : 'crimson';
    } catch {
      return 'crimson';
    }
  });
  const themeAccent =
    themePreset === 'emerald'
      ? '#10b981'
      : themePreset === 'gold'
      ? '#d5a34a'
      : themePreset === 'oled'
      ? '#e11d48'
      : '#d81f56';
  const [storageStats, setStorageStats] = useState({ totalKb: 0, keys: 0, snaps: 0 });

  const [digitBuffer, setDigitBuffer] = useState('');
  const digitTimerRef = useRef<number | null>(null);

  const [countdownNextIdx, setCountdownNextIdx] = useState<number | null>(null);
  const [countdownSec, setCountdownSec] = useState<number>(10);

  const [sleepMinutes, setSleepMinutes] = useState<number>(0);
  const [sleepLeftSec, setSleepLeftSec] = useState<number>(0);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const ytIframeRef = useRef<HTMLIFrameElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);
  const subCacheRef = useRef<Record<string, SubtitleCue[]>>({});

  const [subCues, setSubCues] = useState<SubtitleCue[]>([]);
  const [subLabel, setSubLabel] = useState('');
  const [subSelectedUrl, setSubSelectedUrl] = useState('');
  const [subEnabled, setSubEnabled] = useState(true);
  const [subOffsetSec, setSubOffsetSec] = useState(0);
  const [subOffsetsMap, setSubOffsetsMap] = useState<Record<string, number>>(() => {
    try {
      const raw = localStorage.getItem(SUB_OFFSETS_KEY);
      return raw ? (JSON.parse(raw) as Record<string, number>) : {};
    } catch {
      return {};
    }
  });
  const [subLoading, setSubLoading] = useState(false);
  const [subError, setSubError] = useState('');
  const [ytCurrentSec, setYtCurrentSec] = useState(0);
  const [ytDurationSec, setYtDurationSec] = useState(0);
  const [ytVolume, setYtVolume] = useState(100);
  const [ytGotApi, setYtGotApi] = useState(false);
  const [subManualRunning, setSubManualRunning] = useState(false);
  const isSeekingRef = useRef(false);
  const ytGotApiRef = useRef(false);

  const currentEpisodes = seriesPack === 's2' && s2Episodes.length > 0 ? s2Episodes : episodes;
  const isS2Pack = seriesPack === 's2' && s2Episodes.length > 0;
  const progressKey = (num: number) => (isS2Pack ? `s2-${num}` : String(num));

  const normalizeChannelKey = (name: string) =>
    String(name || '')
      .toLowerCase()
      .replace(/\([^)]*\)|\[[^\]]*\]/g, ' ')
      .replace(/\b(hd|fhd|sd|4k|uhd|backup|bdix|alt|mirror|server|live|tv|channel)\b/g, ' ')
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();

  const mirrorMap = useMemo(() => {
    const map: Record<string, Array<{ idx: number; url: string; group: string }>> = {};
    channels.forEach((ch, idx) => {
      if (!ch.url || isYouTubeUrl(ch.url)) return;
      const k = normalizeChannelKey(ch.name);
      if (!k) return;
      if (!map[k]) map[k] = [];
      if (!map[k].some((m) => m.url === ch.url)) {
        map[k].push({ idx, url: ch.url, group: ch.group || 'Live' });
      }
    });
    Object.values(map).forEach((arr) =>
      arr.sort((a, b) => {
        const ab = /backup|review/i.test(a.group) ? 1 : 0;
        const bb = /backup|review/i.test(b.group) ? 1 : 0;
        return ab !== bb ? ab - bb : a.idx - b.idx;
      })
    );
    return map;
  }, [channels]);

  const getMirrors = (ch: ChannelItem | null) => {
    if (!ch) return [];
    const k = normalizeChannelKey(ch.name);
    return k && mirrorMap[k] && mirrorMap[k].length > 1 ? mirrorMap[k] : [];
  };

  const displayChName = (ch: ChannelItem | null) => {
    if (!ch) return '';
    return customNames[stripQuery(ch.url)] || ch.name;
  };
  const isLiveEventShow = (title?: string | null) => Boolean(title && LIVE_EVENT_RE.test(title));

  const getChannelEpg = (tvgId: string) => {
    if (!tvgId || !bdixEpg[tvgId]) return { now: null, next: null, pct: 0 };
    const nowSec = Math.floor(Date.now() / 1000);
    const items = bdixEpg[tvgId];
    for (let i = 0; i < items.length; i++) {
      const [start, stop, title] = items[i];
      if (start <= nowSec && stop > nowSec) {
        const pct = Math.max(2, Math.min(100, Math.round(((nowSec - start) / (stop - start)) * 100)));
        const nextItem = items[i + 1] ? { start: items[i + 1][0], stop: items[i + 1][1], title: items[i + 1][2] } : null;
        return { now: { start, stop, title }, next: nextItem, pct };
      }
      if (start > nowSec) {
        return { now: null, next: { start, stop, title }, pct: 0 };
      }
    }
    return { now: null, next: null, pct: 0 };
  };

  const activeEpisode =
    sidebarMode === 'episodes' && selectedEpIdx >= 0 ? currentEpisodes[selectedEpIdx] || null : null;
  const activeChannel = sidebarMode === 'iptv' && selectedChIdx >= 0 ? channels[selectedChIdx] || null : null;
  const activeMirrors = useMemo(() => getMirrors(activeChannel), [activeChannel, mirrorMap]);
  const safeMirrorIdx = activeMirrors.length > 0 ? activeMirrorIdx % activeMirrors.length : 0;
  const activeUrl =
    activeEpisode?.streamUrl ||
    (activeMirrors.length > 0 ? activeMirrors[safeMirrorIdx].url : activeChannel?.url) ||
    '';
  const activeChEpg = activeChannel ? getChannelEpg(activeChannel.tvgId) : { now: null, next: null, pct: 0 };
  const isYouTubeStream = isYouTubeUrl(activeUrl);
  const subOffsetKey = activeEpisode
    ? `${isS2Pack ? 's2' : 's1'}-${activeEpisode.number}-${subSelectedUrl || activeEpisode.subtitleUrl || 'none'}`
    : '';
  const activeYtEmbedUrl = useMemo(() => {
    if (!isYouTubeStream) return '';
    const origin =
      typeof window !== 'undefined' && /^https?:\/\//i.test(window.location.origin)
        ? window.location.origin
        : undefined;
    return resolveYouTubeEmbedUrl(activeUrl, {
      origin,
      hideCc: Boolean(activeEpisode?.subtitleUrl),
    });
  }, [activeUrl, isYouTubeStream, activeEpisode?.subtitleUrl]);

  const activeTitle = activeEpisode?.title || displayChName(activeChannel) || 'Select a channel';
  const activeSubtitle = activeEpisode
    ? isYouTubeStream
      ? `Salahuddin Ayyubi · Season 2 YouTube${activeEpisode.subtitleLabel ? ` · ${activeEpisode.subtitleLabel}` : ''}`
      : 'Salahuddin Ayyubi · Direct HLS'
    : activeChannel
    ? [
        activeChEpg.now ? `Now: ${activeChEpg.now.title}` : activeChannel.group || 'IPTV Channel',
        activeChEpg.next ? `Next: ${activeChEpg.next.title}` : '',
        activeMirrors.length > 1 ? `${safeMirrorIdx + 1}/${activeMirrors.length} sources` : '',
      ]
        .filter(Boolean)
        .join(' · ')
    : `${channels.length} live HLS channels · ${Object.keys(bdixEpg).length} with 24h EPG`;

  const groupCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    channels.forEach((ch) => {
      const g = ch.group || 'Other';
      counts[g] = (counts[g] || 0) + 1;
    });
    return counts;
  }, [channels]);

  const groups = useMemo(() => {
    return Object.keys(groupCounts).sort((a, b) => {
      const ab = /backup|review/i.test(a) ? 1 : 0;
      const bb = /backup|review/i.test(b) ? 1 : 0;
      if (ab !== bb) return ab - bb;
      if (a === 'Bangladesh') return -1;
      if (b === 'Bangladesh') return 1;
      return groupCounts[b] - groupCounts[a];
    });
  }, [groupCounts]);

  const filteredEpisodes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return currentEpisodes
      .map((ep, idx) => ({ ep, idx }))
      .filter(({ ep }) => !q || ep.title.toLowerCase().includes(q) || String(ep.number).includes(q));
  }, [currentEpisodes, search]);

  const filteredChannels = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (showMyTopOnly) {
      const items: Array<{ ch: ChannelItem; idx: number }> = [];
      for (const topKey of customTopList) {
        const idx = channels.findIndex((c) => stripQuery(c.url) === topKey);
        if (idx >= 0) {
          const ch = channels[idx];
          if (!q || displayChName(ch).toLowerCase().includes(q) || ch.name.toLowerCase().includes(q)) {
            items.push({ ch, idx });
          }
        }
      }
      return items;
    }
    if (onlyRecent) {
      const items: Array<{ ch: ChannelItem; idx: number }> = [];
      for (const rKey of recentUrls) {
        const idx = channels.findIndex((c) => stripQuery(c.url) === rKey);
        if (idx >= 0) {
          const ch = channels[idx];
          if (!q || displayChName(ch).toLowerCase().includes(q)) items.push({ ch, idx });
        }
      }
      return items;
    }
    const base = channels
      .map((ch, idx) => ({ ch, idx }))
      .filter(({ ch }) => {
        const k = stripQuery(ch.url);
        if (!showHiddenMode && hiddenChannels[k]) return false;
        if (onlyFavorites && !favorites[k]) return false;
        if (groupFilter === '__radar') {
          const epg = getChannelEpg(ch.tvgId);
          if (!isLiveEventShow(epg.now?.title) && !isLiveEventShow(epg.next?.title)) return false;
        } else if (groupFilter === '__epg') {
          const epg = getChannelEpg(ch.tvgId);
          if (!epg.now && !epg.next) return false;
        } else if (groupFilter === '__mirrored') {
          if (getMirrors(ch).length < 2) return false;
        } else if (groupFilter && (ch.group || 'Other') !== groupFilter) {
          return false;
        }
        const dName = displayChName(ch).toLowerCase();
        if (q && !dName.includes(q) && !ch.name.toLowerCase().includes(q)) return false;
        return true;
      });
    if (favFirstMode && !onlyFavorites) {
      return [...base].sort((a, b) => {
        const fa = favorites[stripQuery(a.ch.url)] ? 1 : 0;
        const fb = favorites[stripQuery(b.ch.url)] ? 1 : 0;
        if (fa !== fb) return fb - fa;
        return a.idx - b.idx;
      });
    }
    return base;
  }, [
    channels,
    search,
    onlyFavorites,
    onlyRecent,
    recentUrls,
    groupFilter,
    favorites,
    favFirstMode,
    showMyTopOnly,
    customTopList,
    showHiddenMode,
    hiddenChannels,
    customNames,
    bdixEpg,
  ]);

  const CHANNEL_PAGE_SIZE = 80;
  const totalChannelPages = Math.max(1, Math.ceil(filteredChannels.length / CHANNEL_PAGE_SIZE));
  const safeChannelPage = Math.min(channelPage, totalChannelPages - 1);
  const pagedChannels = useMemo(
    () =>
      filteredChannels.slice(
        safeChannelPage * CHANNEL_PAGE_SIZE,
        (safeChannelPage + 1) * CHANNEL_PAGE_SIZE
      ),
    [filteredChannels, safeChannelPage]
  );

  function saveChannelPref(ch: ChannelItem | null, volPctVal: number, aspIdxVal: number) {
    if (!chPrefsEnabled || !ch) return;
    const key = stripQuery(ch.url);
    setChPrefsMap((prev) => {
      const next = { ...prev, [key]: { vol: volPctVal, aspect: aspIdxVal } };
      try {
        localStorage.setItem('ashika.studio.chPrefs', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }

  function prewarmNeighbors(idx: number) {
    const candidates = [idx + 1, idx - 1, prevChIdxRef.current].filter(
      (i) => i >= 0 && i < channels.length && i !== idx
    );
    for (const ci of candidates) {
      const u = channels[ci]?.url;
      if (!u || isYouTubeUrl(u) || isIncompatibleStream(u)) continue;
      if (prewarmedUrlsRef.current.includes(u)) continue;
      prewarmedUrlsRef.current = [...prewarmedUrlsRef.current, u].slice(-12);
      setPrewarmedCount(prewarmedUrlsRef.current.length);
      fetch(u, { method: 'GET', mode: 'no-cors' }).catch(() => {});
    }
  }

  function captureChannelSnapshot(ch: ChannelItem | null) {
    if (!ch || isYouTubeUrl(ch.url)) return;
    const v = videoRef.current;
    if (!v || v.readyState < 2 || !v.videoWidth || !v.videoHeight) return;
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 160;
      canvas.height = 90;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(v, 0, 0, 160, 90);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.6);
      const key = stripQuery(ch.url);
      setChannelSnaps((prev) => {
        const next: Record<string, { dataUrl: string; ts: number }> = { ...prev, [key]: { dataUrl, ts: Date.now() } };
        const keys = Object.keys(next);
        if (keys.length > 18) {
          keys
            .sort((a, b) => (next[a]?.ts || 0) - (next[b]?.ts || 0))
            .slice(0, keys.length - 18)
            .forEach((oldK) => delete next[oldK]);
        }
        try {
          localStorage.setItem('ashika.studio.snapshots', JSON.stringify(next));
        } catch {
          // ignore storage quota
        }
        return next;
      });
    } catch {
      // CORS-tainted stream without Access-Control-Allow-Origin — skip cleanly
    }
  }

  function selectChannel(idx: number) {
    if (activeChannel && idx !== selectedChIdx) {
      captureChannelSnapshot(activeChannel);
    }
    if (idx !== selectedChIdx && selectedChIdx >= 0) {
      prevChIdxRef.current = selectedChIdx;
    }
    const ch = channels[idx];
    setSelectedChIdx(idx);
    setActiveMirrorIdx(0);
    setRenameDraft(ch ? displayChName(ch) : '');
    if (ch && chPrefsEnabled) {
      const saved = chPrefsMap[stripQuery(ch.url)];
      if (saved) {
        if (typeof saved.aspect === 'number' && saved.aspect >= 0 && saved.aspect < ASPECT_MODES.length) {
          setAspectIndex(saved.aspect);
        }
        if (typeof saved.vol === 'number' && Number.isFinite(saved.vol) && videoRef.current) {
          const clamped = Math.max(0, Math.min(100, saved.vol));
          videoRef.current.volume = clamped / 100;
          setVolumePct(clamped);
        }
      }
    }
    window.setTimeout(() => prewarmNeighbors(idx), 800);
    if (ch?.url) {
      const key = stripQuery(ch.url);
      setRecentUrls((prev) => {
        const next = [key, ...prev.filter((x) => x !== key)].slice(0, 15);
        try {
          localStorage.setItem('ashika.studio.recentChannels', JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });
    }
  }

  const healthyCount = useMemo(
    () => Object.values(healthMap).filter((h) => h.ok).length,
    [healthMap]
  );
  const checkedCount = Object.keys(healthMap).length;
  const s2SubCount = useMemo(
    () => s2Episodes.filter((ep) => Boolean(ep.subtitleUrl)).length,
    [s2Episodes]
  );

  const resumeCandidate = useMemo((): { idx: number; ep: EpisodeRecord; time: number } | null => {
    if (isS2Pack) return null;
    for (let idx = currentEpisodes.length - 1; idx >= 0; idx--) {
      const ep = currentEpisodes[idx];
      const p = progressMap[progressKey(ep.number)];
      if (p && !p.watched && p.time >= 15) {
        return { idx, ep, time: p.time };
      }
    }
    return null;
  }, [currentEpisodes, progressMap, isS2Pack]);

  const firstDialogueCue = useMemo(() => findFirstDialogueCue(subCues), [subCues]);

  const activeSubtitleCueText = useMemo(() => {
    if (!subEnabled || !subCues.length) return '';
    const baseTime = isYouTubeStream ? ytCurrentSec : currentTime;
    const t = baseTime + subOffsetSec;
    if (t < 0) return '';
    for (let i = 0; i < subCues.length; i++) {
      const cue = subCues[i];
      if (t >= cue.start && t <= cue.end) return cue.text;
    }
    return '';
  }, [subEnabled, subCues, isYouTubeStream, ytCurrentSec, currentTime, subOffsetSec]);

  function updateSubOffset(nextSec: number, persistKey?: string) {
    const clamped = Math.max(-14400, Math.min(14400, Math.round(nextSec)));
    setSubOffsetSec(clamped);
    const key = persistKey ?? subOffsetKey;
    if (key) {
      setSubOffsetsMap((prev) => {
        const next = { ...prev, [key]: clamped };
        try {
          localStorage.setItem(SUB_OFFSETS_KEY, JSON.stringify(next));
        } catch {
          // ignore storage errors
        }
        return next;
      });
    }
  }

  function syncToFirstDialogue() {
    if (!firstDialogueCue) return;
    const baseTime = isYouTubeStream ? ytCurrentSec : currentTime;
    const nextOffset = firstDialogueCue.start - baseTime;
    updateSubOffset(nextOffset);
    setStatusMessage(
      `Synced first Bangla line (${formatTime(firstDialogueCue.start)}) to ${formatTime(baseTime)}.`
    );
  }

  function sendYtCommand(func: string, args: unknown[] = []) {
    try {
      ytIframeRef.current?.contentWindow?.postMessage(
        JSON.stringify({ event: 'command', func, args }),
        '*'
      );
    } catch {
      // ignore cross-origin issues
    }
  }

  function sendYtHandshake() {
    try {
      const cw = ytIframeRef.current?.contentWindow;
      if (!cw) return;
      cw.postMessage(JSON.stringify({ event: 'listening', id: 1, channel: 'widget' }), '*');
      cw.postMessage(
        JSON.stringify({ event: 'command', func: 'addEventListener', args: ['onStateChange'] }),
        '*'
      );
    } catch {
      // ignore cross-origin issues
    }
  }

  async function loadBanglaSubtitle(url: string, label: string) {
    setSubSelectedUrl(url);
    setSubError('');
    if (!url) {
      setSubCues([]);
      setSubLabel('');
      return;
    }
    if (subCacheRef.current[url]) {
      setSubCues(subCacheRef.current[url]);
      setSubLabel(label);
      return;
    }
    setSubLoading(true);
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const text = await res.text();
      const parsed = parseSubtitles(text);
      subCacheRef.current[url] = parsed;
      setSubCues(parsed);
      setSubLabel(label);
      if (!parsed.length) setSubError('Subtitle file has no cues.');
    } catch (err) {
      setSubCues([]);
      setSubLabel(label);
      setSubError(err instanceof Error ? err.message : 'Failed to load subtitle');
    } finally {
      setSubLoading(false);
    }
  }

  function startSource(url: string, title: string) {
    const video = videoRef.current;
    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    if (!url || isYouTubeUrl(url)) {
      if (video) {
        video.pause();
        video.removeAttribute('src');
        video.load();
      }
      setIsPlaying(Boolean(url && isYouTubeUrl(url)));
      setCurrentTime(0);
      setDuration(0);
      if (url && isYouTubeUrl(url)) {
        setStatusMessage(`Playing YouTube: ${title}`);
      }
      return;
    }

    if (!video) return;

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
    setAudioTracks([]);
    setAudioTrackIdx(0);
    setSubtitleTracks([]);
    setSubtitleTrackIdx(-1);
    autoStepDownTriedRef.current = false;
    stallEventsRef.current = [];
    const isHls = /\.m3u8(?:$|[?#])/i.test(url);

    const jumpOverGapIfAny = (v: HTMLVideoElement) => {
      try {
        const t = v.currentTime || 0;
        const buf = v.buffered;
        for (let i = 0; i < buf.length; i++) {
          const rStart = buf.start(i);
          const rEnd = buf.end(i);
          if (rStart > t + 0.05 && rStart - t < 4.5 && rEnd > rStart + 0.25) {
            v.currentTime = rStart + 0.08;
            recoveryCountRef.current += 1;
            return true;
          }
        }
      } catch {
        // ignore seek bounds
      }
      return false;
    };

    if (isHls && Hls.isSupported()) {
      const hls = new Hls(
        antiBufferEnabled
          ? {
              enableWorker: true,
              lowLatencyMode: false,
              maxBufferLength: 45,
              maxMaxBufferLength: 90,
              maxBufferHole: 0.8,
              highBufferWatchdogPeriod: 2,
              nudgeOffset: 0.15,
              nudgeMaxRetry: 6,
              fragLoadingMaxRetry: 8,
              fragLoadingRetryDelay: 700,
              manifestLoadingMaxRetry: 5,
              levelLoadingMaxRetry: 5,
              liveSyncDurationCount: 4,
              liveMaxLatencyDurationCount: 10,
              backBufferLength: 20,
            }
          : { enableWorker: true, lowLatencyMode: false }
      );
      hlsRef.current = hls;
      hls.loadSource(url);
      hls.attachMedia(video);
      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        reconnectCountRef.current = 0;
        video.playbackRate = playbackSpeed;
        setAudioTracks(
          (hls.audioTracks || []).map((t, i) => ({
            id: t.id ?? i,
            label: t.name || t.lang || `Audio ${i + 1}`,
          }))
        );
        setAudioTrackIdx(hls.audioTrack >= 0 ? hls.audioTrack : 0);
        setSubtitleTracks(
          (hls.subtitleTracks || []).map((t, i) => ({
            id: t.id ?? i,
            label: t.name || t.lang || `CC ${i + 1}`,
          }))
        );
        setSubtitleTrackIdx(hls.subtitleTrack);
        video.play().catch(() => {
          setStatusMessage(`Ready: press Play to start ${title}.`);
        });
      });
      hls.on(Hls.Events.AUDIO_TRACKS_UPDATED, () => {
        setAudioTracks(
          (hls.audioTracks || []).map((t, i) => ({
            id: t.id ?? i,
            label: t.name || t.lang || `Audio ${i + 1}`,
          }))
        );
      });
      hls.on(Hls.Events.SUBTITLE_TRACKS_UPDATED, () => {
        setSubtitleTracks(
          (hls.subtitleTracks || []).map((t, i) => ({
            id: t.id ?? i,
            label: t.name || t.lang || `CC ${i + 1}`,
          }))
        );
      });
      hls.on(Hls.Events.ERROR, (_event, data) => {
        if (!data.fatal) {
          if (
            antiBufferEnabled &&
            (data.details === Hls.ErrorDetails.BUFFER_STALLED_ERROR ||
              data.details === Hls.ErrorDetails.BUFFER_NUDGE_ON_STALL)
          ) {
            jumpOverGapIfAny(video);
            const now = Date.now();
            stallEventsRef.current = [...stallEventsRef.current.filter((t) => now - t < 45000), now];
            if (stallEventsRef.current.length >= 2 && !autoStepDownTriedRef.current && hls.levels.length > 1) {
              autoStepDownTriedRef.current = true;
              hls.nextAutoLevel = 0;
              hls.currentLevel = 0;
              recoveryCountRef.current += 1;
              setStatusMessage(`Anti-Buffer: switched ${title} to smoother quality level.`);
            }
          }
          return;
        }
        if (data.type === Hls.ErrorTypes.MEDIA_ERROR && reconnectCountRef.current < 2) {
          reconnectCountRef.current += 1;
          recoveryCountRef.current += 1;
          hls.recoverMediaError();
          return;
        }
        if (reconnectCountRef.current < 3) {
          reconnectCountRef.current += 1;
          const attempt = reconnectCountRef.current;
          setStatusMessage(`Stream interrupted. Reconnecting (${attempt}/3)…`);
          if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current);
          reconnectTimerRef.current = window.setTimeout(() => {
            startSource(url, title);
          }, attempt * 1500);
        } else {
          const chKey = stripQuery(url);
          consecFailRef.current[chKey] = (consecFailRef.current[chKey] || 0) + 1;
          setStatusMessage(
            consecFailRef.current[chKey] >= 3
              ? 'Stream offline (auto-flagged after 3 failures). Try a backup source.'
              : 'Stream error after 3 retries. Click Refresh HLS tokens or open the provider page.'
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
    setYtCurrentSec(0);
    setYtDurationSec(0);
    setYtGotApi(false);
    ytGotApiRef.current = false;
    setSubManualRunning(false);
    const key = activeEpisode
      ? `${isS2Pack ? 's2' : 's1'}-${activeEpisode.number}-${activeEpisode.subtitleUrl || 'none'}`
      : '';
    const savedOffset = key && typeof subOffsetsMap[key] === 'number' ? subOffsetsMap[key] : 0;
    setSubOffsetSec(savedOffset);
    if (activeEpisode?.subtitleUrl) {
      loadBanglaSubtitle(activeEpisode.subtitleUrl, activeEpisode.subtitleLabel || `Bangla EP ${activeEpisode.number}`);
    } else if (!isYouTubeStream) {
      setSubCues([]);
      setSubLabel('');
      setSubSelectedUrl('');
      setSubError('');
    }
    startSource(activeUrl, activeTitle);
    return () => {
      if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current);
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
    };
  }, [activeUrl, activeTitle, activeEpisode?.subtitleUrl]);

  // YouTube iframe postMessage time/duration/state sync
  useEffect(() => {
    if (!isYouTubeStream) return;
    const onMessage = (e: MessageEvent) => {
      if (!e.origin || !/youtube(-nocookie)?\.com/i.test(e.origin)) return;
      let data: unknown = e.data;
      if (typeof data === 'string') {
        try {
          data = JSON.parse(data);
        } catch {
          return;
        }
      }
      if (!data || typeof data !== 'object') return;
      const msg = data as {
        event?: string;
        info?: {
          currentTime?: number;
          duration?: number;
          playerState?: number;
          muted?: boolean;
          volume?: number;
        };
      };
      if ((msg.event === 'infoDelivery' || msg.event === 'initialDelivery') && msg.info) {
        if (typeof msg.info.duration === 'number' && Number.isFinite(msg.info.duration) && msg.info.duration > 0) {
          setYtDurationSec(msg.info.duration);
          setDuration(msg.info.duration);
        }
        if (typeof msg.info.currentTime === 'number' && Number.isFinite(msg.info.currentTime)) {
          if (!isSeekingRef.current) {
            setYtCurrentSec(msg.info.currentTime);
            setCurrentTime(msg.info.currentTime);
          }
          if (!ytGotApiRef.current) {
            ytGotApiRef.current = true;
            setYtGotApi(true);
            setSubManualRunning(false);
          }
        }
        if (typeof msg.info.playerState === 'number') {
          setIsPlaying(msg.info.playerState === 1);
          if (msg.info.playerState === 1) {
            setStatusMessage(`Playing YouTube: ${activeTitle}`);
          } else if (msg.info.playerState === 2) {
            setStatusMessage(`Paused: ${activeTitle}`);
          } else if (msg.info.playerState === 0 && autoNext && sidebarMode === 'episodes' && selectedEpIdx < currentEpisodes.length - 1) {
            setCountdownSec(10);
            setCountdownNextIdx(selectedEpIdx + 1);
          }
        }
        if (typeof msg.info.muted === 'boolean') {
          setIsMuted(msg.info.muted);
        }
        if (typeof msg.info.volume === 'number' && Number.isFinite(msg.info.volume)) {
          setYtVolume(msg.info.volume);
        }
      } else if (msg.event === 'onReady') {
        sendYtHandshake();
        sendYtCommand('setPlaybackRate', [playbackSpeed]);
      }
    };
    window.addEventListener('message', onMessage);
    sendYtHandshake();
    const pingTimer = window.setInterval(() => {
      if (!ytGotApiRef.current) sendYtHandshake();
    }, 1000);
    return () => {
      window.removeEventListener('message', onMessage);
      window.clearInterval(pingTimer);
    };
  }, [isYouTubeStream, activeYtEmbedUrl, activeTitle, autoNext, sidebarMode, selectedEpIdx, currentEpisodes.length]);

  // Manual subtitle clock fallback when YouTube doesn't emit infoDelivery
  useEffect(() => {
    if (!subManualRunning || ytGotApi || !isYouTubeStream) return;
    const id = window.setInterval(() => {
      setYtCurrentSec((prev) => prev + 0.5);
    }, 500);
    return () => window.clearInterval(id);
  }, [subManualRunning, ytGotApi, isYouTubeStream]);

  useEffect(() => {
    if (isYouTubeStream) {
      sendYtCommand('setPlaybackRate', [playbackSpeed]);
    } else if (videoRef.current) {
      videoRef.current.playbackRate = playbackSpeed;
    }
  }, [playbackSpeed, isYouTubeStream]);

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

  // v2.0.0 Quick Surf auto-hide (6s)
  useEffect(() => {
    if (!showLiveSurf) return;
    if (surfTimerRef.current) window.clearTimeout(surfTimerRef.current);
    surfTimerRef.current = window.setTimeout(() => setShowLiveSurf(false), 6000);
    return () => {
      if (surfTimerRef.current) window.clearTimeout(surfTimerRef.current);
    };
  }, [showLiveSurf]);

  // v2.0.0 Reminder poller (every 20s)
  useEffect(() => {
    const check = () => {
      const nowSec = Math.floor(Date.now() / 1000);
      setReminders((prev) => {
        if (!prev.length) return prev;
        let changed = false;
        const next: ReminderItem[] = [];
        for (const r of prev) {
          if (!r || !r.startSec || nowSec - r.startSec > 600) {
            changed = true;
            continue;
          }
          if (!r.notified && r.startSec - nowSec <= 60) {
            changed = true;
            const fired = { ...r, notified: true };
            setActiveReminder(fired);
            next.push(fired);
          } else {
            next.push(r);
          }
        }
        if (changed) {
          try {
            localStorage.setItem('ashika.studio.reminders', JSON.stringify(next));
          } catch {
            // ignore
          }
          return next;
        }
        return prev;
      });
    };
    check();
    const id = window.setInterval(check, 20000);
    return () => window.clearInterval(id);
  }, []);

  // Floating Clock, Burn-In Drift & Pause Idle Saver (15s tick)
  useEffect(() => {
    const tickClock = () => {
      setClockText(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
      if (screenOffMode) setScreenOffDriftStep((s) => (s + 1) % 6);
      const v = videoRef.current;
      if (v && v.paused && activeUrl && !isYouTubeStream && !screenOffMode) {
        if (!idlePauseSinceRef.current) idlePauseSinceRef.current = Date.now();
        else if (Date.now() - idlePauseSinceRef.current > 45000) {
          setScreenOffMode(true);
          setStatusMessage('Idle pause screen saver active — click anywhere to resume.');
        }
      } else {
        idlePauseSinceRef.current = 0;
      }
    };
    const id = window.setInterval(tickClock, 7000);
    return () => window.clearInterval(id);
  }, [screenOffMode, activeUrl, isYouTubeStream]);

  // Web Audio Loudness Normalizer & Dialogue Boost (CORS-guarded)
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    if (!audioNormEnabled && !voiceBoostEnabled) {
      setAudioNodeStatus('Standard');
      if (compressorRef.current) compressorRef.current.ratio.value = 1;
      if (voiceFilterRef.current) voiceFilterRef.current.gain.value = 0;
      return;
    }
    try {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      if (!audioCtxRef.current) audioCtxRef.current = new AC();
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      if (!audioSrcRef.current) {
        audioSrcRef.current = ctx.createMediaElementSource(v);
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -24;
        comp.knee.value = 28;
        comp.attack.value = 0.005;
        comp.release.value = 0.22;
        const eq = ctx.createBiquadFilter();
        eq.type = 'peaking';
        eq.frequency.value = 1900;
        eq.Q.value = 1.1;
        audioSrcRef.current.connect(comp);
        comp.connect(eq);
        eq.connect(ctx.destination);
        compressorRef.current = comp;
        voiceFilterRef.current = eq;
      }
      if (compressorRef.current) compressorRef.current.ratio.value = audioNormEnabled ? 8 : 1;
      if (voiceFilterRef.current) voiceFilterRef.current.gain.value = voiceBoostEnabled ? 6 : 0;
      setAudioNodeStatus(
        audioNormEnabled && voiceBoostEnabled
          ? 'Norm + Voice'
          : audioNormEnabled
          ? 'Normalized'
          : 'Voice +6dB'
      );
    } catch {
      setAudioNodeStatus('Stream Bypass (CORS)');
    }
  }, [audioNormEnabled, voiceBoostEnabled, activeUrl]);

  // Storage Inspector Summary helper
  function refreshStorageStats() {
    try {
      let bytes = 0;
      let keys = 0;
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k || !k.startsWith('ashika.')) continue;
        keys++;
        bytes += (k.length + (localStorage.getItem(k)?.length || 0)) * 2;
      }
      setStorageStats({
        totalKb: Math.max(1, Math.round(bytes / 1024)),
        keys,
        snaps: Object.keys(channelSnaps).length,
      });
    } catch {
      // ignore
    }
  }

  function compactStudioStorage() {
    try {
      setChannelSnaps((prev) => {
        const keys = Object.keys(prev).sort((a, b) => (prev[b]?.ts || 0) - (prev[a]?.ts || 0));
        const trimmed: Record<string, { dataUrl: string; ts: number }> = {};
        keys.slice(0, 6).forEach((k) => {
          trimmed[k] = prev[k];
        });
        localStorage.setItem('ashika.studio.snapshots', JSON.stringify(trimmed));
        return trimmed;
      });
      setRecentUrls((prev) => {
        const trimmed = prev.slice(0, 8);
        localStorage.setItem('ashika.studio.recentChannels', JSON.stringify(trimmed));
        return trimmed;
      });
      consecFailRef.current = {};
      window.setTimeout(refreshStorageStats, 50);
      setStatusMessage('Compacted studio storage & pruned stale caches.');
    } catch {
      // ignore
    }
  }

  useEffect(() => {
    if (showToolsModal) refreshStorageStats();
  }, [showToolsModal, channelSnaps]);

  // v2.0.0 Anti-Buffer 2s Watchdog (Gap-Skip, Bitrate Step-Down, Live-Edge Catch-Up & Stats HUD)
  useEffect(() => {
    freezeLastTimeRef.current = -1;
    freezeStallTicksRef.current = 0;
    const id = window.setInterval(() => {
      const v = videoRef.current;
      const hls = hlsRef.current;
      if (v && activeUrl && !isYouTubeStream) {
        let bufAhead = 0;
        try {
          for (let i = 0; i < v.buffered.length; i++) {
            if (v.buffered.start(i) <= v.currentTime + 0.2 && v.buffered.end(i) >= v.currentTime) {
              bufAhead = Math.max(0, v.buffered.end(i) - v.currentTime);
              break;
            }
          }
        } catch {
          // ignore
        }
        const liveLag =
          hls && typeof hls.liveSyncPosition === 'number' && hls.liveSyncPosition > 0
            ? Math.max(0, hls.liveSyncPosition - v.currentTime)
            : 0;
        if (statsHudOpen) {
          const curLevel = hls && hls.currentLevel >= 0 ? hls.levels?.[hls.currentLevel] : undefined;
          const qObj = typeof v.getVideoPlaybackQuality === 'function' ? v.getVideoPlaybackQuality() : null;
          setStatsInfo({
            res: v.videoWidth ? `${v.videoWidth}x${v.videoHeight}` : '—',
            bitrate: curLevel?.bitrate ? `${Math.round(curLevel.bitrate / 1000)} kbps` : 'Auto',
            bufAhead: `${bufAhead.toFixed(1)}s`,
            lag: liveLag > 0 ? `${liveLag.toFixed(1)}s` : 'Live',
            drops: qObj ? qObj.droppedVideoFrames : 0,
            recoveries: recoveryCountRef.current,
          });
        }
        if (
          liveGuardEnabled &&
          sidebarMode === 'iptv' &&
          !v.paused &&
          hls &&
          typeof hls.liveSyncPosition === 'number' &&
          hls.liveSyncPosition > 0 &&
          hls.liveSyncPosition - v.currentTime > 26
        ) {
          v.currentTime = Math.max(0, hls.liveSyncPosition - 4);
          recoveryCountRef.current += 1;
          setStatusMessage('Live Edge Guard: caught back up to live broadcast.');
        }
      }

      if (!v || sidebarMode !== 'iptv' || selectedChIdx < 0 || isYouTubeStream || v.paused || !activeUrl) {
        freezeStallTicksRef.current = 0;
        return;
      }
      if (v.currentTime === freezeLastTimeRef.current) {
        freezeStallTicksRef.current += 1;
        // Immediate buffer-gap skip when next buffered range exists ahead
        if (antiBufferEnabled && freezeStallTicksRef.current >= 1) {
          try {
            for (let i = 0; i < v.buffered.length; i++) {
              const rs = v.buffered.start(i);
              if (rs > v.currentTime + 0.05 && rs - v.currentTime < 4.5 && v.buffered.end(i) > rs + 0.25) {
                v.currentTime = rs + 0.08;
                recoveryCountRef.current += 1;
                freezeStallTicksRef.current = 0;
                return;
              }
            }
          } catch {
            // ignore
          }
        }
        if (freezeStallTicksRef.current === 2 && hls && !autoStepDownTriedRef.current && hls.levels.length > 1) {
          autoStepDownTriedRef.current = true;
          hls.nextAutoLevel = 0;
          hls.currentLevel = 0;
          recoveryCountRef.current += 1;
          setStatusMessage('Anti-Buffer: stepping down bitrate to avoid stall…');
          return;
        }
        if (freezeStallTicksRef.current >= 4) {
          freezeStallTicksRef.current = 0;
          freezeLastTimeRef.current = -1;
          recoveryCountRef.current += 1;
          if (activeMirrors.length > 1) {
            const nextIdx = (safeMirrorIdx + 1) % activeMirrors.length;
            setActiveMirrorIdx(nextIdx);
            setStatusMessage(`Stream froze — switched to backup source ${nextIdx + 1}/${activeMirrors.length}.`);
          } else {
            setStatusMessage('Stream froze — auto-reloading live edge…');
            startSource(activeUrl, activeTitle);
          }
        }
      } else {
        freezeLastTimeRef.current = v.currentTime;
        freezeStallTicksRef.current = 0;
      }
    }, 2000);
    return () => window.clearInterval(id);
  }, [
    sidebarMode,
    selectedChIdx,
    isYouTubeStream,
    activeUrl,
    activeTitle,
    activeMirrors.length,
    safeMirrorIdx,
    antiBufferEnabled,
    liveGuardEnabled,
    statsHudOpen,
  ]);

  function toggleReminder(tvgId: string, channelName: string, show: { start: number; title: string }) {
    setReminders((prev) => {
      const exists = prev.some((r) => r.tvgId === tvgId && r.startSec === show.start);
      const next = exists
        ? prev.filter((r) => !(r.tvgId === tvgId && r.startSec === show.start))
        : [...prev, { tvgId, channelName, title: show.title, startSec: show.start, notified: false }];
      try {
        localStorage.setItem('ashika.studio.reminders', JSON.stringify(next));
      } catch {
        // ignore
      }
      setStatusMessage(
        exists ? `Reminder removed: ${show.title}` : `Reminder set for ${show.title} (${channelName}).`
      );
      return next;
    });
  }

  function handlePinHome() {
    if (!activeChannel || selectedChIdx < 0) return;
    const num = selectedChIdx + 1;
    setStartupChannelNum(num);
    try {
      localStorage.setItem('ashika.studio.startupChannel', String(num));
    } catch {
      // ignore
    }
    setStatusMessage(`Pinned CH ${String(num).padStart(3, '0')} (${activeChannel.name}) as Home startup channel.`);
  }

  function toggleSpeedDial(slot: string) {
    if (!activeChannel) return;
    const key = stripQuery(activeChannel.url);
    setSpeedDials((prev) => {
      const next = { ...prev };
      if (next[slot] === key) delete next[slot];
      else next[slot] = key;
      try {
        localStorage.setItem('ashika.studio.speedDials', JSON.stringify(next));
      } catch {
        // ignore
      }
      setStatusMessage(
        next[slot]
          ? `Speed-Dial [${slot}] mapped to ${displayChName(activeChannel)}.`
          : `Speed-Dial [${slot}] cleared.`
      );
      return next;
    });
  }

  function triggerSpeedDial(slot: string): boolean {
    const key = speedDials[slot];
    if (!key) return false;
    const idx = channels.findIndex((c) => stripQuery(c.url) === key);
    if (idx < 0) return false;
    setSidebarMode('iptv');
    selectChannel(idx);
    setLastCommandLabel(`Dial ${slot}: ${displayChName(channels[idx])}`);
    return true;
  }

  function toggleMyTopChannel(ch: ChannelItem | null) {
    if (!ch) return;
    const key = stripQuery(ch.url);
    setCustomTopList((prev) => {
      const exists = prev.includes(key);
      const next = exists ? prev.filter((x) => x !== key) : [key, ...prev].slice(0, 20);
      try {
        localStorage.setItem('ashika.studio.customTopList', JSON.stringify(next));
      } catch {
        // ignore
      }
      setStatusMessage(
        exists ? `Removed ${displayChName(ch)} from My Top 20.` : `Added ${displayChName(ch)} to My Top 20 (${next.length}/20).`
      );
      return next;
    });
  }

  function toggleHideChannel(ch: ChannelItem | null) {
    if (!ch) return;
    const key = stripQuery(ch.url);
    setHiddenChannels((prev) => {
      const next = { ...prev };
      if (next[key]) delete next[key];
      else next[key] = true;
      try {
        localStorage.setItem('ashika.studio.hiddenChannels', JSON.stringify(next));
      } catch {
        // ignore
      }
      setStatusMessage(next[key] ? `Hidden ${ch.name} from list.` : `Restored ${ch.name} to list.`);
      return next;
    });
  }

  function saveCustomChannelName(ch: ChannelItem | null, newName: string) {
    if (!ch) return;
    const key = stripQuery(ch.url);
    const trimmed = newName.trim();
    setCustomNames((prev) => {
      const next = { ...prev };
      if (!trimmed || trimmed === ch.name) delete next[key];
      else next[key] = trimmed;
      try {
        localStorage.setItem('ashika.studio.customNames', JSON.stringify(next));
      } catch {
        // ignore
      }
      setStatusMessage(trimmed && trimmed !== ch.name ? `Renamed channel to "${trimmed}".` : `Reset channel name.`);
      return next;
    });
  }

  async function runFavMirrorPrecheck() {
    const favChs = channels.filter((c) => favorites[stripQuery(c.url)] && !isYouTubeUrl(c.url)).slice(0, 12);
    if (!favChs.length) {
      setFavMirrorStatus('Star at least 1 favorite channel first.');
      return;
    }
    setFavMirrorStatus(`Probing ${favChs.length} favorite streams…`);
    let alive = 0;
    let fastestMs = 9999;
    await Promise.all(
      favChs.map(async (ch) => {
        const started = performance.now();
        try {
          await fetch(ch.url, { method: 'HEAD', mode: 'no-cors' });
          const ms = Math.round(performance.now() - started);
          alive++;
          if (ms < fastestMs) fastestMs = ms;
        } catch {
          // unreachable
        }
      })
    );
    const msg = `${alive}/${favChs.length} favorite mirrors reachable${alive ? ` (best ~${fastestMs}ms)` : ''}.`;
    setFavMirrorStatus(msg);
    setStatusMessage(msg);
  }

  function cycleAdBreakTimer() {
    const nextMode = ((adBreakMode + 1) % 4) as 0 | 1 | 2 | 3;
    if (nextMode === 0) {
      if (!adBreakWasMutedRef.current && videoRef.current?.muted) {
        videoRef.current.muted = false;
        setIsMuted(false);
      }
      setAdBreakMode(0);
      setAdBreakLeftSec(0);
      setAdBreakOriginIdx(null);
      setStatusMessage('Ad-Break timer cancelled.');
      setLastCommandLabel('Ad-Break Off');
      return;
    }
    if (adBreakMode === 0) {
      adBreakWasMutedRef.current = Boolean(videoRef.current?.muted);
    }
    if (videoRef.current) {
      videoRef.current.muted = true;
      setIsMuted(true);
    } else if (isYouTubeStream) {
      sendYtCommand('mute');
      setIsMuted(true);
    }
    const sec = nextMode === 1 ? 90 : 120;
    setAdBreakMode(nextMode);
    setAdBreakLeftSec(sec);
    setAdBreakOriginIdx(nextMode === 3 && selectedChIdx >= 0 ? selectedChIdx : null);
    const label =
      nextMode === 1 ? 'Ad Mute 90s' : nextMode === 2 ? 'Ad Mute 120s' : 'Bounce Back 120s (surf away now)';
    setStatusMessage(label);
    setLastCommandLabel(label);
  }

  // Ad-Break countdown tick
  useEffect(() => {
    if (adBreakMode === 0 || adBreakLeftSec <= 0) return;
    const id = window.setInterval(() => {
      setAdBreakLeftSec((prev) => {
        if (prev <= 1) {
          const modeSnapshot = adBreakMode;
          const originSnapshot = adBreakOriginIdx;
          if (videoRef.current) {
            videoRef.current.muted = false;
          } else if (isYouTubeStream) {
            sendYtCommand('unMute');
          }
          setIsMuted(false);
          setAdBreakMode(0);
          setAdBreakOriginIdx(null);
          if (modeSnapshot === 3 && originSnapshot !== null && originSnapshot >= 0 && originSnapshot < channels.length) {
            setSidebarMode('iptv');
            selectChannel(originSnapshot);
            setStatusMessage(`Ad break ended — bounced back to ${displayChName(channels[originSnapshot])}.`);
          } else {
            setStatusMessage('Ad break ended — audio restored.');
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [adBreakMode, adBreakLeftSec, adBreakOriginIdx, channels.length, isYouTubeStream]);

  // Dual Corner PiP stream loader
  useEffect(() => {
    const v = dualPipVideoRef.current;
    if (dualPipHlsRef.current) {
      dualPipHlsRef.current.destroy();
      dualPipHlsRef.current = null;
    }
    if (dualPipIdx === null || !v || !channels[dualPipIdx]) {
      if (v) {
        v.pause();
        v.removeAttribute('src');
      }
      return;
    }
    const ch = channels[dualPipIdx];
    const url = ch.url;
    if (/\.m3u8(?:$|[?#])/i.test(url) && Hls.isSupported()) {
      const hls = new Hls({ enableWorker: true });
      dualPipHlsRef.current = hls;
      hls.loadSource(url);
      hls.attachMedia(v);
      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        v.muted = true;
        v.play().catch(() => {});
      });
    } else {
      v.src = url;
      v.muted = true;
      v.play().catch(() => {});
    }
    return () => {
      if (dualPipHlsRef.current) {
        dualPipHlsRef.current.destroy();
        dualPipHlsRef.current = null;
      }
    };
  }, [dualPipIdx, channels]);

  function toggleDualPip() {
    if (dualPipIdx !== null) {
      setDualPipIdx(null);
      setLastCommandLabel('Dual PiP Closed');
      return;
    }
    const pick =
      prevChIdxRef.current >= 0 && prevChIdxRef.current !== selectedChIdx
        ? prevChIdxRef.current
        : (selectedChIdx + 1) % Math.max(1, channels.length);
    if (!channels[pick]) return;
    setDualPipIdx(pick);
    setStatusMessage(`Dual Corner PiP: ${displayChName(channels[pick])}`);
    setLastCommandLabel(`Dual PiP: ${displayChName(channels[pick])}`);
  }

  function swapDualPip() {
    if (dualPipIdx === null || selectedChIdx < 0) return;
    const oldMain = selectedChIdx;
    const oldPip = dualPipIdx;
    setDualPipIdx(oldMain);
    setSidebarMode('iptv');
    selectChannel(oldPip);
    setStatusMessage(`Swapped main and PiP screens.`);
  }

  // Feature 8: Auto-Switch Alarms & Night Mode Auto-Scheduler (every 20s)
  useEffect(() => {
    const checkSchedule = () => {
      const now = new Date();
      const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      const dayKey = `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()} ${hhmm}`;
      if (lastAlarmKeyRef.current !== dayKey) {
        lastAlarmKeyRef.current = dayKey;
        const match = alarms.find((a) => a.enabled && a.hhmm === hhmm);
        if (match && match.chIdx >= 0 && match.chIdx < channels.length) {
          setSidebarMode('iptv');
          selectChannel(match.chIdx);
          setStatusMessage(`Scheduled alarm (${match.hhmm}): tuned ${displayChName(channels[match.chIdx])}.`);
        }
      }
      if (nightCfg.enabled) {
        const toMin = (t: string) => {
          const [h, m] = t.split(':').map((x) => parseInt(x, 10) || 0);
          return h * 60 + m;
        };
        const curM = now.getHours() * 60 + now.getMinutes();
        const sM = toMin(nightCfg.start);
        const eM = toMin(nightCfg.end);
        const inWindow = sM <= eM ? curM >= sM && curM < eM : curM >= sM || curM < eM;
        setNightAppliedNow(inWindow);
        if (inWindow) {
          if (pictureIdx !== 3) setPictureIdx(3); // Low-Blue
          if (dimmerIdx === 0) setDimmerIdx(1); // 25% dimmer
          if (videoRef.current && Math.round(videoRef.current.volume * 100) > nightCfg.maxVol) {
            videoRef.current.volume = nightCfg.maxVol / 100;
            setVolumePct(nightCfg.maxVol);
          }
        }
      } else {
        setNightAppliedNow(false);
      }
    };
    checkSchedule();
    const id = window.setInterval(checkSchedule, 20000);
    return () => window.clearInterval(id);
  }, [alarms, nightCfg, channels.length]);

  function handleExportBackup() {
    const payload = {
      app: 'ashika-channels-studio',
      version: '2.0.0',
      exportedAt: new Date().toISOString(),
      favorites,
      speedDials,
      hiddenChannels,
      customNames,
      customTopList,
      chPrefsEnabled,
      chPrefsMap,
      alarms,
      nightCfg,
      startupChannelNum,
      reminders,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ashika-channels-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setStatusMessage('Exported full profile & settings backup (.json).');
  }

  function handleImportBackup(file: File | null) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(String(reader.result || '{}'));
        if (data.speedDials && typeof data.speedDials === 'object') {
          setSpeedDials(data.speedDials);
          localStorage.setItem('ashika.studio.speedDials', JSON.stringify(data.speedDials));
        }
        if (data.hiddenChannels && typeof data.hiddenChannels === 'object') {
          setHiddenChannels(data.hiddenChannels);
          localStorage.setItem('ashika.studio.hiddenChannels', JSON.stringify(data.hiddenChannels));
        }
        if (data.customNames && typeof data.customNames === 'object') {
          setCustomNames(data.customNames);
          localStorage.setItem('ashika.studio.customNames', JSON.stringify(data.customNames));
        }
        if (Array.isArray(data.customTopList)) {
          setCustomTopList(data.customTopList.slice(0, 20));
          localStorage.setItem('ashika.studio.customTopList', JSON.stringify(data.customTopList.slice(0, 20)));
        }
        if (data.chPrefsMap && typeof data.chPrefsMap === 'object') {
          setChPrefsMap(data.chPrefsMap);
          localStorage.setItem('ashika.studio.chPrefs', JSON.stringify(data.chPrefsMap));
        }
        if (Array.isArray(data.alarms)) {
          setAlarms(data.alarms);
          localStorage.setItem('ashika.studio.alarms', JSON.stringify(data.alarms));
        }
        if (data.nightCfg && typeof data.nightCfg === 'object') {
          setNightCfg(data.nightCfg);
          localStorage.setItem('ashika.studio.nightMode', JSON.stringify(data.nightCfg));
        }
        setStatusMessage('Restored backup profile & settings successfully.');
      } catch {
        setStatusMessage('Invalid backup JSON file.');
      }
    };
    reader.readAsText(file);
  }

  const surfChannels = useMemo(() => {
    const picks: number[] = [];
    const seen = new Set<number>();
    const add = (idx: number) => {
      if (idx < 0 || idx >= channels.length || seen.has(idx) || picks.length >= 24) return;
      seen.add(idx);
      picks.push(idx);
    };
    if (surfCatFilter === '__favs') {
      channels.forEach((ch, idx) => {
        if (favorites[stripQuery(ch.url)]) add(idx);
      });
    } else if (surfCatFilter === '__radar') {
      channels.forEach((ch, idx) => {
        const epg = getChannelEpg(ch.tvgId);
        if (isLiveEventShow(epg.now?.title) || isLiveEventShow(epg.next?.title)) add(idx);
      });
    } else if (surfCatFilter !== 'mix') {
      const catLow = surfCatFilter.toLowerCase();
      channels.forEach((ch, idx) => {
        const g = (ch.group || '').toLowerCase();
        if (g === catLow || g.includes(catLow) || ch.name.toLowerCase().includes(catLow)) add(idx);
      });
    } else {
      channels.forEach((ch, idx) => {
        if (picks.length < 6 && favorites[stripQuery(ch.url)]) add(idx);
      });
      for (const rKey of recentUrls) {
        if (picks.length >= 12) break;
        const idx = channels.findIndex((c) => stripQuery(c.url) === rKey);
        if (idx >= 0) add(idx);
      }
      const start = selectedChIdx >= 0 ? Math.max(0, selectedChIdx - 3) : 0;
      for (let i = start; i < channels.length && picks.length < 20; i++) add(i);
    }
    return picks.map((idx) => ({ idx, ch: channels[idx] }));
  }, [channels, favorites, recentUrls, selectedChIdx, surfCatFilter, bdixEpg]);

  const fsGuideFilteredChannels = useMemo(() => {
    const q = fsGuideSearch.trim().toLowerCase();
    return channels
      .map((ch, idx) => ({ ch, idx }))
      .filter(({ ch }) => {
        const k = stripQuery(ch.url);
        if (!showHiddenMode && hiddenChannels[k]) return false;
        if (fsGuideCat === '__favs') {
          if (!favorites[k]) return false;
        } else if (fsGuideCat === '__radar') {
          const epg = getChannelEpg(ch.tvgId);
          if (!isLiveEventShow(epg.now?.title) && !isLiveEventShow(epg.next?.title)) return false;
        } else if (fsGuideCat === '__top20') {
          if (!customTopList.includes(k)) return false;
        } else if (fsGuideCat) {
          const g = (ch.group || '').toLowerCase();
          if (g !== fsGuideCat.toLowerCase() && !g.includes(fsGuideCat.toLowerCase())) return false;
        }
        if (q && !displayChName(ch).toLowerCase().includes(q) && !(ch.group || '').toLowerCase().includes(q)) return false;
        return true;
      })
      .slice(0, 120);
  }, [channels, fsGuideCat, fsGuideSearch, favorites, hiddenChannels, showHiddenMode, customTopList, customNames, bdixEpg]);

  const epgEntries = useMemo(() => {
    const q = epgSearch.trim().toLowerCase();
    const keys = Object.keys(bdixEpg).sort();
    const out: Array<{
      tvgId: string;
      chIdx: number;
      chName: string;
      chGroup: string;
      chLogo: string;
      items: Array<[number, number, string]>;
      now: { start: number; stop: number; title: string } | null;
      next: { start: number; stop: number; title: string } | null;
    }> = [];
    for (const tvgId of keys) {
      const chIdx = channels.findIndex((c) => c.tvgId && c.tvgId.toLowerCase() === tvgId.toLowerCase());
      const ch = chIdx >= 0 ? channels[chIdx] : null;
      const chName = ch ? displayChName(ch) : tvgId;
      const chGroup = ch?.group || '';
      const chLogo = ch?.logo || '';
      const nn = getChannelEpg(tvgId);
      if (epgCatFilter === '__favs') {
        if (!ch || !favorites[stripQuery(ch.url)]) continue;
      } else if (epgCatFilter === '__radar') {
        if (!isLiveEventShow(nn.now?.title) && !isLiveEventShow(nn.next?.title)) continue;
      } else if (epgCatFilter) {
        const catLow = epgCatFilter.toLowerCase();
        if (!chGroup.toLowerCase().includes(catLow) && !chName.toLowerCase().includes(catLow) && !tvgId.toLowerCase().includes(catLow)) {
          continue;
        }
      }
      const hay = `${tvgId} ${chName} ${chGroup} ${nn.now?.title || ''} ${nn.next?.title || ''}`.toLowerCase();
      if (q && !hay.includes(q)) continue;
      out.push({ tvgId, chIdx, chName, chGroup, chLogo, items: bdixEpg[tvgId] || [], now: nn.now, next: nn.next });
      if (out.length >= 120) break;
    }
    return out;
  }, [bdixEpg, channels, epgSearch, epgCatFilter, favorites, customNames]);

  const radarTickerItems = useMemo(() => {
    const out: Array<{ chIdx: number; label: string; showTitle: string }> = [];
    channels.forEach((ch, idx) => {
      if (out.length >= 16) return;
      const epg = getChannelEpg(ch.tvgId);
      const t = epg.now?.title || epg.next?.title;
      if (isLiveEventShow(t)) {
        out.push({ chIdx: idx, label: displayChName(ch), showTitle: t || '' });
      }
    });
    return out;
  }, [channels, bdixEpg, customNames]);

  const shareQrSvg = useMemo(() => {
    if (!shareModalOpen || !activeUrl) return '';
    return renderQrSvg(activeUrl, 168);
  }, [shareModalOpen, activeUrl]);

  const radarTickerItems = useMemo(() => {
    const out: Array<{ chIdx: number; label: string; showTitle: string }> = [];
    channels.forEach((ch, idx) => {
      if (out.length >= 16) return;
      const epg = getChannelEpg(ch.tvgId);
      const t = epg.now?.title || epg.next?.title;
      if (isLiveEventShow(t)) {
        out.push({ chIdx: idx, label: displayChName(ch), showTitle: t || '' });
      }
    });
    return out;
  }, [channels, bdixEpg, customNames]);

  const shareQrSvg = useMemo(() => {
    if (!shareModalOpen || !activeUrl) return '';
    return renderQrSvg(activeUrl, 168);
  }, [shareModalOpen, activeUrl]);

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
      const idx = currentEpisodes.findIndex((ep) => ep.number === num);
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
    const key = progressKey(epNumber);
    setProgressMap((prev) => {
      const existing = prev[key];
      const watched = forceWatched || Boolean(existing?.watched) || (dur > 0 && cur / dur >= 0.9);
      const next = {
        ...prev,
        [key]: {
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
    if (!activeUrl) return;
    if (isYouTubeStream) {
      if (isPlaying) {
        sendYtCommand('pauseVideo');
        setIsPlaying(false);
        setStatusMessage(`Paused: ${activeTitle}`);
      } else {
        sendYtCommand('playVideo');
        setIsPlaying(true);
        setStatusMessage(`Playing YouTube: ${activeTitle}`);
      }
      return;
    }
    const video = videoRef.current;
    if (!video) return;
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
    if (isYouTubeStream) {
      sendYtCommand('pauseVideo');
      sendYtCommand('seekTo', [0, true]);
      setIsPlaying(false);
      setYtCurrentSec(0);
      setCurrentTime(0);
      setStatusMessage('Playback stopped.');
      return;
    }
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
    if (!activeUrl) return;
    if (isYouTubeStream) {
      const limit = ytDurationSec > 0 ? ytDurationSec : Infinity;
      const target = Math.max(0, Math.min(limit, ytCurrentSec + delta));
      sendYtCommand('seekTo', [target, true]);
      setYtCurrentSec(target);
      setCurrentTime(target);
      setStatusMessage(`Seeked to ${formatTime(target)}`);
      return;
    }
    const video = videoRef.current;
    if (!video) return;
    const limit = Number.isFinite(video.duration) ? video.duration : Infinity;
    video.currentTime = Math.max(0, Math.min(limit, (video.currentTime || 0) + delta));
  }

  function triggerVolumeOsd(pct: number, muted: boolean) {
    setVolumePct(pct);
    setIsMuted(muted);
    setVolumeOsdVisible(true);
    if (volumeOsdTimerRef.current) window.clearTimeout(volumeOsdTimerRef.current);
    volumeOsdTimerRef.current = window.setTimeout(() => setVolumeOsdVisible(false), 2200);
  }

  function revealFsOsd() {
    setFsOsdVisible(true);
    if (fsOsdTimerRef.current) window.clearTimeout(fsOsdTimerRef.current);
    fsOsdTimerRef.current = window.setTimeout(() => setFsOsdVisible(false), 4500);
  }

  function cycleAudioTrack() {
    const hls = hlsRef.current;
    if (!hls || audioTracks.length <= 1) {
      setStatusMessage(audioTracks.length === 1 ? `Audio: ${audioTracks[0].label} (single track)` : 'Single default audio track');
      return;
    }
    const next = (audioTrackIdx + 1) % audioTracks.length;
    hls.audioTrack = next;
    setAudioTrackIdx(next);
    setStatusMessage(`Audio track: ${audioTracks[next]?.label || `#${next + 1}`}`);
  }

  function cycleCaptionTrack() {
    const hls = hlsRef.current;
    if (hls && subtitleTracks.length > 0) {
      const next = subtitleTrackIdx + 1 >= subtitleTracks.length ? -1 : subtitleTrackIdx + 1;
      hls.subtitleTrack = next;
      setSubtitleTrackIdx(next);
      setStatusMessage(next >= 0 ? `Captions: ${subtitleTracks[next]?.label || `#${next + 1}`}` : 'Captions: Off');
      return;
    }
    if (subCues.length > 0) {
      const next = !subEnabled;
      setSubEnabled(next);
      setStatusMessage(next ? 'Subtitles: On' : 'Subtitles: Off');
      return;
    }
    setStatusMessage('No embedded closed captions on this stream.');
  }

  function adjustVolume(delta: number) {
    if (isYouTubeStream) {
      const next = Math.max(0, Math.min(100, Math.round(ytVolume + delta * 100)));
      setYtVolume(next);
      sendYtCommand('setVolume', [next]);
      if (next === 0) sendYtCommand('mute');
      else sendYtCommand('unMute');
      triggerVolumeOsd(next, next === 0);
      setStatusMessage(`Volume: ${next}%`);
      setLastCommandLabel(`Volume ${next}%`);
      return;
    }
    const video = videoRef.current;
    if (!video) return;
    let next = Math.max(0, Math.min(1, video.volume + delta));
    let pct = Math.round(next * 100);
    if (nightAppliedNow && pct > nightCfg.maxVol) {
      pct = nightCfg.maxVol;
      next = pct / 100;
    }
    video.volume = next;
    video.muted = next === 0;
    triggerVolumeOsd(pct, next === 0);
    saveChannelPref(activeChannel, pct, aspectIndex);
    setStatusMessage(`Volume: ${pct}%`);
    setLastCommandLabel(`Volume ${pct}%`);
  }

  function toggleMute() {
    if (isYouTubeStream) {
      const next = !isMuted;
      sendYtCommand(next ? 'mute' : 'unMute');
      triggerVolumeOsd(Math.round(ytVolume), next);
      setStatusMessage(next ? 'Audio muted' : `Volume: ${Math.round(ytVolume)}%`);
      setLastCommandLabel(next ? 'Muted' : 'Unmuted');
      return;
    }
    const video = videoRef.current;
    if (!video) return;
    video.muted = !video.muted;
    const pct = Math.round(video.volume * 100);
    triggerVolumeOsd(pct, video.muted);
    setStatusMessage(video.muted ? 'Audio muted' : `Volume: ${pct}%`);
    setLastCommandLabel(video.muted ? 'Muted' : 'Unmuted');
  }

  function toggleFullscreen() {
    const container = stageRef.current;
    if (!container) return;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else if (container.requestFullscreen) {
      container.requestFullscreen().then(() => revealFsOsd()).catch(() => {});
    }
  }

  function stepSelection(delta: number) {
    if (sidebarMode === 'episodes') {
      if (!currentEpisodes.length) return;
      const next = selectedEpIdx < 0 ? 0 : selectedEpIdx + delta;
      if (next >= 0 && next < currentEpisodes.length) startEpisode(next, 0);
    } else {
      if (!channels.length) return;
      const next = selectedChIdx < 0 ? 0 : selectedChIdx + delta;
      if (next >= 0 && next < channels.length) selectChannel(next);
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
        if (shareModalOpen) setShareModalOpen(false);
        else if (statsHudOpen) setStatsHudOpen(false);
        else if (showToolsModal) setShowToolsModal(false);
        else if (screenOffMode) setScreenOffMode(false);
        else if (showFsGuide) setShowFsGuide(false);
        else if (showEpgModal) setShowEpgModal(false);
        else if (showLiveSurf) setShowLiveSurf(false);
        else if (showMiniGuide) setShowMiniGuide(false);
        else if (countdownNextIdx !== null) setCountdownNextIdx(null);
        else if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
        else if (showRemote) setShowRemote(false);
        setLastCommandLabel('Back');
        break;
      case 'MINI_GUIDE':
        if (sidebarMode === 'iptv') setShowFsGuide((v) => !v);
        else setShowMiniGuide((v) => !v);
        setLastCommandLabel(sidebarMode === 'iptv' ? 'Fullscreen Guide' : 'Mini-Guide');
        break;
      case 'ASPECT':
        setAspectIndex((i) => {
          const next = (i + 1) % ASPECT_MODES.length;
          setStatusMessage(`Aspect ratio: ${ASPECT_LABELS[next]}`);
          setLastCommandLabel(`Aspect: ${ASPECT_LABELS[next]}`);
          saveChannelPref(activeChannel, volumePct, next);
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
      case 'AD_BREAK':
        cycleAdBreakTimer();
        break;
      case 'DUAL_PIP':
        toggleDualPip();
        break;
      case 'STATS_HUD':
        setStatsHudOpen((v) => {
          setLastCommandLabel(!v ? 'Stats HUD On' : 'Stats HUD Off');
          return !v;
        });
        break;
      case 'SHARE_QR':
        if (activeUrl) {
          setShareModalOpen((v) => !v);
          setShareCopied(false);
          setLastCommandLabel('Share QR');
        }
        break;
      case 'NORMALIZER':
        setAudioNormEnabled((v) => {
          const next = !v;
          try {
            localStorage.setItem('ashika.studio.audioNorm', next ? '1' : '0');
          } catch {
            // ignore
          }
          setLastCommandLabel(next ? 'Audio Norm ON' : 'Audio Norm OFF');
          setStatusMessage(next ? 'Loudness Normalizer enabled (X).' : 'Loudness Normalizer disabled.');
          return next;
        });
        break;
      case 'CORNER_CLOCK':
        setCornerClockEnabled((v) => {
          const next = !v;
          try {
            localStorage.setItem('ashika.studio.cornerClock', next ? '1' : '0');
          } catch {
            // ignore
          }
          setLastCommandLabel(next ? 'Corner Clock ON' : 'Corner Clock OFF');
          return next;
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
        if (e.key !== '0' && !digitBuffer && speedDials[e.key] && triggerSpeedDial(e.key)) {
          return;
        }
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
      } else if (e.key === 't' || e.key === 'T') {
        e.preventDefault();
        handleRemoteCommand('AD_BREAK');
      } else if (e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        handleRemoteCommand('DUAL_PIP');
      } else if (e.key === 'h' || e.key === 'H') {
        e.preventDefault();
        handleRemoteCommand('STATS_HUD');
      } else if (e.key === 'q' || e.key === 'Q') {
        e.preventDefault();
        handleRemoteCommand('SHARE_QR');
      } else if (e.key === 'x' || e.key === 'X') {
        e.preventDefault();
        handleRemoteCommand('NORMALIZER');
      } else if (e.key === 'c' || e.key === 'C') {
        e.preventDefault();
        handleRemoteCommand('CORNER_CLOCK');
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
        className={`grid grid-cols-1 gap-0 items-stretch rounded-xl overflow-hidden border border-white/10 bg-[#090a0d] ${
          showRemote
            ? 'xl:grid-cols-[minmax(0,1fr)_330px_256px] lg:grid-cols-[minmax(0,1fr)_320px]'
            : 'lg:grid-cols-[minmax(0,1fr)_340px]'
        }`}
      >
        {/* Left: Authentic LG Channels Live Stage */}
        <section className="flex flex-col bg-[#090a0d] min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-[#0d0f14] border-b border-white/10">
            <div className="flex items-center gap-2.5 min-w-0">
              {activeChannel?.logo ? (
                <img
                  src={activeChannel.logo}
                  alt=""
                  onError={(e) => {
                    e.currentTarget.style.display = 'none';
                  }}
                  className="w-7 h-7 rounded-md bg-white object-contain p-0.5 shrink-0"
                />
              ) : (
                <span className="w-7 h-7 rounded-md bg-gradient-to-br from-[#e82c64] to-[#9c0f39] text-white text-xs font-bold flex items-center justify-center shrink-0">
                  A
                </span>
              )}
              <div className="min-w-0">
                <h1 className="text-sm font-semibold tracking-tight text-white truncate flex items-center gap-2">
                  <span>{activeTitle}</span>
                  {activeChannel && (
                    <span className="inline-block px-1.5 py-0.5 text-[9px] font-bold tracking-wider uppercase rounded-sm bg-[#d81f56] text-white shrink-0">
                      LIVE
                    </span>
                  )}
                </h1>
                <p className="text-[11px] text-[#9ba3b2] truncate">
                  {activeSubtitle}
                  {sleepLeftSec > 0 ? ` · Sleep ${formatTime(sleepLeftSec)}` : ''}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0 flex-wrap">
              {activeChannel && (
                <button
                  type="button"
                  onClick={handlePinHome}
                  title="Pin active channel as TV startup home channel"
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    startupChannelNum === selectedChIdx + 1
                      ? 'border-[#d81f56] bg-[#2a121b] text-[#ffd1df]'
                      : 'border-white/15 bg-white/5 text-[#e4e7ee] hover:border-[#d81f56]'
                  }`}
                >
                  <Home className="w-3 h-3" />
                  <span>{startupChannelNum === selectedChIdx + 1 ? 'Home' : 'Set Home'}</span>
                </button>
              )}
              {activeChannel && activeMirrors.length > 1 && (
                <button
                  type="button"
                  onClick={() => {
                    const nextIdx = (safeMirrorIdx + 1) % activeMirrors.length;
                    setActiveMirrorIdx(nextIdx);
                    setStatusMessage(`Switched to backup source ${nextIdx + 1}/${activeMirrors.length} (${activeMirrors[nextIdx].group}).`);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-[#d81f56]/60 bg-[#2a121b] text-[#ffd1df] hover:bg-[#3d1725] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>Source {safeMirrorIdx + 1}/{activeMirrors.length}</span>
                </button>
              )}
              <button
                type="button"
                onClick={cycleAdBreakTimer}
                title="Cycle Commercial-Break Auto-Mute & Bounce-Back timer (T)"
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  adBreakMode > 0
                    ? 'bg-[#3d2508] border-[#f59e0b] text-[#fde68a]'
                    : 'bg-white/5 border-white/15 text-[#e4e7ee] hover:border-[#d81f56]'
                }`}
              >
                <Timer className="w-3 h-3" />
                <span>
                  {adBreakMode > 0
                    ? `${adBreakMode === 3 ? 'Bounce' : 'Ad'} ${adBreakLeftSec}s`
                    : 'Ad Timer'}
                </span>
              </button>
              <button
                type="button"
                onClick={toggleDualPip}
                title="Toggle Dual Corner PiP Split View (W)"
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  dualPipIdx !== null
                    ? 'bg-[#10263a] border-[#38bdf8] text-[#bae6fd]'
                    : 'bg-white/5 border-white/15 text-[#e4e7ee] hover:border-[#d81f56]'
                }`}
              >
                <PictureInPicture2 className="w-3 h-3" />
                <span>Dual PiP</span>
              </button>
              <button
                type="button"
                onClick={() => handleRemoteCommand('STATS_HUD')}
                title="Stream Stats HUD (H)"
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  statsHudOpen
                    ? 'bg-[#2a121b] border-[#d81f56] text-[#ffd1df]'
                    : 'bg-white/5 border-white/15 text-[#e4e7ee] hover:border-[#d81f56]'
                }`}
              >
                <BarChart3 className="w-3 h-3" />
                <span>Stats</span>
              </button>
              <button
                type="button"
                onClick={() => handleRemoteCommand('SHARE_QR')}
                disabled={!activeUrl}
                title="Instant QR Share to Phone (Q)"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-white/15 bg-white/5 text-[#e4e7ee] hover:border-[#d81f56] disabled:opacity-40 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Share2 className="w-3 h-3" />
                <span>Share</span>
              </button>
              <button
                type="button"
                onClick={() => setShowToolsModal(true)}
                title="Speed-Dials, Anti-Buffer, Audio, Storage, Alarms & JSON Backup"
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  nightAppliedNow || alarms.some((a) => a.enabled)
                    ? 'bg-[#2a121b] border-[#d81f56] text-[#ffd1df]'
                    : 'bg-white/5 border-white/15 text-[#e4e7ee] hover:border-[#d81f56]'
                }`}
              >
                <Sliders className="w-3 h-3" />
                <span>Pro Tools</span>
              </button>
              <button
                type="button"
                onClick={() => setShowEpgModal(true)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-white/15 bg-white/5 text-[#e4e7ee] hover:border-[#d81f56] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Calendar className="w-3 h-3" />
                <span>EPG</span>
              </button>
              <button
                type="button"
                onClick={() => handleRemoteCommand('DIMMER')}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  dimmerIdx > 0
                    ? 'bg-[#2a121b] border-[#d81f56] text-[#ffd1df]'
                    : 'bg-white/5 border-white/15 text-[#e4e7ee] hover:border-[#d81f56]'
                }`}
              >
                {dimmerIdx > 0 ? `Dim ${Math.round(DIMMER_LEVELS[dimmerIdx] * 100)}%` : 'Dim'}
              </button>
              <button
                type="button"
                onClick={() => handleRemoteCommand('PICTURE')}
                className="px-2.5 py-1.5 text-xs font-medium rounded-md border border-white/15 bg-white/5 text-[#e4e7ee] hover:border-[#d81f56] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {PICTURE_LABELS[pictureIdx]}
              </button>
              <button
                type="button"
                onClick={() => handleRemoteCommand('ASPECT')}
                className="px-2.5 py-1.5 text-xs font-medium rounded-md border border-white/15 bg-white/5 text-[#e4e7ee] hover:border-[#d81f56] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {ASPECT_LABELS[aspectIndex]}
              </button>
              <button
                type="button"
                onClick={() => {
                  if (sidebarMode === 'iptv') setShowFsGuide((v) => !v);
                  else setShowMiniGuide((v) => !v);
                }}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  (sidebarMode === 'iptv' ? showFsGuide : showMiniGuide)
                    ? 'bg-[#2a121b] border-[#d81f56] text-[#ffd1df]'
                    : 'bg-white/5 border-white/15 text-[#e4e7ee] hover:border-[#d81f56]'
                }`}
              >
                <ListVideo className="w-3.5 h-3.5" />
                <span>Guide</span>
              </button>
              <button
                type="button"
                onClick={() => setShowRemote((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  showRemote
                    ? 'bg-[#2a121b] border-[#d81f56] text-[#ffd1df]'
                    : 'bg-white/5 border-white/15 text-[#e4e7ee] hover:border-[#d81f56]'
                }`}
              >
                <Gamepad2 className="w-3.5 h-3.5" />
                <span>Remote</span>
              </button>
              <button
                type="button"
                onClick={toggleFullscreen}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border border-white/15 bg-white/5 text-[#e4e7ee] hover:border-[#d81f56] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                aria-label="Toggle fullscreen"
              >
                {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                <span>Fullscreen</span>
              </button>
            </div>
          </div>

          {resumeCandidate && selectedEpIdx < 0 && (
            <div className="flex items-center justify-between gap-3 px-4 py-2 bg-[#1a1015] border-b border-[#d81f56]/40">
              <span className="text-xs text-[#ffd1df] truncate">
                Continue {resumeCandidate.ep.title} at {formatTime(resumeCandidate.time)}
              </span>
              <button
                type="button"
                onClick={() => startEpisode(resumeCandidate.idx, resumeCandidate.time)}
                className="px-3 py-1 text-xs font-semibold rounded-md bg-[#d81f56] text-white hover:bg-[#e92d65] cursor-pointer whitespace-nowrap shrink-0"
              >
                Resume
              </button>
            </div>
          )}

          <div
            ref={stageRef}
            onMouseMove={() => {
              if (isFullscreen) revealFsOsd();
            }}
            className="flex flex-col flex-1 overflow-hidden bg-black"
          >
            <div className="relative aspect-video w-full bg-black">
              <video
                ref={videoRef}
                playsInline
                style={{ filter: PICTURE_MODES[pictureIdx] }}
                className={`w-full h-full ${ASPECT_MODES[aspectIndex]} bg-black ${
                  isYouTubeStream ? 'hidden' : ''
                }`}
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
                  if (autoNext && sidebarMode === 'episodes' && selectedEpIdx < currentEpisodes.length - 1) {
                    setCountdownSec(10);
                    setCountdownNextIdx(selectedEpIdx + 1);
                  }
                }}
              />

              {isYouTubeStream && activeYtEmbedUrl && (
                <iframe
                  ref={ytIframeRef}
                  src={activeYtEmbedUrl}
                  title={activeTitle}
                  onLoad={sendYtHandshake}
                  allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                  allowFullScreen
                  className="w-full h-full border-0 bg-black"
                />
              )}

              {activeSubtitleCueText && (
                <div className="absolute inset-x-6 bottom-10 flex justify-center pointer-events-none z-20">
                  <div
                    className="px-3.5 py-1.5 rounded bg-black/80 text-white text-center text-sm md:text-base font-medium leading-snug whitespace-pre-line max-w-[90%]"
                    style={{
                      fontFamily:
                        '"Noto Sans Bengali", "SolaimanLipi", "Kalpurush", "Nirmala UI", sans-serif',
                    }}
                  >
                    {activeSubtitleCueText}
                  </div>
                </div>
              )}

              {/* Always-on Channel & Playlist Watermark */}
              <div
                aria-label="Channel watermark Ashika Jahan Mira"
                className="absolute top-3 left-3 z-25 pointer-events-none select-none inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-black/55 backdrop-blur-sm border border-white/15 text-[11px] font-bold tracking-wide text-white/90 shadow-md"
              >
                <span
                  className="w-1.5 h-1.5 rounded-full shrink-0"
                  style={{ backgroundColor: themeAccent }}
                />
                <span>Ashika Jahan Mira</span>
              </div>

              {/* Feature 7: Floating Corner Clock */}
              {cornerClockEnabled && !digitBuffer && (
                <div className="absolute top-3 right-3 z-25 pointer-events-none select-none px-2.5 py-1 rounded-md bg-black/55 backdrop-blur-sm border border-white/15 font-mono text-[11px] font-semibold text-white/85 tabular-nums">
                  {clockText}
                </div>
              )}

              {/* Feature 4: Live Stream Stats HUD */}
              {statsHudOpen && (
                <div className="absolute bottom-3 left-3 z-25 pointer-events-none px-3 py-2 rounded-lg bg-[#090a0d]/90 backdrop-blur-md border border-white/15 text-[10px] font-mono text-[#e4e7ee] space-y-0.5 shadow-xl">
                  <div className="flex items-center gap-2 font-bold text-white">
                    <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: themeAccent }} />
                    <span>STREAM STATS</span>
                    <span className="text-[#8fd3ff]">{statsInfo.res}</span>
                  </div>
                  <p className="text-[#cbd5e1]">
                    Rate: <span className="text-white">{statsInfo.bitrate}</span> · Buffer:{' '}
                    <span className="text-[#4ade80]">{statsInfo.bufAhead}</span>
                  </p>
                  <p className="text-[#cbd5e1]">
                    Edge: <span className="text-white">{statsInfo.lag}</span> · Drops:{' '}
                    <span className="text-[#fde68a]">{statsInfo.drops}</span> · Auto-Fix:{' '}
                    <span className="text-[#ff8fb1]">{statsInfo.recoveries}</span>
                  </p>
                </div>
              )}

              {!activeUrl && (
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-6 bg-[radial-gradient(circle_at_center,#1b1117_0%,#090a0d_68%)]">
                  <button
                    type="button"
                    onClick={() => startEpisode(0, 0)}
                    className="w-16 h-16 rounded-full bg-[#d81f56] text-white flex items-center justify-center hover:bg-[#e92d65] shadow-[0_8px_28px_rgba(216,31,86,0.4)] transition-colors cursor-pointer"
                    aria-label="Play Episode 1"
                  >
                    <Play className="w-7 h-7 fill-current ml-0.5" />
                  </button>
                  <p className="mt-4 text-base font-semibold text-white">
                    {isS2Pack ? 'Ready to watch Season 2 Episode 1' : 'Ready to watch Episode 01'}
                  </p>
                  <p className="mt-1.5 text-xs text-[#9ba3b2] max-w-md">
                    {isS2Pack
                      ? `${s2Episodes.length} YouTube episodes loaded with ${s2SubCount} Bangla subtitles ready to sync.`
                      : 'Select a channel from the guide or press 0–9 to jump directly.'}
                  </p>
                </div>
              )}

              {digitBuffer && (
                <div className="absolute top-4 right-4 z-30 px-4 py-2 rounded-lg bg-[#0d0f14]/95 border-2 border-[#d81f56] font-mono text-xl font-bold text-white tabular-nums">
                  {digitBuffer}
                </div>
              )}

              {countdownNextIdx !== null && currentEpisodes[countdownNextIdx] && (
                <div className="absolute bottom-4 right-4 max-w-xs p-4 rounded-xl bg-[#0d0f14]/95 border border-[#d81f56] space-y-2.5">
                  <p className="text-sm font-semibold text-white">
                    Up next: {currentEpisodes[countdownNextIdx].title}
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
                      className="px-3 py-1.5 text-xs font-semibold rounded-md bg-[#d81f56] text-white cursor-pointer"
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
                    {currentEpisodes.map((ep, idx) => (
                      <button
                        key={`${seriesPack}-${ep.number}`}
                        type="button"
                        onClick={() => {
                          setShowMiniGuide(false);
                          startEpisode(idx, 0);
                        }}
                        className={`w-full text-left px-2.5 py-2 rounded-md text-xs transition-colors cursor-pointer ${
                          idx === selectedEpIdx
                            ? 'bg-[#d81f56]/25 border border-[#d81f56] text-white'
                            : 'hover:bg-[#1a222e] text-[#cbd5e1]'
                        }`}
                      >
                        {String(ep.number).padStart(2, '0')} · {ep.title}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {showLiveSurf && sidebarMode === 'iptv' && (
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/95 via-[#090a0d]/92 to-transparent border-t border-white/10 p-3 z-25">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <div className="flex items-center gap-1 overflow-x-auto">
                      {[
                        { key: 'mix', label: 'Smart Mix' },
                        { key: '__radar', label: '⚡ Matches' },
                        { key: '__favs', label: '★ Favs' },
                        { key: 'Bangladesh', label: 'Bangladesh' },
                        { key: 'Pakistani', label: 'Pakistani' },
                        { key: 'Sports', label: 'Sports' },
                      ].map((cat) => (
                        <button
                          key={cat.key}
                          type="button"
                          onClick={() => {
                            setSurfCatFilter(cat.key);
                            if (surfTimerRef.current) window.clearTimeout(surfTimerRef.current);
                            surfTimerRef.current = window.setTimeout(() => setShowLiveSurf(false), 6500);
                          }}
                          className={`px-2 py-0.5 text-[10px] font-semibold rounded border whitespace-nowrap shrink-0 cursor-pointer ${
                            surfCatFilter === cat.key
                              ? 'bg-[#d81f56] border-[#d81f56] text-white'
                              : 'bg-white/5 border-white/15 text-[#cbd5e1] hover:text-white'
                          }`}
                        >
                          {cat.label}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowLiveSurf(false)}
                      aria-label="Close Quick Surf"
                      className="p-1 text-[#9ba3b2] hover:text-white cursor-pointer shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div
                    className="flex gap-2 overflow-x-auto pb-1"
                    onScroll={() => {
                      if (surfTimerRef.current) window.clearTimeout(surfTimerRef.current);
                      surfTimerRef.current = window.setTimeout(() => setShowLiveSurf(false), 6500);
                    }}
                  >
                    {surfChannels.length > 0 ? (
                      surfChannels.map(({ idx, ch }) => {
                        const ep = getChannelEpg(ch.tvgId);
                        const active = idx === selectedChIdx;
                        const snap = channelSnaps[stripQuery(ch.url)];
                        return (
                          <button
                            key={`surf-${idx}`}
                            type="button"
                            onClick={() => {
                              selectChannel(idx);
                              setShowLiveSurf(false);
                            }}
                            className={`relative overflow-hidden w-36 shrink-0 text-left p-2 rounded-lg border transition-colors cursor-pointer ${
                              active
                                ? 'bg-[#2a121b] border-[#d81f56] text-white'
                                : 'bg-[#12151e]/95 border-white/15 text-[#e4e7ee] hover:border-[#d81f56]/70'
                            }`}
                          >
                            {snap?.dataUrl && (
                              <img
                                src={snap.dataUrl}
                                alt=""
                                className="w-full h-14 object-cover rounded mb-1.5 border border-white/10"
                              />
                            )}
                            <div className="flex items-center justify-between mb-1">
                              <span className="text-[10px] font-bold text-[#ff8fb1] tabular-nums">
                                {String(idx + 1).padStart(3, '0')}
                              </span>
                              {ch.logo && (
                                <img
                                  src={ch.logo}
                                  alt=""
                                  onError={(e) => { e.currentTarget.style.display = 'none'; }}
                                  className="w-5 h-5 rounded bg-white object-contain p-0.5"
                                />
                              )}
                            </div>
                            <p className="text-[11px] font-semibold truncate">{displayChName(ch)}</p>
                            <p className="text-[10px] text-[#9ba3b2] truncate mt-0.5">
                              {ep.now ? ep.now.title : ch.group || 'Live'}
                            </p>
                          </button>
                        );
                      })
                    ) : (
                      <p className="text-[11px] text-[#9ba3b2] py-2 px-1">No channels in this category.</p>
                    )}
                  </div>
                </div>
              )}

              {/* LG Channels Left Translucent Overlay Guide Drawer */}
              {showFsGuide && sidebarMode === 'iptv' && (
                <div className="absolute inset-y-0 left-0 w-80 max-w-[85%] bg-[#090a0d]/92 backdrop-blur-md border-r border-white/15 flex flex-col p-3 z-30">
                  <div className="flex items-center justify-between pb-2 mb-2 border-b border-white/10">
                    <div>
                      <p className="text-xs font-bold text-white">Channel Guide</p>
                      <p className="text-[10px] text-[#ff8fb1] tabular-nums">{fsGuideFilteredChannels.length} channels</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowFsGuide(false)}
                      aria-label="Close channel guide"
                      className="p-1 text-[#9ba3b2] hover:text-white cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="relative mb-2">
                    <Search className="w-3 h-3 text-[#7c899c] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="search"
                      value={fsGuideSearch}
                      onChange={(e) => setFsGuideSearch(e.target.value)}
                      placeholder="Filter guide…"
                      className="w-full pl-7 pr-2.5 py-1.5 text-[11px] bg-[#141821] border border-white/15 rounded-md text-white placeholder:text-[#6f7c8f]"
                    />
                  </div>
                  <div className="flex items-center gap-1 overflow-x-auto pb-2 mb-1">
                    {['', '__radar', '__top20', '__favs', 'Bangladesh', 'Pakistani', 'Sports', 'Indian Bangla'].map((cat) => (
                      <button
                        key={cat || 'all'}
                        type="button"
                        onClick={() => setFsGuideCat(cat)}
                        className={`px-2 py-0.5 text-[10px] font-semibold rounded border whitespace-nowrap shrink-0 cursor-pointer ${
                          fsGuideCat === cat
                            ? 'bg-[#d81f56] border-[#d81f56] text-white'
                            : 'bg-white/5 border-white/15 text-[#9ba3b2] hover:text-white'
                        }`}
                      >
                        {cat === ''
                          ? 'All'
                          : cat === '__radar'
                          ? '⚡ Matches'
                          : cat === '__top20'
                          ? '★ Top 20'
                          : cat === '__favs'
                          ? '★ Favs'
                          : cat}
                      </button>
                    ))}
                  </div>
                  <div className="flex-1 overflow-y-auto space-y-1 pr-1">
                    {fsGuideFilteredChannels.map(({ ch, idx }) => {
                      const epg = getChannelEpg(ch.tvgId);
                      const active = idx === selectedChIdx;
                      return (
                        <button
                          key={`fsguide-${idx}`}
                          type="button"
                          onClick={() => {
                            selectChannel(idx);
                            setShowFsGuide(false);
                          }}
                          className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-md border text-left cursor-pointer ${
                            active
                              ? 'bg-[#d81f56]/30 border-[#d81f56] text-white'
                              : 'bg-white/[0.02] border-transparent hover:bg-white/10 text-[#e4e7ee]'
                          }`}
                        >
                          <span className="text-[10px] font-bold tabular-nums text-[#ff8fb1] w-6 text-right shrink-0">
                            {String(idx + 1).padStart(3, '0')}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-[11px] font-semibold truncate">{ch.name}</span>
                            <span className="block text-[9px] text-[#9ba3b2] truncate">
                              {epg.now ? epg.now.title : ch.group || 'Live'}
                            </span>
                            {epg.pct > 0 && (
                              <span className="block mt-0.5 h-0.5 rounded-full bg-white/15 overflow-hidden">
                                <span className="block h-full bg-[#d81f56]" style={{ width: `${epg.pct}%` }} />
                              </span>
                            )}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* LG Channels Auto-Hiding Fullscreen Bottom OSD HUD */}
              {isFullscreen && fsOsdVisible && activeChannel && (
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/95 via-[#090a0d]/90 to-transparent px-5 py-4 z-30">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <span className="px-2 py-1 rounded bg-[#d81f56] text-white text-xs font-bold tabular-nums shrink-0">
                        CH {String(selectedChIdx + 1).padStart(3, '0')}
                      </span>
                      {activeChannel.logo && (
                        <img
                          src={activeChannel.logo}
                          alt=""
                          onError={(e) => { e.currentTarget.style.display = 'none'; }}
                          className="w-8 h-8 rounded bg-white object-contain p-0.5 shrink-0"
                        />
                      )}
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-white truncate">{activeChannel.name}</p>
                        <p className="text-xs text-[#cbd5e1] truncate">
                          {activeChEpg.now ? `Now: ${activeChEpg.now.title}` : activeChannel.group || 'Live TV'}
                          {activeChEpg.next ? ` · Next: ${activeChEpg.next.title}` : ''}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <button
                        type="button"
                        onClick={() => setShowFsGuide((v) => !v)}
                        className="px-2.5 py-1 text-[11px] font-semibold rounded bg-white/10 hover:bg-[#d81f56] text-white cursor-pointer"
                      >
                        Guide
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowLiveSurf((v) => !v)}
                        className="px-2.5 py-1 text-[11px] font-semibold rounded bg-white/10 hover:bg-[#d81f56] text-white cursor-pointer"
                      >
                        Surf
                      </button>
                      <button
                        type="button"
                        onClick={() => stepSelection(-1)}
                        className="px-2 py-1 text-[11px] font-semibold rounded bg-white/10 hover:bg-[#d81f56] text-white cursor-pointer"
                      >
                        CH−
                      </button>
                      <button
                        type="button"
                        onClick={() => stepSelection(1)}
                        className="px-2 py-1 text-[11px] font-semibold rounded bg-white/10 hover:bg-[#d81f56] text-white cursor-pointer"
                      >
                        CH+
                      </button>
                      {prevChIdxRef.current >= 0 && (
                        <button
                          type="button"
                          onClick={() => selectChannel(prevChIdxRef.current)}
                          className="px-2.5 py-1 text-[11px] font-semibold rounded bg-white/10 hover:bg-[#d81f56] text-white cursor-pointer"
                        >
                          Last
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onToggleFavorite(activeChannel.url)}
                        className="px-2.5 py-1 text-[11px] font-semibold rounded bg-white/10 hover:bg-[#d81f56] text-[#ff8fb1] cursor-pointer"
                      >
                        {favorites[stripQuery(activeChannel.url)] ? '★ Fav' : '☆ Fav'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setStatsHudOpen((v) => !v)}
                        className="px-2.5 py-1 text-[11px] font-semibold rounded bg-white/10 hover:bg-[#d81f56] text-white cursor-pointer"
                      >
                        Stats
                      </button>
                      <button
                        type="button"
                        onClick={() => setShareModalOpen(true)}
                        className="px-2.5 py-1 text-[11px] font-semibold rounded bg-white/10 hover:bg-[#d81f56] text-white cursor-pointer"
                      >
                        Share
                      </button>
                      <button
                        type="button"
                        onClick={() => setStatsHudOpen((v) => !v)}
                        className="px-2.5 py-1 text-[11px] font-semibold rounded bg-white/10 hover:bg-[#d81f56] text-white cursor-pointer"
                      >
                        Stats
                      </button>
                      <button
                        type="button"
                        onClick={() => setShareModalOpen(true)}
                        className="px-2.5 py-1 text-[11px] font-semibold rounded bg-white/10 hover:bg-[#d81f56] text-white cursor-pointer"
                      >
                        Share
                      </button>
                      <button
                        type="button"
                        onClick={() => setScreenOffMode(true)}
                        className="px-2.5 py-1 text-[11px] font-semibold rounded bg-white/10 hover:bg-[#d81f56] text-white cursor-pointer"
                      >
                        Screen Off
                      </button>
                      <button
                        type="button"
                        onClick={toggleFullscreen}
                        className="px-2.5 py-1 text-[11px] font-semibold rounded bg-[#d81f56] text-white cursor-pointer"
                      >
                        Exit
                      </button>
                    </div>
                  </div>
                  {activeChEpg.pct > 0 && (
                    <div className="mt-2 h-1 w-full rounded-full bg-white/15 overflow-hidden">
                      <div className="h-full bg-[#d81f56]" style={{ width: `${activeChEpg.pct}%` }} />
                    </div>
                  )}
                </div>
              )}

              {/* Right-Edge LG Volume OSD */}
              {volumeOsdVisible && (
                <div className="absolute right-4 top-1/2 -translate-y-1/2 flex flex-col items-center gap-2 px-2.5 py-3 rounded-xl bg-[#0d0f14]/95 border border-white/15 z-35 pointer-events-none">
                  {isMuted || volumePct === 0 ? (
                    <VolumeX className="w-4 h-4 text-[#ff8fb1]" />
                  ) : (
                    <Volume2 className="w-4 h-4 text-[#ff8fb1]" />
                  )}
                  <div className="w-2 h-24 rounded-full bg-white/15 overflow-hidden flex flex-col justify-end">
                    <div
                      className="w-full bg-[#d81f56] transition-all"
                      style={{ height: `${isMuted ? 0 : volumePct}%` }}
                    />
                  </div>
                  <span className="text-[10px] font-bold text-white tabular-nums">
                    {isMuted ? 'MUTE' : `${volumePct}%`}
                  </span>
                </div>
              )}

              {/* Drifting Burn-In-Safe Audio-Only Screen-Off Overlay */}
              {screenOffMode && (
                <button
                  type="button"
                  onClick={() => {
                    idlePauseSinceRef.current = 0;
                    setScreenOffMode(false);
                  }}
                  className="absolute inset-0 bg-black flex flex-col items-center justify-center gap-2 text-center z-40 cursor-pointer"
                >
                  <div
                    className="flex flex-col items-center gap-1.5 transition-transform duration-700"
                    style={{
                      transform: [
                        'translate(0px, 0px)',
                        'translate(36px, -20px)',
                        'translate(-38px, 16px)',
                        'translate(26px, 24px)',
                        'translate(-28px, -24px)',
                        'translate(14px, -12px)',
                      ][screenOffDriftStep],
                    }}
                  >
                    <Moon className="w-8 h-8 text-[#d81f56]/75" />
                    <p className="font-mono text-lg font-bold text-[#f3efe6] tabular-nums">{clockText}</p>
                    <p className="text-xs font-semibold text-[#9ba3b2]">
                      Screen Off · {activeTitle}
                    </p>
                    <p className="text-[11px] text-[#6f7c8f]">Click anywhere or press Back to wake screen</p>
                  </div>
                </button>
              )}

              {/* Feature 6: Live Ad-Break Countdown Pill (positioned below watermark) */}
              {adBreakMode > 0 && adBreakLeftSec > 0 && (
                <button
                  type="button"
                  onClick={cycleAdBreakTimer}
                  title="Click to cycle or cancel Ad-Break Timer"
                  className="absolute top-11 left-3 z-35 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#3d2508]/95 border border-[#f59e0b] text-xs font-bold text-[#fde68a] shadow-lg cursor-pointer"
                >
                  <Timer className="w-3.5 h-3.5" />
                  <span>
                    {adBreakMode === 3 && adBreakOriginIdx !== null
                      ? `BOUNCE TO ${displayChName(channels[adBreakOriginIdx])} IN ${adBreakLeftSec}s`
                      : `AD MUTE · ${adBreakLeftSec}s`}
                  </span>
                </button>
              )}

              {/* Feature 7: Dual-Channel Live Corner PiP Box */}
              {dualPipIdx !== null && channels[dualPipIdx] && (
                <div className="absolute bottom-3 right-3 w-56 max-w-[42%] rounded-lg overflow-hidden bg-black border-2 border-[#38bdf8] shadow-2xl z-30">
                  <video ref={dualPipVideoRef} muted playsInline className="w-full aspect-video object-cover bg-black" />
                  <div className="flex items-center justify-between gap-1 px-2 py-1 bg-[#0b1320]/95 border-t border-white/10">
                    <span className="text-[10px] font-semibold text-[#bae6fd] truncate flex-1">
                      PiP: {displayChName(channels[dualPipIdx])}
                    </span>
                    <button
                      type="button"
                      onClick={swapDualPip}
                      title="Swap main & PiP"
                      className="px-1.5 py-0.5 text-[10px] font-bold rounded bg-white/10 text-white hover:bg-[#38bdf8] hover:text-black cursor-pointer"
                    >
                      ⇄
                    </button>
                    <button
                      type="button"
                      onClick={() => setDualPipIdx((i) => (i === null ? 0 : (i + 1) % channels.length))}
                      title="Next PiP channel"
                      className="px-1.5 py-0.5 text-[10px] font-bold rounded bg-white/10 text-white hover:bg-[#38bdf8] hover:text-black cursor-pointer"
                    >
                      CH+
                    </button>
                    <button
                      type="button"
                      onClick={() => setDualPipIdx(null)}
                      title="Close Dual PiP"
                      className="px-1.5 py-0.5 text-[10px] font-bold rounded bg-white/10 text-[#fca5a5] hover:bg-[#d81f56] hover:text-white cursor-pointer"
                    >
                      ✕
                    </button>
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
                <div className="absolute inset-[5%] border-2 border-dashed border-[#ff4c82] pointer-events-none z-30 flex items-start justify-center pt-1.5">
                  <span className="px-2 py-0.5 rounded bg-[#0d0f14]/90 text-[10px] font-semibold text-[#ff8fb1]">
                    5% TV Overscan Safe Area
                  </span>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 px-3.5 py-2.5 bg-[#0c0e13] border-t border-white/10">
              <button
                type="button"
                onClick={() => seekBy(-10)}
                disabled={!activeUrl}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md bg-white/5 border border-white/15 text-[#e4e7ee] hover:border-[#d81f56] disabled:opacity-40 cursor-pointer whitespace-nowrap shrink-0"
                aria-label="Rewind 10 seconds"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>10s</span>
              </button>
              <button
                type="button"
                onClick={togglePlay}
                disabled={!activeUrl}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-md bg-[#d81f56] text-white hover:bg-[#e92d65] disabled:opacity-40 cursor-pointer whitespace-nowrap shrink-0"
                aria-label="Play or pause"
              >
                {isPlaying ? <Pause className="w-3.5 h-3.5 fill-current" /> : <Play className="w-3.5 h-3.5 fill-current" />}
                <span>{isPlaying ? 'Pause' : 'Play'}</span>
              </button>
              <button
                type="button"
                onClick={() => seekBy(10)}
                disabled={!activeUrl}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md bg-white/5 border border-white/15 text-[#e4e7ee] hover:border-[#d81f56] disabled:opacity-40 cursor-pointer whitespace-nowrap shrink-0"
                aria-label="Forward 10 seconds"
              >
                <span>10s</span>
                <RotateCw className="w-3.5 h-3.5" />
              </button>
              {sidebarMode === 'iptv' ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      if (activeUrl) {
                        freezeLastTimeRef.current = -1;
                        freezeStallTicksRef.current = 0;
                        startSource(activeUrl, activeTitle);
                        setStatusMessage(`Reloading live edge for ${activeTitle}…`);
                      }
                    }}
                    disabled={!activeUrl}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md bg-white/5 border border-white/15 text-[#e4e7ee] hover:border-[#d81f56] disabled:opacity-40 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Live</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowLiveSurf((v) => !v)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      showLiveSurf
                        ? 'bg-[#2a121b] border-[#d81f56] text-[#ffd1df]'
                        : 'bg-white/5 border-white/15 text-[#e4e7ee] hover:border-[#d81f56]'
                    }`}
                  >
                    <ListVideo className="w-3.5 h-3.5" />
                    <span>Surf</span>
                  </button>
                  <button
                    type="button"
                    onClick={cycleAudioTrack}
                    disabled={!activeUrl}
                    title="Cycle HLS audio language track"
                    className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium rounded-md bg-white/5 border border-white/15 text-[#e4e7ee] hover:border-[#d81f56] disabled:opacity-40 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    <span>Audio{audioTracks.length > 1 ? ` ${audioTrackIdx + 1}/${audioTracks.length}` : ''}</span>
                  </button>
                  <button
                    type="button"
                    onClick={cycleCaptionTrack}
                    disabled={!activeUrl}
                    title="Cycle closed captions"
                    className={`inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium rounded-md border disabled:opacity-40 cursor-pointer whitespace-nowrap shrink-0 ${
                      subtitleTrackIdx >= 0
                        ? 'bg-[#2a121b] border-[#d81f56] text-[#ffd1df]'
                        : 'bg-white/5 border-white/15 text-[#e4e7ee] hover:border-[#d81f56]'
                    }`}
                  >
                    <Captions className="w-3.5 h-3.5" />
                    <span>CC</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setScreenOffMode((v) => !v)}
                    disabled={!activeUrl}
                    title="Turn off display while audio keeps playing"
                    className={`inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium rounded-md border disabled:opacity-40 cursor-pointer whitespace-nowrap shrink-0 ${
                      screenOffMode
                        ? 'bg-[#2a121b] border-[#d81f56] text-[#ffd1df]'
                        : 'bg-white/5 border-white/15 text-[#e4e7ee] hover:border-[#d81f56]'
                    }`}
                  >
                    <Moon className="w-3.5 h-3.5" />
                    <span>Screen Off</span>
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => handleRemoteCommand('SKIP_INTRO')}
                  disabled={!activeUrl}
                  className="px-2.5 py-1.5 text-xs font-medium rounded-md bg-white/5 border border-[#d81f56]/50 text-[#ff8fb1] hover:border-[#d81f56] disabled:opacity-40 cursor-pointer whitespace-nowrap shrink-0"
                >
                  Skip +85s
                </button>
              )}

              <span className="font-mono text-xs text-[#d6dbe6] tabular-nums whitespace-nowrap shrink-0 px-1">
                {formatTime(currentTime)} / {formatTime(duration)}
              </span>

              <input
                type="range"
                min={0}
                max={1000}
                value={seekValue}
                disabled={!activeUrl}
                aria-label="Seek video"
                onMouseDown={() => {
                  isSeekingRef.current = true;
                  setIsSeeking(true);
                }}
                onMouseUp={() => {
                  isSeekingRef.current = false;
                  setIsSeeking(false);
                }}
                onTouchStart={() => {
                  isSeekingRef.current = true;
                  setIsSeeking(true);
                }}
                onTouchEnd={() => {
                  isSeekingRef.current = false;
                  setIsSeeking(false);
                }}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (isYouTubeStream) {
                    if (ytDurationSec > 0) {
                      const nextTime = ytDurationSec * (val / 1000);
                      setYtCurrentSec(nextTime);
                      setCurrentTime(nextTime);
                      sendYtCommand('seekTo', [nextTime, true]);
                    }
                    return;
                  }
                  const v = videoRef.current;
                  if (v && Number.isFinite(v.duration) && v.duration > 0) {
                    const nextTime = v.duration * (val / 1000);
                    v.currentTime = nextTime;
                    setCurrentTime(nextTime);
                  }
                }}
                className="flex-1 min-w-[90px] accent-[#d81f56] h-1.5 cursor-pointer disabled:opacity-40"
              />

              <select
                value={playbackSpeed}
                onChange={(e) => setPlaybackSpeed(Number(e.target.value))}
                aria-label="Playback speed"
                className="px-2 py-1 text-xs font-mono bg-white/5 border border-white/15 rounded-md text-[#e4e7ee]"
              >
                <option value={0.75}>0.75x</option>
                <option value={1}>1.0x</option>
                <option value={1.25}>1.25x</option>
                <option value={1.5}>1.5x</option>
                <option value={2}>2.0x</option>
              </select>
            </div>

            {tickerEnabled && radarTickerItems.length > 0 && (
              <div className="flex items-center gap-2 px-3.5 py-1.5 bg-[#0a0c10] border-t border-white/10 overflow-x-auto">
                <span
                  className="px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider rounded text-white shrink-0"
                  style={{ backgroundColor: themeAccent }}
                >
                  Live Radar
                </span>
                <div className="flex items-center gap-3 overflow-x-auto text-[11px] text-[#cbd5e1] whitespace-nowrap">
                  {radarTickerItems.slice(0, 8).map((item) => (
                    <button
                      key={`ticker-${item.chIdx}`}
                      type="button"
                      onClick={() => {
                        setSidebarMode('iptv');
                        selectChannel(item.chIdx);
                      }}
                      className="hover:text-white cursor-pointer shrink-0"
                    >
                      <span className="font-semibold text-[#ff8fb1]">{item.label}:</span> {item.showTitle}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {tickerEnabled && radarTickerItems.length > 0 && (
              <div className="flex items-center gap-2 px-3.5 py-1.5 bg-[#0a0c10] border-t border-white/10 overflow-x-auto">
                <span
                  className="px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider rounded text-white shrink-0"
                  style={{ backgroundColor: themeAccent }}
                >
                  Live Radar
                </span>
                <div className="flex items-center gap-3 overflow-x-auto text-[11px] text-[#cbd5e1] whitespace-nowrap">
                  {radarTickerItems.slice(0, 8).map((item) => (
                    <button
                      key={`ticker-${item.chIdx}`}
                      type="button"
                      onClick={() => {
                        setSidebarMode('iptv');
                        selectChannel(item.chIdx);
                      }}
                      className="hover:text-white cursor-pointer shrink-0"
                    >
                      <span className="font-semibold text-[#ff8fb1]">{item.label}:</span> {item.showTitle}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {(isS2Pack || isYouTubeStream || subCues.length > 0) && (
              <div className="flex flex-wrap items-center gap-2 px-3.5 py-2 bg-[#0b1017] border-t border-[#1c2430] text-xs">
                <select
                  value={subSelectedUrl}
                  onChange={(e) => {
                    const url = e.target.value;
                    const epNum = BANGLA_SUB_EPISODES.find((n) => url.includes(`s02e${String(n).padStart(2, '0')}-bn.srt`));
                    loadBanglaSubtitle(url, epNum ? `Bangla S02E${String(epNum).padStart(2, '0')}` : '');
                  }}
                  aria-label="Select Bangla subtitle"
                  className="px-2 py-1 text-xs bg-[#12141b] border border-white/15 rounded-md text-[#e4e7ee]"
                >
                  <option value="">Bangla Sub: Off / Pick Episode</option>
                  {BANGLA_SUB_EPISODES.map((n) => {
                    const pad = String(n).padStart(2, '0');
                    const url = `${BANGLA_SUB_BASE_URL}s02e${pad}-bn.srt`;
                    return (
                      <option key={n} value={url}>
                        Bangla S02E{pad}
                      </option>
                    );
                  })}
                </select>
                <button
                  type="button"
                  onClick={() => setSubEnabled((v) => !v)}
                  className={`px-2 py-1 rounded-md border cursor-pointer ${
                    subEnabled && subCues.length
                      ? 'bg-[#2a121b] border-[#d81f56] text-[#ffd1df]'
                      : 'bg-[#12141b] border-white/15 text-[#9ba3b2]'
                  }`}
                >
                  {subEnabled ? 'Subs On' : 'Subs Off'}
                </button>
                <button
                  type="button"
                  onClick={syncToFirstDialogue}
                  disabled={!firstDialogueCue}
                  title="Skip the 2-minute intro credit banner and lock the first spoken line to now"
                  className="px-2 py-1 rounded-md border border-[#d81f56]/55 bg-[#241017] text-[#ffd1df] hover:border-[#d81f56] disabled:opacity-40 cursor-pointer whitespace-nowrap"
                >
                  Sync 1st Line
                </button>
                {([-300, -30, -2, 2, 30, 300] as const).map((delta) => (
                  <button
                    key={delta}
                    type="button"
                    onClick={() => updateSubOffset(subOffsetSec + delta)}
                    className="px-2 py-1 rounded-md border border-white/15 bg-[#12141b] text-[#d6dbe6] hover:border-[#d81f56] cursor-pointer tabular-nums"
                  >
                    {delta === -300
                      ? '−5m'
                      : delta === 300
                      ? '+5m'
                      : delta > 0
                      ? `+${delta}s`
                      : `−${Math.abs(delta)}s`}
                  </button>
                ))}
                {isYouTubeStream && (
                  <button
                    type="button"
                    onClick={() => {
                      ytGotApiRef.current = false;
                      setYtGotApi(false);
                      setSubManualRunning((v) => !v);
                    }}
                    className={`px-2 py-1 rounded-md border cursor-pointer ${
                      subManualRunning
                        ? 'bg-[#2a121b] border-[#d81f56] text-[#ffd1df]'
                        : 'bg-[#12141b] border-white/15 text-[#d6dbe6] hover:border-[#d81f56]'
                    }`}
                  >
                    {subManualRunning ? '⏸ Sync' : '▶ Sync'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    updateSubOffset(0);
                    if (isYouTubeStream) {
                      setYtCurrentSec(0);
                      setCurrentTime(0);
                    }
                  }}
                  className="px-2 py-1 rounded-md border border-white/15 bg-[#12141b] text-[#9ba3b2] hover:text-white cursor-pointer"
                >
                  Reset
                </button>
                <span className="font-mono text-[11px] text-[#ff8fb1] tabular-nums ml-auto">
                  {subLoading
                    ? 'Loading Bangla SRT…'
                    : subError
                    ? subError
                    : subCues.length
                    ? `${subLabel || 'SRT'} · ${formatSignedOffset(subOffsetSec)}`
                    : 'No sub loaded'}
                </span>
                {firstDialogueCue && firstDialogueCue.start >= 30 && subCues.length > 0 && (
                  <p className="w-full text-[11px] text-[#9ba3b2] pt-0.5">
                    Tip: GitHub Bangla SRTs include a ~{formatTime(firstDialogueCue.start)} Turkish intro banner. Pause right when the first line is spoken and click <span className="text-[#ff8fb1]">Sync 1st Line</span> (offset saves automatically).
                  </p>
                )}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 bg-[#0d0f14] border-t border-white/10">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => stepSelection(-1)}
                disabled={sidebarMode === 'episodes' ? selectedEpIdx <= 0 : selectedChIdx <= 0}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md border border-white/15 bg-white/5 text-[#e4e7ee] hover:border-[#d81f56] disabled:opacity-35 cursor-pointer whitespace-nowrap shrink-0"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Prev</span>
              </button>
              <button
                type="button"
                onClick={() => stepSelection(1)}
                disabled={
                  sidebarMode === 'episodes'
                    ? selectedEpIdx >= currentEpisodes.length - 1
                    : selectedChIdx >= channels.length - 1
                }
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md border border-white/15 bg-white/5 text-[#e4e7ee] hover:border-[#d81f56] disabled:opacity-35 cursor-pointer whitespace-nowrap shrink-0"
              >
                <span>Next</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={toggleAutoNext}
                className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  autoNext
                    ? 'bg-[#2a121b] border-[#d81f56] text-[#ffd1df]'
                    : 'bg-white/5 border-white/15 text-[#9ba3b2] hover:text-white'
                }`}
              >
                Auto-Next: {autoNext ? 'On' : 'Off'}
              </button>
            </div>

            <div className="flex items-center gap-3 text-xs text-[#9ba3b2] min-w-0">
              <span className="truncate max-w-[300px] text-[#ff8fb1]" role="status">
                {statusMessage}
              </span>
              {activeEpisode?.providerUrl && (
                <a
                  href={activeEpisode.providerUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[#ff8fb1] hover:text-white whitespace-nowrap shrink-0"
                >
                  <span>Provider</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
          </div>
        </section>

        {/* Right: Flush LG Channels Guide Sidebar */}
        <aside className="flex flex-col bg-[#101218] border-l border-white/10 p-3.5 min-h-0 max-h-[680px]">
          <div className="flex items-center border-b border-white/10 mb-3">
            <button
              type="button"
              onClick={() => {
                setSidebarMode('iptv');
                setSearch('');
              }}
              className={`flex-1 py-2 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                sidebarMode === 'iptv'
                  ? 'border-[#d81f56] text-white'
                  : 'border-transparent text-[#9ba3b2] hover:text-white'
              }`}
            >
              Live TV ({channels.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setSidebarMode('episodes');
                setSearch('');
              }}
              className={`flex-1 py-2 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                sidebarMode === 'episodes'
                  ? 'border-[#d81f56] text-white'
                  : 'border-transparent text-[#9ba3b2] hover:text-white'
              }`}
            >
              On Demand ({currentEpisodes.length})
            </button>
          </div>

          {sidebarMode === 'episodes' && s2Episodes.length > 0 && (
            <div className="flex items-center gap-1 p-1 bg-[#0a0c10] rounded-lg border border-white/10 mb-2.5">
              <button
                type="button"
                onClick={() => {
                  setSeriesPack('s2');
                  setSelectedEpIdx(-1);
                  setSearch('');
                }}
                className={`flex-1 py-1.5 px-2 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  isS2Pack
                    ? 'bg-[#d81f56] text-white'
                    : 'text-[#9ba3b2] hover:text-white'
                }`}
              >
                Season 2 · YT ({s2Episodes.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  setSeriesPack('s1');
                  setSelectedEpIdx(-1);
                  setSearch('');
                }}
                className={`flex-1 py-1.5 px-2 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  !isS2Pack
                    ? 'bg-[#d81f56] text-white'
                    : 'text-[#9ba3b2] hover:text-white'
                }`}
              >
                Season 1 · HLS ({episodes.length})
              </button>
            </div>
          )}

          {onOpenPlaylist && (
            <button
              type="button"
              onClick={onOpenPlaylist}
              className="w-full mb-2.5 py-1.5 px-3 text-xs font-semibold rounded-md bg-[#d81f56] text-white hover:bg-[#e92d65] transition-colors cursor-pointer whitespace-nowrap"
            >
              + Add Playlist
            </button>
          )}

          <div className="relative mb-2.5">
            <Search className="w-3.5 h-3.5 text-[#7c899c] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setChannelPage(0);
              }}
              placeholder={sidebarMode === 'episodes' ? 'Search episode…' : 'Search channels…'}
              aria-label={sidebarMode === 'episodes' ? 'Search episodes' : 'Search channels'}
              className="w-full pl-8 pr-3 py-2 text-xs bg-[#0d1117] border border-[#2a3444] rounded-lg text-[#f3efe6] placeholder:text-[#6f7c8f]"
            />
          </div>

          {sidebarMode === 'iptv' && (
            <div className="space-y-2 mb-2.5">
              <div className="flex items-center gap-1 overflow-x-auto pb-1">
                {[
                  { label: 'All', value: '' },
                  { label: '⚡ Matches', value: '__radar' },
                  { label: '📺 With EPG', value: '__epg' },
                  { label: '🛡 Mirrored', value: '__mirrored' },
                  ...groups.slice(0, 12).map((g) => ({ label: g, value: g })),
                ].map((it) => {
                  const selected = !onlyFavorites && !onlyRecent && !showMyTopOnly && groupFilter === it.value;
                  return (
                    <button
                      key={it.label}
                      type="button"
                      onClick={() => {
                        setOnlyFavorites(false);
                        setOnlyRecent(false);
                        setShowMyTopOnly(false);
                        setGroupFilter(it.value);
                        setChannelPage(0);
                      }}
                      className={`px-2 py-1 text-[10px] font-semibold rounded border whitespace-nowrap shrink-0 cursor-pointer ${
                        selected
                          ? it.value === '__radar'
                            ? 'bg-[#b45309] border-[#f59e0b] text-white'
                            : 'bg-[#d81f56] border-[#d81f56] text-white'
                          : 'bg-[#0d1117] border-[#2a3444] text-[#9ba3b2] hover:text-white'
                      }`}
                    >
                      {it.label}
                    </button>
                  );
                })}
              </div>
              <div className="flex items-center gap-1 flex-wrap">
                <select
                  value={groupFilter}
                  onChange={(e) => {
                    setOnlyFavorites(false);
                    setOnlyRecent(false);
                    setShowMyTopOnly(false);
                    setGroupFilter(e.target.value);
                    setChannelPage(0);
                  }}
                  aria-label="Filter by group"
                  className="flex-1 min-w-[100px] px-2 py-1.5 text-xs bg-[#0d1117] border border-[#2a3444] rounded-lg text-[#f3efe6]"
                >
                  <option value="">All ({channels.length})</option>
                  <option value="__radar">⚡ Live Matches &amp; Breaking News</option>
                  <option value="__epg">📺 Channels with 24h EPG</option>
                  <option value="__mirrored">🛡 Multi-Source Backup Channels</option>
                  {groups.map((g) => (
                    <option key={g} value={g}>
                      {g} ({groupCounts[g]})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => {
                    setOnlyFavorites((v) => !v);
                    setOnlyRecent(false);
                    setShowMyTopOnly(false);
                    setChannelPage(0);
                  }}
                  className={`inline-flex items-center gap-1 px-2 py-1.5 text-[11px] font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    onlyFavorites
                      ? 'border-[#d81f56] bg-[#2a121b] text-[#ffd1df]'
                      : 'border-[#2a3444] bg-[#0d1117] text-[#94a3b8] hover:text-[#f3efe6]'
                  }`}
                >
                  <Star className={`w-3 h-3 ${onlyFavorites ? 'fill-current' : ''}`} />
                  <span>Favs</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowMyTopOnly((v) => !v);
                    setOnlyFavorites(false);
                    setOnlyRecent(false);
                    setChannelPage(0);
                  }}
                  className={`px-2 py-1.5 text-[11px] font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    showMyTopOnly
                      ? 'border-[#d81f56] bg-[#2a121b] text-[#ffd1df]'
                      : 'border-[#2a3444] bg-[#0d1117] text-[#94a3b8] hover:text-[#f3efe6]'
                  }`}
                >
                  Top 20 ({customTopList.length})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOnlyRecent((v) => !v);
                    setOnlyFavorites(false);
                    setShowMyTopOnly(false);
                    setChannelPage(0);
                  }}
                  className={`px-2 py-1.5 text-[11px] font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    onlyRecent
                      ? 'border-[#d81f56] bg-[#2a121b] text-[#ffd1df]'
                      : 'border-[#2a3444] bg-[#0d1117] text-[#94a3b8] hover:text-[#f3efe6]'
                  }`}
                >
                  Recent
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const next = !favFirstMode;
                    setFavFirstMode(next);
                    setChannelPage(0);
                    try {
                      localStorage.setItem('ashika.studio.favFirst', next ? '1' : '0');
                    } catch {
                      // ignore
                    }
                  }}
                  title="Pin starred favourites to top of All/group lists"
                  className={`px-2 py-1.5 text-[11px] font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    favFirstMode
                      ? 'border-[#d81f56] bg-[#2a121b] text-[#ffd1df]'
                      : 'border-[#2a3444] bg-[#0d1117] text-[#94a3b8] hover:text-[#f3efe6]'
                  }`}
                >
                  ★ Top
                </button>
              </div>
              {/* Feature 1: Quick Speed-Dial 1–9 Strip */}
              {Object.keys(speedDials).length > 0 && (
                <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
                  {(['1', '2', '3', '4', '5', '6', '7', '8', '9'] as const).map((slot) => {
                    const key = speedDials[slot];
                    if (!key) return null;
                    const ch = channels.find((c) => stripQuery(c.url) === key);
                    if (!ch) return null;
                    return (
                      <button
                        key={slot}
                        type="button"
                        onClick={() => triggerSpeedDial(slot)}
                        className="px-2 py-0.5 text-[10px] font-semibold rounded border border-[#d81f56]/50 bg-[#241017] text-[#ffd1df] hover:bg-[#d81f56] hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        [{slot}] {displayChName(ch)}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          <div className="flex-1 overflow-y-auto pr-1 space-y-1.5">
            {sidebarMode === 'episodes' ? (
              filteredEpisodes.length > 0 ? (
                filteredEpisodes.map(({ ep, idx }) => {
                  const health = !isS2Pack ? healthMap[ep.number] : undefined;
                  const prog = progressMap[progressKey(ep.number)];
                  const pct =
                    prog && !prog.watched && prog.duration > 0 && prog.time > 0
                      ? Math.max(2, Math.min(99, Math.round((prog.time / prog.duration) * 100)))
                      : 0;
                  const active = idx === selectedEpIdx;
                  return (
                    <button
                      key={`${seriesPack}-${ep.number}`}
                      type="button"
                      onClick={() => startEpisode(idx, 0)}
                      className={`w-full flex items-center gap-2.5 px-2 py-2 rounded-md border text-left transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#d81f56]/25 border-[#d81f56] text-white'
                          : 'bg-transparent border-transparent border-b-white/5 text-[#e4e7ee] hover:bg-white/5'
                      }`}
                    >
                      <img
                        src={ep.artwork || episodePosterUri(ep.number)}
                        alt=""
                        loading="lazy"
                        className="w-14 h-8 rounded object-cover border border-white/10 shrink-0"
                      />
                      <span className="flex-1 min-w-0">
                        <span className="block text-xs font-medium truncate">{ep.title}</span>
                        <span className="block text-[10px] text-[#9ba3b2] tabular-nums mt-0.5 truncate">
                          {isS2Pack
                            ? ep.subtitleUrl
                              ? `YouTube · ${ep.subtitleLabel || 'Bangla Sub'}`
                              : 'YouTube · Pick Bangla sub below'
                            : health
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
                          <span className="block mt-1 h-1 rounded-full bg-white/15 overflow-hidden">
                            <span
                              className="block h-full bg-[#d81f56]"
                              style={{ width: `${pct}%` }}
                            />
                          </span>
                        )}
                      </span>
                    </button>
                  );
                })
              ) : (
                <p className="text-xs text-[#9ba3b2] py-6 text-center">No episodes match your search.</p>
              )
            ) : pagedChannels.length > 0 ? (
              pagedChannels.map(({ ch, idx }) => {
                const fav = Boolean(favorites[stripQuery(ch.url)]);
                const active = idx === selectedChIdx;
                const mirrors = getMirrors(ch);
                const epg = getChannelEpg(ch.tvgId);
                return (
                  <div
                    key={`${ch.id}-${idx}`}
                    className={`flex items-center gap-1 p-1 rounded-md border transition-colors ${
                      active
                        ? 'bg-[#d81f56]/25 border-[#d81f56]'
                        : 'bg-transparent border-transparent border-b-white/5 hover:bg-white/5'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => selectChannel(idx)}
                      className="flex-1 min-w-0 flex items-center gap-2 text-left px-1.5 py-1.5 rounded-md cursor-pointer"
                    >
                      <span
                        className={`text-[11px] font-bold tabular-nums w-7 text-right shrink-0 ${
                          active ? 'text-[#ff8fb1]' : 'text-[#8e96a6]'
                        }`}
                      >
                        {String(idx + 1).padStart(3, '0')}
                      </span>
                      {ch.logo && (
                        <img
                          src={ch.logo}
                          alt=""
                          loading="lazy"
                          onError={(e) => {
                            e.currentTarget.style.display = 'none';
                          }}
                          className="w-6 h-6 rounded bg-white object-contain p-0.5 shrink-0"
                        />
                      )}
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1 text-xs font-medium text-white truncate">
                          <span className="truncate">{displayChName(ch)}</span>
                          {(isLiveEventShow(epg.now?.title) || isLiveEventShow(epg.next?.title)) && (
                            <span className="inline-flex items-center gap-0.5 px-1 py-0.5 rounded bg-[#92400e] text-[#fde68a] text-[8px] font-bold shrink-0">
                              <Zap className="w-2.5 h-2.5" />
                              LIVE
                            </span>
                          )}
                          {mirrors.length > 1 && (
                            <span className="text-[9px] font-bold text-[#8fd3ff] shrink-0">
                              ×{mirrors.length}
                            </span>
                          )}
                        </span>
                        <span className="block text-[10px] text-[#9ba3b2] truncate mt-0.5">
                          {epg.now ? `Now: ${epg.now.title}` : ch.group || 'Other'}
                        </span>
                        {epg.pct > 0 && (
                          <span className="block mt-1 h-0.5 rounded-full bg-white/15 overflow-hidden">
                            <span className="block h-full bg-[#d81f56]" style={{ width: `${epg.pct}%` }} />
                          </span>
                        )}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleFavorite(ch.url)}
                      aria-label={fav ? `Remove ${ch.name} from favourites` : `Add ${ch.name} to favourites`}
                      className="w-7 h-7 flex items-center justify-center rounded-md text-[#ff8fb1] hover:bg-white/10 cursor-pointer shrink-0"
                    >
                      <Star className={`w-3.5 h-3.5 ${fav ? 'fill-current' : ''}`} />
                    </button>
                  </div>
                );
              })
            ) : (
              <p className="text-xs text-[#9ba3b2] py-6 text-center">No channels match this filter.</p>
            )}
          </div>
          {sidebarMode === 'iptv' && totalChannelPages > 1 && (
            <div className="flex items-center justify-between gap-2 pt-2 mt-2 border-t border-white/10">
              <button
                type="button"
                disabled={safeChannelPage <= 0}
                onClick={() => setChannelPage((p) => Math.max(0, p - 1))}
                className="px-2.5 py-1 text-[11px] font-medium rounded border border-white/15 bg-white/5 text-[#e4e7ee] disabled:opacity-40 cursor-pointer"
              >
                Prev
              </button>
              <span className="text-[11px] text-[#9ba3b2] tabular-nums">
                {safeChannelPage + 1} / {totalChannelPages} ({filteredChannels.length})
              </span>
              <button
                type="button"
                disabled={safeChannelPage >= totalChannelPages - 1}
                onClick={() => setChannelPage((p) => Math.min(totalChannelPages - 1, p + 1))}
                className="px-2.5 py-1 text-[11px] font-medium rounded border border-white/15 bg-white/5 text-[#e4e7ee] disabled:opacity-40 cursor-pointer"
              >
                Next
              </button>
            </div>
          )}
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
            {s2Episodes.length > 0
              ? `${s2Episodes.length} Season 2 YouTube (${s2SubCount} Bangla subs) · ${episodes.length} Season 1 HLS`
              : `${episodes.length} episodes bundled`}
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
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-white/15 bg-white/5 text-[#e4e7ee] hover:border-[#d81f56] disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Activity className="w-3.5 h-3.5" />
            <span>{checkingStreams ? 'Checking…' : 'Check all streams'}</span>
          </button>
          <button
            type="button"
            onClick={onRefreshStreams}
            disabled={refreshingStreams}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-white/15 bg-white/5 text-[#e4e7ee] hover:border-[#d81f56] disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshingStreams ? 'animate-spin' : ''}`} />
            <span>{refreshingStreams ? 'Refreshing tokens…' : 'Refresh HLS tokens'}</span>
          </button>
          <button
            type="button"
            onClick={onDownloadM3u}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-white/15 bg-white/5 text-[#e4e7ee] hover:border-[#d81f56] cursor-pointer whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download playlist.m3u</span>
          </button>
        </div>
      </div>
      {/* v2.0.0 Searchable 24h EPG Modal + 3h LG Channels Timeline Grid */}
      {showEpgModal && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="w-full max-w-4xl max-h-[86vh] flex flex-col rounded-xl bg-[#101218] border border-white/15 overflow-hidden shadow-2xl">
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-white/10 bg-[#0d0f14]">
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-[#d81f56]" />
                <h2 className="text-sm font-semibold text-white">
                  24h TV Program Guide ({Object.keys(bdixEpg).length} channels · {epgEntries.length} shown)
                </h2>
              </div>
              <div className="flex items-center gap-2">
                <div className="flex items-center rounded-md border border-white/15 bg-[#141821] p-0.5">
                  <button
                    type="button"
                    onClick={() => setEpgViewMode('list')}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded cursor-pointer ${
                      epgViewMode === 'list' ? 'bg-[#d81f56] text-white' : 'text-[#9ba3b2] hover:text-white'
                    }`}
                  >
                    <List className="w-3 h-3" />
                    <span>List</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setEpgViewMode('timeline')}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded cursor-pointer ${
                      epgViewMode === 'timeline' ? 'bg-[#d81f56] text-white' : 'text-[#9ba3b2] hover:text-white'
                    }`}
                  >
                    <LayoutGrid className="w-3 h-3" />
                    <span>3h Timeline</span>
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setShowEpgModal(false)}
                  className="p-1.5 rounded-md text-[#9ba3b2] hover:text-white hover:bg-white/10 cursor-pointer"
                  aria-label="Close EPG guide"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="p-3 border-b border-white/10 bg-[#0c0e13] space-y-2.5">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#7c899c] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={epgSearch}
                  onChange={(e) => setEpgSearch(e.target.value)}
                  placeholder="Search shows or channels (e.g. news, cricket, movie)…"
                  className="w-full pl-8 pr-3 py-2 text-xs bg-[#141821] border border-white/15 rounded-lg text-white placeholder:text-[#6f7c8f]"
                />
              </div>
              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                {[
                  { key: '', label: 'All' },
                  { key: '__radar', label: '⚡ Live Matches & News' },
                  { key: '__favs', label: '★ Favs' },
                  { key: 'Bangladesh', label: 'Bangladesh' },
                  { key: 'Pakistani', label: 'Pakistani' },
                  { key: 'Sports', label: 'Sports' },
                  { key: 'Indian Bangla', label: 'Indian Bangla' },
                  { key: 'Hindi', label: 'Hindi' },
                  { key: 'Movies', label: 'Movies' },
                  { key: 'Music', label: 'Music' },
                  { key: 'News', label: 'News' },
                  { key: 'Kids', label: 'Kids' },
                ].map((cat) => (
                  <button
                    key={cat.key || 'all'}
                    type="button"
                    onClick={() => setEpgCatFilter(cat.key)}
                    className={`px-2.5 py-1 text-[11px] font-semibold rounded border whitespace-nowrap shrink-0 cursor-pointer ${
                      epgCatFilter === cat.key
                        ? 'bg-[#d81f56] border-[#d81f56] text-white'
                        : 'bg-[#141821] border-white/15 text-[#9ba3b2] hover:text-white'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex-1 overflow-y-auto p-3 space-y-2">
              {epgEntries.length > 0 ? (
                epgViewMode === 'timeline' ? (
                  (() => {
                    const nowSec = Math.floor(Date.now() / 1000);
                    const windowSec = 3 * 3600;
                    const winStart = nowSec;
                    const winEnd = nowSec + windowSec;
                    const slots = [0, 30, 60, 90, 120, 150];
                    return (
                      <div className="space-y-1.5 min-w-[640px]">
                        <div className="flex items-center gap-2 pb-1.5 border-b border-white/10 text-[10px] font-semibold text-[#9ba3b2]">
                          <div className="w-40 shrink-0 pl-1 text-[#ff8fb1]">Channel</div>
                          <div className="flex-1 relative flex justify-between px-1">
                            {slots.map((m) => (
                              <span key={m} className="tabular-nums">
                                {m === 0 ? 'NOW' : new Date((winStart + m * 60) * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                              </span>
                            ))}
                          </div>
                        </div>
                        {epgEntries.slice(0, 60).map((item) => {
                          const visibleProgs = item.items.filter(([s, e]) => e > winStart && s < winEnd);
                          return (
                            <div key={`tl-${item.tvgId}`} className="flex items-stretch gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  if (item.chIdx >= 0) {
                                    setSidebarMode('iptv');
                                    selectChannel(item.chIdx);
                                    setShowEpgModal(false);
                                  }
                                }}
                                disabled={item.chIdx < 0}
                                className="w-40 shrink-0 text-left px-2 py-2 rounded-md bg-[#161a24] border border-white/10 hover:border-[#d81f56] cursor-pointer disabled:opacity-60"
                              >
                                <p className="text-[11px] font-semibold text-white truncate">
                                  {item.chIdx >= 0 ? `${String(item.chIdx + 1).padStart(3, '0')} ` : ''}
                                  {item.chName}
                                </p>
                                <p className="text-[9px] text-[#9ba3b2] truncate">{item.chGroup || item.tvgId}</p>
                              </button>
                              <div className="flex-1 relative h-12 rounded-md bg-[#131620] border border-white/10 overflow-hidden">
                                <div className="absolute inset-y-0 left-0 w-0.5 bg-[#d81f56] z-10" />
                                {visibleProgs.length > 0 ? (
                                  visibleProgs.map(([s, e, title], idx) => {
                                    const clampedStart = Math.max(winStart, s);
                                    const clampedStop = Math.min(winEnd, e);
                                    const leftPct = ((clampedStart - winStart) / windowSec) * 100;
                                    const widthPct = Math.max(4, ((clampedStop - clampedStart) / windowSec) * 100);
                                    const isLive = s <= nowSec && e > nowSec;
                                    const reminded = !isLive && reminders.some((r) => r.tvgId === item.tvgId && r.startSec === s);
                                    return (
                                      <button
                                        key={`${s}-${idx}`}
                                        type="button"
                                        title={`${title} (${new Date(s * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}–${new Date(e * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})`}
                                        onClick={() => {
                                          if (isLive && item.chIdx >= 0) {
                                            setSidebarMode('iptv');
                                            selectChannel(item.chIdx);
                                            setShowEpgModal(false);
                                          } else if (!isLive && s > nowSec) {
                                            toggleReminder(item.tvgId, item.chName, { start: s, title });
                                          }
                                        }}
                                        style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                                        className={`absolute inset-y-1 px-2 text-left rounded border overflow-hidden cursor-pointer transition-colors ${
                                          isLive
                                            ? 'bg-[#2a121b] border-[#d81f56] text-white'
                                            : reminded
                                            ? 'bg-[#241a29] border-[#ff8fb1] text-[#ffd1df]'
                                            : 'bg-[#191e2c] border-white/10 text-[#cbd5e1] hover:border-[#d81f56]/60'
                                        }`}
                                      >
                                        <p className="text-[10px] font-semibold truncate">
                                          {reminded ? '🔔 ' : ''}
                                          {title}
                                        </p>
                                        <p className="text-[9px] text-[#9ba3b2] tabular-nums truncate">
                                          {new Date(s * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                        </p>
                                      </button>
                                    );
                                  })
                                ) : (
                                  <span className="flex items-center h-full px-3 text-[10px] text-[#6f7c8f]">
                                    No upcoming slots in 3h window
                                  </span>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })()
                ) : (
                  epgEntries.map((item) => {
                    const nowSec = Math.floor(Date.now() / 1000);
                    const isReminded =
                      item.next && reminders.some((r) => r.tvgId === item.tvgId && r.startSec === item.next?.start);
                    return (
                      <div
                        key={item.tvgId}
                        className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-lg bg-[#161a24] border border-white/10"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-semibold text-[#ff8fb1] truncate">
                            {item.chIdx >= 0 ? `${String(item.chIdx + 1).padStart(3, '0')} · ${item.chName}` : item.tvgId}
                          </p>
                          <p className="text-xs text-[#e4e7ee] truncate mt-0.5">
                            {item.now
                              ? `Now: ${item.now.title} (${new Date(item.now.start * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}–${new Date(item.now.stop * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})`
                              : 'Now: No current listing'}
                          </p>
                          <p className="text-[11px] text-[#9ba3b2] truncate mt-0.5">
                            {item.next
                              ? `Next: ${item.next.title} (${new Date(item.next.start * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})`
                              : 'Next: —'}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {item.chIdx >= 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                setSidebarMode('iptv');
                                selectChannel(item.chIdx);
                                setShowEpgModal(false);
                              }}
                              className="px-2.5 py-1 text-[11px] font-semibold rounded-md bg-[#d81f56] text-white hover:bg-[#e92d65] cursor-pointer"
                            >
                              Watch
                            </button>
                          )}
                          {item.next && item.next.start > nowSec && (
                            <button
                              type="button"
                              onClick={() => toggleReminder(item.tvgId, item.chName, item.next!)}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md border cursor-pointer ${
                                isReminded
                                  ? 'bg-[#2a121b] border-[#d81f56] text-[#ffd1df]'
                                  : 'bg-white/5 border-white/15 text-[#e4e7ee] hover:border-[#d81f56]'
                              }`}
                            >
                              <Bell className="w-3 h-3" />
                              <span>{isReminded ? 'Reminded' : 'Remind'}</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )
              ) : (
                <p className="text-xs text-[#9ba3b2] text-center py-8">
                  {Object.keys(bdixEpg).length ? 'No programs or channels match your filter.' : 'No EPG data loaded yet.'}
                </p>
              )}
              {/* Feature 5: Anti-Buffer, Audio Normalizer, Themes & Storage Inspector */}
              <section className="p-3.5 rounded-lg bg-[#161a24] border border-white/10 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-semibold text-white">5. Anti-Buffer Guard, Audio, Visual HUD &amp; Themes</h3>
                  <span className="text-[11px] text-[#8fd3ff] font-mono">Audio: {audioNodeStatus}</span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const next = !antiBufferEnabled;
                      setAntiBufferEnabled(next);
                      try {
                        localStorage.setItem('ashika.studio.antiBuffer', next ? '1' : '0');
                      } catch {
                        // ignore
                      }
                    }}
                    className={`px-2.5 py-1.5 rounded border font-semibold cursor-pointer ${
                      antiBufferEnabled
                        ? 'bg-[#2a121b] border-[#d81f56] text-[#ffd1df]'
                        : 'bg-[#0d1117] border-white/15 text-[#9ba3b2]'
                    }`}
                  >
                    Anti-Buffer Guard: {antiBufferEnabled ? 'ON' : 'OFF'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const next = !liveGuardEnabled;
                      setLiveGuardEnabled(next);
                      try {
                        localStorage.setItem('ashika.studio.liveGuard', next ? '1' : '0');
                      } catch {
                        // ignore
                      }
                    }}
                    className={`px-2.5 py-1.5 rounded border font-semibold cursor-pointer ${
                      liveGuardEnabled
                        ? 'bg-[#2a121b] border-[#d81f56] text-[#ffd1df]'
                        : 'bg-[#0d1117] border-white/15 text-[#9ba3b2]'
                    }`}
                  >
                    Live Edge Catch-Up: {liveGuardEnabled ? 'ON' : 'OFF'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRemoteCommand('NORMALIZER')}
                    className={`px-2.5 py-1.5 rounded border font-semibold cursor-pointer ${
                      audioNormEnabled
                        ? 'bg-[#2a121b] border-[#d81f56] text-[#ffd1df]'
                        : 'bg-[#0d1117] border-white/15 text-[#9ba3b2]'
                    }`}
                  >
                    Loudness Norm (X): {audioNormEnabled ? 'ON' : 'OFF'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const next = !voiceBoostEnabled;
                      setVoiceBoostEnabled(next);
                      try {
                        localStorage.setItem('ashika.studio.voiceBoost', next ? '1' : '0');
                      } catch {
                        // ignore
                      }
                    }}
                    className={`px-2.5 py-1.5 rounded border font-semibold cursor-pointer ${
                      voiceBoostEnabled
                        ? 'bg-[#2a121b] border-[#d81f56] text-[#ffd1df]'
                        : 'bg-[#0d1117] border-white/15 text-[#9ba3b2]'
                    }`}
                  >
                    Voice Boost: {voiceBoostEnabled ? 'ON' : 'OFF'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRemoteCommand('CORNER_CLOCK')}
                    className={`px-2.5 py-1.5 rounded border font-semibold cursor-pointer ${
                      cornerClockEnabled
                        ? 'bg-[#2a121b] border-[#d81f56] text-[#ffd1df]'
                        : 'bg-[#0d1117] border-white/15 text-[#9ba3b2]'
                    }`}
                  >
                    Corner Clock (C): {cornerClockEnabled ? 'ON' : 'OFF'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const next = !tickerEnabled;
                      setTickerEnabled(next);
                      try {
                        localStorage.setItem('ashika.studio.ticker', next ? '1' : '0');
                      } catch {
                        // ignore
                      }
                    }}
                    className={`px-2.5 py-1.5 rounded border font-semibold cursor-pointer ${
                      tickerEnabled
                        ? 'bg-[#2a121b] border-[#d81f56] text-[#ffd1df]'
                        : 'bg-[#0d1117] border-white/15 text-[#9ba3b2]'
                    }`}
                  >
                    Live Radar Ticker: {tickerEnabled ? 'ON' : 'OFF'}
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <span className="text-[11px] text-[#9ba3b2]">Accent Theme:</span>
                  {(['crimson', 'oled', 'emerald', 'gold'] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => {
                        setThemePreset(t);
                        try {
                          localStorage.setItem('ashika.studio.theme', t);
                        } catch {
                          // ignore
                        }
                      }}
                      className={`px-2.5 py-1 rounded border text-[11px] capitalize cursor-pointer ${
                        themePreset === t
                          ? 'bg-[#2a121b] border-[#d81f56] text-[#ffd1df] font-semibold'
                          : 'bg-[#0d1117] border-white/15 text-[#9ba3b2]'
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </section>

              {/* Feature 6: Storage & Cache Inspector */}
              <section className="p-3.5 rounded-lg bg-[#161a24] border border-white/10 flex flex-wrap items-center justify-between gap-2">
                <div className="space-y-0.5">
                  <h3 className="font-semibold text-white flex items-center gap-1.5">
                    <HardDrive className="w-3.5 h-3.5 text-[#ff8fb1]" />
                    <span>6. Storage &amp; Snapshot Cache Inspector</span>
                  </h3>
                  <p className="text-[11px] text-[#9ba3b2] font-mono">
                    {storageStats.keys} keys · ~{storageStats.totalKb} KB used · {storageStats.snaps}/18 live channel snapshots
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setChannelSnaps({});
                      try {
                        localStorage.removeItem('ashika.studio.snapshots');
                      } catch {
                        // ignore
                      }
                      window.setTimeout(refreshStorageStats, 50);
                      setStatusMessage('Cleared all channel snapshot thumbnails.');
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-white/15 bg-white/5 text-[#e4e7ee] hover:border-[#d81f56] cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Clear Snaps</span>
                  </button>
                  <button
                    type="button"
                    onClick={compactStudioStorage}
                    className="px-3 py-1.5 rounded bg-[#d81f56] text-white font-semibold cursor-pointer"
                  >
                    Compact Cache
                  </button>
                </div>
              </section>
            </div>
          </div>
        </div>
      )}

      {/* Feature 14: Instant QR Share Modal (Q) */}
      {shareModalOpen && activeUrl && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-xl bg-[#101218] border border-white/15 p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Share2 className="w-4 h-4 text-[#d81f56]" />
                <h2 className="text-sm font-semibold text-white">Share Stream to Phone</h2>
              </div>
              <button
                type="button"
                onClick={() => setShareModalOpen(false)}
                className="p-1 text-[#9ba3b2] hover:text-white cursor-pointer"
                aria-label="Close share modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs font-semibold text-[#ff8fb1] truncate">{activeTitle}</p>
            <div
              className="mx-auto w-fit p-2 rounded-lg bg-white"
              dangerouslySetInnerHTML={{ __html: shareQrSvg }}
            />
            <p className="text-[11px] font-mono text-[#9ba3b2] break-all bg-[#090a0d] p-2 rounded border border-white/10 max-h-16 overflow-y-auto">
              {activeUrl}
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(activeUrl).then(() => {
                    setShareCopied(true);
                    window.setTimeout(() => setShareCopied(false), 1800);
                  }).catch(() => {});
                }}
                className="px-3 py-1.5 text-xs font-semibold rounded-md bg-[#d81f56] text-white cursor-pointer"
              >
                {shareCopied ? 'Copied!' : 'Copy Stream URL'}
              </button>
              <button
                type="button"
                onClick={() => setShareModalOpen(false)}
                className="px-3 py-1.5 text-xs font-medium rounded-md border border-white/15 text-[#cbd5e1] cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Pro Tools Modal: Features 1, 3, 4, 8, 9, 11 */}
      {showToolsModal && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="w-full max-w-3xl max-h-[86vh] flex flex-col rounded-xl bg-[#101218] border border-white/15 overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-white/10 bg-[#0d0f14]">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-[#d81f56]" />
                <h2 className="text-sm font-semibold text-white">
                  Pro TV Tools · Speed-Dials, Alarms, Night Mode &amp; Backups
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowToolsModal(false)}
                className="p-1.5 rounded-md text-[#9ba3b2] hover:text-white hover:bg-white/10 cursor-pointer"
                aria-label="Close Pro Tools"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
              {/* Feature 1: Speed-Dials & Customizer */}
              <section className="p-3.5 rounded-lg bg-[#161a24] border border-white/10 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-semibold text-white">1. Speed-Dials (Keys 1–9) &amp; Channel Manager</h3>
                    <p className="text-[11px] text-[#9ba3b2]">
                      {activeChannel
                        ? `Active: CH ${String(selectedChIdx + 1).padStart(3, '0')} · ${displayChName(activeChannel)}`
                        : 'Tune any live TV channel first to map Speed-Dials, Top 20, Rename, or Hide.'}
                    </p>
                  </div>
                  {activeChannel && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => toggleMyTopChannel(activeChannel)}
                        className={`px-2.5 py-1 rounded border font-semibold cursor-pointer ${
                          customTopList.includes(stripQuery(activeChannel.url))
                            ? 'bg-[#2a121b] border-[#d81f56] text-[#ffd1df]'
                            : 'bg-white/5 border-white/15 text-[#cbd5e1]'
                        }`}
                      >
                        {customTopList.includes(stripQuery(activeChannel.url)) ? 'In Top 20' : '+ My Top 20'}
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleHideChannel(activeChannel)}
                        className="px-2.5 py-1 rounded border border-white/15 bg-white/5 text-[#cbd5e1] hover:border-[#d81f56] cursor-pointer"
                      >
                        {hiddenChannels[stripQuery(activeChannel.url)] ? 'Unhide' : 'Hide Channel'}
                      </button>
                    </div>
                  )}
                </div>
                {activeChannel && (
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={renameDraft}
                      onChange={(e) => setRenameDraft(e.target.value)}
                      placeholder="Custom channel display name…"
                      className="flex-1 min-w-[160px] px-2.5 py-1.5 rounded bg-[#0d1117] border border-white/15 text-white"
                    />
                    <button
                      type="button"
                      onClick={() => saveCustomChannelName(activeChannel, renameDraft)}
                      className="px-3 py-1.5 rounded bg-[#d81f56] text-white font-semibold cursor-pointer"
                    >
                      Save Name
                    </button>
                  </div>
                )}
                <div className="flex flex-wrap items-center gap-1.5">
                  {(['1', '2', '3', '4', '5', '6', '7', '8', '9'] as const).map((slot) => {
                    const mappedKey = speedDials[slot];
                    const mappedCh = mappedKey ? channels.find((c) => stripQuery(c.url) === mappedKey) : null;
                    return (
                      <button
                        key={slot}
                        type="button"
                        disabled={!activeChannel && !mappedCh}
                        onClick={() => toggleSpeedDial(slot)}
                        className={`px-2.5 py-1.5 rounded border text-[11px] font-semibold cursor-pointer disabled:opacity-40 ${
                          mappedCh
                            ? 'bg-[#2a121b] border-[#d81f56] text-[#ffd1df]'
                            : 'bg-[#0d1117] border-white/15 text-[#9ba3b2] hover:border-[#d81f56]'
                        }`}
                      >
                        Dial {slot}: {mappedCh ? displayChName(mappedCh) : 'Empty'}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => setShowHiddenMode((v) => !v)}
                    className={`ml-auto px-2.5 py-1.5 rounded border text-[11px] cursor-pointer ${
                      showHiddenMode
                        ? 'bg-[#2a121b] border-[#d81f56] text-[#ffd1df]'
                        : 'bg-[#0d1117] border-white/15 text-[#9ba3b2]'
                    }`}
                  >
                    Show Hidden ({Object.keys(hiddenChannels).length})
                  </button>
                </div>
              </section>

              {/* Features 3, 4, 9: Per-Channel Memory, Pre-check & Neighbor Pre-Warming */}
              <section className="p-3.5 rounded-lg bg-[#161a24] border border-white/10 space-y-2.5">
                <h3 className="font-semibold text-white">2. Playback Smart Memory, Fav Mirror Check &amp; Pre-Warming</h3>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const next = !chPrefsEnabled;
                      setChPrefsEnabled(next);
                      try {
                        localStorage.setItem('ashika.studio.chPrefsEnabled', next ? '1' : '0');
                      } catch {
                        // ignore
                      }
                    }}
                    className={`px-3 py-1.5 rounded border font-semibold cursor-pointer ${
                      chPrefsEnabled
                        ? 'bg-[#2a121b] border-[#d81f56] text-[#ffd1df]'
                        : 'bg-[#0d1117] border-white/15 text-[#9ba3b2]'
                    }`}
                  >
                    Per-Channel Vol &amp; Aspect Memory: {chPrefsEnabled ? 'ON' : 'OFF'}
                  </button>
                  <button
                    type="button"
                    onClick={runFavMirrorPrecheck}
                    className="px-3 py-1.5 rounded border border-white/15 bg-white/5 text-[#e4e7ee] hover:border-[#d81f56] cursor-pointer"
                  >
                    Probe Favorite Mirrors
                  </button>
                  <span className="text-[11px] text-[#8fd3ff]">{favMirrorStatus}</span>
                </div>
                <p className="text-[11px] text-[#9ba3b2]">
                  Neighbor channel pre-warming queued {prewarmedCount}/12 adjacent HLS streams for faster zapping.
                </p>
              </section>

              {/* Feature 8: Auto-Switch Daily Alarms & Night Mode Auto-Scheduler */}
              <section className="p-3.5 rounded-lg bg-[#161a24] border border-white/10 space-y-3">
                <h3 className="font-semibold text-white">3. Auto-Switch Daily Alarms &amp; Night Mode Auto-Scheduler</h3>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="time"
                    value={newAlarmTime}
                    onChange={(e) => setNewAlarmTime(e.target.value)}
                    className="px-2.5 py-1.5 rounded bg-[#0d1117] border border-white/15 text-white"
                  />
                  <button
                    type="button"
                    disabled={!activeChannel}
                    onClick={() => {
                      if (!activeChannel) return;
                      const next = [
                        ...alarms,
                        {
                          id: `${Date.now()}`,
                          hhmm: newAlarmTime,
                          chIdx: selectedChIdx,
                          label: displayChName(activeChannel),
                          enabled: true,
                        },
                      ];
                      setAlarms(next);
                      localStorage.setItem('ashika.studio.alarms', JSON.stringify(next));
                    }}
                    className="px-3 py-1.5 rounded bg-[#d81f56] text-white font-semibold disabled:opacity-40 cursor-pointer"
                  >
                    + Add Auto-Switch Alarm {activeChannel ? `(${displayChName(activeChannel)})` : ''}
                  </button>
                </div>
                {alarms.length > 0 && (
                  <div className="space-y-1">
                    {alarms.map((a) => (
                      <div key={a.id} className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded bg-[#0d1117] border border-white/10">
                        <span className="font-mono text-[#ff8fb1]">{a.hhmm}</span>
                        <span className="flex-1 truncate text-[#e4e7ee]">{a.label}</span>
                        <button
                          type="button"
                          onClick={() => {
                            const next = alarms.filter((x) => x.id !== a.id);
                            setAlarms(next);
                            localStorage.setItem('ashika.studio.alarms', JSON.stringify(next));
                          }}
                          className="text-[#fca5a5] hover:text-white cursor-pointer"
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/10">
                  <button
                    type="button"
                    onClick={() => {
                      const next = { ...nightCfg, enabled: !nightCfg.enabled };
                      setNightCfg(next);
                      localStorage.setItem('ashika.studio.nightMode', JSON.stringify(next));
                    }}
                    className={`px-3 py-1.5 rounded border font-semibold cursor-pointer ${
                      nightCfg.enabled
                        ? 'bg-[#2a121b] border-[#d81f56] text-[#ffd1df]'
                        : 'bg-[#0d1117] border-white/15 text-[#9ba3b2]'
                    }`}
                  >
                    Night Mode Auto-Schedule: {nightCfg.enabled ? 'ON' : 'OFF'}
                  </button>
                  <input
                    type="time"
                    value={nightCfg.start}
                    onChange={(e) => {
                      const next = { ...nightCfg, start: e.target.value };
                      setNightCfg(next);
                      localStorage.setItem('ashika.studio.nightMode', JSON.stringify(next));
                    }}
                    className="px-2 py-1 rounded bg-[#0d1117] border border-white/15 text-white"
                  />
                  <span className="text-[#9ba3b2]">to</span>
                  <input
                    type="time"
                    value={nightCfg.end}
                    onChange={(e) => {
                      const next = { ...nightCfg, end: e.target.value };
                      setNightCfg(next);
                      localStorage.setItem('ashika.studio.nightMode', JSON.stringify(next));
                    }}
                    className="px-2 py-1 rounded bg-[#0d1117] border border-white/15 text-white"
                  />
                  <label className="flex items-center gap-1 text-[#9ba3b2]">
                    <span>Max Vol %</span>
                    <input
                      type="number"
                      min={10}
                      max={100}
                      value={nightCfg.maxVol}
                      onChange={(e) => {
                        const next = { ...nightCfg, maxVol: Math.max(10, Math.min(100, Number(e.target.value) || 35)) };
                        setNightCfg(next);
                        localStorage.setItem('ashika.studio.nightMode', JSON.stringify(next));
                      }}
                      className="w-16 px-2 py-1 rounded bg-[#0d1117] border border-white/15 text-white font-mono"
                    />
                  </label>
                </div>
              </section>

              {/* Feature 11: Full Backup Export / Import */}
              <section className="p-3.5 rounded-lg bg-[#161a24] border border-white/10 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-semibold text-white">4. Smart Backup &amp; Profile Sync Export</h3>
                  <p className="text-[11px] text-[#9ba3b2]">
                    Export or restore Speed-Dials, custom names, Top 20, alarms, Night Mode, and per-channel memory as JSON.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleExportBackup}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#d81f56] text-white font-semibold cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export Backup (.json)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => backupInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-white/15 bg-white/5 text-[#e4e7ee] hover:border-[#d81f56] cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Import Backup</span>
                  </button>
                  <input
                    ref={backupInputRef}
                    type="file"
                    accept=".json,application/json"
                    className="hidden"
                    onChange={(e) => {
                      handleImportBackup(e.target.files?.[0] || null);
                      e.currentTarget.value = '';
                    }}
                  />
                </div>
              </section>
              {/* Feature 5: Anti-Buffer, Audio Normalizer, Themes & Storage Inspector */}
              <section className="p-3.5 rounded-lg bg-[#161a24] border border-white/10 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-semibold text-white">5. Anti-Buffer Guard, Audio, Visual HUD &amp; Themes</h3>
                  <span className="text-[11px] text-[#8fd3ff] font-mono">Audio: {audioNodeStatus}</span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const next = !antiBufferEnabled;
                      setAntiBufferEnabled(next);
                      try {
                        localStorage.setItem('ashika.studio.antiBuffer', next ? '1' : '0');
                      } catch {
                        // ignore
                      }
                    }}
                    className={`px-2.5 py-1.5 rounded border font-semibold cursor-pointer ${
                      antiBufferEnabled
                        ? 'bg-[#2a121b] border-[#d81f56] text-[#ffd1df]'
                        : 'bg-[#0d1117] border-white/15 text-[#9ba3b2]'
                    }`}
                  >
                    Anti-Buffer Guard: {antiBufferEnabled ? 'ON' : 'OFF'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const next = !liveGuardEnabled;
                      setLiveGuardEnabled(next);
                      try {
                        localStorage.setItem('ashika.studio.liveGuard', next ? '1' : '0');
                      } catch {
                        // ignore
                      }
                    }}
                    className={`px-2.5 py-1.5 rounded border font-semibold cursor-pointer ${
                      liveGuardEnabled
                        ? 'bg-[#2a121b] border-[#d81f56] text-[#ffd1df]'
                        : 'bg-[#0d1117] border-white/15 text-[#9ba3b2]'
                    }`}
                  >
                    Live Edge Catch-Up: {liveGuardEnabled ? 'ON' : 'OFF'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRemoteCommand('NORMALIZER')}
                    className={`px-2.5 py-1.5 rounded border font-semibold cursor-pointer ${
                      audioNormEnabled
                        ? 'bg-[#2a121b] border-[#d81f56] text-[#ffd1df]'
                        : 'bg-[#0d1117] border-white/15 text-[#9ba3b2]'
                    }`}
                  >
                    Loudness Norm (X): {audioNormEnabled ? 'ON' : 'OFF'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const next = !voiceBoostEnabled;
                      setVoiceBoostEnabled(next);
                      try {
                        localStorage.setItem('ashika.studio.voiceBoost', next ? '1' : '0');
                      } catch {
                        // ignore
                      }
                    }}
                    className={`px-2.5 py-1.5 rounded border font-semibold cursor-pointer ${
                      voiceBoostEnabled
                        ? 'bg-[#2a121b] border-[#d81f56] text-[#ffd1df]'
                        : 'bg-[#0d1117] border-white/15 text-[#9ba3b2]'
                    }`}
                  >
                    Voice Boost: {voiceBoostEnabled ? 'ON' : 'OFF'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRemoteCommand('CORNER_CLOCK')}
                    className={`px-2.5 py-1.5 rounded border font-semibold cursor-pointer ${
                      cornerClockEnabled
                        ? 'bg-[#2a121b] border-[#d81f56] text-[#ffd1df]'
                        : 'bg-[#0d1117] border-white/15 text-[#9ba3b2]'
                    }`}
                  >
                    Corner Clock (C): {cornerClockEnabled ? 'ON' : 'OFF'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const next = !tickerEnabled;
                      setTickerEnabled(next);
                      try {
                        localStorage.setItem('ashika.studio.ticker', next ? '1' : '0');
                      } catch {
                        // ignore
                      }
                    }}
                    className={`px-2.5 py-1.5 rounded border font-semibold cursor-pointer ${
                      tickerEnabled
                        ? 'bg-[#2a121b] border-[#d81f56] text-[#ffd1df]'
                        : 'bg-[#0d1117] border-white/15 text-[#9ba3b2]'
                    }`}
                  >
                    Live Radar Ticker: {tickerEnabled ? 'ON' : 'OFF'}
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <span className="text-[11px] text-[#9ba3b2]">Accent Theme:</span>
                  {(['crimson', 'oled', 'emerald', 'gold'] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => {
                        setThemePreset(t);
                        try {
                          localStorage.setItem('ashika.studio.theme', t);
                        } catch {
                          // ignore
                        }
                      }}
                      className={`px-2.5 py-1 rounded border text-[11px] capitalize cursor-pointer ${
                        themePreset === t
                          ? 'bg-[#2a121b] border-[#d81f56] text-[#ffd1df] font-semibold'
                          : 'bg-[#0d1117] border-white/15 text-[#9ba3b2]'
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </section>

              {/* Feature 6: Storage & Cache Inspector */}
              <section className="p-3.5 rounded-lg bg-[#161a24] border border-white/10 flex flex-wrap items-center justify-between gap-2">
                <div className="space-y-0.5">
                  <h3 className="font-semibold text-white flex items-center gap-1.5">
                    <HardDrive className="w-3.5 h-3.5 text-[#ff8fb1]" />
                    <span>6. Storage &amp; Snapshot Cache Inspector</span>
                  </h3>
                  <p className="text-[11px] text-[#9ba3b2] font-mono">
                    {storageStats.keys} keys · ~{storageStats.totalKb} KB used · {storageStats.snaps}/18 live channel snapshots
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setChannelSnaps({});
                      try {
                        localStorage.removeItem('ashika.studio.snapshots');
                      } catch {
                        // ignore
                      }
                      window.setTimeout(refreshStorageStats, 50);
                      setStatusMessage('Cleared all channel snapshot thumbnails.');
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-white/15 bg-white/5 text-[#e4e7ee] hover:border-[#d81f56] cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Clear Snaps</span>
                  </button>
                  <button
                    type="button"
                    onClick={compactStudioStorage}
                    className="px-3 py-1.5 rounded bg-[#d81f56] text-white font-semibold cursor-pointer"
                  >
                    Compact Cache
                  </button>
                </div>
              </section>
            </div>
          </div>
        </div>
      )}

      {/* Feature 14: Instant QR Share Modal (Q) */}
      {shareModalOpen && activeUrl && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-xl bg-[#101218] border border-white/15 p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Share2 className="w-4 h-4 text-[#d81f56]" />
                <h2 className="text-sm font-semibold text-white">Share Stream to Phone</h2>
              </div>
              <button
                type="button"
                onClick={() => setShareModalOpen(false)}
                className="p-1 text-[#9ba3b2] hover:text-white cursor-pointer"
                aria-label="Close share modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs font-semibold text-[#ff8fb1] truncate">{activeTitle}</p>
            <div
              className="mx-auto w-fit p-2 rounded-lg bg-white"
              dangerouslySetInnerHTML={{ __html: shareQrSvg }}
            />
            <p className="text-[11px] font-mono text-[#9ba3b2] break-all bg-[#090a0d] p-2 rounded border border-white/10 max-h-16 overflow-y-auto">
              {activeUrl}
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(activeUrl).then(() => {
                    setShareCopied(true);
                    window.setTimeout(() => setShareCopied(false), 1800);
                  }).catch(() => {});
                }}
                className="px-3 py-1.5 text-xs font-semibold rounded-md bg-[#d81f56] text-white cursor-pointer"
              >
                {shareCopied ? 'Copied!' : 'Copy Stream URL'}
              </button>
              <button
                type="button"
                onClick={() => setShareModalOpen(false)}
                className="px-3 py-1.5 text-xs font-medium rounded-md border border-white/15 text-[#cbd5e1] cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* v2.0.0 Show Reminder Toast */}
      {activeReminder && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-20 right-6 z-50 flex items-center gap-4 px-4 py-3 rounded-xl bg-[#141822]/95 border border-[#d81f56] shadow-2xl max-w-sm"
        >
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-white truncate">{activeReminder.title}</p>
            <p className="text-[11px] text-[#ff8fb1] truncate mt-0.5">
              {activeReminder.channelName} ·{' '}
              {new Date(activeReminder.startSec * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                const idx = channels.findIndex(
                  (c) => c.tvgId && c.tvgId.toLowerCase() === activeReminder.tvgId.toLowerCase()
                );
                if (idx >= 0) {
                  setSidebarMode('iptv');
                  selectChannel(idx);
                }
                setActiveReminder(null);
              }}
              className="px-2.5 py-1 text-[11px] font-semibold rounded-md bg-[#d81f56] text-white cursor-pointer"
            >
              Tune Now
            </button>
            <button
              type="button"
              onClick={() => setActiveReminder(null)}
              className="px-2 py-1 text-[11px] font-medium rounded-md border border-white/15 text-[#cbd5e1] cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
