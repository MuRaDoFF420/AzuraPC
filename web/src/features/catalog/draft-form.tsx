"use client";
import { useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { VerifiedModelPicker, SpecificationList } from "./verified-model-picker";
import type { AdminCatalogItem } from "./admin-read";
import type { DraftProduct } from "./draft-service";
import { priceInput } from "./commercial";
import { Button } from "@/components/ui/button";
import { ProductImageForm } from "@/features/media/product-image-form";
import { PlaceholderApprovalForm } from "@/features/media/placeholder-approval-form";
import type { VisualState } from "./publication";

export function DraftForm({ items = [], draft, visualState = "unavailable" }: { items?: AdminCatalogItem[]; draft?: DraftProduct; visualState?: VisualState }) {
  const [canonicalId, setCanonicalId] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [fields, setFields] = useState<Record<string, string[]>>({});
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  useLayoutEffect(() => {
    // The field and its description must both be committed before moving focus.
    if (Object.keys(fields).length) {
      formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
    }
  }, [fields]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setPending(true); setError(""); setFields({});
    const form = new FormData(event.currentTarget);
    const payload = { ...(draft ? { action: "update", id: draft.id, version: draft.version } : { action: "create", canonicalId }), price: form.get("price"), stock: form.get("stock"), availability: form.get("availability"), reason: form.get("reason") };
    try {
      const result = await fetch("/api/admin/products", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const data = await result.json();
      if (!result.ok) {
        setError(data.error ?? "Saxlanmadı."); setFields(data.fields ?? {});
      }
      else { router.push(`/admin/components/products/${data.id}?saved=1`); router.refresh(); }
    } catch { setError("Xidmətə qoşulmaq mümkün olmadı."); }
    finally { setPending(false); }
  }
  return <>
    {draft ? <section className="catalog-empty"><h2>{draft.manufacturer} {draft.model}</h2><p>Kanonik UUID: {draft.canonicalId}</p><SpecificationList specifications={draft.specifications} /></section> : <VerifiedModelPicker items={items} onSelect={setCanonicalId} />}
    <form ref={formRef} key={draft?.version ?? "new"} onSubmit={submit} className="catalog-admin-controls" aria-busy={pending}>
      <label>Qiymət (AZN)<input name="price" inputMode="decimal" required maxLength={20} defaultValue={draft ? priceInput(draft.priceQepik) : ""} aria-invalid={!!fields.price} aria-describedby={fields.price?"price-error":undefined}/>{fields.price&&<span id="price-error">{fields.price.join(" ")}</span>}</label>
      <label>Stok miqdarı<input name="stock" inputMode="numeric" required maxLength={10} defaultValue={draft?.stockQuantity ?? "0"} aria-invalid={!!fields.stock} aria-describedby={fields.stock?"stock-error":undefined}/>{fields.stock&&<span id="stock-error">{fields.stock.join(" ")}</span>}</label>
      <label>Əlçatanlıq<select name="availability" defaultValue={draft?.availability ?? "unavailable"} aria-invalid={!!fields.availability} aria-describedby={fields.availability?"availability-error":undefined}><option value="available">Mövcuddur</option><option value="unavailable">Mövcud deyil</option><option value="on_request">Sorğu əsasında</option></select>{fields.availability&&<span id="availability-error">{fields.availability.join(" ")}</span>}</label>
      <label>Səbəb<input name="reason" required minLength={10} maxLength={1000} aria-invalid={!!fields.reason} aria-describedby={fields.reason?"reason-error":undefined}/>{fields.reason&&<span id="reason-error">{fields.reason.join(" ")}</span>}</label>
      <Button type="submit" disabled={pending || (!draft && !canonicalId)}>{pending ? "Saxlanır..." : "Qaralamanı saxla"}</Button>
      <p>Yalnız qaralama saxlanır. Bu məlumat ictimai təklif deyil.</p>
      {error ? <div role="alert"><p>{error}</p><button type="button" className="text-link" onClick={() => window.location.reload()}>Cari məlumatları yenidən yüklə</button></div> : null}
    </form>
    {draft ? <><PlaceholderApprovalForm key={`placeholder:${draft.id}`} id={draft.id} version={draft.version} visualState={visualState} /><ProductImageForm key={`${draft.id}:${draft.version}`} id={draft.id} version={draft.version} visualState={visualState} draft /></> : null}
  </>;
}
