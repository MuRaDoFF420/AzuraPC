"use client";

import Link from "next/link";
import { ThemeSwitch } from "@/components/layout/theme-switch";
import { ContentState } from "@/components/ui/content-state";
import { Button } from "@/components/ui/button";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return <div className="route-state"><ThemeSwitch /><ContentState kind="error" title="Səhifə açıla bilmədi" description="Yenidən cəhd et və ya ana səhifəyə qayıt."><Button onClick={reset}>Yenidən cəhd et</Button><Link className="text-link" href="/">Ana səhifəyə qayıt</Link></ContentState></div>;
}
