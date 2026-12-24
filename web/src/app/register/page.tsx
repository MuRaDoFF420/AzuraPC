import type { Metadata } from "next";
import { AuthPage } from "@/features/auth/auth-page";
import { legalAcceptanceEnabled, receiptVersions } from "@/features/legal/acceptance";
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Hesab yarat | AzuraPC",
  description: "AzuraPC üçün qeydiyyat səhifəsi.",
};

export default function RegisterPage() {
  const docs = receiptVersions();
  return <AuthPage mode="register" requireLegalAcceptance={legalAcceptanceEnabled()}
    versions={{terms:docs.terms.version,privacy:docs.privacy.version}} />;
}
