import { finalRevisionsContent } from "@/features/legal/final-revisions-content";
import { LegalPage } from "@/features/legal/legal-page";

export const metadata = { title: `${finalRevisionsContent.privacy.title} — Layihə | AzuraPC`, description: `Versiya: ${finalRevisionsContent.privacy.version}`, robots: { index: false } };
export default function PrivacyPage() {
  return <LegalPage document="privacy" />;
}
