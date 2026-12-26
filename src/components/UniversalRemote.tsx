import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Maximize2,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Square,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';

export type RemoteActionType =
  | 'UP'
  | 'DOWN'
  | 'LEFT'
  | 'RIGHT'
  | 'OK'
  | 'BACK'
  | 'MINI_GUIDE'
  | 'PLAY_PAUSE'
  | 'REWIND'
  | 'FORWARD'
  | 'STOP'
  | 'VOL_UP'
  | 'VOL_DOWN'
  | 'MUTE'
  | 'CH_UP'
  | 'CH_DOWN'
  | 'ASPECT'
  | 'FULLSCREEN'
  | 'COLOR_RED'
  | 'COLOR_GREEN'
  | 'COLOR_YELLOW'
  | 'COLOR_BLUE'
  | 'SKIP_INTRO'
  | 'DIMMER'
  | 'PICTURE'
  | 'OVERSCAN'
  | 'AD_BREAK'
  | 'DUAL_PIP'
  | 'STATS_HUD'
  | 'SHARE_QR'
  | 'NORMALIZER'
  | 'CORNER_CLOCK'
  | 'DIGIT';

interface UniversalRemoteProps {
  profile: string;
  onChangeProfile: (profile: string) => void;
  isPlaying: boolean;
  isMuted: boolean;
  aspectLabel: string;
  sleepMinutes: number;
  onChangeSleep: (minutes: number) => void;
  onCommand: (action: RemoteActionType, digit?: string) => void;
  onClose: () => void;
  lastCommandLabel: string;
}

const PROFILES = [
  { id: 'auto', label: 'Auto-Detect (Universal)' },
  { id: 'webos', label: 'LG webOS / Magic Remote' },
  { id: 'tizen', label: 'Samsung Tizen' },
  { id: 'androidtv', label: 'Android TV / Google TV' },
  { id: 'keyboard', label: 'PC / Bluetooth Keyboard' },
];

