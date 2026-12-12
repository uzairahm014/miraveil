import { readFileSync, writeFileSync } from "node:fs";

const B = process.env.QA_BASE ?? "http://127.0.0.1:4442";
const mode = process.argv[2] ?? "upload";
const env = readFileSync(new URL("../.env.local", import.meta.url), "utf8");
const pw = /^OWNER_PASSWORD=(.*)$/m.exec(env)?.[1]?.trim().replace(/^"|"$/g, "");
if (!pw) throw new Error("OWNER_PASSWORD missing");

const login = await fetch(`${B}/api/auth/login`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ email: "team@miraveil.local", password: pw }),
});
const cookie = login.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");

if (mode === "upload") {
  const bytes = Buffer.alloc(90 * 1024);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(bytes);
  const form = new FormData();
  form.append("file", new File([bytes], "fallback-test.png", { type: "image/png" }));
  const upload = await fetch(`${B}/api/uploads`, { method: "POST", headers: { cookie }, body: form });
  const saved = await upload.json();
  console.log("upload with node down", upload.status, saved.storage, saved.id);
  writeFileSync("qa-uploads/fallback-result.json", JSON.stringify({ id: saved.id, url: saved.url, cookie }));
} else {
  const saved = JSON.parse(readFileSync("qa-uploads/fallback-result.json", "utf8"));
  const read = await fetch(`${B}${saved.url}`, { headers: { cookie, range: "bytes=0-31" } });
  const body = Buffer.from(await read.arrayBuffer());
  console.log("read after restart", read.status, body.length, body.subarray(0, 4).toString("hex"));
  const del = await fetch(`${B}/api/admin/upload?id=${saved.id}`, { method: "DELETE", headers: { cookie } });
  console.log("cleanup delete", del.status);
}
