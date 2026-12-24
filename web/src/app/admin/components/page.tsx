import { requireAdmin } from "@/lib/authorization";
import { Storefront } from "@/components/layout/storefront";
import { AdminCatalog } from "@/features/catalog/admin-catalog";
import { getAdminCatalogPage } from "@/features/catalog/admin-read";

export const dynamic = "force-dynamic";

export default async function AdminComponentsPage({ searchParams }: { searchParams: Promise<{ category?: string; q?: string; page?: string }> }) {
  await requireAdmin();
  const params = await searchParams;
  const catalog = await getAdminCatalogPage({ category: params.category, query: params.q, page: params.page });
  return <Storefront><AdminCatalog page={catalog} /></Storefront>;
}
