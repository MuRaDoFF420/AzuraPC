import Link from "next/link";
import { requireAdmin } from "@/lib/authorization";
import { Storefront } from "@/components/layout/storefront";
import { QuoteList } from "@/features/workspace/quote-view";
import { pageData, pageOffset } from "@/features/workspace/pages";
import { listQuotes } from "@/features/workspace/quotes";

export default async function Inbox({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const a = await requireAdmin();
  const offset = pageOffset((await searchParams).page);
  return (
    <Storefront>
      <nav className="admin-subnav" aria-label="İdarəetmə bölmələri">
        <Link className="admin-subnav-link" href="/admin">
          İdarəetmə paneli
        </Link>
        <Link className="admin-subnav-link" href="/admin/components">
          Komponentlər
        </Link>
      </nav>
      <section className="page-heading catalog-admin-heading">
        <p className="section-caption">Administrator · sorğu növbəsi</p>
        <h1>Müştəri sorğuları</h1>
        <p>Göndərilmiş yığımlara baxın, daxili qeydlər əlavə edin və müştəriyə cavabı yeniləyin.</p>
      </section>
      <QuoteList base="/admin/quotes" page={offset / 20 + 1} data={await pageData(() => listQuotes(a, offset))} />
    </Storefront>
  );
}
