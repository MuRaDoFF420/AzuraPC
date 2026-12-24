import Link from "next/link";
import { Navigation } from "./navigation";
import { headers } from "next/headers";
import { getServerSession } from "@/lib/session";
import Image from "next/image";
import { PageTransition } from "./page-transition";
import { displayedDocuments } from "@/features/legal/display";
import { quotePolicy } from "@/features/workspace/quote-policy";

export async function Storefront({ children }: { children: React.ReactNode }) {
  const session = await getServerSession(await headers());
  return (
    <div className="storefront">
      <a className="skip-link" href="#esas-mezmun">
        Əsas məzmuna keç
      </a>
      <Navigation signedIn={!!session} isAdmin={session?.user.role === "admin"} />
      <main id="esas-mezmun" tabIndex={-1} className="store-main">
        <PageTransition>{children}</PageTransition>
      </main>
      <footer className="colophon">
        <div className="footer-inner">
          <div
            className="footer-nav"
            style={{
              display: "grid",
              alignItems: "start",
            }}
          >
            <nav aria-label="Platforma" style={{ minWidth: 0 }}>
              <p>Platforma</p>
              <Link href="/">Ana səhifə</Link>
              <Link href="/components">Komponentlər</Link>
              <Link href="/hardware">Avadanlıq modelləri</Link>
            </nav>
            <nav aria-label="Yığım və hesab" style={{ minWidth: 0 }}>
              <p>Yığım və hesab</p>
              <Link href="/builder">PC yığ</Link>
              <Link href="/account/builds">Yığımlarım</Link>
              <Link href={session ? "/account" : "/login"}>{session ? "Hesabım" : "Daxil ol"}</Link>
              {!session && <Link href="/register">Qeydiyyatdan keç</Link>}
            </nav>
            <nav className="footer-legal" aria-label="Hüquqi məlumat" style={{ minWidth: 0 }}>
              <p>Hüquqi məlumat</p>
              {Object.entries(displayedDocuments()).map(([slug, { title }]) => (
                <Link key={slug} href={`/${slug}`}>{title}<span aria-hidden="true">↗</span></Link>
              ))}
            </nav>
            <a
              className="go-top"
              href="#esas-mezmun"
              aria-label="Yuxarı qayıt"
              style={{ alignSelf: "start", justifySelf: "end" }}
            >
              ↑
            </a>
          </div>
          <Link
            className="signature"
            href="/"
            aria-label="AzuraPC — ana səhifə"
          >
            <Image
              src="/brand/wordmark-dark.svg"
              alt="AzuraPC"
              width={410}
              height={104}
              style={{ display: "block", width: "100%", height: "auto" }}
            />
          </Link>
          <div className="imprint">
            <p>Nümayiş kataloqu.{!quotePolicy() && " Təklif qəbulu dayandırılıb."}</p>
            <p><a href="mailto:azurapcofficial@gmail.com">azurapcofficial@gmail.com</a></p>
            <p>© 2026 AzuraPC · Azərbaycan</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
