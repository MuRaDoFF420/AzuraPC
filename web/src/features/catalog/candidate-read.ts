import { sql } from "drizzle-orm";
import { db } from "@/db/connection";
import { authorizeAdmin } from "@/lib/session";
import { databaseCode } from "./draft-service";
import type { HardwareCategory } from "./specifications";
export type Candidate = { id: string; category: HardwareCategory; manufacturer: string; model: string; part_number: string | null; specifications: Record<string, unknown>; source_url: string | null; provenance: string; status: "pending_review" | "verified" | "rejected" | "revoked"; canonical_status: "verified" | "revoked" | null; created_at: string };
export async function readCandidates(headers: Headers, category: string | null, manufacturer: string | null, offset: number) {
  const access = await authorizeAdmin(headers);
  if (access.status !== 200) return { status: access.status, items: [] as Candidate[] };
  try {
    const result = await db.execute<{ items: Candidate[] }>(sql`SELECT catalog.read_candidates(${category},${manufacturer},${offset}::integer) AS items`);
    return { status: 200, items: result.rows[0].items };
  } catch (error) {
    if (["42501", "42883"].includes(databaseCode(error) ?? "")) return { status: 503, items: [] as Candidate[] };
    throw error;
  }
}
