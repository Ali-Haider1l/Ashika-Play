import { useState } from 'react';
import { Download, FolderArchive, Terminal } from 'lucide-react';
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

  const selectedFile = files.find((f) => f.key === selectedFileKey) || files[0];
  const ipkFilename = `${appId.trim().toLowerCase() || 'com.ashika.salahuddin'}_${version.trim() || '1.5.4'}_all.ipk`;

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
                  Packages the v{version || '1.5.4'} <span className="font-mono">webos-app/</span>{' '}
                  files (tuned for 1280x720 LG webOS 5 HD) with Universal Remote, LAN Phone Bridge,
                  update check, series switcher, offline SVG artwork, XMLTV EPG, 4-digit PIN lock,
                  SRT/VTT subtitles, Skip Intro, Night Dimmer, Diagnostics, 30 episodes, icons, and
                  splash screen.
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
              Output: <span className="font-mono text-[#e5c47c]">{ipkFilename}</span>
              {extraM3u.trim() ? ' · Includes custom IPTV channels' : ''}
            </p>
            <div className="flex flex-wrap items-center gap-2.5">
              <a
                href="/api/download-bridge"
                download="phone-remote-bridge.mjs"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-[#2c3645] bg-[#1a222e] text-[#e5c47c] hover:border-[#d5a34a] whitespace-nowrap shrink-0"
              >
                <Terminal className="w-3.5 h-3.5" />
                <span>Phone Bridge (.mjs)</span>
              </a>
              <button
                type="button"
                onClick={() => onDownloadZip({ appId, version, title, vendor })}
                disabled={buildingZip}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg border border-[#2c3645] bg-[#1a222e] text-[#e2e8f0] hover:border-[#d5a34a] disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
              >
                <FolderArchive className="w-3.5 h-3.5" />
                <span>{buildingZip ? 'Zipping…' : 'Download fixed repo (.zip)'}</span>
              </button>
              <button
                type="button"
                onClick={() => onDownloadIpk({ appId, version, title, vendor })}
                disabled={buildingIpk}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#d5a34a] text-[#14100b] hover:bg-[#e3b65d] disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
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
            <Terminal className="w-4 h-4 text-[#d5a34a]" />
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
              <span className="font-mono text-[#e5c47c]">.ipk</span> file.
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
