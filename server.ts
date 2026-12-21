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

const execFileAsync = promisify(execFile);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const FIXED_REPO_DIR = path.resolve(__dirname, 'fixed-repo');
const ORIGINALS_DIR = path.resolve(__dirname, 'server', 'originals');
const EPISODES_PATH = path.join(FIXED_REPO_DIR, 'webos-app', 'episodes.json');
const EPISODES_JS_PATH = path.join(FIXED_REPO_DIR, 'webos-app', 'episodes-data.js');
const PLAYLIST_PATH = path.join(FIXED_REPO_DIR, 'playlist.m3u');
const APPINFO_PATH = path.join(FIXED_REPO_DIR, 'webos-app', 'appinfo.json');

let lastRefreshedAt: string | null = null;

function readEpisodes(): EpisodeRecord[] {
  return JSON.parse(fs.readFileSync(EPISODES_PATH, 'utf8'));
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
      playlistM3u,
      auditIssues: AUDIT_ISSUES,
      files,
      lastRefreshedAt,
    });
  });

  app.get('/api/run-tests', async (_req, res) => {
    try {
      const checks: Array<{ name: string; ok: boolean; output: string }> = [];
      const commands: Array<[string, string[]]> = [
        ['Syntax check (app.js)', ['--check', 'webos-app/app.js']],
        ['Syntax check (iptv-core.js)', ['--check', 'webos-app/iptv-core.js']],
        ['Syntax check (ep-artwork.js)', ['--check', 'webos-app/ep-artwork.js']],
        ['Syntax check (remote-control.js)', ['--check', 'webos-app/remote-control.js']],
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

  app.post('/api/fetch-m3u', async (req, res) => {
    try {
      const rawUrl = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
      const parsed = await validateExternalUrl(rawUrl);
      const response = await fetch(parsed.toString(), {
        headers: { 'user-agent': 'AshikaWebOSStudio/1.5.0' },
        signal: AbortSignal.timeout(12000),
      });
      if (!response.ok) {
        res.status(400).json({ error: `Remote server returned HTTP ${response.status}` });
        return;
      }
      const text = await response.text();
      if (text.length > 2 * 1024 * 1024) {
        res.status(413).json({ error: 'Playlist exceeds 2 MB limit.' });
        return;
      }
      res.json({ text });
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
  });
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
