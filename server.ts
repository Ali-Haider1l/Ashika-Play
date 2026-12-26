import fs from 'node:fs';
import path from 'node:path';
import dns from 'node:dns/promises';
import net from 'node:net';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import {
  buildFixedRepoZip,
  buildM3uFromEpisodes,
  buildWebosIpk,
  type EpisodeRecord,
} from './server/ipkBuilder.ts';
import { AUDIT_ISSUES, TRACKED_FILES } from './server/auditData.ts';
import {
  readAutoUpdateConfig,
  runAutoUpdate,
  saveAutoUpdateConfig,
  startAutoUpdateScheduler,
} from './server/autoUpdater.ts';

const execFileAsync = promisify(execFile);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const FIXED_REPO_DIR = path.resolve(__dirname, 'fixed-repo');
const ORIGINALS_DIR = path.resolve(__dirname, 'server', 'originals');
const EPISODES_PATH = path.join(FIXED_REPO_DIR, 'webos-app', 'episodes.json');
const EPISODES_JS_PATH = path.join(FIXED_REPO_DIR, 'webos-app', 'episodes-data.js');
const EPISODES_S2_JS_PATH = path.join(FIXED_REPO_DIR, 'webos-app', 'episodes-s2-yt-data.js');
const BDIX_CHANNELS_JS_PATH = path.join(FIXED_REPO_DIR, 'webos-app', 'bdix-channels-data.js');
const BDIX_EPG_JS_PATH = path.join(FIXED_REPO_DIR, 'webos-app', 'bdix-epg-data.js');
const PLAYLIST_PATH = path.join(FIXED_REPO_DIR, 'playlist.m3u');
const APPINFO_PATH = path.join(FIXED_REPO_DIR, 'webos-app', 'appinfo.json');

let lastRefreshedAt: string | null = null;

function readEpisodes(): EpisodeRecord[] {
  return JSON.parse(fs.readFileSync(EPISODES_PATH, 'utf8'));
}

