import { finalRevisionsContent } from "@/features/legal/final-revisions-content";
import { LegalPage } from "@/features/legal/legal-page";

export const metadata = { title: `${finalRevisionsContent.cookies.title} — Layihə | AzuraPC`, description: `Versiya: ${finalRevisionsContent.cookies.version}`, robots: { index: false } };
export default function CookiesPage() {
  return <LegalPage document="cookies" />;
}
