import { assertDisposableOwner } from "./local-database";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { Client } from "pg";

export const placeholderMigrationVersion = "package-a-placeholder-1";
export async function placeholderArtifact() {
  const bytes = await readFile(new URL("../drizzle/package-a-placeholder.sql", import.meta.url));
  return { text: bytes.toString("utf8"), hash: createHash("sha256").update(bytes).digest("hex"), version: placeholderMigrationVersion };
}

// Test-only migrator. Persistent activation is deliberately provided only by the
// separate protected runner, never by a convenience command.
export async function migratePlaceholder(connectionString: string) {
  assertDisposableOwner(connectionString);
  const artifact = await placeholderArtifact();
  const client = new Client({ connectionString }); await client.connect();
  try {
    await client.query("BEGIN"); await client.query("SELECT pg_advisory_xact_lock(3001001)");
    const prior = await client.query("SELECT hash FROM maintenance.catalog_migration WHERE version=$1", [artifact.version]);
    if (prior.rowCount) { if (prior.rows[0].hash !== artifact.hash) throw new Error("Migration checksum mismatch"); }
    else { await client.query(artifact.text); await client.query("INSERT INTO maintenance.catalog_migration(version,hash) VALUES($1,$2)", [artifact.version, artifact.hash]); }
    await client.query("COMMIT");
  } catch (error) { await client.query("ROLLBACK"); throw error; }
  finally { await client.end(); }
}
