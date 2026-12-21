import type { ChannelItem, EpisodeRecord } from '../types';

function attr(line: string, name: string): string {
  const re = new RegExp(`(?:^|\\s)${name}="([^"]*)"`, 'i');
  const match = line.match(re);
  return match ? match[1].trim() : '';
}

function escapeAttr(value: string): string {
  return String(value || '').replace(/["\r\n]/g, ' ').trim();
}

function findExtInfComma(line: string): number {
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line.charAt(i);
    if (ch === '"') inQuotes = !inQuotes;
    else if (ch === ',' && !inQuotes) return i;
  }
  return -1;
}

export function stripQuery(url: string): string {
  const idx = url.indexOf('?');
  return idx >= 0 ? url.slice(0, idx) : url;
}

export function parseM3U(text: string): ChannelItem[] {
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

    if (pending) {
      if (/^https?:\/\/\S+$/i.test(line)) {
        items.push({
          id: String(items.length + 1),
          name: pending.name,
          group: pending.group || 'Other',
          logo: pending.logo,
          tvgId: pending.tvgId,
          url: line,
        });
      }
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

export function isIncompatibleStream(url: string): boolean {
  return /\.ts(?:$|[?#])/i.test(url) || /^udp:/i.test(url);
}
