import { sql } from "drizzle-orm";
import { db } from "@/db/connection";
import type { HardwareCategory } from "@/features/catalog/specifications";
import type { BuilderProduct } from "./model";

export async function builderProducts(category: HardwareCategory, page: number) {
  // Existing approved projection only. Never serialize private image keys or admin data.
  const result = await db.execute<BuilderProduct>(sql`SELECT id,canonical_id AS "canonicalId",manufacturer,model,category,price_qepik,stock_quantity,availability,commercial_provenance AS "commercialProvenance",visual_state AS "visualState",specifications FROM catalog.eligible_products WHERE category::text=${category} AND availability<>'unavailable' ORDER BY manufacturer,model,id LIMIT 13 OFFSET ${(page - 1) * 12}`);
  return { items: result.rows.slice(0, 12), more: result.rows.length > 12 };
}
