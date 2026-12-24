"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Image from "next/image";
import { ThemeSwitch } from "@/components/layout/theme-switch";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { CheckIcon, LockIcon, MailIcon, SendIcon } from "@/components/ui/animated-icons";
import { AnimatedField } from "./animated-field";

const invalid="Keçid etibarsızdır və ya müddəti bitib. Yeni keçid istəyin.";
const unavailable="E-poçtla şifrə bərpası hazırda aktiv deyil.";
export function Recovery({reset=false,enabled}:{reset?:boolean;enabled:boolean}) {
  const token=useRef("");
  const [error,setError]=useState("");
  const [field,setField]=useState("");
  const [pending,setPending]=useState(false);
  const [done,setDone]=useState(false);
  useEffect(()=>{
    if(!reset || token.current) return;
    // Never put the bearer secret in a request URL, log, form field or browser storage.
    token.current=location.hash.slice(1);
    history.replaceState(history.state,"","/reset-password");
  },[reset]);

  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(!enabled || pending || done) return;
    const form=event.currentTarget;
    const fields=Object.fromEntries(new FormData(form));
    setField("");
    if(reset && !/^[\w-]{43}$/.test(token.current)) { setError(invalid); return; }
    if(reset && fields.password!==fields.confirmation) {setField("confirmation");setError("Şifrələr eyni deyil.");form.querySelector<HTMLInputElement>("#confirmation")?.focus();return;}
    if(!form.checkValidity()){
      const first=form.querySelector<HTMLInputElement>("input:invalid");
      setField(first?.id??"");first?.focus();
      setError(reset ? "Şifrə 8–128 simvoldan ibarət olmalıdır." : "Düzgün e-poçt ünvanı daxil edin.");
      return;
    }
    setPending(true); setError("");
    try {
      const response=await fetch("/api/recovery",{method:"POST",credentials:"omit",redirect:"error",referrerPolicy:"same-origin",
        headers:{"Content-Type":"application/json"},body:JSON.stringify(reset ?
          {action:"reset",token:token.current,...fields} : {action:"request",...fields})});
      if(response.status===(reset?204:202)) {
        token.current="";
        form.reset();
        setDone(true);
      } else if(response.status===429) setError("Çox sayda cəhd etdiniz. 10 dəqiqədən sonra yenidən yoxlayın.");
      else if(response.status>=500) setError("Xidmət hazırda əlçatan deyil. Bir qədər sonra yenidən cəhd edin.");
      else setError(reset?invalid:"Düzgün e-poçt ünvanı daxil edin.");
    } catch { setError("Bağlantını yoxlayın və yenidən cəhd edin."); }
    finally { setPending(false); }
  }

  return <main className="auth-page">
    <section className="auth-form-panel recovery">
      <div className="auth-panel-header">
        <Link href="/" className="auth-wordmark"><Image src="/brand/wordmark-dark.svg" width={205} height={52} alt="AzuraPC" /></Link>
        <ThemeSwitch />
      </div>
      <div className="auth-intro">
        <h1>{reset?"Yeni şifrə":"Şifrəni bərpa et"}</h1>
        {enabled&&!done&&<p>{reset?"AzuraPC üçün 8–128 simvoldan ibarət yeni şifrə seçin.":"AzuraPC hesabınızın e-poçt ünvanını yazın."}</p>}
      </div>
      {!enabled ? <p className="auth-notice" role="status">{unavailable}</p>
        : done ? <p className="auth-notice recovery-success" role="status"><CheckIcon />{reset
          ? "Şifrəniz yeniləndi. Bütün sessiyalar bağlandı. Yeni şifrə ilə daxil olun."
          : "Bu ünvanla şifrə girişi olan hesab varsa, bərpa keçidi göndəriləcək. Keçid 15 dəqiqə etibarlıdır. Spam qovluğunu da yoxlayın."}</p>
        : <form className="auth-form" noValidate onSubmit={submit} aria-describedby={error?"recovery-error":undefined}>
          {reset ? <>
            <AnimatedField className="auth-field has-leading-icon"><label htmlFor="password">Yeni şifrə</label><span className="field-icon"><LockIcon /></span>
              <input id="password" aria-invalid={field==="password"} aria-describedby={field==="password"?"recovery-error":undefined} name="password" type="password" required autoComplete="new-password" minLength={8} maxLength={128}/></AnimatedField>
            <AnimatedField className="auth-field has-leading-icon"><label htmlFor="confirmation">Yeni şifrəni təsdiqləyin</label><span className="field-icon"><LockIcon /></span>
              <input id="confirmation" aria-invalid={field==="confirmation"} aria-describedby={field==="confirmation"?"recovery-error":undefined} name="confirmation" type="password" required autoComplete="new-password" minLength={8} maxLength={128}/></AnimatedField>
          </> : <AnimatedField className="auth-field has-leading-icon"><label htmlFor="email">E-poçt ünvanı</label><span className="field-icon"><MailIcon /></span>
            <input id="email" aria-invalid={field==="email"} aria-describedby={field==="email"?"recovery-error":undefined} name="email" type="email" autoComplete="email" required maxLength={254} placeholder="adiniz@example.com"/></AnimatedField>}
            {error && <p className="auth-notice" role="alert" id="recovery-error">{error}</p>}
          <Button type="submit" className="auth-submit" disabled={pending}>{reset ? <><LockIcon />{pending?"Gözləyin…":"Şifrəni yenilə"}</> : <><SendIcon />{pending?"Gözləyin…":"Bərpa keçidi göndər"}</>}</Button>
        </form>}
        {enabled && reset && !done && <p className="auth-switch"><Link href="/forgot-password">Yeni keçid istə</Link></p>}
      <p className="auth-switch"><Link href="/login">Girişə qayıt</Link></p>
    </section>
  </main>;
}
