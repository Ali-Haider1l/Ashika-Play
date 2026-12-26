#!/usr/bin/env node
/**
 * Ashika Player — Zero-dependency LAN Phone Remote Bridge (v1.5.0)
 *
 * Usage:
 *   node scripts/phone-remote-bridge.mjs [port]
 *
 * Open http://<YOUR-PC-LAN-IP>:8787/ on any phone connected to the same Wi-Fi,
 * and enter the same URL inside Ashika Player -> Settings -> LAN Phone Remote Bridge.
 */
import http from "node:http";
import os from "node:os";
import { randomBytes, timingSafeEqual } from "node:crypto";

const PORT = Number(process.argv[2] || process.env.PORT || 8787);
const pairingToken = String(process.env.ASHIKA_BRIDGE_TOKEN || randomBytes(32).toString("hex"));
if (Buffer.byteLength(pairingToken, "utf8") < 32 || Buffer.byteLength(pairingToken, "utf8") > 128) {
  throw new Error("ASHIKA_BRIDGE_TOKEN must contain between 32 and 128 UTF-8 bytes.");
}
const allowedOrigins = new Set(
  String(process.env.ASHIKA_ALLOWED_ORIGINS || "").split(",").map((value) => value.trim()).filter(Boolean)
);
const rooms = new Map();
const syncStates = new Map();

const ALLOWED_ACTIONS = new Set([
  "UP", "DOWN", "LEFT", "RIGHT", "OK", "BACK",
  "PLAY_PAUSE", "REWIND", "FORWARD", "STOP",
  "VOL_UP", "VOL_DOWN", "MUTE", "CH_UP", "CH_DOWN",
  "COLOR_RED", "COLOR_GREEN", "COLOR_YELLOW", "COLOR_BLUE",
  "MINI_GUIDE", "FULLSCREEN", "ASPECT", "SETTINGS",
  "SKIP_INTRO", "DIMMER", "PICTURE", "EPG", "DIGIT",
  "LAST_CHANNEL", "PIP", "AD_BREAK", "DUAL_PIP", "DUAL_SWAP",
  "SEARCH_CHANNEL", "PLAY_URL"
]);

function getLanIps() {
  const result = [];
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const info of nets[name] || []) {
      if (info.family === "IPv4" && !info.internal) {
        result.push(info.address);
      }
    }
  }
  return result;
}

function getRoom(roomId) {
  const key = String(roomId || "default").slice(0, 128);
  if (!rooms.has(key)) rooms.set(key, new Set());
  return rooms.get(key);
}

function setCors(req, res) {
  const origin = req.headers.origin;
  const host = String(req.headers.host || "").toLowerCase();
  const sameHost = origin === "http://" + host || origin === "https://" + host;
  const webOsAppOrigin = origin === "file://" || /^app:\/\/[a-z0-9._-]+$/i.test(origin || "");
  const allowed = !origin || origin === "null" || sameHost || webOsAppOrigin || allowedOrigins.has(origin);
  if (!allowed) return false;
  if (origin) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
  }
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  res.setHeader("Access-Control-Max-Age", "600");
  return true;
}

function tokenMatches(candidate) {
  if (typeof candidate !== "string") return false;
  const supplied = Buffer.from(candidate, "utf8");
  const expected = Buffer.from(pairingToken, "utf8");
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}

function isAuthorized(req, parsed, allowQueryToken) {
  const header = String(req.headers.authorization || "");
  const match = /^Bearer\s+(.+)$/i.exec(header);
  if (match && tokenMatches(match[1])) return true;
  return !!allowQueryToken && tokenMatches(parsed.searchParams.get("token"));
}

function unauthorized(res) {
  res.writeHead(401, { "Content-Type": "application/json", "Cache-Control": "no-store" });
  res.end(JSON.stringify({ ok: false, error: "Pairing required. Enter the bridge pairing code." }));
}

