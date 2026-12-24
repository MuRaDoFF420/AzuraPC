"use client";
import type { BuilderProduct } from "./model";
import { referenceLabels } from "@/features/catalog/reference-labels";
import { specificationFields } from "@/features/catalog/specifications";
import { productIdentity } from "./model";

export function SelectedDetails({ item }: { item: BuilderProduct }) {
  return (
    <details
      className="selected-details"
      onKeyDown={(event) => {
        if (event.key === "Escape" && event.currentTarget.open) {
          event.preventDefault();
          event.currentTarget.open = false;
          event.currentTarget.querySelector("summary")?.focus();
        }
      }}
    >
      <summary>Haqqında məlumat</summary>
      <div className="selected-details-body">
        <p>Tam model: {productIdentity(item)}</p>
        <p>SKU: {item.partNumber ?? "Məlumat yoxdur"}</p>
        <dl className="specification-list">
          {Object.keys(specificationFields[item.category]).map((key) => {
            const value = item.specifications[key];
            return (
              <div key={key}>
                <dt>{referenceLabels[key]}</dt>
                <dd>
                  {value === null || value === undefined
                    ? "Məlumat yoxdur"
                    : Array.isArray(value)
                      ? value.join(", ") || "Məlumat yoxdur"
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
      </div>
    </details>
  );
}
