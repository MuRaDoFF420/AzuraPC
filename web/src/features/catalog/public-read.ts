import { sql } from "drizzle-orm";
import { db } from "@/db/connection";
import type { CommercialProvenance } from "./commercial-provenance";
export type PublicProduct = { id: string; manufacturer: string; model: string; category: string; price_qepik: number; stock_quantity: number; availability: string; image_key: string | null; visual_state: "placeholder" | "product_image"; commercial_provenance: CommercialProvenance };
export async function publicProducts(query: string, category: string | null, page: number) {
  const pattern = `%${query.slice(0, 100).replace(/[\\%_]/g, "\\$&")}%`;
  const result = await db.execute<PublicProduct>(sql`SELECT id,manufacturer,model,category,price_qepik,stock_quantity,availability,image_key,visual_state,commercial_provenance FROM catalog.eligible_products WHERE (${category}::text IS NULL OR category::text=${category}) AND (manufacturer ILIKE ${pattern} OR model ILIKE ${pattern}) ORDER BY manufacturer,model,id LIMIT 13 OFFSET ${(page - 1) * 12}`);
  return { items: result.rows.slice(0, 12), more: result.rows.length > 12 };
}
export async function publicProduct(id: string) {
  const result = await db.execute<PublicProduct>(sql`SELECT id,manufacturer,model,category,price_qepik,stock_quantity,availability,image_key,visual_state,commercial_provenance FROM catalog.eligible_products WHERE id=${id}::uuid`);
  return result.rows[0];
}
export const availabilityLabels: Record<string, string> = { available: "Mövcuddur", unavailable: "Mövcud deyil", on_request: "Sorğu əsasında dəqiqləşdirilir" };
