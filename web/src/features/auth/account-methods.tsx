"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { authClient } from "@/lib/auth-client";
import { GoogleButton } from "./google-button";
import { Button } from "@/components/ui/button";

export function AccountMethods({ methods }: { methods: { id: string; providerId: string }[] }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const google = methods.find((method) => method.providerId === "google");

  async function unlink() {
    if (!google || !window.confirm("Google girişini hesabınızdan ayırmaq istəyirsiniz? Şifrə ilə giriş saxlanılacaq."))
      return;
    setPending(true);
    try {
      const result = await authClient.unlinkAccount({ accountId: google.id });
      setMessage(
        result.error
          ? "Ayırmaq mümkün olmadı. Şifrə girişini yoxlayın və yenidən daxil olun."
          : "Google girişi ayrıldı.",
      );
      if (!result.error) router.refresh();
    } catch {
      setMessage("Xidmətə qoşulmaq mümkün olmadı.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="profile-card account-methods-card" aria-labelledby="account-methods-title">
      <div className="account-methods-header">
        <div>
          <h2 id="account-methods-title">Giriş üsulları</h2>
          <p>
            Əlaqələndirmə və ayırma üçün son 15 dəqiqədə giriş tələb olunur. Mövcud hesabınız və məlumatlarınız
            saxlanılır.
          </p>
        </div>
        <Button asChild variant="outline" size="sm">
          <Link href="/login?returnTo=%2Faccount">Girişi yenilə</Link>
        </Button>
      </div>

      <ul className="account-methods-list">
        {methods.map((method) => (
          <li key={method.id} className="account-method-pill">
            {method.providerId === "credential" ? "E-poçt və şifrə" : "Google"}
          </li>
        ))}
      </ul>

      <div className="account-methods-actions">
        {google ? (
          <Button
            variant="outline"
            disabled={pending || !methods.some((method) => method.providerId === "credential")}
            onClick={unlink}
          >
            Google girişini ayır
          </Button>
        ) : (
          <GoogleButton link />
        )}
      </div>

      {message ? (
        <p className="builder-form-alert" role="status">
          {message}
        </p>
      ) : null}
    </section>
  );
}
