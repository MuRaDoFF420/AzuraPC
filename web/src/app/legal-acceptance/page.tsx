import { LegalAcceptancePage } from "@/features/legal/legal-acceptance-page";

export const metadata = { title: "Hüquqi mətnlərlə tanışlıq | AzuraPC", robots: { index: false, follow: false } };
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { getServerSession } from "@/lib/session";
import { pendingDocuments, legalAcceptanceEnabled, receiptVersions } from "@/features/legal/acceptance";
import { getSafeReturnTo } from "@/features/auth/return-to";
export default async function Page({searchParams}:{searchParams:Promise<{returnTo?:string}>}) {
  const session=await getServerSession(await headers());
  if(!session) redirect("/login");
  const target=getSafeReturnTo((await searchParams).returnTo);
  const destination=target.isExternal || target.url.startsWith("/legal-acceptance") ? "/account":target.url;
  if(!legalAcceptanceEnabled() || session.user.role==="admin") redirect(destination);
  const pending=await pendingDocuments(session.user.id);
  if(!pending.length) redirect(destination);
  const docs = receiptVersions();
  return <LegalAcceptancePage versions={{terms:docs.terms.version,privacy:docs.privacy.version}} pendingKinds={pending} destination={destination} />;
}
