import Link from "next/link";
import { ThemeSwitch } from "@/components/layout/theme-switch";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="missing-page">
      <div className="auth-panel-header"><Link href="/" aria-label="AzuraPC — ana səhifə">AzuraPC</Link><ThemeSwitch /></div>
      <span className="missing-code" aria-hidden="true">404</span>
      <h1>Səhifə tapılmadı</h1>
      <nav aria-label="Davam etmək üçün">
        <Button asChild><Link href="/">Ana səhifəyə qayıt</Link></Button>
        <Button asChild variant="outline"><Link href="/components">Komponentlərə bax</Link></Button>
      </nav>
    </main>
  );
}
