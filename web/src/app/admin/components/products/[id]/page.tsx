import { headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { requireAdmin } from "@/lib/authorization";
import { Storefront } from "@/components/layout/storefront";
import { readPublicationProducts, publicationLabels } from "@/features/catalog/publication";
import { ProvenanceForm } from "@/features/catalog/provenance-form";
import { DEMONSTRATION_COMMERCIAL_NOTICE } from "@/features/catalog/commercial-provenance";
import { PublicationForm } from "@/features/catalog/publication-form";
import { DraftForm } from "@/features/catalog/draft-form";
import { ProductImageForm } from "@/features/media/product-image-form";
import { ProductVisual } from "@/features/catalog/product-visual";

export const dynamic = "force-dynamic";

export default async function EditProduct({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const result = await readPublicationProducts(await headers(), id);
  if (result.status === 503)
    return (
      <Storefront>
        <p className="builder-form-alert" role="status">
          Məhsul xidməti migrasiya təsdiqini gözləyir.
        </p>
      </Storefront>
    );
  const draft = result.items[0];
  if (!draft) notFound();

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
        <p className="section-caption">Administrator · məhsul redaktəsi</p>
        <h1>{draft.publicationStatus === "draft" ? "Qaralamanı redaktə et" : "Məhsulun dərc vəziyyəti"}</h1>
        <p>
          {draft.manufacturer} {draft.model} · Saxlanmış versiya: {draft.version}. {publicationLabels[draft.publicationStatus]}
        </p>
        <p className="admin-provenance-line">
          {draft.commercialProvenance === "demonstration"
            ? DEMONSTRATION_COMMERCIAL_NOTICE
            : draft.commercialProvenance === "commercial"
              ? "Qiymət və stok: kommersiya məlumatıdır."
              : "Qiymət və stokun mənbəyi hələ təsdiqlənməyib."}
        </p>
      </section>
      <div className="admin-product-stack">
        {draft.publicationStatus === "draft" && draft.commercialProvenance === "commercial" && (
          <ProvenanceForm key={`source:${draft.version}`} id={draft.id} version={draft.version} />
        )}
        {draft.publicationStatus === "draft" ? (
          <DraftForm key={draft.id} draft={draft} visualState={draft.visualState} />
        ) : draft.visualState === "placeholder" ? (
          <ProductImageForm key={`${draft.id}:${draft.version}`} id={draft.id} version={draft.version} visualState={draft.visualState} />
        ) : draft.visualState === "product_image" ? (
          <section className="catalog-empty">
            <h2>Məhsul şəkli</h2>
            <ProductVisual id={draft.id} visualState={draft.visualState} adminVersion={draft.version} width={240} height={180}/>
          </section>
        ) : null}
        {draft.publicationStatus !== "archived" ? (
          <section className="workspace-detail-panel">
            <h2>Dərc idarəetməsi</h2>
            <PublicationForm id={id} version={draft.version} published={draft.publicationStatus === "published"} />
          </section>
        ) : (
          <p className="admin-footer-note">Arxivləşdirilmiş məhsul dərc edilə bilməz.</p>
        )}
      </div>
    </Storefront>
  );
}
