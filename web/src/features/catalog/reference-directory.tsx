"use client";
import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { categories } from "./categories";
import type { HardwareCategory } from "./specifications";
import type { ReferenceModel } from "./reference-read";
import { ReferenceDetails } from "./reference-details";
import { Button } from "@/components/ui/button";
import "./reference.css";

export function isInstallableReference(item: ReferenceModel) {
  return (
    item.category !== "gpu" ||
    item.specifications.identityKind === "board" ||
    item.specifications.identityKind === "reference_card"
  );
}

type Result = {
  items: ReferenceModel[];
  more: boolean;
  facets: { kind: string; value: string }[];
  facetsTruncated: boolean;
};

export function ReferenceDirectory({
  category,
  onSelect,
}: {
  category?: HardwareCategory;
  onSelect?: (item: ReferenceModel) => void;
}) {
  const [filter, setFilter] = useState({
    category: category ?? "cpu",
    query: "",
    manufacturer: "",
    family: "",
    series: "",
    subtype: "",
    page: "1",
  });
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const effectiveCategory = category ?? filter.category;
  const query = new URLSearchParams({ ...filter, category: effectiveCategory }).toString();

  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/hardware?${query}`, { signal: controller.signal, cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error();
        return response.json() as Promise<Result>;
      })
      .then((value) => {
        if (!controller.signal.aborted) {
          setResult(value);
          setError(false);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setError(true);
      });
    return () => controller.abort();
  }, [query, retry]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setResult(null);
    setError(false);
    setRetry((value) => value + 1);
    setFilter({
      category: effectiveCategory,
      query: String(data.get("query") ?? ""),
      manufacturer: String(data.get("manufacturer") ?? ""),
      family: String(data.get("family") ?? ""),
      series: String(data.get("series") ?? ""),
      subtype: String(data.get("subtype") ?? ""),
      page: "1",
    });
  }

  return (
    <section className="reference-directory" aria-label="Təsdiqlənmiş modellər">
      {!category ? (
        <nav className="reference-categories" aria-label="Model kateqoriyaları">
          {categories.map((item) => (
            <Button
              key={item.id}
              variant="outline"
              size="sm"
              aria-pressed={effectiveCategory === item.id}
              onClick={() => {
                setResult(null);
                setError(false);
                setRetry((value) => value + 1);
                setFilter({
                  category: item.id,
                  query: "",
                  manufacturer: "",
                  family: "",
                  series: "",
                  subtype: "",
                  page: "1",
                });
              }}
            >
              {item.name}
            </Button>
          ))}
        </nav>
      ) : null}

      <form className="reference-filters" onSubmit={submit} key={`${effectiveCategory}-${filter.manufacturer}`}>
        <label>
          Model və ya SKU
          <input type="search" name="query" maxLength={200} placeholder="Model adı və ya SKU" defaultValue={filter.query} />
        </label>
        {(
          [
            ["manufacturer", "İstehsalçı"],
            ["family", "Ailə"],
            ["series", "Seriya"],
            ["subtype", "Alt növ"],
          ] as const
        ).map(([kind, label]) => (
          <label key={kind}>
            {label}
            <select aria-label={label} name={kind} defaultValue={filter[kind]}>
              <option value="">Hamısı</option>
              {[
                ...new Set([
                  filter[kind],
                  ...(result?.facets.filter((item) => item.kind === kind).map((item) => item.value) ?? []),
                ]),
              ]
                .filter(Boolean)
                .map((value) => (
                  <option key={value}>{value}</option>
                ))}
            </select>
          </label>
        ))}
        <Button type="submit" variant="outline" size="sm">
          Axtar
        </Button>
      </form>

      {error ? (
        <div className="reference-state" role="alert">
          <p>Kataloq yüklənmədi.</p>
          <Button
            size="sm"
            onClick={() => {
              setError(false);
              setResult(null);
              setRetry((value) => value + 1);
            }}
          >
            Yenidən cəhd et
          </Button>
        </div>
      ) : !result ? (
        <div className="reference-state" role="status">
          <p>Modellər yüklənir…</p>
        </div>
      ) : (
        <>
          {result.facetsTruncated ? (
            <p className="reference-facet-note">Filtr siyahısı məhduddur. Dəqiq model və ya SKU ilə axtarın.</p>
          ) : null}
          {!result.items.length ? (
            <div className="reference-state" role="status">
              <p>Nəticə tapılmadı. Bu seçim üzrə təsdiqlənmiş model yoxdur.</p>
            </div>
          ) : (
            <div className="reference-grid">
              {result.items.map((item) => (
                <article className="reference-card" key={item.id}>
                  <div className="reference-card-top">
                    <span className="reference-mark" aria-hidden="true">
                      {categories.find((value) => value.id === item.category)?.short}
                    </span>
                    <span className="reference-badge">İstinad modeli</span>
                  </div>
                  <p className="reference-manufacturer">{item.manufacturer}</p>
                  {onSelect ? <h3>{item.model}</h3> : <h2>{item.model}</h2>}
                  <div className="reference-meta">
                    <p>SKU: {item.part_number ?? "Məlumat yoxdur"}</p>
                    <p>{typeof item.specifications.series === "string" ? item.specifications.series : "Seriya məlum deyil"}</p>
                  </div>
                  <ReferenceDetails item={item} />
                  <div className="reference-card-actions">
                    {isInstallableReference(item) ? (
                      onSelect ? (
                        <Button variant="outline" size="sm" onClick={() => onSelect(item)}>
                          PC yığımında seç
                        </Button>
                      ) : (
                        <Link className="text-link" href={`/builder?model=${item.id}`}>
                          PC yığımında seç
                        </Link>
                      )
                    ) : (
                      <p className="reference-blocked-note">
                        Konkret qrafik kart kimliyi təsdiqlənməyib; yığım üçün seçilə bilməz.
                      </p>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
          <nav className="reference-pagination" aria-label="Model səhifələri">
            <Button
              variant="outline"
              size="sm"
              disabled={filter.page === "1"}
              onClick={() => {
                setResult(null);
                setFilter((value) => ({ ...value, page: String(Number(value.page) - 1) }));
              }}
            >
              Əvvəlki
            </Button>
            <span className="pagination-page">Səhifə {filter.page}</span>
            <Button
              variant="outline"
              size="sm"
              disabled={!result.more}
              onClick={() => {
                setResult(null);
                setFilter((value) => ({ ...value, page: String(Number(value.page) + 1) }));
              }}
            >
              Növbəti
            </Button>
          </nav>
        </>
      )}
    </section>
  );
}
