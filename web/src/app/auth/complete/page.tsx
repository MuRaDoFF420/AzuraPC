import { redirect } from "next/navigation";
import { getSafeReturnTo } from "@/features/auth/return-to";
import { requireSession } from "@/lib/authorization";
export default async function Complete({ searchParams }: { searchParams: Promise<{ returnTo?: string }> }) {
  const target=getSafeReturnTo((await searchParams).returnTo);
  const destination=target.isExternal?"/account":target.url;
  await requireSession(destination);
  redirect(destination);
}
