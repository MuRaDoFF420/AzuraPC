import { requireAdmin } from "@/lib/authorization";
import { Storefront } from "@/components/layout/storefront";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { LogoutButton } from "@/features/auth/logout-button";
import { AccountIcon, LockIcon, MailIcon } from "@/components/ui/animated-icons";
import Image from "next/image";
import { enabled } from "./users/data";

export const dynamic = "force-dynamic";

const modules = [
  {
    title: "İstifadəçilər",
    icon: <AccountIcon />,
    description: "İstifadəçi hesablarına baxış və girişin idarə edilməsi.",
    href: enabled() ? "/admin/users" : undefined,
  },
  {
    title: "Komponentlər",
    icon: <LockIcon />,
    description: "Təsdiqlənmiş modellər, mağaza qiymətləri və dərc vəziyyəti.",
    href: "/admin/components",
  },
  {
    title: "Yığım sorğuları",
    icon: <MailIcon />,
    description: "Göndərilmiş yığımları yoxlayın, statusu və müştəriyə cavabı qeyd edin.",
    href: "/admin/quotes",
  },
];

export default async function AdminPage() {
  const { user } = await requireAdmin();
  return (
    <Storefront>
      <section className="page-heading dashboard-heading">
        <p className="section-caption">İdarəetmə</p>
        <h1>İdarəetmə paneli</h1>
        <p>AzuraPC üçün vahid idarəetmə məkanı.</p>
      </section>
      <section className="admin-identity" aria-labelledby="admin-access">
        <Image src="/brand/symbol-dark.svg" alt="" width={76} height={76} />
        <div>
          <span className="role-badge">
            <LockIcon />
            Administrator
          </span>
          <h2 id="admin-access">{user.name}</h2>
          <p>{user.email}</p>
          <p className="access-note">Administrator girişi təsdiqləndi</p>
        </div>
        <div className="admin-actions">
          <Button asChild>
            <Link href="/account">Hesaba keç</Link>
          </Button>
          <LogoutButton />
        </div>
      </section>
      <section className="admin-modules" aria-label="Gələcək idarəetmə bölmələri">
        {modules.map(({ title, icon, description, href }) => (
          <article className="module-card" key={title}>
            <div className="module-top">
              <span className="preview-icon">{icon}</span>
              {href ? <span className="verified-status">Hazırdır</span> : <span className="coming-soon">Tezliklə</span>}
            </div>
            <h2>{title}</h2>
            <p>{description}</p>
            {href ? (
              <Link className="text-link module-link" href={href}>
                {href === "/admin/users" ? "İstifadəçilərə keç" : href === "/admin/quotes" ? "Sorğulara keç" : "Komponentlərə keç"}
              </Link>
            ) : (
              <span className="module-unavailable">Hazırda əlçatan deyil</span>
            )}
          </article>
        ))}
      </section>
    </Storefront>
  );
}
