import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { zipSync } from "fflate";

const ROOT = process.cwd();
const DIST = path.join(ROOT, "dist");
fs.mkdirSync(DIST, { recursive: true });

const SKIP_DIRS = new Set(["node_modules", ".next", ".git", "dist", "downloads", "uploads", "cache", ".vercel", ".data"]);
const SKIP_FILES = new Set(["install.log", "server.log", "SHA256SUMS.txt"]);
const files = {};
const skipped = [];
let bytes = 0;

function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    const rel = path.relative(ROOT, full).replaceAll("\\", "/");
    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name)) continue;
      if (rel.startsWith("public/uploads")) continue;
      walk(full);
      continue;
    }
    if (SKIP_FILES.has(entry.name)) continue;
    if (entry.name.startsWith(".env") && entry.name !== ".env.example") continue;
    if (entry.name.endsWith(".tsbuildinfo")) continue;
    if (rel.startsWith("data/") && /\.db($|-)/.test(entry.name)) continue;
    if (rel.startsWith("data/cache/")) continue;
    if (rel.startsWith(".cloud-attachments/")) continue;
    if (/\.(log|tmp)$/.test(entry.name)) continue;
    const stat = fs.statSync(full);
    if (stat.size > 95 * 1024 * 1024) {
      skipped.push(rel);
      continue;
    }
    files[rel] = new Uint8Array(fs.readFileSync(full));
    bytes += stat.size;
  }
}

walk(ROOT);

const zipName = "miraveil-source.zip";
const zipPath = path.join(DIST, zipName);
const archive = zipSync(files, { level: 6 });
fs.writeFileSync(zipPath, archive);
console.log(`Created ${zipName}: ${Object.keys(files).length} files, ${(archive.byteLength / 1024 / 1024).toFixed(2)} MB`);
if (skipped.length) console.log(`Skipped over 95 MB: ${skipped.join(", ")}`);

const lines = [];
function sha(file, label) {
  const hash = crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
  lines.push(`${hash}  ${label}`);
  return hash;
}

const zipHash = sha(zipPath, zipName);

for (const entry of fs.readdirSync(DIST, { withFileTypes: true })) {
  if (!entry.isFile() || !/\.(exe|dmg|ipa)$/i.test(entry.name)) continue;
  sha(path.join(DIST, entry.name), entry.name);
}

fs.writeFileSync(path.join(DIST, "SHA256SUMS.txt"), `${lines.join("\n")}\n`);

for (const line of lines) {
  const [expected, name] = line.trim().split(/\s+/);
  const file = path.join(DIST, name);
  const actual = crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
  if (actual !== expected) throw new Error(`Checksum mismatch for ${name}`);
  console.log(`verified ${name}`);
}

console.log(`Source bytes: ${(bytes / 1024 / 1024).toFixed(2)} MB`);
console.log(`ZIP SHA-256: ${zipHash}`);
