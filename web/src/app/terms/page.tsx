import { finalRevisionsContent } from "@/features/legal/final-revisions-content";
import { LegalPage } from "@/features/legal/legal-page";

export const metadata = { title: `${finalRevisionsContent.terms.title} — Layihə | AzuraPC`, description: `Versiya: ${finalRevisionsContent.terms.version}`, robots: { index: false } };
export default function TermsPage() {
  return <LegalPage document="terms" />;
}
