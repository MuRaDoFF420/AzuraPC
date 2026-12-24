import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getServerSession } from "@/lib/session";
import { hasCurrentLegalAcceptance, legalAcceptanceEnabled } from "@/features/legal/acceptance";

export async function requireSession(returnTo: string) {
  const result = await getServerSession(await headers());
  if (!result) redirect(`/login?returnTo=${encodeURIComponent(returnTo)}`);
  if (legalAcceptanceEnabled() && result.user.role !== "admin" && !(await hasCurrentLegalAcceptance(result.user.id))) redirect(`/legal-acceptance?returnTo=${encodeURIComponent(returnTo)}`);
  return result;
}

export async function requireAdmin() {
  const result = await requireSession("/admin");
  if (result.user.role !== "admin") redirect("/");
  return result;
}
