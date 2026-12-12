import { readFileSync, existsSync } from "node:fs";
import { execSync } from "node:child_process";

const B = process.env.QA_BASE ?? "http://127.0.0.1:4442";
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

const bytes = Buffer.alloc(120 * 1024);
Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(bytes);
const form = new FormData();
form.append("file", new File([bytes], "delete-test.png", { type: "image/png" }));
const upload = await fetch(`${B}/api/uploads`, { method: "POST", headers: { cookie }, body: form });
const saved = await upload.json();
console.log("upload", upload.status, saved.storage, saved.id);

const found = execSync(`find "${ROOT}" -type f -name "${saved.id}.*"`).toString().trim();
console.log("file before delete", Boolean(found), found);

const del = await fetch(`${B}/api/admin/upload?id=${saved.id}`, { method: "DELETE", headers: { cookie } });
console.log("delete", del.status, await del.text());
console.log("file after delete", found ? existsSync(found) : "not found by find");
