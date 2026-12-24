import Link from "next/link";
import { Storefront } from "@/components/layout/storefront";
import { Button } from "@/components/ui/button";
import { readBuild } from "@/features/workspace/builds";
import { customerPage, pageData } from "@/features/workspace/pages";
import { uuid } from "@/features/workspace/server";
import { DeleteBuild } from "@/features/workspace/build-actions";
import { formatPrice } from "@/features/pc-builder/model";

export default async function BuildDetail({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string }>;
}) {
  const { id } = await params;
  const actor = await customerPage(`/account/builds/${id}`);
  const b = await pageData(() => readBuild(actor, uuid(id)));
  if (!b)
    return (
      <Storefront>
        <p className="builder-form-alert" role="alert">
          Yığım yüklənmədi.
        </p>
      </Storefront>
    );

  const savedFlag = (await searchParams).saved === "1";

  return (
    <Storefront>
      <section className="page-heading">
        <Link className="text-link" href="/account/builds">
          Yığımlarım
        </Link>
        <h1>{b.name}</h1>
        {savedFlag ? (
          <p className="workspace-saved-banner" role="status">
            Yığım saxlanılıb.
          </p>
        ) : null}
      </section>

      <section className="workspace-detail-panel">
        <ul className="workspace-line-list">
          {b.lines.map((l) => (
            <li key={l.id}>
              <span>
                {l.label} × {l.quantity}
              </span>
              <strong>
                {b.review.issues.find((i) => i.id === l.id)?.reason ??
                  formatPrice(b.review.items.find((i) => i.product.id === l.id)?.product.price_qepik ?? null)}
              </strong>
            </li>
          ))}
        </ul>

        <p className="workspace-total-note">
          Qiymətlər və əlçatanlıq yenidən yoxlanılıb.{" "}
          <strong>{b.review.total === null ? "Ümumi qiymət natamamdır." : formatPrice(b.review.total)}</strong>
        </p>

        <div className="workspace-detail-actions">
          <Button asChild>
            <Link href={`/builder?saved=${b.id}`}>Yığımı aç və redaktə et</Link>
          </Button>
          <DeleteBuild id={id} version={b.version} />
        </div>
      </section>
    </Storefront>
  );
}
