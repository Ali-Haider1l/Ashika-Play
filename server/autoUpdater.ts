import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import dns from 'node:dns/promises';
import net from 'node:net';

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

export interface CompactChannel {
  id: string;
  name: string;
  group: string;
  logo: string;
  tvgId: string;
  url: string;
}

export type CompactEpgMap = Record<string, Array<[number, number, string]>>;

export const DEFAULT_CHANNEL_URLS = [
  'https://raw.githubusercontent.com/saeidrahmanbd/BDIX-IPTV/main/IPTV-Playlist.m3u',
];

export const DEFAULT_EPG_URLS = [
  'https://raw.githubusercontent.com/saeidrahmanbd/BDIX-IPTV/main/epg/epg.xml',
  'https://www.open-epg.com/files/pakistan.xml.gz',
  'https://epgshare01.online/epgshare01/epg_ripper_ASIANTELEVISION1.xml.gz',
  'https://epg.lat/files/in.xml.gz',
  'https://www.open-epg.com/files/india.xml.gz',
  'https://broadcastatlas.com/guide.xml.gz',
  'https://epg.kanya.io/us/guide.xml.gz',
  'https://epgshare01.online/epgshare01/epg_ripper_IN1.xml.gz',
  'https://epgshare01.online/epgshare01/epg_ripper_IN4.xml.gz',
  'https://epgshare01.online/epgshare01/epg_ripper_UK1.xml.gz',
  'https://epgshare01.online/epgshare01/epg_ripper_US2.xml.gz',
  'https://epgshare01.online/epgshare01/epg_ripper_AU1.xml.gz',
  'https://epgshare01.online/epgshare01/epg_ripper_SG1.xml.gz',
  'https://epgshare01.online/epgshare01/epg_ripper_MY1.xml.gz',
  'https://epgshare01.online/epgshare01/epg_ripper_TR1.xml.gz',
  'https://epgshare01.online/epgshare01/epg_ripper_FR1.xml.gz',
  'https://epgshare01.online/epgshare01/epg_ripper_IT1.xml.gz',
  'https://epgshare01.online/epgshare01/epg_ripper_ES1.xml.gz',
  'https://epgshare01.online/epgshare01/epg_ripper_RO1.xml.gz',
  'https://epgshare01.online/epgshare01/epg_ripper_PL1.xml.gz',
  'https://epgshare01.online/epgshare01/epg_ripper_UA1.xml.gz',
  'https://epgshare01.online/epgshare01/epg_ripper_CO1.xml.gz',
  'https://epgshare01.online/epgshare01/epg_ripper_WHALETVPLUS1.xml.gz',
];

const REJECT_EPG_KEYS = new Set([
  'MuzykaKino.ru@International',
  'custom.hollywoodhd',
  'custom.sport5',
]);

const REJECT_PAIRS = new Set([
  'Travel.us|TravelChannel.us@East',
  'NTV.in|NTV.in',
  'News24.bd|News24.in',
  'NTV.bd|NTV.in',
  'ATNNews.bd|ATN.News.ca',
  'ChannelI.bd|ABP.News.ca',
]);

// Verified cross-region feeds carrying genuine official schedules (content-checked)
const EXPLICIT_SRC_TO_TARGET: Record<string, string> = {
  'ary.qtv.ca': 'aryqtv.pk',
  'atn.bangla.ca': 'atnbangla.bd',
  'mtv.india.ca': 'mtv.in@sd',
};

const SAME_CC_ALIASES: Record<string, string> = {
  'in:aakashaath': 'in:aakaashaath',
};

const LANG_TOKENS = [
  'hindi', 'tamil', 'telugu', 'malayalam', 'kannada', 'marathi', 'gujarati',
  'punjabi', 'odia', 'bengali', 'bangla', 'urdu', 'arabic', 'spanish', 'french',
  'german', 'italian', 'portuguese', 'russian', 'turkish', 'mandarin', 'chinese',
  'korean', 'japanese', 'thai', 'vietnamese', 'indonesian', 'malay', 'bhojpuri', 'assamese',
];

