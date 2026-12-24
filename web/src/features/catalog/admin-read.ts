import { sql } from "drizzle-orm";
import { db } from "@/db/connection";
import { hardwareCategories, type HardwareCategory } from "./specifications";

export const CATALOG_PAGE_SIZE = 12;

export type AdminCatalogItem = {
  id: string;
  category: HardwareCategory;
  manufacturer: string;
  model: string;
  partNumber: string | null;
  specifications: Record<string, unknown>;
  sourceUrl: string;
  verifiedAt: Date;
  priceQepik: number | null;
  stockQuantity: number | null;
  availability: string | null;
  publicationStatus: "published" | null;
};

export type AdminCatalogPage = {
  items: AdminCatalogItem[];
  total: number;
  page: number;
  pageCount: number;
  category: HardwareCategory | null;
  query: string;
};

function asCategory(value: string | undefined): HardwareCategory | null {
  return value && hardwareCategories.includes(value as HardwareCategory) ? value as HardwareCategory : null;
}

export async function getAdminCatalogPage(input: { category?: string; query?: string; page?: string }): Promise<AdminCatalogPage> {
  const category = asCategory(input.category);
  const query = input.query?.trim().slice(0, 120) ?? "";
  const requestedPage = Math.max(1, Math.min(Number.parseInt(input.page ?? "1", 10) || 1, 10_000));
  const matching = query ? `%${query.replace(/[\\%_]/g, "\\$&")}%` : null;
  const filters = sql`(${category}::catalog.category IS NULL OR v.category = ${category}::catalog.category)
    AND (${matching}::text IS NULL OR v.manufacturer ILIKE ${matching} ESCAPE '\\' OR v.model ILIKE ${matching} ESCAPE '\\' OR coalesce(v.part_number, '') ILIKE ${matching} ESCAPE '\\')`;
  const totalResult = await db.execute<{ total: number }>(sql`SELECT count(*)::int AS total FROM catalog.verified_components v WHERE ${filters}`);
  const total = totalResult.rows[0]?.total ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / CATALOG_PAGE_SIZE));
  const page = Math.min(requestedPage, pageCount);
  const offset = (page - 1) * CATALOG_PAGE_SIZE;
  const result = await db.execute<AdminCatalogItem>(sql`SELECT
      v.id, v.category::text, v.manufacturer, v.model, v.part_number AS "partNumber", v.specifications, v.source_url AS "sourceUrl", v.verified_at AS "verifiedAt",
      p.price_qepik AS "priceQepik", p.stock_quantity AS "stockQuantity", p.availability,
      CASE WHEN p.id IS NULL THEN NULL ELSE 'published' END AS "publicationStatus"
    FROM catalog.verified_components v
    LEFT JOIN catalog.published_products p ON p.canonical_id = v.id
    WHERE ${filters}
    ORDER BY lower(v.manufacturer), lower(v.model), v.id
    LIMIT ${CATALOG_PAGE_SIZE} OFFSET ${offset}`);
  const items = result.rows.map(item => ({ ...item, priceQepik: item.priceQepik ?? null, stockQuantity: item.stockQuantity ?? null, availability: item.availability ?? null, publicationStatus: item.publicationStatus ?? null }));
  return { items, total, page, pageCount, category, query };
}

import { azn } from "@/lib/money";
export function formatAzN(qepik: number | null | undefined) {
  if (qepik == null) return "Məlumat yoxdur";
  return azn(qepik);
}
