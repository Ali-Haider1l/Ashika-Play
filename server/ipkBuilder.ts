import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import JSZip from 'jszip';

export interface EpisodeRecord {
  number: number;
  title: string;
  providerUrl: string;
  streamUrl: string;
}

export interface IpkBuildOptions {
  appId?: string;
  version?: string;
  title?: string;
  vendor?: string;
  episodes?: EpisodeRecord[];
  extraM3u?: string;
}

function padRight(value: string, length: number): string {
  return value.length >= length ? value.slice(0, length) : value + ' '.repeat(length - value.length);
}

/**
 * Builds a standard Unix ar archive matching LG webOS ares-package / dpkg-deb output:
 * no trailing slashes on member names, mode 100644, uid/gid 0, even-byte padding.
 */
function createArArchive(entries: Array<{ name: string; data: Buffer }>): Buffer {
  const parts: Buffer[] = [Buffer.from('!<arch>\n', 'ascii')];
  const nowSec = Math.floor(Date.now() / 1000);

  for (const entry of entries) {
    const header =
      padRight(entry.name, 16) +
      padRight(String(nowSec), 12) +
      padRight('0', 6) +
      padRight('0', 6) +
      padRight('100644', 8) +
      padRight(String(entry.data.length), 10) +
      '`\n';
    parts.push(Buffer.from(header, 'ascii'));
    parts.push(entry.data);
    if (entry.data.length % 2 === 1) {
      parts.push(Buffer.from('\n', 'ascii'));
    }
  }

  return Buffer.concat(parts);
}

export function sanitizeAppId(input?: string): string {
  const raw = (input || 'com.ashika.salahuddin').trim().toLowerCase();
  return /^[a-z][a-z0-9-]*(\.[a-z0-9-]+)+$/.test(raw) ? raw : 'com.ashika.salahuddin';
}

export function sanitizeVersion(input?: string): string {
  const raw = (input || '2.0.0').trim();
  return /^\d+\.\d+\.\d+$/.test(raw) ? raw : '2.0.0';
}

