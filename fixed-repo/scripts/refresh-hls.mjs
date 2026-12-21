import fs from "node:fs/promises";

const episodesPath = "webos-app/episodes.json";
const episodesJsPath = "webos-app/episodes-data.js";
const episodes = JSON.parse(await fs.readFile(episodesPath, "utf8"));

if (!Array.isArray(episodes) || episodes.length !== 30) {
  throw new Error("Expected exactly 30 episode records");
}

async function fetchSource(ep) {
  const response = await fetch(ep.providerUrl, {
    headers: {
      "user-agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/131 Safari/537.36",
      accept: "text/html,application/xhtml+xml"
    },
    signal: AbortSignal.timeout(25000)
  });
  if (!response.ok) {
    throw new Error("Episode " + ep.number + " provider returned HTTP " + response.status);
  }
  const html = await response.text();
  const match =
    html.match(/<source\b[^>]*\bsrc=["']([^"']+\.m3u8(?:\?[^"']*)?)["']/i) ||
    html.match(/["'](https:\/\/cdn[^"']+\.m3u8\?[^"']+)["']/i);
  if (!match) {
    throw new Error("No direct HLS source found for episode " + ep.number);
  }
  return match[1].replace(/&amp;/g, "&");
}

const updated = [];
const failed = [];
let refreshedCount = 0;

for (const ep of episodes) {
  let lastError = null;
  let newStream = null;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      newStream = await fetchSource(ep);
      lastError = null;
      break;
    } catch (error) {
      lastError = error;
      if (attempt < 3) {
        await new Promise((resolve) => setTimeout(resolve, 1500 * attempt));
      }
    }
  }
  if (newStream) {
    updated.push({ ...ep, streamUrl: newStream });
    refreshedCount++;
  } else {
    // Keep the previous URL so one temporary timeout never aborts the whole refresh
    updated.push(ep);
    failed.push({ number: ep.number, error: lastError ? lastError.message : "unknown error" });
    console.warn("WARN Episode " + ep.number + ": kept previous URL (" + (lastError ? lastError.message : "failed") + ")");
  }
}

if (refreshedCount === 0) {
  throw new Error("All " + episodes.length + " episode refreshes failed; aborting without overwriting playlist.");
}

const json = JSON.stringify(updated, null, 2) + "\n";
const playlist =
  "#EXTM3U\n" +
  updated
    .map((ep) => '#EXTINF:-1 tvg-name="' + ep.title + '" group-title="Salahuddin Ayyubi",' + ep.title + "\n" + ep.streamUrl)
    .join("\n") +
  "\n";

await fs.writeFile(episodesPath, json);
await fs.writeFile(episodesJsPath, "window.ASHIKA_EPISODES = " + json.trimEnd() + ";\n");
await fs.writeFile("playlist.m3u", playlist);
console.log(
  "Refreshed " + refreshedCount + "/" + updated.length + " HLS URLs (" + failed.length + " kept cached)."
);
