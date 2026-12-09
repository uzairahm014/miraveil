import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { DatabaseSync } from "node:sqlite";

const dbPath = process.env.AFTERHOUR_DB ?? path.join(process.cwd(), "data", "afterhour.db");

function hasData(file) {
  if (!fs.existsSync(file)) return false;
  try {
    const db = new DatabaseSync(file);
    const row = db.prepare("SELECT COUNT(*) AS c FROM anime").get();
    db.close();
    return Number(row?.c ?? 0) > 0;
  } catch {
    return false;
  }
}

if (hasData(dbPath)) {
  console.log("Build preparation: database already has catalogue data.");
  process.exit(0);
}

console.log("Build preparation: seeding the catalogue.");
execFileSync(process.execPath, ["scripts/seed.mjs"], { stdio: "inherit" });
execFileSync(process.execPath, ["scripts/import-wallpapers.mjs"], { stdio: "inherit" });
execFileSync(process.execPath, ["scripts/import-originals.mjs"], { stdio: "inherit" });
console.log("Build preparation complete.");
