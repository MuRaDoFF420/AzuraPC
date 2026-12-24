import { sql } from "drizzle-orm";
import { db } from "@/db/connection";
import { authorizeAdmin } from "@/lib/session";
export type DraftProduct = { id: string; canonicalId: string; priceQepik: number | null; stockQuantity: number; availability: string; version: string; manufacturer: string; model: string; specifications: Record<string, unknown>; canonicalStatus: string };
export function databaseCode(error: unknown): string | undefined {
  if (!error || typeof error !== "object") return;
  const value = error as { code?: string; cause?: unknown };
  return value.code ?? databaseCode(value.cause);
}
export async function readDrafts(headers: Headers, id: string | null = null, offset = 0) {
  const access = await authorizeAdmin(headers);
  if (access.status !== 200) return { status: access.status, items: [] as DraftProduct[] };
  try {
    const rows = await db.execute<{ items: DraftProduct[] }>(sql`SELECT catalog.read_drafts(${id}::uuid,${offset}::integer) AS items`);
    return { status: 200, items: rows.rows[0].items };
  } catch (error) {
    if (["42883", "42501"].includes(databaseCode(error) ?? "")) return { status: 503, items: [] as DraftProduct[] };
    throw error;
  }
}
