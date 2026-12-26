import { useState } from 'react';
import { Check, Copy, Download, FolderArchive, Terminal, Tv } from 'lucide-react';
import type { AppInfoMeta, TrackedFileDiff } from '../types';

interface CodeAndBuildProps {
  appInfo: AppInfoMeta;
  files: TrackedFileDiff[];
  extraM3u: string;
  onDownloadIpk: (config: { appId: string; version: string; title: string; vendor: string }) => Promise<void>;
  onDownloadZip: (config: { appId: string; version: string; title: string; vendor: string }) => Promise<void>;
  buildingIpk: boolean;
  buildingZip: boolean;
}

export function CodeAndBuild({
  appInfo,
  files,
  extraM3u,
  onDownloadIpk,
  onDownloadZip,
  buildingIpk,
  buildingZip,
}: CodeAndBuildProps) {
  const [appId, setAppId] = useState(appInfo.id);
  const [version, setVersion] = useState(appInfo.version);
  const [title, setTitle] = useState(appInfo.title);
  const [vendor, setVendor] = useState(appInfo.vendor);

  const [selectedFileKey, setSelectedFileKey] = useState(files[0]?.key || 'app.js');
  const [viewMode, setViewMode] = useState<'fixed' | 'original' | 'split'>('split');

  const [bootDelaySec, setBootDelaySec] = useState(12);
  const [bootMode, setBootMode] = useState<'last-channel' | 'channel' | 'last-episode'>('last-channel');
  const [bootChannel, setBootChannel] = useState(1);
  const [bootFullscreen, setBootFullscreen] = useState(true);
  const [copiedCmd, setCopiedCmd] = useState(false);

  const selectedFile = files.find((f) => f.key === selectedFileKey) || files[0];
  const safeAppId = /^[a-z][a-z0-9-]*(\.[a-z0-9-]+)+$/.test(appId.trim().toLowerCase())
    ? appId.trim().toLowerCase()
    : 'com.ashika.salahuddin';
  const ipkFilename = `${safeAppId}_${version.trim() || '2.0.0'}_all.ipk`;

  const launchPayloadObj: Record<string, string | number | boolean> =
    bootMode === 'channel'
      ? { autostart: 'live', channel: Math.max(1, bootChannel), fullscreen: bootFullscreen }
      : bootMode === 'last-episode'
        ? { autostart: 'last-episode', fullscreen: bootFullscreen }
        : { autostart: 'live', mode: 'last-channel', fullscreen: bootFullscreen };
  const launchPayloadJson = JSON.stringify({ id: safeAppId, params: launchPayloadObj });
  const bootScript = `#!/bin/sh
# Ashika Channels LG webOS TV Boot Auto-Launch Script (rooted LG webOS / Homebrew Channel)
# Place at: /var/lib/webosbrew/init.d/99-ashika-autolaunch.sh (chmod +x)
# Disable Quick Start+ in TV Settings -> General -> Additional Settings so cold boot runs init.d scripts.

(
  sleep ${Math.max(5, Math.min(60, Math.round(bootDelaySec) || 12))}
  i=0
  while [ "$i" -lt 20 ]; do
    ip route 2>/dev/null | grep -q default && break
    i=$((i + 1))
    sleep 1
  done
  sleep 2
  luna-send -n 1 -f luna://com.webos.applicationManager/launch '${launchPayloadJson}'
) &
`;
  const installBootCmd = `scp 99-ashika-autolaunch.sh root@<TV_IP>:/var/lib/webosbrew/init.d/
ssh root@<TV_IP> "chmod +x /var/lib/webosbrew/init.d/99-ashika-autolaunch.sh"`;

  function handleDownloadBootScript() {
    const blob = new Blob([bootScript], { type: 'text/x-shellscript;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = '99-ashika-autolaunch.sh';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function handleCopyInstallCmd() {
    if (!navigator.clipboard) return;
    navigator.clipboard.writeText(installBootCmd).then(() => {
      setCopiedCmd(true);
      setTimeout(() => setCopiedCmd(false), 1800);
    }).catch(() => {});
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_380px] gap-6 items-stretch">
        {/* IPK Package Configurator */}
        <section className="bg-[#141a23] border border-[#252e3b] rounded-xl p-6 flex flex-col justify-between gap-6">
          <div className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-[240px] flex-1">
                <h1 className="text-xl font-semibold tracking-tight text-[#f3efe6]">
                  Build Installable webOS IPK
                </h1>
                <p className="text-sm text-[#94a3b8] mt-1">
                  Packages the v{version || '2.0.0'} <span className="font-mono">webos-app/</span>{' '}
                  files (tuned for 1280x720 LG webOS 5 HD) with always-on{' '}
                  <strong className="text-[#f3efe6]">Ashika Jahan Mira</strong> channel/playlist
                  watermark, Anti-Buffer Guard (gap-skipping, 2s stall recovery, bitrate step-down &amp;
                  live-edge catch-up), Stats HUD (<span className="font-mono">H</span>), Floating
                  Clock &amp; Burn-In Saver (<span className="font-mono">C</span>), Loudness
                  Normalizer &amp; Voice Boost (<span className="font-mono">X</span>), Instant QR
                  Share (<span className="font-mono">Q</span>), Live Channel Snapshots, Storage &amp;
                  Cache Inspector, TV Accent Themes, Live Radar Ticker, bundled BDIX-IPTV (1,472 HLS
                  live channels), smart backup failover, Speed-Dials 1–9, searchable 24h EPG,
                  Commercial-Break Timer, Dual Corner PiP, Alarms &amp; Night Mode, wake recovery &amp;
                  fullscreen Live Boot auto-play, Universal Remote, 4-digit PIN lock, Bangla SRT
                  subtitles, icons, and splash screen.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <img
                  src="/api/icon.png"
                  alt="80x80 webOS icon"
                  width={36}
                  height={36}
                  className="rounded-md border border-[#2c3645]"
                />
                <img
                  src="/api/largeIcon.png"
                  alt="130x130 webOS largeIcon"
                  width={48}
                  height={48}
                  className="rounded-md border border-[#2c3645]"
                />
                <img
                  src="/api/splashBackground.png"
                  alt="1920x1080 webOS splash screen"
                  width={85}
                  height={48}
                  className="rounded-md border border-[#2c3645] object-cover"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[#cbd5e1]">App ID</span>
                <input
                  type="text"
                  value={appId}
                  onChange={(e) => setAppId(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono bg-[#0d1117] border border-[#2a3444] rounded-lg text-[#f3efe6]"
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[#cbd5e1]">Version</span>
                <input
                  type="text"
                  value={version}
                  onChange={(e) => setVersion(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono bg-[#0d1117] border border-[#2a3444] rounded-lg text-[#f3efe6]"
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[#cbd5e1]">TV Launcher Title</span>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-[#0d1117] border border-[#2a3444] rounded-lg text-[#f3efe6]"
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[#cbd5e1]">Vendor</span>
                <input
                  type="text"
                  value={vendor}
                  onChange={(e) => setVendor(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-[#0d1117] border border-[#2a3444] rounded-lg text-[#f3efe6]"
                />
              </label>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-[#1f2836]">
            <p className="text-xs text-[#94a3b8]">
              Output: <span className="font-mono text-[#ff8fb1]">{ipkFilename}</span>
              {extraM3u.trim() ? ' · Includes custom IPTV channels' : ''}
            </p>
            <div className="flex flex-wrap items-center gap-2.5">
              <a
                href="/api/download-bridge"
                download="phone-remote-bridge.mjs"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-white/15 bg-white/5 text-[#ff8fb1] hover:border-[#d81f56] whitespace-nowrap shrink-0"
              >
                <Terminal className="w-3.5 h-3.5" />
                <span>Phone Bridge (.mjs)</span>
              </a>
              <button
                type="button"
                onClick={() => onDownloadZip({ appId, version, title, vendor })}
                disabled={buildingZip}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg border border-white/15 bg-white/5 text-[#e4e7ee] hover:border-[#d81f56] disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
              >
                <FolderArchive className="w-3.5 h-3.5" />
                <span>{buildingZip ? 'Zipping…' : 'Download fixed repo (.zip)'}</span>
              </button>
              <button
                type="button"
                onClick={() => onDownloadIpk({ appId, version, title, vendor })}
                disabled={buildingIpk}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#d81f56] text-white hover:bg-[#e92d65] disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{buildingIpk ? 'Building IPK…' : 'Download IPK'}</span>
              </button>
            </div>
          </div>
        </section>

        {/* LG webOS Install Guide */}
        <section className="bg-[#141a23] border border-[#252e3b] rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Terminal className="w-4 h-4 text-[#d81f56]" />
            <h2 className="text-sm font-semibold text-[#f3efe6]">Install on LG webOS TV</h2>
          </div>
          <ol className="space-y-3 text-xs text-[#a6b2c2] leading-relaxed list-decimal list-inside">
            <li>
              Enable <strong className="text-[#f3efe6]">Developer Mode</strong> on your LG TV and
              turn on Key Server.
            </li>
            <li>
              Open <strong className="text-[#f3efe6]">webOS Dev Manager</strong> on your PC and
              click <strong className="text-[#f3efe6]">Install</strong> with the downloaded{' '}
              <span className="font-mono text-[#ff8fb1]">.ipk</span> file.
            </li>
            <li>
              Or install from terminal using the webOS CLI:
            </li>
          </ol>
          <pre className="p-3 text-[11px] font-mono bg-[#0d1117] border border-[#222b38] rounded-lg text-[#cbd5e1] overflow-x-auto">
{`ares-setup-device
ares-install -d tv ${ipkFilename}
ares-launch -d tv ${appId.trim().toLowerCase() || 'com.ashika.salahuddin'}`}
          </pre>
          <p className="text-xs text-[#7c899c]">
            Includes real POSIX <span className="font-mono">ar</span> packaging with{' '}
            <span className="font-mono">debian-binary</span>,{' '}
            <span className="font-mono">control.tar.gz</span>, and{' '}
            <span className="font-mono">data.tar.gz</span> matching{' '}
            <span className="font-mono">ares-package</span> format v2.
          </p>
        </section>
      </div>

      {/* Auto-Launch at TV Boot (LG Channels Mode) */}
      <section className="bg-[#141a23] border border-[#252e3b] rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-[240px] flex-1">
            <div className="flex items-center gap-2">
              <Tv className="w-4 h-4 text-[#d81f56]" />
              <h2 className="text-base font-semibold text-[#f3efe6]">
                Auto-Launch at TV Boot (LG Channels Mode)
              </h2>
            </div>
            <p className="text-xs text-[#94a3b8] mt-1 leading-relaxed">
              Stock unrooted LG webOS 5 does not allow third-party apps to boot automatically without
              user interaction. For true power-on playback on a <strong className="text-[#f3efe6]">rooted TV</strong>,
              install the script below into Homebrew Channel&apos;s <span className="font-mono">init.d</span>{' '}
              directory and disable <strong className="text-[#f3efe6]">Quick Start+</strong> (note:
              firmware <span className="font-mono">05.40.97</span> may be patched against older root
              exploits). On <strong className="text-[#f3efe6]">unrooted TVs</strong>, hold a number
              key (<span className="font-mono">1–9</span>) on the remote to assign Ashika Player as
              a one-press Quick Access Live TV shortcut.
            </p>
          </div>
          <button
            type="button"
            onClick={handleDownloadBootScript}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#d81f56] text-white hover:bg-[#e92d65] cursor-pointer whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download 99-ashika-autolaunch.sh</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#cbd5e1]">Boot Action</span>
            <select
              value={bootMode}
              onChange={(e) => setBootMode(e.target.value as 'last-channel' | 'channel' | 'last-episode')}
              className="w-full px-3 py-2 text-xs bg-[#0d1117] border border-[#2a3444] rounded-lg text-[#f3efe6]"
            >
              <option value="last-channel">Resume Last Live Channel</option>
              <option value="channel">Tune Specific Channel #</option>
              <option value="last-episode">Resume Last Episode</option>
            </select>
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#cbd5e1]">Channel #</span>
            <input
              type="number"
              min={1}
              max={9999}
              disabled={bootMode !== 'channel'}
              value={bootChannel}
              onChange={(e) => setBootChannel(Math.max(1, parseInt(e.target.value, 10) || 1))}
              className="w-full px-3 py-2 text-xs font-mono bg-[#0d1117] border border-[#2a3444] rounded-lg text-[#f3efe6] disabled:opacity-40"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#cbd5e1]">Boot Delay (seconds)</span>
            <input
              type="number"
              min={5}
              max={60}
              value={bootDelaySec}
              onChange={(e) => setBootDelaySec(Math.max(5, Math.min(60, parseInt(e.target.value, 10) || 12)))}
              className="w-full px-3 py-2 text-xs font-mono bg-[#0d1117] border border-[#2a3444] rounded-lg text-[#f3efe6]"
            />
          </label>
          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-[#cbd5e1]">Fullscreen</span>
            <button
              type="button"
              onClick={() => setBootFullscreen((v) => !v)}
              className={`w-full px-3 py-2 text-xs font-medium rounded-lg border cursor-pointer text-left ${
                bootFullscreen
                  ? 'bg-[#2a121b] border-[#d81f56] text-[#ffd1df]'
                  : 'bg-[#0d1117] border-[#2a3444] text-[#94a3b8]'
              }`}
            >
              {bootFullscreen ? 'Start in Fullscreen: ON' : 'Start in Fullscreen: OFF'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <span className="text-[11px] font-medium text-[#94a3b8]">Generated Script Preview</span>
            <pre className="p-3 text-[11px] font-mono bg-[#0d1117] border border-[#222b38] rounded-lg text-[#cbd5e1] overflow-x-auto whitespace-pre-wrap break-all">
              {bootScript.trim()}
            </pre>
          </div>
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-[#94a3b8]">Install to Rooted TV (SSH/SCP)</span>
              <button
                type="button"
                onClick={handleCopyInstallCmd}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md border border-white/15 bg-white/5 text-[#d6dbe6] hover:border-[#d81f56] cursor-pointer"
              >
                {copiedCmd ? <Check className="w-3 h-3 text-[#4ade80]" /> : <Copy className="w-3 h-3" />}
                <span>{copiedCmd ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
            <pre className="p-3 text-[11px] font-mono bg-[#0d1117] border border-[#222b38] rounded-lg text-[#cbd5e1] overflow-x-auto">
              {installBootCmd}
            </pre>
            <p className="text-[11px] text-[#7c899c]">
              You can also test this inside the TV app at any time via <strong className="text-[#cbd5e1]">Settings → LG Channels / Live Boot → Test Live Start</strong>.
            </p>
          </div>
        </div>
      </section>

      {/* Original vs Fixed Code Viewer */}
      <section className="bg-[#141a23] border border-[#252e3b] rounded-xl overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-3.5 border-b border-[#1f2836]">
          <div className="flex items-center gap-3 min-w-0">
            <label htmlFor="diff-file" className="text-xs font-medium text-[#94a3b8] whitespace-nowrap">
              Inspect file:
            </label>
            <select
              id="diff-file"
              value={selectedFileKey}
              onChange={(e) => setSelectedFileKey(e.target.value)}
              className="px-3 py-1.5 text-xs font-mono bg-[#0d1117] border border-[#2a3444] rounded-lg text-[#f3efe6] max-w-full"
            >
              {files.map((file) => (
                <option key={file.key} value={file.key}>
                  {file.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1 p-1 bg-[#0d1117] rounded-lg border border-[#222b38]">
            {(['split', 'fixed', 'original'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setViewMode(mode)}
                className={`px-3 py-1 text-xs font-medium rounded-md capitalize transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  viewMode === mode
                    ? 'bg-[#202938] text-[#f3efe6]'
                    : 'text-[#8b98aa] hover:text-[#f3efe6]'
                }`}
              >
                {mode}
              </button>
            ))}
          </div>
        </div>

        {selectedFile && (
          <div
            className={`grid ${
              viewMode === 'split' ? 'grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-[#1f2836]' : 'grid-cols-1'
            }`}
          >
            {(viewMode === 'split' || viewMode === 'original') && (
              <div className="min-w-0">
                <div className="px-4 py-2 text-[11px] font-medium text-[#f87171] bg-[#1a1416] border-b border-[#281e21]">
                  Original ({selectedFile.label})
                </div>
                <pre className="p-4 text-xs font-mono leading-relaxed text-[#cbd5e1] overflow-auto max-h-[500px] whitespace-pre-wrap break-all">
                  {selectedFile.original}
                </pre>
              </div>
            )}
            {(viewMode === 'split' || viewMode === 'fixed') && (
              <div className="min-w-0">
                <div className="px-4 py-2 text-[11px] font-medium text-[#4ade80] bg-[#121c17] border-b border-[#1d2e25]">
                  Fixed ({selectedFile.label})
                </div>
                <pre className="p-4 text-xs font-mono leading-relaxed text-[#e2e8f0] overflow-auto max-h-[500px] whitespace-pre">
                  {selectedFile.fixed}
                </pre>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
