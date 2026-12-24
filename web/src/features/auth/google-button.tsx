"use client";
import { useEffect, useId, useState } from "react";
import { authClient } from "@/lib/auth-client";
import { Button } from "@/components/ui/button";
import { getSafeReturnTo } from "./return-to";

function GoogleGlyph() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M21.8 12.23c0-.72-.06-1.42-.19-2.09H12v3.96h5.5a4.7 4.7 0 0 1-2.04 3.08v2.56h3.3c1.93-1.78 3.04-4.4 3.04-7.51Z"
        fill="#4285F4"
      />
      <path
        d="M12 22c2.76 0 5.07-.91 6.76-2.46l-3.3-2.56c-.91.61-2.08.98-3.46.98-2.66 0-4.91-1.8-5.72-4.21H2.87v2.64A10.2 10.2 0 0 0 12 22Z"
        fill="#34A853"
      />
      <path
        d="M6.28 13.75A6.12 6.12 0 0 1 5.96 12c0-.61.11-1.2.32-1.75V7.61H2.87A10.2 10.2 0 0 0 1.8 12c0 1.65.4 3.21 1.07 4.39l3.41-2.64Z"
        fill="#FBBC05"
      />
      <path
        d="M12 6.04c1.5 0 2.85.52 3.91 1.53l2.93-2.93C17.06 2.98 14.75 2 12 2A10.2 10.2 0 0 0 2.87 7.61l3.41 2.64C7.09 7.84 9.34 6.04 12 6.04Z"
        fill="#EA4335"
      />
    </svg>
  );
}

export function useGoogleAvailability() {
  const [available,setAvailable]=useState<boolean|null>(null);
  useEffect(()=>{
    const ctrl=new AbortController();
    fetch("/api/auth-provider",{cache:"no-store",signal:ctrl.signal})
      .then(async r=>r.ok&&(await r.json()).google===true)
      .then(value=>{if(!ctrl.signal.aborted)setAvailable(value)})
      .catch(()=>{if(!ctrl.signal.aborted)setAvailable(false)});
    return ()=>ctrl.abort();
  },[]);
  return available;
}

export function GoogleButton({ returnTo = "/account", link = false }: { returnTo?: string; link?: boolean }) {
  const enabled=useGoogleAvailability(), reason=useId();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  async function begin() {
    setPending(true);
    setMessage("");
    try {
      const available = await fetch("/api/auth-provider", { cache: "no-store" });
      if (!available.ok || !(await available.json()).google) throw new Error("unavailable");
      const safe = getSafeReturnTo(returnTo);
      const callbackURL = `/auth/complete?returnTo=${encodeURIComponent(safe.url)}`;
      const result = link
        ? await authClient.linkSocial({ provider: "google", callbackURL: "/account", errorCallbackURL: "/account?authError=1" })
        : await authClient.signIn.social({ provider: "google", callbackURL, errorCallbackURL: "/login?authError=1" });
      if (result.error)
        setMessage(
          "Google girişi alınmadı. Mövcud hesabınız varsa, şifrə ilə daxil olub Google hesabını əlaqələndirin. Əlaqələndirmə üçün yenidən giriş tələb oluna bilər.",
        );
    } catch {
      setMessage("Google girişi hazırda mövcud deyil. Şifrə ilə girişdən istifadə edə bilərsiniz.");
    } finally {
      setPending(false);
    }
  }
  return (
    <div className="auth-oauth-block">
      <Button className="auth-oauth-button" variant="outline" type="button" disabled={!enabled||pending} aria-describedby={!enabled?reason:undefined} onClick={begin}>
        <GoogleGlyph />
        <span>{pending ? "Gözləyin..." : link ? "Google hesabını əlaqələndir" : "Google ilə davam et"}</span>
      </Button>
      {!enabled && <p className="provider-reason" id={reason}>{enabled===null?"Google girişinin vəziyyəti yoxlanılır…":link?"Google hesabını əlaqələndirmək hazırda mümkün deyil.":"Google ilə giriş hazırda aktiv deyil."}</p>}
      {message ? (
        <p className="auth-notice" role="alert">
          {message}
        </p>
      ) : null}
    </div>
  );
}
