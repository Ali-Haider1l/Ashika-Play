import { useMemo, useState } from 'react';
import { Copy, Check, Download, Plus, RotateCcw, Trash2, Link2 } from 'lucide-react';
import type { ChannelItem } from '../types';
import { buildM3U, isIncompatibleStream, parseM3U } from '../utils/m3u';

interface PlaylistEditorProps {
  builtInM3u: string;
  extraM3u: string;
  onChangeExtraM3u: (value: string) => void;
  onDownloadM3u: () => void;
}

export function PlaylistEditor({
  builtInM3u,
  extraM3u,
  onChangeExtraM3u,
  onDownloadM3u,
}: PlaylistEditorProps) {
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
    const url = importUrl.trim();
    if (!/^https?:\/\//i.test(url)) {
      setFeedback('Enter a valid HTTP or HTTPS playlist URL.');
      return;
    }
    setImporting(true);
    setFeedback('Fetching external M3U playlist…');
    try {
      const res = await fetch('/api/fetch-m3u', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      const parsed = parseM3U(data.text || '');
      if (!parsed.length) {
        setFeedback('Fetched file contained no valid HTTP/HTTPS M3U entries.');
      } else {
        onChangeExtraM3u(buildM3U(parsed));
        setFeedback(`Imported ${parsed.length} channels. They will be bundled into your IPK download.`);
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

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Add / Import custom IPTV channels */}
        <section className="bg-[#141a23] border border-[#252e3b] rounded-xl p-5 space-y-5">
          <div>
            <h2 className="text-sm font-semibold text-[#f3efe6]">Import external M3U playlist</h2>
            <p className="text-xs text-[#94a3b8] mt-1">
              Fetches via the server so CORS-blocked playlist hosts still load cleanly.
            </p>
            <div className="flex gap-2 mt-3">
              <input
                type="url"
                value={importUrl}
                onChange={(e) => setImportUrl(e.target.value)}
                placeholder="https://example.com/channels.m3u8"
                aria-label="External M3U playlist URL"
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
