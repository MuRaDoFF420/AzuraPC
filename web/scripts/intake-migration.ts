import { assertDisposableOwner } from "./local-database";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { Client } from "pg";

export async function migrateIntake(connectionString: string) {
  assertDisposableOwner(connectionString);
  const sql = await readFile(new URL("../drizzle/phase-3c1-intake.sql", import.meta.url), "utf8");
  const hash = createHash("sha256").update(sql).digest("hex");
  const client = new Client({ connectionString });
  await client.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(3001001)");
    const reviewBefore = (await client.query("SELECT oid,proowner,proacl::text,prosecdef FROM pg_proc WHERE oid='catalog.review_candidate(uuid,text,text,text)'::regprocedure")).rows;
    const prior = await client.query("SELECT hash FROM maintenance.catalog_migration WHERE version='3c1-1'");
    if (prior.rowCount) { if (prior.rows[0].hash !== hash) throw new Error("Migration checksum mismatch"); }
    else {
      await client.query(sql);
      await client.query("INSERT INTO maintenance.catalog_migration(version,hash) VALUES('3c1-1',$1)", [hash]);
    }
    const reviewAfter = (await client.query("SELECT oid,proowner,proacl::text,prosecdef FROM pg_proc WHERE oid='catalog.review_candidate(uuid,text,text,text)'::regprocedure")).rows;
    if (JSON.stringify(reviewBefore) !== JSON.stringify(reviewAfter) || reviewAfter[0]?.prosecdef !== false) throw new Error("Review ownership/ACL/invoker preservation failed");
    await client.query("COMMIT");
  } catch (error) { await client.query("ROLLBACK"); throw error; }
  finally { await client.end(); }
}