const MAX_COMPRESSED_BYTES = 35 * 1024 * 1024;
const MAX_DECOMPRESSED_BYTES = 90 * 1024 * 1024;

let isUpdateRunning = false;
let schedulerTimer: NodeJS.Timeout | null = null;

function isPrivateIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number);
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a >= 224) return true;
    return false;
  }
  const low = ip.toLowerCase();
  if (low === '::1' || low === '::') return true;
  if (low.startsWith('fc') || low.startsWith('fd') || low.startsWith('fe80')) return true;
  return false;
}

async function validateExternalUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('Invalid URL format');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only HTTP/HTTPS URLs are allowed');
  }
  const hostname = parsed.hostname.toLowerCase();
  if (hostname === 'localhost' || hostname.endsWith('.local')) {
    throw new Error('Local addresses are not permitted');
  }
  if (net.isIP(hostname)) {
    if (isPrivateIp(hostname)) throw new Error('Private IP addresses are not permitted');
  } else {
    const resolved = await dns.lookup(hostname, { all: true });
    if (resolved.some((e) => isPrivateIp(e.address))) {
      throw new Error('URL resolves to a private IP');
    }
  }
  return parsed;
}

async function safeFetchBuffer(rawUrl: string, timeoutMs = 25000): Promise<Buffer> {
  let currentUrl = (await validateExternalUrl(rawUrl)).toString();
  let response: Response | null = null;
  for (let hops = 0; hops < 5; hops++) {
    response = await fetch(currentUrl, {
      headers: {
        'user-agent': 'AshikaChannelsUpdater/2.0',
        accept: '*/*',
      },
      redirect: 'manual',
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (response.status >= 300 && response.status < 400) {
      const loc = response.headers.get('location');
      if (!loc) break;
      currentUrl = (await validateExternalUrl(new URL(loc, currentUrl).toString())).toString();
      continue;
    }
    break;
  }
  if (!response) throw new Error('No response from server');
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const cl = Number(response.headers.get('content-length') || 0);
  if (cl > MAX_COMPRESSED_BYTES) throw new Error('File exceeds 25 MB limit');
  const buf = Buffer.from(await response.arrayBuffer());
  if (buf.length > MAX_COMPRESSED_BYTES) throw new Error('File exceeds 25 MB limit');
  return buf;
}

function maybeGunzip(buf: Buffer): string {
  if (buf.length >= 2 && buf[0] === 0x1f && buf[1] === 0x8b) {
    const out = zlib.gunzipSync(buf, { maxOutputLength: MAX_DECOMPRESSED_BYTES });
    return out.toString('utf8');
  }
  return buf.toString('utf8');
}

function decodeXml(str: string): string {
  return String(str || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(parseInt(n, 10)));
}

function parseXmltvTime(s: string): number {
  const m = /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})(?:\s*([+-]\d{4}|Z))?/.exec(String(s || '').trim());
  if (!m) return 0;
  let ms = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]);
  if (m[7] && m[7] !== 'Z') {
    const sign = m[7][0] === '+' ? 1 : -1;
    ms -= sign * (+m[7].slice(1, 3) * 60 + +m[7].slice(3, 5)) * 60000;
  }
  return Math.floor(ms / 1000);
}

function strictNormName(name: string): string {
  return String(name || '')
    .toLowerCase()
    .replace(/\((?:bdix|backup|hd|fhd|sd|uhd|4k|1080p|720p|alt|mirror|live|tv|eng|english)\)/gi, ' ')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\s*\+\s*(\d+)/g, 'plus$1')
    .replace(/&/g, 'and')
    .replace(/\b(fhd|uhd|hd|sd|4k|1080p|720p|hevc|raw)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, '');
}

