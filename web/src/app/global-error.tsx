"use client";
import Link from "next/link";
import { useLayoutEffect } from "react";
import { ThemeSwitch } from "@/components/layout/theme-switch";
import "./theme.css";

export default function FatalError() {
  useLayoutEffect(() => {
    try { document.documentElement.dataset.theme = localStorage.getItem("azurapc.theme") === "light" ? "light" : "dark"; }
    catch { document.documentElement.dataset.theme = "dark"; }
  }, []);
  return <html lang="az"><body style={{background:"var(--background)",color:"var(--foreground)",font:"16px/1.6 system-ui",padding:"10vh 6vw"}}>
    <main><ThemeSwitch /><p>AzuraPC</p><h1>Tətbiq açıla bilmədi</h1>
      <p>Bağlantını yoxlayın və ana səhifəyə qayıdın.</p>
      <Link style={{color:"var(--edge)"}} href="/">Ana səhifəyə qayıt</Link>
    </main>
  </body></html>;
}
