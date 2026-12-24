import Link from "next/link";
import type { listQuotes, readQuote } from "./quotes";
import { statuses } from "./quote-contract";
import { priceSourceNotice, totalSourceNotice } from "@/features/catalog/commercial-provenance";
import { formatPrice } from "@/features/pc-builder/model";

export function QuoteList({
  data,
  base,
  page,
}: {
  data: Awaited<ReturnType<typeof listQuotes>> | null;
  base: string;
  page: number;
}) {
  if (!data)
    return (
      <p className="builder-form-alert" role="alert">
        Sorğular yüklənmədi.
      </p>
    );

  return (
    <>
      {data.items.length ? (
        <ul className="workspace-grid">
          {data.items.map((q) => (
            <li className="workspace-card" key={q.id}>
              <div className="workspace-card-meta">
                <span className="workspace-card-tag">{statuses[q.status]}</span>
                <span>{new Date(q.createdAt).toLocaleDateString("az-AZ")}</span>
              </div>
              <h2>
                <Link href={`${base}/${q.id}`}>Sorğu · {q.id}</Link>
              </h2>
              {q.needsReview ? <p className="workspace-review-flag">Texniki baxış tələb olunur</p> : null}
              <div className="workspace-card-footer">
                <Link className="text-link" href={`${base}/${q.id}`}>
                  Sorğuya bax
                </Link>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <div className="workspace-detail-panel">
          <p>Bu səhifədə sorğu yoxdur.</p>
        </div>
      )}

      <nav className="catalog-pagination workspace-pagination" aria-label="Sorğu səhifələri">
        {page > 1 ? (
          <Link className="pagination-link" href={`?page=${page - 1}`}>
            Əvvəlki
          </Link>
        ) : (
          <span className="pagination-link is-disabled" aria-disabled="true">
            Əvvəlki
          </span>
        )}
        <span className="pagination-page">Səhifə {page}</span>
        {data.more ? (
          <Link className="pagination-link" href={`?page=${page + 1}`}>
            Növbəti
          </Link>
        ) : (
          <span className="pagination-link is-disabled" aria-disabled="true">
            Növbəti
          </span>
        )}
      </nav>
    </>
  );
}

export function QuoteView({ quote: q }: { quote: Awaited<ReturnType<typeof readQuote>> }) {
  const snap = q.snapshot;
  const totalNotice = totalSourceNotice(snap.items);

  return (
    <div className="quote-detail-stack">
      <section className="workspace-detail-panel">
        <div className="quote-summary-header">
          <div>
            <p className="quote-receipt-line">
              Sorğu qəbul edildi · {new Date(q.createdAt).toLocaleString("az-AZ")}
            </p>
            <p className="quote-id-line">İstinad: {q.id}</p>
          </div>
          <h2 className="quote-status-heading">{statuses[q.status]}</h2>
        </div>

        <p className="workspace-total-note">
          {snap.total === null
            ? `Qiymət natamamdır · yalnız qiymətli hissələr: ${formatPrice(snap.subtotal)}`
            : `Göndərilən anda təxmini cəm: ${formatPrice(snap.total)}`}
        </p>
        {totalNotice ? <p className="quote-sub-note">{totalNotice}</p> : null}
      </section>

      <section className="workspace-detail-panel">
        <h3>Göndərilmiş yığım</h3>
        <ul className="workspace-grid">
          {snap.items.map(({ product: p, quantity }) => {
            const notice = priceSourceNotice(p);
            return (
              <li className="workspace-card" key={p.id}>
                <strong>
                  {p.manufacturer} {p.model}
                </strong>
                <p>
                  {formatPrice(p.price_qepik)} × {quantity} ·{" "}
                  {formatPrice(p.price_qepik === null ? null : p.price_qepik * quantity)}
                </p>
                {notice ? <p className="quote-sub-note">{notice}</p> : null}
                <p className="quote-sub-note">
                  Model: {p.canonicalId}
                  {p.selectionType === "offer" ? ` · Təklif: ${p.id}` : " · İstinad modeli"}
                </p>
                {p.partNumber ? <p className="quote-sub-note">SKU: {p.partNumber}</p> : null}
              </li>
            );
          })}
        </ul>
      </section>

      <section className="workspace-detail-panel">
        <h3>İlkin uyğunluq nəticələri</h3>
        {q.needsReview ? (
          <p className="workspace-review-flag">Texniki baxış tələb olunur. Müştəri yoxlanmalı nəticələri təsdiqləyib.</p>
        ) : null}
        <ul className="quote-findings-list">
          {snap.findings.map((f) => (
            <li key={f.rule}>{f.reasonAz}</li>
          ))}
        </ul>
        <p className="quote-sub-note">Əlaqə: {[q.contact.email, q.contact.phone].filter(Boolean).join(" · ")}</p>
        {q.message ? <p className="quote-sub-note">Müştərinin qeydi: {q.message}</p> : null}
      </section>

      <section className="workspace-detail-panel">
        <h3>Status tarixçəsi</h3>
        <ol className="quote-timeline">
          <li>Yeni · {new Date(q.createdAt).toLocaleString("az-AZ")}</li>
          {q.events.map((e) => (
            <li key={e.seq}>
              <strong>
                {statuses[e.status]} · {new Date(e.createdAt).toLocaleString("az-AZ")}
              </strong>
              {e.reply ? <p>{e.reply}</p> : null}
            </li>
          ))}
        </ol>
        <p className="quote-sub-note">Bu, insan tərəfindən baxılacaq təklif sorğusudur. Stok rezervasiya edilməyib.</p>
      </section>
    </div>
  );
}