function countryFromTvgId(tvgId: string): string {
  if (!tvgId) return '';
  const base = String(tvgId).split('@')[0];
  const parts = base.split('.');
  if (parts.length < 2) return '';
  const cc = parts[parts.length - 1].toLowerCase();
  if (cc === 'gb') return 'uk';
  return /^[a-z]{2,4}$/.test(cc) ? cc : '';
}

function countryHintFromUrl(url: string): string {
  const low = url.toLowerCase();
  if (/\/pakistan\d*\.xml|epg_ripper_pk/.test(low)) return 'pk';
  if (/\/bangladesh\d*\.xml|epg_ripper_bd/.test(low)) return 'bd';
  if (/\/india\d*\.xml|\/in\.xml|epg_ripper_in/.test(low)) return 'in';
  if (/\/uk\.xml|epg_ripper_uk/.test(low)) return 'uk';
  if (/\/us\.xml|\/us\/|epg_ripper_us/.test(low)) return 'us';
  const m = /epg_ripper_([a-z]{2})\d*\.xml/.exec(low);
  if (m) return m[1];
  const m2 = /\/([a-z]{2})\.xml/.exec(low);
  if (m2) return m2[1];
  return '*';
}

function hasConflictingLang(nameA: string, nameB: string): boolean {
  const a = String(nameA || '').toLowerCase();
  const b = String(nameB || '').toLowerCase();
  const la = LANG_TOKENS.filter((t) => a.includes(t));
  const lb = LANG_TOKENS.filter((t) => b.includes(t));
  if (!la.length && !lb.length) return false;
  if (la.length !== lb.length) return true;
  return la.some((t) => !lb.includes(t));
}

function findExtInfComma(line: string): number {
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') inQuotes = !inQuotes;
    else if (c === ',' && !inQuotes) return i;
  }
  return line.indexOf(',');
}

function parseExtInfAttrs(header: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const re = /([a-zA-Z0-9-]+)="([^"]*)"/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(header)) !== null) {
    attrs[m[1].toLowerCase()] = m[2].trim();
  }
  return attrs;
}

