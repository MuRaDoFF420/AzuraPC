"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";

export function PublicationForm({ id, version, published }: { id: string; version: string; published: boolean }) {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  return (
    <form
      className="catalog-admin-controls workspace-form"
      onSubmit={async (event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        if (
          !window.confirm(
            published
              ? "Məhsul açıq kataloqdan çıxarılsın və qaralamaya qaytarılsın?"
              : "Məhsul açıq kataloqda dərc edilsin?",
          )
        )
          return;
        setBusy(true);
        setMessage("");
        try {
          const response = await fetch(`/api/admin/products/${id}/publication`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ version, publish: !published, reason: form.get("reason") }),
          });
          const result = await response.json();
          setMessage(response.ok ? (published ? "Məhsul qaralamaya qaytarıldı." : "Məhsul dərc edildi.") : result.error);
          if (response.ok) router.refresh();
        } catch {
          setMessage("Nəticə təsdiqlənmədi. Səhifəni yeniləyin.");
        } finally {
          setBusy(false);
        }
      }}
    >
      <label>
        Dərc dəyişikliyinin səbəbi
        <input name="reason" required minLength={10} maxLength={1000} />
      </label>
      <div className="workspace-detail-actions">
        <Button disabled={busy} type="submit">
          {published ? "Dərcdən çıxar" : "Məhsulu dərc et"}
        </Button>
        <button type="button" className="text-link" onClick={() => router.refresh()}>
          Cari məlumatları yenilə
        </button>
      </div>
      {message ? <p role="status">{message}</p> : null}
    </form>
  );
}
