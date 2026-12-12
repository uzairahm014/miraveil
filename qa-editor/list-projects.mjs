import fs from "node:fs";
import pg from "pg";

const env = fs.readFileSync(".env.local", "utf8");
const raw = /^DATABASE_URL=(.*)$/m.exec(env)[1].trim().replace(/^["']|["']$/g, "");
const client = new pg.Client({ connectionString: raw });
await client.connect();
const { rows } = await client.query(
  `SELECT p.id, p.name, p.created_at::text AS created
   FROM editor_projects p JOIN users u ON u.id = p.user_id
   WHERE u.email = 'team@miraveil.local'
   ORDER BY p.created_at DESC LIMIT 15`,
);
console.log(rows);
if (process.argv[2] === "delete") {
  const ids = process.argv.slice(3);
  for (const id of ids) {
    const result = await client.query("DELETE FROM editor_projects WHERE id = $1", [id]);
    console.log("deleted", id, result.rowCount);
  }
}
await client.end();
