import Link from "next/link";
import { Storefront } from "@/components/layout/storefront";
import { QuoteView } from "@/features/workspace/quote-view";
import { customerPage, pageData } from "@/features/workspace/pages";
import { readQuote } from "@/features/workspace/quotes";
import { uuid } from "@/features/workspace/server";

export default async function Quote({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const actor = await customerPage(`/account/quotes/${id}`);
  const q = await pageData(() => readQuote(actor, uuid(id)));
  return (
    <Storefront>
      <section className="page-heading">
        <Link className="text-link" href="/account/quotes">
          Sorğularım
        </Link>
        <h1>Təklif sorğusu</h1>
      </section>
      {q ? (
        <QuoteView quote={q} />
      ) : (
        <p className="builder-form-alert" role="alert">
          Sorğu yüklənmədi.
        </p>
      )}
    </Storefront>
  );
}
