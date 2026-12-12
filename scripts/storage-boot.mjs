#!/usr/bin/env node
/**
 * Keeps the live site's SSD storage alive.
 *
 * Starts the storage node on port 4510 and a Cloudflare quick tunnel, then
 * points the Vercel production environment at the tunnel and redeploys when
 * the address changes. Run it at Windows logon (a Startup shortcut calls it).
 *
 * It is safe to run twice: a healthy node and tunnel are reused.
 */
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, openSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const root = process.cwd();
const dataDir = path.join(root, ".data");
mkdirSync(dataDir, { recursive: true });
const logPath = path.join(dataDir, "storage-boot.log");

function log(message) {
  writeFileSync(logPath, `${new Date().toISOString()} ${message}\n`, { flag: "a" });
}

function envValue(text, name) {
  return new RegExp(`^${name}=(.*)$`, "m").exec(text)?.[1]?.trim().replace(/^"|"$/g, "") ?? "";
}

const envText = readFileSync(path.join(root, ".env.local"), "utf8");
const token = envValue(envText, "MEDIA_NODE_TOKEN");
const nodeRoot = envValue(envText, "MEDIA_NODE_ROOT") || "C:/MiraVeilMedia/uploads";
if (!token) {
  log("MEDIA_NODE_TOKEN is missing from .env.local. Storage node not started.");
  process.exit(1);
}

async function healthy(url, timeout = 3000) {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(timeout) });
    return response.ok;
  } catch {
    return false;
  }
}

async function waitFor(check, attempts = 30, gap = 1000) {
  for (let index = 0; index < attempts; index++) {
    if (await check()) return true;
    await new Promise((resolve) => setTimeout(resolve, gap));
  }
  return false;
}

// 1. Storage node on 127.0.0.1:4510.
if (!(await healthy("http://127.0.0.1:4510/health"))) {
  const out = openSync(path.join(dataDir, "storage-node.log"), "a");
  const child = spawn(process.execPath, ["scripts/storage-node.mjs"], {
    cwd: root,
    detached: true,
    stdio: ["ignore", out, out],
    env: { ...process.env, MEDIA_NODE_TOKEN: token, MEDIA_NODE_ROOT: nodeRoot },
  });
  child.unref();
  const started = await waitFor(() => healthy("http://127.0.0.1:4510/health"), 20);
  log(started ? "storage node started" : "storage node did not start");
  if (!started) process.exit(1);
} else {
  log("storage node already running");
}

// 2. Reuse a live tunnel or start a new quick tunnel.
const tunnelFile = path.join(dataDir, "storage-tunnel.json");
const cloudflared = "C:/Users/uzair/.miraveil-tools/cloudflared.exe";
let tunnelUrl = "";
if (existsSync(tunnelFile)) {
  try {
    const saved = JSON.parse(readFileSync(tunnelFile, "utf8").trim());
    if (saved.url) {
      const alive = await waitFor(() => healthy(`${saved.url}/health`, 5000), 15);
      if (alive) tunnelUrl = saved.url;
    }
  } catch {
    // Start a new tunnel below.
  }
}

if (!tunnelUrl) {
  if (!existsSync(cloudflared)) {
    log(`cloudflared is missing at ${cloudflared}`);
    process.exit(1);
  }
  const logFile = path.join(dataDir, "cloudflared.log");
  // Start from an empty log. Otherwise an old address from a previous boot is
  // the first match and the script waits on a dead tunnel.
  writeFileSync(logFile, "");
  const out = openSync(logFile, "a");
  const child = spawn(cloudflared, ["tunnel", "--url", "http://127.0.0.1:4510", "--no-autoupdate"], {
    detached: true,
    stdio: ["ignore", out, out],
  });
  child.unref();
  const found = await waitFor(() => {
    try {
      const text = readFileSync(logFile, "utf8").slice(-200_000);
      const matches = text.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/g);
      if (!matches?.length) return false;
      tunnelUrl = matches[matches.length - 1];
      return true;
    } catch {
      return false;
    }
  }, 40);
  if (!found || !tunnelUrl) {
    log("cloudflared did not publish a tunnel address");
    process.exit(1);
  }
  writeFileSync(tunnelFile, JSON.stringify({ url: tunnelUrl, startedAt: new Date().toISOString() }));
  if (!(await waitFor(() => healthy(`${tunnelUrl}/health`, 5000), 60))) {
    log(`tunnel ${tunnelUrl} is not reachable yet; the next run will retry`);
    process.exit(1);
  }
  log(`tunnel started ${tunnelUrl}`);
} else {
  log(`tunnel already running ${tunnelUrl}`);
}

// 3. Point Vercel at the tunnel when the address changed.
const stateFile = path.join(dataDir, "storage-env.json");
const tokenHash = createHash("sha256").update(token).digest("hex");
let lastUrl = "";
let lastTokenHash = "";
try {
  const saved = JSON.parse(readFileSync(stateFile, "utf8").trim());
  lastUrl = saved.url ?? "";
  lastTokenHash = saved.tokenHash ?? "";
} catch {
  // First run.
}

if (lastUrl === tunnelUrl && lastTokenHash === tokenHash) {
  log("Vercel already points at this tunnel");
} else {
  const add = (name, value) =>
    spawnSync("npx", ["vercel", "env", "add", name, "production", "--force"], {
      cwd: root,
      shell: true,
      input: value,
      encoding: "utf8",
    });
  const urlResult = add("MEDIA_NODE_URL", tunnelUrl);
  const tokenResult = add("MEDIA_NODE_TOKEN", token);
  log(`vercel env url exit ${urlResult.status}, token exit ${tokenResult.status}`);
  if (urlResult.status !== 0 || tokenResult.status !== 0) {
    log("Vercel environment was not updated");
    process.exit(1);
  }
  const deploy = spawnSync("npx vercel --prod --yes", {
    cwd: root,
    shell: true,
    encoding: "utf8",
  });
  log(`vercel deploy exit ${deploy.status}`);
  if (deploy.status !== 0) process.exit(1);
  writeFileSync(stateFile, JSON.stringify({ url: tunnelUrl, tokenHash, deployedAt: new Date().toISOString() }));
  log(`live site now uses ${tunnelUrl}`);
}
