"use client";

import Link from "next/link";
import Image from "next/image";
import { ThemeSwitch } from "@/components/layout/theme-switch";
import { useRouter, useSearchParams } from "next/navigation";
import { FormEvent, useState } from "react";
import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth-client";
import { EyeIcon, LockIcon, MailIcon, UserIcon } from "@/components/ui/animated-icons";
import { AnimatedField } from "./animated-field";
import { GoogleButton } from "./google-button";
import { getSafeReturnTo } from "./return-to";

type AuthPageProps = {
  mode: "login" | "register";
  requireLegalAcceptance?: boolean;
  versions?: {terms:string;privacy:string};
};

function BrandMark() {
  return <Image src="/brand/symbol-dark.svg" alt="" width={24} height={24} />;
}

export function AuthPage({ mode, requireLegalAcceptance = false, versions }: AuthPageProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [invalid,setInvalid]=useState("");
  const [pending, setPending] = useState(false);
  const isRegister = mode === "register";
  const title = isRegister ? "Hesab yarat" : "Daxil ol";
  const helper = isRegister
    ? "Yığımlarını saxlamaq və konfiquratora qayıtmaq üçün AzuraPC hesabını yarat."
    : "Saxlanmış yığımlarına və hesab məlumatlarına baxmaq üçün AzuraPC hesabına daxil ol.";

  const requestedReturnTo = searchParams.get("returnTo");
  const safeReturn = getSafeReturnTo(requestedReturnTo);
  const returnTo = safeReturn.url;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setPending(true);
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email") ?? "").trim();
    const password = String(form.get("password") ?? "");
    const name = String(form.get("name") ?? "").trim();
    const fail=(key:string,text:string)=>{
      setInvalid(key);setPending(false);setError(text);
      event.currentTarget.querySelector<HTMLInputElement>(`[name="${key}"]`)?.focus();
    };
    setInvalid("");
    if (isRegister && (name.length < 2 || name.length > 120)) {
      return fail("name","Ad və soyad 2–120 simvoldan ibarət olmalıdır.");
    }
    if (!email||event.currentTarget.querySelector("#email:invalid")) return fail("email","Düzgün e-poçt ünvanı daxil edin.");
    if(password.length<8||password.length>128)return fail("password","Şifrə 8–128 simvoldan ibarət olmalıdır.");
    const unchecked=event.currentTarget.querySelector<HTMLInputElement>("input[type=checkbox]:required:not(:checked)");
    if(unchecked)return fail(unchecked.name,"Davam etmək üçün sənədlə tanış olun və seçimi təsdiqləyin.");

    let result;
    try {
      result = isRegister
        ? await authClient.signUp.email({ name, email, password, ...(requireLegalAcceptance ? {
            terms:form.get("terms"), privacy:form.get("privacy")
          } : {}) } as never)
        : await authClient.signIn.email({ email, password });
    } catch {
      setPending(false);
      setError("Xidmətə qoşulmaq mümkün olmadı. Bir az sonra yenidən cəhd edin.");
      return;
    }

    setPending(false);
    if (result.error) {
      setError(
        result.error.status === 429 ? "Çox sayda cəhd etdiniz. Bir qədər sonra yenidən cəhd edin." :
        result.error.status >= 500 ? "Xidmət müvəqqəti əlçatan deyil. Bir az sonra yenidən cəhd edin." : isRegister
          ? "Qeydiyyat mümkün olmadı. Məlumatları yoxlayın və yenidən cəhd edin."
          : "E-poçt ünvanı və ya şifrə yanlışdır.",
      );
      return;
    }
    if (safeReturn.isExternal) {
      window.location.assign(safeReturn.url);
      return;
    }
    router.replace(returnTo);
    router.refresh();
  }

  return (
    <main className="auth-page" aria-labelledby="auth-title">
      <a className="skip-link" href="#auth-form">
        Formaya keç
      </a>
      <section className="auth-card">
        <div className="auth-form-panel">
          <div className="auth-panel-header">
            <Link className="auth-wordmark" href="/" aria-label="AzuraPC — ana səhifə">
              <Image src="/brand/wordmark-dark.svg" alt="AzuraPC" width={205} height={52} priority />
            </Link>
            <ThemeSwitch />
            <Link className="text-link auth-home-link" href="/">
              Ana səhifəyə qayıt
            </Link>
          </div>

          <div className="auth-intro">
            <p className="auth-kicker">Yığım üçün şəxsi məkan</p>
            <h1 id="auth-title">{title}</h1>
            <p>{helper}</p>
          </div>

          <div className="auth-stack">
            <GoogleButton returnTo={returnTo} />
            {searchParams.has("authError") ? (
              <p className="auth-notice" role="alert">
                Google girişi tamamlanmadı. Yenidən cəhd edin və ya şifrə ilə daxil olun.
              </p>
            ) : null}

            <div className="auth-divider" aria-hidden="true">
              <span>və ya e-poçt ilə</span>
            </div>

            <form id="auth-form" className="auth-form" tabIndex={-1} noValidate onSubmit={submit} aria-busy={pending}>
              {isRegister ? (
                <AnimatedField className="auth-field has-leading-icon">
                  <label htmlFor="full-name">
                    Ad və soyad <span aria-hidden="true">*</span>
                  </label>
                  <span className="field-icon"><UserIcon /></span>
                  <input
                    id="full-name"
                    aria-invalid={invalid==="name"} aria-describedby={invalid==="name"?"name-error":undefined}
                    name="name"
                    autoComplete="name"
                    required
                    minLength={2}
                    maxLength={120}
                    placeholder="Adınızı və soyadınızı yazın"
                  />
                  {invalid==="name"&&<p id="name-error" className="auth-notice" role="alert">{error}</p>}
                </AnimatedField>
              ) : null}

              <AnimatedField className="auth-field has-leading-icon">
                <label htmlFor="email">
                  E-poçt ünvanı <span aria-hidden="true">*</span>
                </label>
                <span className="field-icon"><MailIcon /></span>
                <input
                  id="email"
                  aria-invalid={invalid==="email"} aria-describedby={invalid==="email"?"email-error":undefined}
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  placeholder="adiniz@example.com"
                />
                {invalid==="email"&&<p id="email-error" className="auth-notice" role="alert">{error}</p>}
              </AnimatedField>

              <div className="auth-field">
                <label htmlFor="password">
                  Şifrə <span aria-hidden="true">*</span>
                </label>
                <AnimatedField className="password-control">
                  <span className="password-lock">
                    <LockIcon />
                  </span>
                  <input
                    id="password"
                    aria-invalid={invalid==="password"} aria-describedby={invalid==="password"?"password-error":undefined}
                    maxLength={128}
                    name="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete={isRegister ? "new-password" : "current-password"}
                    required
                    minLength={8}
                    placeholder="Ən azı 8 simvol"
                  />
                  <button
                    className="password-toggle"
                    type="button"
                    aria-label={showPassword ? "Şifrəni gizlət" : "Şifrəni göstər"}
                    aria-pressed={showPassword}
                    onClick={() => setShowPassword((visible) => !visible)}
                  >
                    <EyeIcon hidden={showPassword} />
                  </button>
                </AnimatedField>
                {isRegister ? <p className="auth-hint">Şifrəniz ən azı 8 simvoldan ibarət olmalıdır.</p> :
                  <Link href="/forgot-password" className="forgot-link">Şifrəni unutmusunuz?</Link>}
              </div>

              {isRegister && requireLegalAcceptance ? <>
                <label className="legal-acceptance"><input name="terms" type="checkbox" value={versions?.terms} required />
                  <span>İstifadə <Link href="/terms" target="_blank" rel="noreferrer">şərtlərini</Link> qəbul edirəm.</span></label>
                <label className="legal-acceptance"><input name="privacy" type="checkbox" value={versions?.privacy} required />
                  <span><Link href="/privacy" target="_blank" rel="noreferrer">Məxfilik siyasəti</Link> ilə tanış olduğumu təsdiqləyirəm.</span></label>
              </> : isRegister ? (
                <>
                  <label className="legal-acceptance"><input type="checkbox" disabled />
                    <span><Link href="/terms" target="_blank" rel="noreferrer">İstifadə şərtləri</Link> — layihə, qəbul qeydə alınmır.</span></label>
                  <label className="legal-acceptance"><input type="checkbox" disabled />
                    <span><Link href="/privacy" target="_blank" rel="noreferrer">Məxfilik siyasəti</Link> — layihə, tanışlıq qeydə alınmır.</span></label>
                </>
              ) : null}

              {error && invalid!=="name" && invalid!=="email" ? (
                <p className="auth-notice" id={invalid==="password"?"password-error":undefined} role="alert">
                  {error}
                </p>
              ) : null}

              <Button className="auth-submit" type="submit" disabled={pending}>
                {pending ? "Gözləyin..." : isRegister ? "Qeydiyyatdan keç" : "Daxil ol"}
              </Button>
            </form>
          </div>

          <p className="auth-switch">
            {isRegister ? "Artıq hesabın var?" : "Hələ hesabın yoxdur?"}{" "}
            <Link
              href={`${isRegister ? "/login" : "/register"}${requestedReturnTo ? `?returnTo=${encodeURIComponent(returnTo)}` : ""}`}
            >
              {isRegister ? "Daxil ol" : "Qeydiyyatdan keç"}
            </Link>
          </p>
        </div>

        <aside className="auth-benefits" aria-label="AzuraPC imkanları">
          <div className="auth-benefit-topline">
            <BrandMark />
            <span>AzuraPC hesabı</span>
          </div>
          <div className="auth-benefit-content">
            <p className="auth-benefit-index">Yığım nəzarətdə qalsın</p>
            <h2>Hər detalı düşünülmüş kompüter üçün.</h2>
            <p>Seçdiyin hissələrə qayıt, uyğunluğu yoxla və şəxsi yığımlarını saxla.</p>
            <ul>
              <li>Qeydiyyat və hesaba giriş aktivdir</li>
              <li>Saxlanmış şəxsi yığımlar və davam etmə</li>
              <li>İlkin uyğunluq nəticələrini yoxla</li>
            </ul>
          </div>
          <p className="auth-benefit-footnote">Hazırda hesab yarada və hesabına daxil ola bilərsən.</p>
        </aside>
      </section>
    </main>
  );
}
