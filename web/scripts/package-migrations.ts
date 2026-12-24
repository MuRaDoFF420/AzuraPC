import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import type { Client } from "pg";

export const packageFiles = { commercial: "package-b-commercial.sql", builds: "package-c-builds.sql", quotes: "package-d-quotes.sql", review:"package-e-review.sql" } as const;
export type Stage = keyof typeof packageFiles;
export async function packageArtifact(stage: Stage) {
  const bytes = await readFile(new URL(`../drizzle/${packageFiles[stage]}`, import.meta.url));
  return { text: bytes.toString("utf8"), hash: createHash("sha256").update(bytes).digest("hex"), version: `package-a-${stage}-1` };
}
// Caller holds a transaction and controls target, baseline, backup evidence and commit.
export async function applyStage(client: Client, stage: Stage, approvedHash: string) {
  const artifact = await packageArtifact(stage);
  if (artifact.hash !== approvedHash) throw new Error("Migration artifact changed");
  await client.query("SELECT pg_advisory_xact_lock(3001001)");
  const ledger = await client.query("SELECT hash FROM maintenance.catalog_migration WHERE version=$1", [artifact.version]);
  if (ledger.rowCount) {
    if (ledger.rows[0].hash !== artifact.hash) throw new Error("Migration ledger mismatch");
    return false;
  }
  await client.query(artifact.text);
  await client.query("INSERT INTO maintenance.catalog_migration(version,hash) VALUES($1,$2)", [artifact.version, artifact.hash]);
  return true;
}
