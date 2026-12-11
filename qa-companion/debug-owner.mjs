import fs from "fs";
const BASE = "https://miraveil.vercel.app";
const env = Object.fromEntries(fs.readFileSync(".env.local", "utf8").split(/\r?\n/).filter((l) => /^OWNER_PASSWORD=/.test(l)).map((l) => [l.split("=")[0], l.split("=").slice(1).join("=")]));
const login = await fetch(`${BASE}/api/auth/login`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: "team@miraveil.local", password: env.OWNER_PASSWORD }) });
console.log("LOGIN", login.status, login.headers.get("set-cookie"));
const cookie = (login.headers.get("set-cookie") || "").match(/miraveil_session=([^;]+)/)?.[1];
const current = await fetch(`${BASE}/api/ai/companion`, { headers: { cookie: `miraveil_session=${cookie}` } });
console.log("GET", current.status, (await current.text()).slice(0, 500));