function readS2Episodes(): EpisodeRecord[] {
  try {
    if (!fs.existsSync(EPISODES_S2_JS_PATH)) return [];
    const raw = fs.readFileSync(EPISODES_S2_JS_PATH, 'utf8');
    const eqIdx = raw.indexOf('=');
    if (eqIdx < 0) return [];
    const jsonText = raw.slice(eqIdx + 1).trim().replace(/;\s*$/, '');
    const parsed = JSON.parse(jsonText);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function readBdixChannels(): Array<{
  id: string;
  name: string;
  group: string;
  logo: string;
  tvgId: string;
  url: string;
}> {
  try {
    if (!fs.existsSync(BDIX_CHANNELS_JS_PATH)) return [];
    const raw = fs.readFileSync(BDIX_CHANNELS_JS_PATH, 'utf8');
    const marker = 'window.ASHIKA_BDIX_CHANNELS =';
    const idx = raw.indexOf(marker);
    if (idx < 0) return [];
    const jsonText = raw.slice(idx + marker.length).trim().replace(/;\s*$/, '');
    const parsed = JSON.parse(jsonText);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function readBdixEpg(): Record<string, Array<[number, number, string]>> {
  try {
    if (!fs.existsSync(BDIX_EPG_JS_PATH)) return {};
    const raw = fs.readFileSync(BDIX_EPG_JS_PATH, 'utf8');
    const marker = 'window.ASHIKA_BDIX_EPG =';
    const idx = raw.indexOf(marker);
    if (idx < 0) return {};
    const jsonText = raw.slice(idx + marker.length).trim().replace(/;\s*$/, '');
    const parsed = JSON.parse(jsonText);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function readAppInfo(): Record<string, unknown> {
  return JSON.parse(fs.readFileSync(APPINFO_PATH, 'utf8'));
}

function isPrivateIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    const [a, b] = parts;
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a >= 224) return true;
    return false;
  }
  const normalized = ip.toLowerCase();
  if (normalized === '::1' || normalized === '::') return true;
  if (normalized.startsWith('fc') || normalized.startsWith('fd') || normalized.startsWith('fe80')) return true;
  return false;
}

function normalizePlaylistUrlServer(rawUrl: string): string {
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

async function validateExternalUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('Invalid URL format.');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only HTTP and HTTPS URLs are allowed.');
  }
  const hostname = parsed.hostname.toLowerCase();
  if (hostname === 'localhost' || hostname.endsWith('.local')) {
    throw new Error('Local addresses are not permitted.');
  }
  if (net.isIP(hostname)) {
    if (isPrivateIp(hostname)) throw new Error('Private IP addresses are not permitted.');
  } else {
    const resolved = await dns.lookup(hostname, { all: true });
    if (resolved.some((entry) => isPrivateIp(entry.address))) {
      throw new Error('URL resolves to a private network address.');
    }
  }
  return parsed;
}

async function fetchStreamFromProvider(ep: EpisodeRecord): Promise<string> {
  const response = await fetch(ep.providerUrl, {
    headers: {
      'user-agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/131 Safari/537.36',
      accept: 'text/html,application/xhtml+xml',
    },
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) {
    throw new Error(`Episode ${ep.number} returned HTTP ${response.status}`);
  }
  const html = await response.text();
  const match =
    html.match(/<source\b[^>]*\bsrc=["']([^"']+\.m3u8(?:\?[^"']*)?)["']/i) ||
    html.match(/["'](https:\/\/cdn[^"']+\.m3u8\?[^"']+)["']/i);
  if (!match) {
    throw new Error(`No direct HLS source found for episode ${ep.number}`);
  }
  return match[1].replace(/&amp;/g, '&');
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/icon.png', (_req, res) => {
    res.sendFile(path.join(FIXED_REPO_DIR, 'webos-app', 'icon.png'));
  });

  app.get('/api/largeIcon.png', (_req, res) => {
    res.sendFile(path.join(FIXED_REPO_DIR, 'webos-app', 'largeIcon.png'));
  });

  app.get('/api/splashBackground.png', (_req, res) => {
    res.sendFile(path.join(FIXED_REPO_DIR, 'webos-app', 'splashBackground.png'));
  });

  app.get('/api/state', (_req, res) => {
    const episodes = readEpisodes();
    const s2Episodes = readS2Episodes();
    const bdixChannels = readBdixChannels();
    const bdixEpg = readBdixEpg();
    const appInfo = readAppInfo();
    const playlistM3u = fs.existsSync(PLAYLIST_PATH)
      ? fs.readFileSync(PLAYLIST_PATH, 'utf8')
      : buildM3uFromEpisodes(episodes);

    const files = TRACKED_FILES.map((item) => {
      const origPath = path.join(ORIGINALS_DIR, item.original);
      const fixedPath = path.join(FIXED_REPO_DIR, item.fixed);
      return {
        key: item.key,
        label: item.label,
        original: fs.existsSync(origPath) ? fs.readFileSync(origPath, 'utf8') : '',
        fixed: fs.existsSync(fixedPath) ? fs.readFileSync(fixedPath, 'utf8') : '',
      };
    });

    res.json({
      repoUrl: 'https://github.com/Ali-Haider1l/salahuddin-ayyubi-playlist',
      appInfo,
      episodes,
      s2Episodes,
      bdixChannels,
      bdixEpg,
      playlistM3u,
      auditIssues: AUDIT_ISSUES,
      files,
      lastRefreshedAt,
    });
  });

  app.get('/api/auto-update/config', (_req, res) => {
    res.json(readAutoUpdateConfig(__dirname));
  });

  app.post('/api/auto-update/config', (req, res) => {
    try {
      const body = req.body || {};
      const next = saveAutoUpdateConfig(__dirname, {
        enabled: typeof body.enabled === 'boolean' ? body.enabled : undefined,
        intervalHours:
          body.intervalHours === 0 || body.intervalHours === 6 || body.intervalHours === 12 || body.intervalHours === 24
            ? body.intervalHours
            : undefined,
        channelUrls: Array.isArray(body.channelUrls) ? body.channelUrls : undefined,
        epgUrls: Array.isArray(body.epgUrls) ? body.epgUrls : undefined,
      });
      res.json(next);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to save config.' });
    }
  });

  app.post('/api/auto-update/run', async (req, res) => {
    try {
      const body = req.body || {};
      const config = await runAutoUpdate(__dirname, FIXED_REPO_DIR, {
        updateChannels: body.updateChannels !== false,
        updateEpg: body.updateEpg !== false,
      });
      const bdixChannels = readBdixChannels();
      const bdixEpg = readBdixEpg();
      res.json({ config, bdixChannels, bdixEpg });
    } catch (err) {
      res.status(409).json({ error: err instanceof Error ? err.message : 'Auto-update failed.' });
    }
  });

  // Compact CORS-enabled endpoints so the LG webOS TV app can pull decompressed .xml.gz EPG & channels over LAN
  app.get('/api/epg-compact', (_req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.json({ updatedAt: new Date().toISOString(), epg: readBdixEpg() });
  });

  app.get('/api/channels-compact', (_req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.json({ updatedAt: new Date().toISOString(), channels: readBdixChannels() });
  });

  app.get('/api/run-tests', async (_req, res) => {
    try {
      const checks: Array<{ name: string; ok: boolean; output: string }> = [];
      const commands: Array<[string, string[]]> = [
        ['Syntax check (app.js)', ['--check', 'webos-app/app.js']],
        ['Syntax check (iptv-core.js)', ['--check', 'webos-app/iptv-core.js']],
        ['Syntax check (ep-artwork.js)', ['--check', 'webos-app/ep-artwork.js']],
        ['Syntax check (remote-control.js)', ['--check', 'webos-app/remote-control.js']],
        ['Syntax check (qr.js)', ['--check', 'webos-app/qr.js']],
        ['Syntax check (phone-remote-bridge.mjs)', ['--check', 'scripts/phone-remote-bridge.mjs']],
        ['validate-webos.mjs', ['scripts/validate-webos.mjs']],
        ['test-iptv.mjs', ['scripts/test-iptv.mjs']],
      ];
      for (const [name, args] of commands) {
        try {
          const { stdout, stderr } = await execFileAsync('node', args, { cwd: FIXED_REPO_DIR, timeout: 10000 });
          checks.push({ name, ok: true, output: (stdout || stderr || 'OK').trim() });
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          checks.push({ name, ok: false, output: message });
        }
      }
      res.json({
        allPassed: checks.every((c) => c.ok),
        checks,
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Test run failed' });
    }
  });

  app.post('/api/check-streams', async (_req, res) => {
    try {
      const episodes = readEpisodes();
      const results: Array<{
        number: number;
        ok: boolean;
        status: number;
        cors: string;
        contentType: string;
        error?: string;
      }> = [];

      const batchSize = 6;
      for (let i = 0; i < episodes.length; i += batchSize) {
        const slice = episodes.slice(i, i + batchSize);
        const batchResults = await Promise.all(
          slice.map(async (ep) => {
            try {
              const r = await fetch(ep.streamUrl, {
                method: 'GET',
                signal: AbortSignal.timeout(7000),
              });
              const text = await r.text();
              const isM3u8 = text.trimStart().startsWith('#EXTM3U');
              return {
                number: ep.number,
                ok: r.ok && isM3u8,
                status: r.status,
                cors: r.headers.get('access-control-allow-origin') || 'none',
                contentType: r.headers.get('content-type') || 'unknown',
                error: !r.ok ? `HTTP ${r.status}` : !isM3u8 ? 'Not a valid M3U8 manifest' : undefined,
              };
            } catch (err) {
              return {
                number: ep.number,
                ok: false,
                status: 0,
                cors: 'none',
                contentType: 'unknown',
                error: err instanceof Error ? err.message : 'Request failed',
              };
            }
          })
        );
        results.push(...batchResults);
      }

      const healthyCount = results.filter((r) => r.ok).length;
      res.json({ total: results.length, healthyCount, results });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Stream check failed' });
    }
  });

  app.post('/api/refresh-hls', async (_req, res) => {
    try {
      const episodes = readEpisodes();
      const updated: EpisodeRecord[] = [];
      let refreshedCount = 0;
      const errors: Array<{ number: number; error: string }> = [];

      const batchSize = 5;
      for (let i = 0; i < episodes.length; i += batchSize) {
        const slice = episodes.slice(i, i + batchSize);
        const results = await Promise.all(
          slice.map(async (ep) => {
            try {
              const streamUrl = await fetchStreamFromProvider(ep);
              refreshedCount++;
              return { ep: { ...ep, streamUrl }, error: null };
            } catch (err) {
              return {
                ep,
                error: { number: ep.number, error: err instanceof Error ? err.message : 'Refresh failed' },
              };
            }
          })
        );
        for (const item of results) {
          updated.push(item.ep);
          if (item.error) errors.push(item.error);
        }
      }

      updated.sort((a, b) => a.number - b.number);
      const episodesJson = JSON.stringify(updated, null, 2) + '\n';
      const playlistM3u = buildM3uFromEpisodes(updated);

      fs.writeFileSync(EPISODES_PATH, episodesJson, 'utf8');
      fs.writeFileSync(EPISODES_JS_PATH, `window.ASHIKA_EPISODES = ${episodesJson.trimEnd()};\n`, 'utf8');
      fs.writeFileSync(PLAYLIST_PATH, playlistM3u, 'utf8');
      lastRefreshedAt = new Date().toISOString();

      res.json({
        episodes: updated,
        playlistM3u,
        refreshedCount,
        total: updated.length,
        errors,
        lastRefreshedAt,
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Refresh failed' });
    }
  });

  function decodeXmlEntities(text: string): string {
    return text
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'");
  }

  function isYouTubeUrlServer(url: string): boolean {
    return /^https?:\/\/(?:www\.|m\.|music\.)?(?:youtube\.com|youtu\.be|youtube-nocookie\.com)\//i.test(String(url || '').trim());
  }

  function extractYtPlaylistId(url: string): string {
    const m = url.match(/[?&]list=([A-Za-z0-9_-]{10,})/i);
    return m ? m[1] : '';
  }

  function extractYtVideoId(url: string): string {
    const m = url.match(/(?:youtu\.be\/|\/embed\/|\/shorts\/|\/live\/|[?&]v=)([A-Za-z0-9_-]{11})(?:[?&#/]|$)/i);
    return m && m[1] !== 'videoseries' ? m[1] : '';
  }

  function buildYouTubeM3u(items: Array<{ title: string; group: string; logo: string; url: string }>): string {
    const lines = ['#EXTM3U'];
    for (const item of items) {
      const safeName = item.title.replace(/["\r\n]/g, ' ').trim() || 'YouTube Video';
      const safeGroup = item.group.replace(/["\r\n]/g, ' ').trim() || 'YouTube';
      const logoAttr = item.logo ? ` tvg-logo="${item.logo.replace(/["\r\n]/g, ' ').trim()}"` : '';
      lines.push(`#EXTINF:-1 tvg-name="${safeName}" group-title="${safeGroup}"${logoAttr},${safeName}`);
      lines.push(item.url);
    }
    return lines.join('\n') + '\n';
  }

  function walkPlaylistRenderers(
    node: unknown,
    out: Array<{ videoId: string; title: string; thumb: string }>,
    seen: Set<string>
  ): void {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      for (const child of node) walkPlaylistRenderers(child, out, seen);
      return;
    }
    const obj = node as Record<string, unknown>;
    const pvr = obj.playlistVideoRenderer as Record<string, unknown> | undefined;
    if (pvr && typeof pvr.videoId === 'string' && /^[A-Za-z0-9_-]{11}$/.test(pvr.videoId)) {
      const id = pvr.videoId;
      if (!seen.has(id)) {
        seen.add(id);
        let title = '';
        const tObj = pvr.title as Record<string, unknown> | undefined;
        if (tObj && Array.isArray(tObj.runs) && tObj.runs.length) {
          title = (tObj.runs as Array<{ text?: string }>).map((r) => r.text || '').join('').trim();
        } else if (tObj && typeof tObj.simpleText === 'string') {
          title = tObj.simpleText.trim();
        }
        const thumb = `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
        out.push({ videoId: id, title: title || `YouTube Video ${out.length + 1}`, thumb });
      }
      return;
    }
    const lvm = obj.lockupViewModel as Record<string, unknown> | undefined;
    if (lvm && typeof lvm.contentId === 'string' && /^[A-Za-z0-9_-]{11}$/.test(lvm.contentId)) {
      const id = lvm.contentId;
      if (!seen.has(id)) {
        seen.add(id);
        const meta = lvm.metadata as Record<string, unknown> | undefined;
        const lmv = meta?.lockupMetadataViewModel as Record<string, unknown> | undefined;
        const titleObj = lmv?.title as Record<string, unknown> | undefined;
        const title = typeof titleObj?.content === 'string' ? titleObj.content.trim() : '';
        const thumb = `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
        out.push({ videoId: id, title: title || `YouTube Video ${out.length + 1}`, thumb });
      }
      return;
    }
    for (const key of Object.keys(obj)) {
      walkPlaylistRenderers(obj[key], out, seen);
    }
  }

  async function fetchYouTubePlaylistServer(rawUrl: string) {
    const cleanUrl = rawUrl.trim();
    const playlistId = extractYtPlaylistId(cleanUrl);
    const videoId = extractYtVideoId(cleanUrl);

    if (playlistId) {
      let playlistTitle = 'YouTube Playlist';
      const items: Array<{ title: string; group: string; logo: string; url: string; videoId: string }> = [];
      const seen = new Set<string>();

      // 1) Try full HTML ytInitialData (gets up to ~100 videos)
      try {
        const htmlRes = await fetch(`https://www.youtube.com/playlist?list=${encodeURIComponent(playlistId)}`, {
          headers: {
            'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
            'accept-language': 'en-US,en;q=0.9',
          },
          signal: AbortSignal.timeout(15000),
        });
        if (htmlRes.ok) {
          const html = await htmlRes.text();
          const titleMatch = html.match(/<title>([^<]+)<\/title>/i);
          if (titleMatch) {
            playlistTitle = decodeXmlEntities(titleMatch[1]).replace(/\s*-\s*YouTube\s*$/i, '').trim() || playlistTitle;
          }
          const dataMatch = html.match(/var\s+ytInitialData\s*=\s*(\{.+?\});\s*<\/script>/s);
          if (dataMatch) {
            const parsedJson = JSON.parse(dataMatch[1]);
            const rawList: Array<{ videoId: string; title: string; thumb: string }> = [];
            walkPlaylistRenderers(parsedJson, rawList, seen);
            for (const entry of rawList) {
              items.push({
                videoId: entry.videoId,
                title: entry.title,
                group: playlistTitle,
                logo: entry.thumb,
                url: `https://www.youtube.com/embed/${entry.videoId}?rel=0&playsinline=1`,
              });
            }
          }
        }
      } catch {
        // Fallback to RSS feed below
      }

      // 2) Fallback: public YouTube Atom/RSS feed (latest 15 videos, zero API key)
      if (!items.length) {
        const rssRes = await fetch(`https://www.youtube.com/feeds/videos.xml?playlist_id=${encodeURIComponent(playlistId)}`, {
          signal: AbortSignal.timeout(12000),
        });
        if (rssRes.ok) {
          const xml = await rssRes.text();
          const feedTitleMatch = xml.match(/<feed[\s\S]*?<title>([^<]+)<\/title>/i);
          if (feedTitleMatch) playlistTitle = decodeXmlEntities(feedTitleMatch[1]).trim() || playlistTitle;
          const entries = xml.match(/<entry>[\s\S]*?<\/entry>/gi) || [];
          for (const entryXml of entries) {
            const vid = (entryXml.match(/<yt:videoId>([^<]+)<\/yt:videoId>/i) || [])[1]?.trim() || '';
            if (!vid || seen.has(vid)) continue;
            seen.add(vid);
            const title = decodeXmlEntities((entryXml.match(/<title>([^<]+)<\/title>/i) || [])[1] || `YouTube Video ${items.length + 1}`).trim();
            items.push({
              videoId: vid,
              title,
              group: playlistTitle,
              logo: `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
              url: `https://www.youtube.com/embed/${vid}?rel=0&playsinline=1`,
            });
          }
        }
      }

      // 3) Final fallback: embed the whole playlist directly via videoseries
      if (!items.length) {
        items.push({
          videoId: '',
          title: playlistTitle,
          group: 'YouTube',
          logo: '',
          url: `https://www.youtube.com/embed/videoseries?list=${encodeURIComponent(playlistId)}&rel=0&playsinline=1`,
        });
      }

      return {
        isYouTube: true,
        playlistId,
        playlistTitle,
        count: items.length,
        items,
        text: buildYouTubeM3u(items),
        resolvedUrl: `https://www.youtube.com/playlist?list=${encodeURIComponent(playlistId)}`,
      };
    }

    if (videoId) {
      let title = `YouTube Video (${videoId})`;
      let thumb = `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
      try {
        const oeRes = await fetch(
          `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`)}`,
          { signal: AbortSignal.timeout(10000) }
        );
        if (oeRes.ok) {
          const oe = (await oeRes.json()) as { title?: string; thumbnail_url?: string };
          if (oe.title) title = oe.title.trim();
          if (oe.thumbnail_url) thumb = oe.thumbnail_url;
        }
      } catch {
        // ignore oEmbed error
      }
      const items = [{
        videoId,
        title,
        group: 'YouTube',
        logo: thumb,
        url: `https://www.youtube.com/embed/${videoId}?rel=0&playsinline=1`,
      }];
      return {
        isYouTube: true,
        playlistId: '',
        playlistTitle: title,
        count: 1,
        items,
        text: buildYouTubeM3u(items),
        resolvedUrl: `https://www.youtube.com/watch?v=${videoId}`,
      };
    }

    throw new Error('Could not find a valid YouTube playlist ID (list=...) or video ID in that URL.');
  }

  app.post('/api/fetch-youtube', async (req, res) => {
    try {
      const rawInput = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
      if (!isYouTubeUrlServer(rawInput)) {
        res.status(400).json({ error: 'Enter a valid YouTube playlist or video URL.' });
        return;
      }
      const result = await fetchYouTubePlaylistServer(rawInput);
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to fetch YouTube playlist.' });
    }
  });

  app.post('/api/fetch-m3u', async (req, res) => {
    try {
      const rawInput = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
      const normalized = normalizePlaylistUrlServer(rawInput);
      if (isYouTubeUrlServer(normalized)) {
        const ytResult = await fetchYouTubePlaylistServer(normalized);
        res.json({ ...ytResult, isHlsStream: false });
        return;
      }
      let currentUrl = (await validateExternalUrl(normalized)).toString();
      let response: Response | null = null;
      for (let hops = 0; hops < 5; hops++) {
        response = await fetch(currentUrl, {
          headers: {
            'user-agent': 'VLC/3.0.20 LibVLC/3.0.20',
            accept: '*/*',
          },
          redirect: 'manual',
          signal: AbortSignal.timeout(15000),
        });
        if (response.status >= 300 && response.status < 400) {
          const loc = response.headers.get('location');
          if (!loc) break;
          const nextAbs = new URL(loc, currentUrl).toString();
          currentUrl = (await validateExternalUrl(nextAbs)).toString();
          continue;
        }
        break;
      }
      if (!response) {
        res.status(400).json({ error: 'Could not reach playlist server.' });
        return;
      }
      if (!response.ok) {
        res.status(400).json({ error: `Remote server returned HTTP ${response.status}` });
        return;
      }
      const text = await response.text();
      if (text.length > 10 * 1024 * 1024) {
        res.status(413).json({ error: 'Playlist exceeds 10 MB limit.' });
        return;
      }
      const trimmed = text.replace(/^\uFEFF/, '').trim();
      const isHlsStream = /#EXT-X-TARGETDURATION|#EXT-X-STREAM-INF|#EXT-X-MEDIA-SEQUENCE/i.test(trimmed);
      if (!isHlsStream && /^\s*<!doctype\s+html|^\s*<html/i.test(trimmed)) {
        res.status(400).json({
          error: 'This link returned a webpage (HTML) instead of an M3U playlist. Use a direct/raw .m3u or .m3u8 link.',
        });
        return;
      }
      res.json({ text, resolvedUrl: currentUrl, isHlsStream });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to fetch playlist URL.' });
    }
  });

  app.post('/api/build-ipk', (req, res) => {
    try {
      const body = req.body || {};
      const result = buildWebosIpk(FIXED_REPO_DIR, {
        appId: typeof body.appId === 'string' ? body.appId : undefined,
        version: typeof body.version === 'string' ? body.version : undefined,
        title: typeof body.title === 'string' ? body.title : undefined,
        vendor: typeof body.vendor === 'string' ? body.vendor : undefined,
        extraM3u: typeof body.extraM3u === 'string' ? body.extraM3u : undefined,
      });
      res.setHeader('Content-Type', 'application/octet-stream');
      res.setHeader('Content-Disposition', `attachment; filename="${result.filename}"`);
      res.setHeader('X-IPK-Filename', result.filename);
      res.setHeader('X-IPK-Size', String(result.buffer.length));
      res.send(result.buffer);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to build IPK.' });
    }
  });

  app.get('/api/download-ipk', (_req, res) => {
    try {
      const result = buildWebosIpk(FIXED_REPO_DIR);
      res.setHeader('Content-Type', 'application/octet-stream');
      res.setHeader('Content-Disposition', `attachment; filename="${result.filename}"`);
      res.send(result.buffer);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to build IPK.' });
    }
  });

  app.post('/api/build-zip', async (req, res) => {
    try {
      const body = req.body || {};
      const result = await buildFixedRepoZip(FIXED_REPO_DIR, {
        appId: typeof body.appId === 'string' ? body.appId : undefined,
        version: typeof body.version === 'string' ? body.version : undefined,
        title: typeof body.title === 'string' ? body.title : undefined,
        vendor: typeof body.vendor === 'string' ? body.vendor : undefined,
        extraM3u: typeof body.extraM3u === 'string' ? body.extraM3u : undefined,
      });
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', `attachment; filename="${result.filename}"`);
      res.send(result.buffer);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to build ZIP.' });
    }
  });

  app.get('/api/download-m3u', (_req, res) => {
    const content = fs.existsSync(PLAYLIST_PATH)
      ? fs.readFileSync(PLAYLIST_PATH, 'utf8')
      : buildM3uFromEpisodes(readEpisodes());
    res.setHeader('Content-Type', 'audio/x-mpegurl; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="playlist.m3u"');
    res.send(content);
  });

  app.get('/api/download-bridge', (_req, res) => {
    const bridgePath = path.join(FIXED_REPO_DIR, 'scripts', 'phone-remote-bridge.mjs');
    if (!fs.existsSync(bridgePath)) {
      res.status(404).json({ error: 'Bridge script not found.' });
      return;
    }
    res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="phone-remote-bridge.mjs"');
    res.send(fs.readFileSync(bridgePath, 'utf8'));
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Ashika webOS Studio listening on http://0.0.0.0:${port}`);
    startAutoUpdateScheduler(__dirname, FIXED_REPO_DIR);
  });
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
