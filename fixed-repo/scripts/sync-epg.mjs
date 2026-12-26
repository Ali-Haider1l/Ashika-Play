#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WEBOS_DIR = path.join(ROOT, 'webos-app');
const CHANNELS_JS = path.join(WEBOS_DIR, 'bdix-channels-data.js');
const EPG_JS = path.join(WEBOS_DIR, 'bdix-epg-data.js');
const CHANNELS_JSON = path.join(ROOT, 'channels-compact.json');
const EPG_JSON = path.join(ROOT, 'epg-compact.json');

const CHANNEL_URLS = [
  'https://raw.githubusercontent.com/saeidrahmanbd/BDIX-IPTV/main/IPTV-Playlist.m3u',
];

const EPG_URLS = [
  'https://raw.githubusercontent.com/saeidrahmanbd/BDIX-IPTV/main/epg/epg.xml',
  'https://www.open-epg.com/files/pakistan.xml.gz',
  'https://epgshare01.online/epgshare01/epg_ripper_ASIANTELEVISION1.xml.gz',
  'https://epg.lat/files/in.xml.gz',
  'https://www.open-epg.com/files/india.xml.gz',
  'https://broadcastatlas.com/guide.xml.gz',
  'https://epg.kanya.io/us/guide.xml.gz',
  'https://epgshare01.online/epgshare01/epg_ripper_IN1.xml.gz',
  'https://epgshare01.online/epgshare01/epg_ripper_IN4.xml.gz',
  'https://epgshare01.online/epgshare01/epg_ripper_UK1.xml.gz',
  'https://epgshare01.online/epgshare01/epg_ripper_US2.xml.gz',
  'https://epgshare01.online/epgshare01/epg_ripper_AU1.xml.gz',
  'https://epgshare01.online/epgshare01/epg_ripper_SG1.xml.gz',
  'https://epgshare01.online/epgshare01/epg_ripper_MY1.xml.gz',
  'https://epgshare01.online/epgshare01/epg_ripper_TR1.xml.gz',
  'https://epgshare01.online/epgshare01/epg_ripper_FR1.xml.gz',
  'https://epgshare01.online/epgshare01/epg_ripper_IT1.xml.gz',
  'https://epgshare01.online/epgshare01/epg_ripper_ES1.xml.gz',
  'https://epgshare01.online/epgshare01/epg_ripper_RO1.xml.gz',
  'https://epgshare01.online/epgshare01/epg_ripper_PL1.xml.gz',
  'https://epgshare01.online/epgshare01/epg_ripper_UA1.xml.gz',
  'https://epgshare01.online/epgshare01/epg_ripper_CO1.xml.gz',
  'https://epgshare01.online/epgshare01/epg_ripper_WHALETVPLUS1.xml.gz',
];

const REJECT_EPG_KEYS = new Set([
  'MuzykaKino.ru@International',
  'custom.hollywoodhd',
  'custom.sport5',
]);

const REJECT_PAIRS = new Set([
  'Travel.us|TravelChannel.us@East',
  'NTV.in|NTV.in',
  'News24.bd|News24.in',
  'NTV.bd|NTV.in',
  'ATNNews.bd|ATN.News.ca',
  'ChannelI.bd|ABP.News.ca',
]);

const EXPLICIT_SRC_TO_TARGET = {
  'ary.qtv.ca': 'aryqtv.pk',
  'atn.bangla.ca': 'atnbangla.bd',
  'mtv.india.ca': 'mtv.in@sd',
};

const SAME_CC_ALIASES = {
  'in:aakashaath': 'in:aakaashaath',
};

const LANG_TOKENS = [
  'hindi', 'tamil', 'telugu', 'malayalam', 'kannada', 'marathi', 'gujarati',
  'punjabi', 'odia', 'bengali', 'bangla', 'urdu', 'arabic', 'spanish', 'french',
  'german', 'italian', 'portuguese', 'russian', 'turkish', 'mandarin', 'chinese',
];

