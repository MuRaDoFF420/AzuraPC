import { assertDisposableOwner } from "./local-database";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { Client } from "pg";

export async function migrateReference(connectionString: string) {
  assertDisposableOwner(connectionString);
  const sql = await readFile(new URL("../drizzle/phase-3c2b-reference.sql", import.meta.url), "utf8");
  const hash = createHash("sha256").update(sql).digest("hex");
  const client = new Client({ connectionString });
  await client.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(3001001)");
    const fingerprint = "SELECT oid,proowner,proacl::text,prosecdef,proconfig,provolatile,proargtypes::text,prorettype FROM pg_proc WHERE pronamespace='catalog'::regnamespace ORDER BY oid";
    const before = (await client.query(fingerprint)).rows;
    const otherDefinitions = "SELECT oid,pg_get_functiondef(oid) AS definition FROM pg_proc WHERE pronamespace='catalog'::regnamespace AND oid<>'catalog.valid_specs(catalog.category,jsonb)'::regprocedure ORDER BY oid";
    const definitionsBefore = (await client.query(otherDefinitions)).rows;
    const prior = await client.query("SELECT hash FROM maintenance.catalog_migration WHERE version='3c2b-1'");
    if (prior.rowCount) { if (prior.rows[0].hash !== hash) throw new Error("Migration checksum mismatch"); }
    else {
      await client.query(sql);
      await client.query("INSERT INTO maintenance.catalog_migration(version,hash) VALUES('3c2b-1',$1)", [hash]);
    }
    if (JSON.stringify(before) !== JSON.stringify((await client.query(fingerprint)).rows)) throw new Error("Function security identity changed");
    if (JSON.stringify(definitionsBefore) !== JSON.stringify((await client.query(otherDefinitions)).rows)) throw new Error("Unrelated function definition changed");
    await client.query("COMMIT");
  } catch (error) { await client.query("ROLLBACK"); throw error; }
  finally { await client.end(); }
}
