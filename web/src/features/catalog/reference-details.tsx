"use client";
import Link from "next/link";
import type { ReferenceModel } from "./reference-read";
import { referenceLabels } from "./reference-labels";
import { specificationFields } from "./specifications";
import { categories } from "./categories";
import { formatPrice } from "@/features/pc-builder/model";

// Native disclosure supplies keyboard/touch and screen-reader semantics without a modal focus trap.
export function ReferenceDetails({ item }: { item: ReferenceModel }) {
  return (
    <details
      className="reference-details"
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.currentTarget.open = false;
          event.currentTarget.querySelector("summary")?.focus();
        }
      }}
    >
      <summary>Haqqında məlumat</summary>
      <div className="reference-details-body">
        <p className="reference-details-category">
          {categories.find((category) => category.id === item.category)?.name}
        </p>
        <p>
          {typeof item.specifications.summaryAz === "string"
            ? item.specifications.summaryAz
            : "Bu dəqiq model üçün ayrıca təsviri məlumat yoxdur."}
        </p>
        <dl className="specification-list">
          <div>
            <dt>İstehsalçı</dt>
            <dd>{item.manufacturer}</dd>
          </div>
          <div>
            <dt>Dəqiq model</dt>
            <dd>{item.model}</dd>
          </div>
          <div>
            <dt>SKU / part nömrəsi</dt>
            <dd>{item.part_number ?? "Məlumat yoxdur"}</dd>
          </div>
          {Object.keys(specificationFields[item.category])
            .filter((key) => key !== "summaryAz")
            .map((key) => {
              const value = item.specifications[key];
              return (
                <div key={key}>
                  <dt>{referenceLabels[key]}</dt>
                  <dd>
                    {value === undefined || value === null || (Array.isArray(value) && !value.length)
                      ? "Məlumat yoxdur"
                      : Array.isArray(value)
                        ? value.join(", ")
                        : typeof value === "boolean"
                          ? value
                            ? "Bəli"
                            : "Xeyr"
                          : String(value)}
                  </dd>
                </div>
              );
            })}
        </dl>
        <a className="reference-source-link" href={item.source_url} target="_blank" rel="noopener noreferrer">
          Rəsmi mənbəni aç
        </a>
        {item.offer_id !== null && item.price_qepik !== null ? (
          <p className="reference-offer-line">
            <Link href={`/components/${item.offer_id}`}>Mağaza təklifinə bax</Link> — {formatPrice(item.price_qepik)}
          </p>
        ) : (
          <p className="reference-offer-line">Qiymət mövcud deyil. Satış təklifi yoxdur.</p>
        )}
        <p className="reference-disclaimer">
          Göstərilməyən sahələr məlum deyil. Ölçü, BIOS, montaj və enerji tələbləri ayrıca yoxlanmalıdır.
        </p>
      </div>
    </details>
  );
}
