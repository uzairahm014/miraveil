#!/usr/bin/env node
/**
 * Miraveil storage node.
 *
 * Runs on the owner's PC and stores uploads on a local SSD folder. The web app
 * is the only client: every request needs MEDIA_NODE_TOKEN, so the folder is
 * not a public file server. Start it with:
 *
 *   MEDIA_NODE_TOKEN=change-me MEDIA_NODE_ROOT=C:/MiraVeilMedia/uploads \
 *     node scripts/storage-node.mjs
 *
 * To let the hosted site reach it, put the node behind a tunnel and set
 * MEDIA_NODE_URL on Vercel to the tunnel address. Keep the token private.
 */
import http from "node:http";
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";

const ROOT = path.resolve(process.env.MEDIA_NODE_ROOT ?? "C:/MiraVeilMedia/uploads");
const TOKEN = (process.env.MEDIA_NODE_TOKEN ?? "").trim();
const PORT = Number(process.env.MEDIA_NODE_PORT ?? 4510);
const HOST = process.env.MEDIA_NODE_HOST ?? "127.0.0.1";
const MAX_PART = 6 * 1024 * 1024;
const MAX_UPLOAD_PARTS = 10_000;

if (!TOKEN) {
  console.error("MEDIA_NODE_TOKEN is required. Generate one and pass it to the app too.");
  process.exit(1);
}

const TYPES = {
  jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif",
  mp4: "video/mp4", webm: "video/webm", mov: "video/quicktime",
  m4a: "audio/mp4", mp3: "audio/mpeg", wav: "audio/wav", ogg: "audio/ogg",
  vtt: "text/vtt",
  zip: "application/zip", cbz: "application/zip",
};

function safeKey(raw) {
  const key = String(raw ?? "").replace(/^\/+/, "");
  if (!key || key.includes("..") || key.includes("\\") || !/^[A-Za-z0-9/_.-]+$/.test(key)) return null;
  return key;
}

function fileFor(key) {
  const target = path.resolve(ROOT, key);
  if (target !== ROOT && !target.startsWith(`${ROOT}${path.sep}`)) return null;
  return target;
}

function contentType(key) {
  const ext = key.split(".").pop()?.toLowerCase() ?? "";
  return TYPES[ext] ?? "application/octet-stream";
}

function send(res, status, body) {
  const text = JSON.stringify(body);
  res.writeHead(status, { "content-type": "application/json", "content-length": Buffer.byteLength(text) });
  res.end(text);
}

function allowed(req) {
  return (req.headers.authorization ?? "") === `Bearer ${TOKEN}`;
}

async function readBody(req, limit) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > limit) throw new Error("too large");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

await fsp.mkdir(ROOT, { recursive: true });

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", `http://${req.headers.host ?? "localhost"}`);
  if (url.pathname === "/health") return send(res, 200, { ok: true });

  if (!allowed(req)) return send(res, 401, { error: "Unauthorized" });
  const key = safeKey(url.searchParams.get("key"));
  if (!key) return send(res, 400, { error: "Invalid key" });
  const target = fileFor(key);
  if (!target) return send(res, 400, { error: "Invalid key" });

  if (url.pathname === "/files" && req.method === "PUT") {
    try {
      const body = await readBody(req, 200 * 1024 * 1024 + 1024);
      await fsp.mkdir(path.dirname(target), { recursive: true });
      const temp = `${target}.part`;
      await fsp.writeFile(temp, body);
      await fsp.rename(temp, target);
      return send(res, 201, { ok: true, key, bytes: body.length });
    } catch {
      return send(res, 413, { error: "File too large" });
    }
  }

  if (url.pathname === "/files" && req.method === "GET") {
    let stat;
    try {
      stat = await fsp.stat(target);
    } catch {
      return send(res, 404, { error: "Not found" });
    }
    if (!stat.isFile()) return send(res, 404, { error: "Not found" });
    const headers = {
      "content-type": contentType(key),
      "accept-ranges": "bytes",
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
    };
    const range = req.headers.range;
    const match = /^bytes=(\d*)-(\d*)$/i.exec(range ?? "");
    if (match) {
      let start;
      let end;
      if (!match[1]) {
        const suffix = Number(match[2]);
        if (!Number.isFinite(suffix) || suffix <= 0) {
          res.writeHead(416, { ...headers, "content-range": `bytes */${stat.size}` });
          return res.end();
        }
        start = Math.max(0, stat.size - Math.min(suffix, stat.size));
        end = stat.size - 1;
      } else {
        start = Number(match[1]);
        end = match[2] ? Math.min(Number(match[2]), stat.size - 1) : stat.size - 1;
      }
      if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start >= stat.size) {
        res.writeHead(416, { ...headers, "content-range": `bytes */${stat.size}` });
        return res.end();
      }
      res.writeHead(206, {
        ...headers,
        "content-range": `bytes ${start}-${end}/${stat.size}`,
        "content-length": String(end - start + 1),
      });
      return fs.createReadStream(target, { start, end }).pipe(res);
    }
    res.writeHead(200, { ...headers, "content-length": String(stat.size) });
    return fs.createReadStream(target).pipe(res);
  }

  if (url.pathname === "/files" && req.method === "DELETE") {
    await fsp.rm(target, { force: true });
    await fsp.rm(`${target}.part`, { force: true });
    return send(res, 200, { ok: true });
  }

  if (url.pathname === "/parts" && req.method === "POST") {
    const index = Number(url.searchParams.get("index"));
    if (!Number.isInteger(index) || index < 0 || index >= MAX_UPLOAD_PARTS) return send(res, 400, { error: "Invalid part" });
    let body;
    try {
      body = await readBody(req, MAX_PART);
    } catch {
      return send(res, 413, { error: "Part too large" });
    }
    const partDir = path.join(ROOT, ".parts", key);
    await fsp.mkdir(partDir, { recursive: true });
    await fsp.writeFile(path.join(partDir, `${index}.part`), body);
    return send(res, 201, { ok: true, index, bytes: body.length });
  }

  if (url.pathname === "/complete" && req.method === "POST") {
    const count = Number(url.searchParams.get("count"));
    if (!Number.isInteger(count) || count < 1 || count > MAX_UPLOAD_PARTS) return send(res, 400, { error: "Invalid count" });
    const partDir = path.join(ROOT, ".parts", key);
    await fsp.mkdir(path.dirname(target), { recursive: true });
    const temp = `${target}.part`;
    const out = fs.createWriteStream(temp);
    try {
      for (let index = 0; index < count; index++) {
        const part = await fsp.readFile(path.join(partDir, `${index}.part`));
        if (!out.write(part)) await new Promise((resolve) => out.once("drain", resolve));
      }
      await new Promise((resolve, reject) => {
        out.end(() => resolve());
        out.on("error", reject);
      });
      await fsp.rename(temp, target);
    } catch (error) {
      out.destroy();
      await fsp.rm(temp, { force: true });
      return send(res, 500, { error: error instanceof Error ? error.message : "Could not join parts" });
    }
    await fsp.rm(partDir, { recursive: true, force: true });
    const stat = await fsp.stat(target);
    return send(res, 201, { ok: true, key, bytes: stat.size });
  }

  return send(res, 404, { error: "Not found" });
});

server.listen(PORT, HOST, () => {
  console.log(`[storage-node] root ${ROOT}`);
  console.log(`[storage-node] listening on http://${HOST}:${PORT}`);
});
