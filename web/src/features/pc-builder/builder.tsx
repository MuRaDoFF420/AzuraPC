"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { categories } from "@/features/catalog/categories";
import { ProductVisual } from "@/features/catalog/product-visual";
import { Button } from "@/components/ui/button";
import { ContentState } from "@/components/ui/content-state";
import type { HardwareCategory } from "@/features/catalog/specifications";
import { Assembly } from "./assembly";
import { SelectedDetails } from "./selected-details";
import { ReferenceDirectory, isInstallableReference } from "@/features/catalog/reference-directory";
import type { ReferenceModel } from "@/features/catalog/reference-read";
import { SaveBuild } from "@/features/workspace/build-actions";
import { QuoteForm } from "@/features/workspace/quote-form";
import { DEMONSTRATION_COMMERCIAL_NOTICE, totalSourceNotice } from "@/features/catalog/commercial-provenance";
import { jsonRequest } from "@/features/workspace/client";
import type { readBuild } from "@/features/workspace/builds";
import type { ReviewedBuild } from "./resolve";
import { groupItems, selectionOf, selections, type SelectionIssue } from "./selection";
import {
  allowsMultiple,
  compactProductLabel,
  evaluateCompatibility,
  formatPrice,
  itemCount,
  productIdentity,
  removeProduct,
  selectProduct,
  selectedItems,
  setQuantity,
  totalQepik,
  type Build,
  type BuilderProduct,
} from "./model";
import "./builder.css";

const labels = { compatible: "Uyğundur", incompatible: "Uyğun deyil", unknown: "Yoxlanmalıdır" };
const priority = { incompatible: 0, unknown: 1, compatible: 2 };
const related: Record<string, HardwareCategory[]> = {
  "cpu-socket":["cpu","motherboard"],"cpu-bios":["cpu","motherboard"],
  "ram-generation":["ram","motherboard"],"ram-limits":["ram","motherboard"],
  "board-case":["motherboard","case"],"cooler-socket":["cooling","cpu"],
  "cooler-height":["cooling","case"],"radiator-case":["cooling","case"],
  "gpu-case-length":["gpu","case"],"psu-case-form-factor":["psu","case"],
  "storage-connections":["storage","motherboard"],"psu-rating":["psu","gpu","cpu"],
  "gpu-power-connectors":["psu","gpu"],
};

type Saved = Awaited<ReturnType<typeof readBuild>>;

