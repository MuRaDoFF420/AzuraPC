import { sql } from "drizzle-orm";
import { db } from "@/db/connection";
import { allowsMultiple, evaluateCompatibility, totalQepik, type BuilderProduct, type BuildItem } from "./model";
import { groupItems, type Selection, type SelectionIssue } from "./selection";

// One statement = one PostgreSQL catalog snapshot, including price, review and publication.
export async function resolveSelection(lines: Selection[], connection: Pick<typeof db, "execute"> = db) {
  const result = await connection.execute<BuilderProduct>(sql`
    select x.id, c.id as "canonicalId", x."selectionType", c.category,c.manufacturer,c.model,
      c.part_number as "partNumber",c.specifications,p.price_qepik,coalesce(p.stock_quantity,0) as stock_quantity,
      coalesce(p.availability,'reference') as availability,p.commercial_provenance as "commercialProvenance"
    from jsonb_to_recordset(${JSON.stringify(lines)}::jsonb) as x(id uuid,"selectionType" text)
    left join catalog.eligible_products p on x."selectionType"='offer' and p.id=x.id
    join catalog.verified_components c on c.id=case when x."selectionType"='offer' then p.canonical_id else x.id end
    where c.category::text<>'gpu' or x."selectionType"='offer' or c.specifications->>'identityKind' in ('board','reference_card')`);
  const found = new Map(result.rows.map(row => [row.id,row]));
  const items: BuildItem[] = [], issues: SelectionIssue[] = [];
  const slots = new Set<string>(), canonical = new Set<string>();
  for (const line of lines) {
    const product = found.get(line.id);
    let reason = "";
    if (!product) reason = "Bu seçim artıq təsdiqlənmiş kataloqda əlçatan deyil.";
    else if (product.availability === "unavailable" || (product.availability === "available" && line.quantity > product.stock_quantity)) reason = "Seçilmiş say hazırda mövcud deyil.";
    else if (canonical.has(product.canonicalId!) || (!allowsMultiple(product) && (slots.has(product.category) || line.quantity !== 1))) reason = "Model və ya kateqoriya üzrə seçim sayı düzgün deyil.";
    if (reason || !product) { issues.push({ ...line, reason }); continue; }
    if (!allowsMultiple(product)) slots.add(product.category);
    canonical.add(product.canonicalId!);
    items.push({ product, quantity: line.quantity });
  }
  const build = groupItems(items);
  const missing = items.filter(x => x.product.price_qepik === null).reduce((n,i) => n+i.quantity,0);
  const subtotal = totalQepik(build);
  return {items, issues, subtotal, total: missing || issues.length || !items.length ? null : subtotal, missing, findings: evaluateCompatibility(build)};
}
export type ReviewedBuild = Awaited<ReturnType<typeof resolveSelection>>;
