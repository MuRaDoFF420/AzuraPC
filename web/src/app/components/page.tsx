import { Suspense } from "react";
import { Storefront } from "@/components/layout/storefront";
import { ContentState } from "@/components/ui/content-state";
import { Catalog } from "@/features/catalog/catalog";

export const metadata = { title: "Komponentlər | AzuraPC" };
export const dynamic = "force-dynamic";

export default async function ComponentsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; category?: string; page?: string }>;
}) {
  const params = await searchParams;
  const page = Math.max(1, Math.min(5000, Number.parseInt(params.page ?? "1", 10) || 1));
  return (
    <Storefront>
      <div className="catalog-stream">
        <Suspense fallback={<ContentState kind="loading" title="Kataloq açılır" description="Məlumatlar yüklənir." />}>
          <Catalog query={(params.q ?? "").slice(0, 100)} category={params.category ?? null} page={page} />
        </Suspense>
      </div>
    </Storefront>
  );
}
