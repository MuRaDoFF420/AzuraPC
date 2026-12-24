import { defineConfig } from "drizzle-kit";

const migrationUrl = process.env.MIGRATION_DATABASE_URL;
if (!migrationUrl) {
  throw new Error("Ayrı MIGRATION_DATABASE_URL təyin edilməlidir.");
}

export default defineConfig({
  dialect: "postgresql",
  schema: ["./src/db/schema.ts", "./src/db/catalog-schema.ts"],
  out: "./drizzle",
  dbCredentials: { url: migrationUrl },
  strict: true,
});
