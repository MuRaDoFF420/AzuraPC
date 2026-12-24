import { expect, test } from "vitest";
import { filterProducts } from "@/features/catalog/product-filter";
import type { PublicationProduct } from "@/features/catalog/publication";

test("commercial filters keep zero distinct from missing price", () => {
  const base = { manufacturer: "AMD", model: "Fixture", stockQuantity: 0 };
  const items = [{ ...base, priceQepik: null }, { ...base, priceQepik: 0 }] as PublicationProduct[];
  expect(filterProducts(items, "amd", "unpriced")).toEqual([items[0]]);
  expect(filterProducts(items, "AMD", "priced")).toEqual([items[1]]);
  expect(filterProducts(items, "other", "")).toEqual([]);
  expect(filterProducts(items, "", "out-of-stock")).toHaveLength(2);
});
