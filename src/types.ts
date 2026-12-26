export interface EpisodeRecord {
  number: number;
  title: string;
  providerUrl: string;
  streamUrl: string;
  artwork?: string;
  subtitleUrl?: string;
  subtitleLabel?: string;
}

export interface ChannelItem {
  id: string;
  name: string;
  group: string;
  logo: string;
  tvgId: string;
  url: string;
}

export interface AuditIssue {
  id: string;
  severity: 'Critical' | 'High' | 'Medium';
  file: string;
  line: string;
  title: string;
  problem: string;
  fix: string;
}

export interface TrackedFileDiff {
  key: string;
  label: string;
  original: string;
  fixed: string;
}

export interface AppInfoMeta {
  id: string;
  version: string;
  vendor: string;
  title: string;
  resolution: string;
  icon: string;
  largeIcon: string;
  splashBackground?: string;
}

export interface StudioState {
  repoUrl: string;
  appInfo: AppInfoMeta;
  episodes: EpisodeRecord[];
  s2Episodes?: EpisodeRecord[];
  bdixChannels?: ChannelItem[];
  bdixEpg?: Record<string, Array<[number, number, string]>>;
  playlistM3u: string;
  auditIssues: AuditIssue[];
  files: TrackedFileDiff[];
  lastRefreshedAt: string | null;
}

export interface StreamHealthEntry {
  number: number;
  ok: boolean;
  status: number;
  cors: string;
  contentType: string;
  error?: string;
}

export interface ValidationCheckResult {
  name: string;
  ok: boolean;
  output: string;
}

export interface AutoUpdateSourceResult {
  url: string;
  kind: 'channels' | 'epg';
  ok: boolean;
  count: number;
  error?: string;
  ms: number;
}

export interface AutoUpdateConfig {
  enabled: boolean;
  intervalHours: 0 | 6 | 12 | 24;
  channelUrls: string[];
  epgUrls: string[];
  lastRunAt: string | null;
  lastStatus: 'idle' | 'ok' | 'partial' | 'error';
  lastSummary: string;
  lastChannelCount: number;
  lastEpgCount: number;
  lastCoveredRows: number;
  lastSources: AutoUpdateSourceResult[];
}

export type ActiveTab = 'preview' | 'playlist' | 'audit' | 'build';
