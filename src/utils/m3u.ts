import type { ChannelItem, EpisodeRecord } from '../types';

function attr(line: string, name: string): string {
  const reDouble = new RegExp(`(?:^|\\s)${name}="([^"]*)"`, 'i');
  let match = line.match(reDouble);
  if (match) return match[1].trim();
  const reSingle = new RegExp(`(?:^|\\s)${name}='([^']*)'`, 'i');
  match = line.match(reSingle);
  if (match) return match[1].trim();
  const reBare = new RegExp(`(?:^|\\s)${name}=([^\\s,"]+)`, 'i');
  match = line.match(reBare);
  return match ? match[1].trim() : '';
}

function escapeAttr(value: string): string {
  return String(value || '').replace(/["\r\n]/g, ' ').trim();
}

function findExtInfComma(line: string): number {
  let inDouble = false;
  let inSingle = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line.charAt(i);
    if (ch === '"' && !inSingle) inDouble = !inDouble;
    else if (ch === "'" && !inDouble) inSingle = !inSingle;
    else if (ch === ',' && !inDouble && !inSingle) return i;
  }
  return -1;
}

export function normalizePlaylistUrl(rawUrl: string): string {
  let url = String(rawUrl || '').replace(/[\u200B-\u200D\uFEFF]/g, '').trim();
  url = url.replace(/^["'<]+|["'>]+$/g, '').trim();
  if (!url) return '';
  if (!/^https?:\/\//i.test(url)) {
    if (/^[a-z0-9.-]+\.[a-z]{2,}(\/|$)/i.test(url)) url = `https://${url}`;
    else return url;
  }
  const ghBlob = url.match(/^https?:\/\/github\.com\/([^/]+)\/([^/]+)\/blob\/(.+)$/i);
  if (ghBlob) return `https://raw.githubusercontent.com/${ghBlob[1]}/${ghBlob[2]}/${ghBlob[3]}`;
  const ghGist = url.match(/^https?:\/\/gist\.github\.com\/([^/]+)\/([a-f0-9]+)\/?$/i);
  if (ghGist) return `https://gist.githubusercontent.com/${ghGist[1]}/${ghGist[2]}/raw`;
  const pb = url.match(/^https?:\/\/(?:www\.)?pastebin\.com\/([A-Za-z0-9]+)\/?$/i);
  if (pb && pb[1].toLowerCase() !== 'raw') return `https://pastebin.com/raw/${pb[1]}`;
  const gd = url.match(/^https?:\/\/drive\.google\.com\/file\/d\/([^/?#]+)/i);
  if (gd) return `https://drive.google.com/uc?export=download&id=${gd[1]}`;
  if (/^https?:\/\/(?:www\.)?dropbox\.com\//i.test(url)) {
    if (/[?&]dl=0\b/i.test(url)) return url.replace(/([?&])dl=0\b/i, '$1dl=1');
    if (!/[?&]dl=1\b/i.test(url)) return `${url}${url.includes('?') ? '&' : '?'}dl=1`;
  }
  return url;
}

export function isHlsMediaPlaylist(text: string): boolean {
  return /#EXT-X-TARGETDURATION|#EXT-X-STREAM-INF|#EXT-X-MEDIA-SEQUENCE/i.test(text || '');
}

export function stripQuery(url: string): string {
  const idx = url.indexOf('?');
  return idx >= 0 ? url.slice(0, idx) : url;
}

function channelNameFromUrl(url: string, index: number): string {
  try {
    const clean = stripQuery(url).replace(/\/+$/, '');
    const parts = clean.split('/');
    let last = parts[parts.length - 1] || '';
    last = last.replace(/\.(m3u8?|ts|mp4)$/i, '').replace(/[_-]+/g, ' ').trim();
    if (last && !['index', 'master', 'playlist'].includes(last.toLowerCase())) return last;
    if (parts.length >= 2 && parts[parts.length - 2]) return parts[parts.length - 2].replace(/[_-]+/g, ' ');
  } catch {
    // ignore
  }
  return `Channel ${index + 1}`;
}

export function parseM3U(text: string): ChannelItem[] {
  if (isHlsMediaPlaylist(text)) return [];
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/);
  let pending: { name: string; group: string; logo: string; tvgId: string } | null = null;
  const items: ChannelItem[] = [];

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;

    if (line.startsWith('#EXTINF:')) {
      const comma = findExtInfComma(line);
      const title = comma >= 0 ? line.slice(comma + 1).trim() : '';
      pending = {
        name: title || attr(line, 'tvg-name') || `Channel ${items.length + 1}`,
        group: attr(line, 'group-title') || '',
        logo: attr(line, 'tvg-logo'),
        tvgId: attr(line, 'tvg-id'),
      };
      continue;
    }

    if (line.startsWith('#EXTGRP:')) {
      if (pending && !pending.group) {
        pending.group = line.slice(8).trim();
      }
      continue;
    }

    if (line.startsWith('#')) continue;

    if (/^https?:\/\/\S+$/i.test(line)) {
      if (pending) {
        items.push({
          id: String(items.length + 1),
          name: pending.name,
          group: pending.group || 'Other',
          logo: pending.logo,
          tvgId: pending.tvgId,
          url: line,
        });
        pending = null;
      } else {
        items.push({
          id: String(items.length + 1),
          name: channelNameFromUrl(line, items.length),
          group: 'Imported',
          logo: '',
          tvgId: '',
          url: line,
        });
      }
    } else {
      pending = null;
    }
  }

  return items;
}

export function buildM3U(items: ChannelItem[]): string {
  const lines = ['#EXTM3U'];
  for (let i = 0; i < items.length; i++) {
    const ch = items[i];
    if (!ch || !/^https?:\/\//i.test(ch.url)) continue;
    const name = escapeAttr(ch.name || `Channel ${i + 1}`);
    const group = escapeAttr(ch.group || 'Other');
    let attrs = `tvg-name="${name}" group-title="${group}"`;
    if (ch.tvgId) attrs = `tvg-id="${escapeAttr(ch.tvgId)}" ${attrs}`;
    if (ch.logo) attrs += ` tvg-logo="${escapeAttr(ch.logo)}"`;
    lines.push(`#EXTINF:-1 ${attrs},${name}`);
    lines.push(ch.url.trim());
  }
  return lines.join('\n') + '\n';
}

export function episodesToChannels(episodes: EpisodeRecord[]): ChannelItem[] {
  return episodes
    .filter((ep) => /^https?:\/\//i.test(ep.streamUrl))
    .map((ep) => ({
      id: `salahuddin-${ep.number}`,
      name: ep.title,
      group: 'Salahuddin Ayyubi',
      logo: '',
      tvgId: `salahuddin-ep-${ep.number}`,
      url: ep.streamUrl,
    }));
}

export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

export function isYouTubeUrl(url: string): boolean {
  return /^https?:\/\/(?:www\.|m\.|music\.)?(?:youtube\.com|youtu\.be|youtube-nocookie\.com)\//i.test(String(url || '').trim());
}

export function extractYouTubePlaylistId(url: string): string {
  const s = String(url || '').trim();
  if (!isYouTubeUrl(s)) return '';
  const m = s.match(/[?&]list=([A-Za-z0-9_-]{10,})/i);
  return m ? m[1] : '';
}

export function extractYouTubeVideoId(url: string): string {
  const s = String(url || '').trim();
  if (!isYouTubeUrl(s)) return '';
  const m = s.match(/(?:youtu\.be\/|\/embed\/|\/shorts\/|\/live\/|[?&]v=)([A-Za-z0-9_-]{11})(?:[?&#/]|$)/i);
  return m && m[1] !== 'videoseries' ? m[1] : '';
}

export function channelDedupKey(url: string): string {
  if (isYouTubeUrl(url)) {
    const vid = extractYouTubeVideoId(url);
    if (vid) return `yt:v:${vid}`;
    const pid = extractYouTubePlaylistId(url);
    if (pid) return `yt:pl:${pid}`;
  }
  return stripQuery(url);
}

export function isIncompatibleStream(url: string): boolean {
  if (isYouTubeUrl(url)) return false;
  return /\.ts(?:$|[?#])/i.test(url) || /^udp:/i.test(url);
}

export function resolveYouTubeEmbedUrl(
  url: string,
  opts?: { origin?: string; hideCc?: boolean }
): string {
  const params = ['autoplay=1', 'rel=0', 'playsinline=1', 'enablejsapi=1'];
  if (opts?.origin && /^https?:\/\//i.test(opts.origin)) {
    params.push(`origin=${encodeURIComponent(opts.origin)}`);
  }
  if (opts?.hideCc) {
    params.push('cc_load_policy=0');
  }
  const qs = params.join('&');
  const vid = extractYouTubeVideoId(url);
  if (vid) {
    return `https://www.youtube.com/embed/${encodeURIComponent(vid)}?${qs}`;
  }
  const pid = extractYouTubePlaylistId(url);
  if (pid) {
    return `https://www.youtube.com/embed/videoseries?list=${encodeURIComponent(pid)}&${qs}`;
  }
  return '';
}

export interface SubtitleCue {
  start: number;
  end: number;
  text: string;
}

function parseTimestamp(raw: string): number {
  const clean = raw.trim().replace(',', '.');
  const parts = clean.split(':');
  if (parts.length === 3) {
    return Number(parts[0]) * 3600 + Number(parts[1]) * 60 + Number(parts[2]);
  }
  if (parts.length === 2) {
    return Number(parts[0]) * 60 + Number(parts[1]);
  }
  return NaN;
}

export function parseSubtitles(rawText: string): SubtitleCue[] {
  const text = String(rawText || '').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const blocks = text.split(/\n{2,}/);
  const cues: SubtitleCue[] = [];
  for (const block of blocks) {
    const lines = block
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length < 2) continue;
    let timeIdx = -1;
    for (let i = 0; i < Math.min(2, lines.length); i++) {
      if (lines[i].includes('-->')) {
        timeIdx = i;
        break;
      }
    }
    if (timeIdx < 0) continue;
    const match = lines[timeIdx].match(/^(\d{1,2}:\d{2}(?::\d{2})?[.,]\d{1,3})\s*-->\s*(\d{1,2}:\d{2}(?::\d{2})?[.,]\d{1,3})/);
    if (!match) continue;
    const start = parseTimestamp(match[1]);
    const end = parseTimestamp(match[2]);
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) continue;
    const body = lines
      .slice(timeIdx + 1)
      .join('\n')
      .replace(/<[^>]+>/g, '')
      .trim();
    if (body) cues.push({ start, end, text: body });
  }
  return cues;
}

export function findFirstDialogueCue(cues: SubtitleCue[]): SubtitleCue | null {
  for (let i = 0; i < Math.min(cues.length, 15); i++) {
    const cue = cues[i];
    const text = cue.text.trim();
    const isCredit =
      /onubadmedia|www\.|https?:|অনুবাদ|সহযোগীতায়|সাবটাইটেল/i.test(text) ||
      /^\[[^\]]{1,24}\]$/.test(text);
    const isLongBanner = i === 0 && cue.end - cue.start >= 25;
    if (!isCredit && !isLongBanner) return cue;
  }
  return cues[0] || null;
}

export function formatSignedOffset(sec: number): string {
  const rounded = Math.round(sec);
  const sign = rounded >= 0 ? '+' : '−';
  const abs = Math.abs(rounded);
  if (abs < 60) return `${sign}${abs}s`;
  const m = Math.floor(abs / 60);
  const s = abs % 60;
  return `${sign}${m}:${String(s).padStart(2, '0')}`;
}