export function UniversalRemote({
  profile,
  onChangeProfile,
  isPlaying,
  isMuted,
  aspectLabel,
  sleepMinutes,
  onChangeSleep,
  onCommand,
  onClose,
  lastCommandLabel,
}: UniversalRemoteProps) {
  return (
    <aside
      aria-label="Universal Remote Control"
      className="bg-[#141a23] border border-[#2f3b4d] rounded-xl p-4 space-y-3.5"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-[#f3efe6]">Universal Remote</span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close remote"
          className="p-1 rounded-md text-[#94a3b8] hover:text-[#f3efe6] hover:bg-[#1f2836] cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <select
        value={profile}
        onChange={(e) => onChangeProfile(e.target.value)}
        aria-label="Remote compatibility profile"
        className="w-full px-2.5 py-1.5 text-xs bg-[#0d1117] border border-[#2a3444] rounded-lg text-[#f3efe6]"
      >
        {PROFILES.map((p) => (
          <option key={p.id} value={p.id}>
            {p.label}
          </option>
        ))}
      </select>

      {/* Color shortcuts */}
      <div className="grid grid-cols-4 gap-1.5">
        <button
          type="button"
          onClick={() => onCommand('COLOR_RED')}
          className="py-1.5 text-[11px] font-semibold rounded-md bg-[#5e1f1f] border border-[#b91c1c] text-[#fecaca] hover:bg-[#7f1d1d] cursor-pointer"
        >
          Fav
        </button>
        <button
          type="button"
          onClick={() => onCommand('COLOR_GREEN')}
          className="py-1.5 text-[11px] font-semibold rounded-md bg-[#164126] border border-[#15803d] text-[#bbf7d0] hover:bg-[#14532d] cursor-pointer"
        >
          Sync
        </button>
        <button
          type="button"
          onClick={() => onCommand('COLOR_YELLOW')}
          className="py-1.5 text-[11px] font-semibold rounded-md bg-[#542c11] border border-[#b45309] text-[#fde68a] hover:bg-[#78350f] cursor-pointer"
        >
          Auto
        </button>
        <button
          type="button"
          onClick={() => onCommand('COLOR_BLUE')}
          className="py-1.5 text-[11px] font-semibold rounded-md bg-[#19306a] border border-[#1d4ed8] text-[#bfdbfe] hover:bg-[#1e3a8a] cursor-pointer"
        >
          Tab
        </button>
      </div>

      {/* D-Pad */}
      <div className="grid grid-cols-3 gap-1.5">
        <button
          type="button"
          onClick={() => onCommand('BACK')}
          className="h-10 rounded-lg bg-[#1c2533] border border-[#2f3b4d] text-[11px] font-semibold text-[#cbd5e1] hover:border-[#d5a34a] cursor-pointer"
        >
          Back
        </button>
        <button
          type="button"
          onClick={() => onCommand('UP')}
          aria-label="Up"
          className="h-10 rounded-lg bg-[#1c2533] border border-[#2f3b4d] flex items-center justify-center hover:border-[#d5a34a] cursor-pointer"
        >
          <ChevronUp className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => onCommand('MINI_GUIDE')}
          className="h-10 rounded-lg bg-[#1c2533] border border-[#2f3b4d] text-[11px] font-semibold text-[#cbd5e1] hover:border-[#d5a34a] cursor-pointer"
        >
          Guide
        </button>
        <button
          type="button"
          onClick={() => onCommand('LEFT')}
          aria-label="Left"
          className="h-10 rounded-lg bg-[#1c2533] border border-[#2f3b4d] flex items-center justify-center hover:border-[#d5a34a] cursor-pointer"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => onCommand('OK')}
          className="h-10 rounded-lg bg-[#d5a34a] text-[#14100b] text-xs font-bold hover:bg-[#e3b65d] cursor-pointer"
        >
          OK
        </button>
        <button
          type="button"
          onClick={() => onCommand('RIGHT')}
          aria-label="Right"
          className="h-10 rounded-lg bg-[#1c2533] border border-[#2f3b4d] flex items-center justify-center hover:border-[#d5a34a] cursor-pointer"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => onCommand('ASPECT')}
          className="h-10 rounded-lg bg-[#1c2533] border border-[#2f3b4d] text-[11px] font-semibold text-[#e5c47c] hover:border-[#d5a34a] cursor-pointer"
        >
          {aspectLabel}
        </button>
        <button
          type="button"
          onClick={() => onCommand('DOWN')}
          aria-label="Down"
          className="h-10 rounded-lg bg-[#1c2533] border border-[#2f3b4d] flex items-center justify-center hover:border-[#d5a34a] cursor-pointer"
        >
          <ChevronDown className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => onCommand('FULLSCREEN')}
          aria-label="Fullscreen"
          className="h-10 rounded-lg bg-[#1c2533] border border-[#2f3b4d] flex items-center justify-center hover:border-[#d5a34a] cursor-pointer"
        >
          <Maximize2 className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Volume & Channel */}
      <div className="grid grid-cols-3 gap-1.5">
        <button
          type="button"
          onClick={() => onCommand('VOL_DOWN')}
          className="h-9 rounded-lg bg-[#1c2533] border border-[#2f3b4d] text-xs font-semibold hover:border-[#d5a34a] cursor-pointer"
        >
          Vol−
        </button>
        <button
          type="button"
          onClick={() => onCommand('MUTE')}
          aria-label={isMuted ? 'Unmute' : 'Mute'}
          className="h-9 rounded-lg bg-[#1c2533] border border-[#2f3b4d] flex items-center justify-center hover:border-[#d5a34a] cursor-pointer"
        >
          {isMuted ? <VolumeX className="w-4 h-4 text-[#f87171]" /> : <Volume2 className="w-4 h-4" />}
        </button>
        <button
          type="button"
          onClick={() => onCommand('VOL_UP')}
          className="h-9 rounded-lg bg-[#1c2533] border border-[#2f3b4d] text-xs font-semibold hover:border-[#d5a34a] cursor-pointer"
        >
          Vol+
        </button>
        <button
          type="button"
          onClick={() => onCommand('CH_DOWN')}
          className="h-9 rounded-lg bg-[#1c2533] border border-[#2f3b4d] text-xs font-semibold hover:border-[#d5a34a] cursor-pointer"
        >
          CH−
        </button>
        <select
          value={sleepMinutes}
          onChange={(e) => onChangeSleep(Number(e.target.value))}
          aria-label="Sleep timer"
          className="h-9 px-1 text-[11px] bg-[#0d1117] border border-[#2a3444] rounded-lg text-[#e5c47c] text-center"
        >
          <option value={0}>Sleep</option>
          <option value={15}>15m</option>
          <option value={30}>30m</option>
          <option value={60}>60m</option>
          <option value={90}>90m</option>
        </select>
        <button
          type="button"
          onClick={() => onCommand('CH_UP')}
          className="h-9 rounded-lg bg-[#1c2533] border border-[#2f3b4d] text-xs font-semibold hover:border-[#d5a34a] cursor-pointer"
        >
          CH+
        </button>
      </div>

      {/* v1.5.0 quick smart-TV actions */}
      <div className="grid grid-cols-4 gap-1.5">
        <button
          type="button"
          onClick={() => onCommand('SKIP_INTRO')}
          className="h-8 rounded-lg bg-[#1c2533] border border-[#2f3b4d] text-[10px] font-semibold text-[#e5c47c] hover:border-[#d5a34a] cursor-pointer"
        >
          Skip
        </button>
        <button
          type="button"
          onClick={() => onCommand('DIMMER')}
          className="h-8 rounded-lg bg-[#1c2533] border border-[#2f3b4d] text-[10px] font-semibold text-[#cbd5e1] hover:border-[#d5a34a] cursor-pointer"
        >
          Dim
        </button>
        <button
          type="button"
          onClick={() => onCommand('PICTURE')}
          className="h-8 rounded-lg bg-[#1c2533] border border-[#2f3b4d] text-[10px] font-semibold text-[#cbd5e1] hover:border-[#d5a34a] cursor-pointer"
        >
          Pic
        </button>
        <button
          type="button"
          onClick={() => onCommand('OVERSCAN')}
          className="h-8 rounded-lg bg-[#1c2533] border border-[#2f3b4d] text-[10px] font-semibold text-[#cbd5e1] hover:border-[#d5a34a] cursor-pointer"
        >
          Safe
        </button>
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        <button
          type="button"
          onClick={() => onCommand('AD_BREAK')}
          className="h-8 rounded-lg bg-[#1c2533] border border-[#2f3b4d] text-[10px] font-semibold text-[#f59e0b] hover:border-[#d5a34a] cursor-pointer"
        >
          Ad Break (T)
        </button>
        <button
          type="button"
          onClick={() => onCommand('DUAL_PIP')}
          className="h-8 rounded-lg bg-[#1c2533] border border-[#2f3b4d] text-[10px] font-semibold text-[#8fd3ff] hover:border-[#d5a34a] cursor-pointer"
        >
          Dual PiP (W)
        </button>
        <button
          type="button"
          onClick={() => onCommand('STATS_HUD')}
          className="h-8 rounded-lg bg-[#1c2533] border border-[#2f3b4d] text-[10px] font-semibold text-[#cbd5e1] hover:border-[#d5a34a] cursor-pointer"
        >
          Stats (H)
        </button>
        <button
          type="button"
          onClick={() => onCommand('SHARE_QR')}
          className="h-8 rounded-lg bg-[#1c2533] border border-[#2f3b4d] text-[10px] font-semibold text-[#cbd5e1] hover:border-[#d5a34a] cursor-pointer"
        >
          Share QR (Q)
        </button>
        <button
          type="button"
          onClick={() => onCommand('NORMALIZER')}
          className="h-8 rounded-lg bg-[#1c2533] border border-[#2f3b4d] text-[10px] font-semibold text-[#4ade80] hover:border-[#d5a34a] cursor-pointer"
        >
          Norm (X)
        </button>
        <button
          type="button"
          onClick={() => onCommand('CORNER_CLOCK')}
          className="h-8 rounded-lg bg-[#1c2533] border border-[#2f3b4d] text-[10px] font-semibold text-[#e5c47c] hover:border-[#d5a34a] cursor-pointer"
        >
          Clock (C)
        </button>
      </div>

      {/* Media keys */}
      <div className="grid grid-cols-4 gap-1.5">
        <button
          type="button"
          onClick={() => onCommand('REWIND')}
          aria-label="Rewind 10s"
          className="h-9 rounded-lg bg-[#1c2533] border border-[#2f3b4d] flex items-center justify-center hover:border-[#d5a34a] cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => onCommand('PLAY_PAUSE')}
          aria-label={isPlaying ? 'Pause' : 'Play'}
          className="h-9 rounded-lg bg-[#d5a34a] text-[#14100b] flex items-center justify-center hover:bg-[#e3b65d] cursor-pointer"
        >
          {isPlaying ? <Pause className="w-3.5 h-3.5 fill-current" /> : <Play className="w-3.5 h-3.5 fill-current" />}
        </button>
        <button
          type="button"
          onClick={() => onCommand('FORWARD')}
          aria-label="Forward 10s"
          className="h-9 rounded-lg bg-[#1c2533] border border-[#2f3b4d] flex items-center justify-center hover:border-[#d5a34a] cursor-pointer"
        >
          <RotateCw className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => onCommand('STOP')}
          aria-label="Stop"
          className="h-9 rounded-lg bg-[#1c2533] border border-[#2f3b4d] flex items-center justify-center hover:border-[#d5a34a] cursor-pointer"
        >
          <Square className="w-3 h-3 fill-current" />
        </button>
      </div>

      {/* Number pad for jumping */}
      <div className="grid grid-cols-3 gap-1.5">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'].map((d) => (
          <button
            key={d}
            type="button"
            onClick={() => onCommand('DIGIT', d)}
            className={`h-9 rounded-lg bg-[#0f141c] border border-[#252f3e] text-xs font-mono font-semibold text-[#f3efe6] hover:border-[#d5a34a] cursor-pointer ${
              d === '0' ? 'col-start-2' : ''
            }`}
          >
            {d}
          </button>
        ))}
      </div>

      <p className="text-[11px] font-mono text-[#94a3b8] text-center pt-1 border-t border-[#1f2836] truncate">
        {lastCommandLabel || 'Ready · Press U or any key'}
      </p>
    </aside>
  );
}
