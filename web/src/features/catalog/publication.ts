import { sql } from "drizzle-orm";
import { db } from "@/db/connection";
import { authorizeAdmin } from "@/lib/session";
import type { DraftProduct } from "./draft-service";
import type { commercialFilters } from "./product-filter";
import type { CommercialProvenance } from "./commercial-provenance";
export type CommercialRow = Pick<DraftProduct, "canonicalId" | "manufacturer" | "model" | "priceQepik"> & {
  id: string | null; stockQuantity: number | null; category: string; publicationStatus: PublicationProduct["publicationStatus"] | null;
};
export async function searchCommercial(headers: Headers, filters: ReturnType<typeof commercialFilters>) {
  const access = await authorizeAdmin(headers);
  if (!access.session) return { status: access.status, items: [], more: false };
  try {
    const rows = await db.execute<CommercialRow>(sql`select * from catalog.search_commercial(
      ${access.session.session.id},${filters.q},${filters.category},${filters.state},${(filters.page - 1) * 20}::integer)`);
    return { status: 200, items: rows.rows.slice(0, 20), more: rows.rows.length > 20 };
  } catch { return { status: 503, items: [], more: false }; }
}
export type VisualState = "unavailable" | "placeholder" | "product_image";
export type PublicationProduct = DraftProduct & { publicationStatus: "draft" | "published" | "archived"; imageKey: string | null; visualState: VisualState; commercialProvenance: CommercialProvenance };
export const publicationLabels = { draft: "Qaralama", published: "Dərc edilib", archived: "Arxivləşdirilib" };
export async function readPublicationProducts(headers: Headers, id: string | null = null, offset = 0) {
  const access = await authorizeAdmin(headers);
  if (access.status !== 200) return { status: access.status, items: [] as PublicationProduct[] };
  try {
    const result = await db.execute<{ items: PublicationProduct[] }>(sql`SELECT catalog.read_publication_products(${id}::uuid,${offset}::integer) AS items`);
    return { status: 200, items: result.rows[0].items };
  } catch { return { status: 503, items: [] as PublicationProduct[] }; }
}
