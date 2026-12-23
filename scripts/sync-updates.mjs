// Copies the update log kept on this computer into the site data bundle.
// Usage: node scripts/sync-updates.mjs [path-to-updates-log.json]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const candidates = [
  process.argv[2],
  path.join(root, "updates-log.json"),
  path.join(root, "..", "updates-log.json"),
  path.join(root, "..", "..", "updates-log.json"),
].filter(Boolean);
const source = candidates.find((candidate) => fs.existsSync(candidate));
const target = path.join(root, "src", "data", "updates.json");

if (!source) {
  console.error("Update log not found.");
  process.exit(1);
}
const data = JSON.parse(fs.readFileSync(source, "utf8"));
if (!data.latest || !Array.isArray(data.entries) || data.entries.length === 0) {
  console.error("Update log needs a latest version and at least one entry.");
  process.exit(1);
}
data.syncedAt = new Date().toISOString();
data.syncedFrom = "this computer";
fs.mkdirSync(path.dirname(target), { recursive: true });
fs.writeFileSync(target, JSON.stringify(data, null, 2) + "\n");
console.log(`Synced ${data.entries.length} update entries (latest ${data.latest}) to ${path.relative(root, target)}`);
