import Link from "next/link";
import { categories } from "./categories";
import { ContentState } from "@/components/ui/content-state";
import { publicProducts, availabilityLabels } from "./public-read";
import { formatAzN } from "./admin-read";
import { ProductVisual } from "./product-visual";
import { DEMONSTRATION_COMMERCIAL_NOTICE } from "./commercial-provenance";
import { Button } from "@/components/ui/button";
import { CatalogFilters } from "./catalog-filters";

const categoryNameMap: Record<string, string> = Object.fromEntries(categories.map((c) => [c.id, c.name]));

export async function Catalog({ query, category, page }: { query: string; category: string | null; page: number }) {
  const selected = categories.find((item) => item.id === category);
  let result: Awaited<ReturnType<typeof publicProducts>>;
  try {
    result = await publicProducts(query, selected?.id ?? null, page);
  } catch {
    return (
      <ContentState
        kind="error"
        title="Kataloq müvəqqəti əlçatan deyil"
        description="Məlumatları indi yükləmək mümkün olmadı. Bir az sonra yenidən cəhd edin."
      />
    );
  }
  const href = (number: number) =>
    `/components?${new URLSearchParams({ q: query, ...(selected ? { category: selected.id } : {}), page: String(number) })}`;

  return (
    <>
      <div className="page-heading catalog-page-heading">
        <div>
          <h1>Komponentlər</h1>
          <p>Stok rezerv edilmir.</p>
        </div>
        <div className="catalog-switch-bar">
          <Link className="text-link" href="/hardware">
            Avadanlıq modelləri ↗
          </Link>
        </div>
      </div>

      <div className="catalog-layout">
        <aside className="category-rail" aria-label="Kateqoriya filtri">
          <h2>Kateqoriyalar</h2>
          <Link aria-current={!selected ? "page" : undefined} href={query?`/components?q=${encodeURIComponent(query)}`:"/components"}>
            <span>Bütün komponentlər</span>
            <span className="rail-code" aria-hidden="true">
              HAMISI
            </span>
          </Link>
          {categories.map((item) => (
            <Link
              key={item.id}
              aria-current={selected?.id === item.id ? "page" : undefined}
              href={`/components?category=${item.id}${query?`&q=${encodeURIComponent(query)}`:""}`}
            >
              <span>{item.name}</span>
              <span className="rail-code" aria-hidden="true">
                {item.short}
              </span>
            </Link>
          ))}
        </aside>

        <section className="catalog-results" aria-label="Kataloq nəticələri">
          <form className="catalog-toolbar" action="/components" key={query}>
            <label htmlFor="catalog-search">
              Komponent axtar
              <input
                id="catalog-search"
                name="q"
                type="search"
                maxLength={100}
                placeholder="Model və ya istehsalçı adı"
                defaultValue={query}
              />
            </label>
            {selected ? <input type="hidden" name="category" value={selected.id} /> : null}
            <div className="catalog-toolbar-actions">
              <Button type="submit" size="sm">
                Axtar
              </Button>
              <Link className="catalog-reset-link" href="/components">
                Filtrləri sıfırla
              </Link>
            </div>
          </form>

          <CatalogFilters query={query} category={selected?.id??""} />
          <div className="catalog-status-bar" aria-live="polite">
            <span>
              {result.items.length} təklif · Səhifə {page}
            </span>
          </div>

          {result.items.length ? (
            <div className="catalog-grid">
              {result.items.map((item) => (
                <article className="product-card" key={item.id}>
                  <div className="product-card-top">
                    <span className="product-category-pill">{categoryNameMap[item.category] ?? item.category}</span>
                    <span
                      className={`product-availability-pill ${item.availability === "available" ? "is-available" : ""}`}
                    >
                      {availabilityLabels[item.availability]} · Stok: {item.stock_quantity}
                    </span>
                  </div>

                  <div className="product-card-visual">
                    <ProductVisual
                      id={item.id}
                      category={item.category}
                      commercialProvenance={item.commercial_provenance}
                      manufacturer={item.manufacturer}
                      model={item.model}
                      visualState={item.visual_state}
                      width={240}
                      height={180}
                    />
                  </div>

                  <div className="product-card-body">
                    <h2>
                      <Link href={`/components/${item.id}`}>
                        {item.manufacturer} {item.model}
                      </Link>
                    </h2>
                    <p className="product-card-price">{formatAzN(item.price_qepik)}</p>
                    {item.commercial_provenance === "demonstration" ? (
                      <p className="product-card-provenance">{DEMONSTRATION_COMMERCIAL_NOTICE}</p>
                    ) : null}
                  </div>

                  <div className="product-card-footer">
                    <Link className="text-link" href={`/components/${item.id}`} aria-label={`${item.manufacturer} ${item.model} · Detallara bax`}>
                      Detallara bax ↗
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <ContentState
              title={selected || query || page>1 ? "Nəticə tapılmadı" : "Kataloq hazırlanır"}
              description={
                query
                  ? `“${query}” üçün dərc edilmiş məhsul tapılmadı.`
                  : selected?`${selected.name}: hələ məhsul yoxdur.`:"Hazırda bu səhifədə dərc edilmiş komponent yoxdur."
              }
            >
              <Link className="text-link" href="/components">Bütün komponentlərə bax</Link>
              <Link className="text-link" href="/hardware">
                Avadanlıq modellərinə bax
              </Link>
            </ContentState>
          )}

          <nav className="catalog-pagination" aria-label="Kataloq səhifələri">
            {page > 1 ? (
              <Link className="pagination-link" href={href(page - 1)}>
                Əvvəlki
              </Link>
            ) : (
              <span className="pagination-link is-disabled" aria-disabled="true">
                Əvvəlki
              </span>
            )}
            <span className="pagination-page">Səhifə {page}</span>
            {result.more ? (
              <Link className="pagination-link" href={href(page + 1)}>
                Növbəti
              </Link>
            ) : (
              <span className="pagination-link is-disabled" aria-disabled="true">
                Növbəti
              </span>
            )}
          </nav>
        </section>
      </div>
    </>
  );
}
