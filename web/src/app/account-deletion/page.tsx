import { finalRevisionsContent } from "@/features/legal/final-revisions-content";
import { LegalPage } from "@/features/legal/legal-page";

export const metadata = { title: `${finalRevisionsContent["account-deletion"].title} — Layihə | AzuraPC`, description: `Versiya: ${finalRevisionsContent["account-deletion"].version}`, robots: { index: false } };
export default function AccountDeletionPage() {
  return <LegalPage document="account-deletion" />;
}
