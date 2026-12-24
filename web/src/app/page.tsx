import Link from "next/link";
import { Suspense } from "react";
import { Showcase } from "@/features/showcase/showcase";
import { quotePolicy } from "@/features/workspace/quote-policy";
import Image from "next/image";
import { Storefront } from "@/components/layout/storefront";
import { categories } from "@/features/catalog/categories";
import { CategoryDiagram } from "@/features/catalog/category-diagram";
import { publicProducts, availabilityLabels } from "@/features/catalog/public-read";
import { formatAzN } from "@/features/catalog/admin-read";
import { ProductVisual } from "@/features/catalog/product-visual";
import { DEMONSTRATION_COMMERCIAL_NOTICE } from "@/features/catalog/commercial-provenance";

export const dynamic = "force-dynamic";

const categoryNameMap: Record<string, string> = Object.fromEntries(categories.map((c) => [c.id, c.name]));

async function FeaturedProductsSection() {
  let featured: Awaited<ReturnType<typeof publicProducts>>["items"] = [];
  try {
    const result = await publicProducts("", null, 1);
    const seenCategories = new Set<string>();
    for (const item of result.items) {
      if (!seenCategories.has(item.category)) {
        seenCategories.add(item.category);
        featured.push(item);
      }
      if (featured.length === 4) break;
    }
    if (featured.length < 4) {
      for (const item of result.items) {
        if (!featured.some((f) => f.id === item.id)) featured.push(item);
        if (featured.length === 4) break;
      }
    }
  } catch {
    featured = [];
  }

  if (featured.length === 0) return null;

  return (
    <section className="editorial selected-parts" aria-labelledby="featured-title">
      <div className="section-heading">
        <h2 id="featured-title">Kataloqdan seçimlər</h2>
        <Link className="text-link" href="/hardware">
          Avadanlıq modelləri
        </Link>
      </div>
      <div className="featured-grid">
        {featured.map((item) => (
          <article className="featured-card" key={item.id}>
            <div className="featured-card-meta">
              <span>{categoryNameMap[item.category] ?? item.category}</span>
              <span>{availabilityLabels[item.availability] ?? item.availability}</span>
            </div>
            <div className="featured-card-visual">
              <ProductVisual
                compact
                id={item.id}
                category={item.category}
                commercialProvenance={item.commercial_provenance}
                manufacturer={item.manufacturer}
                model={item.model}
                visualState={item.visual_state}
                width={280}
                height={160}
              />
            </div>
            <h3>
              <Link href={`/components/${item.id}`}>
                {item.manufacturer} {item.model}<span aria-hidden="true">&nbsp;↗</span>
              </Link>
            </h3>
            <p className="featured-price">{formatAzN(item.price_qepik)}</p>
            {item.commercial_provenance === "demonstration" ? (
              <p className="featured-provenance">{DEMONSTRATION_COMMERCIAL_NOTICE}</p>
            ) : null}
          </article>
        ))}
      </div>
    </section>
  );
}

export default function Home() {
  return (
    <Storefront>
      <Showcase />
      <section className="paper" id="kataloq" aria-labelledby="categories-title">
        <div className="editorial part-index">
          <header>
            <h2 id="categories-title">Komponentlər</h2>
            <Link className="line-link" href="/components">Bütün kataloq <span aria-hidden="true">↗</span></Link>
          </header>
          <nav aria-label="Komponent kateqoriyaları">
            {categories.map((category)=>(
              <Link key={category.id} href={`/components?category=${category.id}`}>
                <svg aria-hidden="true" viewBox="0 0 96 80" fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="round">
                  <CategoryDiagram category={category.id} />
                </svg>
                <strong>{category.name}</strong>
                <span aria-hidden="true">↗</span>
              </Link>
            ))}
          </nav>
        </div>
      </section>

      <Suspense fallback={null}>
        <FeaturedProductsSection />
      </Suspense>

      <section className="blueprint" aria-labelledby="build-title">
        <div className="editorial build-guide">
          <Image src="/studio/open.webp" alt="AzuraPC konseptinin ayrı-ayrı hissələri" width={2100} height={1300} unoptimized/>
          <div>
            <h2 id="build-title">Uyğunluğu yoxla</h2>
            <dl>
              <dt>Uyğundur</dt><dd>Yoxlanmış göstəricilər uyğun gəlir.</dd>
              <dt>Uyğun deyil</dt><dd>Uyğunsuz hissəni dəyiş.</dd>
              <dt>Yoxlanmalıdır</dt><dd>Təsdiqlənmiş məlumat çatışmır.</dd>
            </dl>
            <div className="studio-actions">
              <Link className="action-link" href="/builder">PC yığmağa başla <span aria-hidden="true">↗</span></Link>
              <Link href="/account/builds" className="line-link">Yığımlarım ↗</Link>
            </div>
            <p id="builder-status">Nümayiş kataloqu.{!quotePolicy() && " Təklif qəbulu dayandırılıb."}</p>
          </div>
        </div>
      </section>
    </Storefront>
  );
}
