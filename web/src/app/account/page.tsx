import { requireSession } from "@/lib/authorization";
import { LogoutButton } from "@/features/auth/logout-button";
import { Storefront } from "@/components/layout/storefront";
import { AccountIcon, LockIcon, MailIcon } from "@/components/ui/animated-icons";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import Image from "next/image";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { customerDangerEnabled } from '@/features/auth/customer-danger-policy';
import { CustomerDangerZone } from '@/features/auth/customer-danger-zone';
import { AccountMethods } from "@/features/auth/account-methods";
import { authenticationConfiguration } from "@/features/auth/configuration";

export const dynamic = "force-dynamic";

export default async function AccountPage({ searchParams }: { searchParams: Promise<{ verification?: string }> }) {
  const { user } = await requireSession("/account");
  const methods = await auth.api.listUserAccounts({ headers: await headers() });
  const { verification } = await searchParams;
  const credential = methods.some(m => m.providerId === "credential");
  const googleOnly = methods.length === 1 && methods[0].providerId === "google" &&
    authenticationConfiguration(process.env).googleEnabled;
  return (
    <Storefront>
      <section className="page-heading dashboard-heading">
        <p className="section-caption"><Image src="/brand/symbol-dark.svg" alt="" width={24} height={24} style={{display:"inline-block",verticalAlign:"middle",marginRight:8}} />Şəxsi kabinet</p>
        <h1>Hesab</h1>
        <p>Şəxsi məkanınız. Saxlanmış yığımlarınız və giriş üsullarınız buradan idarə olunur.</p>
      </section>

      <div className="account-layout">
        <section className="profile-card" aria-labelledby="profile-name">
          <div className="profile-top">
            <span className="profile-avatar" aria-hidden="true">
              {user.name.trim().slice(0, 1).toLocaleUpperCase("az")}
            </span>
            <span className="role-badge">
              <LockIcon />
              {user.role === "admin" ? "Administrator" : "Müştəri"}
            </span>
          </div>
          <h2 id="profile-name">{user.name}</h2>
          <p className="profile-email">
            <MailIcon />
            <span>{user.email}</span>
          </p>
          <dl className="profile-details">
            <div>
              <dt>
                <AccountIcon />
                Hesab növü
              </dt>
              <dd>{user.role === "admin" ? "Administrator" : "Müştəri"}</dd>
            </div>
            <div>
              <dt>Giriş</dt>
              <dd>Aktiv sessiya</dd>
            </div>
          </dl>
          <div className="profile-actions">
            {user.role === "customer" ? (
              <Button asChild size="sm">
                <Link href="/account/builds">Yığımlarım</Link>
              </Button>
            ) : null}
            {user.role === "admin" ? (
              <Button asChild size="sm">
                <Link href="/admin">İdarəetmə paneli</Link>
              </Button>
            ) : null}
            <LogoutButton />
          </div>
        </section>

        <section className="requests-preview" aria-labelledby="requests-heading">
          <div className="preview-heading">
            <h2 id="requests-heading">Təklif sorğuları</h2>
          </div>
          <div className="request-placeholder">
            <span className="preview-icon">
              <MailIcon />
            </span>
            <h3>Sorğu tarixçəsi</h3>
            <p>
              Göndərilmiş yığımlara, baxış vəziyyətinə və cavablara baxın.{" "}
              {!quotePolicy() && "Təklif sorğularının qəbulu hazırda bağlıdır."}
            </p>
            <div className="preview-links">
              <Link className="text-link" href={user.role === "admin" ? "/admin/quotes" : "/account/quotes"}>
                {user.role === "admin" ? "Sorğulara bax" : "Sorğularım"}
              </Link>
              {user.role === "customer" ? (
                <Link className="text-link" href="/account/builds">
                  Yığımlarım
                </Link>
              ) : null}
            </div>
          </div>
          <div className="preview-footer">
            <p>Komponentləri seçin və uyğunluğu yoxlayın.{user.role==="customer"&&" Yığımı saxlaya bilərsiniz."}</p>
            <Button asChild>
              <Link href="/builder">PC yığ</Link>
            </Button>
          </div>
        </section>
      </div>

      <AccountMethods methods={methods.map(({ id, providerId }) => ({ id, providerId }))} />
      {user.role === "customer" && customerDangerEnabled(process.env) && <CustomerDangerZone
        method={credential ? "credential" : googleOnly ? "google" : null}
        continuation={googleOnly && (verification === "google" || verification === "failed") ? verification : null} />}
    </Storefront>
  );
}
import { quotePolicy } from "@/features/workspace/quote-policy";
