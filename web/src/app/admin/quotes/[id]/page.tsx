import Link from "next/link";
import { requireAdmin } from "@/lib/authorization";
import { Storefront } from "@/components/layout/storefront";
import { QuoteView } from "@/features/workspace/quote-view";
import { ReviewForm } from "@/features/workspace/review-form";
import { pageData } from "@/features/workspace/pages";
import { readQuote } from "@/features/workspace/quotes";
import { reviewNotes } from "@/features/workspace/admin-review";
import { uuid } from "@/features/workspace/server";

export default async function Review({ params }: { params: Promise<{ id: string }> }) {
  const a = await requireAdmin();
  const { id } = await params;
  const data = await pageData(() => Promise.all([readQuote(a, uuid(id)), reviewNotes(a, id)]));
  if (!data)
    return (
      <Storefront>
        <p className="builder-form-alert" role="alert">
          Sorğu məlumatları yüklənmədi.
        </p>
      </Storefront>
    );
  const [q, notes] = data;

  return (
    <Storefront>
      <section className="page-heading">
        <Link className="text-link" href="/admin/quotes">
          Müştəri sorğuları
        </Link>
        <h1>Sorğuya baxış</h1>
      </section>
      <QuoteView quote={q} />
      <section className="workspace-detail-panel admin-review-panel">
        <h2>Daxili qeydlər</h2>
        {notes.length ? (
          <ul className="quote-timeline">
            {notes.map((n) => (
              <li key={n.seq}>
                {n.seq}. {n.note} · Administrator: {n.actor}
              </li>
            ))}
          </ul>
        ) : (
          <p className="quote-sub-note">Hələ baxış qeydi yoxdur.</p>
        )}
        <ReviewForm
          key={q.events.length}
          id={id}
          status={q.status}
          expected={q.events.length}
          needsReview={q.needsReview}
          allowCancel={process.env.QUOTE_ADMIN_CANCELLATION_ENABLED === "true"}
        />
      </section>
    </Storefront>
  );
}