export function Builder({
  intake,
  role,
  email,
  initial,
  resume = false,
}: {
  intake: boolean;
  role?: string;
  email?: string;
  initial?: Saved;
  resume?: boolean;
}) {
  const router = useRouter();
  const [active, setActive] = useState<HardwareCategory>("cpu");
  const [build, setBuild] = useState<Build>(() => groupItems(initial?.review.items ?? []));
  const [issues, setIssues] = useState<SelectionIssue[]>(initial?.review.issues ?? []);
  const [page, setPage] = useState(1);
  const [retry, setRetry] = useState(0);
  const [catalog, setCatalog] = useState<{
    items: BuilderProduct[];
    more: boolean;
    state: "loading" | "ready" | "error";
  }>({ items: [], more: false, state: "loading" });
  const [announcement, setAnnouncement] = useState("");
  const [source, setSource] = useState<"offer" | "reference">("offer");
  const [checking, setChecking] = useState(resume);
  const [restoreFailed, setRestoreFailed] = useState(false);
  const current = categories.find((category) => category.id === active)!;
  const activeItems = selectedItems(build, active);
  const count = itemCount(build);
  const results = evaluateCompatibility(build).sort((a,b)=>priority[a.state]-priority[b.state]);
  const unpriced = selectedItems(build)
    .filter((item) => item.product.price_qepik === null)
    .reduce((sum, item) => sum + item.quantity, 0);
  const total = totalQepik(build);
  const totalNotice = totalSourceNotice(selectedItems(build));

  const compatibleCount = results.filter((r) => r.state === "compatible").length;
  const incompatibleCount = results.filter((r) => r.state === "incompatible").length;
  const unknownCount = results.filter((r) => r.state === "unknown").length;
  const unavailable = selectedItems(build).filter(({product:p,quantity:q})=>
    p.availability!=="available"||q>p.stock_quantity).length + issues.length;
  const availability = unavailable ? `${unavailable} seçim üzrə mövcudluğu yoxlayın`
    : count ? "Seçilmiş say stok həddindədir" : "Hissə seçilməyib";
  const worst = incompatibleCount ? "incompatible" : unknownCount || issues.length ? "unknown" : "compatible";
  const amount = count > unpriced ? formatPrice(total) : "Hesablanmayıb";

  async function recheck() {
    if (!count && !issues.length) return;
    setChecking(true);
    try {
      const lines = [...selectionOf(build), ...issues.map(({ id, quantity, selectionType }) => ({ id, quantity, selectionType }))];
      const data = await jsonRequest<ReviewedBuild>("/api/builder/revalidate", "POST", { lines });
      setBuild(groupItems(data.items));
      setIssues(data.issues);
      setAnnouncement("Seçimlər yenidən yoxlanıldı.");
    } catch {
      setAnnouncement("Seçimlər yenidən yoxlanıla bilmədi. Son yoxlamanın nəticəsi göstərilir.");
    } finally {
      setChecking(false);
    }
  }

  function choose(product: BuilderProduct) {
    if (
      checking ||
      (selectedItems(build).length + issues.length >= 64 && !activeItems.some((i) => i.product.id === product.id)) ||
      activeItems.some((i) => i.product.id === product.id && i.quantity >= 64)
    ) {
      setAnnouncement("Seçim həddinə çatılıb.");
      return;
    }
    const repeated = allowsMultiple(product) && activeItems.some((item) => item.product.id === product.id);
    setBuild((value) => selectProduct(value, product));
    setAnnouncement(
      repeated
        ? `${productIdentity(product)} sayı artırıldı.`
        : `${current.name}: ${productIdentity(product)} seçildi.`,
    );
  }

  async function chooseReference(item: ReferenceModel) {
    setChecking(true);
    try {
      const response = await fetch(`/api/hardware/${item.id}`, { cache: "no-store" });
      if (!response.ok) throw new Error();
      const currentReference: ReferenceModel = await response.json();
      if (!isInstallableReference(currentReference)) throw new Error();
      choose({
        id: currentReference.id,
        canonicalId: currentReference.id,
        selectionType: "reference",
        manufacturer: currentReference.manufacturer,
        model: currentReference.model,
        category: currentReference.category,
        partNumber: currentReference.part_number,
        specifications: currentReference.specifications,
        price_qepik: null,
        stock_quantity: 0,
        availability: "reference",
      });
    } catch {
      setAnnouncement("Model hazırda seçilə bilmir. Kataloqu yeniləyin.");
    } finally {
      setChecking(false);
    }
  }

  useEffect(() => {
    if (!resume) return;
    let activeFlag = true;
    async function restore() {
      try {
        const raw = sessionStorage.getItem("azurapc.pending-lines");
        if (!raw) return;
        const lines = selections.parse(JSON.parse(raw));
        const data = await jsonRequest<ReviewedBuild>("/api/builder/revalidate", "POST", { lines });
        if (activeFlag) {
          setBuild(groupItems(data.items));
          setIssues(data.issues);
          setAnnouncement("Müvəqqəti yığım bərpa edildi.");
        }
      } catch {
        if (activeFlag) {
          setRestoreFailed(true);
          setAnnouncement("Müvəqqəti yığım bərpa olunmadı. Səhifəni yeniləyin.");
        }
      } finally {
        if (activeFlag) setChecking(false);
      }
    }
    void restore();
    return () => {
      activeFlag = false;
    };
  }, [resume]);

  function enter(path: string) {
    try {
      const lines = [...selectionOf(build), ...issues.map(({ id, quantity, selectionType }) => ({ id, quantity, selectionType }))];
      if (lines.length) sessionStorage.setItem("azurapc.pending-lines", JSON.stringify(lines));
      else sessionStorage.removeItem("azurapc.pending-lines");
      router.push(
        `/${path}?returnTo=${encodeURIComponent(initial ? `/builder?saved=${initial.id}&resume=1` : "/builder?resume=1")}`,
      );
    } catch {
      setAnnouncement("Müvəqqəti yığımı saxlamaq mümkün olmadı.");
    }
  }

  useEffect(() => {
    if (initial || resume) return;
    const id = new URLSearchParams(window.location.search).get("model");
    if (!id || !/^[a-f0-9-]{36}$/i.test(id)) return;
    const controller = new AbortController();
    fetch(`/api/hardware/${id}`, { signal: controller.signal, cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error();
        return response.json() as Promise<ReferenceModel>;
      })
      .then((item) => {
        if (controller.signal.aborted || !isInstallableReference(item)) return;
        setActive(item.category);
        setSource("reference");
        const product: BuilderProduct = {
          id: item.id,
          canonicalId: item.id,
          selectionType: "reference",
          manufacturer: item.manufacturer,
          model: item.model,
          category: item.category,
          partNumber: item.part_number,
          specifications: item.specifications,
          price_qepik: null,
          stock_quantity: 0,
          availability: "reference",
        };
        setBuild((value) => selectProduct(value, product));
        setAnnouncement(`${item.model} seçildi. Qiymət mövcud deyil.`);
      })
      .catch(() => {
        if (!controller.signal.aborted) setAnnouncement("Model artıq əlçatan deyil və ya yoxlanıla bilmədi.");
      });
    return () => controller.abort();
  }, [initial, resume]);

  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/builder/products?category=${active}&page=${page}`, { signal: controller.signal, cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error();
        return response.json() as Promise<{ items: BuilderProduct[]; more: boolean }>;
      })
      .then((data) => {
        if (!controller.signal.aborted) setCatalog({ ...data, state: "ready" });
      })
      .catch(() => {
        if (!controller.signal.aborted) setCatalog({ items: [], more: false, state: "error" });
      });
    return () => controller.abort();
  }, [active, page, retry]);

  function activate(category: HardwareCategory) {
    if (category !== active) {
      setActive(category);
      setPage(1);
      setCatalog({ items: [], more: false, state: "loading" });
    }
  }

  function paginate(next: number) {
    setPage(next);
    setCatalog({ items: [], more: false, state: "loading" });
  }

  function correct(category: HardwareCategory) {
    activate(category);
    const target = document.getElementById("product-panel-title");
    target?.focus({preventScroll:true});
    target?.scrollIntoView({block:"start",behavior:"instant"});
  }

  return (
    <>
      <div className="page-heading builder-page-heading">
        <div>
          <h1>PC yığ</h1>
          {initial && <p>Saxlanmış yığım: {initial.name}</p>}
        </div>

        <dl className="builder-status-strip" aria-label="Cari konfiqurasiya xülasəsi">
          <div>
            <dt>Seçilmiş hissələr</dt>
            <dd>{count} hissə</dd>
          </div>
          <div>
            <dt>Uyğunluq yoxlaması</dt>
            <dd>
              {incompatibleCount > 0
                ? `${incompatibleCount} uyğunsuzluq`
                : `${compatibleCount} uyğun · ${unknownCount} yoxlanmalı`}
            </dd>
          </div>
          <div>
            <dt>{unpriced||issues.length?"Natamam cəm":"Təxmini cəm"}</dt>
            <dd>{amount}{totalNotice && <small>{totalSourceNotice(selectedItems(build),true)}</small>}</dd>
          </div>
        </dl>
      </div>

      <details className="build-overview" id="build-overview">
        <summary>
          Yığımım · {count} hissə
          <strong>{unpriced||issues.length?"Natamam cəm":"Təxmini cəm"}: {amount}</strong>
          <span data-state={worst}>{incompatibleCount?`${incompatibleCount} ziddiyyət`:labels[worst]} · {availability}</span>
          {totalNotice && <small>{totalSourceNotice(selectedItems(build),true)}</small>}
        </summary>
        <p>{incompatibleCount} ziddiyyət · {unknownCount} naməlum · {compatibleCount} uyğun</p>
        <a href="#compatibility-title">Uyğunluğu yoxla</a>
        <a href="#summary-title">Seçimləri idarə et</a>
      </details>
      {!intake && <p className="intake-closed" id="intake-closed">Təklif qəbulu bağlıdır. Yığımı hesabınızda saxlaya bilərsiniz.</p>}

      <p className="builder-live-status" data-has-message={announcement ? "true" : undefined} role="status">
        {announcement}
      </p>

      {issues.length > 0 ? (
        <section className="builder-issues-banner" aria-label="Yoxlanmalı seçimlər">
          <h2>Yoxlanmalı seçimlər</h2>
          <ul>
            {issues.map((i) => (
              <li key={i.id}>
                <span>
                  {initial?.lines.find((l) => l.id === i.id)?.label ?? i.id} × {i.quantity}: {i.reason}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  type="button"
                  onClick={() => setIssues((old) => old.filter((l) => l.id !== i.id))}
                >
                  Bu seçimi çıxar
                </Button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <fieldset disabled={checking} className="builder-fieldset">
        <legend className="sr-only">Yığım seçimləri</legend>
        <div className="pc-workbench">
          <nav className="pc-categories" id="pc-categories" aria-label="Komponent kateqoriyaları">
            <h2>Komponentlər</h2>
            {categories.map((category) => {
              const items = selectedItems(build, category.id);
              const quantity = items.reduce((sum, item) => sum + item.quantity, 0);
              return (
                <button
                  key={category.id}
                  type="button"
                  data-has-selection={items.length > 0 ? "true" : undefined}
                  aria-pressed={active === category.id}
                  aria-controls="product-panel"
                  onClick={() => window.matchMedia("(max-width:1100px)").matches?correct(category.id):activate(category.id)}
                >
                  <strong>{category.name}</strong>
                  <small>
                    {items.length
                      ? `✓ ${quantity} ədəd`
                      : "Seçilməyib"}
                  </small>
                </button>
              );
            })}
          </nav>

          <Assembly build={build} active={active} onActivate={activate} />

          <section
            className="pc-products"
            id="product-panel"
            aria-labelledby="product-panel-title"
            aria-busy={catalog.state === "loading"}
          >
            <div className="assembly-heading">
              <h2 id="product-panel-title" tabIndex={-1}>{current.name}</h2>
              <span>{page}. səhifə</span>
            </div>
            <p className="pc-panel-detail">{current.detail}</p>
            <nav className="picker-jumps" aria-label="Yığım bölmələri">
              <a href="#pc-categories">Kateqoriyalar</a>
              <a href="#summary-title">Yığımım · {count}</a>
            </nav>

            <div className="reference-categories pc-source-tabs">
              <Button variant="outline" size="sm" aria-pressed={source === "offer"} onClick={() => setSource("offer")}>
                Mağaza təklifləri
              </Button>
              <Button
                variant="outline"
                size="sm"
                aria-pressed={source === "reference"}
                onClick={() => setSource("reference")}
              >
                İstinad modelləri
              </Button>
            </div>

            {source === "reference" ? (
              <div aria-busy={checking}>
                <ReferenceDirectory key={active} category={active} onSelect={chooseReference} />
              </div>
            ) : null}

            <div hidden={source !== "offer"}>
              {catalog.state === "loading" ? (
                <p className="pc-loading-note" role="status">
                  Komponentlər yüklənir…
                </p>
              ) : catalog.state === "error" ? (
                <ContentState
                  kind="error"
                  title="Kataloq yüklənmədi"
                  description="Bağlantını yoxlayıb yenidən cəhd edin."
                >
                  <Button
                    variant="outline"
                    onClick={() => {
                      setCatalog({ items: [], more: false, state: "loading" });
                      setRetry((value) => value + 1);
                    }}
                  >
                    Yenidən cəhd et
                  </Button>
                </ContentState>
              ) : catalog.items.length === 0 ? (
                <ContentState
                  title="Bu kateqoriyada mağaza təklifi yoxdur"
                  description="Dərc edilmiş, qiymətli və əlçatan məhsul hələ yoxdur. Təsdiqlənmiş qiymətsiz modellər üçün İstinad modellərinə baxın."
                />
              ) : (
                <ul className="pc-product-list">
                  {catalog.items.map((product) => {
                    const selected = activeItems.find((item) => item.product.id === product.id);
                    const multi = allowsMultiple(product);
                    return (
                      <li key={product.id} className="pc-offer-card" data-selected={!!selected}>
                        <div className="pc-offer-heading">
                          <ProductVisual {...product} width={80} height={64} compact />
                          <h3 title={compactProductLabel(product)}>{productIdentity(product)}</h3>
                        </div>
                        <div className="pc-offer-meta-row">
                          <p className="pc-offer-price">{formatPrice(product.price_qepik)}</p>
                          <small>
                            {product.availability === "available"
                              ? `Stok: ${product.stock_quantity}`
                              : product.availability === "on_request"
                                ? "Sorğu əsasında dəqiqləşdirilir"
                                : "Mövcud deyil"}
                          </small>
                        </div>
                        {product.commercialProvenance === "demonstration" ? (
                          <p className="pc-offer-provenance">{DEMONSTRATION_COMMERCIAL_NOTICE}</p>
                        ) : null}
                        <details className="pc-offer-details" onKeyDown={event => {
                          if (event.key === "Escape" && event.currentTarget.open) {
                            event.preventDefault();
                            event.currentTarget.open = false;
                            event.currentTarget.querySelector("summary")?.focus();
                          }
                        }}>
                          <summary>Tam model məlumatı</summary>
                          <p>{productIdentity(product)}</p>
                          <p>SKU: {product.partNumber ?? "Məlumat yoxdur"}</p>
                        </details>
                        <Button
                          variant={selected ? "default" : "outline"}
                          size="sm"
                          disabled={!multi && selected?.product.id === product.id}
                          onClick={() => choose(product)}
                        >
                          {multi
                            ? selected
                              ? `Daha birini əlavə et (${selected.quantity})`
                              : "Yığıma əlavə et"
                            : selected
                              ? "Seçilib"
                              : activeItems.length
                                ? "Seçimi əvəz et"
                                : "Seç"}
                        </Button>
                      </li>
                    );
                  })}
                </ul>
              )}
              <div className="pc-pagination">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page === 1 || catalog.state === "loading"}
                  onClick={() => paginate(page - 1)}
                >
                  Əvvəlki
                </Button>
                <span className="pagination-page">Səhifə {page}</span>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={!catalog.more || catalog.state !== "ready"}
                  onClick={() => paginate(page + 1)}
                >
                  Növbəti
                </Button>
              </div>
            </div>
          </section>
        </div>

        <div className="pc-review">
          <section className="pc-compatibility" aria-labelledby="compatibility-title">
            <div className="assembly-heading">
              <h2 id="compatibility-title" tabIndex={-1}>İlkin uyğunluq</h2>
              <span className="compatibility-pill">
                {incompatibleCount} ziddiyyət · {unknownCount} naməlum · {compatibleCount} uyğun
              </span>
            </div>
            <p>Yalnız təsdiqlənmiş göstəricilər yoxlanır. Tam uyğunluğa zəmanət verilmir.</p>
            <details className="compatibility-rules" key={incompatibleCount} open={count > 0 || incompatibleCount > 0}>
              <summary>Yoxlamalar ({results.length})</summary>
              <ul>
              {results.map((result) => (
                <li key={result.rule} data-state={result.state}>
                  <strong>{labels[result.state]}</strong>
                  <p>{result.reasonAz}</p>
                  {result.state!=="compatible" && <div className="correct-selection">
                    {categories.filter(category=>related[result.rule]?.includes(category.id)).map(category=>
                      <button type="button" key={category.id} onClick={()=>correct(category.id)}>
                        {category.name} ↗
                      </button>)}
                  </div>}
                </li>
              ))}
              </ul>
            </details>
            <p className="pc-compat-footnote">Məlumat çatışmırsa, uyğunluq təsdiqlənmir.</p>
            {results.some((result) => result.state === "incompatible") ? (
              <p className="pc-compat-alert" role="alert">
                Uyğunsuz hissələri dəyişin. Belə yığım üçün təklif sorğusu göndərilə bilməz.
              </p>
            ) : null}
          </section>

          <section className="pc-summary" aria-labelledby="summary-title">
            <div className="assembly-heading">
              <h2 id="summary-title" tabIndex={-1}>Yığımım</h2>
              <span>{count} hissə seçilib</span>
            </div>
            <p>
              {count === 0 ? "Boş yığım" : "Yığımın tamlığı hələ təsdiqlənməyib."} Aksesuarlar məcburi deyil.
            </p>
            <div className="summary-actions">
              <Button variant="outline" size="sm" disabled={(!count && !issues.length) || checking} onClick={recheck}>
                Seçimləri yenidən yoxla
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={!count && !issues.length}
                onClick={() => {
                  setBuild({});
                  setIssues([]);
                  setAnnouncement("Yığım təmizləndi.");
                }}
              >
                Yığımı təmizlə
              </Button>
            </div>
            <p className="pc-summary-stamp">Seçimlər son yoxlama anının məlumatıdır.</p>
            <ul>
              {categories.map((category) => {
                const items = selectedItems(build, category.id);
                return (
                  <li key={category.id}>
                    <div>
                      <strong>{category.name}</strong>
                      {items.length ? (
                        items.map((item) => (
                          <div key={item.product.id} className="summary-line">
                            <span>
                              {productIdentity(item.product)}
                              {item.quantity > 1 ? ` x${item.quantity}` : ""}
                            </span>
                            {item.product.commercialProvenance === "demonstration" ? (
                              <p>{DEMONSTRATION_COMMERCIAL_NOTICE}</p>
                            ) : null}
                            <SelectedDetails item={item.product} />
                          </div>
                        ))
                      ) : (
                        <span>Seçilməyib</span>
                      )}
                    </div>
                    {items.length ? (
                      <div>
                        {items.map((item) => (
                          <div key={item.product.id} className="summary-price">
                            <span>
                              {item.product.price_qepik === null
                                ? "Qiymət mövcud deyil"
                                : formatPrice(item.product.price_qepik * item.quantity)}
                            </span>
                            {allowsMultiple(item.product) ? (
                              <div className="quantity-control" aria-label={`${productIdentity(item.product)} sayı`}>
                                <button
                                  type="button"
                                  aria-label={`${productIdentity(item.product)} sayını azalt`}
                                  onClick={() =>
                                    setBuild((value) =>
                                      setQuantity(value, category.id, item.product.id, item.quantity - 1),
                                    )
                                  }
                                >
                                  −
                                </button>
                                <output>{item.quantity}</output>
                                <button
                                  type="button"
                                  disabled={item.quantity >= 64}
                                  aria-label={`${productIdentity(item.product)} sayını artır`}
                                  onClick={() =>
                                    setBuild((value) =>
                                      setQuantity(value, category.id, item.product.id, item.quantity + 1),
                                    )
                                  }
                                >
                                  +
                                </button>
                              </div>
                            ) : null}
                            <button
                              type="button"
                              className="summary-remove-btn"
                              aria-label={`${productIdentity(item.product)} seçimini sil`}
                              onClick={() => {
                                setBuild((value) => removeProduct(value, category.id, item.product.id));
                                setAnnouncement(`${productIdentity(item.product)} silindi.`);
                              }}
                            >
                              Sil
                            </button>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <span>—</span>
                    )}
                  </li>
                );
              })}
            </ul>

            <div className="pc-total">
              <div className="pc-total-row">
                <span>{unpriced || issues.length ? "Yalnız qiymətli təkliflərin cəmi" : "Təxmini cəm"}</span>
                <strong>{count > unpriced ? formatPrice(total) : "Hesablanmayıb"}</strong>
              </div>
              {totalNotice ? <p className="pc-total-notice">{totalNotice}</p> : null}
              {unpriced ? (
                <p className="pc-total-warning">
                  {unpriced} hissə üçün qiymət mövcud deyil. Yığımın ümumi qiyməti natamamdır.
                </p>
              ) : null}
              <p className="pc-total-reserve">Qiymət və mövcudluq dəyişə bilər. Stok rezervasiya edilmir.</p>
            </div>

            {role === "customer" ? (
              <div className="builder-customer-actions">
                <SaveBuild
                  onExpired={() => enter("login")}
                  saved={initial}
                  lines={selectionOf(build)}
                  disabled={!count || checking || !!issues.length || restoreFailed}
                />
                {intake ? <QuoteForm
                  onExpired={() => enter("login")}
                  key={JSON.stringify(selectionOf(build))}
                  email={email}
                  lines={selectionOf(build)}
                  disabled={!count || checking || !!issues.length || restoreFailed}
                /> : <p className="intake-closed">Təklif sorğularının qəbulu hazırda bağlıdır.</p>}
              </div>
            ) : !role ? (
              <div className="builder-actions">
                <div className="builder-cta-pair">
                  <Button disabled={!count || checking} onClick={() => enter("login")}>
                    Yığımı saxla
                  </Button>
                  <Button variant="outline" disabled={!intake || !count || checking} aria-describedby="account-required" onClick={() => enter("login")}>
                    Təklif sorğusu göndər
                  </Button>
                </div>
                <p id="account-required">
                  Yığımı saxlamaq üçün daxil olun. {intake?"Təklif sorğusu üçün də giriş tələb olunur.":"Təklif sorğularının qəbulu hazırda bağlıdır."}
                </p>
                <div className="builder-auth-links">
                  <Button type="button" variant="outline" size="sm" onClick={() => enter("login")}>
                    Daxil ol
                  </Button>
                  <Button type="button" variant="ghost" size="sm" onClick={() => enter("register")}>
                    Qeydiyyatdan keç
                  </Button>
                </div>
              </div>
            ) : (
              <p className="builder-role-note">Yığım saxlamaq və sorğu göndərmək üçün müştəri hesabı tələb olunur.</p>
            )}
          </section>
        </div>
      </fieldset>

      <a className="text-link" href="#pc-categories">Komponentlərə qayıt ↑</a>
    </>
  );
}
