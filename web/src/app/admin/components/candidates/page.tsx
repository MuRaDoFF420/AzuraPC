import Link from "next/link";
import { headers } from "next/headers";
import { requireAdmin } from "@/lib/authorization";
import { Storefront } from "@/components/layout/storefront";
import { Button } from "@/components/ui/button";
import { readCandidates } from "@/features/catalog/candidate-read";
import { CandidateForm } from "@/features/catalog/candidate-form";
import { CandidateBatch } from "@/features/catalog/candidate-batch";
import { manufacturerSources } from "@/features/catalog/discovery";
import { hardwareCategories } from "@/features/catalog/specifications";
import { categoryNames, SpecificationList } from "@/features/catalog/verified-model-picker";

export const dynamic = "force-dynamic";

const statuses = {
  pending_review: "Yoxlama gözləyir",
  verified: "Təsdiqlənib",
  rejected: "Rədd edilib",
  revoked: "Təsdiqi ləğv edilib",
};

export default async function CandidatesPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string; manufacturer?: string; page?: string }>;
}) {
  await requireAdmin();
  const params = await searchParams;
  const category = hardwareCategories.find((value) => value === params.category) ?? null;
  const manufacturer = Object.keys(manufacturerSources).find((value) => value === params.manufacturer) ?? null;
  const page = Math.min(501, Math.max(1, Number.parseInt(params.page ?? "1") || 1));
  const result = await readCandidates(await headers(), category, manufacturer, (page - 1) * 20);
  const href = (number: number) =>
    `/admin/components/candidates?${new URLSearchParams({
      category: category ?? "",
      manufacturer: manufacturer ?? "",
      page: String(number),
    })}`;

  return (
    <Storefront>
      <nav className="admin-subnav" aria-label="Kataloq bölmələri">
        <Link className="admin-subnav-link" href="/admin/components">
          Kanonik kataloq
        </Link>
        <Link className="admin-subnav-link" href="/admin/components/products">
          Mağaza qaralamaları
        </Link>
      </nav>
      <section className="page-heading catalog-admin-heading">
        <p className="section-caption">Administrator · namizəd qəbulu</p>
        <h1>Namizədlər və mənbələr</h1>
        <p>Kəşf → namizəd → ayrıca insan yoxlaması → ayrıca mağaza nəşri. Namizəd ictimai məhsul deyil.</p>
      </section>
      <div className="admin-notice-card">
        <a className="text-link" href="http://127.0.0.1:3200/">
          Sahib yoxlaması növbəsini aç
        </a>
        <p>Ayrıca etibarlı yerli xidmət və şəxsi yoxlama açarı tələb olunur. Xidmət aktiv deyilsə, qərar qəbul edilmir.</p>
      </div>
      <form className="catalog-admin-controls candidate-filters" method="get">
        <label>
          Kateqoriya
          <select name="category" defaultValue={category ?? ""}>
            <option value="">Hamısı</option>
            {hardwareCategories.map((key) => (
              <option key={key} value={key}>
                {categoryNames[key]}
              </option>
            ))}
          </select>
        </label>
        <label>
          İstehsalçı
          <select name="manufacturer" defaultValue={manufacturer ?? ""}>
            <option value="">Hamısı</option>
            {Object.keys(manufacturerSources).map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        </label>
        <Button type="submit">Filtrlə</Button>
      </form>
      {result.status !== 200 ? (
        <p className="builder-form-alert" role="alert">
          Namizəd xidməti aktiv deyil. Ayrıca migrasiya təsdiqi tələb olunur.
        </p>
      ) : result.items.length === 0 ? (
        <div className="catalog-empty">
          <p role="status">Bu filtr üzrə namizəd yoxdur.</p>
        </div>
      ) : (
        <div className="catalog-admin-grid candidate-list">
          {result.items.map((item) => (
            <article className="canonical-card candidate-list-card" key={item.id}>
              <div className="canonical-card-top">
                <span>{item.canonical_status ? `Kanonik model: ${statuses[item.canonical_status]}` : statuses[item.status]}</span>
                <span className="verified-status">{statuses[item.status]}</span>
              </div>
              <h2>
                {item.manufacturer} {item.model}
              </h2>
              <p>UUID: <code>{item.id}</code></p>
              <p>Part nömrəsi: {item.part_number ?? "Məlumat yoxdur"}</p>
              <details>
                <summary>Texniki məlumat və sübutlar</summary>
                <SpecificationList specifications={item.specifications} />
                {item.source_url?.startsWith("https://") ? (
                  <a className="text-link" href={item.source_url} target="_blank" rel="noopener noreferrer">
                    Mənbəni aç
                  </a>
                ) : null}
                <pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{item.provenance}</pre>
                <p>Qəbul tarixi: {item.created_at}</p>
              </details>
            </article>
          ))}
        </div>
      )}
      <nav className="catalog-pagination" aria-label="Namizəd səhifələri">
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
        {result.items.length === 20 && page < 501 ? (
          <Link className="pagination-link" href={href(page + 1)}>
            Növbəti
          </Link>
        ) : (
          <span className="pagination-link is-disabled" aria-disabled="true">
            Növbəti
          </span>
        )}
      </nav>
      <CandidateForm disabled={result.status !== 200} />
      <CandidateBatch disabled={result.status !== 200} />
      <p className="admin-footer-note">
        Yoxlamanı səlahiyyətli şəxs ayrıca texniki xidmət əməliyyatı ilə aparır. Bu səhifə təsdiq və nəşr etmir.
      </p>
    </Storefront>
  );
}