const REMOTE_HTML = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,user-scalable=no">
<title>Ashika Phone Remote</title>
<style>
  *{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
  body{margin:0;padding:16px;background:#0d1117;color:#f3efe6;font-family:system-ui,-apple-system,sans-serif;max-width:400px;margin-inline:auto}
  h1{margin:0 0 6px;font-size:18px;text-align:center;color:#f4d28d}
  .sub{margin:0 0 12px;font-size:12px;text-align:center;color:#94a3b8}
  input{width:100%;padding:10px;border-radius:8px;border:1px solid #2e3b4f;background:#141a23;color:#fff;margin-bottom:12px;text-align:center}
  .g4{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-bottom:10px}
  .g3{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:10px}
  button{min-height:48px;border-radius:10px;border:1px solid #334155;background:#1b2432;color:#f3efe6;font-weight:700;font-size:14px}
  button:active{transform:scale(.96);border-color:#d4a74f}
  .ok{background:#d5a34a;color:#14100b;border-color:#e4bd72}
  .red{background:#7f1d1d;border-color:#dc2626}.green{background:#14532d;border-color:#16a34a}
  .yellow{background:#78350f;border-color:#d97706}.blue{background:#1e3a8a;border-color:#2563eb}
  #log{text-align:center;font-size:12px;color:#e5c47c;min-height:18px;margin-top:8px}
</style>
</head>
<body>
  <h1>Ashika Phone Remote</h1>
  <p class="sub">Same Wi-Fi TV Controller · v1.5.0</p>
  <input id="room" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Pairing code (from bridge terminal)" />
  <div class="g4">
    <button class="red" onclick="send('COLOR_RED')">Fav</button>
    <button class="green" onclick="send('COLOR_GREEN')">Sync</button>
    <button class="yellow" onclick="send('COLOR_YELLOW')">Auto</button>
    <button class="blue" onclick="send('COLOR_BLUE')">Tab</button>
  </div>
  <div class="g3">
    <button onclick="send('BACK')">BACK</button>
    <button onclick="send('UP')">▲</button>
    <button onclick="send('MINI_GUIDE')">GUIDE</button>
    <button onclick="send('LEFT')">◀</button>
    <button class="ok" onclick="send('OK')">OK</button>
    <button onclick="send('RIGHT')">▶</button>
    <button onclick="send('ASPECT')">FIT</button>
    <button onclick="send('DOWN')">▼</button>
    <button onclick="send('EPG')">EPG</button>
  </div>
  <div class="g3">
    <button onclick="send('VOL_DOWN')">VOL−</button>
    <button onclick="send('MUTE')">MUTE</button>
    <button onclick="send('VOL_UP')">VOL+</button>
    <button onclick="send('CH_DOWN')">CH−</button>
    <button onclick="send('SKIP_INTRO')">SKIP</button>
    <button onclick="send('CH_UP')">CH+</button>
    <button onclick="send('DIMMER')">DIM</button>
    <button onclick="send('PICTURE')">PIC</button>
    <button onclick="send('FULLSCREEN')">⛶</button>
  </div>
  <div class="g4">
    <button onclick="send('REWIND')">↶</button>
    <button class="ok" onclick="send('PLAY_PAUSE')">⏯</button>
    <button onclick="send('FORWARD')">↷</button>
    <button onclick="send('STOP')">■</button>
  </div>
  <div class="g4">
    <button onclick="send('AD_BREAK')">AD 2m</button>
    <button onclick="send('DUAL_PIP')">DUAL</button>
    <button onclick="send('LAST_CHANNEL')">LAST</button>
    <button onclick="send('PIP')">PIP</button>
  </div>
  <input id="tvText" placeholder="Search channel or paste YouTube / .m3u8 URL…" />
  <div class="g2" style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:10px">
    <button class="ok" onclick="sendText('SEARCH_CHANNEL')">🔍 Search TV</button>
    <button onclick="sendText('PLAY_URL')">▶ Send Link</button>
    <button onclick="startVoiceSearch()">🎙 Voice Search</button>
  </div>
  <div class="g3">
    <button onclick="send('DIGIT','1')">1</button>
    <button onclick="send('DIGIT','2')">2</button>
    <button onclick="send('DIGIT','3')">3</button>
    <button onclick="send('DIGIT','4')">4</button>
    <button onclick="send('DIGIT','5')">5</button>
    <button onclick="send('DIGIT','6')">6</button>
    <button onclick="send('DIGIT','7')">7</button>
    <button onclick="send('DIGIT','8')">8</button>
    <button onclick="send('DIGIT','9')">9</button>
    <button onclick="send('SETTINGS')">⚙</button>
    <button onclick="send('DIGIT','0')">0</button>
    <button onclick="send('BACK')">ESC</button>
  </div>
  <div class="g2" style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:10px">
    <button onclick="downloadTvBackup()">⬇ TV BACKUP</button>
    <button onclick="document.getElementById('backupFile').click()">⬆ SEND BACKUP TO TV</button>
  </div>
  <input id="backupFile" type="file" accept=".json,application/json" hidden>
  <div id="log">Ready</div>
<script>
  const roomEl = document.getElementById('room');
  const qsRoom = new URLSearchParams(location.search).get('room');
  const qsToken = new URLSearchParams(location.search).get('token');
  if (qsRoom || qsToken) localStorage.setItem('ashika.room', qsRoom || qsToken);
  roomEl.value = qsRoom || qsToken || localStorage.getItem('ashika.room') || '';
  roomEl.addEventListener('change', () => localStorage.setItem('ashika.room', roomEl.value.trim()));
  function authHeaders() {
    const token = roomEl.value.trim();
    return token ? {'Authorization': 'Bearer ' + token} : {};
  }
  async function send(action, digit, text) {
    const room = roomEl.value.trim();
    if (!room) { document.getElementById('log').textContent = 'Enter the pairing code shown by the bridge.'; return; }
    try {
      const payload = {room, action};
      if (digit !== undefined) payload.digit = digit;
      if (text !== undefined) payload.text = text;
      const res = await fetch('/cmd', {
        method: 'POST',
        headers: Object.assign({'Content-Type': 'application/json'}, authHeaders()),
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      document.getElementById('log').textContent = 'Sent ' + action + (digit ? ' ' + digit : text ? ' (' + text.slice(0, 24) + ')' : '') + ' (' + (data.delivered || 0) + ' TV)';
    } catch (e) {
      document.getElementById('log').textContent = 'Bridge unreachable';
    }
  }
  function sendText(action) {
    const txt = (document.getElementById('tvText').value || '').trim();
    if (!txt) { document.getElementById('log').textContent = 'Enter a channel name or stream URL first.'; return; }
    send(action, undefined, txt);
  }
  function startVoiceSearch() {
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Recognition) {
      document.getElementById('log').textContent = 'Voice search is unavailable in this phone browser. Use the search box instead.';
      return;
    }
    const recognition = new Recognition();
    recognition.lang = navigator.language || 'en-US';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    recognition.onstart = function() { document.getElementById('log').textContent = 'Listening…'; };
    recognition.onresult = function(event) {
      const result = event.results && event.results[0] && event.results[0][0];
      const transcript = result && result.transcript ? result.transcript.trim() : '';
      if (!transcript) { document.getElementById('log').textContent = 'No speech detected. Try again or type a search.'; return; }
      document.getElementById('tvText').value = transcript;
      send('SEARCH_CHANNEL', undefined, transcript);
    };
    recognition.onerror = function(event) { document.getElementById('log').textContent = 'Voice search error: ' + (event.error || 'microphone unavailable'); };
    recognition.onend = function() { if (document.getElementById('log').textContent === 'Listening…') document.getElementById('log').textContent = 'No speech detected. Try again.'; };
    try { recognition.start(); } catch (error) { document.getElementById('log').textContent = 'Could not start voice search. Check microphone permission.'; }
  }
  async function downloadTvBackup() {
    const room = roomEl.value.trim();
    if (!room) { document.getElementById('log').textContent = 'Enter the bridge pairing code first.'; return; }
    try {
      const res = await fetch('/state?room=' + encodeURIComponent(room), {headers: authHeaders()});
      const data = await res.json();
      if (!res.ok || !data.payload) throw new Error(data.error || 'No TV backup synced yet');
      const blob = new Blob([JSON.stringify(data.payload, null, 2)], {type:'application/json'});
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = 'ashika-tv-phone-sync.json'; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      document.getElementById('log').textContent = 'TV backup downloaded.';
    } catch (e) { document.getElementById('log').textContent = e.message || 'Could not download TV backup.'; }
  }
  document.getElementById('backupFile').addEventListener('change', async function() {
    const file = this.files && this.files[0];
    if (!file) return;
    try {
      const raw = await file.text();
      const payload = JSON.parse(raw);
      const room = roomEl.value.trim();
      if (!room) throw new Error('Enter the bridge pairing code first.');
      const res = await fetch('/state?room=' + encodeURIComponent(room), {
        method:'POST', headers:Object.assign({'Content-Type':'application/json'}, authHeaders()), body:JSON.stringify(payload)
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Upload failed');
      document.getElementById('log').textContent = 'Backup uploaded. On TV, choose SYNC FROM PHONE.';
    } catch (e) { document.getElementById('log').textContent = e.message || 'Could not upload backup.'; }
    this.value = '';
  });
</script>
</body>
</html>`;

const server = http.createServer((req, res) => {
  const corsAllowed = setCors(req, res);
  if (!corsAllowed) {
    res.writeHead(403, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ ok: false, error: "Origin is not allowed. Add it to ASHIKA_ALLOWED_ORIGINS if needed." }));
    return;
  }
  if (req.method === "OPTIONS") {
    res.writeHead(204);
    res.end();
    return;
  }

  const parsed = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);

  if (req.method === "GET" && parsed.pathname === "/") {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(REMOTE_HTML);
    return;
  }

  if (req.method === "GET" && parsed.pathname === "/health") {
    res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" });
    res.end(JSON.stringify({ ok: true }));
    return;
  }

  if ((parsed.pathname === "/state" && (req.method === "GET" || req.method === "POST")) ||
      (parsed.pathname === "/cmd" && req.method === "POST") ||
      (parsed.pathname === "/events" && req.method === "GET")) {
    const eventStream = parsed.pathname === "/events";
    if (!isAuthorized(req, parsed, eventStream)) {
      unauthorized(res);
      return;
    }
  }

  if (parsed.pathname === "/state" && req.method === "GET") {
    const roomId = String(parsed.searchParams.get("room") || "").slice(0, 128);
    const state = syncStates.get(roomId);
    res.writeHead(state ? 200 : 404, { "Content-Type": "application/json" });
    res.end(JSON.stringify(state ? { ok: true, updatedAt: state.updatedAt, payload: state.payload } : { ok: false, error: "No synced backup for this room yet." }));
    return;
  }

  if (parsed.pathname === "/state" && req.method === "POST") {
    const roomId = String(parsed.searchParams.get("room") || "").slice(0, 128);
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 2 * 1024 * 1024) req.destroy();
    });
    req.on("end", () => {
      try {
        const payload = JSON.parse(body || "{}");
        if (!payload || typeof payload !== "object" || Array.isArray(payload)) throw new Error("Backup must be a JSON object");
        syncStates.set(roomId, { updatedAt: Date.now(), payload });
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ ok: true, updatedAt: Date.now() }));
      } catch (error) {
        res.writeHead(400, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ ok: false, error: error.message || "Invalid backup JSON" }));
      }
    });
    return;
  }

  if (req.method === "GET" && parsed.pathname === "/events") {
    const roomId = String(parsed.searchParams.get("room") || "").slice(0, 128);
    const clients = getRoom(roomId);
    res.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive"
    });
    res.write(": connected\n\n");
    clients.add(res);

    const ping = setInterval(() => {
      try { res.write(": keepalive\n\n"); } catch {}
    }, 25000);

    req.on("close", () => {
      clearInterval(ping);
      clients.delete(res);
      if (clients.size === 0) rooms.delete(roomId);
    });
    return;
  }

  if (req.method === "POST" && parsed.pathname === "/cmd") {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 4096) req.destroy();
    });
    req.on("end", () => {
      try {
        const data = JSON.parse(body || "{}");
        const action = String(data.action || "");
        if (!ALLOWED_ACTIONS.has(action)) {
          res.writeHead(400, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ error: "Unsupported action" }));
          return;
        }
        const payload = { action };
        if (action === "DIGIT") payload.digit = String(data.digit || "0").slice(0, 1);
        if (data.text) payload.text = String(data.text).slice(0, 500);
        const clients = getRoom(data.room || "");
        const msg = `data: ${JSON.stringify(payload)}\n\n`;
        let delivered = 0;
        for (const client of clients) {
          try { client.write(msg); delivered++; } catch {}
        }
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ ok: true, delivered }));
      } catch {
        res.writeHead(400, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "Invalid JSON" }));
      }
    });
    return;
  }

  res.writeHead(404, { "Content-Type": "text/plain" });
  res.end("Not found");
});

server.listen(PORT, "0.0.0.0", () => {
  console.log("Ashika LAN Phone Remote Bridge listening:");
  console.log("Pairing code (keep private): " + pairingToken);
  console.log("Enter this code in the TV Settings and scan its QR code on your phone.");
  console.log(`  Local: http://localhost:${PORT}/`);
  for (const ip of getLanIps()) {
    console.log(`  Wi-Fi: http://${ip}:${PORT}/`);
  }
});
