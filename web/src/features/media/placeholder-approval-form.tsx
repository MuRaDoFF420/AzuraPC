"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { PLACEHOLDER_VISUAL_NOTICE } from "./placeholder-notice";

export function PlaceholderApprovalForm({ id, version, visualState }: { id: string; version: string; visualState: "unavailable" | "placeholder" | "product_image" }) {
  const router = useRouter(); const [message, setMessage] = useState(visualState === "placeholder" ? "Təsdiqlənmiş neytral nümayiş vizualı seçilib." : ""); const [busy, setBusy] = useState(false);
  if (visualState === "product_image") return <p role="status">Etibarlı məhsul şəkli əlavə olunub. Nümayiş vizualı istifadə edilmir.</p>;
  return <section className="catalog-empty" aria-labelledby="placeholder-heading">
    <h2 id="placeholder-heading">Neytral nümayiş vizualı</h2>
    <p>{PLACEHOLDER_VISUAL_NOTICE} Bu, məhsul fotosu, istehsalçı materialı və ya məhsulun görünüşünə dair sübut deyil.</p>
    <p>Yalnız hüquqları AzuraPC-yə məxsus statik vizual istifadə olunur; fayl yüklənmir və real məhsul şəkli yoxlamaları dəyişmir.</p>
    <form className="catalog-admin-controls" onSubmit={async event => {
      event.preventDefault(); if (busy || visualState !== "unavailable") return;
      const reason = new FormData(event.currentTarget).get("reason"); setBusy(true); setMessage("");
      try {
        const response = await fetch(`/api/admin/products/${id}/placeholder`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ version, reason }) });
        const result = await response.json(); setMessage(response.ok ? "Neytral nümayiş vizualı təsdiqləndi." : result.error ?? "Nəticə təsdiqlənmədi.");
        if (response.ok) router.refresh();
      } catch { setMessage("Xidmətə qoşulmaq mümkün olmadı. Cari məlumatları yeniləyin."); }
      finally { setBusy(false); }
    }}>
      <label>Nümayiş vizualının səbəbi<input name="reason" required minLength={10} maxLength={1000} disabled={busy || visualState !== "unavailable"} /></label>
      <Button type="submit" disabled={busy || visualState !== "unavailable"}>{busy ? "Təsdiqlənir…" : "Neytral vizualı təsdiqlə"}</Button>
      {message ? <p role="status">{message}</p> : null}
    </form>
  </section>;
}
