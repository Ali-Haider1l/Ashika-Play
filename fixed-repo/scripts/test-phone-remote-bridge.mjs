import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const bridgePath = path.join(here, "phone-remote-bridge.mjs");
const token = "a".repeat(64);
const trustedOrigin = "https://trusted.example";

function reservePort() {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const address = probe.address();
      probe.close(() => resolve(address.port));
    });
  });
}

const port = await reservePort();
const base = "http://127.0.0.1:" + port;
const child = spawn(process.execPath, [bridgePath, String(port)], {
  cwd: here,
  env: Object.assign({}, process.env, {
    ASHIKA_BRIDGE_TOKEN: token,
    ASHIKA_ALLOWED_ORIGINS: trustedOrigin
  }),
  stdio: ["ignore", "pipe", "pipe"]
});
let logs = "";
child.stdout.on("data", (chunk) => { logs += chunk.toString(); });
child.stderr.on("data", (chunk) => { logs += chunk.toString(); });

async function waitForBridge() {
  for (let i = 0; i < 60; i++) {
    if (child.exitCode !== null) throw new Error("Bridge exited early: " + logs);
    try {
      const response = await fetch(base + "/health");
      if (response.ok) return;
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error("Bridge did not become healthy: " + logs);
}

function authHeaders(extra) {
  return Object.assign({ Authorization: "Bearer " + token }, extra || {});
}

try {
  await waitForBridge();

  const page = await fetch(base + "/");
  assert.equal(page.status, 200);
  const pageHtml = await page.text();
  assert.ok(pageHtml.includes("Pairing code (from bridge terminal)"));
  assert.ok(pageHtml.includes("Authorization"));

  const health = await fetch(base + "/health");
  assert.deepEqual(await health.json(), { ok: true });

  const badOrigin = await fetch(base + "/health", { headers: { Origin: "https://evil.example" } });
  assert.equal(badOrigin.status, 403, "unapproved browser origins must be rejected");

  const trustedOriginResponse = await fetch(base + "/health", { headers: { Origin: trustedOrigin } });
  assert.equal(trustedOriginResponse.status, 200);
  assert.equal(trustedOriginResponse.headers.get("access-control-allow-origin"), trustedOrigin);

  const webOsOriginResponse = await fetch(base + "/health", { headers: { Origin: "app://com.ashika.salahuddin" } });
  assert.equal(webOsOriginResponse.status, 200, "packaged webOS app origins must be supported");
  assert.equal(webOsOriginResponse.headers.get("access-control-allow-origin"), "app://com.ashika.salahuddin");

  const unauthCmd = await fetch(base + "/cmd", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ room: "living-room", action: "MUTE" })
  });
  assert.equal(unauthCmd.status, 401, "commands must require pairing authentication");

  const badTokenCmd = await fetch(base + "/cmd", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer wrong" },
    body: JSON.stringify({ room: "living-room", action: "MUTE" })
  });
  assert.equal(badTokenCmd.status, 401, "invalid pairing codes must be rejected");

  const cmd = await fetch(base + "/cmd", {
    method: "POST",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({ room: "living-room", action: "MUTE" })
  });
  assert.equal(cmd.status, 200);
  assert.deepEqual(await cmd.json(), { ok: true, delivered: 0 });

  const invalidAction = await fetch(base + "/cmd", {
    method: "POST",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({ room: "living-room", action: "RUN_SHELL" })
  });
  assert.equal(invalidAction.status, 400);

  const unauthState = await fetch(base + "/state?room=living-room");
  assert.equal(unauthState.status, 401, "backup reads must require pairing authentication");

  const backup = { favorites: ["news"], profile: "home", updatedAt: 123 };
  const save = await fetch(base + "/state?room=living-room", {
    method: "POST",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify(backup)
  });
  assert.equal(save.status, 200);
  assert.equal((await save.json()).ok, true);

  const restore = await fetch(base + "/state?room=living-room", { headers: authHeaders() });
  assert.equal(restore.status, 200);
  assert.deepEqual((await restore.json()).payload, backup);

  const unauthEvents = await fetch(base + "/events?room=living-room");
  assert.equal(unauthEvents.status, 401, "event streams must require a pairing token");

  const events = await fetch(base + "/events?room=living-room&token=" + token);
  assert.equal(events.status, 200);
  assert.equal(events.headers.get("content-type"), "text/event-stream");
  await events.body.cancel();

  console.log("PASS: phone bridge pairing auth, invalid-token rejection, CORS allowlist, command validation, protected backup sync and authenticated SSE.");
} finally {
  child.kill("SIGTERM");
}
