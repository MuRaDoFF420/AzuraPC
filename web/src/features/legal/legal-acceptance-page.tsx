"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import { Button } from "@/components/ui/button";
import { ThemeSwitch } from "@/components/layout/theme-switch";

import { documents } from "./documents";
export function LegalAcceptancePage({pendingKinds,destination,versions}:{pendingKinds:("terms"|"privacy")[];destination:string;versions:{terms:string;privacy:string}}) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setPending(true);
    try {
      const response = await fetch("/api/legal-acceptance", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(Object.fromEntries(new FormData(event.currentTarget))) });
      if (!response.ok) { setError(response.status === 403 ? "Bu hesab üçün hüquqi qəbul aktiv deyil." : "Qəbul qeydə alınmadı. Yenidən cəhd edin."); return; }
      router.replace(destination); router.refresh();
    } catch { setError("Xidmətə qoşulmaq mümkün olmadı."); }
    finally { setPending(false); }
  }
  return <main className="auth-page"><section className="auth-form-panel recovery legal-acceptance-page">
    <ThemeSwitch />
    <p className="auth-kicker">Hesabı davam etdirmək üçün</p><h1>Hüquqi mətnlərlə tanış olun</h1>
    <form className="auth-form" onSubmit={submit}>
      <p>Aşağıdakı sənədlərin cari versiyası üçün təsdiqiniz çatışmır.</p>
      {pendingKinds.map(kind=><label className="legal-acceptance" key={kind}>
        <input name={kind} value={versions[kind]} type="checkbox" required />
        <span><Link href={`/${kind}`} target="_blank" rel="noreferrer">{documents[kind].title}</Link> ({versions[kind]}) — {kind==="terms"?"qəbul edirəm.":"tanış olduğumu təsdiqləyirəm."}</span>
      </label>)}
      {error ? <p className="auth-notice" role="alert">{error}</p> : null}
      <Button className="auth-submit" type="submit" disabled={pending}>{pending ? "Gözləyin…" : "Qəbul et və davam et"}</Button>
    </form>
  </section></main>;
}
