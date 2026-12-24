"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { Selection } from "@/features/pc-builder/selection";
import { formatPrice } from "@/features/pc-builder/model";
import { Button } from "@/components/ui/button";
import { priceSourceNotice, totalSourceNotice } from "@/features/catalog/commercial-provenance";
import type { QuotePreview } from "./quotes";
import { jsonRequest, readable, RequestError } from "./client";

export function QuoteForm({
  lines,
  disabled,
  email,
  onExpired,
}: {
  lines: Selection[];
  disabled: boolean;
  email?: string;
  onExpired: () => void;
}) {
  const router = useRouter();
  const [preview, setPreview] = useState<QuotePreview | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const attempt = useRef({ signature: "", key: "" });

  async function review() {
    setPending(true);
    setError("");
    try {
      setPreview(await jsonRequest<QuotePreview>("/api/quotes/preview", "POST", { lines }));
    } catch (e) {
      setError(readable(e));
      if (e instanceof RequestError && e.status === 401) onExpired();
    } finally {
      setPending(false);
    }
  }

  const totalNotice = preview && totalSourceNotice(preview.review.items);

  return (
    <section className="builder-quote-panel" aria-label="Təklif sorğusu">
      <div className="builder-quote-header">
        <Button variant="outline" disabled={disabled || pending} onClick={review}>
          {pending ? "Gözləyin…" : "Sorğunu nəzərdən keçir"}
        </Button>
        <p className="builder-quote-hint">
          Göndərməzdən əvvəl hissələri, qiymətləri və uyğunluq nəticələrini yoxlayın. Stok rezerv edilmir.
        </p>
      </div>
      {error ? (
        <p className="builder-form-alert" role="alert">
          {error}
        </p>
      ) : null}
      {preview ? (
        <div className="quote-preview-box">
          <h3>Göndərməzdən əvvəl</h3>
          <ul>
            {preview.review.items.map(({ product: p, quantity }) => {
              const notice = priceSourceNotice(p);
              return (
                <li key={p.id}>
                  <span>
                    {p.manufacturer} {p.model} × {quantity} · {formatPrice(p.price_qepik)}
                  </span>
                  {notice ? <p>{notice}</p> : null}
                </li>
              );
            })}
          </ul>
          <p className="quote-preview-total">
            {preview.review.total === null
              ? `Yalnız qiymətli hissələrin cəmi: ${formatPrice(preview.review.subtotal)}. Ümumi qiymət natamamdır.`
              : `Təxmini cəm: ${formatPrice(preview.review.total)}`}
          </p>
          {totalNotice ? <p>{totalNotice}</p> : null}
          <ul>
            {preview.review.findings.map((f) => (
              <li key={f.rule}>{f.reasonAz}</li>
            ))}
          </ul>
          {preview.reasons.length ? (
            <ul className="builder-form-alert" role="alert">
              {preview.reasons.map((r, i) => (
                <li key={i}>{r}</li>
              ))}
            </ul>
          ) : (
            <form
              className="builder-save-form"
              onSubmit={async (e) => {
                e.preventDefault();
                if (disabled || pending) return;
                const data = new FormData(e.currentTarget);
                const payload = {
                  lines,
                  reviewKey: preview.reviewKey,
                  consent: data.has("consent"),
                  unknownAck: data.has("unknownAck"),
                  email: data.get("email") || undefined,
                  phone: data.get("phone") || undefined,
                  message: data.get("message") || "",
                };
                const signature = JSON.stringify(payload);
                if (attempt.current.signature !== signature) attempt.current = { signature, key: crypto.randomUUID() };
                setPending(true);
                setError("");
                try {
                  const { id } = await jsonRequest<{ id: string }>("/api/quotes", "POST", {
                    ...payload,
                    requestKey: attempt.current.key,
                  });
                  router.push(`/account/quotes/${id}`);
                  router.refresh();
                } catch (e) {
                  setError(readable(e));
                  if (e instanceof RequestError && e.status === 409) setPreview(null);
                  if (e instanceof RequestError && e.status === 401) onExpired();
                  setPending(false);
                }
              }}
            >
              {preview.policy.channel === "either" ? <p>E-poçt və ya telefon nömrənizi göstərin.</p> : null}
              {preview.policy.channel !== "phone" ? (
                <label>
                  Əlaqə e-poçtu
                  <input
                    type="email"
                    name="email"
                    defaultValue={email}
                    maxLength={254}
                    required={preview.policy.channel !== "either"}
                  />
                </label>
              ) : null}
              {preview.policy.channel !== "email" ? (
                <label>
                  Əlaqə telefonu
                  <input type="tel" name="phone" maxLength={24} required={preview.policy.channel !== "either"} />
                </label>
              ) : null}
              <label>
                Qeyd (istəyə bağlı)
                <textarea name="message" maxLength={2000} />
              </label>
              {preview.needsReview ? (
                <label className="builder-checkbox-label">
                  <input type="checkbox" name="unknownAck" required />
                  <span>Yoxlanmalı nəticələri oxudum. Texniki baxış tələb olunduğunu anlayıram.</span>
                </label>
              ) : null}
              <p>{preview.policy.notice}</p>
              <label className="builder-checkbox-label">
                <input name="consent" type="checkbox" required />
                <span>Göstərilən əlaqə və məxfilik şərtlərinə razıyam.</span>
              </label>
              <Button type="submit" disabled={disabled || pending}>
                Təklif sorğusu göndər
              </Button>
            </form>
          )}
        </div>
      ) : null}
    </section>
  );
}
