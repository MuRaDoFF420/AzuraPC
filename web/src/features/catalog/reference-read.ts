import { sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db/connection";
import { hardwareCategories, parseSpecifications, type HardwareCategory } from "./specifications";

export const referenceQuery = z.object({
  category: z.enum(hardwareCategories).default("cpu"),
  query: z.string().trim().max(200).default(""),
  manufacturer: z.string().trim().max(200).default(""),
  family: z.string().trim().max(200).default(""),
  series: z.string().trim().max(200).default(""),
  subtype: z.string().trim().max(200).default(""),
  page: z.coerce.number().int().min(1).max(10000).default(1),
});
export type ReferenceModel = {
  id: string; category: HardwareCategory; manufacturer: string; model: string;
  part_number: string | null; specifications: Record<string, unknown>; source_url: string;
  offer_id: string | null; price_qepik: number | null; stock_quantity: number | null; availability: string | null;
};
const columns = sql`c.id,c.category,c.manufacturer,c.model,c.part_number,c.specifications,c.source_url,
  p.id AS offer_id,p.price_qepik,p.stock_quantity,p.availability`;
const escapeLike = (value: string) => value.replace(/[\\%_]/g, "\\$&");
function publicModel(row: ReferenceModel): ReferenceModel {
  // Explicit projection + strict whitelist; provenance/reviewer/media paths never read.
  return { ...row, specifications: parseSpecifications(row.category, row.specifications) };
}
export async function referenceModels(input: z.input<typeof referenceQuery>) {
  const filter = referenceQuery.parse(input);
  const term = `%${escapeLike(filter.query)}%`;
  const where = sql`c.category::text=${filter.category}
    AND (${filter.query}='' OR c.model ILIKE ${term} OR c.part_number ILIKE ${term} OR c.manufacturer ILIKE ${term})
    AND (${filter.manufacturer}='' OR c.manufacturer=${filter.manufacturer})
    AND (${filter.family}='' OR c.specifications->>'family'=${filter.family})
    AND (${filter.series}='' OR c.specifications->>'series'=${filter.series})
    AND (${filter.subtype}='' OR coalesce(c.specifications->>'subtype',c.specifications->>'type')=${filter.subtype})`;
  const [rows, facets] = await Promise.all([
    db.execute<ReferenceModel>(sql`SELECT ${columns} FROM catalog.verified_components c
      LEFT JOIN catalog.eligible_products p ON p.canonical_id=c.id WHERE ${where}
      ORDER BY c.manufacturer COLLATE "C",c.model COLLATE "C",c.id LIMIT 13 OFFSET ${(filter.page - 1) * 12}`),
    db.execute<{ kind: string; value: string }>(sql`SELECT kind,value FROM (
      SELECT DISTINCT f.kind,f.value FROM catalog.verified_components c
      CROSS JOIN LATERAL (VALUES ('manufacturer',c.manufacturer),('family',c.specifications->>'family'),
        ('series',c.specifications->>'series'),('subtype',coalesce(c.specifications->>'subtype',c.specifications->>'type'))) f(kind,value)
      WHERE c.category::text=${filter.category} AND f.value IS NOT NULL AND f.value<>''
      AND (f.kind='manufacturer' OR ${filter.manufacturer}='' OR c.manufacturer=${filter.manufacturer})
    ) options ORDER BY kind,value COLLATE "C" LIMIT 401`),
  ]);
  return { items: rows.rows.slice(0, 12).map(publicModel), more: rows.rows.length > 12,
    facets: facets.rows.slice(0, 400), facetsTruncated: facets.rows.length > 400 };
}
export async function referenceModel(id: string) {
  if (!z.uuid().safeParse(id).success) return null;
  const result = await db.execute<ReferenceModel>(sql`SELECT ${columns} FROM catalog.verified_components c
    LEFT JOIN catalog.eligible_products p ON p.canonical_id=c.id WHERE c.id=${id}::uuid`);
  return result.rows[0] ? publicModel(result.rows[0]) : null;
}