function isHlsOrYtUrl(url: string): boolean {
  if (!/^https?:\/\//i.test(url)) return false;
  if (/^udp:|^rtsp:|^rtmp:/i.test(url)) return false;
  if (/\.ts(?:$|[?#])/i.test(url) && !/\.m3u8/i.test(url)) return false;
  if (/\.m3u8(?:$|[?#])/i.test(url)) return true;
  if (/youtube\.com|youtu\.be/i.test(url)) return true;
  return false;
}

function parseM3uToChannels(m3uText: string): CompactChannel[] {
  const lines = String(m3uText || '').replace(/^\uFEFF/, '').split(/\r?\n/);
  const out: CompactChannel[] = [];
  let pending: { name: string; group: string; logo: string; tvgId: string } | null = null;
  let extGrp = '';

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    if (/^#EXTINF:/i.test(line)) {
      const comma = findExtInfComma(line);
      const header = comma >= 0 ? line.slice(0, comma) : line;
      const title = comma >= 0 ? line.slice(comma + 1).trim() : '';
      const attrs = parseExtInfAttrs(header);
      pending = {
        name: title || attrs['tvg-name'] || 'Channel',
        group: attrs['group-title'] || extGrp || 'Live TV',
        logo: attrs['tvg-logo'] || '',
        tvgId: attrs['tvg-id'] || '',
      };
      extGrp = '';
      continue;
    }
    if (/^#EXTGRP:/i.test(line)) {
      const g = line.slice(8).trim();
      if (pending && g) pending.group = g;
      else extGrp = g;
      continue;
    }
    if (line.startsWith('#')) continue;
    if (!isHlsOrYtUrl(line)) {
      pending = null;
      continue;
    }
    out.push({
      id: String(out.length + 1),
      name: pending?.name || 'Channel',
      group: pending?.group || 'Live TV',
      logo: pending?.logo || '',
      tvgId: pending?.tvgId || '',
      url: line,
    });
    pending = null;
  }
  return out;
}

function readJsJson<T>(filePath: string, marker: string, fallback: T): T {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    const raw = fs.readFileSync(filePath, 'utf8');
    const idx = raw.indexOf(marker);
    if (idx < 0) return fallback;
    const jsonText = raw.slice(idx + marker.length).trim().replace(/;\s*$/, '');
    return JSON.parse(jsonText) as T;
  } catch {
    return fallback;
  }
}

function writeFileAtomic(targetPath: string, content: string): void {
  const dir = path.dirname(targetPath);
  fs.mkdirSync(dir, { recursive: true });
  const tmpPath = `${targetPath}.tmp.${process.pid}.${Date.now()}`;
  fs.writeFileSync(tmpPath, content, 'utf8');
  fs.renameSync(tmpPath, targetPath);
}

function sanitizeUrlList(input: unknown, fallback: string[]): string[] {
  if (!Array.isArray(input)) return fallback.slice();
  const seen = new Set<string>();
  const clean: string[] = [];
  for (const item of input) {
    const s = String(item || '').trim();
    if (!/^https?:\/\//i.test(s)) continue;
    if (seen.has(s)) continue;
    seen.add(s);
    clean.push(s);
    if (clean.length >= 30) break;
  }
  return clean;
}

export function getConfigPath(rootDir: string): string {
  return path.join(rootDir, 'data', 'auto-update-config.json');
}

export function readAutoUpdateConfig(rootDir: string): AutoUpdateConfig {
  const cfgPath = getConfigPath(rootDir);
  const defaults: AutoUpdateConfig = {
    enabled: true,
    intervalHours: 12,
    channelUrls: DEFAULT_CHANNEL_URLS.slice(),
    epgUrls: DEFAULT_EPG_URLS.slice(),
    lastRunAt: null,
    lastStatus: 'idle',
    lastSummary: 'Configured with BDIX-IPTV + epg.lat/files/in.xml.gz + iptv-org/epg & epgshare01 feeds.',
    lastChannelCount: 0,
    lastEpgCount: 0,
    lastCoveredRows: 0,
    lastSources: [],
  };
  try {
    if (!fs.existsSync(cfgPath)) return defaults;
    const raw = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as Partial<AutoUpdateConfig>;
    const interval = raw.intervalHours === 0 || raw.intervalHours === 6 || raw.intervalHours === 12 || raw.intervalHours === 24
      ? raw.intervalHours
      : 12;
    return {
      enabled: typeof raw.enabled === 'boolean' ? raw.enabled : true,
      intervalHours: interval,
      channelUrls: sanitizeUrlList(raw.channelUrls, defaults.channelUrls),
      epgUrls: sanitizeUrlList(raw.epgUrls, defaults.epgUrls),
      lastRunAt: typeof raw.lastRunAt === 'string' ? raw.lastRunAt : null,
      lastStatus: raw.lastStatus === 'ok' || raw.lastStatus === 'partial' || raw.lastStatus === 'error' ? raw.lastStatus : 'idle',
      lastSummary: typeof raw.lastSummary === 'string' ? raw.lastSummary : defaults.lastSummary,
      lastChannelCount: Number(raw.lastChannelCount) || 0,
      lastEpgCount: Number(raw.lastEpgCount) || 0,
      lastCoveredRows: Number(raw.lastCoveredRows) || 0,
      lastSources: Array.isArray(raw.lastSources) ? raw.lastSources : [],
    };
  } catch {
    return defaults;
  }
}

export function saveAutoUpdateConfig(
  rootDir: string,
  patch: Partial<Pick<AutoUpdateConfig, 'enabled' | 'intervalHours' | 'channelUrls' | 'epgUrls'>>
): AutoUpdateConfig {
  const cur = readAutoUpdateConfig(rootDir);
  const interval =
    patch.intervalHours === 0 || patch.intervalHours === 6 || patch.intervalHours === 12 || patch.intervalHours === 24
      ? patch.intervalHours
      : cur.intervalHours;
  const next: AutoUpdateConfig = {
    ...cur,
    enabled: typeof patch.enabled === 'boolean' ? patch.enabled : cur.enabled,
    intervalHours: interval,
    channelUrls: patch.channelUrls !== undefined ? sanitizeUrlList(patch.channelUrls, []) : cur.channelUrls,
    epgUrls: patch.epgUrls !== undefined ? sanitizeUrlList(patch.epgUrls, []) : cur.epgUrls,
  };
  writeFileAtomic(getConfigPath(rootDir), JSON.stringify(next, null, 2) + '\n');
  return next;
}

export async function runAutoUpdate(
  rootDir: string,
  fixedRepoDir: string,
  opts: { updateChannels?: boolean; updateEpg?: boolean } = {}
): Promise<AutoUpdateConfig> {
  if (isUpdateRunning) {
    throw new Error('An update is already running. Please wait a moment.');
  }
  isUpdateRunning = true;
  try {
    const cfg = readAutoUpdateConfig(rootDir);
    const doChannels = opts.updateChannels !== false && cfg.channelUrls.length > 0;
    const doEpg = opts.updateEpg !== false && cfg.epgUrls.length > 0;
    const channelsPath = path.join(fixedRepoDir, 'webos-app', 'bdix-channels-data.js');
    const epgPath = path.join(fixedRepoDir, 'webos-app', 'bdix-epg-data.js');
    const channelsCompactPath = path.join(fixedRepoDir, 'channels-compact.json');
    const epgCompactPath = path.join(fixedRepoDir, 'epg-compact.json');

    let channels = readJsJson<CompactChannel[]>(channelsPath, 'window.ASHIKA_BDIX_CHANNELS =', []);
    const existingEpg = readJsJson<CompactEpgMap>(epgPath, 'window.ASHIKA_BDIX_EPG =', {});
    const sources: AutoUpdateSourceResult[] = [];
    let okCount = 0;
    let failCount = 0;

    // 1. Update channels from configured M3U URLs
    if (doChannels) {
      const merged: CompactChannel[] = [];
      const seenUrl = new Set<string>();
      for (const url of cfg.channelUrls) {
        const started = Date.now();
        try {
          const buf = await safeFetchBuffer(url, 20000);
          const text = maybeGunzip(buf);
          const parsed = parseM3uToChannels(text);
          if (!parsed.length) throw new Error('No HLS channels found in M3U');
          let added = 0;
          for (const ch of parsed) {
            const key = ch.url.split('#')[0];
            if (seenUrl.has(key)) continue;
            seenUrl.add(key);
            merged.push({ ...ch, id: String(merged.length + 1) });
            added++;
          }
          sources.push({ url, kind: 'channels', ok: true, count: added, ms: Date.now() - started });
          okCount++;
        } catch (err) {
          sources.push({
            url,
            kind: 'channels',
            ok: false,
            count: 0,
            error: err instanceof Error ? err.message : 'Fetch failed',
            ms: Date.now() - started,
          });
          failCount++;
        }
      }
      if (merged.length > 0) {
        channels = merged;
        writeFileAtomic(
          channelsPath,
          `// Auto-updated native HLS channel bundle (Ashika Channels)\nwindow.ASHIKA_BDIX_CHANNELS = ${JSON.stringify(channels)};\n`
        );
      }
    }
    if (channels.length > 0 && (!fs.existsSync(channelsCompactPath) || doChannels)) {
      writeFileAtomic(
        channelsCompactPath,
        JSON.stringify({ updatedAt: new Date().toISOString(), channels })
      );
    }

    // 2. Update EPG from configured XMLTV / .xml.gz URLs (strict exact matching)
    const nowSec = Math.floor(Date.now() / 1000);
    const minStopSec = nowSec - 1800;
    const maxStartSec = nowSec + 86400;
    const nextEpg: CompactEpgMap = {};

    // Keep fresh existing entries as baseline so a flaky source never wipes coverage
    for (const [k, arr] of Object.entries(existingEpg)) {
      if (!Array.isArray(arr)) continue;
      const fresh = arr.filter((p) => Array.isArray(p) && p.length === 3 && p[1] > minStopSec);
      if (fresh.some((p) => p[1] > nowSec)) nextEpg[k] = fresh;
    }

    if (doEpg && channels.length > 0) {
      // Build lookup across all unique channel tvgIds (prioritizing channels missing EPG first,
      // while allowing higher-priority sources to refresh channels too)
      interface TargetInfo { tvgId: string; name: string; group: string; cc: string; base: string; norm: string }
      const byExact = new Map<string, TargetInfo>();
      const byBase = new Map<string, TargetInfo[]>();
      const byCcNorm = new Map<string, TargetInfo[]>();
      const byGlobalNorm = new Map<string, TargetInfo[]>();
      const seenTvg = new Set<string>();

      for (const ch of channels) {
        if (!ch.tvgId || seenTvg.has(ch.tvgId)) continue;
        seenTvg.add(ch.tvgId);
        const info: TargetInfo = {
          tvgId: ch.tvgId,
          name: ch.name || '',
          group: ch.group || '',
          cc: countryFromTvgId(ch.tvgId),
          base: ch.tvgId.split('@')[0].toLowerCase(),
          norm: strictNormName(ch.name || ''),
        };
        byExact.set(info.tvgId.toLowerCase(), info);
        if (!byBase.has(info.base)) byBase.set(info.base, []);
        byBase.get(info.base)!.push(info);
        if (info.norm.length >= 3) {
          if (info.cc) {
            const k = `${info.cc}:${info.norm}`;
            if (!byCcNorm.has(k)) byCcNorm.set(k, []);
            byCcNorm.get(k)!.push(info);
          }
          if (!byGlobalNorm.has(info.norm)) byGlobalNorm.set(info.norm, []);
          byGlobalNorm.get(info.norm)!.push(info);
        }
      }

      const refreshedThisRun = new Set<string>();

      for (const url of cfg.epgUrls) {
        const started = Date.now();
        const ccHint = countryHintFromUrl(url);
        try {
          const buf = await safeFetchBuffer(url, 30000);
          const xml = maybeGunzip(buf);
          const srcToTargets = new Map<string, TargetInfo[]>();

          const addTarget = (srcId: string, t: TargetInfo, srcName: string) => {
            if (REJECT_EPG_KEYS.has(t.tvgId)) return;
            if (REJECT_PAIRS.has(`${t.tvgId}|${srcId}`)) return;
            if (refreshedThisRun.has(t.tvgId)) return;
            if (hasConflictingLang(t.name, srcName)) return;
            const list = srcToTargets.get(srcId) || [];
            if (!list.some((x) => x.tvgId === t.tvgId)) {
              list.push(t);
              srcToTargets.set(srcId, list);
            }
          };

          const chRe = /<channel\s+[^>]*id="([^"]+)"[^>]*>([\s\S]*?)<\/channel>/g;
          let cm: RegExpExecArray | null;
          while ((cm = chRe.exec(xml)) !== null) {
            const srcId = cm[1];
            const dnM = /<display-name[^>]*>([^<]+)<\/display-name>/.exec(cm[2]);
            const srcName = dnM ? decodeXml(dnM[1]).trim() : srcId;
            const lowId = srcId.toLowerCase();
            const baseId = lowId.split('@')[0];
            const srcCc = countryFromTvgId(srcId) || (ccHint !== '*' ? ccHint : '');
            const cleanSrcName = srcName.replace(/_/g, ' ');
            const normName = strictNormName(cleanSrcName);

            const explicitTarget = EXPLICIT_SRC_TO_TARGET[lowId];
            if (explicitTarget && byExact.has(explicitTarget)) {
              addTarget(srcId, byExact.get(explicitTarget)!, cleanSrcName);
              continue;
            }
            if (byExact.has(lowId)) {
              addTarget(srcId, byExact.get(lowId)!, cleanSrcName);
              continue;
            }
            if (baseId.includes('.') && byBase.has(baseId)) {
              for (const t of byBase.get(baseId)!) addTarget(srcId, t, cleanSrcName);
              continue;
            }
            if (srcCc && normName.length >= 4) {
              let k = `${srcCc}:${normName}`;
              if (!byCcNorm.has(k) && SAME_CC_ALIASES[k]) k = SAME_CC_ALIASES[k];
              if (byCcNorm.has(k)) {
                for (const t of byCcNorm.get(k)!) addTarget(srcId, t, cleanSrcName);
                continue;
              }
            }
            if (srcCc && baseId.includes('.')) {
              const idNamePart = baseId.split('.').slice(0, -1).join(' ');
              const idNorm = strictNormName(idNamePart);
              if (idNorm.length >= 4) {
                let k = `${srcCc}:${idNorm}`;
                if (!byCcNorm.has(k) && SAME_CC_ALIASES[k]) k = SAME_CC_ALIASES[k];
                if (byCcNorm.has(k)) {
                  for (const t of byCcNorm.get(k)!) addTarget(srcId, t, idNamePart);
                  continue;
                }
              }
            }
            if (normName.length >= 6 && byGlobalNorm.has(normName)) {
              if (/^(channel|news|movie|music|drama|cinema|sports|cartoon|classic|action|gold|prime|plus|star|sony|zee|colors|sun)\d*$/i.test(normName)) {
                continue;
              }
              for (const t of byGlobalNorm.get(normName)!) {
                if (t.cc === 'bd' || t.cc === 'pk') continue;
                if (t.cc && srcCc && t.cc !== srcCc && t.cc !== 'intl' && !/^(international|sports|documentaries|kids)$/i.test(t.group)) continue;
                addTarget(srcId, t, cleanSrcName);
              }
            }
          }

          let matchedCount = 0;
          if (srcToTargets.size > 0) {
            const progsBySrc = new Map<string, Array<[number, number, string]>>();
            const progRe = /<programme\s+([^>]+)>([\s\S]*?)<\/programme>/g;
            let pm: RegExpExecArray | null;
            while ((pm = progRe.exec(xml)) !== null) {
              const attrs = pm[1];
              const chM = /channel="([^"]+)"/.exec(attrs);
              if (!chM || !srcToTargets.has(chM[1])) continue;
              const stM = /start="([^"]+)"/.exec(attrs);
              const spM = /stop="([^"]+)"/.exec(attrs);
              if (!stM || !spM) continue;
              const startSec = parseXmltvTime(stM[1]);
              const stopSec = parseXmltvTime(spM[1]);
              if (!startSec || !stopSec || stopSec <= minStopSec || startSec >= maxStartSec || stopSec <= startSec) continue;
              const tM = /<title[^>]*>([^<]+)<\/title>/.exec(pm[2]);
              const title = tM ? decodeXml(tM[1]).trim().slice(0, 90) : '';
              if (!title) continue;
              const arr = progsBySrc.get(chM[1]) || [];
              arr.push([startSec, stopSec, title]);
              progsBySrc.set(chM[1], arr);
            }

            for (const [srcId, targets] of srcToTargets.entries()) {
              const progs = progsBySrc.get(srcId);
              if (!progs || !progs.length) continue;
              progs.sort((a, b) => a[0] - b[0]);
              const dedup: Array<[number, number, string]> = [];
              for (const pr of progs) {
                if (!dedup.length || dedup[dedup.length - 1][0] !== pr[0] || dedup[dedup.length - 1][2] !== pr[2]) {
                  dedup.push(pr);
                }
                if (dedup.length >= 36) break;
              }
              if (!dedup.some((pr) => pr[1] > nowSec)) continue;
              for (const t of targets) {
                if (!refreshedThisRun.has(t.tvgId)) {
                  nextEpg[t.tvgId] = dedup;
                  refreshedThisRun.add(t.tvgId);
                  matchedCount++;
                }
              }
            }
          }

          sources.push({ url, kind: 'epg', ok: true, count: matchedCount, ms: Date.now() - started });
          okCount++;
        } catch (err) {
          sources.push({
            url,
            kind: 'epg',
            ok: false,
            count: 0,
            error: err instanceof Error ? err.message : 'Fetch failed',
            ms: Date.now() - started,
          });
          failCount++;
        }
      }

      if (Object.keys(nextEpg).length > 0) {
        const sorted: CompactEpgMap = {};
        for (const k of Object.keys(nextEpg).sort()) sorted[k] = nextEpg[k];
        writeFileAtomic(
          epgPath,
          `// Compact 24h EPG bundle for Ashika Channels (auto-updated from configured XMLTV/.xml.gz feeds)\n// Format: { tvgId: [[startSec, stopSec, title], ...] }\nwindow.ASHIKA_BDIX_EPG = ${JSON.stringify(sorted)};\n`
        );
        writeFileAtomic(
          epgCompactPath,
          JSON.stringify({ updatedAt: new Date().toISOString(), epg: sorted })
        );
      }
    }

    const finalEpg = readJsJson<CompactEpgMap>(epgPath, 'window.ASHIKA_BDIX_EPG =', {});
    if (Object.keys(finalEpg).length > 0 && !fs.existsSync(epgCompactPath)) {
      writeFileAtomic(
        epgCompactPath,
        JSON.stringify({ updatedAt: new Date().toISOString(), epg: finalEpg })
      );
    }
    const epgCount = Object.keys(finalEpg).length;
    const coveredRows = channels.filter((c) => c.tvgId && Boolean(finalEpg[c.tvgId])).length;
    const status: AutoUpdateConfig['lastStatus'] =
      okCount === 0 && failCount > 0 ? 'error' : failCount > 0 ? 'partial' : 'ok';
    const summary = `Updated ${channels.length} HLS channels & ${epgCount} EPG guides (${coveredRows}/${channels.length} rows covered)${failCount > 0 ? ` · ${failCount} source(s) failed` : ''}.`;

    const updatedCfg: AutoUpdateConfig = {
      ...cfg,
      lastRunAt: new Date().toISOString(),
      lastStatus: status,
      lastSummary: summary,
      lastChannelCount: channels.length,
      lastEpgCount: epgCount,
      lastCoveredRows: coveredRows,
      lastSources: sources,
    };
    writeFileAtomic(getConfigPath(rootDir), JSON.stringify(updatedCfg, null, 2) + '\n');
    return updatedCfg;
  } finally {
    isUpdateRunning = false;
  }
}

export function startAutoUpdateScheduler(rootDir: string, fixedRepoDir: string): void {
  if (schedulerTimer) clearInterval(schedulerTimer);
  // Check every 15 minutes whether a scheduled refresh is due
  schedulerTimer = setInterval(() => {
    const cfg = readAutoUpdateConfig(rootDir);
    if (!cfg.enabled || !cfg.intervalHours || isUpdateRunning) return;
    const lastMs = cfg.lastRunAt ? Date.parse(cfg.lastRunAt) : 0;
    const dueMs = cfg.intervalHours * 3600 * 1000;
    if (!Number.isFinite(lastMs) || Date.now() - lastMs >= dueMs) {
      runAutoUpdate(rootDir, fixedRepoDir).catch((err) => {
        console.error('Scheduled auto-update failed:', err);
      });
    }
  }, 15 * 60 * 1000);
}
