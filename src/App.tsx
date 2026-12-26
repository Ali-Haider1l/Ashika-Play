import { useEffect, useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import type { ActiveTab, StreamHealthEntry, StudioState } from './types';
import { episodesToChannels, parseM3U, stripQuery } from './utils/m3u';
import { TvPreview } from './components/TvPreview';
import { PlaylistEditor } from './components/PlaylistEditor';
import { AuditPanel } from './components/AuditPanel';
import { CodeAndBuild } from './components/CodeAndBuild';

const FAVS_KEY = 'ashika.studio.favorites';
const EXTRA_M3U_KEY = 'ashika.studio.extraM3u';

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

async function downloadBlobFromResponse(res: Response, fallbackName: string) {
  const blob = await res.blob();
  const disposition = res.headers.get('Content-Disposition') || '';
  const match = disposition.match(/filename="([^"]+)"/i);
  const filename = match ? match[1] : fallbackName;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return filename;
}

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('preview');
  const [state, setState] = useState<StudioState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [favorites, setFavorites] = useState<Record<string, boolean>>(() =>
    readJson<Record<string, boolean>>(FAVS_KEY, {})
  );
  const [extraM3u, setExtraM3u] = useState<string>(() => {
    try {
      return localStorage.getItem(EXTRA_M3U_KEY) || '';
    } catch {
      return '';
    }
  });

  const [healthMap, setHealthMap] = useState<Record<number, StreamHealthEntry>>({});
  const [checkingStreams, setCheckingStreams] = useState(false);
  const [refreshingStreams, setRefreshingStreams] = useState(false);
  const [buildingIpk, setBuildingIpk] = useState(false);
  const [buildingZip, setBuildingZip] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  function showNotice(message: string) {
    setNotice(message);
    window.setTimeout(() => {
      setNotice((curr) => (curr === message ? null : curr));
    }, 4500);
  }

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const res = await fetch('/api/state');
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as StudioState;
        if (!cancelled) {
          setState(data);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load repository state.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  const combinedChannels = useMemo(() => {
    if (!state) return [];
    const bdix = state.bdixChannels || [];
    const builtIn = episodesToChannels(state.episodes);
    const custom = parseM3U(extraM3u);
    const seen = new Set<string>();
    const merged = [];
    for (const ch of [...bdix, ...builtIn, ...custom]) {
      const key = stripQuery(ch.url);
      if (!seen.has(key)) {
        merged.push(ch);
        seen.add(key);
      }
    }
    return merged;
  }, [state, extraM3u]);

  function handleToggleFavorite(url: string) {
    const key = stripQuery(url);
    setFavorites((prev) => {
      const next = { ...prev };
      if (next[key]) delete next[key];
      else next[key] = true;
      try {
        localStorage.setItem(FAVS_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }

  function handleChangeExtraM3u(value: string) {
    setExtraM3u(value);
    try {
      localStorage.setItem(EXTRA_M3U_KEY, value);
    } catch {
      // ignore storage errors
    }
  }

  async function handleCheckStreams() {
    setCheckingStreams(true);
    try {
      const res = await fetch('/api/check-streams', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      const nextMap: Record<number, StreamHealthEntry> = {};
      for (const entry of data.results as StreamHealthEntry[]) {
        nextMap[entry.number] = entry;
      }
      setHealthMap(nextMap);
      showNotice(`Stream check complete: ${data.healthyCount}/${data.total} HLS streams responded 200 OK.`);
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Stream check failed.');
    } finally {
      setCheckingStreams(false);
    }
  }

  async function handleRefreshStreams() {
    setRefreshingStreams(true);
    try {
      const res = await fetch('/api/refresh-hls', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setState((prev) =>
        prev
          ? {
              ...prev,
              episodes: data.episodes,
              playlistM3u: data.playlistM3u,
              lastRefreshedAt: data.lastRefreshedAt,
            }
          : prev
      );
      showNotice(`Refreshed ${data.refreshedCount}/${data.total} episode HLS tokens.`);
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Failed to refresh HLS tokens.');
    } finally {
      setRefreshingStreams(false);
    }
  }

  async function handleDownloadIpk(config?: {
    appId: string;
    version: string;
    title: string;
    vendor: string;
  }) {
    setBuildingIpk(true);
    try {
      const res = await fetch('/api/build-ipk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          appId: config?.appId || state?.appInfo.id,
          version: config?.version || state?.appInfo.version,
          title: config?.title || state?.appInfo.title,
          vendor: config?.vendor || state?.appInfo.vendor,
          extraM3u,
        }),
      });
      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody.error || `HTTP ${res.status}`);
      }
      const filename = await downloadBlobFromResponse(res, 'com.ashika.salahuddin_2.0.0_all.ipk');
      showNotice(`Downloaded ${filename}. Install it with webOS Dev Manager or ares-install.`);
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Failed to build IPK.');
    } finally {
      setBuildingIpk(false);
    }
  }

  async function handleDownloadZip(config: {
    appId: string;
    version: string;
    title: string;
    vendor: string;
  }) {
    setBuildingZip(true);
    try {
      const res = await fetch('/api/build-zip', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...config, extraM3u }),
      });
      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody.error || `HTTP ${res.status}`);
      }
      const filename = await downloadBlobFromResponse(res, 'salahuddin-ayyubi-webos-fixed.zip');
      showNotice(`Downloaded ${filename}.`);
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Failed to build ZIP archive.');
    } finally {
      setBuildingZip(false);
    }
  }

  function handleDownloadM3u() {
    if (!state) return;
    const extraClean = extraM3u.replace(/^\uFEFF/, '').replace(/^#EXTM3U\s*/i, '').trim();
    const content = extraClean ? `${state.playlistM3u.trimEnd()}\n${extraClean}\n` : state.playlistM3u;
    const blob = new Blob([content], { type: 'audio/x-mpegurl;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'playlist.m3u';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showNotice('Downloaded playlist.m3u.');
  }

  const navItems: Array<{ id: ActiveTab; label: string }> = [
    { id: 'preview', label: 'TV Preview' },
    { id: 'playlist', label: 'Playlist' },
    { id: 'audit', label: 'Audit Fixes' },
    { id: 'build', label: 'Build & Code' },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#090a0d] text-[#f5f6f8]">
      <header className="sticky top-0 z-30 h-16 px-6 lg:px-8 flex items-center justify-between gap-8 bg-[#0d0f14]/95 backdrop-blur border-b border-white/10">
        <a
          href="#preview"
          onClick={(e) => {
            e.preventDefault();
            setActiveTab('preview');
          }}
          className="text-base font-bold tracking-tight text-[#f5f6f8] whitespace-nowrap shrink-0"
        >
          Ashika Channels Studio
        </a>

        <nav className="hidden md:flex items-center gap-7" aria-label="Primary navigation">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`py-2 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === item.id
                  ? 'border-[#d81f56] text-white'
                  : 'border-transparent text-[#9ba3b2] hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => handleDownloadIpk()}
            disabled={buildingIpk || !state}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-[#d81f56] text-white hover:bg-[#e92d65] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{buildingIpk ? 'Building…' : 'Download IPK'}</span>
          </button>
        </div>
      </header>

      {/* Mobile navigation strip */}
      <nav
        className="flex md:hidden items-center gap-1 px-4 py-2 bg-[#111720] border-b border-[#1f2836] overflow-x-auto"
        aria-label="Mobile navigation"
      >
        {navItems.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setActiveTab(item.id)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === item.id
                ? 'bg-[#202938] text-[#f3efe6]'
                : 'text-[#94a3b8] hover:text-[#f3efe6]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </nav>

      {notice && (
        <div
          role="status"
          className="bg-[#1b221e] border-b border-[#2c3b32] px-6 lg:px-8 py-2 text-xs text-[#dce9dc]"
        >
          {notice}
        </div>
      )}

      <main className="flex-1 w-full max-w-[1440px] mx-auto px-5 lg:px-8 py-6">
        {loading ? (
          <div className="space-y-4">
            <div className="h-[460px] rounded-xl bg-[#141a23] border border-[#252e3b] animate-pulse" />
            <div className="h-14 rounded-xl bg-[#141a23] border border-[#252e3b] animate-pulse" />
          </div>
        ) : error || !state ? (
          <div className="bg-[#141a23] border border-[#252e3b] rounded-xl p-8 max-w-xl mx-auto text-center space-y-3">
            <h1 className="text-lg font-semibold text-[#f3efe6]">Could not load studio data</h1>
            <p className="text-sm text-[#94a3b8]">{error || 'Unexpected error.'}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#d81f56] text-white hover:bg-[#e92d65] cursor-pointer"
            >
              Reload
            </button>
          </div>
        ) : activeTab === 'preview' ? (
          <TvPreview
            episodes={state.episodes}
            s2Episodes={state.s2Episodes || []}
            channels={combinedChannels}
            bdixEpg={state.bdixEpg || {}}
            favorites={favorites}
            onToggleFavorite={handleToggleFavorite}
            healthMap={healthMap}
            checkingStreams={checkingStreams}
            refreshingStreams={refreshingStreams}
            onCheckStreams={handleCheckStreams}
            onRefreshStreams={handleRefreshStreams}
            onDownloadM3u={handleDownloadM3u}
            onOpenPlaylist={() => setActiveTab('playlist')}
            lastRefreshedAt={state.lastRefreshedAt}
          />
        ) : activeTab === 'playlist' ? (
          <PlaylistEditor
            builtInM3u={state.playlistM3u}
            extraM3u={extraM3u}
            onChangeExtraM3u={handleChangeExtraM3u}
            onDownloadM3u={handleDownloadM3u}
            onAutoUpdateComplete={(bdixChannels, bdixEpg, summary) => {
              setState((prev) => (prev ? { ...prev, bdixChannels, bdixEpg } : prev));
              showNotice(summary);
            }}
          />
        ) : activeTab === 'audit' ? (
          <AuditPanel
            repoUrl={state.repoUrl}
            issues={state.auditIssues}
            onOpenCode={() => setActiveTab('build')}
          />
        ) : (
          <CodeAndBuild
            appInfo={state.appInfo}
            files={state.files}
            extraM3u={extraM3u}
            onDownloadIpk={handleDownloadIpk}
            onDownloadZip={handleDownloadZip}
            buildingIpk={buildingIpk}
            buildingZip={buildingZip}
          />
        )}
      </main>

      <footer className="border-t border-white/10 px-6 lg:px-8 py-4 text-xs text-[#8a93a3]">
        <div className="max-w-[1440px] mx-auto flex flex-wrap items-center justify-between gap-4">
          <span>Ashika Channels · v{state?.appInfo.version || '2.0.0'} · LG webOS TV Package Builder</span>
          <a
            href="https://github.com/Ali-Haider1l/salahuddin-ayyubi-playlist"
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-[#e2e8f0] transition-colors"
          >
            Source Repository
          </a>
        </div>
      </footer>
    </div>
  );
}
