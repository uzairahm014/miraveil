import { readFileSync, existsSync, statSync } from "node:fs";
import { execSync } from "node:child_process";

const B = process.env.QA_BASE ?? "https://miraveil.vercel.app";
const ROOT = process.env.MEDIA_NODE_ROOT ?? "C:/MiraVeilMedia/uploads";
const env = readFileSync(new URL("../.env.local", import.meta.url), "utf8");
const pw = /^OWNER_PASSWORD=(.*)$/m.exec(env)?.[1]?.trim().replace(/^"|"$/g, "");
if (!pw) throw new Error("OWNER_PASSWORD missing");

const login = await fetch(`${B}/api/auth/login`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ email: "team@miraveil.local", password: pw }),
});
const cookie = login.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");

const total = 200 * 1024 * 1024;
const chunk = 4 * 1024 * 1024;
const count = total / chunk;
const id = `up_${Date.now()}${Math.floor(Math.random() * 1000)}`;
const bytes = Buffer.alloc(total);
Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(bytes);
for (let i = 8; i < 4096; i++) bytes[i] = i % 251;

const started = Date.now();
let last = null;
for (let index = 0; index < count; index++) {
  const form = new FormData();
  form.append("chunked", "1");
  form.append("uploadId", id);
  form.append("chunkIndex", String(index));
  form.append("chunkCount", String(count));
  form.append("totalBytes", String(total));
  form.append("mime", "image/png");
  form.append("name", "max-upload-test.png");
  form.append("file", new File([bytes.subarray(index * chunk, (index + 1) * chunk)], "max-upload-test.png", { type: "image/png" }));
  last = await fetch(`${B}/api/uploads`, { method: "POST", headers: { cookie }, body: form });
  if (!last.ok) {
    console.log("part", index + 1, last.status, await last.text());
    process.exit(1);
  }
  if ((index + 1) % 10 === 0 || index === count - 1) {
    console.log("part", index + 1, "/", count, "elapsed", ((Date.now() - started) / 1000).toFixed(1), "s");
  }
}
const saved = await last.json();
console.log("saved", saved.storage, saved.id, saved.bytes);

const read = await fetch(`${B}${saved.url}`, { headers: { cookie, range: "bytes=104857600-104857699" } });
console.log("range at 100 MB", read.status, Buffer.from(await read.arrayBuffer()).length);

const found = execSync(`find "${ROOT}" -type f -name "${saved.id}.*"`).toString().trim();
console.log("on SSD", Boolean(found), found ? statSync(found).size : "");
console.log("total seconds", ((Date.now() - started) / 1000).toFixed(1));

const del = await fetch(`${B}/api/admin/upload?id=${saved.id}`, { method: "DELETE", headers: { cookie } });
console.log("delete", del.status);
console.log("ssd after delete", found ? existsSync(found) : "not found");
