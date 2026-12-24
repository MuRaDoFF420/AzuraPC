import Link from "next/link";
import { Button } from "@/components/ui/button";
import { type AdminCatalogPage, formatAzN } from "./admin-read";
import { SpecificationList, VerifiedModelPicker, categoryNames } from "./verified-model-picker";
import { hardwareCategories } from "./specifications";

function href(page: AdminCatalogPage, changes: Record<string, string | null>) {
  const params = new URLSearchParams();
  const values = { category: page.category, q: page.query || null, page: String(page.page), ...changes };
  for (const [key, value] of Object.entries(values)) if (value) params.set(key, value);
  return `/admin/components?${params}`;
}

export function AdminCatalog({ page }: { page: AdminCatalogPage }) {
  const isFiltered = Boolean(page.category || page.query);
  return (
    <>
      <nav className="admin-subnav" aria-label="Kataloq bölmələri">
        <Link className="admin-subnav-link" href="/admin">
          İdarəetmə paneli
        </Link>
        <Link className="admin-subnav-link" href="/admin/components/products">
          Mağaza qaralamaları
        </Link>
        <Link className="admin-subnav-link" href="/admin/components/candidates">
          Namizədlər və mənbələr
        </Link>
      </nav>
      <section className="page-heading catalog-admin-heading">
        <p className="section-caption">Administrator · yalnız oxunur</p>
        <h1>Komponentlər</h1>
        <p>Təsdiqlənmiş kanonik modellər və dərc edilmiş mağaza məlumatı. Texniki məlumat və mağaza məlumatı ayrı saxlanılır.</p>
      </section>
      <form className="catalog-admin-controls" action="/admin/components" method="get">
        <label>
          Axtarış
          <input name="q" defaultValue={page.query} maxLength={120} placeholder="İstehsalçı, model və ya part nömrəsi" />
        </label>
        <label>
          Kateqoriya
          <select name="category" defaultValue={page.category ?? ""}>
            <option value="">Bütün kateqoriyalar</option>
            {hardwareCategories.map((category) => (
              <option value={category} key={category}>
                {categoryNames[category]}
              </option>
            ))}
          </select>
        </label>
        <Button type="submit">Filtrlə</Button>
        {isFiltered ? (
          <Link className="text-link" href="/admin/components">
            Təmizlə
          </Link>
        ) : null}
      </form>
      <section className="catalog-admin-summary" aria-live="polite">
        <p>{page.total} təsdiqlənmiş model</p>
        <p>Yalnız verified və aktiv kanonik qeydlər göstərilir.</p>
      </section>
      {page.total === 0 ? (
        <section className="catalog-empty" role="status">
          <h2>{isFiltered ? "Axtarış nəticəsi yoxdur" : "Təsdiqlənmiş model yoxdur"}</h2>
          <p>
            {isFiltered
              ? "Filtrləri dəyişin və ya axtarış ifadəsini yoxlayın."
              : "Hələ insan tərəfindən təsdiqlənmiş kanonik komponent daxil edilməyib. Bu, mağaza məhsulu və ya stokun olmadığı demək deyil."}
          </p>
        </section>
      ) : (
        <>
          <div className="catalog-admin-grid">
            {page.items.map((item) => (
              <article className="canonical-card" id={`model-${item.id}`} key={item.id}>
                <div className="canonical-card-top">
                  <span>{categoryNames[item.category]}</span>
                  <span className="verified-status">Təsdiqlənib</span>
                </div>
                <h2>
                  {item.manufacturer} {item.model}
                </h2>
                <p>
                  UUID: <code>{item.id}</code>
                </p>
                <dl>
                  <div>
                    <dt>Part nömrəsi</dt>
                    <dd>{item.partNumber ?? "Məlumat yoxdur"}</dd>
                  </div>
                  <div>
                    <dt>Mağaza təklifi</dt>
                    <dd>{item.publicationStatus === "published" ? "Dərc edilib" : "Dərc edilmiş təklif yoxdur"}</dd>
                  </div>
                  <div>
                    <dt>Qiymət</dt>
                    <dd>{formatAzN(item.priceQepik)}</dd>
                  </div>
                  <div>
                    <dt>Stok / əlçatanlıq</dt>
                    <dd>{item.stockQuantity === null ? "Məlumat yoxdur" : `${item.stockQuantity} · ${item.availability}`}</dd>
                  </div>
                </dl>
                <Link className="text-link" href={`${href(page, {})}#model-${item.id}`}>
                  Detallara bax
                </Link>
                <details>
                  <summary>Kanonik texniki məlumat</summary>
                  <SpecificationList specifications={item.specifications} />
                  <p>
                    <a href={item.sourceUrl} target="_blank" rel="noopener noreferrer">
                      Rəsmi mənbə
                    </a>
                  </p>
                  <p className="catalog-unknown">Provenance mətninə və təsdiqləyən şəxsə hazırkı runtime oxu səlahiyyəti verilmir.</p>
                </details>
              </article>
            ))}
          </div>
          <nav className="catalog-pagination" aria-label="Səhifələmə">
            {page.page > 1 ? (
              <Link className="pagination-link" href={href(page, { page: String(page.page - 1) })}>
                Əvvəlki
              </Link>
            ) : (
              <span className="pagination-link is-disabled" aria-disabled="true">
                Əvvəlki
              </span>
            )}
            <span className="pagination-page">
              Səhifə {page.page} / {page.pageCount}
            </span>
            {page.page < page.pageCount ? (
              <Link className="pagination-link" href={href(page, { page: String(page.page + 1) })}>
                Növbəti
              </Link>
            ) : (
              <span className="pagination-link is-disabled" aria-disabled="true">
                Növbəti
              </span>
            )}
          </nav>
          <VerifiedModelPicker items={page.items} />
        </>
      )}
      <section className="catalog-read-boundary">
        <h2>Oxu səlahiyyəti sərhədi</h2>
        <p>
          Bu mərhələ yalnız təsdiqlənmiş kanonik görünüşü və dərc edilmiş mağaza təklifini oxuyur. Draft mağaza məhsulları,
          review hadisələri, provenance mətni və təsdiqləyən şəxsin adı runtime-a verilməyib. 3B.2 üçün həmin sahələrə ehtiyac
          təsdiqlənərsə, ayrıca sütun-səviyyəli SELECT səlahiyyəti və admin server yoxlaması nəzərdən keçirilməlidir.
        </p>
      </section>
    </>
  );
}
