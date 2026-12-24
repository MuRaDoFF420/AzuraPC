"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";

type Props = { method: "credential" | "google" | null; continuation: "google" | "failed" | null };

export function CustomerDangerZone({ method, continuation }: Props) {
  const [confirmation, setConfirmation] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(continuation === "failed" ? "Google təsdiqi alınmadı. Yenidən cəhd edin." : "");
  const [complete, setComplete] = useState(false);
  const [returned, setReturned] = useState(continuation === "google");
  const dialogRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const begin = method === "google" && !returned;

  useEffect(() => {
    if (!continuation) return;
    window.history.replaceState(null, "", "/account#danger");
    dialogRef.current?.showModal();
  }, [continuation]);

  function reset() {
    setMessage("");
    setConfirmation("");
    setPassword("");
    setReturned(false);
    triggerRef.current?.focus();
  }

  async function submit() {
    if (!method || busy || complete || (!begin && confirmation !== "SİL")) return;
    const action = begin ? "google" : method === "credential" ? "credential" : "confirm-google";
    setBusy(true);
    setMessage("");
    try {
      const res = await fetch(`/api/account/danger/${action}`, {
        method: "POST", redirect: "error",
        headers: { "content-type": "application/json", "x-account-intent": "self_delete" },
        body: JSON.stringify(begin ? {} : method === "credential" ? { confirmation, password } : { confirmation }),
      });
      if (begin && res.ok) {
        const url = new URL((await res.json()).url);
        if (url.origin !== "https://accounts.google.com") throw new Error();
        window.location.assign(url.href);
        return;
      }
      if (!begin && res.status === 204) {
        try { sessionStorage.removeItem("azurapc.pending-lines"); } catch { /* Browser storage may be disabled. */ }
        setComplete(true);
        window.setTimeout(() => window.location.replace("/"), 1200);
        return;
      }
      setMessage(res.status === 429 ? "Cəhd həddi aşıldı. Beş dəqiqə sonra yenidən yoxlayın."
        : res.status === 409 ? "Hesab silinmədi. Məlumatların saxlanması ilə bağlı yoxlama tələb olunur."
        : res.status === 401 ? "Sessiya bitib. Yenidən daxil olun."
        : res.status === 403 && method === "credential" ? "Təsdiq alınmadı. Cari şifrənizi yoxlayın."
        : "Hesab silinmədi. Giriş üsulunuzu yenidən təsdiqləyin.");
    } catch {
      setMessage("Əlaqə kəsildi. Hesabın vəziyyətini yoxlayın.");
    } finally {
      setBusy(false);
      setPassword("");
      setReturned(false);
    }
  }

  return (
    <section id="danger" className="profile-card account-danger" aria-labelledby="danger-title">
      <div>
        <p className="section-caption">Təhlükəli zona</p>
        <h2 id="danger-title">Hesabın silinməsi</h2>
        <p className="lifecycle-note">{method ? "Bu əməliyyat geri qaytarılmır. Kimliyinizi yenidən təsdiqləməlisiniz."
          : "Kimliyinizi yenidən təsdiqləmək hazırda mümkün deyil. Hesab silinə bilməz."}</p>
      </div>
      <Button ref={triggerRef} variant="outline" disabled={!method} aria-haspopup="dialog"
        onClick={() => dialogRef.current?.showModal()}>Hesabı sil</Button>
      <dialog ref={dialogRef} className="account-dialog" aria-labelledby="delete-title" aria-describedby="delete-desc"
        onCancel={e => { if (busy || complete) e.preventDefault(); }} onClose={reset}>
        <h3 id="delete-title">Hesab həmişəlik silinsin?</h3>
        <ul id="delete-desc">
          <li>Profiliniz, giriş məlumatlarınız və saxlanmış yığımlarınız silinəcək. Bütün sessiyalar bağlanacaq.</li>
          <li>Google hesabınız silinməyəcək. Audit qeydləri və ehtiyat nüsxələr saxlanıla bilər.</li>
          <li>Təklif sorğusu tarixçəsi silinmir. Sorğu varsa və ya saxlama tələbləri aydın deyilsə, hesab silinməyəcək.</li>
        </ul>
        {complete ? <p role="status">Hesabınız silindi. Ana səhifəyə yönləndirilirsiniz…</p> :
          <form className="lifecycle-form" onSubmit={e => { e.preventDefault(); void submit(); }}>
            {begin ? <p className="lifecycle-note">Google ilə yenidən daxil olun. Hesabı silmək üçün qayıtdıqdan sonra ayrıca təsdiq tələb olunur.</p> :
              <label><span>Təsdiq üçün <strong>SİL</strong> yazın</span>
                <input id="delete-confirm-input" autoComplete="off" required maxLength={3} value={confirmation}
                  disabled={busy} onChange={e => setConfirmation(e.target.value)} />
              </label>}
            {method === "credential" && <label>Cari şifrə
              <input id="delete-password-input" type="password" autoComplete="current-password" required maxLength={128}
                value={password} disabled={busy} onChange={e => setPassword(e.target.value)} />
            </label>}
            {message && <p className="workspace-review-flag" role="alert">{message}</p>}
            <div className="workspace-detail-actions">
              <Button disabled={busy} variant="outline" onClick={() => dialogRef.current?.close()}>Ləğv et</Button>
              <Button type="submit" disabled={busy || (!begin && confirmation !== "SİL") || (method === "credential" && !password)}>
                {busy ? "Gözləyin…" : begin ? "Google ilə təsdiqlə" : "Təsdiqlə və sil"}
              </Button>
            </div>
          </form>}
      </dialog>
    </section>
  );
}
