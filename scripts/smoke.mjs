const BASE = process.env.BASE ?? "http://127.0.0.1:4310";
let pass = 0;
let fail = 0;
const cookieJar = new Map();

function cookieHeader() {
  return [...cookieJar.entries()].map(([key, value]) => `${key}=${value}`).join("; ");
}

function saveCookies(res) {
  const raw = res.headers.getSetCookie?.() ?? [];
  for (const line of raw) {
    const [pair] = line.split(";");
    const [key, value] = pair.split("=");
    if (key && value) cookieJar.set(key.trim(), value.trim());
  }
}

async function check(name, path, expected = 200, options = {}) {
  try {
    const res = await fetch(`${BASE}${path}`, {
      redirect: "manual",
      ...options,
      headers: { ...(options.headers ?? {}), ...(cookieJar.size ? { cookie: cookieHeader() } : {}) },
    });
    saveCookies(res);
    const text = await res.text();
    const dbError = text.match(
      /column "[^"]+" does not exist|relation "[^"]+" does not exist|syntax error at or near|DATABASE_URL is not set|invalid input syntax for type/, 
    );
    const status = dbError ? "FAIL" : [expected].flat().includes(res.status) ? "PASS" : "FAIL";
    if (status === "PASS") pass++;
    else fail++;
    const detail = dbError
      ? `database error: ${dbError[0]}`
      : options.text
        ? text.slice(0, 90).replace(/\s+/g, " ")
        : "";
    console.log(`${status} ${res.status} ${name}${detail ? ` · ${detail}` : ""}`);
    return { res, text };
  } catch (error) {
    fail++;
    console.log(`FAIL network ${name} · ${error.message}`);
    return null;
  }
}

async function main() {
  console.log(`Smoke test against ${BASE}`);
  // Login-first: a signed-out visitor is sent to /login before the app opens.
  await check("signed-out landing", "/", 307);
  await check("signed-out anime", "/anime", 307);
  await check("signed-out library", "/library", 307);
  await check("signed-out companion", "/ai/companion", 307);
  const handle = `tester_${Date.now().toString(36)}`;
  await check("register", "/api/auth/register", 201, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: `${handle}@example.com`, handle, displayName: "Test Runner", password: "nightfall-9" }),
  });
  await check("session", "/api/auth/me", 200);
  for (const route of [
    "/",
    "/anime",
    "/anime?genre=Action&sort=score",
    "/manga",
    "/wallpapers",
    "/wallpapers/live",
    "/clips",
    "/music",
    "/editor",
    "/games",
    "/games/nightfall",
    "/community",
    "/community?tab=trending",
    "/community?tab=following",
    "/messages",
    "/ai",
    "/ai/companion",
    "/settings",
    "/pricing",
    "/about",
    "/terms",
    "/privacy",
    "/download",
    "/library",
    "/downloads",
    "/studio",
    "/studio/anime",
    "/login",
    "/signup",
    "/does-not-exist",
  ]) {
    const expected =
      route === "/does-not-exist"
        ? 404
        : route === "/login" || route === "/signup"
          ? 307
          : route === "/pricing"
            ? 308
            : 200;
    await check(route, route, expected);
  }

  await check("official profile", "/u/miraveil");

  const animeId = 21;
  await check("anime detail", `/anime/${animeId}`);
  await check("anime watch", `/anime/${animeId}/watch`);

  await check("search api", "/api/search?q=one", 200, { text: true });
  // The footer counter reads /api/members. /api/growth was never a route; the
  // scheduled phase switch lives at /api/growth/tick.
  await check("members api", "/api/members", 200, { text: true });
  await check("growth tick", "/api/growth/tick", 200, { text: true });

  await check("watchlist add", "/api/watchlist", 200, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ animeId, status: "watching", score: 90 }),
  });
  await check("progress save", "/api/progress", 200, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ kind: "episode", ref: `${animeId}:1`, label: "Smoke test", position: 42, duration: 1440 }),
  });
  await check("library", "/library?tab=history");
  await check("account export", "/api/account/export", 200, { text: true });
  await check("theme save", "/api/theme", 200, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ id: "midnight", name: "Midnight", accent: "#8b5cf6", accent2: "#22d3ee", bg: "#05050a" }),
  });
  await check("community feed", "/community?tab=new");

  const zip = await fetch(`${BASE}/api/downloads/zip`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(cookieJar.size ? { cookie: cookieHeader() } : {}) },
    body: JSON.stringify({ ids: ["wallpaper:mv-static-silver-rooftop", "clip:aurora-drift", "music:neon-rain"] }),
  });
  if (zip.ok && zip.headers.get("content-type") === "application/zip") {
    const buffer = await zip.arrayBuffer();
    const magic = new Uint8Array(buffer.slice(0, 2));
    const valid = magic[0] === 0x50 && magic[1] === 0x4b;
    console.log(`${valid ? "PASS" : "FAIL"} ZIP archive · ${buffer.byteLength} bytes · magic ${magic[0]},${magic[1]}`);
    valid ? pass++ : fail++;
  } else {
    fail++;
    console.log(`FAIL ZIP archive · status ${zip.status}`);
  }

  const imagePage = await fetch(`${BASE}/wallpapers?kind=static`, { headers: cookieJar.size ? { cookie: cookieHeader() } : {} });
  const html = await imagePage.text();
  console.log(`${html.includes("Miraveil Originals") || html.includes("Miraveil original") ? "PASS" : "INFO"} static originals visible`);

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
}

main();
