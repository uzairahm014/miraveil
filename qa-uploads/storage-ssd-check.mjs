import { readFileSync, existsSync, statSync, rmSync } from "node:fs";
import { execSync } from "node:child_process";
import path from "node:path";

const B = process.env.QA_BASE ?? "http://127.0.0.1:4412";
const ROOT = process.env.MEDIA_NODE_ROOT ?? "C:/MiraVeilMedia/uploads";
const env = readFileSync(new URL("../.env.local", import.meta.url), "utf8");
const pw = /^OWNER_PASSWORD=(.*)$/m.exec(env)?.[1]?.trim().replace(/^"|"$/g, "");
if (!pw) throw new Error("OWNER_PASSWORD missing");

const login = await fetch(`${B}/api/auth/login`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ email: "team@miraveil.local", password: pw }),
});
console.log("login", login.status);
const cookie = login.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");

const uploadId = `up_${Date.now()}${Math.floor(Math.random() * 1000)}`;
const totalBytes = 9 * 1024 * 1024 + 123;
const CHUNK = 4 * 1024 * 1024;
const counts = Math.ceil(totalBytes / CHUNK);
const blob = Buffer.alloc(totalBytes);
Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(blob, 0);
for (let i = 8; i < totalBytes; i++) blob[i] = i % 251;

let last = null;
for (let index = 0; index < counts; index++) {
  const body = new FormData();
  body.append("chunked", "1");
  body.append("uploadId", uploadId);
  body.append("chunkIndex", String(index));
  body.append("chunkCount", String(counts));
  body.append("totalBytes", String(totalBytes));
  body.append("mime", "image/png");
  body.append("name", "ssd-storage-test.png");
  const slice = blob.subarray(index * CHUNK, Math.min((index + 1) * CHUNK, totalBytes));
  body.append("file", new File([slice], "ssd-storage-test.png", { type: "image/png" }));
  last = await fetch(`${B}/api/uploads`, { method: "POST", headers: { cookie }, body });
  console.log("part", index + 1, "/", counts, last.status);
  if (!last.ok) {
    console.log(await last.text());
    process.exit(1);
  }
}
const saved = await last.json();
console.log("saved", JSON.stringify(saved));

const read = await fetch(`${B}${saved.url}`, {
  headers: { cookie, range: "bytes=0-99" },
});
const bytes = Buffer.from(await read.arrayBuffer());
console.log("range read", read.status, bytes.length, bytes.subarray(0, 4).toString("hex"));

const admin = await fetch(`${B}/admin`, { headers: { cookie } });
const html = await admin.text();
console.log("admin storage panel", admin.status, html.includes("Upload storage"), html.includes("This PC"));

const found = execSync(
  `find "${ROOT}" -type f -name "${uploadId}.*" -not -path "*/.parts/*"`,
  { encoding: "utf8" },
).trim();
console.log("file on SSD", found || "MISSING");
if (found) console.log("file bytes", statSync(found).size, "expected", totalBytes);

// Clean up the test file so no test data stays on the SSD.
for (const file of found.split("\n").filter(Boolean)) rmSync(file, { force: true });
if (found) console.log("deleted test file");
console.log("cleanup id", uploadId);
