// Creates the tables in your Supabase database.
// Usage:  node --env-file=.env.local scripts/setup-db.mjs
// (Or paste db/schema.sql into Supabase → SQL Editor and press Run.)
import { readFileSync } from "node:fs";
import postgres from "postgres";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set.");
  process.exit(1);
}

const schema = readFileSync(new URL("../db/schema.sql", import.meta.url), "utf8");
const sql = postgres(url, { prepare: false, max: 1, onnotice: () => {} }); // quiet "already exists" notices on re-runs
try {
  await sql.unsafe(schema); // trusted local file, several statements at once
  console.log("✓ Tables are ready.");
} catch (err) {
  console.error("Setup failed:", err.message);
  process.exitCode = 1;
} finally {
  await sql.end();
}
