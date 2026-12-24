"use client";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { FileControl } from "@/components/ui/file-control";
import { ProductVisual } from "@/features/catalog/product-visual";
import type { VisualState } from "@/features/catalog/publication";

export function ProductImageForm({ id, version,visualState,draft=false }: { id: string; version: string; visualState:VisualState;draft?:boolean }) {
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [saved,setSaved]=useState(false);
  const router = useRouter();
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaved(false);
    const form = event.currentTarget;
    const data = new FormData(form);
    const file = data.get("image");
    if (!(file instanceof File) || !file.size || file.size > 5 * 1024 * 1024) { setMessage("Ölçüsü 5 MiB-dan böyük olmayan şəkil seçin."); return; }
    setPending(true); setMessage("");
    try {
      const response = await fetch(`/api/admin/products/${id}/image`, { method: "POST", headers: { "Content-Type": file.type || "application/octet-stream", "X-Product-Version": version, "X-Image-Reason": encodeURIComponent(String(data.get("imageReason") ?? "")) }, body: file });
      const result = await response.json();
      if (!response.ok) setMessage(result.error ?? "Şəkil saxlanmadı.");
      else { form.reset(); setSaved(true); setMessage("Şəkil saxlanıldı."); router.refresh(); }
    } catch { setMessage("Xidmətə qoşulmaq mümkün olmadı. Cari məlumatları yenidən yükləyin."); }
    finally { setPending(false); }
  }
  return <section className="catalog-empty" aria-labelledby="product-image-heading">
    <h2 id="product-image-heading">Məhsul şəkli</h2>
    <p>Hüquqları aydın olan real məhsul şəkli yalnız administratorlara görünür. PNG, JPEG və WebP; ən çox 5 MiB, 4096 × 4096 piksel və 16 milyon piksel. Yeni şəkil təsdiqlənmiş nümayiş vizualını əvəz edir.</p>
    <ProductVisual id={id} adminVersion={version} visualState={visualState} draft={draft} width={240} height={180}/>
    <form onSubmit={submit} className="catalog-admin-controls" aria-busy={pending}>
      <FileControl label="Şəkil faylı" name="image" accept="image/png,image/jpeg,image/webp" disabled={pending}/>
      <label>Şəkil dəyişikliyinin səbəbi<input name="imageReason" minLength={10} maxLength={1000} required disabled={pending} /></label>
      <Button type="submit" disabled={pending}>{pending ? "Şəkil yüklənir..." : "Şəkli yüklə və ya əvəz et"}</Button>
      {message ? <p role={saved?"status":"alert"}>{message}</p> : null}
      <button type="button" className="text-link" onClick={() => window.location.reload()}>Cari şəkil və məlumatları yenidən yüklə</button>
    </form>
  </section>;
}
