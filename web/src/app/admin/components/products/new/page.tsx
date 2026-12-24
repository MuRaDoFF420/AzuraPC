import { headers } from "next/headers";
import Link from "next/link";
import { requireAdmin } from "@/lib/authorization";
import { Storefront } from "@/components/layout/storefront";
import { Button } from "@/components/ui/button";
import { getAdminCatalogPage } from "@/features/catalog/admin-read";
import { readDrafts } from "@/features/catalog/draft-service";
import { DraftForm } from "@/features/catalog/draft-form";
import { hardwareCategories } from "@/features/catalog/specifications";

export const dynamic = "force-dynamic";

export default async function NewProduct({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; category?: string; page?: string }>;
}) {
  await requireAdmin();
  const params = await searchParams;
  const available = await readDrafts(await headers());
  const catalog = await getAdminCatalogPage({ query: params.q, category: params.category, page: params.page });
  const next = new URLSearchParams({ q: catalog.query, category: catalog.category ?? "", page: String(catalog.page + 1) });
  const previous = new URLSearchParams(next);
  previous.set("page", String(catalog.page - 1));

  return (
    <Storefront>
      <nav className="admin-subnav" aria-label="Kataloq bölmələri">
        <Link className="admin-subnav-link" href="/admin/components/products">
          Mağaza qaralamaları
        </Link>
        <Link className="admin-subnav-link" href="/admin/components">
          Kanonik kataloq
        </Link>
      </nav>
      <section className="page-heading catalog-admin-heading">
        <p className="section-caption">Administrator · yeni təklif</p>
        <h1>Məhsul əlavə et</h1>
        <p>Təsdiqlənmiş modeli seçin və mağaza qaralaması yaradın.</p>
      </section>
      {available.status === 503 ? (
        <p className="builder-form-alert" role="status">
          Məhsul xidməti migrasiya təsdiqini gözləyir.
        </p>
      ) : (
        <>
          <form className="catalog-admin-controls">
            <label>
              Model axtar
              <input name="q" maxLength={120} defaultValue={catalog.query} />
            </label>
            <label>
              Kateqoriya
              <select name="category" defaultValue={catalog.category ?? ""}>
                <option value="">Hamısı</option>
                {hardwareCategories.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </label>
            <Button type="submit">Axtar</Button>
          </form>
          {catalog.items.length ? (
            <DraftForm key={`${catalog.category}:${catalog.query}:${catalog.page}`} items={catalog.items} />
          ) : (
            <div className="catalog-empty">
              <p role="status">Seçim üçün təsdiqlənmiş model yoxdur.</p>
            </div>
          )}
          <nav className="catalog-pagination workspace-pagination" aria-label="Model səhifələri">
            {catalog.page > 1 ? (
              <Link className="pagination-link" href={`?${previous}`}>
                Əvvəlki
              </Link>
            ) : (
              <span className="pagination-link is-disabled" aria-disabled="true">
                Əvvəlki
              </span>
            )}
            <span className="pagination-page">
              Səhifə {catalog.page} / {catalog.pageCount}
            </span>
            {catalog.page < catalog.pageCount ? (
              <Link className="pagination-link" href={`?${next}`}>
                Növbəti
              </Link>
            ) : (
              <span className="pagination-link is-disabled" aria-disabled="true">
                Növbəti
              </span>
            )}
          </nav>
        </>
      )}
    </Storefront>
  );
}
