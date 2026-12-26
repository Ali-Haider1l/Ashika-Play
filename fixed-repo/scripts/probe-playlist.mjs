import fs from "node:fs/promises";
import vm from "node:vm";

const data = await fs.readFile("webos-app/bdix-channels-data.js", "utf8");
const context = vm.createContext({ window: {} });
vm.runInContext(data, context, { filename: "webos-app/bdix-channels-data.js" });
const channels = context.window.ASHIKA_BDIX_CHANNELS;
if (!Array.isArray(channels) || !channels.length) throw new Error("No bundled channels found.");

const limit = Math.max(0, Number(process.env.ASHIKA_PROBE_LIMIT || 0));
const targets = limit ? channels.slice(0, limit) : channels;
const concurrency = 8;
const timeoutMs = 12000;
const results = new Array(targets.length);
let nextIndex = 0;

async function probe(channel, index) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let response;
  try {
    response = await fetch(channel.url, {
      method: "GET",
      headers: {
        "User-Agent": "Ashika-Channels-Stream-Probe/2.0",
        "Range": "bytes=0-4095",
        "Accept": "*/*"
      },
      redirect: "follow",
      signal: controller.signal
    });
    if (!response.ok) {
      return { index, name: channel.name, url: channel.url, ok: false, status: response.status, reason: "HTTP " + response.status };
    }
    let prefix = "";
    if (response.body && response.body.getReader) {
      const reader = response.body.getReader();
      try {
        const first = await reader.read();
        if (first && first.value) prefix = new TextDecoder("utf-8").decode(first.value.slice(0, 4096));
      } finally {
        try { await reader.cancel(); } catch {}
      }
    }
    const isHls = channel.url.toLowerCase().indexOf(".m3u8") >= 0;
    const cleanPrefix = prefix.charCodeAt(0) === 0xfeff ? prefix.slice(1) : prefix;
    if (isHls && !cleanPrefix.trim().startsWith("#EXTM3U")) { return { index, name: channel.name, url: channel.url, ok: false, status: response.status, reason: "Response is not an HLS manifest" }; }
    }
    return { index, name: channel.name, url: channel.url, ok: true, status: response.status, hls: isHls };
  } catch (error) {
    return { index, name: channel.name, url: channel.url, ok: false, status: 0, reason: error && error.name === "AbortError" ? "Timeout after " + timeoutMs + "ms" : String(error && error.message || error) };
  } finally {
    clearTimeout(timer);
  }
}

async function worker() {
  while (true) {
    const index = nextIndex++;
    if (index >= targets.length) return;
    results[index] = await probe(targets[index], index);
  }
}

await Promise.all(Array.from({ length: Math.min(concurrency, targets.length) }, worker));
const failed = results.filter((result) => !result.ok);
const report = {
  generatedAt: new Date().toISOString(),
  checked: results.length,
  sourceTotal: channels.length,
  concurrency,
  timeoutMs,
  passed: results.length - failed.length,
  failed: failed.length,
  results
};
await fs.writeFile("playlist-probe-report.json", JSON.stringify(report, null, 2) + "\n");
console.log("Playlist probe complete: " + report.passed + "/" + report.checked + " reachable, " + report.failed + " failed.");
if (failed.length) {
  console.log("First failures:");
  for (const item of failed.slice(0, 25)) console.log("- " + item.name + " | " + item.reason + " | " + item.url);
  process.exitCode = 1;
}
