/**
 * Compares the installed app with /version.json on the site.
 * Kept free of Electron so it can run under `node --test`.
 */

function parseVersion(value) {
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(String(value ?? "").trim());
  if (!match) return null;
  return match.slice(1).map(Number);
}

function compareVersions(left, right) {
  const a = parseVersion(left);
  const b = parseVersion(right);
  if (!a || !b) return 0;
  for (let index = 0; index < 3; index += 1) {
    if (a[index] !== b[index]) return a[index] > b[index] ? 1 : -1;
  }
  return 0;
}

async function checkForUpdate({ currentVersion, baseUrl, fetchImpl = globalThis.fetch }) {
  if (typeof fetchImpl !== "function") return null;
  const url = new URL("/version.json", baseUrl).toString();
  let response;
  try {
    response = await fetchImpl(url, { cache: "no-store", signal: AbortSignal.timeout(8000) });
  } catch {
    return null;
  }
  if (!response.ok) return null;
  let data;
  try {
    data = await response.json();
  } catch {
    return null;
  }
  if (!parseVersion(data?.version)) return null;
  if (compareVersions(data.version, currentVersion) <= 0) return null;
  return {
    version: data.version,
    notes: typeof data.notes === "string" ? data.notes : "",
    url: new URL("/download", baseUrl).toString(),
  };
}

module.exports = { compareVersions, parseVersion, checkForUpdate };
