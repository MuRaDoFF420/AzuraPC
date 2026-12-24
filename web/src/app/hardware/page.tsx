import Link from "next/link";
import { Storefront } from "@/components/layout/storefront";
import { ReferenceDirectory } from "@/features/catalog/reference-directory";

export const metadata = { title: "Avadanlıq modelləri | AzuraPC" };
export const dynamic = "force-dynamic";

export default function HardwarePage() {
  return (
    <Storefront>
      <div className="page-heading catalog-page-heading">
        <div>
          <h1>Avadanlıq modelləri</h1>
          <p>İstinad modellərində qiymət və stok göstərilmir.</p>
        </div>
        <div className="catalog-switch-bar">
          <Link className="text-link" href="/components">
            Mağaza təkliflərinə bax
          </Link>
        </div>
      </div>
      <ReferenceDirectory />
    </Storefront>
  );
}
