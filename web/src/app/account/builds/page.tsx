import Link from "next/link";
import { Storefront } from "@/components/layout/storefront";
import { Button } from "@/components/ui/button";
import { ContentState } from "@/components/ui/content-state";
import { listBuilds } from "@/features/workspace/builds";
import { customerPage, pageData, pageOffset } from "@/features/workspace/pages";

export default async function Builds({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const actor = await customerPage("/account/builds");
  const offset = pageOffset((await searchParams).page);
  const data = await pageData(() => listBuilds(actor, offset));
  const currentPage = offset / 20 + 1;

  return (
    <Storefront>
      <section className="page-heading catalog-page-heading">
        <div>
          <p className="section-caption">Şəxsi kabinet</p>
          <h1>Yığımlarım</h1>
          <p>Saxladığınız konfiqurasiyaları açın, yenidən yoxlayın və konfiquratorda redaktə edin.</p>
        </div>
        <div className="workspace-header-actions">
          <Button asChild size="sm">
            <Link href="/builder">Yeni yığım hazırla</Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href="/account">Hesaba qayıt</Link>
          </Button>
        </div>
      </section>

      {!data ? (
        <ContentState kind="error" title="Yığımlar yüklənmədi" description="Məlumatları yenidən yükləməyə cəhd edin." />
      ) : data.items.length ? (
        <ul className="workspace-grid">
          {data.items.map((b) => (
            <li className="workspace-card" key={b.id}>
              <span className="workspace-card-tag">Saxlanmış yığım</span>
              <h2>
                <Link href={`/account/builds/${b.id}`}>{b.name}</Link>
              </h2>
              <div className="workspace-card-footer">
                <Link className="text-link" href={`/account/builds/${b.id}`}>
                  Detallara bax
                </Link>
                <Link className="text-link" href={`/builder?saved=${b.id}`}>
                  Konfiquratorda aç
                </Link>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <ContentState
          title="Bu səhifədə saxlanmış yığım yoxdur."
          description="PC konfiquratorunda hissələri seçərək ilk yığımınızı saxlaya bilərsiniz."
        >
          <Button asChild>
            <Link href="/builder">PC yığ</Link>
          </Button>
        </ContentState>
      )}

      <nav className="catalog-pagination workspace-pagination" aria-label="Yığım səhifələri">
        {offset > 0 ? (
          <Link className="pagination-link" href={`?page=${offset / 20}`}>
            Əvvəlki
          </Link>
        ) : (
          <span className="pagination-link is-disabled" aria-disabled="true">
            Əvvəlki
          </span>
        )}
        <span className="pagination-page">Səhifə {currentPage}</span>
        {data?.more ? (
          <Link className="pagination-link" href={`?page=${offset / 20 + 2}`}>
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
