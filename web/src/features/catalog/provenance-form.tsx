"use client";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { DEMONSTRATION_COMMERCIAL_NOTICE } from "./commercial-provenance";

export function ProvenanceForm({ id, version }: { id: string; version: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false), [message, setMessage] = useState("");
  async function mark(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (pending) return;
    const reason = new FormData(event.currentTarget).get("reason");
    setPending(true); setMessage("");
    try {
      const response = await fetch(`/api/admin/products/${id}/demonstration`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ version, reason }) });
      if (response.ok) { setMessage("Mənbə qeyd edildi."); router.refresh(); }
      else setMessage((await response.json()).error ?? "Dəyişiklik təsdiqlənmədi.");
    } catch { setMessage("Nəticəni yoxlamaq üçün səhifəni yeniləyin."); }
    finally { setPending(false); }
  }
  return <form className="catalog-admin-controls" onSubmit={mark}><h2>Qiymət və stokun mənbəyi</h2><p>Bu seçim geri qaytarılmır. Dərc edilərsə, bu qeyd göstəriləcək: {DEMONSTRATION_COMMERCIAL_NOTICE}</p><label>Nümayiş dəyərinin səbəbi<input name="reason" required minLength={10} maxLength={1000}/></label><Button type="submit" disabled={pending}>Nümayiş dəyəri kimi işarələ</Button>{message && <p role="status">{message}</p>}</form>;
}
