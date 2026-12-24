import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { Storefront } from "@/components/layout/storefront";
import { Button } from "@/components/ui/button";
import { ContentState } from "@/components/ui/content-state";
import { categories } from "@/features/catalog/categories";
import { publicProduct, availabilityLabels } from "@/features/catalog/public-read";
import { formatAzN } from "@/features/catalog/admin-read";
import { ProductVisual } from "@/features/catalog/product-visual";
import { DEMONSTRATION_COMMERCIAL_NOTICE } from "@/features/catalog/commercial-provenance";

export const dynamic = "force-dynamic";

const categoryNameMap: Record<string, string> = Object.fromEntries(categories.map((c) => [c.id, c.name]));

export default async function Product({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  let product;
  try {
    product = await publicProduct(id);
  } catch {
    return (
      <Storefront>
        <ContentState
          kind="error"
          title="Məhsul məlumatları müvəqqəti əlçatan deyil"
          description="Bir az sonra yenidən cəhd edin."
        />
      </Storefront>
    );
  }
  if (!product) notFound();

  const categoryName = categoryNameMap[product.category] ?? product.category;

  return (
    <Storefront>
      <nav className="product-breadcrumb" aria-label="Səhifə yolu">
        <Link href="/components">Komponentlər</Link>
        <span aria-hidden="true">/</span>
        <Link href={`/components?category=${product.category}`}>{categoryName}</Link>
      </nav>

      <article className="product-detail-shell">
        <div className="product-detail-visual">
          <ProductVisual
            id={id}
            category={product.category}
            commercialProvenance={product.commercial_provenance}
            manufacturer={product.manufacturer}
            model={product.model}
            visualState={product.visual_state}
            width={480}
            height={360}
          />
        </div>

        <div className="product-detail-info">
          <div className="product-detail-badges">
            <span className="product-category-pill">{categoryName}</span>
            <span className="product-category-pill">Mağaza təklifi</span>
          </div>

          <h1>
            {product.manufacturer} {product.model}
          </h1>

          <div className="product-detail-pricing">
            <p className="product-detail-price">{formatAzN(product.price_qepik)}</p>
            <p className="product-detail-stock">
              {availabilityLabels[product.availability]} · Stok: {product.stock_quantity}
            </p>
          </div>

          <div className="product-detail-notices">
            {product.commercial_provenance === "demonstration" ? (
              <p className="product-detail-notice">{DEMONSTRATION_COMMERCIAL_NOTICE}</p>
            ) : null}
            <p className="product-detail-notice">Qiymət məlumat xarakterlidir. Stok rezerv edilmir.</p>
          </div>

          <div className="product-detail-actions">
            <Button asChild>
              <Link href="/builder">PC yığ</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href={`/components?category=${product.category}`}>Kataloqa qayıt</Link>
            </Button>
            <Link className="text-link" href="/hardware">
              Avadanlıq istinad modellərinə bax
            </Link>
          </div>
        </div>
      </article>
    </Storefront>
  );
}
