import { db } from "@/db/connection";
import { sql } from "drizzle-orm";
import { authorizeAdmin } from "@/lib/session";
import { parseIntake } from "./specifications";

// No caller-supplied role, status, reviewer or timestamps; no network fetching.
// Future approved discovery adapters call this same staging boundary, with an
// authenticated operator. Scheduled machine credentials require a separate design.
export async function submitCatalogIntake(headers: Headers, input: unknown, method: "manual" | "manufacturer_discovery") {
  const access = await authorizeAdmin(headers);
  if (access.status !== 200) return { status: access.status, id: null };
  const value = parseIntake(input);
  if (method === "manufacturer_discovery" && !value.sourceUrl) throw new Error("İstehsalçının rəsmi mənbə ünvanı tələb olunur.");
  // Drizzle's generic INSERT lists server-owned columns as DEFAULT, which still
  // needs INSERT privileges on them. Explicit columns preserve the narrow grant.
  const result = await db.execute<{ id: string }>(sql`INSERT INTO catalog.candidate
    (category,manufacturer,model,part_number,specifications,source_url,provenance,intake_method,submitted_by)
    VALUES (${value.category},${value.manufacturer},${value.model},${value.partNumber ?? null},
    ${JSON.stringify(value.specifications)}::jsonb,${value.sourceUrl ?? null},${value.provenance},${method},${access.session.user.id}) RETURNING id`);
  return { status: 201 as const, id: result.rows[0].id };
}