export function buildM3uFromEpisodes(episodes: EpisodeRecord[], extraM3u?: string): string {
  const lines = ['#EXTM3U'];
  for (const ep of episodes) {
    if (!ep.streamUrl || !/^https?:\/\//i.test(ep.streamUrl)) continue;
    const safeTitle = ep.title.replace(/["\r\n]/g, ' ').trim();
    lines.push(`#EXTINF:-1 tvg-name="${safeTitle}" group-title="Salahuddin Ayyubi",${safeTitle}`);
    lines.push(ep.streamUrl.trim());
  }
  const extra = (extraM3u || '').trim();
  if (extra) {
    const cleaned = extra
      .replace(/^\uFEFF/, '')
      .replace(/^#EXTM3U\s*/i, '')
      .trim();
    if (cleaned) {
      lines.push(cleaned);
    }
  }
  return lines.join('\n') + '\n';
}

function getDirSizeBytes(dir: string): number {
  let total = 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) total += getDirSizeBytes(full);
    else total += fs.statSync(full).size;
  }
  return total;
}

export function buildWebosIpk(fixedRepoDir: string, options: IpkBuildOptions = {}): {
  filename: string;
  buffer: Buffer;
  appId: string;
  version: string;
  installedSizeBytes: number;
  files: string[];
} {
  const webosSrc = path.join(fixedRepoDir, 'webos-app');
  const baseAppInfo = JSON.parse(fs.readFileSync(path.join(webosSrc, 'appinfo.json'), 'utf8'));
  const baseEpisodes: EpisodeRecord[] =
    options.episodes && options.episodes.length > 0
      ? options.episodes
      : JSON.parse(fs.readFileSync(path.join(webosSrc, 'episodes.json'), 'utf8'));

  const appId = sanitizeAppId(options.appId || baseAppInfo.id);
  const version = sanitizeVersion(options.version || baseAppInfo.version);
  const title = (options.title || baseAppInfo.title || 'Ashika Player - IPTV & Salahuddin').trim().slice(0, 80);
  const vendor = (options.vendor || baseAppInfo.vendor || 'Ashika').trim().slice(0, 60);

  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'ashika-ipk-'));
  try {
    const dataDir = path.join(tmpRoot, 'data');
    const appDir = path.join(dataDir, 'usr', 'palm', 'applications', appId);
    const pkgDir = path.join(dataDir, 'usr', 'palm', 'packages', appId);
    const controlDir = path.join(tmpRoot, 'control');

    fs.mkdirSync(appDir, { recursive: true });
    fs.mkdirSync(pkgDir, { recursive: true });
    fs.mkdirSync(controlDir, { recursive: true });

    const staticFiles = [
      'index.html',
      'style.css',
      'iptv-core.js',
      'ep-artwork.js',
      'remote-control.js',
      'app.js',
      'episodes-s2-yt-data.js',
      'bdix-channels-data.js',
      'bdix-epg-data.js',
      'version.json',
      'icon.svg',
      'icon.png',
      'largeIcon.png',
      'splashBackground.png',
    ];
    for (const file of staticFiles) {
      const src = path.join(webosSrc, file);
      if (fs.existsSync(src)) {
        fs.copyFileSync(src, path.join(appDir, file));
      }
    }

    const appInfo = {
      ...baseAppInfo,
      id: appId,
      version,
      title,
      vendor,
      icon: 'icon.png',
      largeIcon: 'largeIcon.png',
      splashBackground: 'splashBackground.png',
      iconColor: '#090a0d',
      bgColor: '#090a0d',
      disableBackHistoryAPI: true,
      handlesRelaunch: true,
    };
    fs.writeFileSync(path.join(appDir, 'appinfo.json'), JSON.stringify(appInfo, null, 2) + '\n', 'utf8');

    const episodesJson = JSON.stringify(baseEpisodes, null, 2) + '\n';
    fs.writeFileSync(path.join(appDir, 'episodes.json'), episodesJson, 'utf8');
    fs.writeFileSync(
      path.join(appDir, 'episodes-data.js'),
      `window.ASHIKA_EPISODES = ${episodesJson.trimEnd()};\n`,
      'utf8'
    );

    const m3uContent = buildM3uFromEpisodes(baseEpisodes, options.extraM3u);
    fs.writeFileSync(path.join(appDir, 'playlist.m3u'), m3uContent, 'utf8');

    const packageInfo = {
      id: appId,
      version,
      app: appId,
    };
    fs.writeFileSync(path.join(pkgDir, 'packageinfo.json'), JSON.stringify(packageInfo, null, 2) + '\n', 'utf8');

    const installedSizeBytes = getDirSizeBytes(dataDir);
    const controlText = [
      `Package: ${appId}`,
      `Version: ${version}`,
      'Section: misc',
      'Priority: optional',
      'Architecture: all',
      `Installed-Size: ${installedSizeBytes}`,
      `Maintainer: ${vendor}`,
      `Description: ${title}`,
      'webOS-Package-Format-Version: 2',
      'webOS-Packager-Version: 2.0.0',
      '',
    ].join('\n');
    fs.writeFileSync(path.join(controlDir, 'control'), controlText, 'utf8');

    const controlTarGz = path.join(tmpRoot, 'control.tar.gz');
    const dataTarGz = path.join(tmpRoot, 'data.tar.gz');

    execFileSync('tar', ['--owner=0', '--group=0', '-czf', controlTarGz, '-C', controlDir, '.']);
    execFileSync('tar', ['--owner=0', '--group=0', '-czf', dataTarGz, '-C', dataDir, '.']);

    const ipkBuffer = createArArchive([
      { name: 'debian-binary', data: Buffer.from('2.0\n', 'ascii') },
      { name: 'control.tar.gz', data: fs.readFileSync(controlTarGz) },
      { name: 'data.tar.gz', data: fs.readFileSync(dataTarGz) },
    ]);

    const packagedFiles = fs.readdirSync(appDir).sort();
    return {
      filename: `${appId}_${version}_all.ipk`,
      buffer: ipkBuffer,
      appId,
      version,
      installedSizeBytes,
      files: packagedFiles,
    };
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
}

export async function buildFixedRepoZip(fixedRepoDir: string, options: IpkBuildOptions = {}): Promise<{
  filename: string;
  buffer: Buffer;
}> {
  const zip = new JSZip();
  const baseAppInfo = JSON.parse(
    fs.readFileSync(path.join(fixedRepoDir, 'webos-app', 'appinfo.json'), 'utf8')
  );
  const episodes: EpisodeRecord[] =
    options.episodes && options.episodes.length > 0
      ? options.episodes
      : JSON.parse(fs.readFileSync(path.join(fixedRepoDir, 'webos-app', 'episodes.json'), 'utf8'));

  const appId = sanitizeAppId(options.appId || baseAppInfo.id);
  const version = sanitizeVersion(options.version || baseAppInfo.version);
  const title = (options.title || baseAppInfo.title).trim().slice(0, 80);
  const vendor = (options.vendor || baseAppInfo.vendor).trim().slice(0, 60);

  function addDir(dir: string, prefix: string) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        addDir(full, rel);
      } else {
        zip.file(rel, fs.readFileSync(full));
      }
    }
  }

  addDir(fixedRepoDir, '');

  const updatedAppInfo = {
    ...baseAppInfo,
    id: appId,
    version,
    title,
    vendor,
  };
  const episodesJson = JSON.stringify(episodes, null, 2) + '\n';
  zip.file('webos-app/appinfo.json', JSON.stringify(updatedAppInfo, null, 2) + '\n');
  zip.file('webos-app/episodes.json', episodesJson);
  zip.file('webos-app/episodes-data.js', `window.ASHIKA_EPISODES = ${episodesJson.trimEnd()};\n`);
  zip.file('playlist.m3u', buildM3uFromEpisodes(episodes, options.extraM3u));

  const buffer = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
  return {
    filename: `salahuddin-ayyubi-webos-fixed-v${version}.zip`,
    buffer,
  };
}
