import { randomBytes } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { Client } from "pg";
import { assertLocalDatabase } from "./local-database";

export async function provisionRuntime(connectionString: string, password: string) {
  const url = assertLocalDatabase(connectionString);
  if (!/^[a-f0-9]{64}$/.test(password)) throw new Error("Generated credential required");
  const client = new Client({ connectionString });
  try {
    await client.connect();
    await client.query("BEGIN");
    const existing = await client.query("SELECT 1 FROM pg_roles WHERE rolname = 'azurapc_runtime'");
    if (existing.rowCount) throw new Error("Runtime role already exists; do not rotate credentials automatically");
    await client.query(`CREATE ROLE azurapc_runtime LOGIN PASSWORD '${password}' NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS`);
    const database = url.pathname.slice(1);
    await client.query(`REVOKE ALL ON DATABASE "${database}" FROM PUBLIC`);
    await client.query(`GRANT CONNECT ON DATABASE "${database}" TO azurapc_runtime`);
    await client.query(await readFile(new URL("./database-security.sql", import.meta.url), "utf8"));
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    await client.end();
  }
  url.username = "azurapc_runtime";
  url.password = password;
  return url.toString();
}

async function main() {
  if (process.argv[2] !== "--apply-local") return;
  const connectionString = process.env.DATABASE_URL;
  const url = assertLocalDatabase(connectionString);
  if (url.pathname !== "/azurapc_dev") throw new Error("Development database required");
  const envFile = new URL("../.env.local", import.meta.url);
  const original = await readFile(envFile, "utf8");
  // Fail before changing permissions if a maintenance file already exists.
  const maintenanceFile = new URL("../.env.maintenance.local", import.meta.url);
  await writeFile(maintenanceFile, `MIGRATION_DATABASE_URL=${connectionString}\n`, { flag: "wx", mode: 0o600 });
  const runtime = await provisionRuntime(connectionString!, randomBytes(32).toString("hex"));
  const next = original.split(/\r?\n/)
    .filter((line) => !/^(MIGRATION_DATABASE_URL|POSTGRES_USER|POSTGRES_PASSWORD)=/.test(line))
    .map((line) => line.startsWith("DATABASE_URL=") ? `DATABASE_URL=${runtime}` : line).join("\n");
  await writeFile(envFile, next, { mode: 0o600 });
  console.log("Yerli runtime səlahiyyətləri ayrıldı; hesablar və mövcud parollar saxlanıldı.");
}

if (process.argv[2] === "--apply-local") {
  main().catch(() => {
    console.error("Yerli təhlükəsizlik qurulması tamamlanmadı; məxfi məlumatlar göstərilmir.");
    process.exitCode = 1;
  });
}
