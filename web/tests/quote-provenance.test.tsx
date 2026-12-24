import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import { DEMONSTRATION_COMMERCIAL_NOTICE } from "@/features/catalog/commercial-provenance";
import type { BuildItem } from "@/features/pc-builder/model";
import type { QuoteRecord } from "@/features/workspace/quotes";
import { QuoteView } from "@/features/workspace/quote-view";

// Stored test snapshots only: history must not consult the current catalog or infer
// a source from a particular price (all three priced fixtures cost the same).
function line(id: string, source?: "commercial" | "demonstration", reference = false): BuildItem {
  return { quantity: 1, product: { id, manufacturer: "Fixture", model: id, category: "ram", specifications: {},
    price_qepik: reference ? null : 123, stock_quantity: reference ? 0 : 1, availability: reference ? "reference" : "available",
    selectionType: reference ? "reference" : "offer", commercialProvenance: source } };
}
function history(items: BuildItem[]) {
  const missing = items.filter(i => i.product.price_qepik === null).length;
  const subtotal = items.reduce((n,i) => n+(i.product.price_qepik ?? 0), 0);
  const q: QuoteRecord = {id:"test",ownerId:"test",status:"new",createdAt:"2026-01-01T00:00:00Z",consentAt:"2026-01-01T00:00:00Z",consentVersion:"fixture",unknownAck:false,needsReview:false,message:"",contact:{},
    snapshot:{items,missing,subtotal,total:missing ? null : subtotal,findings:[]} };
  return renderToStaticMarkup(<QuoteView quote={{...q,events:[]}}/>);
}
const demo = line("demo","demonstration"), commercial = line("commercial","commercial"), reference = line("reference",undefined,true);

test.each([[demo, commercial], [demo, commercial, reference]])("history labels a demonstration line and the aggregate even in mixed builds", (...items) => {
  const html = history(items);
  expect(html.split(DEMONSTRATION_COMMERCIAL_NOTICE)).toHaveLength(2);
  expect(html).toContain("Cəmə nümayiş dəyərləri daxildir. Bu, satış təklifi deyil.");
  expect(html).toContain(items.length === 3 ? "Qiymət natamamdır" : "Göndərilən anda təxmini cəm");
  expect(html).toContain("2,46 AZN");
});
test("legacy snapshot keeps its numeric value but does not claim commercial or demo provenance", () => {
  const html = history([line("legacy"),reference]);
  expect(html).toContain("1,23 AZN");
  expect(html).toContain("Bu qiymətin mənbəyi qeyd edilməyib.");
  expect(html).toContain("Cəmə mənbəyi qeyd edilməmiş qiymətlər daxildir.");
  expect(html).not.toContain(DEMONSTRATION_COMMERCIAL_NOTICE);
});
test("unpriced references and commercial lines do not acquire a warning", () => {
  const html = history([commercial,reference]);
  expect(html).toContain("1,23 AZN");
  expect(html).not.toContain("mənbəyi");
  expect(html).not.toContain("nümayiş");
  expect(html).not.toContain(DEMONSTRATION_COMMERCIAL_NOTICE);
});
