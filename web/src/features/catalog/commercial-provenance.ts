export type CommercialProvenance = "commercial" | "demonstration";

// This text is intentionally customer-visible wherever a published demonstration
// value is shown. It does not change price, stock, availability, or quote policy.
export const DEMONSTRATION_COMMERCIAL_NOTICE = "Nümayiş dəyəridir — real stok və satış qiyməti deyil.";

type PricedProduct = {
  price_qepik: number | null;
  commercialProvenance?: CommercialProvenance | null;
};

// Earlier immutable quote snapshots have no marker. Do not infer their origin
// from today's listing, its price, or the absence of a demonstration marker.
export function priceSourceNotice(product: PricedProduct): string | null {
  if (product.price_qepik === null) return null;
  const prov = product.commercialProvenance;
  if (prov === "commercial") return null;
  return prov === "demonstration" ? DEMONSTRATION_COMMERCIAL_NOTICE : "Bu qiymətin mənbəyi qeyd edilməyib.";
}

export function totalSourceNotice(items: readonly { product: PricedProduct }[], compact = false): string | null {
  if (items.some(({product}) => product.price_qepik !== null && product.commercialProvenance === "demonstration")) {
    return compact ? "Nümayiş dəyəri daxildir" : "Cəmə nümayiş dəyərləri daxildir. Bu, satış təklifi deyil.";
  }
  if (items.some(({product}) => product.price_qepik !== null && product.commercialProvenance !== "commercial")) {
    return compact ? "Mənbə təsdiqlənməyib" : "Cəmə mənbəyi qeyd edilməmiş qiymətlər daxildir.";
  }
  return null;
}
