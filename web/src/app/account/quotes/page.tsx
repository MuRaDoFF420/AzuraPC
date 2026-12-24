import Link from "next/link";
import { Storefront } from "@/components/layout/storefront";
import { Button } from "@/components/ui/button";
import { QuoteList } from "@/features/workspace/quote-view";
import { customerPage, pageData, pageOffset } from "@/features/workspace/pages";
import { listQuotes } from "@/features/workspace/quotes";

export default async function Quotes({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const actor = await customerPage("/account/quotes");
  const offset = pageOffset((await searchParams).page);
  return (
    <Storefront>
      <section className="page-heading catalog-page-heading">
        <div>
          <p className="section-caption">Şəxsi kabinet</p>
          <h1>Sorğularım</h1>
          <p>Mövcud təklif sorğularınızın statusu və texniki baxış tarixçəsi.</p>
        </div>
        <Button asChild variant="outline" size="sm">
          <Link href="/account">Hesaba qayıt</Link>
        </Button>
      </section>
      <QuoteList base="/account/quotes" page={offset / 20 + 1} data={await pageData(() => listQuotes(actor, offset))} />
    </Storefront>
  );
}
