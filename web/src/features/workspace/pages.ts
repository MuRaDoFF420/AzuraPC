import { notFound } from "next/navigation";
import { requireSession } from "@/lib/authorization";
import { hasCurrentLegalAcceptance, legalAcceptanceEnabled } from "@/features/legal/acceptance";
import { redirect } from "next/navigation";
import { WorkflowError } from "./server";
export async function customerPage(path:string) {
  const actor=await requireSession(path);
  if (actor.user.role!=="customer") notFound();
  if (legalAcceptanceEnabled() && !(await hasCurrentLegalAcceptance(actor.user.id))) redirect("/legal-acceptance");
  return actor;
}
export async function pageData<T>(load:()=>Promise<T>):Promise<T|null> {
  try { return await load(); }
  catch(error) { if (error instanceof WorkflowError && error.status===404) notFound(); return null; }
}
export function pageOffset(value?:string) { return (Math.min(10000,Math.max(1,Number.parseInt(value ?? "",10)||1))-1)*20; }
