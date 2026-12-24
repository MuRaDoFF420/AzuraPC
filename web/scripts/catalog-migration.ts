import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { Client } from "pg";
import { assertLocalDatabase } from "./local-database";

// Explicit additive migration for an existing Phase 2B DB whose initial auth DDL
// may have been applied outside Drizzle's journal. Never replay auth DDL or bootstrap.
export async function migrateCatalog(connectionString: string) {
  const url = assertLocalDatabase(connectionString);
  if (url.username === "azurapc_runtime") throw new Error("Ayrı migrasiya identifikasiyası tələb olunur.");
  const ddl = await readFile(new URL("../drizzle/0001_catalog_foundation.sql", import.meta.url), "utf8");
  const guards = await readFile(new URL("../drizzle/catalog-guards.sql", import.meta.url), "utf8");
  const hash = createHash("sha256").update(ddl + guards).digest("hex");
  const client = new Client({ connectionString });
  await client.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(3001001)");
    const before = await client.query(`SELECT count(*)::int AS users,
      md5(coalesce(string_agg(to_jsonb(u)::text, '' ORDER BY id),'')) AS fingerprint FROM public."user" u`);
    await client.query("CREATE TABLE IF NOT EXISTS maintenance.catalog_migration (version text PRIMARY KEY, hash text NOT NULL, applied_at timestamptz NOT NULL DEFAULT now())");
    await client.query("REVOKE ALL ON maintenance.catalog_migration FROM PUBLIC, azurapc_runtime");
    const previous = await client.query("SELECT hash FROM maintenance.catalog_migration WHERE version='3a-1'");
    if (previous.rowCount) {
      if (previous.rows[0].hash !== hash) throw new Error("Migrasiya yoxlama cəmi uyğun deyil.");
    } else {
      await client.query(ddl);
      await client.query(guards);
      await client.query("INSERT INTO maintenance.catalog_migration(version,hash) VALUES('3a-1',$1)", [hash]);
    }
    const after = await client.query(`SELECT count(*)::int AS users,
      md5(coalesce(string_agg(to_jsonb(u)::text, '' ORDER BY id),'')) AS fingerprint FROM public."user" u`);
    if (JSON.stringify(before.rows) !== JSON.stringify(after.rows)) throw new Error("Account preservation check failed");
    await client.query("COMMIT");
    console.log(`Catalog migration verified; ${after.rows[0].users} user rows unchanged.`);
  } catch (error) { await client.query("ROLLBACK"); throw error; }
  finally { await client.end(); }
}

if (process.argv.includes("--apply-catalog")) {
  const url = process.env.MIGRATION_DATABASE_URL;
  if (!url) throw new Error("MIGRATION_DATABASE_URL tələb olunur.");
  migrateCatalog(url).then(() => console.log("Phase 3A additive catalog migration applied/verified."))
    .catch(() => { console.error("Catalog migration failed; transaction rolled back. No credentials logged."); process.exitCode = 1; });
}