function writeAtomic(filePath, content) {
  const tmp = `${filePath}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, content, 'utf8');
  fs.renameSync(tmp, filePath);
}

function readJsJson(filePath, marker, fallback) {
  try {
    const raw = fs.readFileSync(filePath, 'utf8');
    const idx = raw.indexOf(marker);
    if (idx < 0) return fallback;
    let body = raw.slice(idx + marker.length).trim();
    if (body.endsWith(';')) body = body.slice(0, -1).trim();
    return JSON.parse(body);
  } catch {
    return fallback;
  }
}

function maybeGunzip(buf) {
  if (buf.length >= 2 && buf[0] === 0x1f && buf[1] === 0x8b) {
    return zlib.gunzipSync(buf).toString('utf8');
  }
  return buf.toString('utf8');
}

async function fetchBuffer(url, timeoutMs = 25000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: { 'User-Agent': 'Ashika-Channels-EPG-Sync/2.0' },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return Buffer.from(await res.arrayBuffer());
  } finally {
    clearTimeout(timer);
  }
}

function decodeXml(s) {
  return String(s || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'");
}

function parseXmltvTime(str) {
  const m = /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})(?:\s*([+-])(\d{2})(\d{2}))?/.exec(String(str || '').trim());
  if (!m) return 0;
  let ms = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]);
  if (m[7]) {
    const sign = m[7] === '+' ? 1 : -1;
    ms -= sign * (+m[8] * 60 + +m[9]) * 60000;
  }
  return Math.floor(ms / 1000);
}

function strictNormName(name) {
  return String(name || '')
    .toLowerCase()
    .replace(/\([^)]*\)|\[[^\]]*\]/g, ' ')
    .replace(/\b(hd|fhd|uhd|4k|sd|tv|channel|bd|bangla|live|east|west|asia|usa|uk|canada|ca|pk|in|au|uk|plus|one|two)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, '')
    .trim();
}

function countryFromTvgId(id) {
  const base = String(id || '').split('@')[0].toLowerCase();
  const dot = base.lastIndexOf('.');
  return dot >= 0 ? base.slice(dot + 1) : '';
}

function countryHintFromUrl(url) {
  const low = url.toLowerCase();
  if (/pakistan/i.test(low)) return 'pk';
  if (/\/in\.xml|india|_in\d/i.test(low)) return 'in';
  if (/bdix/i.test(low)) return 'bd';
  return '*';
}

function hasConflictingLang(a, b) {
  const la = String(a || '').toLowerCase();
  const lb = String(b || '').toLowerCase();
  for (const tok of LANG_TOKENS) {
    const inA = new RegExp(`\\b${tok}\\b`, 'i').test(la);
    const inB = new RegExp(`\\b${tok}\\b`, 'i').test(lb);
    if (inA !== inB && (inA || inB)) {
      for (const other of LANG_TOKENS) {
        if (other === tok) continue;
        if (inA && new RegExp(`\\b${other}\\b`, 'i').test(lb)) return true;
        if (inB && new RegExp(`\\b${other}\\b`, 'i').test(la)) return true;
      }
    }
  }
  return false;
}

function parseM3uToChannels(text) {
  const lines = String(text || '').replace(/\r/g, '').split('\n');
  const out = [];
  let cur = null;
  for (const line of lines) {
    const t = line.trim();
    if (!t) continue;
    if (t.startsWith('#EXTINF:')) {
      const comma = t.lastIndexOf(',');
      const meta = comma >= 0 ? t.slice(0, comma) : t;
      const name = comma >= 0 ? t.slice(comma + 1).trim() : 'Channel';
      const logo = (/tvg-logo="([^"]*)"/i.exec(meta) || [])[1] || '';
      const group = (/group-title="([^"]*)"/i.exec(meta) || [])[1] || 'Live';
      const tvgId = (/tvg-id="([^"]*)"/i.exec(meta) || [])[1] || '';
      cur = { name, group, logo, tvgId };
    } else if (!t.startsWith('#') && /^https?:\/\//i.test(t) && cur) {
      if (/\.m3u8(?:$|[?#])/i.test(t) || !/\.(ts|mp4|mkv)(?:$|[?#])/i.test(t)) {
        out.push({ id: String(out.length + 1), ...cur, url: t });
      }
      cur = null;
    }
  }
  return out;
}

async function main() {
  let channels = readJsJson(CHANNELS_JS, 'window.ASHIKA_BDIX_CHANNELS =', []);
  const existingEpg = readJsJson(EPG_JS, 'window.ASHIKA_BDIX_EPG =', {});

  const merged = [];
  const seenUrl = new Set();
  for (const url of CHANNEL_URLS) {
    try {
      const buf = await fetchBuffer(url, 20000);
      const parsed = parseM3uToChannels(maybeGunzip(buf));
      for (const ch of parsed) {
        const key = ch.url.split('#')[0];
        if (seenUrl.has(key)) continue;
        seenUrl.add(key);
        merged.push({ ...ch, id: String(merged.length + 1) });
      }
    } catch (err) {
      console.warn(`Channel source skipped (${url}): ${err.message}`);
    }
  }
  if (merged.length > 0) {
    channels = merged;
    writeAtomic(CHANNELS_JS, `// Auto-updated native HLS channel bundle (Ashika Channels)\nwindow.ASHIKA_BDIX_CHANNELS = ${JSON.stringify(channels)};\n`);
  }
  if (channels.length > 0) {
    writeAtomic(CHANNELS_JSON, JSON.stringify({ updatedAt: new Date().toISOString(), channels }));
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const minStopSec = nowSec - 1800;
  const maxStartSec = nowSec + 86400;
  const nextEpg = {};
  for (const [k, arr] of Object.entries(existingEpg)) {
    if (!Array.isArray(arr)) continue;
    const fresh = arr.filter((p) => Array.isArray(p) && p.length === 3 && p[1] > minStopSec);
    if (fresh.some((p) => p[1] > nowSec)) nextEpg[k] = fresh;
  }

  const byExact = new Map();
  const byBase = new Map();
  const byCcNorm = new Map();
  const byGlobalNorm = new Map();
  const seenTvg = new Set();
  for (const ch of channels) {
    if (!ch.tvgId || seenTvg.has(ch.tvgId)) continue;
    seenTvg.add(ch.tvgId);
    const info = {
      tvgId: ch.tvgId,
      name: ch.name || '',
      group: ch.group || '',
      cc: countryFromTvgId(ch.tvgId),
      base: ch.tvgId.split('@')[0].toLowerCase(),
      norm: strictNormName(ch.name || ''),
    };
    byExact.set(info.tvgId.toLowerCase(), info);
    if (!byBase.has(info.base)) byBase.set(info.base, []);
    byBase.get(info.base).push(info);
    if (info.norm.length >= 3) {
      if (info.cc) {
        const k = `${info.cc}:${info.norm}`;
        if (!byCcNorm.has(k)) byCcNorm.set(k, []);
        byCcNorm.get(k).push(info);
      }
      if (!byGlobalNorm.has(info.norm)) byGlobalNorm.set(info.norm, []);
      byGlobalNorm.get(info.norm).push(info);
    }
  }

  const refreshed = new Set();
  for (const url of EPG_URLS) {
    try {
      const xml = maybeGunzip(await fetchBuffer(url, 30000));
      const ccHint = countryHintFromUrl(url);
      const srcToTargets = new Map();
      const addTarget = (srcId, t, srcName) => {
        if (REJECT_EPG_KEYS.has(t.tvgId) || REJECT_PAIRS.has(`${t.tvgId}|${srcId}`)) return;
        if (refreshed.has(t.tvgId) || hasConflictingLang(t.name, srcName)) return;
        const list = srcToTargets.get(srcId) || [];
        if (!list.some((x) => x.tvgId === t.tvgId)) {
          list.push(t);
          srcToTargets.set(srcId, list);
        }
      };

      const chRe = /<channel\s+[^>]*id="([^"]+)"[^>]*>([\s\S]*?)<\/channel>/g;
      let cm;
      while ((cm = chRe.exec(xml)) !== null) {
        const srcId = cm[1];
        const dnM = /<display-name[^>]*>([^<]+)<\/display-name>/.exec(cm[2]);
        const srcName = (dnM ? decodeXml(dnM[1]).trim() : srcId).replace(/_/g, ' ');
        const lowId = srcId.toLowerCase();
        const baseId = lowId.split('@')[0];
        const srcCc = countryFromTvgId(srcId) || (ccHint !== '*' ? ccHint : '');
        const normName = strictNormName(srcName);

        if (EXPLICIT_SRC_TO_TARGET[lowId] && byExact.has(EXPLICIT_SRC_TO_TARGET[lowId])) {
          addTarget(srcId, byExact.get(EXPLICIT_SRC_TO_TARGET[lowId]), srcName);
          continue;
        }
        if (byExact.has(lowId)) {
          addTarget(srcId, byExact.get(lowId), srcName);
          continue;
        }
        if (baseId.includes('.') && byBase.has(baseId)) {
          for (const t of byBase.get(baseId)) addTarget(srcId, t, srcName);
          continue;
        }
        if (srcCc && normName.length >= 4) {
          let k = `${srcCc}:${normName}`;
          if (!byCcNorm.has(k) && SAME_CC_ALIASES[k]) k = SAME_CC_ALIASES[k];
          if (byCcNorm.has(k)) {
            for (const t of byCcNorm.get(k)) addTarget(srcId, t, srcName);
            continue;
          }
        }
        if (normName.length >= 6 && byGlobalNorm.has(normName) && !/^(channel|news|movie|music|drama|cinema|sports|cartoon|classic|action|gold|prime|plus|star|sony|zee|colors|sun)\d*$/i.test(normName)) {
          for (const t of byGlobalNorm.get(normName)) {
            if (t.cc === 'bd' || t.cc === 'pk') continue;
            if (t.cc && srcCc && t.cc !== srcCc && t.cc !== 'intl' && !/^(international|sports|documentaries|kids)$/i.test(t.group)) continue;
            addTarget(srcId, t, srcName);
          }
        }
      }

      if (srcToTargets.size > 0) {
        const progsBySrc = new Map();
        const progRe = /<programme\s+([^>]+)>([\s\S]*?)<\/programme>/g;
        let pm;
        while ((pm = progRe.exec(xml)) !== null) {
          const attrs = pm[1];
          const chM = /channel="([^"]+)"/.exec(attrs);
          if (!chM || !srcToTargets.has(chM[1])) continue;
          const stM = /start="([^"]+)"/.exec(attrs);
          const spM = /stop="([^"]+)"/.exec(attrs);
          if (!stM || !spM) continue;
          const startSec = parseXmltvTime(stM[1]);
          const stopSec = parseXmltvTime(spM[1]);
          if (!startSec || !stopSec || stopSec <= minStopSec || startSec >= maxStartSec || stopSec <= startSec) continue;
          const tM = /<title[^>]*>([^<]+)<\/title>/.exec(pm[2]);
          const title = tM ? decodeXml(tM[1]).trim().slice(0, 90) : '';
          if (!title) continue;
          const arr = progsBySrc.get(chM[1]) || [];
          arr.push([startSec, stopSec, title]);
          progsBySrc.set(chM[1], arr);
        }
        for (const [srcId, targets] of srcToTargets.entries()) {
          const progs = progsBySrc.get(srcId);
          if (!progs || !progs.length) continue;
          progs.sort((a, b) => a[0] - b[0]);
          const dedup = [];
          for (const pr of progs) {
            if (!dedup.length || dedup[dedup.length - 1][0] !== pr[0] || dedup[dedup.length - 1][2] !== pr[2]) dedup.push(pr);
            if (dedup.length >= 36) break;
          }
          if (!dedup.some((pr) => pr[1] > nowSec)) continue;
          for (const t of targets) {
            if (!refreshed.has(t.tvgId)) {
              nextEpg[t.tvgId] = dedup;
              refreshed.add(t.tvgId);
            }
          }
        }
      }
    } catch (err) {
      console.warn(`EPG source skipped (${url}): ${err.message}`);
    }
  }

  if (Object.keys(nextEpg).length > 0) {
    const sorted = {};
    for (const k of Object.keys(nextEpg).sort()) sorted[k] = nextEpg[k];
    writeAtomic(EPG_JS, `// Compact 24h EPG bundle for Ashika Channels (auto-updated from configured XMLTV/.xml.gz feeds)\n// Format: { tvgId: [[startSec, stopSec, title], ...] }\nwindow.ASHIKA_BDIX_EPG = ${JSON.stringify(sorted)};\n`);
    writeAtomic(EPG_JSON, JSON.stringify({ updatedAt: new Date().toISOString(), epg: sorted }));
    console.log(`Serverless EPG sync complete: ${channels.length} channels, ${Object.keys(sorted).length} EPG guides.`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
