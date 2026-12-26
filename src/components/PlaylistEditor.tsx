import { useEffect, useMemo, useState } from 'react';
import { Copy, Check, Download, Plus, RotateCcw, Trash2, Link2, RefreshCw, CalendarClock } from 'lucide-react';
import type { AutoUpdateConfig, ChannelItem } from '../types';
import {
  buildM3U,
  channelDedupKey,
  isHlsMediaPlaylist,
  isIncompatibleStream,
  normalizePlaylistUrl,
  parseM3U,
  stripQuery,
} from '../utils/m3u';

interface PlaylistEditorProps {
  builtInM3u: string;
  extraM3u: string;
  onChangeExtraM3u: (value: string) => void;
  onDownloadM3u: () => void;
  onAutoUpdateComplete?: (
    channels: ChannelItem[],
    epg: Record<string, Array<[number, number, string]>>,
    summary: string
  ) => void;
}

export function PlaylistEditor({
  builtInM3u,
  extraM3u,
  onChangeExtraM3u,
  onDownloadM3u,
  onAutoUpdateComplete,
}: PlaylistEditorProps) {
  const [autoCfg, setAutoCfg] = useState<AutoUpdateConfig | null>(null);
  const [channelUrlsText, setChannelUrlsText] = useState('');
  const [epgUrlsText, setEpgUrlsText] = useState('');
  const [savingAuto, setSavingAuto] = useState(false);
  const [runningAuto, setRunningAuto] = useState(false);
  const [autoNotice, setAutoNotice] = useState('');

  useEffect(() => {
    let cancelled = false;
    fetch('/api/auto-update/config')
      .then((r) => (r.ok ? r.json() : null))
      .then((cfg: AutoUpdateConfig | null) => {
        if (!cancelled && cfg) {
          setAutoCfg(cfg);
          setChannelUrlsText((cfg.channelUrls || []).join('\n'));
          setEpgUrlsText((cfg.epgUrls || []).join('\n'));
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  async function saveAutoSettings(overrides?: Partial<Pick<AutoUpdateConfig, 'enabled' | 'intervalHours'>>) {
    const channelUrls = channelUrlsText
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter((s) => /^https?:\/\//i.test(s));
    const epgUrls = epgUrlsText
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter((s) => /^https?:\/\//i.test(s));
    setSavingAuto(true);
    try {
      const res = await fetch('/api/auto-update/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          enabled: overrides?.enabled ?? autoCfg?.enabled ?? true,
          intervalHours: overrides?.intervalHours ?? autoCfg?.intervalHours ?? 12,
          channelUrls,
          epgUrls,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setAutoCfg(data);
      setChannelUrlsText((data.channelUrls || []).join('\n'));
      setEpgUrlsText((data.epgUrls || []).join('\n'));
      setAutoNotice('Saved auto-update links and schedule.');
      return data as AutoUpdateConfig;
    } catch (err) {
      setAutoNotice(err instanceof Error ? err.message : 'Could not save auto-update settings.');
      return null;
    } finally {
      setSavingAuto(false);
    }
  }

  async function runAutoUpdateNow() {
    const saved = await saveAutoSettings();
    if (!saved) return;
    setRunningAuto(true);
    setAutoNotice('Fetching channels & decompressing XMLTV/.xml.gz EPG feeds…');
    try {
      const res = await fetch('/api/auto-update/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ updateChannels: true, updateEpg: true }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setAutoCfg(data.config);
      setAutoNotice(data.config?.lastSummary || 'Auto-update complete.');
      if (onAutoUpdateComplete && Array.isArray(data.bdixChannels) && data.bdixEpg) {
        onAutoUpdateComplete(data.bdixChannels, data.bdixEpg, data.config?.lastSummary || 'Updated');
      }
    } catch (err) {
      setAutoNotice(err instanceof Error ? err.message : 'Auto-update failed.');
    } finally {
      setRunningAuto(false);
    }
  }
  const [importUrl, setImportUrl] = useState('');
  const [importing, setImporting] = useState(false);
  const [feedback, setFeedback] = useState<string>('');
  const [copied, setCopied] = useState(false);

  const [newName, setNewName] = useState('');
  const [newGroup, setNewGroup] = useState('Live TV');
  const [newUrl, setNewUrl] = useState('');

  const builtInChannels = useMemo(() => parseM3U(builtInM3u), [builtInM3u]);
  const extraChannels = useMemo<ChannelItem[]>(() => parseM3U(extraM3u), [extraM3u]);
  const incompatibleCount = useMemo(
    () => extraChannels.filter((ch) => isIncompatibleStream(ch.url)).length,
    [extraChannels]
  );

  const combinedM3u = useMemo(() => {
    const extraClean = extraM3u.replace(/^\uFEFF/, '').replace(/^#EXTM3U\s*/i, '').trim();
    return extraClean ? `${builtInM3u.trimEnd()}\n${extraClean}\n` : builtInM3u;
  }, [builtInM3u, extraM3u]);

  async function handleImportUrl() {
    const normalized = normalizePlaylistUrl(importUrl);
    if (!/^https?:\/\//i.test(normalized)) {
      setFeedback('Enter a valid HTTP or HTTPS playlist URL (or GitHub/Dropbox/Pastebin link).');
      return;
    }
    setImportUrl(normalized);
    setImporting(true);
    setFeedback('Fetching external playlist…');
    try {
      const res = await fetch('/api/fetch-m3u', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: normalized }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      const resolvedUrl: string = data.resolvedUrl || normalized;
      let parsed: ChannelItem[] = [];
      if (data.isHlsStream || isHlsMediaPlaylist(data.text || '')) {
        const cleanTail = stripQuery(resolvedUrl).split('/').filter(Boolean).pop() || 'Live Stream';
        const streamName = cleanTail.replace(/\.m3u8?$/i, '').replace(/[_-]+/g, ' ').trim() || 'Live Stream';
        parsed = [{
          id: '1',
          name: streamName,
          group: 'Live Stream',
          logo: '',
          tvgId: '',
          url: resolvedUrl,
        }];
      } else {
        parsed = parseM3U(data.text || '');
      }
      if (!parsed.length) {
        setFeedback('Fetched file contained no valid HTTP/HTTPS M3U entries or stream links.');
      } else {
        const existingKeys = new Set(extraChannels.map((ch) => channelDedupKey(ch.url)));
        const merged = [...extraChannels];
        let added = 0;
        for (const ch of parsed) {
          const key = channelDedupKey(ch.url);
          if (!existingKeys.has(key)) {
            merged.push(ch);
            existingKeys.add(key);
            added++;
          }
        }
        onChangeExtraM3u(buildM3U(merged));
        const label = data.isYouTube
          ? `YouTube "${data.playlistTitle || 'Playlist'}"`
          : 'playlist';
        setFeedback(
          added > 0
            ? `Added ${added} item${added === 1 ? '' : 's'} from ${label} (${merged.length} custom total). Download IPK in Build & Code to bundle into your TV app.`
            : `All ${parsed.length} items from this ${label} are already in your custom list.`
        );
        setImportUrl('');
      }
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Failed to fetch playlist.');
    } finally {
      setImporting(false);
    }
  }

  function handleAddChannel() {
    const name = newName.trim();
    const url = newUrl.trim();
    if (!name || !/^https?:\/\//i.test(url)) {
      setFeedback('Enter a channel name and a valid HTTP/HTTPS stream URL.');
      return;
    }
    const next = [
      ...extraChannels,
      {
        id: String(extraChannels.length + 1),
        name,
        group: newGroup.trim() || 'Live TV',
        logo: '',
        tvgId: '',
        url,
      },
    ];
    onChangeExtraM3u(buildM3U(next));
    setNewName('');
    setNewUrl('');
    setFeedback(`Added "${name}". Download the IPK in Build & Code to bundle it into the TV app.`);
  }

  function handleRemoveExtra(index: number) {
    const next = extraChannels.filter((_, idx) => idx !== index);
    onChangeExtraM3u(next.length ? buildM3U(next) : '');
  }

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(combinedM3u);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setFeedback('Clipboard access blocked. Use Download playlist.m3u instead.');
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#f3efe6]">
            Playlist &amp; Custom IPTV Channels
          </h1>
          <p className="text-sm text-[#94a3b8] mt-1 max-w-2xl">
            The built-in 30-episode Salahuddin Ayyubi playlist now uses real newlines (fixing the
            literal <span className="font-mono text-[#e5c47c]">\n</span> bug). Add extra channels
            below to bundle them right inside your downloadable <span className="font-mono">.ipk</span>.
          </p>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-[#2c3645] bg-[#1a222e] text-[#e2e8f0] hover:border-[#d5a34a] cursor-pointer whitespace-nowrap shrink-0"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-[#4ade80]" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'Copied M3U' : 'Copy full M3U'}</span>
          </button>
          <button
            type="button"
            onClick={onDownloadM3u}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-[#d5a34a] text-[#14100b] font-semibold hover:bg-[#e3b65d] cursor-pointer whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download playlist.m3u</span>
          </button>
        </div>
      </div>

      {/* Automatic Channels & EPG Updater */}
      <section className="bg-[#141a23] border border-[#252e3b] rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-[240px] flex-1">
            <div className="flex items-center gap-2">
              <CalendarClock className="w-4 h-4 text-[#d81f56]" />
              <h2 className="text-sm font-semibold text-[#f3efe6]">
                Auto-Update Channels &amp; EPG Guide
              </h2>
            </div>
            <p className="text-xs text-[#94a3b8] mt-1">
              Automatically downloads M3U playlists and XMLTV / <span className="font-mono">.xml.gz</span>{' '}
              guides (including <span className="font-mono text-[#ff8fb1]">epg.lat/files/in.xml.gz</span>),
              matches exact channels safely, and refreshes the bundled TV app feeds on a schedule.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <select
              value={autoCfg?.intervalHours ?? 12}
              onChange={(e) => {
                const val = Number(e.target.value) as 0 | 6 | 12 | 24;
                setAutoCfg((prev) => (prev ? { ...prev, intervalHours: val, enabled: val > 0 } : prev));
              }}
              aria-label="Auto-update interval"
              className="px-2.5 py-2 text-xs bg-[#0d1117] border border-[#2a3444] rounded-lg text-[#f3efe6]"
            >
              <option value={0}>Schedule: Off</option>
              <option value={6}>Every 6 hours</option>
              <option value={12}>Every 12 hours</option>
              <option value={24}>Every 24 hours</option>
            </select>
            <button
              type="button"
              onClick={() => saveAutoSettings()}
              disabled={savingAuto || runningAuto}
              className="px-3.5 py-2 text-xs font-medium rounded-lg border border-[#2c3645] bg-[#1a222e] text-[#e2e8f0] hover:border-[#d81f56] disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              {savingAuto ? 'Saving…' : 'Save Links'}
            </button>
            <button
              type="button"
              onClick={runAutoUpdateNow}
              disabled={runningAuto}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#d81f56] text-white hover:bg-[#e92d65] disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${runningAuto ? 'animate-spin' : ''}`} />
              <span>{runningAuto ? 'Updating…' : 'Update Now'}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#cbd5e1]">
              Channel Playlist M3U URL(s) (one per line)
            </span>
            <textarea
              rows={3}
              value={channelUrlsText}
              onChange={(e) => setChannelUrlsText(e.target.value)}
              placeholder="https://raw.githubusercontent.com/saeidrahmanbd/BDIX-IPTV/main/IPTV-Playlist.m3u"
              className="w-full px-3 py-2 text-xs font-mono bg-[#0d1117] border border-[#2a3444] rounded-lg text-[#e2e8f0] resize-y"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#cbd5e1]">
              EPG XMLTV / .xml.gz URL(s) (one per line)
            </span>
            <textarea
              rows={3}
              value={epgUrlsText}
              onChange={(e) => setEpgUrlsText(e.target.value)}
              placeholder="https://epg.lat/files/in.xml.gz"
              className="w-full px-3 py-2 text-xs font-mono bg-[#0d1117] border border-[#2a3444] rounded-lg text-[#e2e8f0] resize-y"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#94a3b8]">
          <span className="text-[#ff8fb1]" role="status">
            {autoNotice || autoCfg?.lastSummary || 'Loading auto-update configuration…'}
          </span>
          {autoCfg?.lastRunAt && (
            <span className="tabular-nums text-[#8b98aa]">
              Last run: {new Date(autoCfg.lastRunAt).toLocaleString()}
            </span>
          )}
        </div>

        {autoCfg && autoCfg.lastSources.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2 pt-2 border-t border-[#1f2836]">
            {autoCfg.lastSources.slice(0, 12).map((src, i) => (
              <div
                key={`${src.url}-${i}`}
                className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md bg-[#0d1117] border border-[#222b38] text-[11px]"
              >
                <span className="truncate font-mono text-[#cbd5e1]" title={src.url}>
                  {src.url.replace(/^https?:\/\//i, '')}
                </span>
                <span
                  className={`shrink-0 tabular-nums font-medium ${
                    src.ok ? 'text-[#4ade80]' : 'text-[#f87171]'
                  }`}
                >
                  {src.ok ? `${src.count} ${src.kind === 'channels' ? 'ch' : 'epg'}` : src.error || 'err'}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Add / Import custom IPTV channels */}
        <section className="bg-[#141a23] border border-[#252e3b] rounded-xl p-5 space-y-5">
          <div>
            <h2 className="text-sm font-semibold text-[#f3efe6]">Import external M3U or YouTube playlist</h2>
            <p className="text-xs text-[#94a3b8] mt-1">
              Paste any M3U, <span className="font-mono">.m3u8</span>, GitHub/Pastebin link, or{' '}
              <span className="text-[#f3efe6]">YouTube playlist / video URL</span> — fetched via the server to avoid CORS blocks.
            </p>
            <div className="flex gap-2 mt-3">
              <input
                type="url"
                value={importUrl}
                onChange={(e) => setImportUrl(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleImportUrl();
                  }
                }}
                placeholder="M3U, .m3u8, GitHub link, or YouTube playlist URL"
                aria-label="External M3U or YouTube playlist URL"
                className="flex-1 min-w-0 px-3 py-2 text-xs bg-[#0d1117] border border-[#2a3444] rounded-lg text-[#f3efe6] placeholder:text-[#6f7c8f]"
              />
              <button
                type="button"
                onClick={handleImportUrl}
                disabled={importing}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-[#2c3645] bg-[#1a222e] text-[#e2e8f0] hover:border-[#d5a34a] disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Link2 className="w-3.5 h-3.5" />
                <span>{importing ? 'Loading…' : 'Load URL'}</span>
              </button>
            </div>
          </div>

          <div className="pt-4 border-t border-[#1f2836]">
            <h2 className="text-sm font-semibold text-[#f3efe6]">Add a single HLS channel</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mt-3">
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Channel name"
                aria-label="Channel name"
                className="px-3 py-2 text-xs bg-[#0d1117] border border-[#2a3444] rounded-lg text-[#f3efe6] placeholder:text-[#6f7c8f]"
              />
              <input
                type="text"
                value={newGroup}
                onChange={(e) => setNewGroup(e.target.value)}
                placeholder="Group (e.g. News, Sports)"
                aria-label="Channel group"
                className="px-3 py-2 text-xs bg-[#0d1117] border border-[#2a3444] rounded-lg text-[#f3efe6] placeholder:text-[#6f7c8f]"
              />
            </div>
            <div className="flex gap-2 mt-2.5">
              <input
                type="url"
                value={newUrl}
                onChange={(e) => setNewUrl(e.target.value)}
                placeholder="https://stream.example.com/live/index.m3u8"
                aria-label="Stream URL"
                className="flex-1 min-w-0 px-3 py-2 text-xs bg-[#0d1117] border border-[#2a3444] rounded-lg text-[#f3efe6] font-mono placeholder:text-[#6f7c8f]"
              />
              <button
                type="button"
                onClick={handleAddChannel}
                className="inline-flex items-center gap-1 px-3.5 py-2 text-xs font-medium rounded-lg border border-[#d5a34a] bg-[#2a2318] text-[#f3d18d] hover:bg-[#352c1e] cursor-pointer whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </div>
          </div>

          <div className="pt-4 border-t border-[#1f2836]">
            <div className="flex items-center justify-between gap-2 mb-2">
              <label htmlFor="extra-m3u" className="text-sm font-semibold text-[#f3efe6]">
                Extra M3U entries ({extraChannels.length})
              </label>
              {extraM3u && (
                <button
                  type="button"
                  onClick={() => {
                    onChangeExtraM3u('');
                    setFeedback('Cleared extra custom channels.');
                  }}
                  className="inline-flex items-center gap-1 text-xs text-[#94a3b8] hover:text-[#f3efe6] cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Clear</span>
                </button>
              )}
            </div>
            <textarea
              id="extra-m3u"
              rows={6}
              value={extraM3u}
              onChange={(e) => onChangeExtraM3u(e.target.value)}
              placeholder={'#EXTM3U\n#EXTINF:-1 group-title="Live TV",My Channel\nhttps://example.com/live/index.m3u8'}
              className="w-full px-3 py-2.5 text-xs font-mono bg-[#0d1117] border border-[#2a3444] rounded-lg text-[#dbe2eb] placeholder:text-[#5d6b7f] resize-y"
            />
            {incompatibleCount > 0 && (
              <p className="text-xs text-[#f59e0b] mt-2">
                Warning: {incompatibleCount} extra stream URL(s) end in .ts or use udp:// which the
                native LG webOS video player cannot play directly.
              </p>
            )}
            {feedback && (
              <p className="text-xs text-[#e5c47c] mt-2" role="status">
                {feedback}
              </p>
            )}
          </div>
        </section>

        {/* Live M3U preview + extra channels table */}
        <section className="bg-[#141a23] border border-[#252e3b] rounded-xl p-5 flex flex-col gap-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold text-[#f3efe6]">Generated playlist.m3u</h2>
              <p className="text-xs text-[#94a3b8] mt-0.5 tabular-nums">
                {builtInChannels.length} built-in · {extraChannels.length} custom ·{' '}
                {combinedM3u.split('\n').length} lines
              </p>
            </div>
          </div>

          <pre className="flex-1 min-h-[240px] max-h-[340px] overflow-auto p-3.5 text-xs font-mono leading-relaxed bg-[#0d1117] border border-[#222b38] rounded-lg text-[#cbd5e1]">
            {combinedM3u}
          </pre>

          {extraChannels.length > 0 && (
            <div className="pt-3 border-t border-[#1f2836]">
              <h3 className="text-xs font-semibold text-[#f3efe6] mb-2">
                Custom channels added to IPK
              </h3>
              <div className="max-h-[160px] overflow-y-auto divide-y divide-[#1f2836]">
                {extraChannels.map((ch, idx) => (
                  <div key={`${ch.url}-${idx}`} className="flex items-center justify-between gap-3 py-2">
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-[#e2e8f0] truncate">{ch.name}</p>
                      <p className="text-[11px] text-[#8b98aa] font-mono truncate">{ch.url}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveExtra(idx)}
                      aria-label={`Remove ${ch.name}`}
                      className="p-1.5 text-[#8b98aa] hover:text-[#f87171] cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
