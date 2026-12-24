import type { PublicationProduct } from "./publication";
import { categories } from "./categories";

export function commercialFilters(params: { page?: string; q?: string; state?: string; category?: string }) {
  const states = ["all", "priced", "unpriced", "out-of-stock", "reference"];
  return {
    page: Math.max(1, Math.min(parseInt(params.page ?? "1", 10) || 1, 5000)),
    q: (params.q ?? "").trim().slice(0, 120),
    category: categories.find(category => category.id === params.category)?.id ?? "",
    state: states.includes(params.state ?? "") ? params.state! : "",
  };
}

export function filterProducts(items: PublicationProduct[], query: string, state: string) {
  const needle = query.trim().slice(0, 120).toLocaleLowerCase("az");
  return items.filter(item => {
    const matches = `${item.manufacturer} ${item.model}`.toLocaleLowerCase("az").includes(needle);
    return matches && (state === "unpriced" ? item.priceQepik === null
      : state === "out-of-stock" ? item.stockQuantity === 0
      : state === "priced" ? item.priceQepik !== null : true);
  });
}
