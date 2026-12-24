"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import type { Selection } from "@/features/pc-builder/selection";
import type { BuildHead } from "./builds";
import { jsonRequest, readable, RequestError } from "./client";

export function SaveBuild({
  saved,
  lines,
  disabled,
  onExpired,
}: {
  saved?: BuildHead;
  lines: Selection[];
  disabled: boolean;
  onExpired: () => void;
}) {
  const router = useRouter();
  const [name, setName] = useState(saved?.name ?? "");
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const attempt = useRef({ body: "", key: "" });
  return (
    <form
      className="builder-save-form"
      onSubmit={async (e) => {
        e.preventDefault();
        if (disabled || pending) return;
        setPending(true);
        setMessage("");
        const signature = JSON.stringify([name, lines]);
        if (attempt.current.body !== signature) attempt.current = { body: signature, key: crypto.randomUUID() };
        try {
          const result = await jsonRequest<{ id: string }>(
            saved ? `/api/builds/${saved.id}` : "/api/builds",
            saved ? "PUT" : "POST",
            { ...(saved ? { version: saved.version } : { requestKey: attempt.current.key }), name, lines },
          );
          router.push(`/account/builds/${result.id}?saved=1`);
          router.refresh();
        } catch (error) {
          setMessage(readable(error));
          setPending(false);
          if (error instanceof RequestError && error.status === 401) onExpired();
        }
      }}
    >
      <label>
        Yığımın adı
        <input
          name="name"
          maxLength={100}
          required
          placeholder="Məsələn: İş və render stansiyası"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </label>
      <Button type="submit" disabled={pending || disabled}>
        {pending ? "Saxlanılır…" : saved ? "Yığımı yenilə" : "Yığımı saxla"}
      </Button>
      {message ? (
        <p className="builder-form-alert" role="alert">
          {message}
        </p>
      ) : null}
    </form>
  );
}

export function DeleteBuild({ id, version }: { id: string; version: number }) {
  const router = useRouter();
  const [confirm, setConfirm] = useState(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  if (!confirm)
    return (
      <Button variant="outline" onClick={() => setConfirm(true)}>
        Yığımı sil
      </Button>
    );
  return (
    <div className="delete-confirm-box">
      <p>Bu yığımı silmək istəyirsiniz? Silinmiş yığım geri qaytarılmır.</p>
      <div className="delete-confirm-actions">
        <Button
          disabled={pending}
          onClick={async () => {
            setPending(true);
            try {
              await jsonRequest(`/api/builds/${id}`, "DELETE", { version, confirmed: true });
              router.push("/account/builds");
              router.refresh();
            } catch (error) {
              setMessage(readable(error));
              setPending(false);
            }
          }}
        >
          Silməyi təsdiqlə
        </Button>
        <Button variant="outline" disabled={pending} onClick={() => setConfirm(false)}>
          Vaz keç
        </Button>
      </div>
      {message ? (
        <p className="builder-form-alert" role="alert">
          {message}
        </p>
      ) : null}
    </div>
  );
}
