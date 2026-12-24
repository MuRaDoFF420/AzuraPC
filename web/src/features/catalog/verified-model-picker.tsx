"use client";

import { useState } from "react";
import type { AdminCatalogItem } from "./admin-read";

const categoryNames: Record<AdminCatalogItem["category"], string> = { cpu: "CPU", gpu: "GPU", motherboard: "Ana plata", ram: "RAM", storage: "Yaddaş", psu: "Enerji bloku", case: "Korpus", cooling: "Soyutma", accessory: "Aksesuarlar" };

function SpecificationList({ specifications }: { specifications: Record<string, unknown> }) {
  const values = Object.entries(specifications);
  if (!values.length) return <p className="catalog-unknown">Təsdiqlənmiş texniki məlumat yoxdur.</p>;
  return <dl className="specification-list">{values.map(([key, value]) => <div key={key}><dt>{key}</dt><dd>{value === null ? "Məlumat yoxdur" : Array.isArray(value) ? value.join(", ") : typeof value === "boolean" ? value ? "Bəli" : "Xeyr" : String(value)}</dd></div>)}</dl>;
}

export function VerifiedModelPicker({ items, selectedId, onSelect }: { items: AdminCatalogItem[]; selectedId?: string; onSelect?: (id: string) => void }) {
  const [chosen, setChosen] = useState(selectedId ?? "");
  const selected = items.find(item => item.id === chosen) ?? null;
  return <section className="verified-picker" aria-labelledby="verified-picker-title">
    <div><p className="section-caption">Yalnız oxunur</p><h2 id="verified-picker-title">Təsdiqlənmiş model seçimi</h2><p>Modeli seçib texniki məlumatları yoxlayın. Seçim məhsulu saxlamır və dərc etmir.</p></div>
    <div className="verified-options" role="listbox" aria-label="Təsdiqlənmiş modellər">
      {items.map(item => <button type="button" role="option" aria-selected={chosen === item.id} key={item.id} onClick={() => { setChosen(item.id); onSelect?.(item.id); }}><strong>{item.manufacturer} {item.model}</strong><span>{categoryNames[item.category]} · {item.partNumber ?? "Part nömrəsi yoxdur"}</span></button>)}
    </div>
    {selected ? <div className="picker-preview" aria-live="polite"><p className="section-caption">Seçilmiş kanonik UUID</p><code>{selected.id}</code><h3>{selected.manufacturer} {selected.model}</h3><SpecificationList specifications={selected.specifications} /><a href={selected.sourceUrl} target="_blank" rel="noopener noreferrer">Rəsmi mənbəni aç</a></div> : <p className="catalog-unknown">Detalları görmək üçün model seçin.</p>}
  </section>;
}

export { SpecificationList, categoryNames };
