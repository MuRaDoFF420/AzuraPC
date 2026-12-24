import { headers } from "next/headers";
import Link from "next/link";
import { requireAdmin } from "@/lib/authorization";
import { Storefront } from "@/components/layout/storefront";
import { Button } from "@/components/ui/button";
import { searchCommercial, publicationLabels } from "@/features/catalog/publication";
import { formatAzN } from "@/features/catalog/admin-read";
import { commercialFilters } from "@/features/catalog/product-filter";
import { categories } from "@/features/catalog/categories";

export const dynamic = "force-dynamic";

export default async function Products({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; q?: string; state?: string; category?: string }>;
}) {
  await requireAdmin();
  const filters = commercialFilters(await searchParams);
  const { items, more, status } = await searchCommercial(await headers(), filters);
  const href = (page: number) => `?${new URLSearchParams({ ...filters, page: String(page) })}`;

  return (
    <Storefront>
      <nav className="admin-subnav" aria-label="Kataloq bölmələri">
        <Link className="admin-subnav-link" href="/admin/components">
          Kanonik kataloq
        </Link>
        <Link className="admin-subnav-link" href="/admin/components/candidates">
          Namizədlər və mənbələr
        </Link>
      </nav>
      <section className="page-heading catalog-page-heading">
        <div>
          <p className="section-caption">Administrator · mağaza kataloqu</p>
          <h1>Mağaza məhsulları</h1>
          <p>Qiymət, stok və dərc vəziyyəti.</p>
        </div>
        <Button asChild size="sm">
          <Link href="/admin/components/products/new">Məhsul əlavə et</Link>
        </Button>
      </section>
      <form className="catalog-admin-controls admin-products-controls" method="get">
        <label>
          İstehsalçı və model
          <input name="q" maxLength={120} defaultValue={filters.q} />
        </label>
        <label>
          Kateqoriya
          <select name="category" defaultValue={filters.category}>
            <option value="">Bütün kateqoriyalar</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Qiymət və stok
          <select name="state" defaultValue={filters.state}>
            <option value="">Mağaza məhsulları</option>
            <option value="all">Bütün modellər</option>
            <option value="reference">Mağaza təklifi yoxdur</option>
            <option value="priced">Qiyməti var</option>
            <option value="unpriced">Qiymət yoxdur</option>
            <option value="out-of-stock">Stok yoxdur</option>
          </select>
        </label>
        <Button type="submit">Filtrlə</Button>
      </form>
      {status !== 200 ? (
        <p className="builder-form-alert" role="status">
          Məhsul xidməti hazırda əlçatan deyil.
        </p>
      ) : items.length ? (
        <div className="catalog-admin-grid">
          {items.map((item) => (
            <article className="canonical-card" key={item.canonicalId}>
              <div className="canonical-card-top">
                <span>{categories.find((c) => c.id === item.category)?.name ?? item.category}</span>
                <span className="verified-status">
                  {item.publicationStatus ? publicationLabels[item.publicationStatus] : "İstinad modeli"}
                </span>
              </div>
              <h2>
                {item.manufacturer} {item.model}
              </h2>
              <p>
                {item.publicationStatus
                  ? publicationLabels[item.publicationStatus]
                  : "İstinad modeli · mağaza təklifi yoxdur"}
              </p>
              <p>
                {formatAzN(item.priceQepik)} · Stok: {item.stockQuantity ?? "Məlumat yoxdur"}
              </p>
              <Link
                className="text-link"
                href={
                  item.id
                    ? `/admin/components/products/${item.id}`
                    : `/admin/components/products/new?${new URLSearchParams({ q: item.model, category: item.category })}`
                }
              >
                {item.id ? "Məhsulu idarə et" : "Təklif yarat"}
              </Link>
            </article>
          ))}
        </div>
      ) : (
        <div className="catalog-empty">
          <p role="status">Uyğun məhsul yoxdur.</p>
        </div>
      )}
      <nav className="catalog-pagination workspace-pagination" aria-label="Məhsul səhifələri">
        {filters.page > 1 ? (
          <Link className="pagination-link" href={href(filters.page - 1)}>
            Əvvəlki
          </Link>
        ) : (
          <span className="pagination-link is-disabled" aria-disabled="true">
            Əvvəlki
          </span>
        )}
        <span className="pagination-page">Səhifə {filters.page}</span>
        {more ? (
          <Link className="pagination-link" href={href(filters.page + 1)}>
            Növbəti
          </Link>
        ) : (
          <span className="pagination-link is-disabled" aria-disabled="true">
            Növbəti
          </span>
        )}
      </nav>
    </Storefront>
  );
}
